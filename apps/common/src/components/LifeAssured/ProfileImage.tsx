import { useMemo } from "react";
import { Box, Typography } from "@mui/material";
import { colors } from "@insurance-poc/ui";
import { resolveMemberPhotoSrc } from "@insurance-poc/utils";
import { MemberPhoto } from "../MemberPhoto";

type ProfileImageProps = {
  /** Applicant label shown under the photo. */
  label: string;
  /** Raw DRS `photo` base64 and/or a display URL (`profileImage`). */
  image?: string;
};

export function ProfileImage({ label, image }: Readonly<ProfileImageProps>) {
  const resolved = useMemo(() => resolveMemberPhotoSrc(image) ?? undefined, [image]);

  return (
    <Box
      sx={{
        p: 1,
        bgcolor: colors.white,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 0.75,
        borderRight: { sm: `1px solid ${colors.borderAccent}` },
        borderBottom: { xs: `1px solid ${colors.borderAccent}`, sm: 0 },
      }}
    >
      <Box
        component={resolved ? "div" : "button"}
        type={resolved ? undefined : "button"}
        aria-label={resolved ? undefined : "No applicant photo"}
        sx={{
          width: 80,
          maxWidth: "100%",
          height: 96,
          borderRadius: "6px",
          p: 0,
          border: `1px solid ${colors.borderPhoto}`,
          bgcolor: colors.white,
          overflow: "hidden",
          flexShrink: 0,
          display: "grid",
          placeItems: "center",
          color: "primary.main",
          fontSize: 28,
          fontWeight: 800,
          cursor: resolved ? "pointer" : "default",
        }}
      >
        {resolved ? (
          <MemberPhoto
            photo={image}
            alt={`${label} photo`}
            preview
            sx={{ width: "100%", height: "100%", objectFit: "contain" }}
          />
        ) : (
          label.charAt(0).toUpperCase() || "A"
        )}
      </Box>
      <Typography sx={{ color: "primary.main", fontSize: 11, fontWeight: 700, textAlign: "center" }}>
        {label}
      </Typography>
    </Box>
  );
}