export interface RetailDrsTaskConfig {
  roleType: string;
  screenType: string;
  businessType: string;
}

const HOD_TASK_CONFIG: RetailDrsTaskConfig = {
  roleType: "HOD_TASK",
  screenType: "HOD",
  businessType: "RETAIL",
};

const SR_UW_TASK_CONFIG: RetailDrsTaskConfig = {
  roleType: "SR_UW_TASK",
  screenType: "SRUW",
  businessType: "RETAIL",
};
const IT_TASK_CONFIG: RetailDrsTaskConfig = {
  roleType: "IT_TASK",
  screenType: "IT",
  businessType: "RETAIL",
};

export const RETAIL_DRS_TASK_CONFIG: Record<string, RetailDrsTaskConfig> = {
  CUW_TASK: {
    roleType: "CUW_TASK",
    screenType: "CUW",
    businessType: "RETAIL",
  },
  // HOD / Sr UW return the same DRS response as CUW.
  HOD_TASK: HOD_TASK_CONFIG,
  HOD: HOD_TASK_CONFIG,
  SR_UW_TASK: SR_UW_TASK_CONFIG,
  SR_UW: SR_UW_TASK_CONFIG,

  REINSTATEMENT_TASK: {
    roleType: "REINSTATEMENT_TASK",
    screenType: "REINSTATEMENT",
    businessType: "RETAIL",
  },
  SUW_TASK: {
    roleType: "SUW_TASK",
    screenType: "SUW",
    businessType: "RETAIL",
  },
  CVT_TASK: {
    roleType: "CVT_TASK",
    screenType: "CVT",
    businessType: "RETAIL",
  },
  CPT_DATA_ENTRY_NMR_TASK: {
    roleType: "CPT_DATA_ENTRY_NMR_TASK",
    screenType: "CPT_DE_NMR",
    businessType: "RETAIL",
  },
  CPT_DATA_ENTRY_MR_TASK: {
    roleType: "CPT_DATA_ENTRY_MR_TASK",
    screenType: "CPT_DE_MR",
    businessType: "RETAIL",
  },
  PIVV_TASK: {
    roleType: "PIVV_TASK",
    screenType: "PIVV",
    businessType: "RETAIL",
  },
  GRIEVANCE_TASK: {
    roleType: "GRIEVANCE_TASK",
    screenType: "MMT",
    businessType: "RETAIL",
  },
  MMT_TASK: {
    roleType: "MMT_TASK",
    screenType: "TPA",
    businessType: "RETAIL",
  },
  // Inbox task is CMO_TASK. Special and Referral still open this screen. HO_CMO_TASK is the previous task name.
  CMO_TASK: {
    roleType: "CMO_TASK",
    screenType: "HO_CMO",
    businessType: "RETAIL",
  },
  VENDOR_CMO_TASK: {
    roleType: "VENDOR_CMO_TASK",
    screenType: "VENDOR_CMO",
    businessType: "RETAIL",
  },
  REF_CMO_TASK: {
    roleType: "REF_CMO_TASK",
    screenType: "REF_CMO",
    businessType: "RETAIL",
  },
  // Reinsurer tasks open the Reinsurer screen, which loads its own record (no DRS task config needed).
  REINSURER_TASK: {
    roleType: "REINSURER_TASK",
    screenType: "REINSURER",
    businessType: "RETAIL",
  },
  PRE_LOGIN_CUW_TASK: {
    roleType: "PRE_LOGIN_CUW_TASK",
    screenType: "PRELOGIN",
    businessType: "RETAIL",
  },
   PRE_ISSUANCE_CVT_TASK: {
    roleType: "PRE_ISSUANCE_CVT_TASK",
    screenType: "PRE_ISSUANCE_CVT",
    businessType: "RETAIL",
   },
  IT_TASK: IT_TASK_CONFIG,
  IT_EXCEPTIONAL_TASK: IT_TASK_CONFIG,
  MAS_TASK: {
    roleType: "MAS_TASK",
    screenType: "MAS",
    businessType: "RETAIL",
  },
  TELE_MER_TASK: {
    roleType: "TELE_MER_TASK",
    screenType: "TELE_MER",
    businessType: "RETAIL",
  },
  TELE_MER: {
    roleType: "TELE_MER",
    screenType: "TELE_MER",
    businessType: "RETAIL",
  },
  CVT_REINSTATEMENT_TASK: {
    roleType: "CVT_REINSTATEMENT_TASK",
    screenType: "CVT_REINSTATEMENT",
    businessType: "RETAIL",
  },
};

export const DEFAULT_RETAIL_DRS_TASK_CONFIG: RetailDrsTaskConfig = RETAIL_DRS_TASK_CONFIG.CVT_TASK;

/** Config of the `roleType` the role-list API returned; `undefined` when that role has no config entry. */
export function findRetailDrsTaskConfig(roleType?: string): RetailDrsTaskConfig | undefined {
  const key = roleType?.trim().toUpperCase() ?? "";
  return key === "" ? undefined : RETAIL_DRS_TASK_CONFIG[key];
}

export function getRetailDrsTaskConfig(roleOrTaskType?: string): RetailDrsTaskConfig {
  if (!roleOrTaskType) return DEFAULT_RETAIL_DRS_TASK_CONFIG;
  const key = roleOrTaskType.trim().toUpperCase();
  return RETAIL_DRS_TASK_CONFIG[key] ?? DEFAULT_RETAIL_DRS_TASK_CONFIG;
}
