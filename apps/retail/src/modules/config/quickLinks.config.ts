import type { QuickLinkItem } from "@insurance-poc/common/quick-links";

export interface ScreenQuickLinksConfig {
  items: QuickLinkItem[];
  defaultRoleType: string;
}

export type RetailQuickLinksScreen = "cuw" | "cmo" | "reinstatement" | "mas";


/** Which quick links each Retail screen shows. Every link opens as a new page. */
export const RETAIL_QUICK_LINKS_CONFIG: Record<
  RetailQuickLinksScreen,
  ScreenQuickLinksConfig
> = {
  cuw: {
    items: [
      { id: "applicant-profile", label: "Applicant Profile" },
      { id: "proposal-documents", label: "Proposal Form & Documents" },
      { id: "previous-policies", label: "Previous Policies" },
      { id: "open-tasks", label: "Open Tasks" },
      { id: "risk-details", label: "Risk Details" },
      { id: "audit-trail", label: "Audit Trail" },
      { id: "raise-grievance", label: "Raise Grievance" },
    ],
    defaultRoleType: "CUW User",
  },
  cmo: {
    items: [
      { id: "applicant-profile", label: "Applicant Profile" },
      { id: "previous-policies", label: "Previous Policies" },
      { id: "open-tasks", label: "Open Tasks" },
    ],
    defaultRoleType: "CMO User",
  },
  // PDR Section exists only on the SUW Reinstatement screen; it replaces Open Tasks.
  reinstatement: {
    items: [
      { id: "applicant-profile", label: "Applicant Profile" },
      { id: "proposal-documents", label: "Proposal Form & Documents" },
      { id: "previous-policies", label: "Previous Policies" },
      { id: "pdr-section", label: "PDR Section" },
      { id: "risk-details", label: "Risk Details" },
      { id: "audit-trail", label: "Audit Trail" },
      { id: "raise-grievance", label: "Raise Grievance" },
    ],
    defaultRoleType: "RETAIL_REINSTATEMENT_TASK",
  },
  mas: {
    items: [
      { id: "proposal-documents", label: "Proposal Form & Documents" },
      { id: "audit-trail", label: "Audit Trail" },
      { id: "raise-grievance", label: "Raise Grievance" },
    ],
    defaultRoleType: "MAS User",
  },
};
