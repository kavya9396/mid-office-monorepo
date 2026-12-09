const DATA_URL_PREFIX = "data:";

/** Base64 magic bytes: JPEG `/9j/`, PNG `iVBORw0KGgo`. */
function guessImageMime(base64: string): string {
  if (base64.startsWith("iVBORw0KGgo")) return "image/png";
  if (base64.startsWith("/9j/") || base64.startsWith("/9j")) return "image/jpeg";
  if (base64.startsWith("R0lGOD")) return "image/gif";
  return "image/jpeg";
}

/**
 * Converts a DRS `membersDetails[].photo` value (raw base64 or data URL) into a URL suitable
 * for `<img src>`. Returns `null` when the input is empty or not a string.
 */
export function memberPhotoToDataUrl(photo: unknown): string | null {
  if (typeof photo !== "string") return null;
  const trimmed = photo.trim();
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