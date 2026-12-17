import { getDrsRole, getDrsRoleType } from "@insurance-poc/utils";

export interface GroupDrsTaskConfig {
  roleType: string;
  screenType: string;
  businessType: string;
}

const GUW_INFORMAL_TASK_CONFIG: GroupDrsTaskConfig = {
  roleType: "GUW_TASK",
  screenType: "GUW_INFORMAL",
  businessType: "GROUP",
};

const GUW_FORMAL_TASK_CONFIG: GroupDrsTaskConfig = {
  roleType: "GUW_TASK",
  screenType: "GUW_FORMAL",
  businessType: "GROUP",
};

const HOD_TASK_CONFIG: GroupDrsTaskConfig = {
  roleType: "HOD_TASK",
  screenType: "HOD",
  businessType: "GROUP",
};

const SR_UW_TASK_CONFIG: GroupDrsTaskConfig = {
  roleType: "SR_UW_TASK",
  screenType: "SRUW",
  businessType: "GROUP",
};

export const GROUP_DRS_TASK_CONFIG: Record<string, GroupDrsTaskConfig> = {
  // Informal GUW (task name GUW_TASK with role GROUP_GUW_USER)
  GUW_TASK: GUW_INFORMAL_TASK_CONFIG,
  GROUP_GUW_USER: GUW_INFORMAL_TASK_CONFIG,
  GROUP_GUW_INFORMAL_USER: GUW_INFORMAL_TASK_CONFIG,
  GUW_INFORMAL: GUW_INFORMAL_TASK_CONFIG,

  // Formal GUW (task name GUW_TASK with role GROUP_FORMAL_GUW_USER)
  GROUP_FORMAL_GUW_USER: GUW_FORMAL_TASK_CONFIG,
  GROUP_GUW_FORMAL_USER: GUW_FORMAL_TASK_CONFIG,
  GUW_FORMAL_TASK: GUW_FORMAL_TASK_CONFIG,
  GUW_FORMAL: GUW_FORMAL_TASK_CONFIG,

  // HOD / Sr UW return the same DRS response as GUW.
  HOD_TASK: HOD_TASK_CONFIG,
  HOD: HOD_TASK_CONFIG,
  SR_UW_TASK: SR_UW_TASK_CONFIG,
  SR_UW: SR_UW_TASK_CONFIG,
  DVT_TASK: {
    roleType: "DVT_TASK",
    screenType: "DVT_INFORMAL",
    businessType: "GROUP",
  },
  GRIEVANCE_TASK: {
    roleType: "GRIEVANCE_TASK",
    screenType: "MMT",
    businessType: "GROUP",
  },
  MMT_TASK: {
    roleType: "MMT_TASK",
    screenType: "TPA",
    businessType: "GROUP",
  },
  REF_CMO_TASK: {
    roleType: "REF_CMO_TASK",
    screenType: "REF_CMO",
    businessType: "GROUP",
  },
  // Inbox task is CMO_TASK. Special and Referral still open this screen. HO_CMO_TASK is the previous task name.
  CMO_TASK: {
    roleType: "CMO_TASK",
    screenType: "HO_CMO",
    businessType: "GROUP",
  },
  VENDOR_CMO_TASK: {
    roleType: "VENDOR_CMO_TASK",
    screenType: "VENDOR_CMO",
    businessType: "GROUP",
  },
  REINSURER_TASK: {
    roleType: "REINSURER_TASK",
    screenType: "REINSURER",
    businessType: "GROUP",
  },
  GROUP_DATA_ENTRY_NMR_TASK: {
    roleType: "GROUP_DATA_ENTRY_NMR_TASK",
    screenType: "GRP_DE_NMR",
    businessType: "GROUP",
  },
  GROUP_DATA_ENTRY_MR_TASK: {
    roleType: "GROUP_DATA_ENTRY_MR_TASK",
    screenType: "GRP_DE_MR",
    businessType: "GROUP",
  },
  PRE_ISSUANCE_DVT_TASK: {
    roleType: "PRE_ISSUANCE_DVT_TASK",
    screenType: "PRE_ISSUANCE_DVT",
    businessType: "GROUP",
  },
  MAS_TASK: {
    roleType: "MAS_TASK",
    screenType: "MAS",
    businessType: "GROUP",
  },
    MER_TASK: {
    roleType: "MER_TASK",
    screenType: "TELE_MER",
    businessType: "GROUP",
  }
};

export const DEFAULT_GROUP_DRS_TASK_CONFIG: GroupDrsTaskConfig = {
  roleType: "DVT",
  screenType: "DVT_INFORMAL",
  businessType: "Group",
};

/** Config of the `roleType` or `role` the role-list API returned; `undefined` when that role has no config entry. */
export function findGroupDrsTaskConfig(roleType?: string): GroupDrsTaskConfig | undefined {
  const key = roleType?.trim().toUpperCase() ?? "";
  if (key && (key === "GUW_TASK" || key === "GUW")) {
    const sessionRole = getDrsRole().trim().toUpperCase();
    if (sessionRole && GROUP_DRS_TASK_CONFIG[sessionRole]) {
      return GROUP_DRS_TASK_CONFIG[sessionRole];
    }
  }
  return key === "" ? undefined : GROUP_DRS_TASK_CONFIG[key];
}

export function getGroupDrsTaskConfig(roleOrTaskType?: string): GroupDrsTaskConfig {
  if (!roleOrTaskType) {
    const sessionRole = getDrsRole().trim().toUpperCase();
    if (sessionRole && GROUP_DRS_TASK_CONFIG[sessionRole]) {
      return GROUP_DRS_TASK_CONFIG[sessionRole];
    }
    const sessionRoleType = getDrsRoleType().trim().toUpperCase();
    if (sessionRoleType && GROUP_DRS_TASK_CONFIG[sessionRoleType]) {
      return GROUP_DRS_TASK_CONFIG[sessionRoleType];
    }
    return DEFAULT_GROUP_DRS_TASK_CONFIG;
  }
  const key = roleOrTaskType.trim().toUpperCase();
  if (key === "GUW_TASK" || key === "GUW") {
    const sessionRole = getDrsRole().trim().toUpperCase();
    if (sessionRole && GROUP_DRS_TASK_CONFIG[sessionRole]) {
      return GROUP_DRS_TASK_CONFIG[sessionRole];
    }
  }
  return GROUP_DRS_TASK_CONFIG[key] ?? DEFAULT_GROUP_DRS_TASK_CONFIG;
}
