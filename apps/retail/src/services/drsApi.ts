import type { FetchBaseQueryError } from "@reduxjs/toolkit/query";
import { createApi } from "@reduxjs/toolkit/query/react";
import {
  buildMasDecisionSavePayload,
  type MasDecisionFormValues,
  type MasDecisionSection,
} from "@insurance-poc/common/mas";
import type { DecisionHistoryRow } from "@insurance-poc/common/decision-history";
import type { PivvDetailRow } from "@insurance-poc/common/pivv-details";
import type { RequirementItem } from "@insurance-poc/common/requirement-mgmt";
import {
  absoluteApiBaseUrl,
  buildAuthServiceGetHeaders,
  createBusinessBaseQuery,
  getDrsRoleType,
  getSessionBusinessType,
  getSessionUser,
  isApigeeMode,
  retailBusinessUrls,
  useMock,
  userUrls,
} from "@insurance-poc/utils";
import { DRS_NO_DATA_ERROR, hasEmptyMembersDetails } from "@insurance-poc/common/drs-no-data";
import { getRetailDrsTaskConfig } from "../config/drsTaskConfig";
import retailDrsMock from "../modules/drs/mock/retailDrs.json";
import cvtReinstatementDrsMock from "../modules/drs/mock/cvtReinstatementDrs.json";
import retailUwDecisionHistoryMock from "../../../../mock/drs/retail-uw-decision-history.json";
import cuwDrsMock from "../../../../mock/drs/cuw-informal-drs.json";
import cuwHodDrsMock from "../../../../mock/drs/cuw-hod-drs.json";
import cuwSrUwDrsMock from "../../../../mock/drs/cuw-sr-uw-drs.json";
import suwReinstatementDrsMock from "../../../../mock/drs/suw-reinstatement-drs.json";
import suwReinstatementPdrSaveMock from "../../../../mock/drs/suw-reinstatement-pdr-save.json";
import type { PdrSaveRequest, PdrSaveResult } from "../modules/reinstatement/pdr.types";
import cuwUwDecisionMock from "../../../../mock/drs/cuw-uw-decision.json";
import pivvUwDecisionMock from "../../../../mock/drs/pivv-uw-decision.json";
import pivvUwDecisionFetchMock from "../../../../mock/drs/pivv-uw-decision-fetch.json";
import preLoginUwDecisionMock from "../../../../mock/drs/prelogin-uw-decision.json";
import cuwClaimAuditListMock from "../../../../mock/drs/cuw-claim-audit-list.json";
import cuwUwDecisionHistoryMock from "../../../../mock/drs/cuw-uw-decision-history.json";
import usersByRoleMock from "../../../../mock/drs/users-by-role.json";
import type { ReferralSheetRequest, ReinsurerReferralSaveRequest } from "@insurance-poc/common/referral-sheet";
import reinsurerReferralMock from "../../../../mock/drs/reinsurer-referral.json";
import reinsurerFetchMock from "../../../../mock/drs/reinsurer-fetch.json";
import hoCmoDrsMock from "../modules/drs/mock/ho-cmo-drs.json";
import vendorCmoDrsMock from "../modules/drs/mock/vendor-cmo-drs.json";
import refCmoDrsMock from "../modules/drs/mock/ref-cmo-drs.json";
import masDrsMock from "../modules/drs/mock/mas-drs.json";
import preLoginDrsMock from "../modules/drs/mock/prelogin-drs.json";
import telemerDrsMock from "../../../../mock/drs/telemer-drs.json";
import { readDrsScreenType } from "../modules/drs/cmoDecisionSection";
import type { CvtEditApplicantValues } from "../modules/drs/CvtEditApplicantDialog";
import {
  CUW_LOB,
  mapCuwUwDecisions,
  mapPivvUwDecision,
  mapPivvDetailsFromUwDecision,
  mapDecisionHistory,
  mapRawRequirementRows,
  mapReinsurerReferral,
  mapReferralDecisionHistory,
  mapCuwDrsPayload,
  mapRetailDrsPayload,
  mapPreLoginDrsPayload,
  mapUsersByRole,
  type CuwAssigneeOption,
  type CuwDrsRecord,
  type CuwParallelDecisionRequest,
  type CuwUwGuidelinesSaveRequest,
  type CuwUwDecisionRequest,
  type CuwUwDecisionResult,
  type PivvUwDecisionRequest,
  type PreLoginUwDecisionRequest,
  type PivvUwDecisionResult,
  type PreLoginDecision,
  type PreLoginDrsData,
  type ReferralDecisionHistoryRow,
  type ReinsurerReferralData,
  type ReinsurerReferralRequest,
  type RetailDrsData,
} from "./drsService";

/** CMO DRS request. `memberId` selects one member locally; it is not sent on the DRS body. */
export type CmoDrsQueryArg = {
  applicationNo: string;
  roleType?: string;
  screenType?: string;
  businessType?: string;
  memberId?: string;
  photoRequired?: string;
};

/** Mock CMO payloads, keyed by inbox `roleType`. */
const CMO_DRS_MOCK_BY_ROLE: Record<string, unknown> = {
  CMO_TASK: hoCmoDrsMock,
  VENDOR_CMO_TASK: vendorCmoDrsMock,
  REF_CMO_TASK: refCmoDrsMock,
};

const MAS_DRS_MOCK_BY_ROLE: Record<string, unknown> = {
  MAS_TASK: masDrsMock,
};

/** `url` without its trailing slashes (a loop, since `/\/+$/` backtracks on long runs of slashes). */
const stripTrailingSlashes = (url: string): string => {
  let end = url.length;
  while (end > 0 && url.charAt(end - 1) === "/") {
    end -= 1;
  }
  return url.slice(0, end);
};

/** Request of the member-level `uw-decision/fetch` POST (`level` is always "member"). */
export type CuwMemberUwDecisionRequest = {
  applicationNumber: string;
  partyId: string;
  screenType: string;
  lob: string;
};

/** `lob` sent to the UW decision fetch API for Retail. */
const RETAIL_LOB = CUW_LOB;

/** Request of `parallel-decision` GET (HOD / Sr UW Underwriting Decision History). */
export type CuwUwDecisionHistoryRequest = {
  appNo?: string;
  applicationNumber?: string;
  partyId?: string;
  screenType?: string;
  lob?: string;
};

export type CuwClaimAuditListRequest = {
  applicationNumber: string;
  partyId: string;
};

/** `data.commonSection` and `data.membersDetails` of the DRS response, sent back as-is with the requirement save. */
export type CuwDrsRequirementData = {
  commonSection: unknown;
  membersDetails: unknown;
};

/** Request of `uw-decision/fetch` (CVT Decision History). */
export type RetailUwDecisionHistoryRequest = {
  applicationNumber: string;
};

/** PreLogin DRS fetch request. `preloginId` is the `:applicationNo` route param; `applicationNo` is sent empty. */
export type PreLoginDrsQueryArg = {
  preloginId: string;
};

export type SavePreLoginDecisionArg = {
  preloginId: string;
  /** Customer (`membersDetails[].customerDetailId`) the decision belongs to. */
  customerDetailId: string;
  decision: PreLoginDecision;
  userId?: string;
};

export type SavePreLoginRequirementsArg = {
  preloginId: string;
  /** Customer (`membersDetails[].customerDetailId`) the requirement rows belong to. */
  customerDetailId: string;
  requirements: RequirementItem[];
  initialRequirements?: RequirementItem[];
  userId?: string;
};

