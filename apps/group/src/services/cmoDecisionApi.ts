import type { FetchBaseQueryError } from "@reduxjs/toolkit/query";
import { createApi } from "@reduxjs/toolkit/query/react";
import type { DecisionHistoryRow } from "@insurance-poc/common/cmo";
import {
  absoluteApiBaseUrl,
  cmoDecisionUrls,
  createBusinessBaseQuery,
  isApiFailureBody,
  readApiErrorMessage,
  readApiMessageFromBody,
  useMock,
} from "@insurance-poc/utils";
import { buildCmoDecisionSaveBody, mapCmoDecisionRows, type CmoDecisionSaveBody } from "../modules/drs/cmoDecisionSection";
import cmoDecisionFetchMock from "../modules/drs/mock/cmo-decision-fetch.json";
import vendorCmoEcgFetchMock from "../modules/drs/mock/vendor-cmo-ecg-decision-fetch.json";
import vendorCmoTmtFetchMock from "../modules/drs/mock/vendor-cmo-tmt-decision-fetch.json";
import cmoDecisionSaveMock from "../modules/drs/mock/cmo-decision-save.json";

export type CmoVendorTest = "ECG" | "TMT";

export type CmoDecisionFetchRequest = {
  applicationNumber: string;
  partyId: string;
  /** Selects the Vendor CMO mock. Not sent on the live fetch body. */
  vendorTest?: CmoVendorTest;
};

export type CmoDecisionSaveResult = {
  message: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parsedBody(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const payload = value.trim();
  if (!payload.startsWith("{") && !payload.startsWith("[")) return value;
  try {
    return JSON.parse(payload) as unknown;
  } catch {
    return value;
  }
}

/** API `message` only. Parses a text body from the business query. */
function apiMessage(value: unknown): string {
  const direct = readApiMessageFromBody(parsedBody(value));
  if (direct.length > 0) return direct;
  if (isRecord(value) && "data" in value) {
    return readApiMessageFromBody(parsedBody(value.data));
  }
  return "";
}

function customError(error: string): FetchBaseQueryError {
  return { status: "CUSTOM_ERROR", error };
}

function failureFrom(value: unknown): FetchBaseQueryError {
  const message = apiMessage(value);
  if (message.length > 0) return customError(message);
  const fallback = readApiErrorMessage(value, "");
  return customError(fallback.length > 0 ? fallback : "Unable to load the CMO decision.");
}

function logCmo(kind: "fetch" | "save", part: "request" | "response", value: unknown): void {
  console.log(`[group cmo-decision ${kind}] ${part}`, value);
}

/** HO CMO and Vendor CMO decision table. Body is applicationNumber and partyId from the DRS response. */
export const cmoDecisionApi = createApi({
  reducerPath: "cmoDecisionApi",
  baseQuery: createBusinessBaseQuery(absoluteApiBaseUrl),
  endpoints: (build) => ({
    getCmoDecision: build.query<DecisionHistoryRow[], CmoDecisionFetchRequest>({
      async queryFn(arg, _api, _extra, baseQuery) {
        const request = {
          applicationNumber: arg.applicationNumber,
          partyId: arg.partyId,
        };
        logCmo("fetch", "request", request);
        if (useMock) {
          const mock = arg.vendorTest === "ECG"
            ? vendorCmoEcgFetchMock
            : arg.vendorTest === "TMT"
              ? vendorCmoTmtFetchMock
              : cmoDecisionFetchMock;
          logCmo("fetch", "response", mock);
          return { data: mapCmoDecisionRows(mock) };
        }

        const fetchUrl = cmoDecisionUrls.fetch;
        if (fetchUrl.length === 0) {
          return { error: customError("CMO decision fetch API is not configured.") };
        }

        const result = await baseQuery({
          url: fetchUrl,
          method: "POST",
          body: request,
          headers: { accept: "application/json", "Content-Type": "application/json" },
        });
        if (result.error) {
          logCmo("fetch", "response", result.error);
          return { error: failureFrom(result.error) };
        }

        const body = parsedBody(result.data);
        logCmo("fetch", "response", body);
        if (isApiFailureBody(body)) return { error: failureFrom(body) };
        try {
          return { data: mapCmoDecisionRows(body) };
        } catch {
          return { data: [] };
        }
      },
    }),
    /** Saves the decision table, then the screen refetches cmo-decision. */
    saveCmoDecision: build.mutation<CmoDecisionSaveResult, CmoDecisionSaveBody>({
      async queryFn(body, _api, _extra, baseQuery) {
        logCmo("save", "request", body);
        if (useMock) {
          const mock = parsedBody(cmoDecisionSaveMock);
          logCmo("save", "response", mock);
          if (isApiFailureBody(mock)) return { error: failureFrom(mock) };
          return { data: { message: apiMessage(mock) } };
        }

        const saveUrl = cmoDecisionUrls.save;
        if (saveUrl.length === 0) {
          return { error: customError("CMO decision save API is not configured.") };
        }

        const result = await baseQuery({
          url: saveUrl,
          method: "POST",
          body,
          headers: { accept: "application/json", "Content-Type": "application/json" },
        });
        if (result.error) {
          logCmo("save", "response", result.error);
          return { error: failureFrom(result.error) };
        }

        const response = parsedBody(result.data);
        logCmo("save", "response", response);
        if (isApiFailureBody(response)) return { error: failureFrom(response) };
        return { data: { message: apiMessage(response) } };
      },
    }),
  }),
});

export const { useGetCmoDecisionQuery, useSaveCmoDecisionMutation } = cmoDecisionApi;

export { buildCmoDecisionSaveBody };
