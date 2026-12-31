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

function readQueryValue(value: string | null): string | undefined {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : undefined;
}

function stripTrailingSlashes(pathname: string): string {
  let end = pathname.length;
  while (end > 0 && pathname.charAt(end - 1) === "/") {
    end -= 1;
  }
  const stripped = pathname.slice(0, end);
  return stripped.length > 0 ? stripped : "/";
}

export function RetailAppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const normalizedPath = stripTrailingSlashes(location.pathname);
  const isInbox = normalizedPath.toLowerCase() === INBOX_PATH;
  const sessionAppNo = getDrsApplicationNo();
  const sessionApplicationNo = sessionAppNo.length > 0 ? sessionAppNo : undefined;
  const sessionRole = getDrsRoleLabel();
  const isTpaMedical = /\/tpa-medical(?:\/|$)/i.test(normalizedPath);
  let role: string | undefined;
  if (isInbox) {
    role = undefined;
  } else if (isTpaMedical) {
    role = TPA_MEDICAL_HEADER_LABEL;
  } else {
    role = readQueryValue(params.get("role")) ?? (sessionRole || undefined);
  }
  const applicationNo = isInbox
    ? undefined
    : parseDrsApplicationNo(normalizedPath) ??
      parseQuickLinkApplicationNo(normalizedPath) ??
      readQueryValue(params.get("applicationNo")) ??
      sessionApplicationNo;
  const drsPath = applicationNo ? drsRoutePath(applicationNo) : undefined;
  const pathApplicationNo = parseDrsApplicationNo(normalizedPath);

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
   * On a CUW / referral member DRS page opened from member selection (memberCount > 1), the back
   * button returns to the member selection page; otherwise it goes back to the inbox (default).
   */
  const roleType = getDrsRoleType().toUpperCase();
  const memberCount = getDrsMemberCount();
  const isMemberDrs =
    !isInbox &&
    !isTpaMedical &&
    memberCount > 1 &&
    (roleType.includes("CUW") || referralConfigForRoleType(roleType) !== null) &&
    (pathApplicationNo !== null || normalizedPath.toLowerCase() === "/referral/drs" || normalizedPath.toLowerCase() === "/drs");
  /** On the DRS financial / medical sub-pages and the Reinstatement Request History / PDR pages, back returns to that application's DRS page. */
  const isDrsSection =
    /\/drs\/(financial|medical)$/i.test(normalizedPath) ||
    ["/request-history", "/pdr-section"].includes(normalizedPath.toLowerCase());
  /** On the Search Application financial / medical sub-pages, back returns to that application's Search Application page. */
  const isSearchApplicationSection = /\/search-application\/(financial|medical)$/i.test(normalizedPath);
  /** Quick Link pages opened from the Search Application DRS go back to that DRS. */
  const searchApplicationSourceNo =
    params.get(SEARCH_APPLICATION_SOURCE_PARAM) === SEARCH_APPLICATION_SOURCE
      ? parseQuickLinkApplicationNo(normalizedPath) ?? readQueryValue(params.get("applicationNo"))
      : undefined;
  const backPath: string | undefined = (() => {
    if (searchApplicationSourceNo) return searchApplicationRoutePath(searchApplicationSourceNo);
    if (isSearchApplicationSection && applicationNo) return searchApplicationRoutePath(applicationNo);
    if (isDrsSection && drsPath) return drsPath;
    if (!isMemberDrs) return undefined;
    return roleType.includes("CUW") ? "/cuw/member-selection" : "/referral/member-selection";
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
        backPath={backPath}
      />
      <Box component="main" sx={{ flex: 1, minWidth: 0, minHeight: 0, overflow: isInbox ? "hidden" : "auto" }}>
        <Outlet />
      </Box>
      <SearchPanelShortcut />
    </Box>
  );
}
