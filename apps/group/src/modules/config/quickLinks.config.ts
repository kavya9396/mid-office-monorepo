import {
  PAGE_QUICK_LINK_IDS,
  type TaskQuickLinksConfig,
} from "@insurance-poc/common/quick-link-items";

export interface ScreenQuickLinksConfig extends TaskQuickLinksConfig {
  defaultRoleType: string;
}

export type GroupQuickLinksScreen = "dvt" | "guw" | "dptNmr" | "dptMr" | "refCmo" | "mas" | "preIssuanceDVT";

/**
 * Per-task Quick Links for Group. Every DRS returns the same `subSections` shape; the DRS decides which
 * links exist (and their labels), and this config decides which of them each task displays:
 *  - `linkIds`: link ids shown, in DRS order. Page links (previous policies, open tasks, ...) are listed
 *    here too, so a task shows only what is listed.
 *  - `dialogLinkIds`: the links of `linkIds` that open a dialog on the screen instead of a page.
 * To change what a task shows, edit its entry; no screen code changes.
 */
export const GROUP_QUICK_LINKS_CONFIG: Record<GroupQuickLinksScreen, ScreenQuickLinksConfig> = {
  dvt: {
    defaultRoleType: "DVT User",
    linkIds: ["applicant-profile", ...PAGE_QUICK_LINK_IDS],
    dialogLinkIds: ["applicant-profile"],
  },
  dptNmr: {
    defaultRoleType: "Group Data Entry NMR User",
    linkIds: ["applicant-profile", ...PAGE_QUICK_LINK_IDS],
    dialogLinkIds: ["applicant-profile"],
  },
  dptMr: {
    defaultRoleType: "Group Data Entry MR User",
    linkIds: ["applicant-profile", ...PAGE_QUICK_LINK_IDS],
    dialogLinkIds: ["applicant-profile"],
  },
  preIssuanceDVT: {
    defaultRoleType: "Pre Issuance DVT User",
    linkIds: [...PAGE_QUICK_LINK_IDS],
    dialogLinkIds: [],
  },
  guw: {
    defaultRoleType: "GUW User",
    linkIds: ["applicant-profile", "raise-grievance", ...PAGE_QUICK_LINK_IDS],
    dialogLinkIds: ["applicant-profile", "raise-grievance"],
  },
  refCmo: {
    defaultRoleType: "REF CMO",
    linkIds: ["applicant-profile", "raise-grievance", ...PAGE_QUICK_LINK_IDS],
    dialogLinkIds: ["applicant-profile", "raise-grievance"],
  },
  mas: {
    defaultRoleType: "MAS User",
    linkIds: ["raise-grievance", ...PAGE_QUICK_LINK_IDS],
    dialogLinkIds: ["raise-grievance"],
  },
};
