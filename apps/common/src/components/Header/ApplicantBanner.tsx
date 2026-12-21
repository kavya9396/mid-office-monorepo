import type { ReactNode } from "react";
import { useState } from "react";
import { Box, Typography } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";
import { Badge, UserProfileIcon } from "@insurance-poc/ui";
import { resolveMemberPhotoSrc } from "@insurance-poc/utils";
import { ProfilePhotoPreviewDialog } from "../ProfilePhotoPreviewDialog";
import { usePhotoImageSrc } from "./usePhotoImageSrc";
import { BannerSearch } from "../SearchApplication/BannerSearch";

/* ------------------------------------------------------------------ */
/* ApplicantBanner — spec: docs/spec/screens/00-shared-layout.md §4    */
/* Styles copied from the DRS prototype banner.                        */
/* The photo column is rendered only when `photoUrl` is provided;      */
/* otherwise the banner shows just the data.                           */
/* ------------------------------------------------------------------ */

export interface BannerField {
  id: string;
  label?: string;
  value: ReactNode;
  labelSeparator?: string;
}

export interface BannerRow {
  id: string;
  label?: string;
  fields: readonly BannerField[];
  separator?: string;
  /** Render the row in bold weight (e.g. product / sum-assured line). */
  emphasis?: boolean;
}

/** A pre-composed text line (rendered as-is, never split into label/value). */
export interface BannerLine {
  text: string;
  emphasis?: boolean;
}

/** Converts pre-composed text lines into single-field banner rows. */
export function toBannerRows(lines: readonly BannerLine[]): BannerRow[] {
  return lines.map((line, index) => ({
    id: `line-${index}`,
    emphasis: line.emphasis,
    fields: [{ id: "text", value: line.text }],
  }));
}

/** A row exactly as returned by the API (`data.rowDetails[]`). */
export interface BannerRowDetail {
  id: string | number;
  label?: string;
  fields: readonly { name: string; value?: string | number | null }[];
}

const NAME_FIELD = "name";
const APP_NO_FIELDS = ["app no.", "app no"];

const fieldText = (value: string | number | null | undefined): string =>
  value == null ? "" : String(value);

/** The `Name` and `App No.` fields of `rowDetails`; they feed the headline and the badge, not the rows. */
function readIdentityFields(rowDetails: readonly BannerRowDetail[] | null | undefined) {
  const fields = (rowDetails ?? []).flatMap((row) => row.fields);
  const nameField = fields.find((field) => field.name.trim().toLowerCase() === NAME_FIELD);
  const appNoField = fields.find((field) => APP_NO_FIELDS.includes(field.name.trim().toLowerCase()));
  return {
    name: nameField ? fieldText(nameField.value) : undefined,
    appNoLabel: appNoField ? `${appNoField.name} - ${fieldText(appNoField.value) || "-"}` : undefined,
  };
}

/**
 * Converts API `rowDetails` into banner rows, one per API row, rendering every field as
 * "**{name}** - {value}" (an empty value renders "{name} -"). The `Name` and `App No.` fields are left
 * out because the banner header shows them. Nothing else is added, skipped or relabelled.
 */
export function rowDetailsToBannerRows(
  rowDetails: readonly BannerRowDetail[] | null | undefined,
): BannerRow[] {
  const isIdentityField = (fieldName: string) => {
    const key = fieldName.trim().toLowerCase();
    return key === NAME_FIELD || APP_NO_FIELDS.includes(key);
  };
  return (rowDetails ?? []).map((row) => ({
    id: String(row.id),
    label: row.label,
    fields: row.fields
      .filter((field) => !isIdentityField(field.name))
      .map((field, index) => {
        const value = fieldText(field.value);
        return {
          id: `${row.id}-${index}`,
          label: field.name,
          labelSeparator: value ? " - " : " -",
          value,
        };
      }),
  }));
}

