import { useState, useEffect, useRef, type ReactElement } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import {
  CustomButton,
  CustomCheckbox,
  CustomDialog,
  CustomMultiSelect,
  CustomRadioGroup,
  CustomSearchSelect,
  CustomSelect,
  CustomTextField,
  CustomTooltip,
  CustomSnackbar,
  DeleteIcon,
  EditIcon,
  DangerIcon,
  EyeIcon,
  InfoIcon,
  InfomationIcon,
  NoteIcon,
  TaskIcon,
} from "@insurance-poc/ui";
import { replaceUrl, retailPaths } from "@insurance-poc/routes";
import { ValidationList } from "@insurance-poc/common/validation-list";
import {
  ReferralSheetDialog,
  toReferralSheetRequest,
  toReinsurerReferralSaveRequest,
  type ReferralSheetForm,
} from "@insurance-poc/common/referral-sheet";
import { getDrsRoleType, getDrsTaskIds, getMasterList, getSessionUser } from "@insurance-poc/utils";
import {
  findPendingValidationMessage,
  readCuwCaseDecisionOptions,
  type CuwRequiredValidations,
  CUW_ASSIGNEE_ROLE,
  assigneeRoleForReferTo,
  assigneeRoleForReferralRow,
  cuwReferralKindOf,
  isCuwReferralKind,
  readCuwReferralCodes,
  readCuwReferralOptions,
  type CuwReferralCodes,
  type CuwReferralKind,
  buildCuwCounterSignParallelDecisionRequest,
  buildCuwReferralParallelDecisionRequests,
  buildCuwValidationProducts,
  buildCuwUwDecisionRequest,
  hasCuwDecisionProducts,
  CUW_UW_DECISION_SCREEN_TYPE,
  CUW_LOB,
  type CuwAssigneeOption,
  buildCuwUwDecisionMappingRequest,
  fetchCuwDecisionCodeOptions,
  type CuwDecisionCodeOption,
  clearCuwSubmittedDecision,
  loadCuwSubmittedDecision,
  saveCuwSubmittedDecision,
  toCuwValidationRequest,
  toCuwUwGuidelinesSaveRequest,
  type CuwGuidelineCategory,
  type CuwPartyValidationRow,
  type CuwProductDetail,
  type CuwSavedValidationRow,
  type CuwSubmittedDecision,
  type CuwValidationResult,
  type CuwValidationRow,
} from "../../services/drsService";
import {
  useGetCuwUwDecisionMutation,
  useGetReinsurerReferralQuery,
  useSaveReferralSheetMutation,
  useUploadReferralSheetPdfMutation,
  useSaveReinsurerReferralMutation,
  useSaveCuwUwGuidelinesMutation,
  useGetUsersByRoleQuery,
  useSaveCuwParallelDecisionMutation,
} from "../../services/drsApi";
import { useValidateCuwDecisionMutation } from "../../services/cvtValidationApi";
import type { RequirementItem } from "@insurance-poc/common/requirement-mgmt";
import { isReferralAvailableForFupCodes, readFupCodes } from "@insurance-poc/common/referral-fup-codes";
import type { MmtGrievanceMemberContext } from "../../services/mmtGrievanceService";
import type { RaiseGrievanceData } from "../drs/quickLinksData";
import { CuwRaiseGrievanceDialog } from "./CuwRaiseGrievanceDialog";

export interface CuwUwSummaryField {
  label: string;
  value?: string;
}

/** Raise Grievance screen inputs; the MMT Grievance referral row is shown only when this is passed. */
export interface CuwUwGrievanceConfig {
  context: MmtGrievanceMemberContext;
  data?: RaiseGrievanceData;
  requirements?: readonly RequirementItem[];
}

export interface CuwUwPanelProps {
  /**
   * Requirement Management rows of the member. Raise Referral offers Tele MER, Video MER, CMO, Risk and Accuity
   * only when a requirement has one of their FUP codes.
   */
  requirements?: readonly RequirementItem[];
  /** Enables the MMT Grievance referral row (Edit opens the Raise Grievance screen). */
  grievance?: CuwUwGrievanceConfig;
  /** Member's `product_details` rows; the Decision Details table and the `productCode` sent to the APIs come from here. */
  products?: CuwProductDetail[];
  /** Used to hold the submitted decision (and UW guidelines) in the browser session. */
  applicationNo?: string;
  /** Application number of the DRS API response; sent to the `uw-decision` API (falls back to `applicationNo`). */
  drsApplicationNo?: string;
  /** DRS `caseType`; sent as `dataEntry` to the `uw_decision_mapping` master when loading Decision Codes. */
  caseType?: string;
  /**
   * Member's `partyId`. When set (member-level DRS), submitting a decision saves it through the
   * `uw-decision` API. Omit on the case-level summary.
   */
  partyId?: string;
  /** Session key for the held decision; defaults to applicationNo (the summary page uses its own). */
  storageKey?: string;
  /**
   * Claim Audit / Special Remarks rows that must be validated (Validate button in their dialogs) before the main
   * Submit is allowed. Validate clicks are read for the logged-in user under `storageKey ?? applicationNo`.
   */
  requiredValidations?: CuwRequiredValidations;
  /**
   * Case UW Decision code derived from the member decisions (member summary page). When it changes, the
   * dropdown follows it and any decision held for this panel is dropped. `undefined` = not derived.
   */
  derivedDecision?: string;
  /** Disables the Case UW Decision dropdown and shows its code in a read-only Decision Code field. */
  decisionReadOnly?: boolean;
  /** Where to go after a successful final submit (inbox, or the member summary page for multi-life). */
  redirectUrl?: string;
  breOverallDecision?: string;
  breOverallRemarks?: string;
  /**
   * Optional custom summary fields shown on the left card (e.g. Financial Decision, Medical Decision, LumiQ Decision).
   * When omitted, BRE Overall Decision / Remarks are shown.
   */
  summaryFields?: CuwUwSummaryField[];
  /**
   * Optional custom action decisions shown below the Case UW Decision dropdown.
   * When omitted, defaults to [{ value: "REFERRAL", label: "Raise Referral" }, { value: "HOLD", label: "Hold" }, { value: "APPROVER", label: "Counter Sign" }].
   */
  actionOptions?: { value: string; label: string }[];
  /** Callback when an action button or action decision is clicked */
  onActionClick?: (value: string) => void;
  initialSubmittedDecision?: CuwSubmittedDecision;
  /** Referral Sheet prefilled from the DRS record; "Generate Referral Sheet" opens it (no fetch API). */
  referralSheet?: ReferralSheetForm;
  onDecisionSubmit: (decision: string, remarks: string) => void;
  /**
   * Incremented each time a grievance is raised from an external source (e.g. Quick Links).
   * When this number increases, the panel automatically opens the Raise Referral popup with
   * MMT Grievance pre-selected and locked.
   */
  externalGrievanceRaised?: number;
  /** Requirement Management has unsaved edits: the main Submit is blocked until they are saved. */
  requirementsDirty?: boolean;
}

interface CounterOfferRow {
  id: string;
  productName: string;
  isRider: boolean;
  productType: string;
  type: string;
  bstdCode: string;
  sa: string;
  changedSa: string;
  pt: string;
  changedPt: string;
  loadingClass: string;
  loadingReason: string;
  isUserAdded?: boolean;
}

interface SubmittedField {
  label: string;
  value: string;
  wide?: boolean;
}

interface SubmittedDecision {
  fields: SubmittedField[];
  reconsiderationFields: SubmittedField[];
  remarks: string;
  counterOfferRows: CounterOfferRow[];
  showBstdColumn: boolean;
  reinsurerRows: { code: string; systemName: string; uwName: string }[];
  documentRows: { name: string; assigned: boolean[] }[];
  /** Static guidelines of snapshots saved before the validation API; new snapshots keep this empty. */
  guidelines: GuidelineRow[];
  /** UW Guidelines rows from the validation API, with the justifications the user saved. */
  validationRows?: CuwSavedValidationRow[];
  referralRows?: {
    target: string;
    label: string;
    selected: boolean;
    reason: string;
    remarks: string;
    assignedTo: string;
  }[];
  grievancesRaised?: number;
}

/** "XXE - Counter Offer with Exclusion" -> "XXE" (the code is the part before the first " - "). */
const codeOfDecisionCodeText = (text: string) => text.split(" - ")[0].trim();

/** Case UW Decisions that show the Decision Code dropdown (options from the `uw_decision_mapping` master). */
const DECISION_CODE_DECISIONS = new Set(["STD", "BOR_STD", "REJ", "DC", "POSTP", "CO", "EP"]);

// Case UW Decision options come from master data (misc / CUW_TERM_DESC) via `readCuwCaseDecisionOptions`.
// Read at render time (like the DVT decision options), not at module load, because the master data is only
// in session after login.
const readDecisionOptions = readCuwCaseDecisionOptions;

/** Reason options of the given master `misc` types, in that order, from the post-login master data. */
const readReasonOptions = (types: string[]) =>
  types.flatMap((type) =>
    getMasterList("misc", type)
      .filter((entry) => entry.isActive === "Y")
      .map((entry) => {
        const text = entry.value ?? entry.description;
        return { value: text, label: text };
      }),
  );

/**
 * Options of the first master `misc` type that has active entries (the master mock still carries the
 * older CUW_RECONS_* names, so they are the fallback for CUW_REJ_RECONS_*).
 */
const readFirstAvailableMiscOptions = (types: string[]) => {
  for (const type of types) {
    const options = getMasterList("misc", type)
      .filter((entry) => entry.isActive === "Y")
      .map((entry) => {
        const text = entry.value ?? entry.description;
        return { value: text, label: text };
      });
    if (options.length > 0) return options;
  }
  console.warn(`[CuwUwPanel] No active master "misc" entries for type(s): ${types.join(", ")}`);
  return [];
};

const readPostponementPeriodOptions = () => readFirstAvailableMiscOptions(["POSTPONE_PERIOD"]);

/** Terminal decisions that show the Risk Finding dropdown (every terminal decision except STD / BOR_STD). */
const RISK_FINDING_DECISIONS = new Set(["REJ", "DC", "POSTP", "CO", "EP"]);
const readRiskFindingOptions = () => readFirstAvailableMiscOptions(["RISK_FINDINGS"]);

// Decision Details "Type" master `misc` type per decision.
const TYPE_MASTER_BY_DECISION: Record<string, string | undefined> = {
  BOR_STD: "CUW_BSTD_TYPE",
  EP: "CUW_EP_TYPE",
  CO: "CUW_CO_TYPE",
};

/**
 * Decision Details "Type" options from master data: Borderline Standard -> CUW_BSTD_TYPE;
 * Extra Premium -> CUW_EP_TYPE; Counter Offer -> CUW_CO_TYPE. "Deny Rider" is offered for rider rows only.
 * For Borderline Standard, "Standard" is offered for rider rows only (base rows get only "Borderline Standard").
 */
const readCounterOfferTypeOptions = (decision: string, isRider: boolean, hasRiders: boolean) => {
  const masterType = TYPE_MASTER_BY_DECISION[decision];
  if (!masterType) return [];
  return readFirstAvailableMiscOptions([masterType]).filter((option) => {
    const val = (option.value ?? "").trim().toLowerCase();
    const lbl = (option.label ?? "").trim().toLowerCase();
    const isDenyRider = val === "deny rider" || val === "deny_rider" || lbl === "deny rider";
    const isStandard = val === "standard" || val === "std" || lbl === "standard";

    if (isDenyRider && !isRider) return false;
    if (decision === "BOR_STD" && isStandard && !isRider) return false;
    // No riders on the case: Counter Offer / Extra Premium must not offer the Standard / Borderline Standard decisions as a Type
    const isBorderlineStandard = val === "borderline standard" || val === "bstd" || lbl === "borderline standard";
    if (!hasRiders && (decision === "CO" || decision === "EP") && (isStandard || isBorderlineStandard)) return false;
    // Extra Premium on a base-only case: only the Extra Premium (loading) types are allowed
    if (!hasRiders && decision === "EP" && !isLoadingType(option.value ?? "")) return false;
    return true;
  });
};

/**
 * Loading Class master `misc` type for a Decision Details "Type", derived from the Extra Premium Type master
 * (CUW_EP_TYPE): loading types are the entries whose code ends with _LOAD (e.g. MED_LOAD, FE_LOAD, SM_LOAD),
 * and their class list is CUW_<code prefix>_LOAD_CLS (Medical Loading -> CUW_EP_LOAD_CLS, FE Loading ->
 * CUW_FE_LOAD_CLS, Smoker Loading -> CUW_SM_LOAD_CLS).
 */
const LOADING_TYPE_CODE_SUFFIX = "_LOAD";
const MEDICAL_LOADING_CODE_PREFIX = "MED";

const readLoadingClassMasterType = (type: string): string | undefined => {
  const entry = getMasterList("misc", "CUW_EP_TYPE").find(
    (item) => item.isActive === "Y" && (item.value ?? item.description) === type && item.code.endsWith(LOADING_TYPE_CODE_SUFFIX),
  );
  if (!entry) return undefined;
  const prefix = entry.code.slice(0, -LOADING_TYPE_CODE_SUFFIX.length);
  return `CUW_${prefix === MEDICAL_LOADING_CODE_PREFIX ? "EP" : prefix}_LOAD_CLS`;
};

const isLoadingType = (type: string) => readLoadingClassMasterType(type) !== undefined;

// Loading Class / Loading Reason Code values are the master text (the `uw-decision` request carries the text).
const readLoadingClassOptions = (type: string) => {
  const masterType = readLoadingClassMasterType(type);
  return masterType ? readFirstAvailableMiscOptions([masterType]) : [];
};

// Loading Reason Code master `misc` type follows the loading type: Medical -> CUW_EP_LOAD_RSN_CODE,
// FE Loading -> CUW_FE_LOAD_RSN_CODE, Smoker Loading -> CUW_SM_LOAD_RSN_CODE.
const readLoadingReasonOptions = (type: string) => {
  const classMasterType = readLoadingClassMasterType(type);
  return classMasterType
    ? readFirstAvailableMiscOptions([classMasterType.replace(/_LOAD_CLS$/, "_LOAD_RSN_CODE")])
    : [];
};

const readHoldReasonOptions = () => readFirstAvailableMiscOptions(["CUW_HOLD_RSN"]);

// Counter Sign Refer To options from master `misc` type CUW_CS_REF_TO
const readReferToOptions = () => readFirstAvailableMiscOptions(["CUW_CS_REF_TO"]);

// Master code (e.g. CS_HOD) of the selected Counter Sign Refer To option; sent in the request payload
const readReferToCode = (referTo: string) =>
  getMasterList("misc", "CUW_CS_REF_TO").find(
    (entry) => entry.isActive === "Y" && (entry.value ?? entry.description) === referTo,
  )?.code ?? referTo;

// Counter Sign reasons depend on the selected Refer To (HOD / Sr UW)
const APPROVER_REASON_TYPE_BY_TARGET: Record<string, string | undefined> = {
  hod: "CUW_REF_HOD_CS",
  "sr uw": "CUW_REF_SRUW_CS",
  sruw: "CUW_REF_SRUW_CS",
  sr_uw: "CUW_REF_SRUW_CS",
  "senior uw": "CUW_REF_SRUW_CS",
};

const readApproverReasonOptions = (target: string) => {
  const type = APPROVER_REASON_TYPE_BY_TARGET[target.trim().toLowerCase()];
  return type ? readFirstAvailableMiscOptions([type]) : [];
};

const readReconsiderAfterOptions = () =>
  readFirstAvailableMiscOptions(["CUW_REJ_RECONS_AFTER", "CUW_RECONS_AFTER"]);

const readReconsiderReqTypeOptions = () =>
  readFirstAvailableMiscOptions(["CUW_REJ_RECONS_TYPE", "CUW_RECONS_TYPE"]);

// The master requirement type for "other" is "Others"; the free-text field opens for either spelling.
const isOtherRequirementType = (value: string) => /^others?$/i.test(value);

const readSmokerFlagOptions = () =>
  getMasterList("misc", "CUW_STD_SMOK")
    .filter((entry) => entry.isActive === "Y")
    .map((entry) => ({
      value: entry.value ?? entry.description,
      label: entry.value ?? entry.description,
    }));

// Decisions raised from the action buttons below the Case UW Decision dropdown
const ACTION_DECISION_OPTIONS = [
  { value: "REFERRAL", label: "Raise Referral" },
  { value: "HOLD", label: "Hold" },
  { value: "APPROVER", label: "Counter Sign" },
];

function resolveCuwUwDecisionDialogTitle(
  dialogStep: number,
  dialogDecision: string,
  labelForCode: (code: string) => string,
): string {
  if (dialogStep === 2) return "UW Guidelines";
  const actionLabel = ACTION_DECISION_OPTIONS.find((option) => option.value === dialogDecision)?.label;
  if (actionLabel) return actionLabel;
  const trimmed = dialogDecision.trim();
  if (trimmed.length > 0) return labelForCode(trimmed);
  return "Case UW Decision";
}

/**
 * Raise Referral "Refer To" rows from master `misc` type CUW_REF_TO, in master order: `value` is the master
 * `code` (the decision code that is sent), `label` the master value. Read at render time because the master data
 * is only in session after login.
 */
const readReferralTypeOptions = (includeMmtGrievance: boolean, fupCodes: ReadonlySet<string>) =>
  readCuwReferralOptions()
    // MMT Grievance needs the Raise Grievance screen inputs; without them the row is not offered
    .filter((option) => includeMmtGrievance || option.kind !== "MMT_GRIEVANCE")
    // These rows are offered only when Requirement Management has one of their FUP codes (shared config)
    .filter((option) => isReferralAvailableForFupCodes(option.kind, fupCodes))
    .map((option) => ({ value: option.value, label: option.label }));

// The referral rows are matched by the master code of their kind (codes come from `readCuwReferralCodes`)
const isKind = (codes: CuwReferralCodes, target: string, ...kinds: CuwReferralKind[]) =>
  kinds.some((kind) => isCuwReferralKind(codes, target, kind));

// Referral rows that exclude every other row (only Reinsurer cannot be used in parallel with other referrals)
const isExclusiveReferral = (codes: CuwReferralCodes, target: string) =>
  isKind(codes, target, "REINSURER");

// Assigned To is enabled only for these referral rows (Sr UW Opinion, HOD Opinion)
const isAssignableReferral = (codes: CuwReferralCodes, target: string) => isKind(codes, target, "HOD", "SR_UW");

// Assigned To dropdown is enabled for the opinion rows and for CMO / HO CMO (optional there)
const hasAssigneeDropdown = (codes: CuwReferralCodes, target: string) =>
  isKind(codes, target, "HOD", "SR_UW", "CMO", "HO_CMO");

// Referrals whose Reason dropdown is disabled
const isReasonDisabledReferral = (codes: CuwReferralCodes, target: string) =>
  isKind(codes, target, "ACCUITY", "CLAIM", "MMT_GRIEVANCE", "TELE_MER", "VMER", "RAISE_REQUIREMENT");

// Rows left alone by "select all": Tele MER / Video MER and HOD / Sr UW are mutually exclusive, MMT Grievance opens its own screen
const isSelectAllSkippedReferral = (codes: CuwReferralCodes, target: string) =>
  isKind(codes, target, "TELE_MER", "VIDEO_MER", "MMT_GRIEVANCE", "HOD", "SR_UW");

// MMT Grievance row: Edit opens the Raise Grievance screen; at least one grievance must be raised before Save
const MMT_GRIEVANCE_REQUIRED_MESSAGE = "Please raise at least one grievance for the MMT Grievance referral";

// Master `misc` type of the reason options of each referral kind (Sr UW Opinion has its own type)
const REFERRAL_REASON_MASTER_TYPE_BY_KIND: Partial<Record<CuwReferralKind, string>> = {
  IT: "CUW_REF_IT_RSN",
  REINSURER: "CUW_REF_REINS",
  HOD: "CUW_REF_HOD_OP",
  SR_UW: "CUW_REF_SRUW_OP",
  HO_CMO: "CUW_HO_CMO_RSN",
  CMO: "CUW_CMO_RSN",
  RISK: "CUW_REF_RSK",
  TELE_MER: "CUW_TELE_MER_RSN",
  VIDEO_MER: "CUW_VIDEO_MER_RSN",
  COPS: "CUW_REF_CVT_RSN",
};

const referralReasonMasterType = (codes: CuwReferralCodes, target: string) => {
  const kind = cuwReferralKindOf(codes, target);
  return kind ? REFERRAL_REASON_MASTER_TYPE_BY_KIND[kind] : undefined;
};

const hasReferralReasonOptions = (codes: CuwReferralCodes, target: string) =>
  !isReasonDisabledReferral(codes, target) && referralReasonMasterType(codes, target) !== undefined;

