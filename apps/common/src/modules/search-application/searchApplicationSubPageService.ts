import {
  absoluteApiBaseUrl,
  applyBusinessApiAuthHeaders,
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

function parseJsonSafely(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function resolveUrl(endpoint: string): string {
  if (!endpoint) return "";
  return endpoint.startsWith("http://") || endpoint.startsWith("https://")
    ? endpoint
    : `${absoluteApiBaseUrl}${endpoint}`;
}

/** POSTs `{ applicationNumber, partyId }`; throws with a user-readable message on failure. */
async function postFetch(
  endpoint: string,
  request: SearchApplicationSubPageRequest,
  notConfiguredMessage: string,
  failedMessage: string,
): Promise<unknown> {
  const url = resolveUrl(endpoint);
  if (!url) throw new Error(notConfiguredMessage);

  const headers = new Headers();
  headers.set("Accept", "*/*");
  headers.set("Content-Type", "application/json");
  applyBusinessApiAuthHeaders(headers);

  const response = await fetch(url, {
    method: "POST",
    body: JSON.stringify({
      applicationNumber: request.applicationNumber,
      partyId: request.partyId,
    }),
    headers,
  });
  const payload = parseJsonSafely(await response.text());
  if (!response.ok || isApiFailureBody(payload)) {
    throw new Error(readApiErrorMessage(payload, `${failedMessage} (${response.status}).`));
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
