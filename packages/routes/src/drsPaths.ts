/** Basename-relative DRS paths: `/app/{applicationNo}/drs` (full URL adds `/retail` or `/group`). */

function encodeApplicationNo(applicationNo: string): string {
  return encodeURIComponent(applicationNo.trim());
}

export type DrsRouteSection = "financial" | "medical";

/**
 * In-app path for React Router (under Retail or Group basename).
 * Example: `/app/RET-CVT-001/drs` or `/app/RET-CVT-001/drs/financial`.
 */
export function drsRoutePath(applicationNo: string, section?: DrsRouteSection): string {
  const encoded = encodeApplicationNo(applicationNo);
  const base = `/app/${encoded}/drs`;
  if (section === "financial") return `${base}/financial`;
  if (section === "medical") return `${base}/medical`;
  return base;
}

/**
 * In-app path for Search Application React Router (under Retail or Group basename).
 * Example: `/app/OB90390582/search-application` or `/app/OB90390582/search-application/financial`.
 */
export function searchApplicationRoutePath(applicationNo: string, section?: DrsRouteSection): string {
  const encoded = encodeApplicationNo(applicationNo);
  const base = `/app/${encoded}/search-application`;
  if (section === "financial") return `${base}/financial`;
  if (section === "medical") return `${base}/medical`;
  return base;
}

/** In-app path for the TPA Medical Details screen (Retail and Group). */
export function tpaMedicalRoutePath(applicationNo: string): string {
  return `/app/${encodeApplicationNo(applicationNo)}/tpa-medical`;
}

/** Quick Link pages that open under a DRS application: `/drs/{applicationNo}/{page}`. */
export const QUICK_LINK_PAGES = [
  "applicant-profile",
  "previous-policy",
  "open-tasks",
  "risk-details",
  "audit-trail",
  "pdr-section",
] as const;

export type QuickLinkPage = (typeof QUICK_LINK_PAGES)[number];

/**
 * In-app path of a Quick Link page (under Retail or Group basename).
 * Example: `/drs/OS30413327/audit-trail`.
 */
export function quickLinkRoutePath(applicationNo: string, page: QuickLinkPage): string {
  return `/drs/${encodeApplicationNo(applicationNo)}/${page}`;
}

/** Reads `applicationNo` from a Quick Link page pathname (`/drs/{applicationNo}/{page}`). */
export function parseQuickLinkApplicationNo(pathname: string): string | null {
  const normalized = pathname.replace(/\/+$/, "");
  const match = normalized.match(new RegExp(`(?:^|/)drs/([^/]+)/(?:${QUICK_LINK_PAGES.join("|")})$`, "i"));
  const raw = match?.[1];
  if (!raw) return null;
  try {
    const decoded = decodeURIComponent(raw).trim();
    return decoded.length > 0 ? decoded : null;
  } catch {
    const fallback = raw.trim();
    return fallback.length > 0 ? fallback : null;
  }
}

/** Reads `applicationNo` from a pathname that matches the DRS app route pattern. */
export function parseDrsApplicationNo(pathname: string): string | null {
  const normalized = pathname.replace(/\/+$/, "");
  const match = normalized.match(/\/app\/([^/]+)\/(?:drs|search-application|tpa-medical)(?:\/|$)/i);
  const raw = match?.[1];
  if (!raw) return null;
  try {
    const decoded = decodeURIComponent(raw).trim();
    return decoded.length > 0 ? decoded : null;
  } catch {
    const fallback = raw.trim();
    return fallback.length > 0 ? fallback : null;
  }
}

export function isDrsAppRoute(pathname: string): boolean {
  return /\/app\/[^/]+\/drs(?:\/|$)/i.test(pathname);
}

export function isSearchApplicationRoute(pathname: string): boolean {
  return /\/app\/[^/]+\/search-application(?:\/|$)/i.test(pathname);
}
