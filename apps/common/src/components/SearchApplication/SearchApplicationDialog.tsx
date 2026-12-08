import { useState, type FormEvent, type ChangeEvent } from "react";
import Box from "@mui/material/Box";
import { CustomButton, CustomDialog, CustomTextField } from "@insurance-poc/ui";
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

  const helpMessage =
    apiError ||
    (error
      ? "Enter exactly 10 letters or numbers, without spaces or special characters."
      : "Enter exactly 10 letters or numbers.");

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
    <CustomDialog
      open={open}
      onClose={handleClose}
      title={<span id={titleId}>{title}</span>}
      closeIconAriaLabel={closeLabel}
      aria-labelledby={titleId}
      maxWidth="sm"
      fullWidth
      paperSx={{
        width: { xs: "90vw", sm: "70vw", md: "640px" },
        maxWidth: "720px",
      }}
      backdropSx={{ backgroundColor: "rgba(0, 0, 0, 0.5)" }}
      contentSx={{ m: 2, pr: 3 }}
    >
      <Box
        component="form"
        id="search-application-form"
        onSubmit={handleSubmit}
        noValidate
      >
        <CustomTextField
          fullWidth
          id={inputId}
          name="applicationNumber"
          labelText="Application number"
          placeholder="Enter application number"
          value={value}
          onChange={handleChange}
          autoFocus
          autoComplete="off"
          error={error || Boolean(apiError)}
          helperText={helpMessage}
          slotProps={{
            htmlInput: {
              spellCheck: "false",
              "aria-invalid": error,
              "aria-describedby": helpId,
            },
            formHelperText: {
              id: helpId,
              "aria-live": "polite",
              sx: {
                minHeight: "20px",
                mx: 0,
                fontSize: "12px",
                lineHeight: 1.6,
              },
            },
          }}
        />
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
              bgcolor: "primary.main",
              "&:hover": {
                bgcolor: "#c94f0d",
              },
            }}
          >
            {loading ? "Searching..." : "Search"}
          </CustomButton>
        </Box>
      </Box>
    </CustomDialog>
  );
}