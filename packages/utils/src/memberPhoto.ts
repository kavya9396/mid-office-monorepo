const DATA_URL_PREFIX = "data:";

/** Base64 magic bytes: JPEG `/9j/`, PNG `iVBORw0KGgo`, PDF `JVBERi0` (`%PDF-`). */
function guessImageMime(base64: string): string {
  if (base64.startsWith("JVBER")) return "application/pdf";
  if (base64.startsWith("iVBORw0KGgo")) return "image/png";
  if (base64.startsWith("/9j/") || base64.startsWith("/9j")) return "image/jpeg";
  if (base64.startsWith("R0lGOD")) return "image/gif";
  return "image/jpeg";
}

/**
 * Converts a DRS `membersDetails[].photo` value into a URL suitable for `<img src>`.
 * Accepts a raw base64 string / data URL, or an object carrying the image in `dataBase64`.
 * Returns `null` when the input is empty or unsupported.
 */
export function memberPhotoToDataUrl(photo: unknown): string | null {
  const value =
    typeof photo === "object" && photo !== null && "dataBase64" in photo
      ? photo.dataBase64
      : photo;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.toLowerCase().startsWith(DATA_URL_PREFIX)) return trimmed;
  const mime = guessImageMime(trimmed);
  return `data:${mime};base64,${trimmed}`;
}

/** Picks the first usable display URL from a raw DRS `photo` and/or an already-resolved URL. */
export function resolveMemberPhotoSrc(
  photo?: string | null,
  src?: string | null,
): string | null {
  return memberPhotoToDataUrl(photo) ?? (src?.trim() || null);
}