export type RetailDrsQueryArg = {
  applicationNo: string;
  roleType?: string;
  screenType?: string;
  businessType?: string;
  photoRequired?: string;
};

export type SaveRetailDrsRequirementsArg = {
  applicationNo: string;
  requirements: RequirementItem[];
  initialRequirements?: RequirementItem[];
  roleType?: string;
  screenType?: string;
  businessType?: string;
  lob?: string;
  userId?: string;
  queryArg?: RetailDrsQueryArg;
  /** CUW: when set, the whole DRS response (with the updated requirements) is sent instead of the `requirementManagement` section only. */
  drsData?: CuwDrsRequirementData;
  caseType?: string;
};

export type SaveRetailDrsApplicantArg = {
  applicationNo: string;
  applicantId: string;
  partyId?: string;
  memberType?: string;
  values: CvtEditApplicantValues;
  initialValues?: CvtEditApplicantValues;
  roleType?: string;
  screenType?: string;
  businessType?: string;
  userId?: string;
  queryArg: RetailDrsQueryArg;
};

export type SaveRetailDrsMasDecisionArg = {
  applicationNo: string;
  section: MasDecisionSection;
  values: MasDecisionFormValues;
  memberType?: string;
  partyId?: string;
  lifeNumber?: string;
  roleType?: string;
  screenType?: string;
  businessType?: string;
  userId?: string;
  queryArg?: CmoDrsQueryArg;
};

type KeyValueField = { key: string; label: string; value: string };

