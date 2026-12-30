function readFlag(value: string | undefined): string {
  return value?.trim() ?? "";
}

function requiredUrl(value: string | undefined, name: string): string {
  const url = value?.trim() ?? "";
  if (url.length === 0) {
    throw new Error(`${name} is not configured.`);
  }
  return url;
}

/** Shared by Common, Retail, and Group. False only when VITE_USE_MOCK is exactly "false". */
export const useMock = readFlag(import.meta.env.VITE_USE_MOCK) !== "false";

/** True only when VITE_USE_APIGEE is exactly "true". Read on each call so .env is the switch. */
export function isApigeeMode(): boolean {
  return readFlag(import.meta.env.VITE_USE_APIGEE).toLowerCase() === "true";
}

/** Full auth URLs from .env. Read on use so mock mode does not require them. */
export const authUrls = {
  get login(): string {
    // VITE_USE_APIGEE=true uses the Apigee login URL. Otherwise the mid-office IAM URL.
    return isApigeeMode()
      ? requiredUrl(import.meta.env.VITE_APIGEE_AUTH_LOGIN_API, "VITE_APIGEE_AUTH_LOGIN_API")
      : requiredUrl(import.meta.env.VITE_AUTH_LOGIN_API, "VITE_AUTH_LOGIN_API");
  },
  /** Apigee gateway JWT. Used only when `VITE_USE_APIGEE=true`. */
  get apigeeJwt(): string {
    return requiredUrl(import.meta.env.VITE_APIGEE_JWT_API, "VITE_APIGEE_JWT_API");
  },
  get forgotPassword(): string {
    return isApigeeMode()
      ? requiredUrl(
          import.meta.env.VITE_APIGEE_AUTH_FORGOT_PASSWORD_API,
          "VITE_APIGEE_AUTH_FORGOT_PASSWORD_API",
        )
      : requiredUrl(
          import.meta.env.VITE_AUTH_FORGOT_PASSWORD_API,
          "VITE_AUTH_FORGOT_PASSWORD_API",
        );
  },
  get resetPassword(): string {
    return isApigeeMode()
      ? requiredUrl(
          import.meta.env.VITE_APIGEE_AUTH_RESET_PASSWORD_API,
          "VITE_APIGEE_AUTH_RESET_PASSWORD_API",
        )
      : requiredUrl(
          import.meta.env.VITE_AUTH_RESET_PASSWORD_API,
          "VITE_AUTH_RESET_PASSWORD_API",
        );
  },
  get changePassword(): string {
    return isApigeeMode()
      ? requiredUrl(
          import.meta.env.VITE_APIGEE_AUTH_CHANGE_PASSWORD_API,
          "VITE_APIGEE_AUTH_CHANGE_PASSWORD_API",
        )
      : requiredUrl(
          import.meta.env.VITE_AUTH_CHANGE_PASSWORD_API,
          "VITE_AUTH_CHANGE_PASSWORD_API",
        );
  },
  get logout(): string {
    return isApigeeMode()
      ? requiredUrl(import.meta.env.VITE_APIGEE_AUTH_LOGOUT_API, "VITE_APIGEE_AUTH_LOGOUT_API")
      : requiredUrl(import.meta.env.VITE_AUTH_LOGOUT_API, "VITE_AUTH_LOGOUT_API");
  },
};

function configuredUrl(value: string | undefined): string {
  return value?.trim() ?? "";
}

/** Full landing-service URLs from .env (role-list, pool columns). Empty when unset — mock mode skips them. */
export const landingUrls = {
  get retailRoleList(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_ROLE_LIST_API)
      : configuredUrl(import.meta.env.VITE_RETAIL_ROLE_LIST_API);
  },
  get groupRoleList(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_ROLE_LIST_API)
      : configuredUrl(import.meta.env.VITE_GROUP_ROLE_LIST_API);
  },
  get retailPoolColumns(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_POOL_COLUMNS_API)
      : configuredUrl(import.meta.env.VITE_RETAIL_POOL_COLUMNS_API);
  },
  get retailPoolColumnsSave(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_POOL_COLUMNS_SAVE_API)
      : configuredUrl(import.meta.env.VITE_RETAIL_POOL_COLUMNS_SAVE_API);
  },
  get groupPoolColumns(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_POOL_COLUMNS_API)
      : configuredUrl(import.meta.env.VITE_GROUP_POOL_COLUMNS_API);
  },
  get groupPoolColumnsSave(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_POOL_COLUMNS_SAVE_API)
      : configuredUrl(import.meta.env.VITE_GROUP_POOL_COLUMNS_SAVE_API);
  },
  get retailCompleteTask(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_RETAIL_COMPLETE_TASK_API)
      : configuredUrl(import.meta.env.VITE_RETAIL_COMPLETE_TASK_API);
  },
  get groupCompleteTask(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_GROUP_COMPLETE_TASK_API)
      : configuredUrl(import.meta.env.VITE_GROUP_COMPLETE_TASK_API);
  },
  get claimTask(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_CLAIM_TASK_API)
      : configuredUrl(import.meta.env.VITE_CLAIM_TASK_API);
  },
};

