/** Basename-relative DRS paths: `/drs` (full URL adds `/retail` or `/group`). */

export type DrsRouteSection = "financial" | "medical";

/**
 * In-app path for React Router (under Retail or Group basename).
 * Example: `/drs` or `/drs/financial`.
 */
export function drsRoutePath(applicationNoOrSection?: string, section?: DrsRouteSection): string {
  const actualSection =
    (applicationNoOrSection === "financial" || applicationNoOrSection === "medical")
      ? (applicationNoOrSection as DrsRouteSection)
      : section;
  if (actualSection === "financial") return "/drs/financial";
  if (actualSection === "medical") return "/drs/medical";
  return "/drs";
}

/**
 * In-app path for Search Application React Router (under Retail or Group basename).
 * Example: `/search-application` or `/search-application/financial`.
 */
export function searchApplicationRoutePath(applicationNoOrSection?: string, section?: DrsRouteSection): string {
  const actualSection =
    (applicationNoOrSection === "financial" || applicationNoOrSection === "medical")
      ? (applicationNoOrSection as DrsRouteSection)
      : section;
  if (actualSection === "financial") return "/search-application/financial";
  if (actualSection === "medical") return "/search-application/medical";
  return "/search-application";
}

/** In-app path for the TPA Medical Details screen (Retail and Group). */
export function tpaMedicalRoutePath(_applicationNo?: string): string {
  return "/tpa-medical";
}

/** Quick Link pages that open under a DRS application: `/{page}`. */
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
 * Example: `/audit-trail`.
 */
export function quickLinkRoutePath(pageOrApplicationNo: string, maybePage?: QuickLinkPage): string {
  const page = maybePage ?? (pageOrApplicationNo as QuickLinkPage);
  return `/${page}`;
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
  return /(?:\/app\/[^/]+\/drs|\/drs)(?:\/|$)/i.test(pathname);
}

export function isSearchApplicationRoute(pathname: string): boolean {
  return /(?:\/app\/[^/]+\/search-application|\/search-application)(?:\/|$)/i.test(pathname);
}