type FieldMapping = {
  key: string;
  label: string;
  field: keyof CvtEditApplicantValues;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readError(reason: unknown): string {
  return reason instanceof Error ? reason.message : "Unable to load the Retail DRS.";
}

function customError(error: string): FetchBaseQueryError {
  return { status: "CUSTOM_ERROR", error };
}

/** Raw DRS payload as query data; a 200 with empty `membersDetails` becomes the "no data" error. */
function drsPayloadResult(payload: unknown): { data: unknown } | { error: FetchBaseQueryError } {
  return hasEmptyMembersDetails(payload)
    ? { error: customError(DRS_NO_DATA_ERROR) }
    : { data: payload };
}

/** DRS fetch request body. `roleType` / `screenType` / `businessType` come from `drsTaskConfig` unless passed explicitly. */
function buildDrsRequestBody(arg: RetailDrsQueryArg) {
  const taskConfig = getRetailDrsTaskConfig(arg.roleType ?? getDrsRoleType());
  return {
    applicationNo: arg.applicationNo,
    roleType: arg.roleType || taskConfig.roleType,
    screenType: arg.screenType || taskConfig.screenType,
    businessType: arg.businessType || taskConfig.businessType,
    photoRequired: arg.photoRequired ?? "Y",
  };
}

const isPersistedRequirementId = (item: RequirementItem): boolean =>
  typeof item.id === "number" ||
  (typeof item.id === "string" && !item.id.startsWith("req-") && Number.isFinite(Number(item.id)) && Number(item.id) > 0);

export const toRequirementRequestItem = (item: RequirementItem) => {
  let reqId: number | undefined;
  if (typeof item.requirementId === "number") {
    reqId = item.requirementId;
  } else if (isPersistedRequirementId(item)) {
    reqId = Number(item.id);
  }

  const payload: Record<string, unknown> = {
    status: item.status || "Pending",
    ocrStatus: item.ocrStatus === "-" ? "" : (item.ocrStatus ?? ""),
    team: item.team ?? "",
    profile: item.profile ?? "",
    category: item.category ?? "",
    subCategory: item.subCategory ?? "",
    document: item.document ?? "",
    reason: item.reason ?? "",
    fupCode: item.fupCode ?? "",
    extraRemarks: item.extraRemarks ?? "",
    description: item.description ?? "",
    requirementPoolType: item.requirementPoolType || item.team || "",
  };

  if (reqId !== undefined) payload.requirementId = reqId;
  if (item.partyId !== undefined) payload.partyId = item.partyId;
  if (item.memberType !== undefined) payload.memberType = item.memberType;

  return payload;
};

function isRequirementRowChangedOrNew(item: RequirementItem, initialList?: RequirementItem[]): boolean {
  const isNew = Boolean(item.isNew) || (typeof item.id === "string" && item.id.startsWith("req-"));
  if (isNew) return true;

  if (!initialList || initialList.length === 0) {
    return true;
  }

  const initial = initialList.find(
    (init) =>
      init.id === item.id ||
      (typeof item.requirementId === "number" && typeof init.requirementId === "number" && init.requirementId === item.requirementId),
  );

  if (!initial) {
    return true;
  }

  return (
    toCleanString(item.status) !== toCleanString(initial.status) ||
    toCleanString(item.extraRemarks) !== toCleanString(initial.extraRemarks) ||
    toCleanString(item.description) !== toCleanString(initial.description) ||
    toCleanString(item.reason) !== toCleanString(initial.reason) ||
    toCleanString(item.profile) !== toCleanString(initial.profile) ||
    toCleanString(item.fupCode) !== toCleanString(initial.fupCode) ||
    toCleanString(item.category) !== toCleanString(initial.category) ||
    toCleanString(item.subCategory) !== toCleanString(initial.subCategory) ||
    toCleanString(item.document) !== toCleanString(initial.document) ||
    toCleanString(item.team) !== toCleanString(initial.team) ||
    toCleanString(item.ocrStatus) !== toCleanString(initial.ocrStatus) ||
    toCleanString(item.requirementPoolType) !== toCleanString(initial.requirementPoolType)
  );
}

export function buildRequirementsSavePayload(arg: SaveRetailDrsRequirementsArg) {
  const sessionUser = getSessionUser();
  const userId = arg.userId ?? sessionUser?.username ?? "cvt.user";
  const taskType = arg.roleType ?? getDrsRoleType();
  const taskConfig = getRetailDrsTaskConfig(taskType);
  const roleType = arg.roleType ?? taskConfig.roleType ?? "CVT_TASK";
  const screenType = arg.screenType ?? taskConfig.screenType ?? "CVT";
  const businessType = arg.businessType ?? getSessionBusinessType() ?? taskConfig.businessType ?? "RETAIL";

  const rowsToSave = arg.initialRequirements
    ? arg.requirements.filter((item) => isRequirementRowChangedOrNew(item, arg.initialRequirements))
    : arg.requirements;

  const payload = {
    applicationNo: arg.applicationNo,
    userId,
    roleType,
    screenType,
    businessType,
    data: {
      commonSection: [
        {
          name: "requirementManagement",
          rows: rowsToSave.map(toRequirementRequestItem),
        },
      ],
    },
  };

  return payload;
}

/**
 * PreLogin requirement save body (`PUT drs-data`). Changed / new rows of one customer go under
 * `data.membersDetails[].sections[requirementManagement].rows`; `requirementId` is sent only for existing rows.
 */
export function buildPreLoginRequirementsSavePayload(arg: SavePreLoginRequirementsArg) {
  const taskConfig = getRetailDrsTaskConfig("PRE_LOGIN_CUW_TASK");
  const rowsToSave = arg.initialRequirements
    ? arg.requirements.filter((item) => isRequirementRowChangedOrNew(item, arg.initialRequirements))
    : arg.requirements;

  return {
    preloginId: arg.preloginId,
    screenType: taskConfig.screenType,
    businessType: taskConfig.businessType,
    userId: arg.userId ?? getSessionUser()?.username ?? "uw.user",
    data: {
      membersDetails: [
        {
          customerDetailId: arg.customerDetailId,
          sections: [
            {
              name: "requirementManagement",
              rows: rowsToSave.map((item) => {
                // The customer is identified by `customerDetailId`, so the party / member type are not sent.
                const { partyId: _partyId, memberType: _memberType, ...row } = toRequirementRequestItem(item);
                return { customerDetailId: arg.customerDetailId, ...row };
              }),
            },
          ],
        },
      ],
    },
  };
}

/**
 * PreLogin decision save body (`PUT drs-data`): one `preloginDecision` section for one customer.
 * `medicalDecision` is sent only when the approval requires medical (sample doc, section 2).
 */
export function buildPreLoginDecisionSavePayload(arg: SavePreLoginDecisionArg) {
  const taskConfig = getRetailDrsTaskConfig("PRE_LOGIN_CUW_TASK");
  const { approvalRequired, financialDecision, medicalDecision, uwRemarks } = arg.decision;
  const medicalRequired = approvalRequired.toLowerCase().includes("medical");

  return {
    preloginId: arg.preloginId,
    screenType: taskConfig.screenType,
    businessType: taskConfig.businessType,
    userId: arg.userId ?? getSessionUser()?.username ?? "uw.user",
    data: {
      membersDetails: [
        {
          customerDetailId: arg.customerDetailId,
          sections: [
            {
              name: "preloginDecision",
              value: {
                customerDetailId: arg.customerDetailId,
                financialDecision,
                ...(medicalRequired ? { medicalDecision } : {}),
                uwRemarks,
              },
            },
          ],
        },
      ],
    },
  };
}

const PERSONAL_KYC_MAPPINGS: FieldMapping[] = [
  { key: "proposerSummary.dob", label: "Date Of Birth", field: "dob" },
  { key: "proposerSummary.gender", label: "Gender", field: "gender" },
  { key: "proposerSummary.residentStatus", label: "Resident Status", field: "residentialStatus" },
  { key: "kycDetails.panNumber", label: "Pan Number", field: "panNumber" },
  { key: "kycDetails.isPanValid", label: "Pan Flag", field: "panFlag" },
  { key: "kycDetails.pranNo", label: "Pran Number", field: "pranNumber" },
  { key: "kycDetails.dobDocument", label: "Dob Document", field: "ageProof" },
  { key: "kycDetails.genderDocument", label: "Gender Document", field: "identityProof" },
  { key: "kycDetails.pincodeDocument", label: "Pincode Document", field: "addressProof" },
];

const ADDRESS_MAPPINGS: Array<FieldMapping & { groupLabel: string }> = [
  {
    groupLabel: "Communication Address",
    key: "address.communication.pinCode",
    label: "Pincode",
    field: "communicationPincode",
  },
  {
    groupLabel: "Permanent Address",
    key: "address.permanent.pinCode",
    label: "Pincode",
    field: "permanentPincode",
  },
];

const toCleanString = (value?: string): string => (value === undefined ? "" : value.trim());

const isChanged = (arg: SaveRetailDrsApplicantArg, field: keyof CvtEditApplicantValues): boolean =>
  toCleanString(arg.values[field]) !== toCleanString(arg.initialValues?.[field]);

/** Only the edited fields are sent, each with the `key` the DRS response uses for it. */
export function buildRetailApplicantSavePayload(arg: SaveRetailDrsApplicantArg) {
  const taskConfig = getRetailDrsTaskConfig(arg.roleType ?? getDrsRoleType());
  const userId = arg.userId ?? getSessionUser()?.username ?? "cvt.user";

  const personalFields: KeyValueField[] = PERSONAL_KYC_MAPPINGS.filter((mapping) => isChanged(arg, mapping.field)).map(
    (mapping) => ({ key: mapping.key, label: mapping.label, value: arg.values[mapping.field] }),
  );
  const addressGroups = ADDRESS_MAPPINGS.filter((mapping) => isChanged(arg, mapping.field)).map((mapping) => ({
    label: mapping.groupLabel,
    value: [{ key: mapping.key, label: mapping.label, value: arg.values[mapping.field] }],
  }));

  const applicantProfileValue: Record<string, unknown> = {};
  if (personalFields.length > 0) applicantProfileValue.personal_kyc = { groups: [personalFields] };
  if (addressGroups.length > 0) applicantProfileValue.contact_and_address = { value: addressGroups };

  const keysSent = [
    ...personalFields.map((field) => field.key),
    ...addressGroups.flatMap((group) => group.value.map((field) => field.key)),
  ];

  const payload = {
    applicationNo: arg.applicationNo,
    userId,
    roleType: arg.roleType ?? taskConfig.roleType,
    screenType: arg.screenType ?? taskConfig.screenType,
    businessType: arg.businessType ?? getSessionBusinessType() ?? taskConfig.businessType,
    data: {
      membersDetails: [
        {
          memberType: arg.memberType ?? arg.applicantId,
          partyId: arg.partyId ?? "",
          sections: [{ name: "applicantProfile", value: applicantProfileValue }],
        },
      ],
    },
  };

  return { payload, keysSent };
}

function buildMasDecisionSaveRequest(arg: SaveRetailDrsMasDecisionArg) {
  const sessionUser = getSessionUser();
  const userId = arg.userId ?? sessionUser?.username ?? "cvt.user";
  const taskType = arg.roleType ?? getDrsRoleType();
  const taskConfig = getRetailDrsTaskConfig(taskType);
  const roleType = arg.roleType ?? taskConfig.roleType ?? "MAS_TASK";
  const screenType = arg.screenType ?? taskConfig.screenType ?? "MAS";
  const businessType = arg.businessType ?? getSessionBusinessType() ?? taskConfig.businessType ?? "RETAIL";

  return buildMasDecisionSavePayload({
    applicationNo: arg.applicationNo,
    userId,
    roleType,
    screenType,
    businessType,
    section: arg.section,
    values: arg.values,
    memberType: arg.memberType,
    partyId: arg.partyId,
    lifeNumber: arg.lifeNumber,
  });
}

function applyMasSaveToMock(saveBody: ReturnType<typeof buildMasDecisionSavePayload>): unknown {
  const clone = structuredClone(masDrsMock) as {
    data?: { membersDetails?: Array<Record<string, unknown>> };
  };
  const incomingMember = saveBody.data.membersDetails[0];
  const members = clone.data?.membersDetails;
  if (!incomingMember || !Array.isArray(members) || members.length === 0) return masDrsMock;
  const target = members[0];
  if (incomingMember.memberType) target.memberType = incomingMember.memberType;
  if (incomingMember.partyId) target.partyId = incomingMember.partyId;
  if (incomingMember.lifeNumber) target.lifeNumber = incomingMember.lifeNumber;
  const incomingSections = incomingMember.sections;
  if (!Array.isArray(incomingSections)) return clone;
  const sections = Array.isArray(target.sections) ? [...target.sections] : [];
  const masIdx = sections.findIndex((entry) => isRecord(entry) && entry.name === "masDecision");
  const masSection = incomingSections.find((entry) => isRecord(entry) && entry.name === "masDecision");
  if (masSection) {
    if (masIdx >= 0) sections[masIdx] = masSection;
    else sections.push(masSection);
  }
  target.sections = sections;
  return clone;
}

export const retailDrsApi = createApi({
  reducerPath: "retailDrsApi",
  baseQuery: createBusinessBaseQuery(absoluteApiBaseUrl),
  endpoints: (build) => ({
    getRetailDrs: build.query<RetailDrsData, RetailDrsQueryArg>({
      async queryFn(arg, _api, _extra, baseQuery) {
        if (useMock) {
          const role = (arg.roleType ?? getDrsRoleType())?.trim().toUpperCase();
          const screen = arg.screenType?.trim().toUpperCase();
          if (role === "TELE_MER_TASK" || role === "TELE_MER" || screen === "TELE_MER") {
            return { data: mapRetailDrsPayload(telemerDrsMock) };
          }
          if (
            role === "CVT_REINSTATEMENT_TASK" ||
            role === "CVT_REINSTATEMENT" ||
            screen === "CVT_REINSTATEMENT"
          ) {
            if (hasEmptyMembersDetails(cvtReinstatementDrsMock)) return { error: customError(DRS_NO_DATA_ERROR) };
            return { data: mapRetailDrsPayload(cvtReinstatementDrsMock) };
          }
          if (hasEmptyMembersDetails(retailDrsMock)) return { error: customError(DRS_NO_DATA_ERROR) };
          return { data: mapRetailDrsPayload(retailDrsMock) };
        }
        const drsDataUrl = retailBusinessUrls.drsData;
        if (drsDataUrl.length === 0) {
          return { error: customError("Retail DRS data API is not configured.") };
        }

        const result = await baseQuery({
          url: drsDataUrl,
          method: "POST",
          body: buildDrsRequestBody(arg),
          headers: { accept: "*/*", "Content-Type": "application/json" },
        });
        if (result.error) return { error: result.error };
        if (hasEmptyMembersDetails(result.data)) return { error: customError(DRS_NO_DATA_ERROR) };

        try {
          return { data: mapRetailDrsPayload(result.data) };
        } catch (reason: unknown) {
          return { error: customError(readError(reason)) };
        }
      },
    }),
    /** PreLogin DRS fetch. POST `drs-data` with `X-LOB: R`; body is `{ applicationNo: "", screenType, businessType, preloginId }`. */
    getPreLoginDrs: build.query<PreLoginDrsData, PreLoginDrsQueryArg>({
      async queryFn(arg, _api, _extra, baseQuery) {
        const taskConfig = getRetailDrsTaskConfig("PRE_LOGIN_CUW_TASK");
        const requestBody = {
          applicationNo: "",
          screenType: taskConfig.screenType,
          businessType: taskConfig.businessType,
          preloginId: arg.preloginId,
          photoRequired: "Y",
        };
        console.log("[getPreLoginDrs] request payload:", requestBody);
        if (useMock) {
          console.log("[getPreLoginDrs] response (mock):", preLoginDrsMock);
          if (hasEmptyMembersDetails(preLoginDrsMock)) return { error: customError(DRS_NO_DATA_ERROR) };
          try {
            return { data: mapPreLoginDrsPayload(preLoginDrsMock) };
          } catch (reason: unknown) {
            return { error: customError(readError(reason)) };
          }
        }
        const drsDataUrl = retailBusinessUrls.drsData;
        if (drsDataUrl.length === 0) {
          return { error: customError("Retail DRS data API is not configured.") };
        }

        const result = await baseQuery({
          url: drsDataUrl,
          method: "POST",
          body: requestBody,
          headers: { accept: "*/*", "Content-Type": "application/json", "X-LOB": "R" },
        });
        if (result.error) {
          console.log("[getPreLoginDrs] response error:", result.error);
          return { error: result.error };
        }
        console.log("[getPreLoginDrs] response:", result.data);
        if (hasEmptyMembersDetails(result.data)) return { error: customError(DRS_NO_DATA_ERROR) };

        try {
          return { data: mapPreLoginDrsPayload(result.data) };
        } catch (reason: unknown) {
          return { error: customError(readError(reason)) };
        }
      },
    }),
    /** PreLogin requirement add / update. PUT `drs-data` with `X-LOB: R`; the response is the full PreLogin fetch body. */
    savePreLoginRequirements: build.mutation<RequirementItem[], SavePreLoginRequirementsArg>({
      async queryFn(arg, api, _extra, baseQuery) {
        const body = buildPreLoginRequirementsSavePayload(arg);
        console.log("[savePreLoginRequirements] PUT payload to send:", body);

        const findMember = (members: PreLoginDrsData["members"]) =>
          members.find((member) => member.customerDetailId === arg.customerDetailId);

        if (useMock) {
          api.dispatch(
            retailDrsApi.util.updateQueryData("getPreLoginDrs", { preloginId: arg.preloginId }, (draft) => {
              const member = findMember(draft.members);
              if (member) member.requirements = arg.requirements;
              draft.requirements = draft.members.flatMap((item) => item.requirements);
            }),
          );
          return { data: arg.requirements };
        }

        const drsDataUrl = retailBusinessUrls.drsDataSave;
        if (drsDataUrl.length === 0) {
          return { error: customError("Retail DRS data API is not configured.") };
        }

        const result = await baseQuery({
          url: drsDataUrl,
          method: isApigeeMode() ? "POST" : "PUT",
          body,
          headers: { accept: "*/*", "Content-Type": "application/json", "X-LOB": "R" },
        });
        if (result.error) {
          console.log("[savePreLoginRequirements] response error:", result.error);
          return { error: result.error };
        }
        console.log("[savePreLoginRequirements] response:", result.data);

        let refreshed: PreLoginDrsData;
        try {
          refreshed = mapPreLoginDrsPayload(result.data);
        } catch (reason: unknown) {
          return { error: customError(readError(reason)) };
        }
        // The response carries every member again, so the whole fetch cache is replaced.
        api.dispatch(
          retailDrsApi.util.updateQueryData("getPreLoginDrs", { preloginId: arg.preloginId }, (draft) => {
            Object.assign(draft, refreshed);
          }),
        );
        return { data: findMember(refreshed.members)?.requirements ?? [] };
      },
    }),
    /** PreLogin decision submit. PUT `drs-data` with `X-LOB: R`; the response is the full PreLogin fetch body. */
    savePreLoginDecision: build.mutation<PreLoginDecision, SavePreLoginDecisionArg>({
      async queryFn(arg, api, _extra, baseQuery) {
        const body = buildPreLoginDecisionSavePayload(arg);
        console.log("[savePreLoginDecision] PUT payload to send:", body);

        if (useMock) {
          api.dispatch(
            retailDrsApi.util.updateQueryData("getPreLoginDrs", { preloginId: arg.preloginId }, (draft) => {
              const member = draft.members.find((item) => item.customerDetailId === arg.customerDetailId);
              if (member) member.decision = arg.decision;
            }),
          );
          return { data: arg.decision };
        }

        const drsDataUrl = retailBusinessUrls.drsDataSave;
        if (drsDataUrl.length === 0) {
          return { error: customError("Retail DRS data API is not configured.") };
        }

        const result = await baseQuery({
          url: drsDataUrl,
          method: isApigeeMode() ? "POST" : "PUT",
          body,
          headers: { accept: "*/*", "Content-Type": "application/json", "X-LOB": "R" },
        });
        if (result.error) {
          console.log("[savePreLoginDecision] response error:", result.error);
          return { error: result.error };
        }
        console.log("[savePreLoginDecision] response:", result.data);

        let refreshed: PreLoginDrsData;
        try {
          refreshed = mapPreLoginDrsPayload(result.data);
        } catch (reason: unknown) {
          return { error: customError(readError(reason)) };
        }
        // The response carries every member again, so the whole fetch cache is replaced.
        api.dispatch(
          retailDrsApi.util.updateQueryData("getPreLoginDrs", { preloginId: arg.preloginId }, (draft) => {
            Object.assign(draft, refreshed);
          }),
        );
        const saved = refreshed.members.find((member) => member.customerDetailId === arg.customerDetailId);
        return { data: saved?.decision ?? arg.decision };
      },
    }),
    /** Decision History of the application (CVT page load). */
    getRetailUwDecisionHistory: build.query<DecisionHistoryRow[], RetailUwDecisionHistoryRequest>({
      async queryFn(arg, _api, _extra, baseQuery) {
        if (useMock) return { data: mapDecisionHistory(retailUwDecisionHistoryMock) };
        const fetchUrl = retailBusinessUrls.uwDecisionFetch;
        if (fetchUrl.length === 0) {
          return { error: customError("UW decision fetch API is not configured.") };
        }

        const result = await baseQuery({
          url: fetchUrl,
          method: "POST",
          body: {
            applicationNumber: arg.applicationNumber,
            level: "application",
            screenType: "CVT",
            lob: RETAIL_LOB,
          },
          headers: { accept: "*/*", "Content-Type": "application/json" },
        });
        if (result.error) return { error: result.error };
        return { data: mapDecisionHistory(result.data) };
      },
    }),
    /** Member-level UW decision (`uw-decision/fetch`, `level: "member"`), called when a member's DRS loads. */
    getCuwMemberUwDecision: build.query<unknown, CuwMemberUwDecisionRequest>({
      async queryFn(arg, _api, _extra, baseQuery) {
        if (useMock) return { data: null };
        const fetchUrl = retailBusinessUrls.uwDecisionFetch;
        if (fetchUrl.length === 0) {
          return { error: customError("UW decision fetch API is not configured.") };
        }

        const result = await baseQuery({
          url: fetchUrl,
          method: "POST",
          body: {
            applicationNumber: arg.applicationNumber,
            level: "member",
            screenType: arg.screenType,
            lob: arg.lob,
            partyId: arg.partyId,
          },
          headers: { accept: "*/*", "Content-Type": "application/json" },
        });
        if (result.error) return { error: result.error };
        return { data: result.data };
      },
    }),
    /** PIVV Details of the primary applicant (CVT page load via uw-decision/fetch). */
    getRetailPivvDetails: build.query<PivvDetailRow[], { applicationNumber: string; partyId: string }>({
      async queryFn(arg, _api, _extra, baseQuery) {
        if (useMock) return { data: mapPivvDetailsFromUwDecision(pivvUwDecisionFetchMock) };
        const fetchUrl = retailBusinessUrls.uwDecisionFetch;
        if (fetchUrl.length === 0) {
          return { error: customError("UW decision fetch API is not configured.") };
        }

        const result = await baseQuery({
          url: fetchUrl,
          method: "POST",
          body: {
            applicationNumber: arg.applicationNumber,
            partyId: arg.partyId,
            level: "member",
            screenType: "PIVV",
            lob: RETAIL_LOB,
          },
          headers: { accept: "*/*", "Content-Type": "application/json" },
        });
        if (result.error) return { error: result.error };
        return { data: mapPivvDetailsFromUwDecision(result.data) };
      },
    }),
    /** Raw DRS payload for CUW / HOD / Sr UW; mapped by `drsService` (same request body as CVT). */
    getCuwDrsPayload: build.query<unknown, RetailDrsQueryArg & { taskType?: string }>({
      async queryFn(arg, _api, _extra, baseQuery) {
        if (useMock) {
          const mockRole = (arg.taskType ?? arg.roleType ?? getDrsRoleType())?.trim().toUpperCase();
          if (mockRole === "HOD" || mockRole === "HOD_TASK") return drsPayloadResult(cuwHodDrsMock);
          if (mockRole === "SR_UW" || mockRole === "SR_UW_TASK") return drsPayloadResult(cuwSrUwDrsMock);
          if (
            mockRole === "RETAIL_REINSTATEMENT_TASK" ||
            mockRole === "REINSTATEMENT_TASK" ||
            mockRole === "REINSTATEMENT" ||
            mockRole === "REINSTATEMENT_USER" ||
            mockRole === "SUW_TASK" ||
            mockRole === "SUW" ||
            mockRole === "SUW_USER" ||
            mockRole === "SUW_REINSTATEMENT_TASK" ||
            mockRole === "SUW_REINSTATEMENT_USER" ||
            mockRole === "CVT_REINSTATEMENT_TASK" ||
            mockRole === "CVT_REINSTATEMENT" ||
            arg.applicationNo === "OS31229864" ||
            arg.applicationNo === "OB90377122"
          ) {
            return drsPayloadResult(suwReinstatementDrsMock);
          }
          return drsPayloadResult(cuwDrsMock);
        }
        const drsDataUrl = retailBusinessUrls.drsData;
        if (drsDataUrl.length === 0) {
          return { error: customError("Retail DRS data API is not configured.") };
        }

        const result = await baseQuery({
          url: drsDataUrl,
          method: "POST",
          body: buildDrsRequestBody({ ...arg, roleType: arg.roleType ?? arg.taskType }),
          headers: { accept: "*/*", "Content-Type": "application/json" },
        });
        if (result.error) return { error: result.error };
        return drsPayloadResult(result.data);
      },
    }),
    /** Underwriting Decision History of the application (HOD / Sr UW page load). */
    getCuwUwDecisionHistory: build.query<ReferralDecisionHistoryRow[], CuwUwDecisionHistoryRequest>({
      async queryFn(arg, _api, _extra, baseQuery) {
        if (useMock) return { data: mapReferralDecisionHistory(cuwUwDecisionHistoryMock) };
        const parallelDecisionUrl = retailBusinessUrls.parallelDecision;
        if (parallelDecisionUrl.length === 0) {
          return { error: customError("Retail parallel decision API is not configured.") };
        }

        const appNo = (arg.appNo ?? arg.applicationNumber ?? "").trim();
        const params: Record<string, string> = {};
        if (arg.partyId?.trim()) params.partyId = arg.partyId.trim();
        if (arg.screenType?.trim()) params.screenType = arg.screenType.trim();
        if (arg.lob?.trim()) params.lob = arg.lob.trim();

        const result = await baseQuery({
          url: `${stripTrailingSlashes(parallelDecisionUrl)}/${encodeURIComponent(appNo)}`,
          method: "GET",
          params,
          headers: { accept: "*/*" },
        });
        if (result.error) return { error: result.error };
        return { data: mapReferralDecisionHistory(result.data) };
      },
    }),
    /** Claim Audit list of one member (CUW "Claim Audit" button). */
    getCuwClaimAuditList: build.query<unknown, CuwClaimAuditListRequest>({
      async queryFn(arg, _api, _extra, baseQuery) {
        if (useMock) return { data: cuwClaimAuditListMock as unknown };
        const listUrl = retailBusinessUrls.claimAuditList;
        if (listUrl.length === 0) {
          return { error: customError("Claim audit list API is not configured.") };
        }

        const result = await baseQuery({
          url: listUrl,
          method: "POST",
          body: { applicationNumber: arg.applicationNumber, partyId: arg.partyId },
          headers: { accept: "*/*", "Content-Type": "application/json" },
        });
        if (result.error) return { error: result.error };
        return { data: result.data };
      },
    }),
    /** Raise Referral > Reinsurer: request is `{ applicationNumber, lob, partyId }`; the UI uses `reinsurerDetails[]` and `documents[]` of the response. */
    getReinsurerReferral: build.query<ReinsurerReferralData, ReinsurerReferralRequest>({
      async queryFn(arg, _api, _extra, baseQuery) {
        if (useMock) return { data: mapReinsurerReferral(reinsurerReferralMock) };
        const referralUrl = retailBusinessUrls.reinsurerReferral;
        if (referralUrl.length === 0) {
          return { error: customError("Reinsurer referral API is not configured.") };
        }

        const result = await baseQuery({
          url: referralUrl,
          method: "POST",
          body: { applicationNumber: arg.applicationNumber, lob: arg.lob, partyId: arg.partyId },
          headers: { accept: "*/*", "Content-Type": "application/json" },
        });
        if (result.error) return { error: result.error };
        return { data: mapReinsurerReferral(result.data) };
      },
    }),
    /** Reinsurer task screen (called after drs-data): request is `{ applicationNumber, lob, partyId }`; the raw response is mapped by the common reinsurer mapper. */
    getReinsurerFetch: build.query<unknown, ReinsurerReferralRequest>({
      async queryFn(arg, _api, _extra, baseQuery) {
        if (useMock) return { data: reinsurerFetchMock as unknown };
        const fetchUrl = retailBusinessUrls.reinsurerFetch;
        if (fetchUrl.length === 0) {
          return { error: customError("Reinsurer fetch API is not configured.") };
        }

        const result = await baseQuery({
          url: fetchUrl,
          method: "POST",
          body: { applicationNumber: arg.applicationNumber, lob: arg.lob, partyId: arg.partyId },
          headers: { accept: "*/*", "Content-Type": "application/json" },
        });
        if (result.error) return { error: result.error };
        return { data: result.data };
      },
    }),
    /** Reinsurer task screen, second call (`/api/v1/drs/reinsurer/referral/fetch`): request is `{ applicationNumber, lob, partyId }`; the Referral Sheet is mapped from the raw response. */
    getReinsurerReferralFetch: build.query<unknown, ReinsurerReferralRequest>({
      async queryFn(arg, _api, _extra, baseQuery) {
        if (useMock) return { data: reinsurerReferralMock as unknown };
        const fetchUrl = retailBusinessUrls.reinsurerReferralFetch;
        if (fetchUrl.length === 0) {
          return { error: customError("Reinsurer referral fetch API is not configured.") };
        }

        const result = await baseQuery({
          url: fetchUrl,
          method: "POST",
          body: { applicationNumber: arg.applicationNumber, lob: arg.lob, partyId: arg.partyId },
          headers: { accept: "*/*", "Content-Type": "application/json" },
        });
        if (result.error) return { error: result.error };
        return { data: result.data };
      },
    }),
    /** Referral Sheet popup > Save (`referral/update`): the edited sheet fields are the request body; the response is not used. */
    saveReferralSheet: build.mutation<unknown, ReferralSheetRequest>({
      async queryFn(arg, _api, _extra, baseQuery) {
        if (useMock) return { data: null };
        const saveUrl = retailBusinessUrls.reinsurerReferralUpdate;
        if (saveUrl.length === 0) {
          return { error: customError("Reinsurer referral update API is not configured.") };
        }

        const result = await baseQuery({
          url: saveUrl,
          method: "POST",
          body: arg,
          headers: { accept: "*/*", "Content-Type": "application/json" },
        });
        if (result.error) return { error: result.error };
        return { data: result.data };
      },
    }),
    /** Raise Referral main Save (Reinsurer, `referral/sheet/save`): the picked reinsurer UW names and ticked documents; the response is not used. */
    saveReinsurerReferral: build.mutation<unknown, ReinsurerReferralSaveRequest>({
      async queryFn(arg, _api, _extra, baseQuery) {
        if (useMock) return { data: null };
        const saveUrl = retailBusinessUrls.referralSheetSave;
        if (saveUrl.length === 0) {
          return { error: customError("Referral sheet save API is not configured.") };
        }

        const result = await baseQuery({
          url: saveUrl,
          method: "POST",
          body: arg,
          headers: { accept: "*/*", "Content-Type": "application/json" },
        });
        if (result.error) return { error: result.error };
        return { data: result.data };
      },
    }),
    /** UW Guidelines popup > Save (`uw-guidelines/save`): the picked reasons and remarks; the response is not used. */
    saveCuwUwGuidelines: build.mutation<unknown, CuwUwGuidelinesSaveRequest>({
      async queryFn(arg, _api, _extra, baseQuery) {
        if (useMock) return { data: null };
        const saveUrl = retailBusinessUrls.uwGuidelinesSave;
        if (saveUrl.length === 0) {
          return { error: customError("Retail UW guidelines save API is not configured.") };
        }

        const result = await baseQuery({
          url: saveUrl,
          method: "POST",
          body: arg,
          headers: { accept: "*/*", "Content-Type": "application/json" },
        });
        if (result.error) return { error: result.error };
        return { data: result.data };
      },
    }),
    /** Referral Sheet popup > Save, second call: POST with `applicationNumber` and `partyId` query params; the response is not used. */
    uploadReferralSheetPdf: build.mutation<unknown, { applicationNumber: string; partyId: string }>({
      async queryFn(arg, _api, _extra, baseQuery) {
        if (useMock) return { data: null };
        const uploadUrl = retailBusinessUrls.referralSheetPdfUpload;
        if (uploadUrl.length === 0) {
          return { error: customError("Referral sheet PDF upload API is not configured.") };
        }

        const result = await baseQuery({
          url: uploadUrl,
          method: "POST",
          params: { applicationNumber: arg.applicationNumber, partyId: arg.partyId },
          headers: { accept: "*/*" },
        });
        if (result.error) return { error: result.error };
        return { data: result.data };
      },
    }),
    /**
     * Member-level UW decision (decision code + remarks) for the CUW screen.
     * Raise Referral sends an array (one item per referral) and gets one saved decision per item back.
     */
    getCuwUwDecision: build.mutation<CuwUwDecisionResult[], CuwUwDecisionRequest | CuwUwDecisionRequest[]>({
      async queryFn(arg, _api, _extra, baseQuery) {
        const sessionUser = getSessionUser();
        const fallbackUserId = sessionUser?.username ?? "";
        const payload = Array.isArray(arg)
          ? arg.map((item) => ({ ...item, userId: item.userId?.trim() || item.createdBy?.trim() || fallbackUserId }))
          : { ...arg, userId: arg.userId?.trim() || arg.createdBy?.trim() || fallbackUserId };

        console.log("[getCuwUwDecision] request payload:", payload);
        if (useMock) {
          console.log("[getCuwUwDecision] response (mock):", cuwUwDecisionMock);
          return { data: mapCuwUwDecisions(cuwUwDecisionMock) };
        }
        const uwDecisionUrl = retailBusinessUrls.uwDecision;
        if (uwDecisionUrl.length === 0) {
          return { error: customError("Retail UW decision API is not configured.") };
        }

        const result = await baseQuery({
          url: uwDecisionUrl,
          method: "POST",
          body: payload,
          headers: { accept: "*/*", "Content-Type": "application/json" },
        });
        if (result.error) {
          console.log("[getCuwUwDecision] response error:", result.error);
          return { error: result.error };
        }
        console.log("[getCuwUwDecision] response:", result.data);

        try {
          return { data: mapCuwUwDecisions(result.data) };
        } catch (reason: unknown) {
          return { error: customError(readError(reason)) };
        }
      },
    }),
    /** PIVV UW decision (one FUP code, one or more decisions); called before the complete-task API. */
    savePivvUwDecision: build.mutation<PivvUwDecisionResult, PivvUwDecisionRequest>({
      async queryFn(arg, _api, _extra, baseQuery) {
        if (useMock) return { data: mapPivvUwDecision(pivvUwDecisionMock) };
        const uwDecisionUrl = retailBusinessUrls.uwDecision;
        if (uwDecisionUrl.length === 0) {
          return { error: customError("Retail UW decision API is not configured.") };
        }

        const result = await baseQuery({
          url: uwDecisionUrl,
          method: "POST",
          body: arg,
          headers: { accept: "*/*", "Content-Type": "application/json" },
        });
        if (result.error) return { error: result.error };

        try {
          return { data: mapPivvUwDecision(result.data) };
        } catch (reason: unknown) {
          return { error: customError(readError(reason)) };
        }
      },
    }),
    /** PreLogin UW decision (one customer); called before the complete-task API. The response matches PIVV's. */
    savePreLoginUwDecision: build.mutation<PivvUwDecisionResult, PreLoginUwDecisionRequest>({
      async queryFn(arg, _api, _extra, baseQuery) {
        if (useMock) return { data: mapPivvUwDecision(preLoginUwDecisionMock) };
        const uwDecisionUrl = retailBusinessUrls.uwDecision;
        if (uwDecisionUrl.length === 0) {
          return { error: customError("Retail UW decision API is not configured.") };
        }

        const result = await baseQuery({
          url: uwDecisionUrl,
          method: "POST",
          body: arg,
          headers: { accept: "*/*", "Content-Type": "application/json" },
        });
        if (result.error) return { error: result.error };

        try {
          return { data: mapPivvUwDecision(result.data) };
        } catch (reason: unknown) {
          return { error: customError(readError(reason)) };
        }
      },
    }),
    /** Users of a role (HOD / Sr UW) for the "Assigned To" dropdowns; `roleName` is the last path segment. */
    getUsersByRole: build.query<CuwAssigneeOption[], string>({
      async queryFn(roleName, _api, _extra, baseQuery) {
        if (useMock) return { data: mapUsersByRole(usersByRoleMock) };
        const baseUrl = userUrls.usersByRole;
        if (baseUrl.length === 0) {
          return { error: customError("Users by role API is not configured.") };
        }

        if (isApigeeMode()) {
          console.log("[getUsersByRole] apigee request url:", baseUrl, { param: roleName });
          const result = await baseQuery({
            url: baseUrl,
            method: "POST",
            body: { param: roleName },
          });
          if (result.error) return { error: result.error };
          return { data: mapUsersByRole(result.data) };
        }

        let headers: Record<string, string>;
        try {
          headers = buildAuthServiceGetHeaders();
        } catch (reason: unknown) {
          return { error: customError(readError(reason)) };
        }

        const usersByRoleUrl = `${baseUrl}/${encodeURIComponent(roleName)}`;
        console.log("[getUsersByRole] request url:", usersByRoleUrl);
        const result = await baseQuery({
          url: usersByRoleUrl,
          method: "GET",
          headers,
        });
        if (result.error) return { error: result.error };
        return { data: mapUsersByRole(result.data) };
      },
    }),
    /** Parallel decision (Opinion / Counter Sign / Raise Referral) for the CUW screen. */
    saveCuwParallelDecision: build.mutation<unknown, CuwParallelDecisionRequest>({
      async queryFn(arg, _api, _extra, baseQuery) {
        const sessionUser = getSessionUser();
        const fallbackUserId = sessionUser?.username ?? "";
        const payload: CuwParallelDecisionRequest = {
          ...arg,
          decision: "Referral",
          remarks: arg.remarks?.trim() ? arg.remarks : " ",
          userId: arg.userId?.trim() || fallbackUserId,
        };

        console.log("[saveCuwParallelDecision] request payload:", payload);
        if (useMock) return { data: null };
        const parallelDecisionUrl = retailBusinessUrls.parallelDecision;
        if (parallelDecisionUrl.length === 0) {
          return { error: customError("Retail parallel decision API is not configured.") };
        }

        const result = await baseQuery({
          url: parallelDecisionUrl,
          method: "POST",
          body: payload,
          headers: { accept: "*/*", "Content-Type": "application/json" },
        });
        if (result.error) {
          console.log("[saveCuwParallelDecision] response error:", result.error);
          return { error: result.error };
        }
        console.log("[saveCuwParallelDecision] response:", result.data);
        return { data: result.data };
      },
    }),
    saveRetailDrsRequirements: build.mutation<RequirementItem[], SaveRetailDrsRequirementsArg>({
      async queryFn(arg, api, _extra, baseQuery) {
        const body = buildRequirementsSavePayload(arg);

        console.log("[saveRetailDrsRequirements] PUT payload to send:", body);

        const applyToCache = (updated: RequirementItem[]): RequirementItem[] => {
          if (arg.queryArg) {
            api.dispatch(
              retailDrsApi.util.updateQueryData("getRetailDrs", arg.queryArg, (draft) => {
                draft.requirements = updated;
              }),
            );
          }
          return updated;
        };

        if (useMock) return { data: applyToCache(arg.requirements) };

        const drsDataUrl = retailBusinessUrls.drsDataSave;
        if (drsDataUrl.length === 0) {
          return { error: customError("Retail DRS data API is not configured.") };
        }

        const result = await baseQuery({
          url: drsDataUrl,
          method: isApigeeMode() ? "POST" : "PUT",
          body,
          headers: { accept: "*/*", "Content-Type": "application/json" },
        });
        if (result.error) return { error: result.error };

        // The save response carries the rows in the `requirementManagement` entry of `commonSection`.
        const response = isRecord(result.data) ? result.data : null;
        const responseData = isRecord(response?.data) ? response.data : response;
        const sections = Array.isArray(responseData?.commonSection) ? responseData.commonSection : [];
        const requirementSection = sections.find((s) => isRecord(s) && s.name === "requirementManagement");
        return { data: applyToCache(mapRawRequirementRows(requirementSection)) };
      },
    }),
    saveRetailDrsApplicant: build.mutation<unknown, SaveRetailDrsApplicantArg>({
      async queryFn(arg, api, _extra, baseQuery) {
        const { payload: body, keysSent } = buildRetailApplicantSavePayload(arg);
        console.log("[saveRetailDrsApplicant] Keys sent in request payload:", keysSent);

        /** Shows the saved dialog values straight away, without waiting for a full response. */
        const patchEditValues = () => {
          api.dispatch(
            retailDrsApi.util.updateQueryData("getRetailDrs", arg.queryArg, (draft) => {
              draft.editValues[arg.applicantId] = arg.values;
            }),
          );
        };

        if (useMock) {
          patchEditValues();
          return { data: null };
        }

        const drsDataUrl = retailBusinessUrls.drsDataSave;
        if (drsDataUrl.length === 0) {
          return { error: customError("Retail DRS data API is not configured.") };
        }

        const result = await baseQuery({
          url: drsDataUrl,
          method: isApigeeMode() ? "POST" : "PUT",
          body,
          headers: { accept: "*/*", "Content-Type": "application/json" },
        });
        if (result.error) return { error: result.error };

        try {
          const mapped = mapRetailDrsPayload(result.data);
          api.dispatch(
            retailDrsApi.util.updateQueryData("getRetailDrs", arg.queryArg, (draft) => {
              draft.cardDetails = mapped.cardDetails;
              draft.breDecision = mapped.breDecision;
              draft.requirements = mapped.requirements;
              draft.applicants = mapped.applicants;
              draft.editValues = mapped.editValues;
            }),
          );
        } catch {
          patchEditValues();
        }
        return { data: result.data };
      },
    }),
    saveRetailDrsMasDecision: build.mutation<unknown, SaveRetailDrsMasDecisionArg>({
      async queryFn(arg, api, _extra, baseQuery) {
        const body = buildMasDecisionSaveRequest(arg);
        const memberId = arg.queryArg?.memberId?.trim() || undefined;

        const applyResponseToCache = (responseData: unknown) => {
          try {
            const mapped = {
              ...mapCuwDrsPayload(responseData, memberId),
              screenType: readDrsScreenType(responseData),
            };
            if (arg.queryArg) {
              api.dispatch(retailDrsApi.util.updateQueryData("getMasDrs", arg.queryArg, () => mapped));
            }
          } catch {}
        };

        if (useMock) {
          const mockResponse = applyMasSaveToMock(body);
          applyResponseToCache(mockResponse);
          return { data: mockResponse };
        }

        const drsDataUrl = retailBusinessUrls.drsDataSave;
        if (drsDataUrl.length === 0) {
          return { error: customError("Retail DRS data API is not configured.") };
        }

        const result = await baseQuery({
          url: drsDataUrl,
          method: isApigeeMode() ? "POST" : "PUT",
          body,
          headers: { accept: "*/*", "Content-Type": "application/json" },
        });

        if (result.error) return { error: result.error };

        try {
          applyResponseToCache(result.data);
          return { data: result.data };
        } catch (reason: unknown) {
          return { error: customError(readError(reason)) };
        }
      },
    }),
    /** MAS DRS. Same request body as CMO; mock follows `roleType`. */
    getMasDrs: build.query<CuwDrsRecord & { screenType: string }, CmoDrsQueryArg>({
      async queryFn(arg, _api, _extra, baseQuery) {
        const memberId = arg.memberId?.trim() || undefined;
        const roleType = (arg.roleType ?? getDrsRoleType()).trim();
        const taskConfig = getRetailDrsTaskConfig(roleType);
        const requestArg = {
          applicationNo: arg.applicationNo,
          roleType: arg.roleType?.trim() || taskConfig.roleType,
          screenType: arg.screenType?.trim() || taskConfig.screenType,
          businessType: arg.businessType?.trim() || taskConfig.businessType,
          photoRequired: arg.photoRequired?.trim() || "Y",
        };
        try {
          if (useMock) {
            const mock = MAS_DRS_MOCK_BY_ROLE[roleType.toUpperCase()];
            if (mock === undefined) {
              return { error: customError(`MAS DRS mock is not configured for ${roleType}.`) };
            }
            return { data: { ...mapCuwDrsPayload(mock, memberId), screenType: readDrsScreenType(mock) } };
          }
          const drsDataUrl = retailBusinessUrls.drsData;
          if (drsDataUrl.length === 0) {
            return { error: customError("Retail DRS data API is not configured.") };
          }
          const result = await baseQuery({
            url: drsDataUrl,
            method: "POST",
            body: requestArg,
            headers: { accept: "*/*", "Content-Type": "application/json" },
          });
          if (result.error) return { error: result.error };
          return { data: { ...mapCuwDrsPayload(result.data, memberId), screenType: readDrsScreenType(result.data) } };
        } catch (reason: unknown) {
          return { error: customError(readError(reason)) };
        }
      },
    }),
    /** CMO DRS. Body is applicationNo, roleType, screenType, and businessType. Mock follows roleType. */
    getCmoDrs: build.query<CuwDrsRecord & { screenType: string }, CmoDrsQueryArg>({
      async queryFn(arg, _api, _extra, baseQuery) {
        const memberId = arg.memberId?.trim() || undefined;
        const roleType = (arg.roleType ?? getDrsRoleType()).trim();
        const taskConfig = getRetailDrsTaskConfig(roleType);
        const requestArg = {
          applicationNo: arg.applicationNo,
          roleType: arg.roleType?.trim() || taskConfig.roleType,
          screenType: arg.screenType?.trim() || taskConfig.screenType,
          businessType: arg.businessType?.trim() || taskConfig.businessType,
          photoRequired: arg.photoRequired?.trim() || "Y",
        };
        try {
          if (useMock) {
            const mock = CMO_DRS_MOCK_BY_ROLE[roleType.toUpperCase()];
            if (mock === undefined) {
              return { error: customError(`CMO DRS mock is not configured for ${roleType}.`) };
            }
            if (hasEmptyMembersDetails(mock)) return { error: customError(DRS_NO_DATA_ERROR) };
            return { data: { ...mapCuwDrsPayload(mock, memberId), screenType: readDrsScreenType(mock) } };
          }
          const drsDataUrl = retailBusinessUrls.drsData;
          if (drsDataUrl.length === 0) {
            return { error: customError("Retail DRS data API is not configured.") };
          }
          const result = await baseQuery({
            url: drsDataUrl,
            method: "POST",
            body: requestArg,
            headers: { accept: "*/*", "Content-Type": "application/json" },
          });
          if (result.error) return { error: result.error };
          return { data: { ...mapCuwDrsPayload(result.data, memberId), screenType: readDrsScreenType(result.data) } };
        } catch (reason: unknown) {
          return { error: customError(readError(reason)) };
        }
      },
    }),
    /** Retail SUW Reinstatement PDR (Personal Health Declaration) save. Endpoint: `VITE_RETAIL_PDR_SAVE_API`. */
    saveRetailPdr: build.mutation<PdrSaveResult, PdrSaveRequest>({
      async queryFn(body, _api, _extra, baseQuery) {
        if (useMock) {
          const response = isRecord(suwReinstatementPdrSaveMock.response)
            ? suwReinstatementPdrSaveMock.response
            : null;
          return { data: { message: typeof response?.message === "string" ? response.message : "PDR saved successfully." } };
        }

        const pdrSaveUrl = retailBusinessUrls.pdrSave;
        if (pdrSaveUrl.length === 0) {
          return { error: customError("Retail PDR save API is not configured.") };
        }

        const result = await baseQuery({
          url: pdrSaveUrl,
          method: "POST",
          body,
          headers: { accept: "*/*", "Content-Type": "application/json" },
        });
        if (result.error) return { error: result.error };

        const payload = isRecord(result.data) ? result.data : null;
        if (payload?.error === true) {
          const message = typeof payload.message === "string" ? payload.message : "";
          return { error: customError(message || "Unable to save the PDR.") };
        }
        return {
          data: {
            message: typeof payload?.message === "string" && payload.message ? payload.message : "PDR saved successfully.",
          },
        };
      },
    }),
  }),
});

export const {
  useGetRetailDrsQuery,
  useGetPreLoginDrsQuery,
  useSavePreLoginRequirementsMutation,
  useSavePreLoginDecisionMutation,
  useGetCuwUwDecisionHistoryQuery,
  useGetCuwMemberUwDecisionQuery,
  useGetUsersByRoleQuery,
  useLazyGetCuwClaimAuditListQuery,
  useGetReinsurerReferralQuery,
  useSaveReferralSheetMutation,
  useUploadReferralSheetPdfMutation,
  useSaveReinsurerReferralMutation,
  useSaveCuwUwGuidelinesMutation,
  useGetCuwUwDecisionMutation,
  useSavePivvUwDecisionMutation,
  useSavePreLoginUwDecisionMutation,
  useSaveCuwParallelDecisionMutation,
  useGetRetailUwDecisionHistoryQuery,
  useGetRetailPivvDetailsQuery,
  useSaveRetailDrsRequirementsMutation,
  useSaveRetailDrsApplicantMutation,
  useGetCmoDrsQuery,
  useGetMasDrsQuery,
  useSaveRetailDrsMasDecisionMutation,
  useSaveRetailPdrMutation,
} = retailDrsApi;