const readReferralReasonOptions = (codes: CuwReferralCodes, target: string) => {
  if (isReasonDisabledReferral(codes, target)) return [];
  const type = referralReasonMasterType(codes, target);
  return type ? readFirstAvailableMiscOptions([type]) : [];
};


type SubmittedReferralRow = NonNullable<SubmittedDecision["referralRows"]>[number];

/** `value` of the saved field with this label; undefined when the list or the field is missing. */
const fieldValueOf = (fields: readonly SubmittedField[] | undefined, label: string): string | undefined =>
  fields?.find((f) => f.label === label)?.value;

/** True for a non-empty list (narrows `undefined` away). */
const hasItems = <T,>(list: readonly T[] | undefined): list is readonly T[] =>
  list !== undefined && list.length > 0;


/** Picking a product refills its defaults and clears every field that depends on the previous product. */
function counterOfferRowForProduct(
  row: CounterOfferRow,
  products: readonly CuwProductDetail[],
  productName: string,
): CounterOfferRow {
  const product = products.find((p) => p.name === productName);
  const isRider = product ? Boolean(product.isRider || product.productType?.trim().toLowerCase() === "rider") : false;
  return {
    ...row,
    isRider,
    productType: product?.productType ?? (isRider ? "rider" : "base"),
    sa: product?.sa ?? "—",
    pt: product?.pt ?? "—",
    type: "",
    bstdCode: "",
    changedSa: "",
    changedPt: "",
    loadingClass: "",
    loadingReason: "",
  };
}

/** Picking a Type keeps only the dependent fields that apply to it and clears the rest. */
function counterOfferRowForType(row: CounterOfferRow, type: string): CounterOfferRow {
  return {
    ...row,
    loadingClass: "",
    bstdCode: type === "Borderline Standard" ? row.bstdCode : "",
    changedSa: type === "Reduce Cover" ? row.changedSa : "",
    changedPt: type === "Reduce PT" ? row.changedPt : "",
    loadingReason: isLoadingType(type) ? row.loadingReason : "",
  };
}

const CHANGED_PT_ABOVE_PT_MESSAGE = "Changed PT cannot be greater than PT.";

/** Reduce PT row whose Changed PT is greater than its PT. */
const isChangedPtAbovePt = (row: CounterOfferRow): boolean => {
  if (row.type !== "Reduce PT" || row.changedPt.trim() === "") return false;
  const changedPt = Number(row.changedPt);
  const pt = Number(row.pt);
  return Number.isFinite(changedPt) && Number.isFinite(pt) && changedPt > pt;
};

/** One Decision Details cell edit, plus the dependent fields it resets (product / type triggers). */
function applyCounterOfferChange(
  row: CounterOfferRow,
  field: keyof CounterOfferRow,
  value: string,
  products: readonly CuwProductDetail[],
): CounterOfferRow {
  const updated = { ...row, [field]: value };
  if (field === "productName") return counterOfferRowForProduct(updated, products, value);
  if (field === "type") return counterOfferRowForType(updated, value);
  return updated;
}


const SUBMITTED_COUNTER_OFFER_DECISIONS = new Set(["CO", "BOR_STD", "EP"]);
const RECONSIDERATION_DECISIONS = new Set(["DC", "POSTP", "REJ"]);
const NO_REASONS_DECISIONS = new Set(["STD", "HOLD", "APPROVER", "REFERRAL"]);

/** "Label: value; Label: value" over the rows whose value is not empty; "" when none. */
const labelledReferralValues = (
  rows: readonly SubmittedReferralRow[],
  getValue: (row: SubmittedReferralRow) => string,
): string =>
  rows
    .filter((r) => getValue(r))
    .map((r) => `${r.label}: ${getValue(r)}`)
    .join("; ");

/** Refer To / Referral Reason / Assigned To of the selected Raise Referral rows. */
function referralSelectionFields(selected: readonly SubmittedReferralRow[]): SubmittedField[] {
  const fields: SubmittedField[] = [{ label: "Refer To", value: selected.map((r) => r.label).join(", ") }];
  const optional: [string, string][] = [
    ["Referral Reason", labelledReferralValues(selected, (r) => r.reason)],
    ["Assigned To", labelledReferralValues(selected, (r) => r.assignedTo)],
  ];
  for (const [label, value] of optional) {
    if (value) fields.push({ label, value, wide: true });
  }
  return fields;
}

type DecisionDetailInput = {
  isReferralDialog: boolean;
  effectiveDecision: string;
  decisionCodeLabel: string | undefined;
  decisionCodeValue: string;
  isReferralCodeDecision: boolean;
  hasReferralReason: boolean;
  smokerFlag: string;
  subStdReason: readonly string[];
  postponementPeriod: string;
  riskFinding: string;
  holdReason: string;
  referralReason: string;
  approverReason: string;
  approverTarget: string;
  approverAssignedTo: string;
};

/** Decision Code, Smoker Flag, Reasons, Postponement / Hold / Referral Reason and Approver fields. */
function decisionDetailFields(input: Readonly<DecisionDetailInput>): SubmittedField[] {
  const decision = input.effectiveDecision;
  const fields: SubmittedField[] = [];
  const add = (label: string, value: string, wide?: boolean) => fields.push({ label, value, wide });

  if (!input.isReferralDialog && decision) {
    add("Decision Code", input.decisionCodeLabel ?? (input.decisionCodeValue || decision));
  }
  if (decision === "STD") add("Smoker Flag", input.smokerFlag);
  if (decision && !NO_REASONS_DECISIONS.has(decision) && !input.isReferralCodeDecision) {
    add("Reasons", input.subStdReason.join(", "), true);
  }
  if (RISK_FINDING_DECISIONS.has(decision)) add("Risk Finding", input.riskFinding);
  if (decision === "POSTP") add("Postponement Period", input.postponementPeriod);
  if (decision === "HOLD") add("Hold Reasons", input.holdReason);
  if (!input.isReferralDialog && input.hasReferralReason) add("Referral Reason", input.referralReason);
  if (decision === "APPROVER") {
    add("Reason", input.approverReason);
    add("Refer To", input.approverTarget);
    add("Assigned To", input.approverAssignedTo);
  }
  return fields;
}

type ReconsiderationInput = {
  effectiveDecision: string;
  possible: string;
  details: string;
  after: string;
  reqType: string;
  reqTypeOther: string;
};

/** Reconsideration fields; only for DC / POSTP / REJ. */
function reconsiderationFieldsFor(input: Readonly<ReconsiderationInput>): SubmittedField[] {
  if (!RECONSIDERATION_DECISIONS.has(input.effectiveDecision)) return [];
  const fields: SubmittedField[] = [
    { label: "Reconsideration Possible?", value: input.possible },
    { label: "Requirement Details", value: input.details, wide: true },
  ];
  if (input.possible !== "Yes") return fields;
  fields.push(
    { label: "Reconsider After", value: input.after },
    { label: "Requirement Type", value: input.reqType },
  );
  if (isOtherRequirementType(input.reqType)) {
    fields.push({ label: "Other Requirement Type", value: input.reqTypeOther });
  }
  return fields;
}

/** Assign Documents table: one row per document, one flag per reinsurer column. */
function submittedDocumentRows(
  documents: readonly { fileName: string }[],
  columnCount: number,
  checks: readonly (readonly boolean[])[],
): { name: string; assigned: boolean[] }[] {
  return documents.map((doc, rowIndex) => ({
    name: doc.fileName,
    assigned: Array.from({ length: columnCount }, (_, colIndex) => checks[rowIndex]?.[colIndex] ?? false),
  }));
}




const DEFAULT_PRODUCTS = [
  { name: "iProtect Smart", code: "IPROTECT_SMART", sa: "₹50,00,000", pt: "20", isRider: false, productType: "base" },
  { name: "Accidental Death Rider", code: "ADB", sa: "₹10,00,000", pt: "20", isRider: true, productType: "rider" },
  { name: "WOP Rider", code: "WOP", sa: "₹15,00,000", pt: "20", isRider: true, productType: "rider" },
];

export interface GuidelineRow {
  reason: string;
  remark: string;
  systemAction: string;
  justificationReason: string;
  justificationRemark: string;
}

export const INITIAL_GUIDELINES: GuidelineRow[] = [
  { reason: "Income document waived or not received", remark: "Income document waived or not raised. Please provide justification", systemAction: "", justificationReason: "", justificationRemark: "" },
  { reason: "Medical requirement waived or not received", remark: "Medical document waived or not raised. Please provide justification", systemAction: "", justificationReason: "", justificationRemark: "" },
  { reason: "Financially not viable", remark: "Justification required as financial eligibility is less than TFSA", systemAction: "", justificationReason: "", justificationRemark: "" },
  { reason: "DRC Risk Blank or Null Risk", remark: "DRC Risk value is Blank or Null Risk — kindly take counter signing", systemAction: "REFER_TO_CS", justificationReason: "", justificationRemark: "" },
  { reason: "TSA above your UW limit", remark: "Case above your underwriting limit, please take counter signing", systemAction: "REFER_TO_CS", justificationReason: "", justificationRemark: "" },
  { reason: "Application form validity expired", remark: "Please call for fresh medical questionnaire", systemAction: "REFER_TO_HOD", justificationReason: "", justificationRemark: "" },
  { reason: "BIU model response field is blank", remark: "BIU models predict response is blank — cannot take STD, XRT or COF decision. Kindly get the BIU response", systemAction: "", justificationReason: "", justificationRemark: "" }
];

// ---- UW Guidelines (decision-validation API) helpers ----

// reasonCode of "Other Reason": the only justification reason that needs a remark
export const OTHER_REASON_CODE = "3";

export const JUSTIFICATION_INCOMPLETE_MESSAGE = "Please select a reason for all justifications and checklists";

// A hard alert with this system action stops the submission
const BLOCKER_ACTION = "blocker";
const BLOCKER_MESSAGE = "User is not allowed to provide terminal decisions,please modify the decision";

const GUIDELINE_CATEGORY_META: Record<
  CuwGuidelineCategory,
  { label: string; icon: () => ReactElement }
> = {
  justification: { label: "Justification", icon: () => <TaskIcon /> },
  checklist: { label: "Checklist", icon: () => <NoteIcon /> },
  hardAlert: { label: "Hard Alert", icon: () => <DangerIcon /> },
  softAlert: { label: "Soft Alert", icon: () => <InfomationIcon /> },
};

export const GUIDELINE_CELL = {
  padding: "8px 10px",
  borderRight: "1px solid #eadfd9",
  borderBottom: "1px solid #eadfd9",
} as const;
export const GUIDELINE_CELL_LAST = { padding: "8px 10px", borderBottom: "1px solid #eadfd9" } as const;

// Exclusive referral rows, in pre-selection priority order after CMO / other rows (priority 0).
// The row codes come from the master, so the list is built when it is read.
const readExclusiveReferrals = (codes: CuwReferralCodes) => [
  { key: "sr uw", row: codes.SR_UW, priority: 1 },
  { key: "hod", row: codes.HOD, priority: 2 },
  { key: "reinsurer", row: codes.REINSURER, priority: 3 },
];

const guidelineRowKey = (row: { category: CuwGuidelineCategory; validationId: string }) =>
  `${row.category}-${row.validationId}`;

const GUIDELINE_TYPE_ORDER = ["V", "J", "C"] as const;

const GUIDELINE_GROUP_TITLES: Readonly<Record<string, string>> = {
  V: "Validation",
  J: "Justification",
  C: "Checklist",
};

/** One validationType table with its heading (Validation / Justification / Checklist). */
export function GuidelineGroup({
  type,
  children,
}: Readonly<{ type?: string; children: ReactElement }>) {
  const title = type ? GUIDELINE_GROUP_TITLES[type] : undefined;
  return (
    <Box sx={{ mb: 3 }}>
      {title && (
        <Typography component="h4" sx={{ color: "#5b261c", fontSize: "13px", fontWeight: 800, mb: 1 }}>
          {title}
        </Typography>
      )}
      <Box sx={{ border: "1px solid #eadfd9", borderRadius: "10px", overflowX: "auto" }}>{children}</Box>
    </Box>
  );
}

/** Splits guideline rows into one list per validationType, shown as separate tables in the order V, J, C (others last). */
export function groupRowsByValidationType<T extends { validationType?: string }>(rows: readonly T[]): T[][] {
  const groups = [...GUIDELINE_TYPE_ORDER, undefined].map((type) =>
    rows.filter((row) =>
      type === undefined
        ? !GUIDELINE_TYPE_ORDER.some((known) => known === row.validationType)
        : row.validationType === type,
    ),
  );
  return groups.filter((group) => group.length > 0);
}

// Justification and checklist rows are filled by the user; hard / soft alerts and validationType "V" rows are locked
export const isJustificationRow = (row: CuwValidationRow) =>
  (row.category === "justification" || row.category === "checklist") && row.validationType !== "V";

// validationType "J" rows need a reason and a remark; the others need a reason, plus a remark for "Other Reason"
const isJustificationComplete = (row: CuwSavedValidationRow) =>
  row.selectedReasonCode !== "" &&
  (row.validationType === "J"
    ? row.justificationRemark.trim() !== ""
    : row.category !== "justification" ||
      row.selectedReasonCode !== OTHER_REASON_CODE ||
      row.justificationRemark.trim() !== "");

// validationType "C" (checklist): the only accepted answer is Yes
const isChecklistAnswerNotYes = (row: CuwSavedValidationRow) =>
  row.validationType === "C" &&
  row.selectedReasonCode !== "" &&
  row.justificationOptions.find((o) => o.code === row.selectedReasonCode)?.text.trim().toLowerCase() !== "yes";

export const CHECKLIST_NOT_YES_MESSAGE = "All checklist answers must be Yes to proceed";

export const areJustificationsComplete = (rows: CuwSavedValidationRow[]) =>
  rows.filter(isJustificationRow).every((row) => isJustificationComplete(row) && !isChecklistAnswerNotYes(row));

/** Message for the first problem found in the justification / checklist answers. */
export const justificationIncompleteMessage = (rows: CuwSavedValidationRow[]) =>
  rows.filter(isJustificationRow).some(isChecklistAnswerNotYes)
    ? CHECKLIST_NOT_YES_MESSAGE
    : JUSTIFICATION_INCOMPLETE_MESSAGE;

const hasBlockerAlert = (rows: CuwValidationRow[]) =>
  rows.some((r) => r.category === "hardAlert" && r.systemAction.trim().toLowerCase() === BLOCKER_ACTION);

/**
 * Restores what the user saved earlier for the same validation row; otherwise the row starts empty, except
 * that a reason flagged `selectedBefore` by the API is prefilled together with its `reasonRemark`.
 */
function mergeSavedRows(
  rows: CuwValidationRow[],
  saved: CuwSavedValidationRow[] = [],
): CuwSavedValidationRow[] {
  return rows.map((row) => {
    const previous = saved.find((s) => guidelineRowKey(s) === guidelineRowKey(row));
    if (!previous || !row.justificationOptions.some((o) => o.code === previous.selectedReasonCode)) {
      const preselected = row.justificationOptions.find((o) => o.selectedBefore);
      return {
        ...row,
        selectedReasonCode: preselected?.code ?? "",
        justificationRemark: preselected?.reasonRemark ?? "",
      };
    }
    // A saved selection without a remark still takes the API remark of that reason when it was selected before
    const savedOption = row.justificationOptions.find((o) => o.code === previous.selectedReasonCode);
    return {
      ...row,
      selectedReasonCode: previous.selectedReasonCode,
      justificationRemark:
        previous.justificationRemark || (savedOption?.selectedBefore ? savedOption.reasonRemark ?? "" : ""),
    };
  });
}

/** Referral targets named by the hard alerts ("Refer to HOD" -> "HOD"), de-duplicated, in response order. */
function referralTargetsOf(rows: CuwValidationRow[]): string[] {
  const targets = rows
    .filter((r) => r.category === "hardAlert")
    .map((r) => r.systemAction.trim())
    .filter((action) => /^refer to /i.test(action))
    .map((action) => action.replace(/^refer to /i, "").trim())
    .filter((target) => target !== "");
  return targets.filter((target, index) => targets.indexOf(target) === index);
}

type ReferralRowSelection = { target: string; label: string; selected: boolean };

/** True when a Raise Referral row is the one named by REFER_TO of the validation response (row code or label). */
function referralRowMatches(row: Pick<ReferralRowSelection, "target" | "label">, referTo: string): boolean {
  const key = referTo.trim().toLowerCase();
  return row.target.toLowerCase() === key || row.label.trim().toLowerCase() === key;
}

/** Products of the member's `product_details`; the built-in list is only a fallback when the payload has none. */
function resolveProductList(products: CuwProductDetail[] | undefined): CuwProductDetail[] {
  if (products && products.length > 0) return products;
  return DEFAULT_PRODUCTS;
}

/**
 * The Case UW Decision the user picked (kept while Counter Sign / Raise Referral is open).
 * On the referral path it is reset to Raise Referral only when that referral is finally submitted.
 */
function resolveCaseDecision(guidelinesConfirmed: boolean, dialogDecision: string, approverBaseDecision: string): string {
  if (guidelinesConfirmed && dialogDecision === "REFERRAL") return "REFERRAL";
  return approverBaseDecision || dialogDecision;
}

/** REFER_TO of the validation response, only when the master has such a Raise Referral row. */
function resolveLockedReferTo(mandatoryReferTo: string | undefined, rows: ReferralRowSelection[]): string | undefined {
  if (!mandatoryReferTo) return undefined;
  return rows.some((r) => referralRowMatches(r, mandatoryReferTo)) ? mandatoryReferTo : undefined;
}

/** Keeps a previously submitted action decision visible in the dropdown (not selectable). */
function withHeldDecisionOption<T extends { value: string; label: string }>(
  options: T[],
  selectedDecision: string,
  selectedLabel: string,
) {
  if (!selectedDecision || options.some((o) => o.value === selectedDecision)) return options;
  return [...options, { value: selectedDecision, label: selectedLabel, disabled: true }];
}

function resolveSummaryItems(
  summaryFields: CuwUwSummaryField[] | undefined,
  breOverallDecision: string | undefined,
  breOverallRemarks: string | undefined,
): CuwUwSummaryField[] {
  if (summaryFields && summaryFields.length > 0) return summaryFields;
  return [
    { label: "BRE Overall Decision", value: breOverallDecision },
    { label: "BRE Overall Remarks", value: breOverallRemarks },
  ];
}

function summaryGridColumns(summaryFields: CuwUwSummaryField[] | undefined): string {
  if (summaryFields && summaryFields.length > 0) return `repeat(${summaryFields.length}, minmax(0, 1fr))`;
  return "25% 1fr";
}

function decisionBorderColor(decisionReadOnly: boolean): string {
  return decisionReadOnly ? "#e4dedb" : "#e45f14";
}


/**
 * REFER_TO limits the case to Raise Referral on that row only. Not enforced when the master has no such row,
 * so a value that cannot be mapped never locks the case.
 */
function violatesMandatoryReferral(
  rows: ReferralRowSelection[],
  decision: string,
  referTo: string | undefined,
): boolean {
  if (!referTo || !rows.some((r) => referralRowMatches(r, referTo))) return false;
  const selected = rows.filter((r) => r.selected);
  return decision !== "REFERRAL" || selected.length === 0 || selected.some((r) => !referralRowMatches(r, referTo));
}

const REFERRAL_REQUIRED_FIELDS: ReadonlyArray<readonly [keyof SubmittedReferralRow, string]> = [
  ["reason", "Reason"],
  ["assignedTo", "Assigned To"],
];

// Sr UW / HOD Opinion: Reason, Assigned To and the common UW Remarks are mandatory
function incompleteReferralError(
  selected: readonly SubmittedReferralRow[],
  codes: CuwReferralCodes,
  remarks: string,
): string | null {
  for (const row of selected) {
    if (!isAssignableReferral(codes, row.target)) continue;
    const missing: string[] = REFERRAL_REQUIRED_FIELDS.filter(([key]) => !String(row[key]).trim()).map(([, label]) => label);
    if (!remarks.trim()) missing.push("Remarks");
    if (missing.length > 0) return `Please enter ${missing.join(", ")} for ${row.label}`;
  }
  return null;
}

/** First Raise Referral selection error (step 1 of the referral dialog), or null when the selection is valid. */
function referralSelectionError(
  rows: SubmittedReferralRow[],
  codes: CuwReferralCodes,
  mandatoryRef: string | undefined,
  grievancesRaised: number,
  remarks: string,
): string | null {
  const selected = rows.filter((r) => r.selected);
  if (selected.length === 0) return "Please select at least one referral";
  if (violatesMandatoryReferral(rows, "REFERRAL", mandatoryRef)) {
    return `Only referral to ${mandatoryRef} is allowed for this decision.`;
  }
  const incomplete = incompleteReferralError(selected, codes, remarks);
  if (incomplete) return incomplete;
  // MMT Grievance: at least one grievance must be raised from the Raise Grievance screen
  const needsGrievance = selected.some((r) => isKind(codes, r.target, "MMT_GRIEVANCE"));
  return needsGrievance && grievancesRaised === 0 ? MMT_GRIEVANCE_REQUIRED_MESSAGE : null;
}

