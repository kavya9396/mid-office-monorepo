import type { FetchBaseQueryError } from "@reduxjs/toolkit/query";
import { createApi } from "@reduxjs/toolkit/query/react";
import { applyBusinessApiAuthHeaders, createBusinessBaseQuery, useMock } from "@insurance-poc/utils";

export const DECISION_UPDATE_PATH = "/updateUwDecision";

export interface DecisionUpdateItem {
  applicationNumber: string;
  userId: string;
  comments: string;
  uwDecision: string;
  decisionType: string;
  reasonRemarks: string;
}

export interface DecisionUpdateRequest {
  /** "R" for Retail, "G" for Group (taken from session) */
  lob: string;
  userName: string;
  data: DecisionUpdateItem[];
}

export interface DecisionUpdateResult {
  applicationNumber: string;
  status: string;
}

export interface DecisionUpdateResponse {
  message: string;
  /** One entry per request item, in the same order as `request.data` */
  results: DecisionUpdateResult[];
}

function decisionUpdateApiUrl(): string {
  const base = import.meta.env.VITE_UTILITY_API_URL?.trim() ?? "";
  return base.replace(/\/+$/, "");
}

function customError(error: string): FetchBaseQueryError {
  return { status: "CUSTOM_ERROR", error };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function parseResponse(value: unknown): { responseCode: string; message: string; results: DecisionUpdateResult[] } {
  if (!isRecord(value) || !isRecord(value.response) || !Array.isArray(value.nameValue)) {
    throw new Error("Decision update response is not in the expected format.");
  }

  return {
    responseCode: readText(value.response.responseCode),
    message: readText(value.response.message),
    results: value.nameValue.filter(isRecord).map((item) => ({
      applicationNumber: readText(item.name),
      status: readText(item.value).toUpperCase(),
    })),
  };
}

export const decisionUpdateApi = createApi({
  reducerPath: "decisionUpdateApi",
  baseQuery: createBusinessBaseQuery(decisionUpdateApiUrl()),
  endpoints: (build) => ({
    saveDecisionUpdate: build.mutation<DecisionUpdateResponse, DecisionUpdateRequest>({
      async queryFn(request) {
        if (useMock) {
          // Predictable split for verification: application numbers starting with 'APP' (min 6 chars) succeed.
          const isOk = (no: string): boolean => no.toUpperCase().startsWith("APP") && no.length >= 6;
          return {
            data: {
              message: "Saved successfully",
              results: request.data.map((d) => ({
                applicationNumber: d.applicationNumber,
                status: isOk(d.applicationNumber) ? "SUCCESS" : "FAILED",
              })),
            },
          };
        }

        try {
                    const headers = new Headers();
                            headers.set("Accept", "application/json");
                            headers.set("Content-Type", "application/json");
                            applyBusinessApiAuthHeaders(headers);
          const result = await fetch(`${decisionUpdateApiUrl()}${DECISION_UPDATE_PATH}`, {
            method: "POST",
            headers,
            body: JSON.stringify(request),
          });
          const payload = parseResponse(await result.json());

          if (payload.responseCode !== "200") {
            return { error: customError(payload.message || "Unable to save decision update.") };
          }
          return { data: { message: payload.message, results: payload.results } };
        } catch (reason: unknown) {
          return {
            error: customError(reason instanceof Error ? reason.message : "Unable to save decision update."),
          };
        }
      },
    }),
  }),
});

export const { useSaveDecisionUpdateMutation } = decisionUpdateApi;
