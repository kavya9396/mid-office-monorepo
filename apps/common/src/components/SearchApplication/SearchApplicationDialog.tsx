import { useState, type FormEvent, type ChangeEvent } from "react";
import Box from "@mui/material/Box";
import Dialog from "@mui/material/Dialog";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { CloseIcon, CustomButton } from "@insurance-poc/ui";
import { searchApplicationAndCache } from "../../modules/search-application/searchApplicationService";

export interface SearchApplicationDialogProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (applicationNo: string) => void;
  /** Dialog heading. Search Application leaves this unset. */
  title?: string;
  titleId?: string;
  inputId?: string;
  helpId?: string;
  closeLabel?: string;
}

const APP_NO_PATTERN = /^[A-Za-z0-9]{10}$/;

export function SearchApplicationDialog({
  open,
  onClose,
  onSubmit,
  title = "Search an application",
  titleId = "applicationSearchTitle",
  inputId = "applicationSearchInput",
  helpId = "applicationSearchHelp",
  closeLabel = "Close search modal",
}: Readonly<SearchApplicationDialogProps>) {
  const [value, setValue] = useState("");
  const [error, setError] = useState(false);
  const [apiError, setApiError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    setValue(e.target.value);
    if (error) setError(false);
    if (apiError) setApiError("");
  };

  const handleClose = () => {
    if (loading) return;
    setValue("");
    setError(false);
    setApiError("");
    onClose();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!APP_NO_PATTERN.test(trimmed)) {
      setError(true);
      return;
    }
    setError(false);
    setApiError("");
    setLoading(true);
    try {
      await searchApplicationAndCache(trimmed);
      setValue("");
      onSubmit(trimmed);
    } catch (reason: unknown) {
      setApiError(reason instanceof Error ? reason.message : "Unable to search the application.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      aria-labelledby={titleId}
      slotProps={{
        paper: {
          sx: {
            width: { xs: "90vw", sm: "70vw", md: "640px" },
            maxWidth: "720px",
            borderRadius: "12px",
            p: { xs: 2.5, sm: 4 },
            boxShadow: "0 16px 48px rgba(0, 0, 0, .28)",
            backgroundColor: "#ffffff",
          },
        },
        backdrop: {
          sx: { backgroundColor: "rgba(0, 0, 0, 0.5)" },
        },
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 2,
          mb: 3.5,
        }}
      >
        <Typography
          id={titleId}
          component="h2"
          sx={{
            m: 0,
            color: "#9A2529",
            fontSize: { xs: "18px", sm: "22px" },
            fontWeight: 700,
          }}
        >
          {title}
        </Typography>
        <IconButton
          aria-label={closeLabel}
          onClick={handleClose}
          sx={{
            width: 40,
            height: 40,
            color: "#666666",
            "&:hover": {
              backgroundColor: "#fff3ee",
              color: "#9A2529",
            },
          }}
        >
          <CloseIcon width={24} height={24} />
        </IconButton>
      </Box>

      <Box component="form" onSubmit={handleSubmit} noValidate>
        <Box sx={{ position: "relative" }}>
          <Typography
            component="label"
            htmlFor={inputId}
            sx={{
              position: "absolute",
              top: "-8px",
              left: "12px",
              px: "5px",
              backgroundColor: "#ffffff",
              color: error || apiError ? "#b3261e" : "#666666",
              fontSize: "12px",
              zIndex: 1,
            }}
          >
            Application number
          </Typography>
          <Box
            component="input"
            id={inputId}
            name="applicationNumber"
            type="text"
            placeholder="Enter application number"
            value={value}
            onChange={handleChange}
            autoFocus
            autoComplete="off"
            spellCheck="false"
            aria-invalid={error}
            aria-describedby={helpId}
            sx={{
              width: "100%",
              height: "56px",
              px: "16px",
              py: "15px",
              border: error ? "1px solid #b3261e" : "1px solid #bfc5cb",
              borderRadius: "6px",
              backgroundColor: "#ffffff",
              color: "#333333",
              fontSize: "14px",
              boxSizing: "border-box",
              outline: "none",
              "&:hover": {
                borderColor: error ? "#b3261e" : "#555555",
              },
              "&:focus": {
                borderColor: error ? "#b3261e" : "#9A2529",
                outline: error ? "1px solid #b3261e" : "1px solid #9A2529",
                outlineOffset: 0,
              },
            }}
          />
        </Box>

        <Typography
          id={helpId}
          aria-live="polite"
          sx={{
            minHeight: "20px",
            mt: 1,
            mx: 2,
            color: error || apiError ? "#b3261e" : "#666666",
            fontSize: "12px",
            lineHeight: 1.6,
          }}
        >
          {apiError ||
            (error
              ? "Enter exactly 10 letters or numbers, without spaces or special characters."
              : "Enter exactly 10 letters or numbers.")}
        </Typography>

        <Box sx={{ display: "flex", justifyContent: "flex-end", mt: 3.5 }}>
          <CustomButton
            type="submit"
            variant="contained"
            disabled={loading}
            sx={{
              minWidth: "112px",
              minHeight: "42px",
              px: 3,
              py: 1.25,
              borderRadius: "6px",
              fontSize: "14px",
              fontWeight: 700,
              backgroundColor: "#e45f14",
              "&:hover": {
                backgroundColor: "#c94f0d",
              },
            }}
          >
            {loading ? "Searching..." : "Search"}
          </CustomButton>
        </Box>
      </Box>
    </Dialog>
  );
}
