import type { FetchBaseQueryError } from "@reduxjs/toolkit/query";
import { createApi } from "@reduxjs/toolkit/query/react";
import {applyBusinessApiAuthHeaders, createBusinessBaseQuery, useMock } from "@insurance-poc/utils";

export const CASE_REALLOCATION_PATH = "/reassignTask";

export interface CaseReallocationRecord {
  applicationNumber: string;
  userId: string;
}

export interface CaseReallocationItem {
  name: string;
  value: string;
  description: string;
}

export interface CaseReallocationRequest {
  /** "R" for Retail, "G" for Group (taken from session) */
  lob: string;
  userName: string;
  applicationNumber: CaseReallocationItem[];
  /** Dropdown selection (name/value from the master API) */
  role: { name: string; value: string; description: string };
}

export interface CaseReallocationResult {
  applicationNumber: string;
  status: string;
}

export interface CaseReallocationResponse {
  message: string;
  /** One entry per request item */
  results: CaseReallocationResult[];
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

function parseResponse(value: unknown): { responseCode: string; message: string; results: CaseReallocationResult[] } {
  if (!isRecord(value) || !isRecord(value.response) || !Array.isArray(value.nameValue)) {
    throw new Error("Case reallocation response is not in the expected format.");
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

export const caseReallocationApi = createApi({
  reducerPath: "caseReallocationApi",
  baseQuery: createBusinessBaseQuery(utilityApiUrl()),
  endpoints: (build) => ({
    saveCaseReallocation: build.mutation<CaseReallocationResponse, CaseReallocationRequest>({
      async queryFn(request) {
        if (useMock) {
          return {
            data: {
              message: "Saved successfully",
              results: request.applicationNumber.map((r) => ({ applicationNumber: r.name, status: "SUCCESS" })),
            },
          };
        }

        try {
                    const headers = new Headers();
                  headers.set("Accept", "application/json");
                  headers.set("Content-Type", "application/json");
                  applyBusinessApiAuthHeaders(headers);
          const result = await fetch(`${utilityApiUrl()}${CASE_REALLOCATION_PATH}`, {
            method: "POST",
            headers,
            body: JSON.stringify(request),
          });
          const payload = parseResponse(await result.json());

          if (payload.responseCode !== "200") {
            return { error: customError(payload.message || "Unable to reassign cases.") };
          }
          return { data: { message: payload.message, results: payload.results } };
        } catch (reason: unknown) {
          return { error: customError(reason instanceof Error ? reason.message : "Unable to reassign cases.") };
        }
      },
    }),
  }),
});

export const { useSaveCaseReallocationMutation } = caseReallocationApi;
