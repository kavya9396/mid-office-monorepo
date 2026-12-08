import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { QuickLinkItem } from "@insurance-poc/common/quick-links";
import { useSearchApplicationQuickLinks } from "@insurance-poc/common/search-application";
import { getDrsApplicationNo, getDrsMemberId, getDrsRoleType } from "@insurance-poc/utils";
import { getGroupDrsTaskConfig } from "../../config/drsTaskConfig";
import { fetchGuwDrs } from "../../services/drsService";
import { useGetCmoDrsQuery, useGetGroupDrsQuery, useGetMasDrsQuery } from "../../services/drsApi";
import type { QuickLinksSubSections } from "./quickLinksData";

// Quick links that have their own page route (opened as a new page; Header back returns to the DRS)
const PAGE_LINK_IDS = new Set(["previous-policies", "open-tasks", "risk-details", "audit-trail"]);

// DVT screens use their own data; every other Group screen reads the GUW DRS payload
const DVT_ROLE_TYPES = new Set(["DVT_POOL", "GOPS_DVT", "DVT_FORMAL", "DVT_TASK", "DVT USER", "DVT"]);

/** Role-list roleType for the CMO screens that load their own DRS payload. */
const CMO_ROLE_TYPES = new Set(["HO_CMO_TASK", "VENDOR_CMO_TASK", "REF_CMO_TASK"]);
const MAS_ROLE_TYPES = new Set(["MAS_TASK"]);

const isDvtRole = (roleType: string) =>
  DVT_ROLE_TYPES.has(roleType.toUpperCase()) || roleType.toUpperCase().includes("DVT");

/**
 * Links with a page route navigate (no `onClick`); the others only show a message.
 * `dialogLinkIds` are handled by QuickLinksModule `dialogItemIds`, so they also get no `onClick`.
 */
export function buildQuickLinkItems(
  items: ReadonlyArray<QuickLinkItem>,
  notify: (message: string) => void,
  dialogLinkIds: ReadonlyArray<string> = [],
): QuickLinkItem[] {
  return items.map((link) =>
    link.href || (link.id && (PAGE_LINK_IDS.has(link.id) || dialogLinkIds.includes(link.id)))
      ? { ...link }
      : { ...link, onClick: () => notify(`Navigating to ${link.label}`) },
  );
}

/** Makes "Proposal Form & Documents" open `link` in a new tab; without a link it keeps the notify message. */
export function withProposalFormLink(
  items: ReadonlyArray<QuickLinkItem>,
  link: string | undefined,
): QuickLinkItem[] {
  return items.map((item) =>
    item.id === "proposal-documents" && link ? { ...item, href: link, target: "_blank" } : item,
  );
}

export interface GuwQuickLinksState {
  loading: boolean;
  /** `undefined` => the page keeps its built-in data. */
  data?: QuickLinksSubSections;
}

/**
 * Loads the DRS `subSections` for the Quick Link pages (`applicationNo` from route or session).
 * Pages opened from the Search Application DRS read that payload instead.
 */
export function useGuwQuickLinks(): GuwQuickLinksState {
  const searchApplication = useSearchApplicationQuickLinks();
  const drs = useDrsQuickLinks(searchApplication.active);
  return searchApplication.active
    ? { loading: searchApplication.loading, data: searchApplication.data }
    : drs;
}

function useDrsQuickLinks(skip: boolean): GuwQuickLinksState {
  const { applicationNo: applicationNoParam } = useParams();
  const applicationNo = applicationNoParam?.trim() || getDrsApplicationNo();
  const memberId = getDrsMemberId();
  const roleType = getDrsRoleType().trim().toUpperCase();
  const shouldLoad = applicationNo.length > 0 && !skip;
  const isDvt = isDvtRole(roleType);
  const isCmo = CMO_ROLE_TYPES.has(roleType);
  const isMas = MAS_ROLE_TYPES.has(roleType);
  const cmoTask = getGroupDrsTaskConfig(roleType);
  const [state, setState] = useState<GuwQuickLinksState>({ loading: shouldLoad });
  const dvt = useGetGroupDrsQuery(applicationNo, { skip: !shouldLoad || !isDvt });
  const cmo = useGetCmoDrsQuery(
    {
      applicationNo,
      roleType: cmoTask.roleType,
      screenType: cmoTask.screenType,
      businessType: cmoTask.businessType,
      memberId: memberId || undefined,
    },
    { skip: !shouldLoad || !isCmo },
  );
  const mas = useGetMasDrsQuery(
    {
      applicationNo,
      roleType: cmoTask.roleType,
      screenType: cmoTask.screenType,
      businessType: cmoTask.businessType,
      memberId: memberId || undefined,
    },
    { skip: !shouldLoad || !isMas },
  );

  useEffect(() => {
    if (!shouldLoad || isDvt || isCmo || isMas) {
      setState({ loading: false });
      return;
    }
    let active = true;
    setState({ loading: true });

    void fetchGuwDrs(applicationNo, memberId, roleType).then((record) => {
      if (active) setState({ loading: false, data: record?.quickLinks });
    });
    return () => {
      active = false;
    };
  }, [applicationNo, memberId, roleType, isDvt, isCmo, isMas, shouldLoad]);

  if (shouldLoad && isDvt) {
    return { loading: dvt.isLoading || dvt.isFetching, data: dvt.data?.quickLinks };
  }
  if (shouldLoad && isCmo) {
    return { loading: cmo.isLoading || cmo.isFetching, data: cmo.data?.quickLinks };
  }
  if (shouldLoad && isMas) {
    return { loading: mas.isLoading || mas.isFetching, data: mas.data?.quickLinks };
  }
  return state;
}

export const useGroupQuickLinks = useGuwQuickLinks;