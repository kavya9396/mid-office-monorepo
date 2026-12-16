import { useState, type ChangeEvent, type FormEvent } from "react";
import Box from "@mui/material/Box";
import { CustomButton, CustomDialog, CustomTextField } from "@insurance-poc/ui";
import { Typography } from "@mui/material";

export const TPA_MEDICAL_HEADER_LABEL = "TPA Medical Details";

export interface TpaMedicalSearchDialogProps {
  open: boolean;
  onClose: () => void;
  /**
   * Called with a valid application number. The dialog does not call an API.
   * Retail and Group pass their own TPA details fetch here.
   */
  onSubmit: (applicationNo: string) => void | Promise<void>;
}

const APP_NO_PATTERN = /^[A-Za-z0-9]{10}$/;

/** TPA Medical Details application search. Same dialog pattern as Search Application inbox modal. */
export function TpaMedicalSearchDialog({
  open,
  onClose,
  onSubmit,
}: Readonly<TpaMedicalSearchDialogProps>) {
  const [value, setValue] = useState("");
  const [error, setError] = useState(false);
  const [apiError, setApiError] = useState("");
  const [loading, setLoading] = useState(false);

  const helpMessage =
    apiError ||
    (error
      ? "Enter exactly 10 letters or numbers, without spaces or special characters."
      : "Enter exactly 10 letters or numbers.");

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    setValue(event.target.value);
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

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = value.trim();
    if (!APP_NO_PATTERN.test(trimmed)) {
      setError(true);
      return;
    }
    setError(false);
    setApiError("");
    setLoading(true);
    try {
      await onSubmit(trimmed);
      setValue("");
    } catch (reason: unknown) {
      setApiError(reason instanceof Error ? reason.message : "Unable to load Medical TPA details.");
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
                {TPA_MEDICAL_HEADER_LABEL}
              </Typography>
            }
      closeIconAriaLabel="Close TPA medical details modal"
      aria-labelledby="tpaMedicalSearchTitle"
      maxWidth="xs"
      fullWidth
    >
      <Box
        component="form"
        id="tpa-medical-search-form"
        onSubmit={handleSubmit}
        noValidate
      >
        <CustomTextField
          fullWidth
          id="tpaMedicalSearchInput"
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
              maxLength: 10,
              spellCheck: "false",
              "aria-invalid": error,
              "aria-describedby": "tpaMedicalSearchHelp",
            },
            formHelperText: {
              id: "tpaMedicalSearchHelp",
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