export interface ApplicantBannerProps {
  applicationNo?: string;
  /** Overrides the badge text (default: the `App No.` field of `rowDetails`, else "App No. - {applicationNo}"). */
  applicationLabel?: string;
  /** Pre-built rows. Rendered before any `rowDetails` rows. */
  rows?: readonly BannerRow[];
  /** API `rowDetails` passed through as-is; the `Name` / `App No.` fields feed the headline and badge. */
  rowDetails?: readonly BannerRowDetail[] | null;
  /** Name headline when `rowDetails` has no `Name` field. */
  name?: string;
  /** When set (non-blank) the photo column is shown; otherwise only data is shown. */
  photoUrl?: string | null;
  /** Raw DRS `photo` base64; converted automatically when `photoUrl` is not set. */
  photo?: string | null;
  photoAlt?: string;
  /** Clicking the profile photo opens a full-size preview (only when a `photoUrl` is shown). */
  photoPreview?: boolean;
  /** Show the gradient avatar column with a default user icon when there is no photo. */
  showAvatar?: boolean;
  children?: ReactNode;
  sticky?: boolean;
  stickyTop?: number;
  sx?: SxProps<Theme>;
}

function formatFieldValue(value: ReactNode): ReactNode {
  if (typeof value !== "boolean") return value ?? "—";
  return value ? "Yes" : "No";
}

function RowContent({ row }: Readonly<{ row: BannerRow }>) {
  return (
    <>
      {row.label && (
        <Box component="strong" sx={{ fontWeight: 700 }}>
          {row.label}:{" "}
        </Box>
      )}
      {row.fields.map((field, index) => (
        <Box component="span" key={field.id}>
          {index > 0 && (row.separator ?? " / ")}
          {field.label && (
            <Box component="strong" sx={{ fontWeight: 700 }}>
              {field.label}
              {field.labelSeparator ?? ": "}
            </Box>
          )}
          {formatFieldValue(field.value)}
        </Box>
      ))}
    </>
  );
}

interface BannerAvatarProps {
  photoUrl?: string;
  alt: string;
  onPhotoClick?: () => void;
}

/** Gradient photo column: the applicant photo, or a default user icon when there is no photo. */
function BannerAvatar({ photoUrl, alt, onPhotoClick }: Readonly<BannerAvatarProps>) {
  const [failedUrl, setFailedUrl] = useState<string | undefined>();
  const showPhoto = Boolean(photoUrl) && failedUrl !== photoUrl;
  const isClickable = Boolean(showPhoto && onPhotoClick);
  return (
    <Box
      sx={{
        position: "relative",
        display: "grid",
        placeItems: "center",
        background: "linear-gradient(135deg, #e45f14 0%, #c83c2f 100%)",
      }}
    >
      {showPhoto ? (
        <Box
          component="img"
          src={photoUrl}
          alt={alt}
          onError={() => setFailedUrl(photoUrl)}
          role={isClickable ? "button" : undefined}
          tabIndex={isClickable ? 0 : undefined}
          onClick={isClickable ? onPhotoClick : undefined}
          onKeyDown={
            isClickable
              ? (event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onPhotoClick?.();
                  }
                }
              : undefined
          }
          sx={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            cursor: isClickable ? "pointer" : undefined,
          }}
        />
      ) : (
        <Box
          sx={{
            width: "76px",
            height: "76px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxSizing: "border-box",
            border: "2px solid rgba(255, 255, 255, .45)",
            borderRadius: "50%",
            background: "rgba(255, 255, 255, .18)",
            color: "#000",
            fontSize: "44px",
          }}
        >
          <UserProfileIcon width="1em" height="1em" />
        </Box>
      )}
    </Box>
  );
}

interface BannerHeadlineProps {
  name?: string;
  firstRow?: BannerRow;
}

/** The banner's first line: the applicant name, otherwise the first data row. */
function BannerHeadline({ name, firstRow }: Readonly<BannerHeadlineProps>) {
  if (name) {
    return (
      <Typography
        component="div"
        sx={{
          mb: "4px",
          fontSize: "16px",
          fontWeight: 800,
          lineHeight: 1.6,
          color: "#000",
        }}
      >
        {name}
      </Typography>
    );
  }
  return firstRow ? <RowContent row={firstRow} /> : null;
}

interface BannerApplicationBadgeProps {
  applicationNo?: string;
  applicationLabel?: string;
  hasPhoto: boolean;
}

