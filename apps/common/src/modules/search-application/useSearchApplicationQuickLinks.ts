import { useEffect, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { parseQuickLinkApplicationNo } from "@insurance-poc/routes";
import { loadSearchApplicationRecord } from "./searchApplicationService";
import {
  SEARCH_APPLICATION_SOURCE,
  SEARCH_APPLICATION_SOURCE_PARAM,
  type SearchApplicationQuickLinks,
} from "./searchApplicationQuickLinks";

export interface SearchApplicationQuickLinksState {
  /** True when the Quick Link page was opened from the Search Application DRS. */
  active: boolean;
  loading: boolean;
  data?: SearchApplicationQuickLinks;
}

/**
 * Data for the shared Quick Link pages (`/drs/{applicationNo}/previous-policy`, `/open-tasks`, `/risk-details`,
 * `/audit-trail`) when they are opened from the Search Application DRS (`?source=search-application`).
 */
export function useSearchApplicationQuickLinks(): SearchApplicationQuickLinksState {
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const applicationNo = parseQuickLinkApplicationNo(pathname) ?? params.get("applicationNo")?.trim() ?? "";
  const active =
    params.get(SEARCH_APPLICATION_SOURCE_PARAM) === SEARCH_APPLICATION_SOURCE && applicationNo.length > 0;
  const [state, setState] = useState<{ applicationNo: string; data?: SearchApplicationQuickLinks } | null>(null);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    void loadSearchApplicationRecord(applicationNo).then((record) => {
      if (!cancelled) setState({ applicationNo, data: record?.quickLinks });
    });
    return () => {
      cancelled = true;
    };
  }, [active, applicationNo]);

  const loaded = state?.applicationNo === applicationNo;
  return { active, loading: active && !loaded, data: active && loaded ? state?.data : undefined };
}
