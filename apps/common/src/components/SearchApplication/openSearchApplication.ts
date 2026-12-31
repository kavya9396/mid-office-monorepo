import type { NavigateFunction } from "react-router-dom";
import { searchApplicationRoutePath, searchApplicationUrl } from "@insurance-poc/routes";
import { getSessionBusinessType, setDrsOpenContext } from "@insurance-poc/utils";

/** The Inbox is the only screen that opens a searched application in the same tab. */
export function isInboxPathname(pathname: string): boolean {
  return /\/inbox\/*$/i.test(pathname);
}

/**
 * Opens the Search Application page for `applicationNo`.
 * Inbox: same tab. Every other screen: a new tab, so the task in progress is kept.
 *
 * The new tab is opened without `noopener` on purpose: a same-origin tab opened this way starts with a
 * copy of this tab's sessionStorage, which is where the login session lives. If the browser blocks the
 * popup, the page opens in the current tab instead.
 */
export function openSearchApplication(
  navigate: NavigateFunction,
  pathname: string,
  applicationNo: string,
): void {
  setDrsOpenContext({ applicationNo });
  const sameTab = () => void navigate(searchApplicationRoutePath(applicationNo));
  if (isInboxPathname(pathname)) {
    sameTab();
    return;
  }
  const businessType = getSessionBusinessType();
  const url = businessType ? searchApplicationUrl(businessType, applicationNo) : null;
  if (!url) {
    sameTab();
    return;
  }
  const opened = window.open(url, "_blank");
  if (!opened) sameTab();
}
