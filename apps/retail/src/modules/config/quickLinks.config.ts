import {
  PAGE_QUICK_LINK_IDS,
  type TaskQuickLinksConfig,
} from "@insurance-poc/common/quick-link-items";

export interface ScreenQuickLinksConfig extends TaskQuickLinksConfig {
  defaultRoleType: string;
}

export type RetailQuickLinksScreen =
  | "cuw"
  | "cmo"
  | "reinstatement"
  | "suw"
  | "mas"
  | "cvt"
  | "cvtReinstatement"
  | "pivv"
  | "cptNmr"
  | "cptMr"
  | "preLogin";

/**
 * Per-task Quick Links for Retail. Every DRS returns the same `subSections` shape; the DRS decides which
 * links exist (and their labels), and this config decides which of them each task displays:
 *  - `linkIds`: link ids shown, in DRS order. Page links (previous policies, open tasks, ...) are listed
 *    here too, so a task shows only what is listed.
 *  - `dialogLinkIds`: the links of `linkIds` that open a dialog on the screen instead of a page.
 * To change what a task shows, edit its entry; no screen code changes.
 */
export const RETAIL_QUICK_LINKS_CONFIG: Record<RetailQuickLinksScreen, ScreenQuickLinksConfig> = {
  cuw: {
    defaultRoleType: "CUW User",
    linkIds: ["applicant-profile", "raise-grievance", ...PAGE_QUICK_LINK_IDS],
    dialogLinkIds: ["applicant-profile", "raise-grievance"],
  },
  cmo: {
    defaultRoleType: "CMO User",
    linkIds: ["applicant-profile", "raise-grievance", ...PAGE_QUICK_LINK_IDS],
    dialogLinkIds: ["applicant-profile", "raise-grievance"],
  },
  reinstatement: {
    defaultRoleType: "RETAIL_REINSTATEMENT_TASK",
    linkIds: ["applicant-profile", "raise-grievance", ...PAGE_QUICK_LINK_IDS, "pdr-section"],
    dialogLinkIds: ["applicant-profile", "raise-grievance", "pdr-section"],
  },
  suw: {
    defaultRoleType: "SUW_TASK",
    linkIds: ["applicant-profile", "raise-grievance", ...PAGE_QUICK_LINK_IDS, "pdr-section"],
    dialogLinkIds: ["applicant-profile", "raise-grievance", "pdr-section"],
  },
  mas: {
    defaultRoleType: "MAS User",
    linkIds: ["raise-grievance", ...PAGE_QUICK_LINK_IDS],
    dialogLinkIds: ["raise-grievance"],
  },
  cvt: {
    defaultRoleType: "CVT User",
    linkIds: ["proposal-documents", "open-tasks", "audit-trail"],
    dialogLinkIds: [],
  },
  cvtReinstatement: {
    defaultRoleType: "CVT Reinstatement User",
    linkIds: ["proposal-documents", "open-tasks", "audit-trail", "pdr-section"],
    dialogLinkIds: ["pdr-section"],
  },
  pivv: {
    defaultRoleType: "PIVV User",
    linkIds: ["applicant-profile", "proposal-documents"],
    dialogLinkIds: ["applicant-profile"],
  },
  cptNmr: {
    defaultRoleType: "CPT Data Entry NMR User",
    linkIds: ["applicant-profile"],
    dialogLinkIds: ["applicant-profile"],
  },
  cptMr: {
    defaultRoleType: "CPT Data Entry MR User",
    linkIds: ["applicant-profile"],
    dialogLinkIds: ["applicant-profile"],
  },
  preLogin: {
    defaultRoleType: "PreLogin User",
    linkIds: ["previous-policies"],
    dialogLinkIds: [],
  },
};