/** Master-data service (shared Retail/Group reference lists). Empty when unset — mock mode skips it. */
export const masterUrls = {
  get masters(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_MASTERS_API)
      : configuredUrl(import.meta.env.VITE_MASTERS_API);
  },
};

/** IAM user lookup. Empty when unset — mock mode skips it. Normal mode appends `/{roleName}`; Apigee mode POSTs `{ param: roleName }`. */
export const userUrls = {
  get usersByRole(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_USERS_BY_ROLE_API)
      : configuredUrl(import.meta.env.VITE_USERS_BY_ROLE_API);
  },
  /** Non-LDAP user creation (POST). Empty when unset — mock mode skips it. */
  get userCreation(): string {
    return configuredUrl(import.meta.env.VITE_USER_CREATION_API);
  },
  /** User lookup (GET). The app appends `/{ntid}`. Empty when unset — mock mode skips it. */
  get userDetails(): string {
    return configuredUrl(import.meta.env.VITE_USER_DETAILS_API);
  },
  /** User access provision / save (POST). Empty when unset — mock mode skips it. */
  get userProvision(): string {
    return configuredUrl(import.meta.env.VITE_USER_PROVISION_API);
  },
};

/** BRE wrapper orchestrator (shared Retail / Group retrigger). */
export const breUrls = {
  get retrigger(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_BRE_RETRIGGER_API)
      : configuredUrl(import.meta.env.VITE_BRE_RETRIGGER_API);
  },
  /** Retail SUW Reinstatement BRE retrigger (different API from `retrigger`). Empty when unset. */
  get reinstatementRetrigger(): string {
    return configuredUrl(import.meta.env.VITE_REINSTATEMENT_BRE_RETRIGGER_API);
  },
};

/** UDS document-link fetch for View Medical / View Financial Documents. Empty when unset — mock mode skips it. */
export const udsDocumentUrls = {
  get fetch(): string {
    return configuredUrl(import.meta.env.VITE_UDS_DOCUMENT_FETCH_API);
  },
};

/** Request payload configuration for UDS / Reinsurer document fetch API (/api/v1/drs/reinsurer/doc/fetch). */
export const udsDocumentConfig = {
  typeMap: {
    medical: "medical",
    financial: "finance",
  } as const,
};

/** Search Application DRS fetch (shared Retail / Group). Empty when unset — mock mode skips it. */
export const searchApplicationUrls = {
  get fetch(): string {
    return configuredUrl(import.meta.env.VITE_SEARCH_APPLICATION_API);
  },
};

/** CMO decision fetch (HO CMO and Vendor CMO). Empty when unset — mock mode skips it. */
/** CMO decision fetch / save (HO CMO and Vendor CMO). Empty when unset — mock mode skips them. */
export const cmoDecisionUrls = {
  get fetch(): string {
    return configuredUrl(import.meta.env.VITE_CMO_DECISION_FETCH_API);
  },
  get save(): string {
    return configuredUrl(import.meta.env.VITE_CMO_DECISION_SAVE_API);
  },
};