/** "App No. - …" badge pinned to the top-right corner of the banner. */
function BannerApplicationBadge({ applicationNo, applicationLabel, hasPhoto }: Readonly<BannerApplicationBadgeProps>) {
  const inset = hasPhoto ? "12px" : 0;
  return (
    <Box
      sx={{
        position: "absolute",
        top: inset,
        right: inset,
        boxSizing: "border-box",
      }}
    >
      <Badge
        label={applicationLabel ?? `App No. - ${applicationNo || "-"}`}
        variant="Neutral"
        sx={{
          color: "#9a2529",
          fontSize: "13px",
          fontWeight: 800,
        }}
      />
    </Box>
  );
}

export function ApplicantBanner({
  applicationNo,
  applicationLabel,
  rows = [],
  rowDetails,
  name,
  photoUrl,
  photo,
  photoAlt,
  photoPreview = false,
  showAvatar = false,
  children,
  sticky = true,
  stickyTop = 0,
  sx = [],
}: Readonly<ApplicantBannerProps>) {
  const [photoPreviewOpen, setPhotoPreviewOpen] = useState(false);
  const normalizedPhotoUrl = usePhotoImageSrc(resolveMemberPhotoSrc(photo, photoUrl) ?? undefined);
  const hasPhoto = Boolean(normalizedPhotoUrl) || showAvatar;
  const openPhotoPreview = photoPreview && Boolean(normalizedPhotoUrl);
  const identity = readIdentityFields(rowDetails);
  const headlineName = (identity.name?.trim() || name?.trim()) ?? "";
  const badgeLabel = applicationLabel ?? identity.appNoLabel;
  const hasName = headlineName.length > 0;
  const visibleRows = [...rows, ...rowDetailsToBannerRows(rowDetails)].filter(
    (row) => row.fields.length > 0,
  );
  const defaultPhotoAlt = hasName ? `${headlineName} photo` : "Applicant photo";
  const firstRow = hasName ? undefined : visibleRows[0];
  const remainingRows = hasName ? visibleRows : visibleRows.slice(1);

  return (
    <Box
      data-testid="applicant-banner"
      sx={[
        {
          position: sticky ? "sticky" : "relative",
          top: sticky ? stickyTop : undefined,
          zIndex: 20,
          background: "#fff8f3",
          pt: 0.5,
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <Box
        component="section"
        aria-label="Application summary"
        sx={{
          display: hasPhoto ? "grid" : "block",
          gridTemplateColumns: hasPhoto ? "150px minmax(0, 1fr)" : undefined,
          p: hasPhoto ? 0 : "10px 18px",
          mb: "6px",
          border: hasPhoto ? "none" : "1px solid #f1d8c8",
          borderRadius: hasPhoto ? "12px" : "8px",
          overflow: "hidden",
          background: "#ffead7",
          boxShadow: hasPhoto ? "0 3px 10px rgba(169, 33, 41, .16)" : "none",
          color: "#000",
        }}
      >
        {hasPhoto && (
          <BannerAvatar
            photoUrl={normalizedPhotoUrl}
            alt={photoAlt ?? defaultPhotoAlt}
            onPhotoClick={openPhotoPreview ? () => setPhotoPreviewOpen(true) : undefined}
          />
        )}

        <Box
          sx={{
            position: "relative",
            minWidth: 0,
            p: hasPhoto ? "12px 18px" : 0,
            color: "#302a27",
            fontSize: "12px",
            lineHeight: 1.6,
          }}
        >
          <Box sx={{ pr: "180px", minWidth: 0, overflowWrap: "anywhere" }}>
            <BannerHeadline name={hasName ? headlineName : undefined} firstRow={firstRow} />
          </Box>

          <BannerApplicationBadge
            applicationNo={applicationNo}
            applicationLabel={badgeLabel}
            hasPhoto={hasPhoto}
          />

          {remainingRows.map((row) => (
            <Box
              key={row.id}
              sx={{
                mt: "0.5em",
                overflowWrap: "anywhere",
                fontWeight: 400,
              }}
            >
              <RowContent row={row} />
            </Box>
          ))}
          {children}
          <BannerSearch />
        </Box>
      </Box>
      {openPhotoPreview && (
        <ProfilePhotoPreviewDialog
          open={photoPreviewOpen}
          onClose={() => setPhotoPreviewOpen(false)}
          photoUrl={normalizedPhotoUrl}
          alt={photoAlt ?? defaultPhotoAlt}
        />
      )}
    </Box>
  );
}

export default ApplicantBanner;
