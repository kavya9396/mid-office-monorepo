export interface ScreenQuickLinksConfig {
  defaultRoleType: string;
}

export type RetailQuickLinksScreen = "cuw" | "cmo" | "reinstatement" | "mas";

/**
 * Per-screen Quick Links settings. The links themselves (which ones and their labels) are not
 * configured here: they come from the DRS `subSections` (`record.quickLinks.items`).
 */
export const RETAIL_QUICK_LINKS_CONFIG: Record<
  RetailQuickLinksScreen,
  ScreenQuickLinksConfig
> = {
  cuw: { defaultRoleType: "CUW User" },
  cmo: { defaultRoleType: "CMO User" },
  reinstatement: { defaultRoleType: "RETAIL_REINSTATEMENT_TASK" },
  mas: { defaultRoleType: "MAS User" },
};
