import type { FetchBaseQueryError } from "@reduxjs/toolkit/query";
import { createApi } from "@reduxjs/toolkit/query/react";
import {applyBusinessApiAuthHeaders, createBusinessBaseQuery, useMock } from "@insurance-poc/utils";

export const BULK_CLAIM_REVIEW_PATH = "/saveClaimAudit";

export interface BulkClaimReviewRecord {
  ailmentCom: string;
  applicationNumber: string;
  canonicalId: string;
  claimId?: string;
  claimKey: string;
  claimType: string;
  decisionStatus: string;
  doa: string;
  dod: string;
  intimationDate: string;
  subType: string;
  policyNumber: string;
  productCode: string;
  patientName: string;
  role: string;
}

export interface BulkClaimReviewRequest {
  /** "R" for Retail, "G" for Group (taken from session) */
  lob: string;
  userName: string;
  claimData: BulkClaimReviewRecord[];
}

export interface BulkClaimReviewResult {
  applicationNumber: string;
  status: string;
}

export interface BulkClaimReviewResponse {
  message: string;
  results: BulkClaimReviewResult[];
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

function parseResponse(value: unknown): { responseCode: string; message: string; results: BulkClaimReviewResult[] } {
  if (!isRecord(value) || !isRecord(value.response) || !Array.isArray(value.nameValue)) {
    throw new Error("Bulk claim review response is not in the expected format.");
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

export const bulkClaimReviewApi = createApi({
  reducerPath: "bulkClaimReviewApi",
  baseQuery: createBusinessBaseQuery(utilityApiUrl()),
  endpoints: (build) => ({
    saveBulkClaimReview: build.mutation<BulkClaimReviewResponse, BulkClaimReviewRequest>({
      async queryFn(request) {
        if (useMock) {
          return {
            data: {
              message: "Saved successfully",
              results: request.claimData.map((r) => ({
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
          const result = await fetch(`${utilityApiUrl()}${BULK_CLAIM_REVIEW_PATH}`, {
            method: "POST",
            headers,
            body: JSON.stringify(request),
          });
          const payload = parseResponse(await result.json());

          if (payload.responseCode !== "200") {
            return { error: customError(payload.message || "Unable to save bulk claim review.") };
          }
          return { data: { message: payload.message, results: payload.results } };
        } catch (reason: unknown) {
          return {
            error: customError(reason instanceof Error ? reason.message : "Unable to save bulk claim review."),
          };
        }
      },
    }),
  }),
});

export const { useSaveBulkClaimReviewMutation } = bulkClaimReviewApi;
