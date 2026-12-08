import {
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  type DialogProps,
  type SxProps,
  type Theme,
} from "@mui/material";
import type { ReactNode } from "react";

import { CloseIcon } from "../icons/Icons";

export type CustomDialogSeverity = "default" | "error";

interface CustomDialogProps extends Omit<DialogProps, "title"> {
  title?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
  /** `error` uses the theme error palette for the title bar and default message styling. */
  severity?: CustomDialogSeverity;

  showCloseIcon?: boolean;
  /** Overrides the default "Close dialog" label on the header close button. */
  closeIconAriaLabel?: string;
  onClose: () => void;

  contentSx?: SxProps<Theme>;
  paperSx?: SxProps<Theme>;
  backdropSx?: SxProps<Theme>;
  titleSx?: SxProps<Theme>;
  actionsSx?: SxProps<Theme>;
}

const CustomDialog = ({
  open,
  onClose,
  title,
  children,
  actions,
  severity = "default",
  showCloseIcon = true,
  closeIconAriaLabel,
  contentSx,
  paperSx,
  backdropSx,
  titleSx,
  actionsSx,
  maxWidth = "sm",
  fullWidth = true,
  ...rest
}: CustomDialogProps) => {
  const hasTitle = Boolean(title);
  const isError = severity === "error";

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth={maxWidth}
      fullWidth={fullWidth}
      slotProps={{
        paper: {
          sx: {
            position: "relative",
            borderRadius: "16px",
            ...(isError ? { border: (theme) => `2px solid ${theme.palette.error.main}` } : {}),
            ...paperSx,
          },
        },
        backdrop: {
          sx: {
            ...backdropSx,
          },
        },
      }}
      {...rest}
    >
      {showCloseIcon && (
        <IconButton
          aria-label={closeIconAriaLabel ?? "Close dialog"}
          onClick={onClose}
          sx={{
            position: "absolute",
            top: 8,
            right: 8,
            zIndex: 9999999,
            color: "#fff",
          }}
        >
          <CloseIcon />
        </IconButton>
      )}

      {hasTitle && (
        <DialogTitle
          sx={{
            pr: showCloseIcon ? 7 : 3,
            pb: 1,
            p: 1.5,
            fontWeight: 700,
            color: "#fff",
            backgroundColor: isError ? "error.main" : "#E45F14",
            ...titleSx,
          }}
        >
          {title}
        </DialogTitle>
      )}

      <DialogContent
        sx={{
          pt: hasTitle ? 1 : 0.5,
          pr: showCloseIcon ? 6 : 3,
          p: 0,
          m: 2,
          ...(isError
            ? {
                color: "error.main",
                fontWeight: 600,
                fontSize: 14,
              }
            : {}),
          ...contentSx,
        }}
      >
        {children}
      </DialogContent>

      {actions && (
        <DialogActions sx={{ p: 0, m: 2, ...actionsSx }}>{actions}</DialogActions>
      )}
    </Dialog>
  );
};

export default CustomDialog;
