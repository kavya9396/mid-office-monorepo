/** UI label for API `details` keys (underscores → spaces, title case). Values stay API-driven. */
export function formatTpaDetailLabel(apiKey: string): string {
  const normalized = apiKey.trim().replace(/_/g, " ").replace(/\s+/g, " ");
  if (normalized.length === 0) return "";
  return normalized
    .split(" ")
    .map((word) => {
      if (word.length === 0) return "";
      if (word === word.toUpperCase() && word.length <= 4) return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}