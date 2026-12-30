import type { FetchBaseQueryError } from "@reduxjs/toolkit/query";
import { createApi } from "@reduxjs/toolkit/query/react";
import {applyBusinessApiAuthHeaders, createBusinessBaseQuery, useMock } from "@insurance-poc/utils";

export const REINSURER_DECISION_PATH = "/updateReinsurerDecision";

export interface ReinsurerDecisionRecord {
  applicationNumber: string;
  reinsurerLoading: string;
  reinsurerDecision: string;
  reinsurerRecom: string;
}

export interface ReinsurerDecisionRequest {
  data: ReinsurerDecisionRecord[];
  /** "R" for Retail, "G" for Group (taken from session) */
  lob: string;
  userName: string;
  /** Dropdown selection (name/value from the master API) */
  reinsurerName: { name: string; value: string; description: string };
}

export interface ReinsurerDecisionResult {
  applicationNumber: string;
  status: string;
}

export interface ReinsurerDecisionResponse {
  message: string;
  results: ReinsurerDecisionResult[];
}

function utilityApiUrl(): string {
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

function parseResponse(value: unknown): { responseCode: string; message: string; results: ReinsurerDecisionResult[] } {
  if (!isRecord(value) || !isRecord(value.response) || !Array.isArray(value.nameValue)) {
    throw new Error("Reinsurer decision response is not in the expected format.");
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

export const reinsurerDecisionApi = createApi({
  reducerPath: "reinsurerDecisionApi",
  baseQuery: createBusinessBaseQuery(utilityApiUrl()),
  endpoints: (build) => ({
    saveReinsurerDecision: build.mutation<ReinsurerDecisionResponse, ReinsurerDecisionRequest>({
      async queryFn(request) {
        if (useMock) {
          return {
            data: {
              message: "Saved successfully",
              results: request.data.map((r) => ({
                applicationNumber: r.applicationNumber,
                status: "SUCCESS",
              })),
            },
          };
        }

        try {
          const headers = new Headers();
                  headers.set("Accept", "application/json");
                  headers.set("Content-Type", "application/json");
                  applyBusinessApiAuthHeaders(headers);
          const result = await fetch(`${utilityApiUrl()}${REINSURER_DECISION_PATH}`, {
            method: "POST",
            headers,
            body: JSON.stringify(request),
          });
          const payload = parseResponse(await result.json());

          if (payload.responseCode !== "200") {
            return { error: customError(payload.message || "Unable to save reinsurer decision data.") };
          }
          return { data: { message: payload.message, results: payload.results } };
        } catch (reason: unknown) {
          return {
            error: customError(reason instanceof Error ? reason.message : "Unable to save reinsurer decision data."),
          };
        }
      },
    }),
  }),
});

export const { useSaveReinsurerDecisionMutation } = reinsurerDecisionApi;
