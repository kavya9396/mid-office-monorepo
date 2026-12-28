import type { FetchBaseQueryError } from "@reduxjs/toolkit/query";
import { createApi } from "@reduxjs/toolkit/query/react";
import {applyBusinessApiAuthHeaders, createBusinessBaseQuery, useMock } from "@insurance-poc/utils";
import mockPayments from "../modules/caseMovementUtility/dummyPayments.json";

export const CASE_MOVEMENT_PATH = "/updatePaymentDone";
export const PAYMENT_PENDING_PATH = "/paymentPending";

export type PaymentCellValue = string | number;
export type PaymentRow = Record<string, PaymentCellValue>;
export type PaymentColumnType = "text" | "currency" | "status";

export interface PaymentColumnMeta {
  key: string;
  header: string;
  width?: string;
  type?: PaymentColumnType;
}

export interface PaymentPendingRequest {
  /** "R" for Retail, "G" for Group (taken from session) */
  lob: string;
  /** Empty string returns all available records */
  applicationNumber: string;
}

export interface PaymentPendingResponse {
  message: string;
  idField: string;       // unique key of a row (used for selection / search)
  statusField: string;   // field holding the payment status
  pendingStatus: string; // status value that is still actionable
  doneStatus: string;    // status value set after a successful update
  columns: PaymentColumnMeta[];
  data: PaymentRow[];
}

export interface CaseMovementRequest {
  applicationNumber: string[];
  /** "R" for Retail, "G" for Group (taken from session) */
  lob: string;
  remarks: string;
  userName: string;
}

export interface CaseMovementResult {
  applicationNumber: string;
  status: string;
}

export interface CaseMovementResponse {
  message: string;
  results: CaseMovementResult[];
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

function parseResponse(value: unknown): { responseCode: string; message: string; results: CaseMovementResult[] } {
  if (!isRecord(value) || !isRecord(value.response) || !Array.isArray(value.nameValue)) {
    throw new Error("Case movement response is not in the expected format.");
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

function parsePaymentPending(value: unknown): { responseCode: string; payload: PaymentPendingResponse } {
  if (
    !isRecord(value) ||
    !isRecord(value.response) ||
    !Array.isArray(value.data) ||
    !Array.isArray(value.columns)
  ) {
    throw new Error("Payment pending response is not in the expected format.");
  }

  return {
    responseCode: readText(value.response.responseCode),
    payload: {
      message: readText(value.response.message),
      idField: readText(value.idField),
      statusField: readText(value.statusField),
      pendingStatus: readText(value.pendingStatus),
      doneStatus: readText(value.doneStatus),
      columns: value.columns as PaymentColumnMeta[],
      data: value.data as PaymentRow[],
    },
  };
}

export const caseMovementApi = createApi({
  reducerPath: "caseMovementApi",
  baseQuery: createBusinessBaseQuery(utilityApiUrl()),
  endpoints: (build) => ({
    /** POST so the grid is re-fetched on every search (no cache) */
    getPaymentPending: build.mutation<PaymentPendingResponse, PaymentPendingRequest>({
      async queryFn(request) {
        if (useMock) {
          const wanted = request.applicationNumber.trim().toLowerCase();
          const { idField } = mockPayments;
          const data = (mockPayments.data as PaymentRow[]).filter(
            (row) => wanted === "" || String(row[idField]).toLowerCase() === wanted,
          );
          return {
            data: {
              message: mockPayments.response.message,
              idField,
              statusField: mockPayments.statusField,
              pendingStatus: mockPayments.pendingStatus,
              doneStatus: mockPayments.doneStatus,
              columns: mockPayments.columns as PaymentColumnMeta[],
              data,
            },
          };
        }

        try {
                    const headers = new Headers();
                            headers.set("Accept", "application/json");
                            headers.set("Content-Type", "application/json");
                            applyBusinessApiAuthHeaders(headers);
          const result = await fetch(`${utilityApiUrl()}${PAYMENT_PENDING_PATH}`, {
            method: "POST",
            headers,
            body: JSON.stringify(request),
          });
          const { responseCode, payload } = parsePaymentPending(await result.json());

          if (responseCode !== "200") {
            return { error: customError(payload.message || "Unable to fetch payment cases.") };
          }
          return { data: payload };
        } catch (reason: unknown) {
          return {
            error: customError(reason instanceof Error ? reason.message : "Unable to fetch payment cases."),
          };
        }
      },
    }),

    saveCaseMovement: build.mutation<CaseMovementResponse, CaseMovementRequest>({
      async queryFn(request) {
        if (useMock) {
          return {
            data: {
              message: "Saved successfully",
              results: request.applicationNumber.map((no) => ({ applicationNumber: no, status: "SUCCESS" })),
            },
          };
        }

        try {
          const result = await fetch(`${utilityApiUrl()}${CASE_MOVEMENT_PATH}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(request),
          });
          const payload = parseResponse(await result.json());

          if (payload.responseCode !== "200") {
            return { error: customError(payload.message || "Unable to save case movement.") };
          }
          return { data: { message: payload.message, results: payload.results } };
        } catch (reason: unknown) {
          return {
            error: customError(reason instanceof Error ? reason.message : "Unable to save case movement."),
          };
        }
      },
    }),
  }),
});

export const { useSaveCaseMovementMutation, useGetPaymentPendingMutation } = caseMovementApi;
