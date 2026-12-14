import { useMemo, useState } from "react";
import { Box } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";
import { resolveMemberPhotoSrc } from "@insurance-poc/utils";
import { ProfilePhotoPreviewDialog } from "./ProfilePhotoPreviewDialog";

export interface MemberPhotoProps {
  /** Raw DRS `membersDetails[].photo` (base64 or data URL). */
  photo?: string | null;
  /** Pre-resolved URL; used when `photo` does not convert. */
  src?: string | null;
  alt: string;
  /** Opens {@link ProfilePhotoPreviewDialog} on click when a resolved URL exists. */
  preview?: boolean;
  onClick?: () => void;
  sx?: SxProps<Theme>;
}

/**
 * Renders a member profile image from API `photo` base64 and/or a ready `src`.
 * Optionally enables click-to-preview via the shared profile photo dialog.
 */
export function MemberPhoto({
  photo,
  src,
  alt,
  preview = false,
  onClick,
  sx,
}: Readonly<MemberPhotoProps>) {
  const resolved = useMemo(() => resolveMemberPhotoSrc(photo, src), [photo, src]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const clickable = Boolean(resolved && (preview || onClick));

  if (!resolved) return null;

  const handleClick = () => {
    if (preview) setPreviewOpen(true);
    onClick?.();
  };

  return (
    <>
      <Box
        component="img"
        src={resolved}
        alt={alt}
        role={clickable && preview ? "button" : undefined}
        tabIndex={clickable && preview ? 0 : undefined}
        onClick={clickable ? handleClick : undefined}
        onKeyDown={
          clickable && preview
            ? (event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  handleClick();
                }
              }
            : undefined
        }
        sx={{
          cursor: clickable ? "pointer" : undefined,
          ...sx,
        }}
      />
      {preview ? (
        <ProfilePhotoPreviewDialog
          open={previewOpen}
          onClose={() => setPreviewOpen(false)}
          photoUrl={resolved}
          alt={alt}
        />
      ) : null}
    </>
  );
}

export default MemberPhoto;