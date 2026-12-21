import type { BaseQueryApi } from "@reduxjs/toolkit/query";
import {
  absoluteApiBaseUrl,
  createBusinessBaseQuery,
  isApiFailureBody,
  readApiErrorMessage,
  retailBusinessUrls,
  useMock,
} from "@insurance-poc/utils";
import type { FinancialSection } from "../Financial/financial.config";
import { mapFinancialFetchPayload } from "../Financial/financial.mapper";
import { mapMedicalFetchPayload, type MedicalFetchResult } from "../Medical/medical.mapper";

/** Request body of the Financial / Medical fetch APIs (same as the Retail DRS "View Financial" / "View Medical"). */
export interface SearchApplicationSubPageRequest {
  applicationNumber: string;
  partyId: string;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const subPageBaseQuery = createBusinessBaseQuery(absoluteApiBaseUrl);

function createBaseQueryApi(endpoint: string): BaseQueryApi {
  return {
    signal: new AbortController().signal,
    abort: () => {},
    dispatch: () => ({ type: "" }),
    getState: () => ({}),
    extra: undefined,
    endpoint,
    type: "query",
  };
}

function resolveUrl(endpoint: string): string {
  if (!endpoint) return "";
  return endpoint.startsWith("http://") || endpoint.startsWith("https://")
    ? endpoint
    : `${absoluteApiBaseUrl}${endpoint}`;
}

/** POSTs `{ applicationNumber, partyId }` via `createBusinessBaseQuery`; throws with a user-readable message on failure. */
async function postFetch(
  endpoint: string,
  request: SearchApplicationSubPageRequest,
  notConfiguredMessage: string,
  failedMessage: string,
): Promise<unknown> {
  const url = resolveUrl(endpoint);
  if (!url) throw new Error(notConfiguredMessage);

  const result = await subPageBaseQuery(
    {
      url,
      method: "POST",
      body: {
        applicationNumber: request.applicationNumber,
        partyId: request.partyId,
      },
      headers: { Accept: "*/*", "Content-Type": "application/json" },
      decryptResponse: false,
    },
    createBaseQueryApi("searchApplicationSubPage"),
    {},
  );
  if (result.error) {
    const status = typeof result.error.status === "number" ? ` (${result.error.status})` : "";
    throw new Error(readApiErrorMessage(result.error, `${failedMessage}${status}.`));
  }
  const payload = result.data;
  if (isApiFailureBody(payload)) {
    throw new Error(readApiErrorMessage(payload, `${failedMessage}.`));
  }
  return payload;
}

/** View Financial: calls the Financial fetch API (mock JSON in mock mode) and maps it to the screen sections. */
export async function fetchSearchApplicationFinancial(
  request: SearchApplicationSubPageRequest,
): Promise<FinancialSection[]> {
  if (useMock) {
    await wait(300);
    const mock = await import("../../../../../mock/financial/financial-data-fetch.json");
    return mapFinancialFetchPayload(mock.default);
  }
  const payload = await postFetch(
    retailBusinessUrls.financialFetch,
    request,
    "Financial fetch API is not configured.",
    "Unable to load the financial details",
  );
  return mapFinancialFetchPayload(payload);
}

/** View Medical: calls the Medical fetch API (mock JSON in mock mode). `null` means no medical details were found. */
export async function fetchSearchApplicationMedical(
  request: SearchApplicationSubPageRequest,
): Promise<MedicalFetchResult | null> {
  if (useMock) {
    await wait(300);
    const mock = await import("../../../../../mock/medical/medical-data-fetch.json");
    return mapMedicalFetchPayload(mock.default);
  }
  const payload = await postFetch(
    retailBusinessUrls.medicalFetch,
    request,
    "Medical fetch API is not configured.",
    "Unable to load the medical details",
  );
  return mapMedicalFetchPayload(payload);
}
