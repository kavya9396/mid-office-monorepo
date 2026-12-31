import { useEffect } from "react";
import { Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import { Header } from "@insurance-poc/common/header";
import { TPA_MEDICAL_HEADER_LABEL } from "@insurance-poc/common/tpa";
import {
  drsRoutePath,
  parseDrsApplicationNo,
  parseQuickLinkApplicationNo,
  searchApplicationRoutePath,
} from "@insurance-poc/routes";
import {
  SEARCH_APPLICATION_SOURCE,
  SEARCH_APPLICATION_SOURCE_PARAM,
  SearchPanelShortcut,
} from "@insurance-poc/common/search-application";
import {
  absorbDrsQueryFromSearch,
  getDrsApplicationNo,
  getDrsMemberCount,
  getDrsRoleLabel,
  getDrsRoleType,
} from "@insurance-poc/utils";
import { referralConfigForRoleType } from "../services/drsService";

const INBOX_PATH = "/inbox";

function stripTrailingSlashes(pathname: string): string {
  let end = pathname.length;
  while (end > 0 && pathname.charAt(end - 1) === "/") {
    end -= 1;
  }
  const stripped = pathname.slice(0, end);
  return stripped.length > 0 ? stripped : "/";
}


export function GroupAppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const normalizedPath = stripTrailingSlashes(location.pathname);
  const isInbox = normalizedPath.toLowerCase() === INBOX_PATH;
  const pathApplicationNo = parseDrsApplicationNo(normalizedPath);
  const isTpaMedical = /\/tpa-medical(?:\/|$)/i.test(normalizedPath);
  const sessionApplicationNo = getDrsApplicationNo();
  const queryApplicationNo = params.get("applicationNo")?.trim() || undefined;
  const fallbackApplicationNo = sessionApplicationNo.length > 0 ? sessionApplicationNo : queryApplicationNo;
  let applicationNo: string | undefined;
  if (!isInbox) {
    applicationNo = pathApplicationNo ?? parseQuickLinkApplicationNo(normalizedPath) ?? fallbackApplicationNo;
  }
  const drsPath = applicationNo ? drsRoutePath(applicationNo) : undefined;
  let role: string | undefined;
  if (!isInbox) {
    role = isTpaMedical
      ? TPA_MEDICAL_HEADER_LABEL
      : getDrsRoleLabel() || params.get("role")?.trim() || undefined;
  }

  useEffect(() => {
    if (params.toString().length === 0) return;
    const onDrs = pathApplicationNo !== null || /\/drs(?:\/|$)/i.test(normalizedPath);
    const onMemberSelection = normalizedPath.toLowerCase().endsWith("/member-selection");
    if (!onDrs && !onMemberSelection) return;
    if (absorbDrsQueryFromSearch(params)) {
      void navigate({ pathname: location.pathname, search: "" }, { replace: true });
    }
  }, [location.pathname, location.search, navigate, normalizedPath, params, pathApplicationNo]);

  /**
   * On a GUW / referral member DRS page opened from member selection (memberCount > 1), the back
   * button returns to the member selection page; otherwise it goes back to the inbox (default).
   */
  const roleType = getDrsRoleType().toUpperCase();
  const memberCount = getDrsMemberCount();
  const isMemberDrs =
    !isInbox &&
    !isTpaMedical &&
    memberCount > 1 &&
    (roleType.includes("GUW") || referralConfigForRoleType(roleType) !== null) &&
    (pathApplicationNo !== null || normalizedPath.toLowerCase() === "/referral/drs" || normalizedPath.toLowerCase() === "/drs");
  /** On the DRS financial / medical sub-pages, back returns to that application's DRS page. */
  const isDrsSection = /\/drs\/(financial|medical)$/i.test(normalizedPath);
  /** On the Search Application financial / medical sub-pages, back returns to that application's Search Application page. */
  const isSearchApplicationSection = /\/search-application\/(financial|medical)$/i.test(normalizedPath);
  /** Quick Link pages opened from the Search Application DRS go back to that DRS. */
  const searchApplicationSourceNo =
    params.get(SEARCH_APPLICATION_SOURCE_PARAM) === SEARCH_APPLICATION_SOURCE
      ? parseQuickLinkApplicationNo(normalizedPath) ?? params.get("applicationNo")?.trim()
      : undefined;
  const memberSelectionBackPath: string | undefined = (() => {
    if (searchApplicationSourceNo) return searchApplicationRoutePath(searchApplicationSourceNo);
    if (isSearchApplicationSection && applicationNo) return searchApplicationRoutePath(applicationNo);
    if (isDrsSection && drsPath) return drsPath;
    if (!isMemberDrs) return undefined;
    return roleType.includes("GUW") ? "/guw/member-selection" : "/referral/member-selection";
  })();

  return (
    <Box
      sx={{
        height: "100dvh",
        display: "flex",
        flexDirection: "column",
        overflow: isInbox ? "hidden" : "auto",
      }}
    >
      <Header
        inboxPath={INBOX_PATH}
        drsPath={drsPath}
        role={role}
        applicationNo={applicationNo}
        backPath={memberSelectionBackPath}
      />
      <Box component="main" sx={{ flex: 1, minWidth: 0, minHeight: 0, overflow: isInbox ? "hidden" : "auto" }}>
        <Outlet />
      </Box>
      <SearchPanelShortcut />
    </Box>
  );
}
