import { useState, type FormEvent, type ChangeEvent } from "react";
import Box from "@mui/material/Box";
import { CustomButton, CustomDialog, CustomTextField } from "@insurance-poc/ui";
import { searchApplicationAndCache } from "../../modules/search-application/searchApplicationService";
import { Typography } from "@mui/material";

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

export const APP_NO_PATTERN = /^(?:[A-Za-z0-9]{10}|[A-Za-z0-9]{15})$/;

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
      ? "Enter exactly 10 or 15 letters or numbers, without spaces or special characters."
      : "Enter exactly 10 or 15 letters or numbers.");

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
      setApiError(
        reason instanceof Error
          ? reason.message
          : "Unable to search the application.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <CustomDialog
      open={open}
      onClose={handleClose}
      title={
        <Typography component="span" sx={{ fontSize: 14, fontWeight: 700 }}>
          {title}
        </Typography>
      }
      closeIconAriaLabel={closeLabel}
      aria-labelledby={titleId}
      maxWidth="xs"
      fullWidth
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
          placeholder="Enter application number"
          value={value}
          onChange={handleChange}
          autoFocus
          autoComplete="off"
          error={error || Boolean(apiError)}
          helperText={helpMessage}
          slotProps={{
            htmlInput: {
              maxLength: 15,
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
        <Box sx={{ display: "flex", justifyContent: "center", mt: 2 }}>
          <CustomButton type="submit" variant="contained" disabled={loading}>
            {loading ? "Searching..." : "Search"}
          </CustomButton>
        </Box>
      </Box>
    </CustomDialog>
  );
}