/** MMT grievance fetch / save. Empty when unset — mock mode skips them. */
export const mmtGrievanceUrls = {
  get fetch(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_MMT_GRIEVANCE_FETCH_API)
      : configuredUrl(import.meta.env.VITE_MMT_GRIEVANCE_FETCH_API);
  },
  get save(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_MMT_GRIEVANCE_SAVE_API)
      : configuredUrl(import.meta.env.VITE_MMT_GRIEVANCE_SAVE_API);
  },
};
/** Pre Issuance CVT (Retail) fetch / save. Empty when unset — mock mode skips them. */
export const preIssuanceCvtUrls = {
  get fetch(): string {
    return configuredUrl(import.meta.env.VITE_RETAIL_PRE_ISSUANCE_SERVICE_FETCH);
  },
  get save(): string {
    return configuredUrl(import.meta.env.VITE_RETAIL_PRE_ISSUANCE_SERVICE_SAVE);
  },
};
/** Pre Issuance DVT (Group) fetch / save. Empty when unset — mock mode skips them. */
export const preIssuanceDvtUrls = {
  get fetch(): string {
    return configuredUrl(import.meta.env.VITE_GROUP_PRE_ISSUANCE_SERVICE_FETCH);
  },
  get save(): string {
    return configuredUrl(import.meta.env.VITE_GROUP_PRE_ISSUANCE_SERVICE_SAVE);
  },
};

/** TPA case-details fetch and realign. One URL each, called by the Retail and Group services. Empty when unset — mock mode skips them. */
/** Retail IT Task IT-ticket fetch. GET base URL; callers append `/{taskId}?lob=R`. Empty when unset — mock mode skips it. */
export const itApplicationUrls = {
  get fetch(): string {
    return configuredUrl(import.meta.env.VITE_IT_APPLICATION_API);
  },
};

/** TPA case-details fetch. Request body is `{ applicationNumber }` only. Empty when unset — mock mode skips it. */
export const tpaCaseDetailsUrls = {
  get fetch(): string {
    return configuredUrl(import.meta.env.VITE_TPA_CASE_DETAILS_FETCH_API);
  },
  get realign(): string {
    return configuredUrl(import.meta.env.VITE_TPA_REALIGN_API);
  },
};

/** Full Group DRS / Financial service URLs from .env. Empty when unset — mock mode skips them. */
export const groupBusinessUrls = {
  get drsData(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_DRS_DATA_API)
      : configuredUrl(import.meta.env.VITE_GROUP_DRS_DATA_API);
  },
  get drsDataSave(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_DRS_DATA_SAVE_API)
      : configuredUrl(import.meta.env.VITE_GROUP_DRS_DATA_API);
  },
  get uwDecision(): string {
    return configuredUrl(import.meta.env.VITE_GROUP_UW_DECISION_API);
  },
  get uwDecisionFetch(): string {
    return configuredUrl(import.meta.env.VITE_GROUP_UW_DECISION_FETCH_API);
  },
  get parallelDecision(): string {
    return configuredUrl(import.meta.env.VITE_GROUP_PARALLEL_DECISION_API);
  },
  get dvtValidation(): string {
    return configuredUrl(import.meta.env.VITE_GROUP_DVT_VALIDATION_API);
  },
  get claimAuditList(): string {
    return configuredUrl(import.meta.env.VITE_GROUP_CLAIM_AUDIT_LIST_API);
  },
  get reinsurerReferral(): string {
    return configuredUrl(import.meta.env.VITE_REINSURER_FETCH_API);
  },
  /** Reinsurer task screen fetch (after drs-data). Request body is `{ applicationNumber, lob, partyId }`. */
  get reinsurerFetch(): string {
    return configuredUrl(import.meta.env.VITE_REINSURER_FETCH_API);
  },
  /** Reinsurer task screen, second call: the Referral Sheet is mapped from this response. Request body is `{ applicationNumber, lob, partyId }`. */
  get reinsurerReferralFetch(): string {
    return configuredUrl(import.meta.env.VITE_REINSURER_REFERRAL_FETCH_API);
  },
  get referralSheetSave(): string {
    return configuredUrl(import.meta.env.VITE_REINSURER_REFERRAL_SHEET_SAVE_API);
  },
  /** Referral Sheet popup > Save, second call (POST with `applicationNumber` and `partyId` query params). */
  get referralSheetPdfUpload(): string {
    return configuredUrl(import.meta.env.VITE_REINSURER_REFERRAL_SHEET_PDF_UPLOAD_API);
  },
  /** Referral Sheet popup > Save: sends only the edited referral sheet fields. */
  get reinsurerReferralUpdate(): string {
    return configuredUrl(import.meta.env.VITE_REINSURER_REFERRAL_UPDATE_API);
  },
  get financialFetch(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_FINANCIAL_FETCH_API)
      : configuredUrl(import.meta.env.VITE_FINANCIAL_FETCH_API);
  },
  get financialSave(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_FINANCIAL_SAVE_API)
      : configuredUrl(import.meta.env.VITE_FINANCIAL_SAVE_API);
  },
  get medicalFetch(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_MEDICAL_FETCH_API)
      : configuredUrl(import.meta.env.VITE_MEDICAL_FETCH_API);
  },
  get medicalSave(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_MEDICAL_SAVE_API)
      : configuredUrl(import.meta.env.VITE_MEDICAL_SAVE_API);
  },
};

