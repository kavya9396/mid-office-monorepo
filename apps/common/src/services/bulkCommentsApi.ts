import type { FetchBaseQueryError } from "@reduxjs/toolkit/query";
import { createApi } from "@reduxjs/toolkit/query/react";
import {applyBusinessApiAuthHeaders, createBusinessBaseQuery, useMock } from "@insurance-poc/utils";

export const BULK_COMMENTS_PATH = "/saveSpecialRemarks";

export interface NameValue {
  name: string;
  value: string;
  description: string;
}

export interface BulkCommentsRequest {
  /** name = application number, value = role */
  applicationNumber: NameValue[];
  /** "R" for Retail, "G" for Group (taken from session) */
  lob: string;
  userName: string;
  /** name = comment type, value = comment text */
  comments: NameValue;
}

export interface BulkCommentsResult {
  applicationNumber: string;
  status: string;
}

export interface BulkCommentsResponse {
  message: string;
  results: BulkCommentsResult[];
}

function utilityApiUrl(): string {
  const base = import.meta.env.VITE_UTILITY_API_URL?.trim();
  return (base ?? "").replace(/\/+$/, "");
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

function parseResponse(value: unknown): { responseCode: string; message: string; results: BulkCommentsResult[] } {
  if (!isRecord(value) || !isRecord(value.response) || !Array.isArray(value.nameValue)) {
    throw new Error("Bulk comments response is not in the expected format.");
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

export const bulkCommentsApi = createApi({
  reducerPath: "bulkCommentsApi",
  baseQuery: createBusinessBaseQuery(utilityApiUrl()),
  endpoints: (build) => ({
    saveBulkComments: build.mutation<BulkCommentsResponse, BulkCommentsRequest>({
      async queryFn(request) {
        if (useMock) {
          // Predictable split for verification: application numbers starting with 'APP' (min 6 chars) succeed.
          const isOk = (no: string): boolean => no.toUpperCase().startsWith("APP") && no.length >= 6;
          return {
            data: {
              message: "Saved successfully",
              results: request.applicationNumber.map((a) => ({
                applicationNumber: a.name,
                status: isOk(a.name) ? "SUCCESS" : "FAILED",
              })),
            },
          };
        }

        try {
                    const headers = new Headers();
                            headers.set("Accept", "application/json");
                            headers.set("Content-Type", "application/json");
                            applyBusinessApiAuthHeaders(headers);
          const result = await fetch(`${utilityApiUrl()}${BULK_COMMENTS_PATH}`, {
            method: "POST",
            headers,
            body: JSON.stringify(request),
          });
          const payload = parseResponse(await result.json());

          if (payload.responseCode !== "200") {
            return { error: customError(payload.message || "Unable to save bulk comments.") };
          }
          return { data: { message: payload.message, results: payload.results } };
        } catch (reason: unknown) {
          return {
            error: customError(reason instanceof Error ? reason.message : "Unable to save bulk comments."),
          };
        }
      },
    }),
  }),
});

export const { useSaveBulkCommentsMutation } = bulkCommentsApi;
