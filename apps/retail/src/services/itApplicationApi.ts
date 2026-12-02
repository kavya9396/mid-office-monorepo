import type { FetchBaseQueryError } from "@reduxjs/toolkit/query";
import { createApi } from "@reduxjs/toolkit/query/react";
import {
  absoluteApiBaseUrl,
  createBusinessBaseQuery,
  formatDateTime,
  isApiFailureBody,
  itApplicationUrls,
  readApiErrorMessage,
  useMock,
} from "@insurance-poc/utils";
import itApplicationFetchMock from "../modules/drs/mock/it-application-fetch.json";

export type ItApplication = {
  applicationNo: string;
  referenceNumber: string;
  raisedBy: string;
  raisedDate: string;
  userRole: string;
  errorStep: string;
  errorCode: string;
  userRemarks: string;
  errorDescription: string;
  ticketType: string;
  riskCategory: string;
  priority: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  return "";
}

function customError(error: string): FetchBaseQueryError {
  return { status: "CUSTOM_ERROR", error };
}

function formatRaisedDate(value: unknown): string {
  const raw = readText(value);
  if (raw.length === 0) return "-";
  const formatted = formatDateTime(raw);
  return formatted === "-" ? raw : formatted;
}

/** Maps the it-application envelope. Returns `null` when the API sent no `data` record. */
export function mapItApplicationPayload(payload: unknown): ItApplication | null {
  if (!isRecord(payload)) return null;
  const data = payload.data;
  if (!isRecord(data)) return null;

  return {
    applicationNo: readText(data.applicationNo),
    // The API spells this key "refrenceNumber".
    referenceNumber: readText(data.refrenceNumber) || readText(data.referenceNumber),
    raisedBy: readText(data.raisedBy),
    raisedDate: formatRaisedDate(data.raisedDate),
    userRole: readText(data.userRole),
    errorStep: readText(data.errorStep),
    errorCode: readText(data.errorCode),
    userRemarks: readText(data.userRemarks),
    errorDescription: readText(data.errorDescription),
    ticketType: readText(data.ticketType),
    riskCategory: readText(data.riskCategory),
    priority: readText(data.priority),
  };
}

function failureFrom(value: unknown): FetchBaseQueryError {
  const message = readApiErrorMessage(value, "");
  return customError(message.length > 0 ? message : "Unable to load the IT application.");
}

/** Retail IT Task (`IT_TASK`) application details. Retail DRS stays in `drsApi`. */
export const retailItApplicationApi = createApi({
  reducerPath: "retailItApplicationApi",
  baseQuery: createBusinessBaseQuery(absoluteApiBaseUrl),
  endpoints: (build) => ({
    getItApplication: build.query<ItApplication | null, { applicationNo: string }>({
      async queryFn(arg, _api, _extra, baseQuery) {
        const request = { applicationNo: arg.applicationNo };

        if (useMock) {
          console.log("[IT application] mock request", request);
          console.log("[IT application] mock response", itApplicationFetchMock);
          return { data: mapItApplicationPayload(itApplicationFetchMock) };
        }

        const fetchUrl = itApplicationUrls.fetch;
        if (fetchUrl.length === 0) {
          return { error: customError("IT application fetch API is not configured.") };
        }

        console.log("[IT application] request", { url: fetchUrl, body: request });
        const result = await baseQuery({
          url: fetchUrl,
          method: "POST",
          body: request,
          headers: { accept: "application/json", "Content-Type": "application/json" },
        });
        if (result.error) {
          console.error("[IT application] error", result.error);
          return { error: failureFrom(result.error) };
        }

        console.log("[IT application] response", result.data);
        if (isApiFailureBody(result.data)) return { error: failureFrom(result.data) };
        if (isRecord(result.data) && result.data.success === false) {
          return { error: failureFrom(result.data) };
        }
        return { data: mapItApplicationPayload(result.data) };
      },
    }),
  }),
});

export const { useGetItApplicationQuery } = retailItApplicationApi;
