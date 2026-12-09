import type { FetchBaseQueryError } from "@reduxjs/toolkit/query";
import { createApi } from "@reduxjs/toolkit/query/react";
import {
  absoluteApiBaseUrl,
  createBusinessBaseQuery,
  formatDateTime,
  getSessionBusinessType,
  isApiFailureBody,
  itApplicationUrls,
  readApiErrorMessage,
  useMock,
} from "@insurance-poc/utils";
import itApplicationFetchMock from "../modules/drs/mock/it-application-fetch.json";

/** `lob` query value of the IT ticket fetch: "R" for Retail, "G" for Group (from the session business type). */
function readLob(): "R" | "G" {
  return (getSessionBusinessType() ?? "RETAIL") === "GROUP" ? "G" : "R";
}

export type ItRemarkHistoryEntry = {
  remarkId: string;
  status: string;
  remarks: string;
  updatedBy: string;
  createdAt: string;
};

export type ItApplication = {
  applicationNo: string;
  taskId: string;
  referenceNumber: string;
  raisedBy: string;
  raisedDate: string;
  userRole: string;
  errorStep: string;
  errorCode: string;
  userRemarks: string;
  errorDescription: string;
  ticketType: string;
  priority: string;
  status: string;
  remarkHistory: ItRemarkHistoryEntry[];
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

function mapRemarkHistory(value: unknown): ItRemarkHistoryEntry[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((entry) => ({
    remarkId: readText(entry.remarkId),
    status: readText(entry.status),
    remarks: readText(entry.remarks),
    updatedBy: readText(entry.updatedBy),
    createdAt: formatRaisedDate(entry.createdAt),
  }));
}

/** Maps the it-tickets by-task envelope. Returns `null` when the API sent no `data` record. */
export function mapItApplicationPayload(payload: unknown): ItApplication | null {
  if (!isRecord(payload)) return null;
  const data = payload.data;
  if (!isRecord(data)) return null;

  return {
    applicationNo: readText(data.applicationNo),
    taskId: readText(data.taskId),
    referenceNumber: readText(data.referenceNumber),
    raisedBy: readText(data.raisedBy),
    raisedDate: formatRaisedDate(data.raisedDate),
    userRole: readText(data.userRole),
    errorStep: readText(data.errorStep),
    errorCode: readText(data.errorCode),
    userRemarks: readText(data.userRemarks),
    errorDescription: readText(data.errorDescription),
    ticketType: readText(data.ticketType),
    priority: readText(data.priority),
    status: readText(data.status),
    remarkHistory: mapRemarkHistory(data.remarkHistory),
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
    getItApplication: build.query<ItApplication | null, { taskId: string }>({
      async queryFn(arg, _api, _extra, baseQuery) {
        const request = { taskId: arg.taskId, lob: readLob() };

        if (useMock) {
          console.log("[IT application] mock request", request);
          console.log("[IT application] mock response", itApplicationFetchMock);
          return { data: mapItApplicationPayload(itApplicationFetchMock) };
        }

        const fetchUrl = itApplicationUrls.fetch;
        if (fetchUrl.length === 0) {
          return { error: customError("IT application fetch API is not configured.") };
        }

        const baseUrl = fetchUrl.endsWith("/") ? fetchUrl.slice(0, -1) : fetchUrl;
        const url = `${baseUrl}/${encodeURIComponent(request.taskId)}`;
        console.log("[IT application] request", { url, params: { lob: request.lob } });
        const result = await baseQuery({
          url,
          method: "GET",
          params: { lob: request.lob },
          headers: { accept: "application/json" },
        });
        if (result.error) {
          console.error("[IT application] error", result.error);
          return { error: failureFrom(result.error) };
        }

        console.log("[IT application] response", result.data);
        if (isApiFailureBody(result.data)) return { error: failureFrom(result.data) };
        if (isRecord(result.data) && result.data.status !== "SUCCESS") {
          return { error: failureFrom(result.data) };
        }
        return { data: mapItApplicationPayload(result.data) };
      },
    }),
  }),
});

export const { useGetItApplicationQuery } = retailItApplicationApi;