/** UW Remarks / Decision Code error for the non-referral decisions, or null when valid. */
function decisionDetailsError(
  remarks: string,
  decision: string,
  decisionCodeOptionCount: number,
  decisionCodeValue: string,
): string | null {
  if (!remarks.trim()) return "Please enter UW Remarks";
  const needsCode = DECISION_CODE_DECISIONS.has(decision) && decisionCodeOptionCount > 0 && !decisionCodeValue;
  return needsCode ? "Please select Decision Code" : null;
}

function approverError(decision: string, reason: string, target: string, assignedTo: string): string | null {
  if (decision !== "APPROVER") return null;
  if (!reason) return "Please select Reason";
  if (!target) return "Please select Refer To";
  return assignedTo ? null : "Please select Assigned To";
}

const isReferralKindSelected = (
  rows: readonly SubmittedReferralRow[],
  codes: CuwReferralCodes,
  ...kinds: CuwReferralKind[]
) => rows.some((r) => r.selected && isKind(codes, r.target, ...kinds));

// Raise Referral > Reinsurer: validate the reinsurer UW names + assigned documents before the popup closes
function reinsurerSelectionError(
  rows: readonly SubmittedReferralRow[],
  codes: CuwReferralCodes,
  reinsurerRows: ReadonlyArray<{ uwName: string }>,
  docChecks: readonly (readonly boolean[])[],
): string | null {
  if (!isReferralKindSelected(rows, codes, "REINSURER")) return null;
  if (reinsurerRows.length === 0 || reinsurerRows.some((r) => !r.uwName.trim())) {
    return "Please select Reinsurer Name - UW";
  }
  return docChecks.some((docRow) => docRow.some(Boolean)) ? null : "Please select at least one document";
}
type ReferralRowPatch = Partial<Omit<SubmittedReferralRow, "target" | "label">>;

type ReferralRowFlags = {
  isReinsurer: boolean;
  isMmtGrievance: boolean;
  isRowDisabled: boolean;
  canAssign: boolean;
  isReasonDisabled: boolean;
  background: string;
};

// [kind, blocker]: a row of `kind` is disabled while a row of `blocker` is selected
const REFERRAL_KIND_CONFLICTS: ReadonlyArray<readonly [CuwReferralKind, CuwReferralKind]> = [
  ["CMO", "HO_CMO"],
  ["VIDEO_MER", "TELE_MER"],
  ["TELE_MER", "VIDEO_MER"],
  ["HOD", "SR_UW"],
  ["SR_UW", "HOD"],
];

function isReferralRowDisabled(
  rows: readonly SubmittedReferralRow[],
  row: SubmittedReferralRow,
  codes: CuwReferralCodes,
  lockedReferTo: string | undefined,
): boolean {
  if (isKind(codes, row.target, "MMT_GRIEVANCE")) return true;
  if (!row.selected && isReferralKindSelected(rows, codes, "REINSURER")) return true;
  const conflicts = REFERRAL_KIND_CONFLICTS.some(
    ([kind, blocker]) => isKind(codes, row.target, kind) && isReferralKindSelected(rows, codes, blocker),
  );
  if (conflicts) return true;
  return lockedReferTo !== undefined && !referralRowMatches(row, lockedReferTo);
}

function referralRowFlags(
  rows: readonly SubmittedReferralRow[],
  row: SubmittedReferralRow,
  codes: CuwReferralCodes,
  lockedReferTo: string | undefined,
): ReferralRowFlags {
  const isRowDisabled = isReferralRowDisabled(rows, row, codes, lockedReferTo);
  let background = "#fff";
  if (row.selected) background = "#fffcf8";
  else if (isRowDisabled) background = "#f9f9f9";
  return {
    isReinsurer: isKind(codes, row.target, "REINSURER"),
    isMmtGrievance: isKind(codes, row.target, "MMT_GRIEVANCE"),
    isRowDisabled,
    canAssign: hasAssigneeDropdown(codes, row.target),
    isReasonDisabled: !row.selected || isRowDisabled || isReasonDisabledReferral(codes, row.target),
    background,
  };
}

function updateReferralRow(
  prev: SubmittedReferralRow[],
  index: number,
  patch: ReferralRowPatch,
): SubmittedReferralRow[] {
  const copy = [...prev];
  copy[index] = { ...copy[index], ...patch };
  return copy;
}

function toggleReferralRows(
  prev: SubmittedReferralRow[],
  codes: CuwReferralCodes,
  row: SubmittedReferralRow,
  index: number,
  checked: boolean,
): SubmittedReferralRow[] {
  if (checked && isExclusiveReferral(codes, row.target)) {
    // If Reinsurer is checked, uncheck all other rows
    return prev.map((r) => ({ ...r, selected: r.target === row.target }));
  }
  if (checked && isKind(codes, row.target, "HO_CMO")) {
    // If HO CMO is checked, uncheck CMO
    return prev.map((r) => {
      if (isKind(codes, r.target, "CMO")) return { ...r, selected: false };
      if (isKind(codes, r.target, "HO_CMO")) return { ...r, selected: true };
      return r;
    });
  }
  if (checked && isKind(codes, row.target, "HOD")) {
    // If HOD is checked, uncheck Sr UW
    return prev.map((r) => {
      if (isKind(codes, r.target, "SR_UW")) return { ...r, selected: false };
      if (isKind(codes, r.target, "HOD")) return { ...r, selected: true };
      return r;
    });
  }
  if (checked && isKind(codes, row.target, "SR_UW")) {
    // If Sr UW is checked, uncheck HOD
    return prev.map((r) => {
      if (isKind(codes, r.target, "HOD")) return { ...r, selected: false };
      if (isKind(codes, r.target, "SR_UW")) return { ...r, selected: true };
      return r;
    });
  }
  return updateReferralRow(prev, index, { selected: checked });
}

const REFERRAL_CELL_STYLE = { padding: "6px 8px", border: "1px solid #ded9d6" } as const;

function ReferralTableRow({
  row,
  flags,
  referralCodes,
  assigneeOptions,
  grievancesRaised,
  onToggle,
  onChange,
}: Readonly<{
  row: SubmittedReferralRow;
  flags: ReferralRowFlags;
  referralCodes: CuwReferralCodes;
  assigneeOptions: CuwAssigneeOption[];
  grievancesRaised: number;
  onToggle: (checked: boolean) => void;
  onChange: (patch: ReferralRowPatch) => void;
}>) {
  const { isMmtGrievance, isRowDisabled, canAssign, isReasonDisabled, background } = flags;
  const rowLocked = !row.selected || isRowDisabled;
  const reasonNotApplicable = isReasonDisabledReferral(referralCodes, row.target);
  return (
    <tr style={{ background, color: isRowDisabled ? "#888" : "inherit" }}>
      <td style={{ padding: "8px 10px", border: "1px solid #ded9d6", textAlign: "center" }}>
        <input
          type="checkbox"
          checked={row.selected}
          disabled={isRowDisabled}
          onChange={(e) => onToggle(e.target.checked)}
          style={{
            cursor: isRowDisabled ? "not-allowed" : "pointer",
            transform: "scale(1.1)",
          }}
        />
      </td>
      <td style={{ padding: "8px 12px", border: "1px solid #ded9d6", fontWeight: 600 }}>
        {row.label}
        {isMmtGrievance && row.selected && (
          <Typography
            data-testid="mmt-grievances-raised"
            sx={{ mt: 0.5, fontSize: "10px", fontWeight: 400, color: grievancesRaised === 0 ? "#d32f2f" : "#7b716c" }}
          >
            Grievances raised: {grievancesRaised}
          </Typography>
        )}
      </td>
      <td style={REFERRAL_CELL_STYLE}>
        <CustomSearchSelect
          value={reasonNotApplicable ? "" : row.reason}
          onChange={(val) => onChange({ reason: val })}
          options={isReasonDisabled ? [] : readReferralReasonOptions(referralCodes, row.target)}
          disabled={isReasonDisabled}
          placeholder={reasonNotApplicable ? "-" : "Select reason"}
          fullWidth
        />
      </td>
      <td style={REFERRAL_CELL_STYLE}>
        <CustomTextField
          value={row.remarks}
          onChange={(e) => onChange({ remarks: e.target.value.slice(0, 10000) })}
          placeholder="Enter remarks"
          disabled={rowLocked}
          fullWidth
          size="small"
        />
      </td>
      <td style={REFERRAL_CELL_STYLE}>
        {canAssign ? (
          <CustomSelect
            value={row.assignedTo}
            onChange={(val) => onChange({ assignedTo: val })}
            options={assigneeOptions}
            disabled={rowLocked}
            placeholder="Select User"
            fullWidth
          />
        ) : (
          "-"
        )}
      </td>
    </tr>
  );
}




/**
 * Only one Raise Referral row is pre-selected: CMO / other rows first, then Sr UW, HOD, Reinsurer.
 * Among CMO / other rows the response order decides.
 */
function pickReferralRow(targets: string[], fupCodes: ReadonlySet<string>): string | null {
  // Guideline-driven pre-selection never targets MMT Grievance (it needs the Raise Grievance screen)
  const referralOptions = readReferralTypeOptions(false, fupCodes);
  const exclusiveReferrals = readExclusiveReferrals(readCuwReferralCodes());
  let best: { priority: number; row: string } | null = null;
  for (const target of targets) {
    const key = target.toLowerCase();
    const exclusive = exclusiveReferrals.find((e) => e.row !== "" && e.key === key);
    const option = exclusive
      ? undefined
      : referralOptions.find((o) => o.label.toLowerCase() === key);
    let candidate: { priority: number; row: string } | null = null;
    if (exclusive) {
      candidate = { priority: exclusive.priority, row: exclusive.row };
    } else if (option) {
      candidate = { priority: 0, row: option.value };
    }
    if (candidate && (!best || candidate.priority < best.priority)) best = candidate;
  }
  return best ? best.row : null;
}

export function GuidelineCategoryIcon({ category }: Readonly<{ category: CuwGuidelineCategory }>) {
  const { label, icon } = GUIDELINE_CATEGORY_META[category];
  return (
    <Box
      component="span"
      sx={{
        display: "inline-flex",
        flexShrink: 0,
        mr: "6px",
        verticalAlign: "middle",
        "& svg": { width: "16px", height: "16px" },
      }}
    >
      <CustomTooltip title={label}>
        <span role="img" aria-label={label} style={{ display: "inline-flex" }}>
          {icon()}
        </span>
      </CustomTooltip>
    </Box>
  );
}

