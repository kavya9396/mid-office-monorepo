import type { BaseQueryApi } from "@reduxjs/toolkit/query";
import { mapTpaCaseDetailsPayload, type MedicalTpaDrsRecord, type MedicalTpaSubmitPayload } from "@insurance-poc/common/tpa";
import {
  absoluteApiBaseUrl,
  createBusinessBaseQuery,
  isApiFailureBody,
  readApiErrorMessage as readFailureMessage,
  tpaCaseDetailsUrls,
  useMock,
} from "@insurance-poc/utils";
import tpaCaseDetailsMock from "../../../../mock/drs/tpa-case-details-fetch.json";
import tpaRealignMock from "../../../../mock/drs/tpa-realign.json";

const tpaBaseQuery = createBusinessBaseQuery(absoluteApiBaseUrl);

function createTpaBaseQueryApi(endpoint: string, type: "query" | "mutation"): BaseQueryApi {
  return {
    signal: new AbortController().signal,
    abort: () => {},
    dispatch: () => ({ type: "" }),
    getState: () => ({}),
    extra: undefined,
    endpoint,
    type,
  };
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/** POST `{ applicationNumber }` via `createBusinessBaseQuery`. Inbox claim already ran before this screen opens. */
async function callTpaCaseDetailsApi(
  applicationNumber: string,
): Promise<MedicalTpaDrsRecord | null> {
  const url = tpaCaseDetailsUrls.fetch;
  if (url.length === 0) {
    throw new Error(
      "TPA case details API is not configured. Set VITE_TPA_CASE_DETAILS_FETCH_API or use mock mode.",
    );
  }

  const result = await tpaBaseQuery(
    {
      url,
      method: "POST",
      headers: { accept: "*/*", "Content-Type": "application/json" },
      body: { applicationNumber },
      decryptResponse: false,
    },
    createTpaBaseQueryApi("tpaCaseDetailsFetch", "query"),
    {},
  );
  if (result.error) {
    const status = typeof result.error.status === "number" ? ` (${result.error.status})` : "";
    throw new Error(
      readFailureMessage(result.error, `TPA details request failed${status}.`),
    );
  }
  const body = result.data;
  if (isApiFailureBody(body)) {
    throw new Error(
      readFailureMessage(body, "TPA details request failed."),
    );
  }
  return mapTpaCaseDetailsPayload(body, applicationNumber);
}

async function loadMedicalTpaDrs(applicationNo: string): Promise<MedicalTpaDrsRecord | null> {
  if (!useMock) {
    return callTpaCaseDetailsApi(applicationNo);
  }

  await wait(250);
  const record = mapTpaCaseDetailsPayload(tpaCaseDetailsMock, applicationNo);
  if (!record) return null;

  return {
    ...record,
    applicationNo,
    details: { ...record.details, Application_no: applicationNo },
  };
}

/** Retail TPA Medical Details search. Always calls the fetch API; the screen fetches again. */
export async function searchMedicalTpaDrs(applicationNo: string): Promise<void> {
  await loadMedicalTpaDrs(applicationNo.trim());
}

export async function fetchMedicalTpaDrs(
  applicationNo: string,
): Promise<MedicalTpaDrsRecord | null> {
  return loadMedicalTpaDrs(applicationNo.trim());
}

export type MedicalTpaSubmitResult = {
  message: string;
  /** When true, the UI should return to inbox after showing the success message. */
  redirectToInbox: boolean;
};

const DEFAULT_SUBMIT_SUCCESS =
  "Service provider details submitted successfully.";

function readSuccessMessage(body: unknown): string {
  if (body && typeof body === "object" && "message" in body) {
    const message = (body as { message?: unknown }).message;
    if (typeof message === "string" && message.trim().length > 0) {
      return message.trim();
    }
  }
  return DEFAULT_SUBMIT_SUCCESS;
}

/** Same success and failure reading for the mock envelope and the live realign response. */
function readRealignResult(body: unknown, httpOk = true): MedicalTpaSubmitResult {
  if (!httpOk || isApiFailureBody(body)) {
    throw new Error(readFailureMessage(body, "TPA realign request failed."));
  }
  return { message: readSuccessMessage(body), redirectToInbox: true };
}

function realignRequest(payload: MedicalTpaSubmitPayload) {
  return {
    applicationNumber: payload.applicationNo,
    serviceProviderCode: payload.serviceProvider,
    reason: payload.reason,
    remarks: payload.remarks,
  };
}

export async function submitMedicalTpaServiceProvider(
  payload: MedicalTpaSubmitPayload,
): Promise<MedicalTpaSubmitResult> {
  const request = realignRequest(payload);
  const url = tpaCaseDetailsUrls.realign;

  if (useMock) {
    await wait(200);
    return readRealignResult(tpaRealignMock);
  }

  if (url.length === 0) {
    throw new Error(
      "TPA realign API is not configured. Set VITE_TPA_REALIGN_API or use mock mode.",
    );
  }

  const result = await tpaBaseQuery(
    {
      url,
      method: "POST",
      headers: { accept: "*/*", "Content-Type": "application/json" },
      body: request,
      decryptResponse: false,
    },
    createTpaBaseQueryApi("tpaRealign", "mutation"),
    {},
  );
  if (result.error) {
    throw new Error(readFailureMessage(result.error, "TPA realign request failed."));
  }
  return readRealignResult(result.data, true);
}
