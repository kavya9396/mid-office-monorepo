export interface ScreenQuickLinksConfig {
  defaultRoleType: string;
}

export type GroupQuickLinksScreen = "dvt" | "guw" | "dptNmr" | "dptMr" | "refCmo" | "mas" | "preIssuanceDVT";

/**
 * Per-screen Quick Links settings. The links themselves (which ones and their labels) are not
 * configured here: they come from the DRS `subSections` (`record.quickLinks.items`).
 */
export const GROUP_QUICK_LINKS_CONFIG: Record<
  GroupQuickLinksScreen,
  ScreenQuickLinksConfig
> = {
  dvt: { defaultRoleType: "DVT User" },
  dptNmr: { defaultRoleType: "Group Data Entry NMR User" },
  dptMr: { defaultRoleType: "Group Data Entry MR User" },
  preIssuanceDVT: { defaultRoleType: "Pre Issuance DVT User" },
  guw: { defaultRoleType: "GUW User" },
  refCmo: { defaultRoleType: "REF CMO" },
  mas: { defaultRoleType: "MAS User" },
};
