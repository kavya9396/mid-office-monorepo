import {
  mapReinsurerFetchResponse,
  resolveLifeAssuredPartyId,
  type BackToCuwValues,
  type ReinsurerDecisionValues,
  type ReinsurerDrsRecord,
} from "@insurance-poc/common/reinsurer";
import { getSessionUser, readApiErrorMessage } from "@insurance-poc/utils";
import { getRetailDrsTaskConfig } from "../config/drsTaskConfig";
import {
  buildCuwUwDecisionProducts,
  buildCuwUwDecisionRequest,
  CUW_LOB,
  type CuwDecisionFormInput,
  type CuwUwDecisionRequest,
} from "./drsService";

/**
 * Retail Reinsurer service. Opening the screen calls the DRS data API (applicant banner) and then the
 * Reinsurer fetch API (`VITE_REINSURER_FETCH_API`, request `{ applicationNumber, lob, partyId }`) and the
 * referral fetch API (`VITE_REINSURER_REFERRAL_FETCH_API`, same request) that feeds the Referral Sheet.
 * Back TO CUW / Save & close call the CUW `uw-decision` API (`VITE_RETAIL_UW_DECISION_API`); the
 * decision codes and the reinsurer-specific payload are open questions
 * (see docs/spec/screens/retail-reinsurer.md).
 */

/** Decision code sent with Back TO CUW (open question: confirm with the backend). */
const BACK_TO_CUW_DECISION = "BACK_TO_CUW";

const REINSURER_TASK_TYPE = "REINSURER_TASK";

/** `partyId` of the member opened last, per application; the submit actions only receive the application number. */
const partyIdByApplication = new Map<string, string>();

function emptyDecisionForm(applicationNo: string, decision: string, uwRemarks: string): CuwDecisionFormInput {
  const session = getSessionUser();
  const { roleType, screenType } = getRetailDrsTaskConfig(REINSURER_TASK_TYPE);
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

async function sendUwDecision(request: CuwUwDecisionRequest): Promise<void> {
  const { store } = await import("../app/store");
  const { retailDrsApi } = await import("./drsApi");
  const result = await store.dispatch(retailDrsApi.endpoints.getCuwUwDecision.initiate(request));
  if ("error" in result && result.error) {
    throw new Error(readApiErrorMessage(result.error, "Unable to submit the UW decision."));
  }
}

/** `null` = not found; never falls back to another record. */
export async function fetchRetailReinsurerDrs(applicationNo: string): Promise<ReinsurerDrsRecord | null> {
  const { store } = await import("../app/store");
  const { retailDrsApi } = await import("./drsApi");

  // forceRefetch: the cached result would otherwise be served when the same application is re-opened.
  const drsRequest = store.dispatch(
    retailDrsApi.endpoints.getRetailDrs.initiate({ applicationNo }, { forceRefetch: true }),
  );
  const drsResult = await drsRequest;
  drsRequest.unsubscribe();
  if (drsResult.error || !drsResult.data) {
    throw new Error(readApiErrorMessage(drsResult.error, "Unable to load the Retail DRS."));
  }
  const drs = drsResult.data;
  // partyId of the `lifeassured` / `lifeassured1` member; falls back to the primary member's party context.
  const partyId = resolveLifeAssuredPartyId(drs.applicants) || (drs.memberContext.partyId ?? "");
  partyIdByApplication.set(applicationNo, partyId);

  const fetchRequest = store.dispatch(
    retailDrsApi.endpoints.getReinsurerFetch.initiate(
      { applicationNumber: applicationNo, lob: CUW_LOB, partyId },
      { forceRefetch: true },
    ),
  );
  const fetchResult = await fetchRequest;
  fetchRequest.unsubscribe();
  if (fetchResult.error) {
    throw new Error(readApiErrorMessage(fetchResult.error, "Unable to load reinsurer details."));
  }

  const referralRequest = store.dispatch(
    retailDrsApi.endpoints.getReinsurerReferralFetch.initiate(
      { applicationNumber: applicationNo, lob: CUW_LOB, partyId },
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

/** Back TO CUW: `uw-decision` with `decision` BACK_TO_CUW, the chosen reason and the remark. */
export async function submitRetailReinsurerBackToCuw(applicationNo: string, values: BackToCuwValues): Promise<string> {
  const request = buildCuwUwDecisionRequest(emptyDecisionForm(applicationNo, BACK_TO_CUW_DECISION, values.remark));
  request.reason = values.reason;
  await sendUwDecision(request);
  return "Back TO CUW details submitted successfully.";
}

/**
 * Save & close: one `uw-decision` request. `decision` / `decisionCode` / `uwRemarks` come from the first row;
 * `products` carries every row (`productCode`, `deciType` = Reinsurer Decision).
 */
export async function submitRetailReinsurerDecision(
  applicationNo: string,
  values: ReinsurerDecisionValues[],
): Promise<string> {
  const [first] = values;
  const form = emptyDecisionForm(applicationNo, first?.decision ?? "", first?.remarks ?? "");
  const request = buildCuwUwDecisionRequest(form);
  request.products = buildCuwUwDecisionProducts(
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
