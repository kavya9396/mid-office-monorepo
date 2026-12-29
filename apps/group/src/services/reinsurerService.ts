import {
  mapReinsurerFetchResponse,
  resolveLifeAssuredPartyId,
  type BackToCuwValues,
  type ReinsurerDecisionValues,
  type ReinsurerDrsRecord,
} from "@insurance-poc/common/reinsurer";
import { getSessionUser, readApiErrorMessage } from "@insurance-poc/utils";
import { getGroupDrsTaskConfig } from "../config/drsTaskConfig";
import {
  buildGuwUwDecisionProducts,
  buildGuwUwDecisionRequest,
  GUW_LOB,
  mapGroupDrsPayload,
  type GroupDrsData,
  type GuwDecisionFormInput,
  type GuwUwDecisionRequest,
} from "./drsService";

/**
 * Group Reinsurer service. Opening the screen calls the DRS data API (applicant banner) and then the
 * Reinsurer fetch API (`VITE_REINSURER_FETCH_API`, request `{ applicationNumber, lob, partyId }`) and the
 * referral fetch API (`VITE_REINSURER_REFERRAL_FETCH_API`, same request) that feeds the Referral Sheet.
 * Back TO GUW / Save & close call the GUW `uw-decision` API (`VITE_GROUP_UW_DECISION_API`); the
 * decision codes and the reinsurer-specific payload are open questions
 * (see docs/spec/screens/retail-reinsurer.md).
 */

/** Decision code sent with Back TO GUW (open question: confirm with the backend). */
const BACK_TO_GUW_DECISION = "BACK_TO_GUW";

const REINSURER_TASK_TYPE = "REINSURER_TASK";

/** `partyId` of the member opened last, per application; the submit actions only receive the application number. */
const partyIdByApplication = new Map<string, string>();

function emptyDecisionForm(applicationNo: string, decision: string, uwRemarks: string): GuwDecisionFormInput {
  const session = getSessionUser();
  const { roleType, screenType } = getGroupDrsTaskConfig(REINSURER_TASK_TYPE);
  return {
    applicationNo,
    partyId: partyIdByApplication.get(applicationNo) ?? "",
    roleType,
    screenType,
    createdBy: session?.username ?? "",
    decision,
    uwRemarks,
    reasons: [],
    holdReason: "",
    postponePeriod: "",
    reconsiderPossible: "",
    reconsiderAfter: "",
    reconsiderReqType: "",
    reconsiderReqDetails: "",
    rows: [],
  };
}

async function sendUwDecision(request: GuwUwDecisionRequest): Promise<void> {
  const { store } = await import("../app/store");
  const { groupDrsApi } = await import("./drsApi");
  const result = await store.dispatch(groupDrsApi.endpoints.getGuwUwDecision.initiate(request));
  if ("error" in result && result.error) {
    throw new Error(readApiErrorMessage(result.error, "Unable to submit the UW decision."));
  }
}

/** `null` = not found; never falls back to another record. */
export async function fetchGroupReinsurerDrs(applicationNo: string): Promise<ReinsurerDrsRecord | null> {
  const { store } = await import("../app/store");
  const { groupDrsApi } = await import("./drsApi");

  // The Reinsurer DRS has the same shape as the GUW DRS (`guw-informal-drs.json`); only the banner and
  // the member's party context are used. forceRefetch: re-opening the same application must not serve the cache.
  const drsRequest = store.dispatch(
    groupDrsApi.endpoints.getGuwDrsPayload.initiate({ applicationNo }, { forceRefetch: true }),
  );
  const drsResult = await drsRequest;
  drsRequest.unsubscribe();
  if (drsResult.error || !drsResult.data) {
    throw new Error(readApiErrorMessage(drsResult.error, "Unable to load the Group DRS."));
  }
  let drs: GroupDrsData;
  try {
    drs = mapGroupDrsPayload(drsResult.data);
  } catch (reason: unknown) {
    throw new Error(reason instanceof Error ? reason.message : "Unable to load the Group DRS.");
  }
  // partyId of the `lifeassured` / `lifeassured1` member; falls back to the primary member's party context.
  const partyId = resolveLifeAssuredPartyId(drs.applicants) || (drs.memberContext.partyId ?? "");
  partyIdByApplication.set(applicationNo, partyId);

  const fetchRequest = store.dispatch(
    groupDrsApi.endpoints.getReinsurerFetch.initiate(
      { applicationNumber: applicationNo, lob: GUW_LOB, partyId },
      { forceRefetch: true },
    ),
  );
  const fetchResult = await fetchRequest;
  fetchRequest.unsubscribe();
  if (fetchResult.error) {
    throw new Error(readApiErrorMessage(fetchResult.error, "Unable to load reinsurer details."));
  }

  const referralRequest = store.dispatch(
    groupDrsApi.endpoints.getReinsurerReferralFetch.initiate(
      { applicationNumber: applicationNo, lob: GUW_LOB, partyId },
      { forceRefetch: true },
    ),
  );
  const referralResult = await referralRequest;
  referralRequest.unsubscribe();
  if (referralResult.error) {
    throw new Error(readApiErrorMessage(referralResult.error, "Unable to load the referral sheet."));
  }

  return mapReinsurerFetchResponse(
    fetchResult.data,
    {
      applicationNo: drs.applicationNo,
      applicantName: drs.applicantName,
      rowDetails: drs.rowDetails,
    },
    referralResult.data,
  );
}

/** Back TO GUW: `uw-decision` with `decision` BACK_TO_GUW, the chosen reason and the remark. */
export async function submitGroupReinsurerBackToGuw(applicationNo: string, values: BackToCuwValues): Promise<string> {
  const request = buildGuwUwDecisionRequest(emptyDecisionForm(applicationNo, BACK_TO_GUW_DECISION, values.remark));
  request.reason = values.reason;
  await sendUwDecision(request);
  return "Back TO GUW details submitted successfully.";
}

/**
 * Save & close: one `uw-decision` request. `decision` / `decisionCode` / `uwRemarks` come from the first row;
 * `products` carries every row (`productCode`, `deciType` = Reinsurer Decision).
 */
export async function submitGroupReinsurerDecision(
  applicationNo: string,
  values: ReinsurerDecisionValues[],
): Promise<string> {
  const [first] = values;
  const form = emptyDecisionForm(applicationNo, first?.decision ?? "", first?.remarks ?? "");
  const request = buildGuwUwDecisionRequest(form);
  request.products = buildGuwUwDecisionProducts(
    applicationNo,
    form.partyId,
    form.createdBy,
    values.map((value) => ({
      productName: "",
      productCode: value.productCode,
      isRider: false,
      productType: "",
      type: value.decision,
      bstdCode: "",
      sa: "",
      changedSa: "",
      pt: "",
      changedPt: "",
      loadingClass: "",
      loadingReason: "",
    })),
  );
  await sendUwDecision(request);
  return "Reinsurer details saved successfully.";
}
