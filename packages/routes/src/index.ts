import devConfig from "./dev-config.json";
import { drsRoutePath, searchApplicationRoutePath, type DrsRouteSection } from "./drsPaths";

export {
  QUICK_LINK_PAGES,
  drsRoutePath,
  isDrsAppRoute,
  isSearchApplicationRoute,
  parseDrsApplicationNo,
  parseQuickLinkApplicationNo,
  quickLinkRoutePath,
  searchApplicationRoutePath,
  tpaMedicalRoutePath,
  type DrsRouteSection,
  type QuickLinkPage,
} from "./drsPaths";

/**
 * Local same-origin URLs for Common, Retail, and Group.
 *
 * Open the Common dev server (see dev-config.json). It proxies /retail and /group,
 * so all three apps share one browser origin and one sessionStorage bucket.
 * sessionStorage is not shared across origins. Never put the JWT in the URL.
 * Separate production origins need SSO or a parent-domain session instead.
 */

export const viteBase = devConfig.viteBase;

export const previewPort = devConfig.previewPort;

export function appBasename(base: string): string {
  if (base === "/") return "/";
  return base.endsWith("/") ? base.slice(0, -1) : base;
}

export const commonPaths = {
  home: "/",
  login: "/login",
  resetPassword: "/reset-password/validate",
  changePassword: "/change-password",
} as const;

const retailBase = appBasename(viteBase.retail);
const groupBase = appBasename(viteBase.group);

export const retailPaths = {
  root: retailBase,
  inbox: `${retailBase}/inbox`,
  /** Legacy; prefer `drsUrl` / `drsRoutePath` with application number. */
  drs: `${retailBase}/drs`,
  previousPolicy: `${retailBase}/previous-policy`,
  cuwMemberSelection: `${retailBase}/cuw/member-selection`,
  cuwDrs: `${retailBase}/cuw/drs`,
  referralMemberSelection: `${retailBase}/referral/member-selection`,
  referralDrs: `${retailBase}/referral/drs`,
  searchApplication: `${retailBase}/search-application`,
} as const;

export const groupPaths = {
  root: groupBase,
  inbox: `${groupBase}/inbox`,
  drs: `${groupBase}/drs`,
  guwMemberSelection: `${groupBase}/guw/member-selection`,
  guwDrs: `${groupBase}/guw/drs`,
  referralMemberSelection: `${groupBase}/referral/member-selection`,
  referralDrs: `${groupBase}/referral/drs`,
  previousPolicy: `${groupBase}/previous-policy`,
  searchApplication: `${groupBase}/search-application`,
} as const;

export function businessInboxUrl(businessType: string): string | null {
  if (businessType === "RETAIL") return retailPaths.inbox;
  if (businessType === "GROUP") return groupPaths.inbox;
  return null;
}

export function drsUrl(
  businessType: string,
  applicationNo: string,
  queryParams?: Record<string, string>,
): string | null {
  const spaBase = businessType === "RETAIL" ? retailBase : businessType === "GROUP" ? groupBase : null;
  if (!spaBase) return null;

  const path = `${spaBase}${drsRoutePath(applicationNo)}`;
  if (!queryParams) return path;

  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(queryParams)) {
    const trimmed = value.trim();
    if (trimmed.length > 0) query.set(key, trimmed);
  }
  const queryString = query.toString();
  return queryString.length > 0 ? `${path}?${queryString}` : path;
}

export function searchApplicationUrl(
  businessType: string,
  applicationNo: string,
  section?: DrsRouteSection,
): string | null {
  const spaBase = businessType === "RETAIL" ? retailBase : businessType === "GROUP" ? groupBase : null;
  if (!spaBase) return null;
  return `${spaBase}${searchApplicationRoutePath(applicationNo, section)}`;
}

export function previousPolicyUrl(
  businessType: string,
  applicationNo: string,
): string | null {
  const query = new URLSearchParams({ applicationNo }).toString();

  if (businessType === "RETAIL") return `${retailPaths.previousPolicy}?${query}`;
  if (businessType === "GROUP") return `${groupPaths.previousPolicy}?${query}`;

  return null;
}

export function assignUrl(url: string): void {
  window.location.assign(url);
}

export function replaceUrl(url: string): void {
  window.location.replace(url);
}