export function CuwUwPanel({
  grievance,
  requirements,
  products,
  applicationNo = "",
  drsApplicationNo = "",
  caseType = "",
  partyId = "",
  storageKey,
  requiredValidations,
  derivedDecision,
  decisionReadOnly = false,
  redirectUrl = retailPaths.inbox,
  breOverallDecision,
  breOverallRemarks,
  summaryFields,
  actionOptions,
  onActionClick,
  initialSubmittedDecision,
  referralSheet,
  onDecisionSubmit,
  externalGrievanceRaised,
  requirementsDirty = false,
}: Readonly<CuwUwPanelProps>) {
  // Master codes of the Raise Referral rows (read each render: the master data is only in session after login)
  const referralCodes = readCuwReferralCodes();
  const fupCodes = readFupCodes(requirements);
  const fupCodesKey = [...fupCodes].sort((a, b) => a.localeCompare(b)).join(",");
  const isReferralCode = (code: string) => readCuwReferralOptions().some((option) => option.value === code);
  const DECISION_OPTIONS = readDecisionOptions();
  const SMOKER_FLAG_OPTIONS = readSmokerFlagOptions();
  const ALL_DECISION_OPTIONS = [
    ...DECISION_OPTIONS,
    ...ACTION_DECISION_OPTIONS,
    { value: "AMR", label: "Raise Requirement" },
  ];
  const [selectedDecision, setSelectedDecision] = useState<string>(
    initialSubmittedDecision?.decisionCode ?? "",
  );
  const [remarks, setRemarks] = useState<string>(initialSubmittedDecision?.remarks ?? "");
  const [dialogOpen, setDialogOpen] = useState<boolean>(false);
  const [viewDialogOpen, setViewDialogOpen] = useState<boolean>(false);
  const [submittedDecision, setSubmittedDecision] = useState<SubmittedDecision | null>(
    initialSubmittedDecision ?? null,
  );
  // Follow the decision derived from the members; a held decision that no longer matches is dropped
  useEffect(() => {
    if (derivedDecision === undefined || derivedDecision === selectedDecision) return;
    setSelectedDecision(derivedDecision);
    setSubmittedDecision(null);
    setRemarks("");
    clearCuwSubmittedDecision(storageKey ?? applicationNo);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to a change of the derived value
  }, [derivedDecision]);
  const [dialogDecision, setDialogDecision] = useState<string>("");
  // Case UW Decision chosen before switching to Counter Sign / Raise Referral from the UW Guidelines step
  const [approverBaseDecision, setApproverBaseDecision] = useState<string>("");
  // Keeps Counter Offer rows when moving between steps (the decision code changes but the data must stay)
  const keepCounterOfferRowsRef = useRef(false);
  // Decision shown before moving to Counter Sign / Raise Referral (used by Back)
  const decisionBeforeActionRef = useRef("");
  // True when Counter Sign / Raise Referral was opened from the UW Guidelines step: validation is done,
  // Submit is final and Back returns to UW Guidelines
  const [guidelinesConfirmed, setGuidelinesConfirmed] = useState<boolean>(false);
  const [dialogRemarks, setDialogRemarks] = useState<string>("");
  // Counter Sign checkbox of the terminal decision popup: the draft is what the popup shows, the requested value is
  // what the held decision carries (it enables the Counter Sign button)
  const [counterSignDraft, setCounterSignDraft] = useState<boolean>(false);
  const [counterSignRequested, setCounterSignRequested] = useState<boolean>(false);
  const [counterSignPromptOpen, setCounterSignPromptOpen] = useState<boolean>(false);
  // Assessment Comment typed beside the action buttons; it prefills the common remarks box of every decision popup
  const [assessmentComment, setAssessmentComment] = useState<string>("");

  // Dialog multi-step & decision-validation (UW Guidelines) states
  const [dialogStep, setDialogStep] = useState<number>(1);
  const [validation, setValidation] = useState<CuwValidationResult | null>(null);
  const [validationRows, setValidationRows] = useState<CuwSavedValidationRow[]>(
    () => initialSubmittedDecision?.validationRows ?? [],
  );
  const [validating, setValidating] = useState<boolean>(false);
  // Party-level failures of the validation API; the Validations modal is open while this is not empty
  const [partyValidationRows, setPartyValidationRows] = useState<CuwPartyValidationRow[]>([]);
  const [validateCuwDecision] = useValidateCuwDecisionMutation();
  const [getUwDecision] = useGetCuwUwDecisionMutation();
  const [saveParallelDecision] = useSaveCuwParallelDecisionMutation();

  // Decision Code dropdown: options come from the masters `uw_decision_mapping` API, loaded when a Case UW Decision is picked
  const [decisionCodeOptions, setDecisionCodeOptions] = useState<CuwDecisionCodeOption[]>([]);
  // The summary stores "<code> - <description>" for display; only the code is held here and sent to `uw-decision`
  const [decisionCodeValue, setDecisionCodeValue] = useState<string>(() =>
    codeOfDecisionCodeText(initialSubmittedDecision?.fields.find((f) => f.label === "Decision Code")?.value ?? ""),
  );
  const decisionCodeRequestRef = useRef(0);

  const loadDecisionCodeOptions = async (caseDecisionCode: string, keepValue: string) => {
    const requestId = decisionCodeRequestRef.current + 1;
    decisionCodeRequestRef.current = requestId;
    setDecisionCodeOptions([]);
    setDecisionCodeValue("");
    if (!buildCuwUwDecisionMappingRequest(caseDecisionCode, caseType)) return;
    try {
      const options = await fetchCuwDecisionCodeOptions(caseDecisionCode, caseType);
      if (decisionCodeRequestRef.current !== requestId) return;
      setDecisionCodeOptions(options);
      if (options.some((o) => o.value === keepValue)) setDecisionCodeValue(keepValue);
    } catch (reason: unknown) {
      if (decisionCodeRequestRef.current !== requestId) return;
      console.error("[CuwUwPanel] uw_decision_mapping failed:", reason);
      notify("Unable to load Decision Codes. Please try again.", "error");
    }
  };

  // BSTD Code dropdown: same masters `uw_decision_mapping` API (BOR_STD), loaded when a row's Type is set to Borderline Standard
  const [bstdCodeOptions, setBstdCodeOptions] = useState<CuwDecisionCodeOption[]>([]);
  const bstdCodeLoadingRef = useRef(false);

  const loadBstdCodeOptions = async () => {
    if (bstdCodeLoadingRef.current || !buildCuwUwDecisionMappingRequest("BOR_STD", caseType)) return;
    bstdCodeLoadingRef.current = true;
    try {
      setBstdCodeOptions(await fetchCuwDecisionCodeOptions("BOR_STD", caseType));
    } catch (reason: unknown) {
      console.error("[CuwUwPanel] uw_decision_mapping (BSTD Code) failed:", reason);
      notify("Unable to load BSTD Codes. Please try again.", "error");
    } finally {
      bstdCodeLoadingRef.current = false;
    }
  };

  // Snackbar states
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState("");
  const [snackbarSeverity, setSnackbarSeverity] = useState<"success" | "error" | "warning" | "info">("success");

  const notify = (msg: string, severity: "success" | "error" | "warning" | "info" = "success") => {
    setSnackbarMessage(msg);
    setSnackbarSeverity(severity);
    setSnackbarOpen(true);
  };

  // Detailed Dynamic Form State
  const [smokerFlag, setSmokerFlag] = useState<string>(
    () => initialSubmittedDecision?.fields.find((f) => f.label === "Smoker Flag")?.value ?? "",
  );
  const [subStdReason, setSubStdReason] = useState<string[]>(() => {
    const raw = initialSubmittedDecision?.fields.find((f) => f.label === "Reasons")?.value;
    return raw ? raw.split(", ").map((r) => r.trim()).filter(Boolean) : [];
  });
  const [postponementPeriod, setPostponementPeriod] = useState<string>(
    () => initialSubmittedDecision?.fields.find((f) => f.label === "Postponement Period")?.value ?? "",
  );
  const [riskFinding, setRiskFinding] = useState<string>(
    () => initialSubmittedDecision?.fields.find((f) => f.label === "Risk Finding")?.value ?? "",
  );
  const [holdReason, setHoldReason] = useState<string>(
    () => initialSubmittedDecision?.fields.find((f) => f.label === "Hold Reasons")?.value ?? "",
  );

  // Approver states
  const [approverTarget, setApproverTarget] = useState<string>(
    () => initialSubmittedDecision?.fields.find((f) => f.label === "Refer To")?.value ?? "",
  );
  const [approverReason, setApproverReason] = useState<string>(
    () => initialSubmittedDecision?.fields.find((f) => f.label === "Reason")?.value ?? "",
  );
  const [approverAssignedTo, setApproverAssignedTo] = useState<string>(
    () => initialSubmittedDecision?.fields.find((f) => f.label === "Assigned To")?.value ?? "",
  );

  // Referral states
  const [referralReason, setReferralReason] = useState<string>(
    () => initialSubmittedDecision?.fields.find((f) => f.label === "Referral Reason")?.value ?? "",
  );
  const [referralRows, setReferralRows] = useState<{
    target: string;
    label: string;
    selected: boolean;
    reason: string;
    remarks: string;
    assignedTo: string;
  }[]>(() => {
    if (initialSubmittedDecision?.referralRows && initialSubmittedDecision.referralRows.length > 0) {
      return initialSubmittedDecision.referralRows.map((r) => ({ ...r }));
    }
    const savedReferrals = initialSubmittedDecision?.fields.find((f) => f.label === "Refer To")?.value;
    const names = savedReferrals ? savedReferrals.split(",").map((s) => s.trim().toLowerCase()) : [];
    const savedReason = initialSubmittedDecision?.fields.find((f) => f.label === "Referral Reason")?.value ?? "";
    const savedAssigned = initialSubmittedDecision?.fields.find((f) => f.label === "Assigned To")?.value ?? "";
    return readReferralTypeOptions(grievance !== undefined, fupCodes).map((opt) => ({
      target: opt.value,
      label: opt.label,
      selected: names.includes(opt.label.toLowerCase()) || names.includes(opt.value.toLowerCase()),
      reason: savedReason,
      remarks: "",
      assignedTo: savedAssigned,
    }));
  });
  // Requirement Management can change: keep the referral rows in step with the FUP codes that are present
  useEffect(() => {
    setReferralRows((prev) => {
      const wanted = readReferralTypeOptions(grievance !== undefined, readFupCodes(requirements));
      if (wanted.length === prev.length && wanted.every((opt, i) => opt.value === prev[i].target)) return prev;
      return wanted.map(
        (opt) =>
          prev.find((r) => r.target === opt.value) ?? {
            target: opt.value,
            label: opt.label,
            selected: false,
            reason: "",
            remarks: "",
            assignedTo: "",
          },
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fupCodesKey stands for the FUP codes
  }, [fupCodesKey, grievance !== undefined]);
  // "Assigned To" users come from the users-by-role API; a role is fetched only once HOD / Sr UW is picked
  const hodPicked =
    referralRows.some((r) => isCuwReferralKind(referralCodes, r.target, "HOD") && r.selected) ||
    assigneeRoleForReferTo(approverTarget) === CUW_ASSIGNEE_ROLE.HOD;
  const srUwPicked =
    referralRows.some((r) => isCuwReferralKind(referralCodes, r.target, "SR_UW") && r.selected) ||
    assigneeRoleForReferTo(approverTarget) === CUW_ASSIGNEE_ROLE.SR_UW;
  // Assign Documents rows: the reinsurer-referral API is called (application number, lob and party id) once Reinsurer is picked
  const reinsurerPicked =
    referralRows.some((r) => isCuwReferralKind(referralCodes, r.target, "REINSURER") && r.selected) ||
    isCuwReferralKind(referralCodes, dialogDecision, "REINSURER");
  const reinsurerReferralApplicationNo = drsApplicationNo || applicationNo;
  const referralQuery = useGetReinsurerReferralQuery(
    { applicationNumber: reinsurerReferralApplicationNo, lob: CUW_LOB, partyId },
    {
      skip: !reinsurerPicked || reinsurerReferralApplicationNo.length === 0,
    },
  );
  const referralDocuments = referralQuery.data?.documents ?? [];
  const [saveReferralSheet] = useSaveReferralSheetMutation();
  const [uploadReferralSheetPdf] = useUploadReferralSheetPdfMutation();
  const [saveReinsurerReferral] = useSaveReinsurerReferralMutation();
  const [saveUwGuidelines] = useSaveCuwUwGuidelinesMutation();
  const [referralSheetOpen, setReferralSheetOpen] = useState<boolean>(false);
  const activeReferralSheet = referralQuery.data?.referralSheet ?? referralSheet;
  const openReferralSheet = () => {
    if (!activeReferralSheet) {
      notify("Referral sheet details are not available.", "error");
      return;
    }
    setReferralSheetOpen(true);
  };

  const cmoPicked = referralRows.some((r) => isCuwReferralKind(referralCodes, r.target, "CMO") && r.selected);
  const hoCmoPicked = referralRows.some((r) => isCuwReferralKind(referralCodes, r.target, "HO_CMO") && r.selected);
  // Users are fetched with the master CUW_REF_TO code of the row (e.g. REF_HOD) as the `roleName`
  const hodUsers = useGetUsersByRoleQuery(referralCodes.HOD || CUW_ASSIGNEE_ROLE.HOD, { skip: !hodPicked });
  const srUwUsers = useGetUsersByRoleQuery(referralCodes.SR_UW || CUW_ASSIGNEE_ROLE.SR_UW, { skip: !srUwPicked });
  const cmoUsers = useGetUsersByRoleQuery(referralCodes.CMO || CUW_ASSIGNEE_ROLE.CMO, { skip: !cmoPicked });
  const hoCmoUsers = useGetUsersByRoleQuery(referralCodes.HO_CMO || CUW_ASSIGNEE_ROLE.HO_CMO, { skip: !hoCmoPicked });
  const assigneeOptionsForRole = (role: string): CuwAssigneeOption[] => {
    if (role === CUW_ASSIGNEE_ROLE.HOD) return hodUsers.data ?? [];
    if (role === CUW_ASSIGNEE_ROLE.SR_UW) return srUwUsers.data ?? [];
    if (role === CUW_ASSIGNEE_ROLE.CMO) return cmoUsers.data ?? [];
    if (role === CUW_ASSIGNEE_ROLE.HO_CMO) return hoCmoUsers.data ?? [];
    return [];
  };
  // MMT Grievance referral: Raise Grievance screen open state and grievances raised from it
  const [grievanceDialogOpen, setGrievanceDialogOpen] = useState<boolean>(false);
  const [grievancesRaised, setGrievancesRaised] = useState<number>(
    () => initialSubmittedDecision?.grievancesRaised ?? 0,
  );
  // The MMT Grievance referral row exists only once a grievance is raised; then it is always selected (and locked)
  useEffect(() => {
    const mmtSelected = grievancesRaised > 0;
    setReferralRows((prev) =>
      prev.some((r) => isCuwReferralKind(referralCodes, r.target, "MMT_GRIEVANCE") && r.selected !== mmtSelected)
        ? prev.map((r) =>
            isCuwReferralKind(referralCodes, r.target, "MMT_GRIEVANCE") ? { ...r, selected: mmtSelected } : r,
          )
        : prev,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- referralCodes is re-read each render
  }, [grievancesRaised, referralRows]);
  const [reinsurerEditOpen, setReinsurerEditOpen] = useState<boolean>(false);

  // When externalGrievanceRaised increments (grievance raised from Quick Links), open the Raise Referral
  // popup with MMT Grievance pre-selected and locked so the user is forced to refer MMT Grievance.
  useEffect(() => {
    if (!externalGrievanceRaised || externalGrievanceRaised === 0) return;
    setGrievancesRaised((current) => current + externalGrievanceRaised);
    setDialogDecision("REFERRAL");
    setApproverBaseDecision("");
    setGuidelinesConfirmed(false);
    setDialogStep(1);
    setValidation(null);
    setReinsurerEditOpen(false);
    setGrievanceDialogOpen(false);
    setDialogOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- react only to the counter changing
  }, [externalGrievanceRaised]);
  const reinsurerSectionRef = useRef<HTMLDivElement | null>(null);

  const scrollToReinsurerSection = () => {
    const el = reinsurerSectionRef.current;
    if (!el) return;

    // Direct scroll into view
    el.scrollIntoView({ behavior: "smooth", block: "start", inline: "nearest" });

    // Explicitly scroll dialog container / paper / content
    const dialogContent =
      el.closest(".MuiDialogContent-root") ||
      el.closest(".MuiDialog-paper") ||
      el.closest(".MuiPaper-root") ||
      el.closest("[role='dialog']") ||
      document.querySelector(".MuiDialogContent-root");

    if (dialogContent) {
      const topPos = el.offsetTop - 15;
      dialogContent.scrollTo({
        top: topPos > 0 ? topPos : dialogContent.scrollHeight,
        behavior: "smooth",
      });
    }

    // Move active focus to the first interactive field inside the Reinsurer panel
    const firstFocusable =
      el.querySelector<HTMLElement>(".MuiSelect-select") ||
      el.querySelector<HTMLElement>("input, select, button") ||
      el;

    if (firstFocusable) {
      firstFocusable.focus();
    }
  };
  const handleReferralRowToggle = (row: SubmittedReferralRow, index: number, checked: boolean) => {
    setReferralRows((prev) => toggleReferralRows(prev, referralCodes, row, index, checked));
    if (isKind(referralCodes, row.target, "REINSURER")) {
      setReinsurerEditOpen(checked);
      if (checked) {
        setTimeout(scrollToReinsurerSection, 60);
        setTimeout(scrollToReinsurerSection, 200);
      }
    }
    // Ticking MMT Grievance opens the Raise Grievance screen
    if (isKind(referralCodes, row.target, "MMT_GRIEVANCE")) setGrievanceDialogOpen(checked);
  };

  // Auto-focus and scroll to Reinsurer edit section when opened
  useEffect(() => {
    if (reinsurerEditOpen && dialogDecision === "REFERRAL") {
      const t1 = setTimeout(scrollToReinsurerSection, 50);
      const t2 = setTimeout(scrollToReinsurerSection, 150);
      const t3 = setTimeout(scrollToReinsurerSection, 300);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
        clearTimeout(t3);
      };
    }
  }, [reinsurerEditOpen, dialogDecision]);

  // Reconsideration states
  const [reconsiderPossible, setReconsiderPossible] = useState<"Yes" | "No" | "">("");
  const [reconsiderAfter, setReconsiderAfter] = useState<string>("");
  const [reconsiderReqType, setReconsiderReqType] = useState<string>("");
  const [reconsiderReqTypeOther, setReconsiderReqTypeOther] = useState<string>("");
  const [reconsiderReqDetails, setReconsiderReqDetails] = useState<string>("");

  // Reinsurer Details states
  const [reinsurerUwNames, setReinsurerUwNames] = useState<string[]>(["", ""]);
  // [document][reinsurer]; rows follow the API `documents[]`
  const [reinsurerDocChecks, setReinsurerDocChecks] = useState<boolean[][]>([]);
  useEffect(() => {
    const docs = referralQuery.data?.documents;
    if (!docs) return;
    setReinsurerDocChecks(docs.map((doc) => (referralQuery.data?.reinsurers ?? []).map(() => doc.selected)));
    if (referralQuery.data?.reinsurers) {
      setReinsurerUwNames((prev) =>
        prev.length === referralQuery.data!.reinsurers.length
          ? prev
          : referralQuery.data!.reinsurers.map((r) => r.uwName || "")
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to freshly loaded documents
  }, [referralQuery.data]);

  // Counter Offer Grid
  const [counterOfferRows, setCounterOfferRows] = useState<CounterOfferRow[]>([]);

  const effectiveDecision = dialogDecision;

  // Products of the member's `product_details`; the built-in list is only a fallback when the payload has none
  const productList = resolveProductList(products);
  const hasRiders = productList.some((p) => Boolean(p.isRider || p.productType?.trim().toLowerCase() === "rider"));

  // Initialize Counter Offer rows when dialog decision turns to CO, BOR_STD, or EP
  useEffect(() => {
    if (keepCounterOfferRowsRef.current) {
      keepCounterOfferRowsRef.current = false;
      return;
    }
    if (["CO", "BOR_STD", "EP"].includes(effectiveDecision)) {
      setCounterOfferRows(
        productList.map((prod, idx) => {
          const isRider = Boolean(prod.isRider || prod.productType?.trim().toLowerCase() === "rider");
          return {
            id: `dd-${idx}`,
            productName: prod.name,
            isRider,
            productType: prod.productType,
            type: "",
            bstdCode: "",
            sa: prod.sa,
            changedSa: "",
            pt: prod.pt,
            changedPt: "",
            loadingClass: "",
            loadingReason: "",
          };
        })
      );
    } else {
      setCounterOfferRows([]);
    }
  }, [effectiveDecision]);

  const decisionLabel = (code: string) =>
    ALL_DECISION_OPTIONS.find((o) => o.value === code)?.label ?? code;

  const decisionDialogTitle = resolveCuwUwDecisionDialogTitle(dialogStep, dialogDecision, decisionLabel);

  const actionDecisionOptions = actionOptions ?? ACTION_DECISION_OPTIONS;
  const isActionDecision =
    actionDecisionOptions.some((o) => o.value === dialogDecision) ||
    ACTION_DECISION_OPTIONS.some((o) => o.value === dialogDecision);

  // The Case UW Decision the user picked (kept while Counter Sign / Raise Referral is open).
  // On the referral path it is reset to Raise Referral only when that referral is finally submitted.
  const caseDecision = resolveCaseDecision(guidelinesConfirmed, dialogDecision, approverBaseDecision);

  // Message shown on UW Guidelines when the user must refer / counter sign instead of deciding
  const isBlocked = Boolean(validation?.blocker) || hasBlockerAlert(validationRows);
  // REFER_TO of the validation response: Raise Referral is limited to that row (when the master has it)
  const mandatoryReferTo = validation?.mandatoryReferTo;
  const lockedReferTo = resolveLockedReferTo(mandatoryReferTo, referralRows);
  const routingMessage = (() => {
    if (!validation) return "";
    if (isBlocked) return validation.blocker && validation.blockerMessage ? validation.blockerMessage : BLOCKER_MESSAGE;
    if (validation.referralRequired) {
      const referTarget = lockedReferTo
        ? (referralRows.find((r) => referralRowMatches(r, lockedReferTo))?.label ?? lockedReferTo)
        : referralTargetsOf(validation.rows).join(", ");
      return `User is not allowed to provide terminal decisions, please refer the case to ${referTarget}`;
    }
    if (validation.counterSignRequired) {
      return "User is not allowed to provide terminal decisions, please counter sign the case";
    }
    return "";
  })();

  // Keep a previously submitted action decision visible in the dropdown (not selectable)
  const mainSelectOptions = withHeldDecisionOption(DECISION_OPTIONS, selectedDecision, decisionLabel(selectedDecision));

  const buildSubmittedDecision = (rows: CuwSavedValidationRow[] = validationRows): SubmittedDecision => {
    const isReferralDialog = dialogDecision === "REFERRAL";
    const selectedReferrals = referralRows.filter((r) => r.selected);

    const fields: SubmittedField[] = [
      { label: "Case UW Decision", value: decisionLabel(caseDecision) },
      ...(isReferralDialog ? referralSelectionFields(selectedReferrals) : []),
      ...decisionDetailFields({
        isReferralDialog,
        effectiveDecision,
        decisionCodeLabel: decisionCodeOptions.find((o) => o.value === decisionCodeValue)?.label,
        decisionCodeValue,
        isReferralCodeDecision: isReferralCode(effectiveDecision),
        hasReferralReason: hasReferralReasonOptions(referralCodes, effectiveDecision),
        smokerFlag,
        subStdReason,
        postponementPeriod,
        riskFinding,
        holdReason,
        referralReason,
        approverReason,
        approverTarget,
        approverAssignedTo,
      }),
    ];

    const isReinsurerSelected = isReferralDialog
      ? selectedReferrals.some((r) => isCuwReferralKind(referralCodes, r.target, "REINSURER"))
      : isCuwReferralKind(referralCodes, effectiveDecision, "REINSURER");
    return {
      fields,
      reconsiderationFields: reconsiderationFieldsFor({
        effectiveDecision,
        possible: reconsiderPossible,
        details: reconsiderReqDetails,
        after: reconsiderAfter,
        reqType: reconsiderReqType,
        reqTypeOther: reconsiderReqTypeOther,
      }),
      remarks: dialogRemarks,
      counterOfferRows: SUBMITTED_COUNTER_OFFER_DECISIONS.has(caseDecision)
        ? counterOfferRows.map((r) => ({ ...r }))
        : [],
      showBstdColumn: isBstdColumnVisible,
      reinsurerRows: isReinsurerSelected
        ? reinsurerRows.map((r) => ({ code: r.code, systemName: r.systemName, uwName: r.uwName }))
        : [],
      documentRows: isReinsurerSelected
        ? submittedDocumentRows(referralDocuments, reinsurerRows.length, reinsurerDocChecks)
        : [],
      guidelines: [],
      validationRows: rows.map((r) => ({ ...r })),
      referralRows: isReferralDialog ? referralRows.map((r) => ({ ...r })) : undefined,
      grievancesRaised: isReferralDialog ? grievancesRaised : undefined,
    };
  };

  const resetDecisionFields = () => {
    setDialogRemarks(assessmentComment);
    setSubStdReason([]);
    setPostponementPeriod("");
    setHoldReason("");
    setRiskFinding("");
    setApproverTarget("");
    setApproverReason("");
    setApproverAssignedTo("");
    setReferralReason("");
    setReferralRows(
      readReferralTypeOptions(grievance !== undefined, fupCodes).map((opt) => ({
        target: opt.value,
        label: opt.label,
        selected: false,
        reason: "",
        remarks: "",
        assignedTo: "",
      })),
    );
    setReconsiderPossible("");
    setReconsiderAfter("");
    setReconsiderReqType("");
    setReconsiderReqTypeOther("");
    setReconsiderReqDetails("");
    setSmokerFlag("");
    setDecisionCodeValue("");
    setReinsurerUwNames(["", ""]);
    setReinsurerDocChecks(referralDocuments.map(() => reinsurerRows.map(() => false)));
    setGrievancesRaised(0);
    if (["CO", "BOR_STD", "EP"].includes(effectiveDecision)) {
      setCounterOfferRows(
        productList.map((prod, idx) => {
          const isRider = Boolean(prod.isRider || prod.productType?.trim().toLowerCase() === "rider");
          return {
            id: `dd-${idx}`,
            productName: prod.name,
            isRider,
            productType: prod.productType,
            type: "",
            bstdCode: "",
            sa: prod.sa,
            changedSa: "",
            pt: prod.pt,
            changedPt: "",
            loadingClass: "",
            loadingReason: "",
          };
        }),
      );
    } else {
      setCounterOfferRows([]);
    }
  };

  /** Restores the simple text fields (and the reconsideration fields) of a saved decision into the dialog. */
  const restoreSavedTextFields = (saved: SubmittedDecision) => {
    const fieldValue = (label: string) => fieldValueOf(saved.fields, label);
    const reconsiderValue = (label: string) => fieldValueOf(saved.reconsiderationFields, label);
    const applyIfSet = (value: string | undefined, apply: (value: string) => void) => {
      if (value) apply(value);
    };

    applyIfSet(fieldValue("Smoker Flag"), setSmokerFlag);
    applyIfSet(fieldValue("Reasons"), (value) =>
      setSubStdReason(value.split(", ").map((r) => r.trim()).filter(Boolean)),
    );
    applyIfSet(fieldValue("Hold Reasons"), setHoldReason);
    applyIfSet(fieldValue("Risk Finding"), setRiskFinding);
    applyIfSet(fieldValue("Postponement Period"), setPostponementPeriod);
    applyIfSet(reconsiderValue("Reconsideration Possible?"), (value) => {
      if (value === "Yes" || value === "No") setReconsiderPossible(value);
    });
    applyIfSet(reconsiderValue("Requirement Details"), setReconsiderReqDetails);
    applyIfSet(reconsiderValue("Reconsider After"), setReconsiderAfter);
    applyIfSet(reconsiderValue("Requirement Type"), setReconsiderReqType);
    applyIfSet(reconsiderValue("Other Requirement Type"), setReconsiderReqTypeOther);
    applyIfSet(fieldValue("Refer To"), setApproverTarget);
    applyIfSet(fieldValue("Reason"), setApproverReason);
    applyIfSet(fieldValue("Assigned To"), setApproverAssignedTo);
  };

  /** Restores the saved tables (referral rows, Decision Details, reinsurers) into the dialog; empty lists leave the state as is. */
  const restoreSavedTables = (saved: SubmittedDecision) => {
    if (hasItems(saved.referralRows)) setReferralRows(saved.referralRows.map((r) => ({ ...r })));
    if (hasItems(saved.counterOfferRows)) setCounterOfferRows(saved.counterOfferRows.map((r) => ({ ...r })));
    if (hasItems(saved.reinsurerRows)) setReinsurerUwNames(saved.reinsurerRows.map((r) => r.uwName));
  };

  /** Re-opens the dialog on the decision that is already submitted: loads its saved values back in. */
  const restoreSubmittedDecision = (saved: SubmittedDecision, code: string) => {
    setGrievancesRaised(saved.grievancesRaised ?? 0);
    setValidationRows(hasItems(saved.validationRows) ? saved.validationRows.map((r) => ({ ...r })) : []);
    void loadDecisionCodeOptions(code, codeOfDecisionCodeText(fieldValueOf(saved.fields, "Decision Code") ?? ""));
    setDialogRemarks(saved.remarks ?? remarks);
    restoreSavedTextFields(saved);
    restoreSavedTables(saved);
  };

  const openDecisionDialog = (code: string) => {
    setDialogDecision(code);
    // Counter Sign opened for a held terminal decision keeps that decision as the case decision
    const keepsBaseDecision =
      code === "APPROVER" &&
      counterSignRequested &&
      selectedDecision !== "" &&
      !ACTION_DECISION_OPTIONS.some((o) => o.value === selectedDecision);
    setApproverBaseDecision(keepsBaseDecision ? selectedDecision : "");
    setCounterSignDraft(counterSignRequested);
    setGuidelinesConfirmed(false);
    setDialogStep(1);
    setValidation(null);
    if (code === "REFERRAL") {
      setReinsurerEditOpen(false);
      setGrievanceDialogOpen(false);
    }

    if (submittedDecision && selectedDecision === code) {
      restoreSubmittedDecision(submittedDecision, code);
    } else {
      setValidationRows([]);
      resetDecisionFields();
      void loadDecisionCodeOptions(code, "");
    }

    setDialogOpen(true);
  };

  const handleMainSelectChange = (value: string) => {
    if (!value) return;
    if (value === "CLEAR") {
      setCounterSignRequested(false);
      setCounterSignDraft(false);
      setSelectedDecision("");
      setSubmittedDecision(null);
      setRemarks("");
      setSmokerFlag("");
      resetDecisionFields();
      clearCuwSubmittedDecision(storageKey ?? applicationNo);
      onDecisionSubmit("", "");
      return;
    }
    if (actionDecisionOptions.some((o) => o.value === value) && onActionClick) {
      onActionClick(value);
      return;
    }
    openDecisionDialog(value);
  };

  const handleDialogSubmit = async () => {
    if (validating) return;
    const isReferral = dialogDecision === "REFERRAL";
    // Step 1 Validation
    const stepError = isReferral
      ? referralSelectionError(referralRows, referralCodes, validation?.mandatoryReferTo, grievancesRaised, dialogRemarks)
      : decisionDetailsError(dialogRemarks, effectiveDecision, decisionCodeOptions.length, decisionCodeValue);
    const error =
      stepError ??
      approverError(effectiveDecision, approverReason, approverTarget, approverAssignedTo) ??
      (isReferral ? reinsurerSelectionError(referralRows, referralCodes, reinsurerRows, reinsurerDocChecks) : null);
    if (error) {
      notify(error, "error");
      return;
    }

    // Raise Referral > Reinsurer: save API with the picked reinsurer UW names and the ticked documents
    if (isReferral && isReferralKindSelected(referralRows, referralCodes, "REINSURER")) {
      const saveResult = await saveReinsurerReferral(
        toReinsurerReferralSaveRequest({
          applicationNumber: reinsurerReferralApplicationNo,
          lob: CUW_LOB,
          reinsurers: reinsurerRows,
          documents: referralDocuments.map((doc, rowIndex) => ({
            udsUrnNumber: doc.udsUrnNumber,
            fileName: doc.fileName,
            url: doc.url,
            selected: reinsurerDocChecks[rowIndex]?.some(Boolean) ?? false,
          })),
        }),
      );
      if ("error" in saveResult) {
        notify("Failed to save the reinsurer referral", "error");
        return;
      }
    }

    // Terminal decision with Counter Sign checked: the decision is held, then the Counter Sign form opens next.
    // Closing that form without saving keeps the held decision and drops Counter Sign.
    if (counterSignDraft && !isActionDecision && !guidelinesConfirmed) {
      saveDraft(validationRows.length > 0 ? validationRows : (submittedDecision?.validationRows ?? []));
      switchToActionDecision("APPROVER");
      return;
    }

    // The decision is held and the main Submit validates and submits it
    saveAndClose();
  };

  /** Decision Details table rows as the `uw-decision` / validation requests need them. */
  const decisionRowInputs = () =>
    counterOfferRows.map((row) => ({
      productName: row.productName,
      productCode: productList.find((p) => p.name === row.productName)?.code ?? "",
      isRider: row.isRider,
      productType: row.productType,
      type: row.type,
      bstdCode: row.bstdCode,
      sa: row.sa,
      changedSa: row.changedSa,
      pt: row.pt,
      changedPt: row.changedPt,
      loadingClass: row.loadingClass,
      loadingReason: row.loadingReason,
    }));

  // Keep the rows of the validation response in the held decision, so the UW Guidelines button shows them too
  const persistValidationRows = (rows: CuwSavedValidationRow[]) => {
    const key = storageKey ?? applicationNo;
    const held = loadCuwSubmittedDecision(key);
    if (held) saveCuwSubmittedDecision(key, { ...held, validationRows: rows.map((r) => ({ ...r })) });
  };

  // Main Submit: validation API first; `uw-decision` / `parallel-decision` only when nothing is left to resolve
  const validateAndSubmit = async () => {
    if (hasCuwDecisionProducts(selectedDecision) && counterOfferRows.some(isChangedPtAbovePt)) {
      notify(CHANGED_PT_ABOVE_PT_MESSAGE, "error");
      return;
    }
    const requestApplicationNo = drsApplicationNo || applicationNo;
    // Decision Details rows for Borderline Standard / Counter Offer / Extra Premium, else the member's products
    const validationRows = hasCuwDecisionProducts(selectedDecision)
      ? decisionRowInputs()
      : (products ?? []).map((prod) => ({
          productName: prod.name,
          productCode: prod.code,
          isRider: prod.isRider,
          productType: prod.productType,
          type: "",
          bstdCode: "",
          sa: prod.sa,
          changedSa: "",
          pt: prod.pt,
          changedPt: "",
          loadingClass: "",
          loadingReason: "",
        }));
    const validationRequest = toCuwValidationRequest(requestApplicationNo, {
      partyId,
      decision: selectedDecision,
      // Raise Referral: the master CUW_REF_TO codes of the selected Refer To rows (not their descriptions)
      referTo: dialogDecision === "REFERRAL" ? referralRows.filter((r) => r.selected).map((r) => r.target) : [],
      products: buildCuwValidationProducts(requestApplicationNo, partyId, validationRows),
    });
    console.log("[CuwUwPanel] validation request body:", validationRequest);

    if (validating) return;
    setValidating(true);
    try {
      const result = await validateCuwDecision(validationRequest).unwrap();
      setValidation(result);

      // blocker = "Y": nothing else is checked. The UW Guidelines open with the blocker message, and Save stays
      // disabled (`isBlocked`) so the user cannot move on; without rows there is nothing to show, so a toast is used
      if (result.blocker) {
        if (result.rows.length === 0) {
          notify(result.blockerMessage || BLOCKER_MESSAGE, "error");
          return;
        }
        setValidationRows(mergeSavedRows(result.rows, submittedDecision?.validationRows));
        setGuidelinesConfirmed(false);
        setDialogStep(2);
        setDialogOpen(true);
        return;
      }

      if (result.success) {
        await finalizeSubmit();
        return;
      }

      // If validation returns rows (either from partyValidations or justifications/alerts)
      if (result.rows.length > 0) {
        const rows = mergeSavedRows(result.rows, submittedDecision?.validationRows);
        setValidationRows(rows);
        persistValidationRows(rows);

        // Already handled when the held decision is the Referral / Counter Sign the case needs (REFER_TO of the
        // response allows only that referral) and every guideline is justified; otherwise the UW Guidelines
        // open so the user can resolve them
        const requiresRouting =
          result.referralRequired || result.counterSignRequired || Boolean(result.mandatoryReferTo);
        const routed =
          (!requiresRouting || ["REFERRAL", "APPROVER"].includes(dialogDecision)) &&
          !violatesMandatoryReferral(referralRows, dialogDecision, result.mandatoryReferTo);
        if (routed && !hasBlockerAlert(rows) && areJustificationsComplete(rows)) {
          await finalizeSubmit();
          return;
        }

        // Open UW Guidelines so the user can justify / route the case, then submit again
        setGuidelinesConfirmed(false);
        setDialogStep(2);
        setDialogOpen(true);
        return;
      }

      if (result.partyValidations.length > 0) {
        setPartyValidationRows(result.partyValidations);
        return;
      }

      // Failure without anything to resolve: the decision cannot be submitted
      notify("Validation failed. The decision cannot be submitted.", "error");
    } catch (reason: unknown) {
      // Validation service failed: nothing is submitted and the page stays as it is
      console.error("[CuwUwPanel] validation failed:", reason);
      notify("Unable to validate the decision. Please try again.", "error");
    } finally {
      setValidating(false);
    }
  };

  // Hold the current decision (and UW Guidelines rows) in state + session, and link the main dropdown
  const saveDraft = (rows: CuwSavedValidationRow[] = validationRows) => {
    const draft = buildSubmittedDecision(rows);
    setCounterSignRequested(counterSignDraft);
    setSubmittedDecision(draft);
    setSelectedDecision(caseDecision);
    setRemarks(dialogRemarks);
    saveCuwSubmittedDecision(storageKey ?? applicationNo, {
      ...draft,
      decisionCode: caseDecision,
      remarks: dialogRemarks,
    });
  };

  // Assessment Comment edit: keeps the held decision's remarks (popup box, session copy and Submit payload) in step
  const handleAssessmentCommentChange = (value: string) => {
    setAssessmentComment(value);
    setDialogRemarks(value);
    if (!submittedDecision) return;
    const updated = { ...submittedDecision, remarks: value };
    setRemarks(value);
    setSubmittedDecision(updated);
    saveCuwSubmittedDecision(storageKey ?? applicationNo, { ...updated, decisionCode: selectedDecision });
  };

  // Popup "Save": hold the decision (no API call) and close the popup; the main Submit calls the APIs
  const saveAndClose = () => {
    // Guideline justifications saved earlier stay when the rows are not reloaded in this popup session
    saveDraft(validationRows.length > 0 ? validationRows : (submittedDecision?.validationRows ?? []));
    setDialogOpen(false);
    notify("Decision saved. Click Submit to complete.", "success");
  };

  // Open Counter Sign / Raise Referral from UW Guidelines, keeping the guideline entries
  const switchToActionDecision = (code: "APPROVER" | "REFERRAL") => {
    decisionBeforeActionRef.current = dialogDecision;
    if (!isActionDecision) setApproverBaseDecision(dialogDecision);
    keepCounterOfferRowsRef.current = true;
    setDialogDecision(code);
    if (code === "REFERRAL") {
      const mandatoryRef = validation?.mandatoryReferTo;
      if (mandatoryRef) {
        setReferralRows((prev) =>
          prev.map((r) => ({
            ...r,
            selected: referralRowMatches(r, mandatoryRef),
          })),
        );
        setReinsurerEditOpen(
          referralRows.some((r) => referralRowMatches(r, mandatoryRef) && isCuwReferralKind(referralCodes, r.target, "REINSURER")),
        );
      } else {
        // Only one referral row is pre-selected (CMO / other, then Sr UW, HOD, Reinsurer)
        const picked = pickReferralRow(referralTargetsOf(validationRows), fupCodes);
        setReferralRows((prev) => prev.map((r) => ({ ...r, selected: r.target === picked })));
        setReinsurerEditOpen(picked !== null && isCuwReferralKind(referralCodes, picked, "REINSURER"));
      }
    }
    setDialogStep(1);
  };

  // Back from Counter Sign / Raise Referral to UW Guidelines (saved justifications stay intact)
  const backToGuidelines = () => {
    keepCounterOfferRowsRef.current = true;
    setDialogDecision(approverBaseDecision || decisionBeforeActionRef.current);
    setApproverBaseDecision("");
    setGuidelinesConfirmed(false);
    setDialogStep(2);
  };

  const updateJustification = (
    key: string,
    patch: Partial<Pick<CuwSavedValidationRow, "selectedReasonCode" | "justificationRemark">>,
  ) => {
    setValidationRows((prev) => prev.map((r) => (guidelineRowKey(r) === key ? { ...r, ...patch } : r)));
  };

  const handleGuidelinesConfirm = async () => {
    if (isBlocked) {
      notify(routingMessage || BLOCKER_MESSAGE, "error");
      return;
    }
    if (!areJustificationsComplete(validationRows)) {
      notify(justificationIncompleteMessage(validationRows), "error");
      return;
    }

    // Save the picked reasons / remarks through the `uw-guidelines/save` API before the decision is held
    const guidelinesSaveRequest = toCuwUwGuidelinesSaveRequest(drsApplicationNo || applicationNo, validationRows);
    if (guidelinesSaveRequest) {
      const saveResult = await saveUwGuidelines(guidelinesSaveRequest);
      if ("error" in saveResult) {
        console.error("[CuwUwPanel] uw-guidelines save failed:", saveResult.error);
        notify("Unable to save the UW guidelines. Please try again.", "error");
        return;
      }
    }

    // Referral always takes priority over counter sign; final submit happens from that screen.
    const mandatoryRef = validation?.mandatoryReferTo;
    let nextAction: "REFERRAL" | "APPROVER" | null = null;
    if (validation?.referralRequired || Boolean(mandatoryRef)) {
      nextAction = "REFERRAL";
    } else if (validation?.counterSignRequired) {
      nextAction = "APPROVER";
    }
    if (
      nextAction &&
      (dialogDecision !== nextAction || violatesMandatoryReferral(referralRows, dialogDecision, mandatoryRef))
    ) {
      // Save point: guidelines are held before moving to Counter Sign / Raise Referral
      saveDraft();
      setGuidelinesConfirmed(true);
      switchToActionDecision(nextAction);
      return;
    }

    saveAndClose();
  };

  const parallelBaseInput = () => {
    const { taskId, instanceId } = getDrsTaskIds();
    return {
      applicationNo: drsApplicationNo || applicationNo,
      partyId,
      screenType: CUW_UW_DECISION_SCREEN_TYPE,
      userId: getSessionUser()?.username ?? "",
      taskId,
      instanceId,
      remarks: dialogRemarks.trim(),
    };
  };

  // `assignedTo.name` is the selected user's full name and `assignedTo.value` is that user's NTID
  const ntidOf = (role: string, fullName: string) =>
    assigneeOptionsForRole(role).find((option) => option.value === fullName)?.ntid ?? "";

  const counterSignParallelRequest = () =>
    buildCuwCounterSignParallelDecisionRequest(parallelBaseInput(), {
      reason: approverReason,
      referTo: approverTarget,
      referToCode: readReferToCode(approverTarget),
      assignedTo: approverAssignedTo,
      assignedToNtid: ntidOf(assigneeRoleForReferTo(approverTarget), approverAssignedTo),
      remarks: dialogRemarks,
    });

  /** Raise Referral (Opinion / Referral) and Counter Sign go through the `parallel-decision` API. False when a call failed. */
  const submitParallelDecisions = async (): Promise<boolean> => {
    const parallelBase = parallelBaseInput();
    const selectedReferralInputs = referralRows
      .filter((r) => r.selected)
      .map((r) => ({
        ...r,
        remarks: r.remarks.trim() || dialogRemarks,
        assignedToNtid: ntidOf(assigneeRoleForReferralRow(r.target), r.assignedTo),
      }));
    console.log(
      "[CuwUwPanel] parallel-decision referTo.referValue per selected row:",
      selectedReferralInputs.map((r) => ({
        label: r.label,
        referValue: r.target,
        reason: r.reason,
        remarks: r.remarks,
        assignedTo: r.assignedTo,
        assignedToNtid: r.assignedToNtid,
      })),
    );
    const parallelRequests =
      effectiveDecision === "REFERRAL" || isReferralCode(effectiveDecision)
        ? buildCuwReferralParallelDecisionRequests(parallelBase, selectedReferralInputs)
        : [counterSignParallelRequest()];
    for (const parallelRequest of parallelRequests) {
      console.log("[CuwUwPanel] parallel-decision request payload:", parallelRequest);
      console.log("[CuwUwPanel] parallel-decision payload (JSON):", JSON.stringify(parallelRequest, null, 2));
      const response = await saveParallelDecision(parallelRequest);
      console.log("[CuwUwPanel] parallel-decision response:", response);
      if ("error" in response) {
        console.error("[CuwUwPanel] parallel-decision failed:", response.error);
        return false;
      }
    }
    return true;
  };

  /** Every other decision is saved through the `uw-decision` API. False when the call failed. */
  const submitUwDecision = async (): Promise<boolean> => {
    const { taskId, instanceId } = getDrsTaskIds();
    const currentUsername = getSessionUser()?.username ?? "";
    // Terminal decision: Counter Sign (Y / N) and its parallelDecision items travel with the `uw-decision` request
    const hasCounterSignChoice = caseDecision !== "APPROVER" && caseDecision !== "REFERRAL";
    const isApprover = effectiveDecision === "APPROVER" && !hasCounterSignChoice;
    const otherRequirementType = reconsiderReqTypeOther.trim();
    const uwDecisionRequest = buildCuwUwDecisionRequest({
      applicationNo: drsApplicationNo || applicationNo,
      partyId,
      roleType: getDrsRoleType(),
      screenType: CUW_UW_DECISION_SCREEN_TYPE,
      userId: currentUsername,
      createdBy: currentUsername,
      taskId,
      instanceId,
      // Counter Sign is saved as APPROVER (with reason / referTo / assignedTo), not as the base decision
      decision: isApprover ? "APPROVER" : caseDecision,
      // The selected `uw_decision_mapping` row: its `decisionTypeCode` is sent as `decision`, its `decisionCode` as `decisionCode`
      decisionTypeCode: isApprover
        ? undefined
        : decisionCodeOptions.find((o) => o.value === decisionCodeValue)?.decisionTypeCode,
      decisionCode: isApprover ? undefined : decisionCodeValue,
      uwRemarks: dialogRemarks,
      reasons: subStdReason,
      holdReason,
      postponePeriod: postponementPeriod,
      riskFinding,
      reconsiderPossible,
      reconsiderAfter,
      reconsiderReqType:
        isOtherRequirementType(reconsiderReqType) && otherRequirementType
          ? otherRequirementType
          : reconsiderReqType,
      reconsiderReqDetails,
      approver: isApprover
        ? { reason: approverReason, referTo: readReferToCode(approverTarget), assignedTo: approverAssignedTo }
        : undefined,
      ...(hasCounterSignChoice
        ? {
            counterSign: effectiveDecision === "APPROVER",
            parallelDecision:
              effectiveDecision === "APPROVER" ? counterSignParallelRequest().parallelDecision : undefined,
          }
        : {}),
      rows: decisionRowInputs(),
    });
    console.log("[CuwUwPanel] uw-decision request payload:", uwDecisionRequest);
    console.log("[CuwUwPanel] uw-decision payload (JSON):", JSON.stringify(uwDecisionRequest, null, 2));
    const response = await getUwDecision(uwDecisionRequest);
    console.log("[CuwUwPanel] uw-decision response:", response);
    if ("error" in response) {
      console.error("[CuwUwPanel] uw-decision failed:", response.error);
      return false;
    }
    return true;
  };

  /** Saves the decision through the API that fits it; true when nothing needed saving or every call succeeded. */
  const saveDecisionToApi = (): Promise<boolean> => {
    if (!partyId) {
      console.warn("[CuwUwPanel] uw-decision API not called: partyId is empty", { applicationNo, drsApplicationNo });
      return Promise.resolve(true);
    }
    // A terminal decision with Counter Sign is saved through `uw-decision` (it carries parallelDecision + counterSign)
    const isTerminalCounterSign =
      effectiveDecision === "APPROVER" && caseDecision !== "APPROVER" && caseDecision !== "REFERRAL";
    const usesParallelDecision =
      (["REFERRAL", "APPROVER"].includes(effectiveDecision) && !isTerminalCounterSign) ||
      isReferralCode(effectiveDecision);
    return usesParallelDecision ? submitParallelDecisions() : submitUwDecision();
  };

  const finalizeSubmit = async () => {
    // Member level: save the decision (by code) through the API before the final commit
    if (!(await saveDecisionToApi())) {
      notify("Unable to submit the decision. Please try again.", "error");
      return;
    }

    // Success - Final commit
    const submitted = buildSubmittedDecision();
    setSubmittedDecision(submitted);
    saveCuwSubmittedDecision(storageKey ?? applicationNo, {
      ...submitted,
      decisionCode: caseDecision,
      remarks: dialogRemarks,
    });
    setSelectedDecision(caseDecision);
    setRemarks(dialogRemarks);
    onDecisionSubmit(caseDecision, dialogRemarks);
    setDialogOpen(false);
    notify("Decision submitted successfully", "success");

    // Inbox redirection held for inspection
    const HOLD_INBOX_REDIRECT = true;
    console.log("[CuwUwPanel] Decision submitted successfully. Inbox redirection held:", redirectUrl);
    if (!HOLD_INBOX_REDIRECT) {
      setTimeout(() => {
        replaceUrl(redirectUrl);
      }, 700);
    }
  };

  // Main Submit: final submit of the decision already saved from the dialog
  const handleMainSubmit = () => {
    // Requirement Management edits must be saved before the case is submitted
    if (requirementsDirty) {
      notify("Please save the requirements before submitting.", "warning");
      return;
    }
    if (!submittedDecision || !dialogDecision || !selectedDecision) {
      notify("Please select a decision and complete the decision details before submitting", "error");
      return;
    }
    // Claim Audit / Special Remarks records must each be validated before uw-decision / parallel-decision
    const pendingValidation = findPendingValidationMessage(storageKey ?? applicationNo, requiredValidations);
    if (pendingValidation) {
      notify(pendingValidation, "error");
      return;
    }
    // Counter Sign is ticked but its form was not saved: ask before submitting
    if (counterSignRequested && dialogDecision !== "APPROVER") {
      setCounterSignPromptOpen(true);
      return;
    }
    console.log("[CuwUwPanel] main Submit clicked", { selectedDecision, dialogDecision, partyId });
    void validateAndSubmit();
  };

  const handleDialogClose = () => {
    // Counter Sign form of a terminal decision closed without saving: the terminal decision stays held as it is
    // and the Counter Sign checkbox stays ticked; Submit asks whether to continue with Counter Sign
    if (dialogDecision === "APPROVER" && approverBaseDecision && !guidelinesConfirmed) {
      keepCounterOfferRowsRef.current = true;
      setDialogDecision(approverBaseDecision);
      setApproverBaseDecision("");
      setApproverReason("");
      setApproverTarget("");
      setApproverAssignedTo("");
    }
    setDialogOpen(false);
  };

  // Submit prompt "Yes": open the Counter Sign form for the held terminal decision
  const handleCounterSignPromptYes = () => {
    setCounterSignPromptOpen(false);
    switchToActionDecision("APPROVER");
    setDialogOpen(true);
  };

  // Submit prompt "No": untick Counter Sign and submit the terminal decision
  const handleCounterSignPromptNo = () => {
    setCounterSignPromptOpen(false);
    setCounterSignRequested(false);
    setCounterSignDraft(false);
    void validateAndSubmit();
  };

  const handleAddEpRow = () => {
    const newRow: CounterOfferRow = {
      id: `dd-u${Date.now()}`,
      productName: "",
      isRider: false,
      productType: "base",
      type: "",
      bstdCode: "",
      sa: "—",
      changedSa: "",
      pt: "—",
      changedPt: "",
      loadingClass: "",
      loadingReason: "",
      isUserAdded: true,
    };
    // Only one product to choose from: select it automatically
    const onlyProduct = productList.length === 1 ? productList[0] : undefined;
    setCounterOfferRows((prev) => [...prev, onlyProduct ? counterOfferRowForProduct({ ...newRow, productName: onlyProduct.name }, productList, onlyProduct.name) : newRow]);
  };

  const handleRemoveRow = (id: string) => {
    setCounterOfferRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleRowFieldChange = (id: string, field: keyof CounterOfferRow, value: string) => {
    if (field === "type" && value === "Borderline Standard" && bstdCodeOptions.length === 0) {
      void loadBstdCodeOptions();
    }
    setCounterOfferRows((prev) =>
      prev.map((row) => (row.id === id ? applyCounterOfferChange(row, field, value, productList) : row)),
    );
  };

  const handleSelectAllDocs = (colIndex: number) => {
    setReinsurerDocChecks((prev) => {
      const copy = prev.map((row) => [...row]);
      const shouldCheck = copy.some((row) => !row[colIndex]);
      for (const row of copy) {
        row[colIndex] = shouldCheck;
      }
      return copy;
    });
  };

  const handleDocCheckChange = (rowIndex: number, colIndex: number, checked: boolean) => {
    setReinsurerDocChecks((prev) => {
      const copy = prev.map((row) => [...row]);
      if (copy[rowIndex]) copy[rowIndex][colIndex] = checked;
      return copy;
    });
  };

  // Reinsurer Details Rows Definitions
  // Code and "Reinsurer Name - System" come from `reinsurerDetails[]` of the reinsurer-referral API;
  // "Reinsurer Name - UW" options come from the master `misc` type GUW_REINSU_NM.
  const reinsurerRows = (referralQuery.data?.reinsurers ?? []).map((row, index) => ({
    code: row.code,
    systemName: row.systemName,
    uwName: reinsurerUwNames[index] ?? "",
  }));
  const reinsurerUwOptions = readFirstAvailableMiscOptions(["CUW_REINSU_NM", "GUW_REINSU_NM", "REINSU_NM"]);

  const getEffectiveReinsurerName = (idx: number) => {
    return reinsurerUwNames[idx] || reinsurerRows[idx]?.systemName || reinsurerRows[idx]?.code || `Reinsurer ${idx + 1}`;
  };

  // Reasons options for MultiSelect, from master data: Reject = CUW_NON_MED_RSN, every other decision =
  // CUW_MED_RSN + CUW_NON_MED_RSN. The value is the reason text (master codes repeat across the two types).
  const rejectReasonOptions = readReasonOptions(["CUW_NON_MED_RSN"]);
  const allReasonOptions = readReasonOptions(["CUW_MED_RSN", "CUW_NON_MED_RSN"]);

  const isBstdColumnVisible = counterOfferRows.some((r) => r.type === "Borderline Standard");

  const summaryItems = resolveSummaryItems(summaryFields, breOverallDecision, breOverallRemarks);

  return (
    <Box
      sx={{
        margin: 0,
        padding: "4px 12px",
        background: "transparent",
        border: 0,
        borderRadius: 0,
      }}
    >
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "2fr 1fr" },
          gap: "6px",
        }}
      >
        {/* Read-only Summary (BRE overall or custom summary fields) */}
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: summaryGridColumns(summaryFields),
            background: "#fcfaf9",
            border: "1px solid #eadfd9",
            borderRadius: "8px",
            overflow: "hidden",
            boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
          }}
        >
          {summaryItems.map((field, idx) => (
            <Box
              key={field.label}
              sx={{
                padding: "5px 12px",
                minWidth: 0,
                borderLeft: idx > 0 ? "1px solid #eadfd9" : "none",
              }}
            >
              <Typography
                component="span"
                sx={{
                  display: "block",
                  marginBottom: "2px",
                  color: "#7b716c",
                  fontSize: "11px",
                  fontWeight: 600,
                  letterSpacing: "0.4px",
                  textTransform: "uppercase",
                }}
              >
                {field.label}
              </Typography>
              <Typography
                component="span"
                sx={{
                  color: "#302a27",
                  fontSize: "13px",
                  fontWeight: 800,
                }}
              >
                {field.value}
              </Typography>
            </Box>
          ))}
        </Box>

        {/* Case UW Decision Dropdown (+ read-only Decision Code beside it when the decision is derived) */}
        <Box sx={{ display: "flex", alignItems: "flex-start", gap: "8px", pr: "70px" }}>
        <Box component="label" sx={{ display: "block", flex: 1, minWidth: 0 }}>
          <Typography
            component="span"
            sx={{
              display: "block",
              marginBottom: "2px",
              color: "#7b716c",
              fontSize: "11px",
              fontWeight: 600,
              letterSpacing: "0.4px",
              textTransform: "uppercase",
            }}
          >
            Case UW Decision
          </Typography>
          <Box sx={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Box
              sx={{
                flex: 1,
                minWidth: 0,
                "& .MuiOutlinedInput-notchedOutline": {
                  borderColor: `${decisionBorderColor(decisionReadOnly)} !important`,
                  borderWidth: "2px !important",
                },
                "&:hover .MuiOutlinedInput-notchedOutline": {
                  borderColor: `${decisionBorderColor(decisionReadOnly)} !important`,
                },
                "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
                  borderColor: "#e45f14 !important",
                  borderWidth: "2px !important",
                },
              }}
            >
              <CustomSelect
                value={selectedDecision}
                onChange={handleMainSelectChange}
                options={mainSelectOptions}
                placeholder="Select"
                fullWidth
                disabled={decisionReadOnly}
              />
            </Box>
            {submittedDecision && (
              <CustomTooltip title="View decision details">
                <CustomButton
                  variant="outlined"
                  aria-label="View decision details"
                  onClick={(e) => {
                    e.preventDefault();
                    setViewDialogOpen(true);
                  }}
                  sx={{ width: 30, minWidth: 30, minHeight: 28, p: 0.5, borderRadius: "6px", flexShrink: 0 }}
                >
                  <EyeIcon />
                </CustomButton>
              </CustomTooltip>
            )}
            {submittedDecision && (
              <CustomTooltip title="Edit decision">
                <CustomButton
                  variant="outlined"
                  aria-label="Edit decision"
                  onClick={(e) => {
                    e.preventDefault();
                    openDecisionDialog(selectedDecision);
                  }}
                  sx={{ width: 30, minWidth: 30, minHeight: 28, p: 0.5, borderRadius: "6px", flexShrink: 0 }}
                >
                  <EditIcon width={18} height={18} />
                </CustomButton>
              </CustomTooltip>
            )}
            <CustomTooltip title="Clear decision">
              <span style={{ display: "inline-flex", flexShrink: 0 }}>
                <CustomButton
                  variant="outlined"
                  aria-label="Clear decision"
                  disabled={!selectedDecision || decisionReadOnly}
                  onClick={(e) => {
                    e.preventDefault();
                    handleMainSelectChange("CLEAR");
                  }}
                  sx={{ width: 30, minWidth: 30, minHeight: 28, p: 0.5, borderRadius: "6px", flexShrink: 0 }}
                >
                  <DeleteIcon width={18} height={18} />
                </CustomButton>
              </span>
            </CustomTooltip>
          </Box>
        </Box>
        {decisionReadOnly && (
          <Box component="label" sx={{ display: "block", width: 160, flexShrink: 0 }}>
            <Typography
              component="span"
              sx={{
                display: "block",
                marginBottom: "2px",
                color: "#7b716c",
                fontSize: "11px",
                fontWeight: 600,
                letterSpacing: "0.4px",
                textTransform: "uppercase",
              }}
            >
              Decision Code
            </Typography>
            <CustomTextField
              value={selectedDecision}
              fullWidth
              htmlInputProps={{ readOnly: true, "aria-label": "Decision Code" }}
            />
          </Box>
        )}
        </Box>

        {/* Action buttons + Submit */}
        <Box sx={{ gridColumn: "1 / -1", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", gap: "8px", pr: "70px" }}>
          <Box sx={{ flex: 1, minWidth: 220 }}>
            <CustomTextField
              value={assessmentComment}
              onChange={(e) => handleAssessmentCommentChange(e.target.value.slice(0, 10000))}
              placeholder="Assessment Comment"
              multiline
              minRows={1}
              maxRows={6}
              fullWidth
              size="small"
              htmlInputProps={{ "aria-label": "Assessment Comment" }}
            />
          </Box>
          {actionDecisionOptions.map((opt) => (
            <CustomButton
              key={opt.value}
              variant="outlined"
              // Counter Sign is available only when the Counter Sign checkbox of the terminal decision is checked
              disabled={opt.value === "APPROVER" && !counterSignRequested}
              onClick={() => {
                if (onActionClick) {
                  onActionClick(opt.value);
                } else {
                  openDecisionDialog(opt.value);
                }
              }}
              sx={{
                borderColor: "#e45f14",
                color: "#e45f14",
                fontWeight: "bold",
                "&:hover": { borderColor: "#c94f0d", background: "rgba(228, 95, 20, 0.06)" },
              }}
            >
              {opt.label}
            </CustomButton>
          ))}
          <CustomButton
            variant="contained"
            onClick={handleMainSubmit}
            sx={{
              background: "#e45f14",
              color: "#fff",
              fontWeight: "bold",
              px: 4,
              "&:hover": { background: "#c94f0d" },
            }}
          >
            Submit
          </CustomButton>
        </Box>
      </Box>

      {/* Decision Remarks/Confirmation Dialog */}
      <CustomDialog
        open={dialogOpen}
        onClose={handleDialogClose}
        title={decisionDialogTitle}
        maxWidth="lg"
        fullWidth
        contentSx={{
          maxHeight: "82vh",
          overflowY: "auto",
          scrollBehavior: "smooth",
        }}
        paperSx={{
          maxHeight: "90vh",
          overflow: "hidden",
        }}
      >
        <Box sx={{ p: 1 }}>
          {dialogStep === 2 ? (
            /* STEP 2: UW GUIDELINES VIEW */
            <Box>
              {groupRowsByValidationType(validationRows).map((group) => (
              <GuidelineGroup key={group[0].validationType ?? "other"} type={group[0].validationType}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px" }}>
                  <thead>
                    <tr style={{ background: "#ffead7", color: "#5b261c", fontWeight: 800 }}>
                      <th style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "left", whiteSpace: "nowrap" }}>Validation ID</th>
                      <th style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "left" }}>Reason</th>
                      <th style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "left" }}>Remark</th>
                      <th style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "left" }}>System Action</th>
                      <th style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "left", width: "220px" }}>
                        <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                          Justification/Checklist
                          <CustomTooltip title="Select a reason for each justification and checklist item. A remark is mandatory when the justification reason is Other Reason.">
                            <span
                              role="img"
                              aria-label="Justification instructions"
                              style={{ display: "inline-flex", cursor: "help" }}
                            >
                              <Box
                                component="span"
                                sx={{
                                  display: "inline-flex",
                                  color: "#9a2529",
                                  "& svg": { width: "14px", height: "14px" },
                                }}
                              >
                                <InfoIcon />
                              </Box>
                            </span>
                          </CustomTooltip>
                        </Box>
                      </th>
                      <th style={{ padding: "8px 10px", borderBottom: "1px solid #eadfd9", textAlign: "left", width: "240px" }}>Justification Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.map((row, rowIndex) => {
                      const rowKey = guidelineRowKey(row);
                      // Only justification rows are editable; hard / soft alerts are locked
                      const isEditable = isJustificationRow(row);
                      const isOtherReason = row.selectedReasonCode === OTHER_REASON_CODE;
                      // validationType "V": display only, no dropdown and no remark box
                      const isDisplayOnly = row.validationType === "V";
                      // validationType "J": the remark is mandatory and can be typed straight away
                      const isJType = row.validationType === "J";
                      const remarkEnabled = isEditable && (isJType || row.selectedReasonCode !== "");

                      let remarkPlaceholder = "Not applicable";
                      if (isEditable) {
                       if (!remarkEnabled) remarkPlaceholder = "Select a reason first";
                       else if (isJType || isOtherReason) remarkPlaceholder = "Add remarks (required)";
                       else remarkPlaceholder = "Add remarks (optional)";
                      }

                      return (
                       <tr key={`${rowKey}-${rowIndex}`} data-testid={`cuw-guideline-${row.validationId}`}>
                         <td style={{ ...GUIDELINE_CELL, whiteSpace: "nowrap" }}>{row.validationId || "—"}</td>
                         <td style={GUIDELINE_CELL}>{row.reason}</td>
                         <td style={GUIDELINE_CELL}>{row.remark}</td>
                         <td style={GUIDELINE_CELL}>{row.systemAction || "—"}</td>
                         <td style={GUIDELINE_CELL}>
                           {isDisplayOnly ? (
                             "—"
                           ) : (
                             <CustomSelect
                               value={row.selectedReasonCode}
                               onChange={(val) =>
                                 updateJustification(rowKey, {
                                   selectedReasonCode: val,
                                   justificationRemark: isJType ? row.justificationRemark : "",
                                 })
                               }
                               options={row.justificationOptions.map((o) => ({ value: o.code, label: o.text }))}
                               placeholder={isEditable ? "Select reason" : "Not applicable"}
                               disabled={!isEditable}
                               fullWidth
                             />
                           )}
                         </td>
                         <td style={GUIDELINE_CELL_LAST}>
                           {isDisplayOnly ? (
                             "—"
                           ) : (
                             <CustomTextField
                               value={row.justificationRemark}
                               onChange={(e) => updateJustification(rowKey, { justificationRemark: e.target.value })}
                               placeholder={remarkPlaceholder}
                               disabled={!remarkEnabled}
                               fullWidth
                               size="small"
                             />
                           )}
                         </td>
                       </tr>
                      );
                    })}
                  </tbody>
                </table>
              </GuidelineGroup>
              ))}

              {routingMessage && (
                <Typography
                  component="p"
                  role="alert"
                  sx={{ color: "#9a2529", fontSize: "12px", fontWeight: 700, lineHeight: 1.5, mb: 1 }}
                >
                  {routingMessage}
                </Typography>
              )}

              <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 2, mt: 2 }}>
                <CustomButton
                  variant="outlined"
                  onClick={() => setDialogStep(1)}
                  sx={{
                    borderColor: "#eadfd9",
                    color: "#7b716c",
                    fontWeight: "bold",
                    px: 4,
                  }}
                >
                  Back
                </CustomButton>
                <CustomButton
                  variant="contained"
                  onClick={handleGuidelinesConfirm}
                  sx={{
                    background: "#e45f14",
                    color: "#fff",
                    fontWeight: "bold",
                    px: 4,
                    "&:hover": { background: "#c94f0d" },
                  }}
                >
                  Save
                </CustomButton>
              </Box>
            </Box>
          ) : (
            /* STEP 1: CASE UW DECISION FIELDS VIEW */
            <>
              {/* DECISION + DEPENDENT FIELDS GRID - Case UW Decision leads, UW Remarks is last */}
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr 1fr" },
              gap: "6px 10px",
              mt: "6px",
            }}
          >
            {/* Dialog Decision select - hidden for Reinsurer Referral, Raise Referral and Hold; read-only for Counter Sign */}
            {!isCuwReferralKind(referralCodes, effectiveDecision, "REINSURER") && !["REFERRAL", "HOLD"].includes(dialogDecision) && (
              <Box>
                <Typography
                  component="span"
                  sx={{
                    display: "block",
                    marginBottom: "5px",
                    color: "#444",
                    fontSize: "11px",
                  }}
                >
                  Case UW Decision
                </Typography>
                <Box sx={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <CustomSelect
                      value={dialogDecision}
                      onChange={(val) => {
                        setDialogDecision(val);
                        resetDecisionFields();
                        // Decision Code options depend on the Case UW Decision: call the master API again
                        void loadDecisionCodeOptions(val, "");
                      }}
                      options={isActionDecision ? ACTION_DECISION_OPTIONS : DECISION_OPTIONS}
                      disabled={isActionDecision}
                      placeholder="Select"
                      fullWidth
                    />
                  </Box>
                  {dialogDecision === "APPROVER" && submittedDecision && (
                    <CustomButton
                      variant="outlined"
                      aria-label="View decision details"
                      title="View decision details"
                      onClick={(e) => {
                        e.preventDefault();
                        setViewDialogOpen(true);
                      }}
                      sx={{ width: 30, minWidth: 30, minHeight: 28, p: 0.5, borderRadius: "6px", flexShrink: 0 }}
                    >
                      <EyeIcon />
                    </CustomButton>
                  )}
                </Box>
              </Box>
            )}

            {/* REFERRAL MULTISELECT TABLE */}
            {dialogDecision === "REFERRAL" && (
              <Box sx={{ gridColumn: { xs: "auto", sm: "span 3" }, mt: 0.5 }}>
                <Box sx={{ overflowX: "auto" }}>
                  <table
                    style={{
                      width: "100%",
                      borderCollapse: "collapse",
                      background: "#fff",
                      fontSize: "11px",
                    }}
                  >
                    <thead>
                      <tr style={{ background: "#ffead7", color: "#5b261c" }}>
                        <th style={{ padding: "8px 10px", border: "1px solid #ded9d6", textAlign: "center", width: "40px" }}>
                          <input
                            type="checkbox"
                            disabled={
                              lockedReferTo !== undefined ||
                              referralRows.some((r) => isExclusiveReferral(referralCodes, r.target) && r.selected)
                            }
                            checked={
                              referralRows.length > 0 &&
                              !referralRows.some((r) => isExclusiveReferral(referralCodes, r.target) && r.selected) &&
                              referralRows
                                .filter(
                                  (r) =>
                                    !isExclusiveReferral(referralCodes, r.target) &&
                                    !isSelectAllSkippedReferral(referralCodes, r.target),
                                )
                                .every((r) => r.selected)
                            }
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setReferralRows((prev) =>
                                prev.map((r) => {
                                  // Tele MER / Video MER are mutually exclusive, and MMT Grievance opens its own screen,
                                  // so select-all leaves them unchanged
                                  let selected = checked;
                                  if (isExclusiveReferral(referralCodes, r.target)) selected = false;
                                  else if (isSelectAllSkippedReferral(referralCodes, r.target)) selected = r.selected;
                                  return { ...r, selected };
                                })
                              );
                            }}
                            style={{
                              cursor: referralRows.some((r) => isExclusiveReferral(referralCodes, r.target) && r.selected)
                                ? "not-allowed"
                                : "pointer",
                              transform: "scale(1.1)",
                            }}
                          />
                        </th>
                        <th style={{ padding: "8px 12px", border: "1px solid #ded9d6", textAlign: "left", fontWeight: 800, width: "130px" }}>
                          Refer To
                        </th>
                        <th style={{ padding: "8px 12px", border: "1px solid #ded9d6", textAlign: "left", fontWeight: 800, width: "200px" }}>
                          Reason
                        </th>
                        <th style={{ padding: "8px 12px", border: "1px solid #ded9d6", textAlign: "left", fontWeight: 800, width: "200px" }}>
                          Remarks
                        </th>
                        <th style={{ padding: "8px 12px", border: "1px solid #ded9d6", textAlign: "left", fontWeight: 800, width: "140px" }}>
                          Assigned To
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {referralRows.map((row, index) => {
                        const flags = referralRowFlags(referralRows, row, referralCodes, lockedReferTo);
                        // MMT Grievance row is offered only once a grievance has been raised
                        if (flags.isMmtGrievance && grievancesRaised === 0) return null;
                        return (
                          <ReferralTableRow
                            key={row.target}
                            row={row}
                            flags={flags}
                            referralCodes={referralCodes}
                            assigneeOptions={flags.canAssign ? assigneeOptionsForRole(assigneeRoleForReferralRow(row.target)) : []}
                            grievancesRaised={grievancesRaised}
                            onToggle={(checked) => handleReferralRowToggle(row, index, checked)}
                            onChange={(patch) => setReferralRows((prev) => updateReferralRow(prev, index, patch))}
                          />
                        );
                      })}
                    </tbody>
                  </table>
                </Box>

                {/* REINSURER EDIT SECTION (OPENS AFTER REFERRAL TABLE) */}
                {reinsurerEditOpen && referralRows.find((r) => isCuwReferralKind(referralCodes, r.target, "REINSURER"))?.selected && (
                  <Box
                    ref={reinsurerSectionRef}
                    tabIndex={-1}
                    sx={{
                      p: 2.5,
                      mt: 2,
                      border: "1px solid #eadfd9",
                      borderRadius: "14px",
                      background: "#fffaf6",
                      outline: "none",
                    }}
                  >
                    <Typography
                      component="h3"
                      sx={{
                        fontSize: "15px",
                        fontWeight: 800,
                        color: "#5b261c",
                        mb: 2,
                      }}
                    >
                      Reinsurer Referral Sheet
                    </Typography>

                    <Box
                      sx={{
                        display: "grid",
                        gridTemplateColumns: { xs: "1fr", md: "1.1fr 1.9fr" },
                        gap: "24px",
                        alignItems: "start",
                      }}
                    >
                      {/* Reinsurer selects panel */}
                      <Box
                        sx={{
                          background: "#fff",
                          p: 2,
                          borderRadius: "14px",
                          border: "1px solid #ddd5d0",
                        }}
                      >
                        <Typography
                          component="h4"
                          sx={{
                            fontSize: "14px",
                            fontWeight: 700,
                            color: "#302a27",
                            mb: 1.5,
                          }}
                        >
                          Reinsurer Details
                        </Typography>

                        <Box sx={{ overflowX: "auto" }}>
                          <table
                            style={{
                              width: "100%",
                              borderCollapse: "collapse",
                              background: "#fff",
                              fontSize: "11px",
                            }}
                          >
                            <thead>
                              <tr style={{ background: "#ffead7", color: "#5b261c" }}>
                                <th style={{ padding: "8px 10px", border: "1px solid #ded9d6", textAlign: "left", fontWeight: 800, width: "20%" }}>Code</th>
                                <th style={{ padding: "8px 10px", border: "1px solid #ded9d6", textAlign: "left", fontWeight: 800, width: "40%" }}>Reinsurer Name - System</th>
                                <th style={{ padding: "8px 10px", border: "1px solid #ded9d6", textAlign: "left", fontWeight: 800, width: "40%" }}>Reinsurer Name - UW</th>
                              </tr>
                            </thead>
                            <tbody>
                              {reinsurerRows.map((row, index) => {
                                const options = reinsurerUwOptions.filter(
                                  (opt) => opt.value.toLowerCase() !== row.systemName.toLowerCase()
                                );
                                return (
                                  <tr key={row.code}>
                                    <td style={{ padding: "8px 10px", border: "1px solid #ded9d6", fontWeight: 600 }}>{row.code}</td>
                                    <td style={{ padding: "8px 10px", border: "1px solid #ded9d6" }}>{row.systemName}</td>
                                    <td style={{ padding: "6px 8px", border: "1px solid #ded9d6" }}>
                                      <CustomSelect
                                        value={row.uwName}
                                        onChange={(val) => {
                                          setReinsurerUwNames((prev) => {
                                            const copy = [...prev];
                                            copy[index] = val;
                                            return copy;
                                          });
                                        }}
                                        options={options}
                                        placeholder="Select"
                                        fullWidth
                                      />
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </Box>
                      </Box>

                      {/* Document assignment card */}
                      <Box
                        sx={{
                          border: "1px solid #ddd5d0",
                          borderRadius: "14px",
                          overflow: "hidden",
                          background: "#fff",
                        }}
                      >
                        <Box
                          sx={{
                            padding: "12px 24px",
                            background: "#e95d08",
                            color: "#fff",
                            fontSize: "14px",
                            fontWeight: 800,
                          }}
                        >
                          Assign Documents
                        </Box>

                        <Box sx={{ overflowX: "auto" }}>
                          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
                            <thead>
                              <tr style={{ background: "#ffead7", color: "#302a27" }}>
                                <th style={{ padding: "10px 12px", borderBottom: "1px solid #ded9d6", textAlign: "left", fontWeight: 700, width: "30%" }}>
                                  Document name
                                </th>
                                {reinsurerRows.map((row, index) => (
                                  <th
                                    key={row.code}
                                    style={{
                                      padding: "10px 12px",
                                      borderBottom: "1px solid #ded9d6",
                                      textAlign: "center",
                                      fontWeight: 700,
                                      width: "35%",
                                    }}
                                  >
                                    <Typography sx={{ fontSize: "12px", fontWeight: "bold", display: "block" }}>
                                      {getEffectiveReinsurerName(index)}
                                    </Typography>
                                    <button
                                      type="button"
                                      onClick={() => handleSelectAllDocs(index)}
                                      style={{
                                        display: "block",
                                        margin: "3px auto 0",
                                        padding: 0,
                                        border: 0,
                                        outline: 0,
                                        background: "transparent",
                                        color: "#e95d08",
                                        fontSize: "11px",
                                        textDecoration: "underline",
                                        cursor: "pointer",
                                      }}
                                    >
                                      (Select All)
                                    </button>
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {referralDocuments.length === 0 && (
                                <tr>
                                  <td
                                    colSpan={reinsurerRows.length + 1}
                                    style={{ padding: "10px 12px", borderBottom: "1px solid #ded9d6", color: "#7b716c" }}
                                  >
                                    {referralQuery.isFetching ? "Loading documents..." : "No documents available."}
                                  </td>
                                </tr>
                              )}
                              {referralDocuments.map((doc, rowIndex) => (
                                <tr key={doc.udsUrnNumber || doc.fileName}>
                                  <td style={{ padding: "10px 12px", borderBottom: "1px solid #ded9d6" }}>{doc.fileName}</td>
                                  {reinsurerRows.map((reinsurer, colIndex) => (
                                    <td
                                      key={reinsurer.code}
                                      style={{
                                        padding: "10px 12px",
                                        borderBottom: "1px solid #ded9d6",
                                        textAlign: "center",
                                      }}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={reinsurerDocChecks[rowIndex]?.[colIndex] ?? false}
                                        onChange={(e) =>
                                          handleDocCheckChange(rowIndex, colIndex, e.target.checked)
                                        }
                                        style={{
                                          width: "18px",
                                          height: "18px",
                                          cursor: "pointer",
                                          accentColor: "#e95d08",
                                        }}
                                      />
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </Box>
                      </Box>
                    </Box>

                    {/* Generate Referral Sheet action trigger */}
                    <Box sx={{ display: "flex", gap: "20px", mt: 2.5 }}>
                      <CustomButton
                        variant="outlined"
                        onClick={openReferralSheet}
                        sx={{
                          borderColor: "#aa262a",
                          color: "#aa262a",
                          px: 3.5,
                          py: 1.2,
                          minWidth: "220px",
                          borderRadius: "28px",
                          fontWeight: "bold",
                          textTransform: "none",
                          fontSize: "12px",
                          "&:hover": {
                            borderColor: "#8f1f24",
                            background: "#fff2f2",
                          },
                        }}
                      >
                        Generate Referral Sheet
                      </CustomButton>
                    </Box>
                  </Box>
                )}
              </Box>
            )}

            {/* DECISION CODE - terminal decisions */}
            {dialogDecision !== "REFERRAL" && DECISION_CODE_DECISIONS.has(effectiveDecision) && (
              <Box>
                <Typography
                  component="span"
                  sx={{
                    display: "block",
                    marginBottom: "5px",
                    color: "#444",
                    fontSize: "11px",
                  }}
                >
                  Decision Code
                </Typography>
                <CustomSelect
                  value={decisionCodeValue}
                  onChange={setDecisionCodeValue}
                  options={decisionCodeOptions}
                  placeholder="Select"
                  fullWidth
                />
              </Box>
            )}

            {/* RISK FINDING - terminal decisions except STD / BOR_STD */}
            {dialogDecision !== "REFERRAL" && RISK_FINDING_DECISIONS.has(effectiveDecision) && (
              <Box>
                <Typography
                  component="span"
                  sx={{
                    display: "block",
                    marginBottom: "5px",
                    color: "#444",
                    fontSize: "11px",
                  }}
                >
                  Risk Finding
                </Typography>
                <CustomSelect
                  value={riskFinding}
                  onChange={(val) => setRiskFinding(val)}
                  options={readRiskFindingOptions()}
                  placeholder="Select"
                  fullWidth
                />
              </Box>
            )}

            {/* SMOKER FLAG - Standard decision only */}
            {effectiveDecision === "STD" && (
              <Box>
                <Typography
                  component="span"
                  sx={{
                    display: "block",
                    marginBottom: "5px",
                    color: "#444",
                    fontSize: "11px",
                  }}
                >
                  Smoker Flag
                </Typography>
                <CustomSelect
                  value={smokerFlag}
                  onChange={(val) => setSmokerFlag(val)}
                  options={SMOKER_FLAG_OPTIONS}
                  placeholder="Select"
                  fullWidth
                />
              </Box>
            )}

            {/* REASONS - SUBSTANDARD & REJECT */}
            {effectiveDecision && !["STD", "HOLD", "APPROVER", "REFERRAL"].includes(effectiveDecision) && !isReferralCode(effectiveDecision) && (
              <Box sx={{ gridColumn: "span 2" }}>
                <CustomMultiSelect
                  label="Reasons"
                  value={subStdReason}
                  onChange={(val) => setSubStdReason(val)}
                  options={effectiveDecision === "REJ" ? rejectReasonOptions : allReasonOptions}
                  placeholder="Select reasons"
                  searchable
                />
              </Box>
            )}

            {/* POSTPONEMENT PERIOD */}
            {effectiveDecision === "POSTP" && (
              <Box>
                <Typography
                  component="span"
                  sx={{
                    display: "block",
                    marginBottom: "5px",
                    color: "#444",
                    fontSize: "11px",
                  }}
                >
                  Postponement Period
                </Typography>
                <CustomSelect
                  value={postponementPeriod}
                  onChange={(val) => setPostponementPeriod(val)}
                  options={readPostponementPeriodOptions()}
                  placeholder="Select"
                  fullWidth
                />
              </Box>
            )}

            {/* HOLD REASON */}
            {effectiveDecision === "HOLD" && (
              <Box>
                <Typography
                  component="span"
                  sx={{
                    display: "block",
                    marginBottom: "5px",
                    color: "#444",
                    fontSize: "11px",
                  }}
                >
                  Hold Reasons
                </Typography>
                <CustomSelect
                  value={holdReason}
                  onChange={(val) => setHoldReason(val)}
                  options={readHoldReasonOptions()}
                  placeholder="Select"
                  fullWidth
                />
              </Box>
            )}

            {/* REFERRAL REASONS (non-referral modal decisions) */}
            {dialogDecision !== "REFERRAL" && hasReferralReasonOptions(referralCodes, effectiveDecision) && (
              <Box>
                <Typography
                  component="span"
                  sx={{
                    display: "block",
                    marginBottom: "5px",
                    color: "#444",
                    fontSize: "11px",
                  }}
                >
                  Referral Reason
                </Typography>
                <CustomSearchSelect
                  value={referralReason}
                  onChange={(val) => setReferralReason(val)}
                  options={readReferralReasonOptions(referralCodes, effectiveDecision)}
                  placeholder="Select reason"
                  fullWidth
                />
              </Box>
            )}


            {/* APPROVER FIELDS (FOR REFER TO APPROVER) */}
            {effectiveDecision === "APPROVER" && (
              <>
                <Box>
                  <Typography
                    component="span"
                    sx={{
                      display: "block",
                      marginBottom: "5px",
                      color: "#444",
                      fontSize: "11px",
                    }}
                  >
                    Refer To
                  </Typography>
                  <CustomSelect
                    value={approverTarget}
                    onChange={(val) => {
                      setApproverTarget(val);
                      // Counter Sign reasons and assignees depend on HOD / Sr UW
                      setApproverReason("");
                      setApproverAssignedTo("");
                    }}
                    options={readReferToOptions()}
                    placeholder="Select HOD or Sr UW"
                    fullWidth
                  />
                </Box>

                <Box>
                  <Typography
                    component="span"
                    sx={{
                      display: "block",
                      marginBottom: "5px",
                      color: "#444",
                      fontSize: "11px",
                    }}
                  >
                    Reason
                  </Typography>
                  <CustomSearchSelect
                    value={approverReason}
                    onChange={(val) => setApproverReason(val)}
                    options={readApproverReasonOptions(approverTarget)}
                    placeholder={approverTarget ? "Select Reason" : "Select Refer To first"}
                    disabled={!approverTarget}
                    fullWidth
                  />
                </Box>

                <Box>
                  <Typography
                    component="span"
                    sx={{
                      display: "block",
                      marginBottom: "5px",
                      color: "#444",
                      fontSize: "11px",
                    }}
                  >
                    Assigned To
                  </Typography>
                  <CustomSelect
                    value={approverAssignedTo}
                    onChange={(val) => setApproverAssignedTo(val)}
                    options={assigneeOptionsForRole(assigneeRoleForReferTo(approverTarget))}
                    placeholder={approverTarget ? "Select User" : "Select Refer To first"}
                    disabled={!approverTarget}
                    fullWidth
                  />
                </Box>
              </>
            )}
          </Box>

          {/* RECONSIDERATION CARD FOR DC, POSTP, REJ */}
          {["DC", "POSTP", "REJ"].includes(effectiveDecision) && (
            <Box
              sx={{
                p: 2,
                mt: 3,
                border: "1px solid #eadfd9",
                borderRadius: "10px",
                background: "#fcfaf9",
              }}
            >
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "1fr", sm: "repeat(4, 1fr)" },
                  gap: "6px 10px",
                }}
              >
                <Box
                  sx={{
                    "& .MuiFormLabel-root": { marginBottom: "5px" },
                    "& .MuiFormLabel-root .MuiTypography-root": {
                      color: "#444",
                      fontSize: "11px",
                      fontWeight: 400,
                    },
                  }}
                >
                  <CustomRadioGroup
                    label="Reconsideration Possible?"
                    row
                    value={reconsiderPossible}
                    onChange={(e) => {
                      setReconsiderPossible(e.target.value as "Yes" | "No");
                      if (e.target.value === "No") {
                        setReconsiderAfter("");
                        setReconsiderReqType("");
                        setReconsiderReqTypeOther("");
                      }
                    }}
                    options={[
                      { label: "Yes", value: "Yes" },
                      { label: "No", value: "No" },
                    ]}
                  />
                </Box>

                <Box sx={{ gridColumn: { xs: "auto", sm: "span 3" } }}>
                  <Typography
                    component="span"
                    sx={{
                      display: "block",
                      marginBottom: "5px",
                      color: "#444",
                      fontSize: "11px",
                    }}
                  >
                    Requirement Details
                  </Typography>
                  <CustomTextField
                    value={reconsiderReqDetails}
                    onChange={(e) => setReconsiderReqDetails(e.target.value.slice(0, 4000))}
                    placeholder="Enter details... (max 4000 characters)"
                    multiline
                    rows={3}
                    fullWidth
                    sx={{
                      "& .MuiOutlinedInput-root.MuiInputBase-multiline": {
                        height: "auto",
                        minHeight: "80px",
                        padding: "8px 14px",
                      },
                    }}
                  />
                  <Typography
                    sx={{
                      display: "block",
                      textAlign: "right",
                      fontSize: "10px",
                      color: "#938883",
                      mt: 0.5,
                    }}
                  >
                    {reconsiderReqDetails.length}/4000
                  </Typography>
                </Box>

                {reconsiderPossible === "Yes" && (
                  <>
                    <Box>
                      <Typography
                        component="span"
                        sx={{
                          display: "block",
                          marginBottom: "5px",
                          color: "#444",
                          fontSize: "11px",
                        }}
                      >
                        Reconsider After
                      </Typography>
                      <CustomSelect
                        value={reconsiderAfter}
                        onChange={(val) => setReconsiderAfter(val)}
                        options={readReconsiderAfterOptions()}
                        placeholder="Select"
                        fullWidth
                      />
                    </Box>

                    <Box>
                      <Typography
                        component="span"
                        sx={{
                          display: "block",
                          marginBottom: "5px",
                          color: "#444",
                          fontSize: "11px",
                        }}
                      >
                        Requirement Type
                      </Typography>
                      <CustomSelect
                        value={reconsiderReqType}
                        onChange={(val) => {
                          setReconsiderReqType(val);
                          if (!isOtherRequirementType(val)) setReconsiderReqTypeOther("");
                        }}
                        options={readReconsiderReqTypeOptions()}
                        placeholder="Select"
                        fullWidth
                      />
                    </Box>

                    {isOtherRequirementType(reconsiderReqType) && (
                      <Box>
                        <Typography
                          component="span"
                          sx={{
                            display: "block",
                            marginBottom: "5px",
                            color: "#444",
                            fontSize: "11px",
                          }}
                        >
                          Other Requirement Type
                        </Typography>
                        <CustomTextField
                          value={reconsiderReqTypeOther}
                          onChange={(e) => setReconsiderReqTypeOther(e.target.value)}
                          placeholder="Enter requirement type"
                          fullWidth
                        />
                      </Box>
                    )}
                  </>
                )}

              </Box>
            </Box>
          )}


          {/* COUNTER OFFER DETAILS TABLE FOR CO / BOR_STD / EP */}
          {["CO", "BOR_STD", "EP"].includes(effectiveDecision) && (
            <Box className="counter-offer-layout" sx={{ mt: 3 }}>
              <Typography
                component="h3"
                className="counter-offer-title"
                sx={{ color: "#5b261c", fontSize: "14px", fontWeight: 800, mb: 1.5 }}
              >
                Decision Details
              </Typography>

              <Box
                className="counter-offer-wrap"
                sx={{
                  border: "1px solid #eadfd9",
                  borderRadius: "10px",
                  overflowX: "auto",
                }}
              >
                <table
                  className="counter-offer-table"
                  style={{
                    width: "100%",
                    minWidth: "860px",
                    borderCollapse: "collapse",
                    fontSize: "10px",
                  }}
                >
                  <thead>
                    <tr style={{ background: "#ffead7", color: "#5b261c", fontWeight: 800 }}>
                      <th style={{ padding: "7px 6px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "left", whiteSpace: "nowrap" }}>Product</th>
                      <th style={{ padding: "7px 6px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "left", whiteSpace: "nowrap" }}>Type</th>
                      {isBstdColumnVisible && (
                        <th style={{ padding: "7px 6px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "left", whiteSpace: "nowrap" }}>BSTD Code</th>
                      )}
                      <th style={{ padding: "7px 6px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "left", whiteSpace: "nowrap" }}>SA</th>
                      <th style={{ padding: "7px 6px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "left", whiteSpace: "nowrap" }}>Changed SA</th>
                      <th style={{ padding: "7px 6px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "left", whiteSpace: "nowrap" }}>PT</th>
                      <th style={{ padding: "7px 6px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "left", whiteSpace: "nowrap" }}>Changed PT</th>
                      <th style={{ padding: "7px 6px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "left", whiteSpace: "nowrap" }}>Loading Class</th>
                      <th style={{ padding: "7px 6px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "left", whiteSpace: "nowrap" }}>Loading Reason Code</th>
                      <th style={{ padding: "7px 6px", borderBottom: "1px solid #eadfd9", textAlign: "center" }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {counterOfferRows.map((row) => {
                      // Type dropdown options come from master data based on the effective decision
                      const allTypeOpts = readCounterOfferTypeOptions(effectiveDecision, row.isRider, hasRiders);
                      // Counter Offer / Extra Premium: a Type already chosen for the same product in another row is not offered again
                      const usedTypes = new Set(
                        ["CO", "EP"].includes(effectiveDecision)
                          ? counterOfferRows
                              .filter((other) => other.id !== row.id && other.productName === row.productName && other.type)
                              .map((other) => other.type)
                          : [],
                      );
                      const typeOpts = allTypeOpts.filter((option) => !usedTypes.has(option.value));

                      const isLoadingRow = isLoadingType(row.type);

                      return (
                        <tr key={row.id}>
                          {/* Product */}
                          <td style={{ padding: "7px 6px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9" }}>
                            {row.isUserAdded ? (
                              <CustomSelect
                                value={row.productName}
                                onChange={(val) => handleRowFieldChange(row.id, "productName", val)}
                                options={productList.map((dp) => ({ value: dp.name, label: dp.name }))}
                                placeholder="Select product"
                                fullWidth
                              />
                            ) : (
                              <Typography sx={{ fontSize: "10px", fontWeight: "bold", whiteSpace: "nowrap" }}>
                                {row.productName}
                              </Typography>
                            )}
                          </td>

                          {/* Type */}
                          <td style={{ padding: "7px 6px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9" }}>
                            <CustomSelect
                              value={row.type}
                              onChange={(val) => handleRowFieldChange(row.id, "type", val)}
                              options={typeOpts}
                              placeholder="Select"
                              fullWidth
                              disabled={row.isUserAdded && !row.productName}
                            />
                          </td>

                          {/* BSTD Code (conditional column) */}
                          {isBstdColumnVisible && (
                            <td style={{ padding: "7px 6px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9" }}>
                              <CustomSelect
                                value={row.bstdCode}
                                onChange={(val) => handleRowFieldChange(row.id, "bstdCode", val)}
                                options={bstdCodeOptions}
                                placeholder="Select"
                                fullWidth
                                disabled={row.type !== "Borderline Standard"}
                              />
                            </td>
                          )}

                          {/* SA */}
                          <td style={{ padding: "7px 6px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9" }}>
                            <CustomTextField value={row.sa} disabled fullWidth size="small" />
                          </td>

                          {/* Changed SA */}
                          <td style={{ padding: "7px 6px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9" }}>
                            <CustomTextField
                              value={row.changedSa}
                              onChange={(e) => handleRowFieldChange(row.id, "changedSa", e.target.value)}
                              placeholder="Enter SA"
                              disabled={row.type !== "Reduce Cover"}
                              fullWidth
                              size="small"
                            />
                          </td>

                          {/* PT */}
                          <td style={{ padding: "7px 6px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9" }}>
                            <CustomTextField value={row.pt} disabled fullWidth size="small" />
                          </td>

                          {/* Changed PT */}
                          <td style={{ padding: "7px 6px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9" }}>
                            <CustomTextField
                              value={row.changedPt}
                              onChange={(e) => handleRowFieldChange(row.id, "changedPt", e.target.value)}
                              placeholder="Enter PT"
                              disabled={row.type !== "Reduce PT"}
                              error={isChangedPtAbovePt(row)}
                              helperText={isChangedPtAbovePt(row) ? CHANGED_PT_ABOVE_PT_MESSAGE : undefined}
                              fullWidth
                              size="small"
                            />
                          </td>

                          {/* Loading Class */}
                          <td style={{ padding: "7px 6px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9" }}>
                            <CustomSelect
                              value={row.loadingClass}
                              onChange={(val) => handleRowFieldChange(row.id, "loadingClass", val)}
                              options={isLoadingRow ? readLoadingClassOptions(row.type) : []}
                              placeholder="Select"
                              disabled={!isLoadingRow}
                              fullWidth
                            />
                          </td>

                          {/* Loading Reason Code */}
                          <td style={{ padding: "7px 6px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9" }}>
                            <CustomSelect
                              value={row.loadingReason}
                              onChange={(val) => handleRowFieldChange(row.id, "loadingReason", val)}
                              options={isLoadingRow ? readLoadingReasonOptions(row.type) : []}
                              placeholder="Select"
                              disabled={!isLoadingRow}
                              fullWidth
                            />
                          </td>

                          {/* Actions */}
                          <td style={{ padding: "7px 6px", borderBottom: "1px solid #eadfd9", textAlign: "center" }}>
                            {row.isUserAdded ? (
                              <CustomButton
                                variant="text"
                                onClick={() => handleRemoveRow(row.id)}
                                sx={{ color: "#aa262a", minWidth: 0, p: 0.5 }}
                              >
                                ✕
                              </CustomButton>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </Box>

              {["CO", "EP"].includes(effectiveDecision) && (
                <CustomButton
                  variant="contained"
                  onClick={handleAddEpRow}
                  sx={{
                    mt: 1.5,
                    fontSize: "11px",
                    py: 1,
                    px: 2,
                    background: "#e45f14",
                    "&:hover": { background: "#c94f0d" },
                  }}
                >
                  + Add Row
                </CustomButton>
              )}
            </Box>
          )}

          {/* UW REMARKS - last field before Submit (common to every decision, including Raise Referral) */}
          <Box sx={{ mt: 3 }}>
            <Typography
              component="span"
              sx={{
                display: "block",
                marginBottom: "5px",
                color: "#444",
                fontSize: "11px",
              }}
            >
              UW Remarks
            </Typography>
            <CustomTextField
              value={dialogRemarks}
              onChange={(e) => setDialogRemarks(e.target.value.slice(0, 10000))}
              placeholder="Enter remarks..."
              multiline
              rows={3}
              fullWidth
              sx={{
                "& .MuiOutlinedInput-root.MuiInputBase-multiline": {
                  height: "auto",
                  minHeight: "80px",
                  padding: "8px 14px",
                },
                "& .MuiInputBase-inputMultiline": {
                  resize: "vertical",
                  minHeight: "56px",
                },
              }}
            />
            <Typography
              sx={{
                display: "block",
                textAlign: "right",
                fontSize: "10px",
                color: "#938883",
                mt: 0.5,
              }}
            >
              {dialogRemarks.length}/10000
            </Typography>
          </Box>

          {/* BACK (only when opened from UW Guidelines) + SUBMIT BUTTONS */}
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 2, mt: 4 }}>
            {!isActionDecision && !isCuwReferralKind(referralCodes, effectiveDecision, "REINSURER") && (
              <Box sx={{ mr: "auto" }}>
                <CustomCheckbox
                  label="Counter Sign"
                  checked={counterSignDraft}
                  onChange={(e) => setCounterSignDraft(e.target.checked)}
                />
              </Box>
            )}
            {guidelinesConfirmed && ["APPROVER", "REFERRAL"].includes(dialogDecision) && (
              <CustomButton
                variant="outlined"
                onClick={backToGuidelines}
                sx={{
                  borderColor: "#eadfd9",
                  color: "#7b716c",
                  fontWeight: "bold",
                  px: 4,
                }}
              >
                Back
              </CustomButton>
            )}
            <CustomButton
              variant="contained"
              disabled={validating}
              onClick={handleDialogSubmit}
              sx={{
                background: "#e45f14",
                color: "#fff",
                fontWeight: "bold",
                px: 5,
                py: 1,
                "&:hover": { background: "#c94f0d" },
              }}
            >
              Save
            </CustomButton>
          </Box>
          </>
          )}
        </Box>
      </CustomDialog>

      {/* Counter Sign is ticked but not filled: ask before Submit */}
      <CustomDialog
        open={counterSignPromptOpen}
        onClose={() => setCounterSignPromptOpen(false)}
        title="Counter Sign"
        maxWidth="xs"
        fullWidth
      >
        <Typography sx={{ fontSize: "13px", color: "#302a27" }}>
          You have selected Counter Sign. Do you want to continue?
        </Typography>
        <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 2, mt: 3 }}>
          <CustomButton
            variant="outlined"
            onClick={handleCounterSignPromptNo}
            sx={{ borderColor: "#eadfd9", color: "#7b716c", fontWeight: "bold", px: 4 }}
          >
            No
          </CustomButton>
          <CustomButton
            variant="contained"
            onClick={handleCounterSignPromptYes}
            sx={{ background: "#e45f14", color: "#fff", fontWeight: "bold", px: 4, "&:hover": { background: "#c94f0d" } }}
          >
            Yes
          </CustomButton>
        </Box>
      </CustomDialog>

      {/* Validations returned by the validation API (same modal as DVT); Submit stays blocked until it succeeds */}
      <CustomDialog
        open={partyValidationRows.length > 0}
        onClose={() => setPartyValidationRows([])}
        title="Validations"
        maxWidth="md"
        fullWidth
      >
        <ValidationList rows={partyValidationRows} />
      </CustomDialog>

      {/* Read-only view of the submitted decision */}
      <CuwDecisionDetailsDialog
        open={viewDialogOpen}
        onClose={() => setViewDialogOpen(false)}
        submittedDecision={submittedDecision}
      />

      {/* Referral Sheet popup (Reinsurer): editable sheet; Save sends the whole form */}
      {referralSheetOpen && activeReferralSheet && (
        <ReferralSheetDialog
          open
          onClose={() => setReferralSheetOpen(false)}
          initialForm={{ ...activeReferralSheet, uwName: activeReferralSheet.uwName || getSessionUser()?.displayName || "" }}
          onSave={async (form: ReferralSheetForm) => {
            const result = await saveReferralSheet(toReferralSheetRequest(form));
            if ("error" in result) {
              notify("Failed to save the referral sheet", "error");
              return false;
            }
            const uploadResult = await uploadReferralSheetPdf({
              applicationNumber: reinsurerReferralApplicationNo,
              partyId,
            });
            if ("error" in uploadResult) {
              notify("Failed to upload the referral sheet PDF", "error");
              return false;
            }
            notify("Referral sheet saved successfully", "success");
            setReferralSheetOpen(false);
            return true;
          }}
        />
      )}

      {/* MMT Grievance referral: Raise Grievance screen (Edit / ticking the row opens it) */}
      {grievance && (
        <CuwRaiseGrievanceDialog
          open={grievanceDialogOpen}
          onClose={() => setGrievanceDialogOpen(false)}
          data={grievance.data}
          context={grievance.context}
          requirements={grievance.requirements}
          notify={(message) => notify(message, "success")}
          onRaised={(count) => {
            setGrievancesRaised((current) => current + count);
            if (!dialogOpen || dialogDecision !== "REFERRAL") {
              setDialogDecision("REFERRAL");
              setApproverBaseDecision("");
              setGuidelinesConfirmed(false);
              setDialogStep(1);
              setValidation(null);
              setReinsurerEditOpen(false);
              setDialogOpen(true);
            }
          }}
        />
      )}

      {/* Snackbar notification */}
      <CustomSnackbar
        open={snackbarOpen}
        message={snackbarMessage}
        severity={snackbarSeverity}
        onClose={() => setSnackbarOpen(false)}
      />
    </Box>
  );
}

/** Read-only view of a submitted Case UW Decision (shared by the DRS panel and the member summary page). */
export function CuwDecisionDetailsDialog({
  open,
  onClose,
  submittedDecision,
}: Readonly<{ open: boolean; onClose: () => void; submittedDecision: SubmittedDecision | null }>) {
  return (
    <CustomDialog
      open={open}
      onClose={onClose}
      title="Case UW Decision Details"
      maxWidth="lg"
      fullWidth
    >
      {!submittedDecision && (
        <Box sx={{ p: 1 }}>
          <Typography component="p" sx={{ color: "#7b716c", fontSize: "12px", fontWeight: 600 }}>
            No Case UW Decision has been submitted yet.
          </Typography>
        </Box>
      )}
      {submittedDecision && (
        <Box sx={{ p: 1 }}>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr 1fr" },
              gap: "6px 10px",
            }}
          >
            {submittedDecision.fields.map((field) => (
              <Box key={field.label} sx={field.wide ? { gridColumn: { xs: "auto", sm: "span 2" } } : undefined}>
                <Typography
                  component="span"
                  sx={{ display: "block", marginBottom: "3px", color: "#7b716c", fontSize: "11px", fontWeight: 600 }}
                >
                  {field.label}
                </Typography>
                <Typography
                  component="span"
                  sx={{ display: "block", color: "#302a27", fontSize: "12px", fontWeight: 700, whiteSpace: "pre-wrap", wordBreak: "break-word" }}
                >
                  {field.value}
                </Typography>
              </Box>
            ))}
          </Box>

          {/* Reconsideration Details card (DC / POSTP / REJ) */}
          {submittedDecision.reconsiderationFields.length > 0 && (
            <Box
              sx={{
                p: 2,
                mt: 3,
                border: "1px solid #eadfd9",
                borderRadius: "10px",
                background: "#fcfaf9",
              }}
            >
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "1fr", sm: "repeat(4, 1fr)" },
                  gap: "6px 10px",
                }}
              >
                {submittedDecision.reconsiderationFields.map((field) => (
                  <Box key={field.label} sx={field.wide ? { gridColumn: { xs: "auto", sm: "span 3" } } : undefined}>
                    <Typography
                      component="span"
                      sx={{ display: "block", marginBottom: "3px", color: "#444", fontSize: "11px" }}
                    >
                      {field.label}
                    </Typography>
                    <Typography
                      component="span"
                      sx={{ display: "block", color: "#302a27", fontSize: "12px", fontWeight: 700, whiteSpace: "pre-wrap", wordBreak: "break-word" }}
                    >
                      {field.value}
                    </Typography>
                  </Box>
                ))}
              </Box>
            </Box>
          )}

          {submittedDecision.reinsurerRows.length > 0 && (
            <Box sx={{ mt: 3 }}>
              <Typography component="h3" sx={{ color: "#5b261c", fontSize: "14px", fontWeight: 800, mb: 1.5 }}>
                Reinsurer Details
              </Typography>
              <Box sx={{ border: "1px solid #eadfd9", borderRadius: "10px", overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px" }}>
                  <thead>
                    <tr style={{ background: "#ffead7", color: "#5b261c", fontWeight: 800 }}>
                      <th style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "left" }}>Code</th>
                      <th style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "left" }}>Reinsurer Name - System</th>
                      <th style={{ padding: "8px 10px", borderBottom: "1px solid #eadfd9", textAlign: "left" }}>Reinsurer Name - UW</th>
                    </tr>
                  </thead>
                  <tbody>
                    {submittedDecision.reinsurerRows.map((row) => (
                      <tr key={row.code}>
                        <td style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9" }}>{row.code}</td>
                        <td style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9" }}>{row.systemName}</td>
                        <td style={{ padding: "8px 10px", borderBottom: "1px solid #eadfd9" }}>{row.uwName}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Box>

              <Typography component="h3" sx={{ color: "#5b261c", fontSize: "14px", fontWeight: 800, mt: 2, mb: 1.5 }}>
                Assign Documents
              </Typography>
              <Box sx={{ border: "1px solid #eadfd9", borderRadius: "10px", overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px" }}>
                  <thead>
                    <tr style={{ background: "#ffead7", color: "#5b261c", fontWeight: 800 }}>
                      <th style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "left" }}>Document name</th>
                      {submittedDecision.reinsurerRows.map((row) => (
                        <th key={row.code} style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "center" }}>
                          {row.uwName || row.systemName}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {submittedDecision.documentRows.map((doc) => (
                      <tr key={doc.name}>
                        <td style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9" }}>{doc.name}</td>
                        {submittedDecision.reinsurerRows.map((reinsurer, idx) => (
                          <td key={reinsurer.code} style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "center" }}>
                            {doc.assigned[idx] ? "Yes" : "No"}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Box>
            </Box>
          )}

          {submittedDecision.counterOfferRows.length > 0 && (
            <Box sx={{ mt: 3 }}>
              <Typography component="h3" sx={{ color: "#5b261c", fontSize: "14px", fontWeight: 800, mb: 1.5 }}>
                Decision Details
              </Typography>
              <Box sx={{ border: "1px solid #eadfd9", borderRadius: "10px", overflowX: "auto" }}>
                <table style={{ width: "100%", minWidth: "860px", borderCollapse: "collapse", fontSize: "11px" }}>
                  <thead>
                    <tr style={{ background: "#ffead7", color: "#5b261c", fontWeight: 800 }}>
                      <th style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "left" }}>Product</th>
                      <th style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "left" }}>Type</th>
                      {submittedDecision.showBstdColumn && (
                        <th style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "left" }}>BSTD Code</th>
                      )}
                      <th style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "left" }}>SA</th>
                      <th style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "left" }}>Changed SA</th>
                      <th style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "left" }}>PT</th>
                      <th style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "left" }}>Changed PT</th>
                      <th style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", textAlign: "left" }}>Loading Class</th>
                      <th style={{ padding: "8px 10px", borderBottom: "1px solid #eadfd9", textAlign: "left" }}>Loading Reason Code</th>
                    </tr>
                  </thead>
                  <tbody>
                    {submittedDecision.counterOfferRows.map((row) => (
                      <tr key={row.id}>
                        <td style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9", fontWeight: 700 }}>{row.productName}</td>
                        <td style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9" }}>{row.type}</td>
                        {submittedDecision.showBstdColumn && (
                          <td style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9" }}>{row.bstdCode}</td>
                        )}
                        <td style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9" }}>{row.sa}</td>
                        <td style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9" }}>{row.changedSa}</td>
                        <td style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9" }}>{row.pt}</td>
                        <td style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9" }}>{row.changedPt}</td>
                        <td style={{ padding: "8px 10px", borderRight: "1px solid #eadfd9", borderBottom: "1px solid #eadfd9" }}>{row.loadingClass}</td>
                        <td style={{ padding: "8px 10px", borderBottom: "1px solid #eadfd9" }}>{row.loadingReason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Box>
            </Box>
          )}

          {/* UW Remarks - last field, same as the decision dialog */}
          <Box sx={{ mt: 3 }}>
            <Typography
              component="span"
              sx={{ display: "block", marginBottom: "3px", color: "#444", fontSize: "11px" }}
            >
              {submittedDecision.reinsurerRows.length > 0 ? "Remarks" : "UW Remarks"}
            </Typography>
            <Typography
              component="span"
              sx={{ display: "block", color: "#302a27", fontSize: "12px", fontWeight: 700, whiteSpace: "pre-wrap", wordBreak: "break-word" }}
            >
              {submittedDecision.remarks}
            </Typography>
          </Box>

          {/* Snapshots saved before the validation API keep their static guidelines; new ones show the saved rows */}
          {(submittedDecision.validationRows?.length ?? 0) > 0 || submittedDecision.guidelines.length > 0 ? (
            <Box sx={{ mt: 3 }}>
              <Typography component="h3" sx={{ color: "#5b261c", fontSize: "14px", fontWeight: 800, mb: 1.5 }}>
                UW Guidelines
              </Typography>
              {(submittedDecision.validationRows && submittedDecision.validationRows.length > 0
                ? groupRowsByValidationType(submittedDecision.validationRows)
                : [null]
              ).map((group, groupIndex) => (
              <GuidelineGroup key={group?.[0].validationType ?? `other-${groupIndex}`} type={group?.[0].validationType}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px" }}>
                  <thead>
                    <tr style={{ background: "#ffead7", color: "#5b261c", fontWeight: 800 }}>
                      {(submittedDecision.validationRows?.length ?? 0) > 0 && (
                        <th style={{ ...GUIDELINE_CELL, textAlign: "left", whiteSpace: "nowrap" }}>Validation ID</th>
                      )}
                      <th style={{ ...GUIDELINE_CELL, textAlign: "left" }}>Reason</th>
                      <th style={{ ...GUIDELINE_CELL, textAlign: "left" }}>Remark</th>
                      <th style={{ ...GUIDELINE_CELL, textAlign: "left" }}>System Action</th>
                      <th style={{ ...GUIDELINE_CELL, textAlign: "left" }}>Justification/Checklist</th>
                      <th style={{ ...GUIDELINE_CELL_LAST, textAlign: "left" }}>Justification Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group
                      ? group.map((row, rowIndex) => {
                          const savedReason = row.justificationOptions.find(
                            (o) => o.code === row.selectedReasonCode,
                          )?.text;
                          return (
                            <tr key={`${guidelineRowKey(row)}-${rowIndex}`} data-testid={`cuw-guideline-${row.validationId}`}>
                              <td style={{ ...GUIDELINE_CELL, whiteSpace: "nowrap" }}>{row.validationId || "—"}</td>
                              <td style={GUIDELINE_CELL}>{row.reason}</td>
                              <td style={GUIDELINE_CELL}>{row.remark}</td>
                              <td style={GUIDELINE_CELL}>{row.systemAction || "—"}</td>
                              <td style={GUIDELINE_CELL}>{savedReason || "—"}</td>
                              <td style={GUIDELINE_CELL_LAST}>{row.justificationRemark || "—"}</td>
                            </tr>
                          );
                        })
                      : submittedDecision.guidelines.map((row) => (
                          <tr key={row.reason}>
                            <td style={GUIDELINE_CELL}>{row.reason}</td>
                            <td style={GUIDELINE_CELL}>{row.remark}</td>
                            <td style={GUIDELINE_CELL}>{row.systemAction || "—"}</td>
                            <td style={GUIDELINE_CELL}>{row.justificationReason || "—"}</td>
                            <td style={GUIDELINE_CELL_LAST}>{row.justificationRemark || "—"}</td>
                          </tr>
                        ))}
                  </tbody>
                </table>
              </GuidelineGroup>
              ))}
            </Box>
          ) : null}
        </Box>
      )}
    </CustomDialog>
  );
}

