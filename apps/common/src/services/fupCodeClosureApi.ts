import type { FetchBaseQueryError } from "@reduxjs/toolkit/query";
import { createApi } from "@reduxjs/toolkit/query/react";
import { applyBusinessApiAuthHeaders, createBusinessBaseQuery, useMock } from "@insurance-poc/utils";

export const FUP_CODE_CLOSURE_PATH = "/updateFupCode";

export interface FupClosureItem {
  applicationNumber: string;
  fupCode: string;
  comments: string;
  requestBy: string;
  role: string;
  /** "Closed" or "Waived" */
  status: string;
}

export interface FupCodeClosureRequest {
  /** "R" for Retail, "G" for Group (taken from session) */
  lob: string;
  userName: string;
  data: FupClosureItem[];
}

export interface FupCodeClosureResult {
  applicationNumber: string;
  status: string;
}

export interface FupCodeClosureResponse {
  message: string;
  /** One entry per request item, in the same order as `request.data` */
  results: FupCodeClosureResult[];
}

function fupCodeApiUrl(): string {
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

function parseResponse(value: unknown): { responseCode: string; message: string; results: FupCodeClosureResult[] } {
  if (!isRecord(value) || !isRecord(value.response) || !Array.isArray(value.nameValue)) {
    throw new Error("FUP code closure response is not in the expected format.");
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

export const fupCodeClosureApi = createApi({
  reducerPath: "fupCodeClosureApi",
  baseQuery: createBusinessBaseQuery(fupCodeApiUrl()),
  endpoints: (build) => ({
    saveFupCodeClosure: build.mutation<FupCodeClosureResponse, FupCodeClosureRequest>({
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
          const result = await fetch(`${fupCodeApiUrl()}${FUP_CODE_CLOSURE_PATH}`, {
            method: "POST",
            headers,
            body: JSON.stringify(request),
          });
          const payload = parseResponse(await result.json());

          if (payload.responseCode !== "200") {
            return { error: customError(payload.message || "Unable to save FUP code closure.") };
          }
          return { data: { message: payload.message, results: payload.results } };
        } catch (reason: unknown) {
          return {
            error: customError(reason instanceof Error ? reason.message : "Unable to save FUP code closure."),
          };
        }
      },
    }),
  }),
});

export const { useSaveFupCodeClosureMutation } = fupCodeClosureApi;