/** Full Retail DRS service URLs from .env. Empty when unset — mock mode skips them. */
export const retailBusinessUrls = {
  get drsData(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_DRS_DATA_API)
      : configuredUrl(import.meta.env.VITE_RETAIL_DRS_DATA_API);
  },
  get drsDataSave(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_DRS_DATA_SAVE_API)
      : configuredUrl(import.meta.env.VITE_RETAIL_DRS_DATA_API);
  },
  get financialFetch(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_FINANCIAL_FETCH_API)
      : configuredUrl(import.meta.env.VITE_FINANCIAL_FETCH_API);
  },
  get financialSave(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_FINANCIAL_SAVE_API)
      : configuredUrl(import.meta.env.VITE_FINANCIAL_SAVE_API);
  },
  get medicalFetch(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_MEDICAL_FETCH_API)
      : configuredUrl(import.meta.env.VITE_MEDICAL_FETCH_API);
  },
  get medicalSave(): string {
    return isApigeeMode()
      ? configuredUrl(import.meta.env.VITE_APIGEE_MEDICAL_SAVE_API)
      : configuredUrl(import.meta.env.VITE_MEDICAL_SAVE_API);
  },
  get cvtValidation(): string {
    return configuredUrl(import.meta.env.VITE_RETAIL_CVT_VALIDATION_API);
  },
  /** UW Guidelines Save: the reasons / remarks picked for the validation rows. */
  get uwGuidelinesSave(): string {
    return configuredUrl(import.meta.env.VITE_RETAIL_UW_GUIDELINES_SAVE_API);
  },
  get uwDecisionFetch(): string {
    return configuredUrl(import.meta.env.VITE_RETAIL_UW_DECISION_FETCH_API);
  },
  get uwDecision(): string {
    return configuredUrl(import.meta.env.VITE_RETAIL_UW_DECISION_API);
  },
  get parallelDecision(): string {
    return configuredUrl(import.meta.env.VITE_RETAIL_PARALLEL_DECISION_API);
  },
  get claimAuditList(): string {
    return configuredUrl(import.meta.env.VITE_RETAIL_CLAIM_AUDIT_LIST_API);
  },
  get reinsurerReferral(): string {
    return configuredUrl(import.meta.env.VITE_REINSURER_FETCH_API);
  },
  /** Reinsurer task screen fetch (after drs-data). Request body is `{ applicationNumber, lob, partyId }`. */
  get reinsurerFetch(): string {
    return configuredUrl(import.meta.env.VITE_REINSURER_FETCH_API);
  },
  get reinsurerReferralFetch(): string {
    return configuredUrl(import.meta.env.VITE_REINSURER_REFERRAL_FETCH_API);
  },
  get referralSheetSave(): string {
    return configuredUrl(import.meta.env.VITE_REINSURER_REFERRAL_SHEET_SAVE_API);
  },
  /** Referral Sheet popup > Save, second call (POST with `applicationNumber` and `partyId` query params). */
  get referralSheetPdfUpload(): string {
    return configuredUrl(import.meta.env.VITE_REINSURER_REFERRAL_SHEET_PDF_UPLOAD_API);
  },
  /** Referral Sheet popup > Save: sends only the edited referral sheet fields. */
  get reinsurerReferralUpdate(): string {
    return configuredUrl(import.meta.env.VITE_REINSURER_REFERRAL_UPDATE_API);
  },
  /** Retail SUW Reinstatement PDR (Personal Health Declaration) save. Empty when unset — mock mode skips it. */
  get pdrSave(): string {
    return configuredUrl(import.meta.env.VITE_RETAIL_PDR_SAVE_API);
  },
};

/** NSDL external-event-service URLs from .env. Empty when unset — mock mode skips them. */
export const nsdlUrls = {
  get panValidate(): string {
    return configuredUrl(import.meta.env.VITE_NSDL_PAN_VALIDATE_API);
  },
};

/** RTK base URL when each request uses a full URL from `landingUrls` or `authUrls`. */
export const absoluteApiBaseUrl = "";
