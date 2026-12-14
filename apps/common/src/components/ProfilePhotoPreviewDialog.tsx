import type { ReactNode } from "react";
import { Box } from "@mui/material";
import { CustomDialog, CustomTypography } from "@insurance-poc/ui";
import { resolveMemberPhotoSrc } from "@insurance-poc/utils";

export interface ProfilePhotoPreviewDialogProps {
  open: boolean;
  onClose: () => void;
  /** Ready-to-use image URL (from {@link memberPhotoToDataUrl} or another source). */
  photoUrl?: string | null;
  /** Raw DRS `photo` base64; used when `photoUrl` is not provided. */
  photo?: string | null;
  alt?: string;
  title?: ReactNode;
}

export function ProfilePhotoPreviewDialog({
  open,
  onClose,
  photoUrl,
  photo,
  alt = "Applicant photo",
  title = (
    <CustomTypography component="span" sx={{ fontSize: 12, fontWeight: 800 }}>
      Profile Photo
    </CustomTypography>
  ),
}: Readonly<ProfilePhotoPreviewDialogProps>) {
  const src = resolveMemberPhotoSrc(photo, photoUrl) ?? undefined;

  return (
    <CustomDialog
      open={open && Boolean(src)}
      onClose={onClose}
      title={title}
      maxWidth="sm"
      fullWidth
      paperSx={{
        maxHeight: "90vh",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
      }}
      contentSx={{
        m: 0,
        p: 0,
        pt: 0,
        pr: 0,
        pb: 0,
        pl: 0,
        overflow: "hidden",
        flex: "1 1 auto",
        minHeight: 0,
      }}
    >
      {src ? (
        <Box
          sx={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            width: "100%",
            boxSizing: "border-box",
            px: 3,
            py: 3,
            background: "#f8f4f0",
          }}
        >
          <Box
            component="img"
            src={src}
            alt={alt}
            sx={{
              display: "block",
              width: "auto",
              height: "auto",
              maxWidth: "100%",
              maxHeight: "calc(90vh - 7.5rem)",
              objectFit: "contain",
              objectPosition: "center",
              borderRadius: "8px",
              boxShadow: "0 4px 16px rgba(0, 0, 0, .12)",
            }}
          />
        </Box>
      ) : null}
    </CustomDialog>
  );
}

export default ProfilePhotoPreviewDialog;