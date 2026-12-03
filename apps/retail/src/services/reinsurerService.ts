import {
  mapReinsurerFetchResponse,
  type BackToCuwValues,
  type ReinsurerDecisionValues,
  type ReinsurerDrsRecord,
} from "@insurance-poc/common/reinsurer";
import { readApiErrorMessage, useMock } from "@insurance-poc/utils";
import { CUW_LOB } from "./drsService";

/**
 * Retail Reinsurer service. Opening the screen calls the DRS data API (applicant banner) and then the
 * Reinsurer fetch API (`VITE_REINSURER_FETCH_API`, request `{ applicationNumber, lob, partyId }`).
 * Back TO CUW / Save & close are only mocked: their endpoints are not specified yet
 * (see docs/spec/screens/retail-reinsurer.md, "Open questions").
 */

const NOT_CONFIGURED = "Reinsurer API is not configured. Use mock mode (VITE_USE_MOCK).";

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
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

  const fetchRequest = store.dispatch(
    retailDrsApi.endpoints.getReinsurerFetch.initiate(
      { applicationNumber: applicationNo, lob: CUW_LOB, partyId: drs.memberContext.partyId ?? "" },
      { forceRefetch: true },
    ),
  );
  const fetchResult = await fetchRequest;
  fetchRequest.unsubscribe();
  if (fetchResult.error) {
    throw new Error(readApiErrorMessage(fetchResult.error, "Unable to load reinsurer details."));
  }

  return mapReinsurerFetchResponse(fetchResult.data, {
    applicationNo: drs.applicationNo,
    applicantName: drs.applicantName,
    rowDetails: drs.rowDetails,
  });
}

export async function submitRetailReinsurerBackToCuw(
  _applicationNo: string,
  _values: BackToCuwValues,
): Promise<string> {
  if (!useMock) throw new Error(NOT_CONFIGURED);
  await wait(200);
  return "Back TO CUW details submitted successfully.";
}

export async function submitRetailReinsurerDecision(
  _applicationNo: string,
  _values: ReinsurerDecisionValues[],
): Promise<string> {
  if (!useMock) throw new Error(NOT_CONFIGURED);
  await wait(200);
  return "Reinsurer details saved successfully.";
}
