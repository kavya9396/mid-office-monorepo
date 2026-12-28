import type { FetchBaseQueryError } from "@reduxjs/toolkit/query";
import { createApi } from "@reduxjs/toolkit/query/react";
import {applyBusinessApiAuthHeaders, createBusinessBaseQuery, useMock } from "@insurance-poc/utils";
import dummyCommentsType from "../modules/bulkCommentsUtility/dummyCommentsType.json";
import dummyRoles from "../modules/caseReallocationUtility/dummyRoles.json";

/** Mock master data per type; types not listed fall back to the comment types. */
const MOCK_MASTER_DATA: Record<string, MasterDataItem[]> = { ROLE_MASTER: dummyRoles };

export const MASTER_DATA_PATH = "/getMasterData";

export interface MasterDataRequest {
  type: string;
  lob: string;
}

export interface MasterDataItem {
  name: string;
  value: string;
  description: string;
}

interface MasterDataResponse {
  response: {
    responseCode: string;
    responseStatus: string;
    message: string;
  };
  data: MasterDataItem[];
}

function masterApiUrl(): string {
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

function parseMasterDataResponse(value: unknown): MasterDataResponse {
  if (!isRecord(value) || !isRecord(value.response) || !Array.isArray(value.data)) {
    throw new Error("Master data response is not in the expected format.");
  }

  return {
    response: {
      responseCode: readText(value.response.responseCode),
      responseStatus: readText(value.response.responseStatus),
      message: readText(value.response.message),
    },
    data: value.data.filter(isRecord).map((item) => ({
      name: readText(item.name),
      value: readText(item.value),
      description: readText(item.description),
    })),
  };
}

export const masterApi = createApi({
  reducerPath: "masterApi",
  baseQuery: createBusinessBaseQuery(masterApiUrl()),
  endpoints: (build) => ({
    getMasterData: build.query<MasterDataItem[], MasterDataRequest>({
      async queryFn(request) {
        if (useMock) {
          return { data: MOCK_MASTER_DATA[request.type] ?? dummyCommentsType };
        }
                  const headers = new Headers();
                          headers.set("Accept", "application/json");
                          headers.set("Content-Type", "application/json");
                          applyBusinessApiAuthHeaders(headers);
        const result = await fetch(
          `${masterApiUrl()}${MASTER_DATA_PATH}`,{
          method: "POST",
          headers,
          body: JSON.stringify({ type: request.type, lob: request.lob }),
        });

  

        try {
          const response: unknown = await result.json();
          const payload= parseMasterDataResponse(response);
          // return { data: r1.data };
          console.log("4"+payload.response.responseCode);
          if (payload.response.responseCode !== "200") {
            return {
              error: customError(payload.response.message || "Unable to fetch master data."),
            };
          }
          return { data: payload.data };
        } catch (reason: unknown) {
          console.log("4");
          return {
            error: customError(reason instanceof Error ? reason.message : "Unable to fetch master data."),
          };
        }
      },
    }),
  }),
});

export const { useGetMasterDataQuery } = masterApi;
