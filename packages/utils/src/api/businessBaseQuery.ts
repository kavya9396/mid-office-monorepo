import {
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from "@reduxjs/toolkit/query";
import { sessionExpired } from "../auth/authSlice";
import { clearToken, getSessionUser } from "../auth/session";
import { isApigeeMode } from "../config/appConfig";
import { applyBusinessApiAuthHeaders } from "./httpAuthHeaders";
import { decryptPayload, encryptPayload } from "./payloadCrypto";

export type BusinessRequest = FetchArgs & {
  encryptRequest?: boolean;
  decryptResponse?: boolean;
};

let unauthorizedHandled = false;

export function resetUnauthorizedHandling(): void {
  unauthorizedHandled = false;
}

function handleUnauthorized(dispatch: (action: ReturnType<typeof sessionExpired>) => void): void {
  if (unauthorizedHandled) return;
  unauthorizedHandled = true;
  clearToken();
  dispatch(sessionExpired());
}

function customError(error: string): { error: FetchBaseQueryError } {
  return { error: { status: "CUSTOM_ERROR", error } };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function trimTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) {
    end -= 1;
  }
  return value.slice(0, end);
}

/** True when `url` targets the configured Apigee gateway (`VITE_APIGEE_BASE_URL`). */
function isApigeeRequestUrl(url: string): boolean {
  const base = trimTrailingSlashes((import.meta.env.VITE_APIGEE_BASE_URL ?? "").trim());
  if (base.length === 0) return false;
  return url.trim().startsWith(base);
}

function isExpired(error: FetchBaseQueryError): boolean {
  if (error.status === 401) return true;
  return error.status === "PARSING_ERROR" && error.originalStatus === 401;
}

function isFormDataBody(body: unknown): boolean {
  return typeof FormData !== "undefined" && body instanceof FormData;
}

function withApigeeUserId(body: unknown): unknown {
  if (!isRecord(body)) return body;
  const userId = getSessionUser()?.username?.trim() ?? "";
  return { ...body, userId };
}

async function prepareFetchArgs(
  request: BusinessRequest,
  apigeeCall: boolean,
): Promise<{ fetchArgs: FetchArgs } | { error: FetchBaseQueryError }> {
  const method = (request.method ?? "GET").toUpperCase();
  const fetchArgs: FetchArgs = {
    url: request.url,
    method,
    params: request.params,
    headers: request.headers,
  };

  if (method !== "GET" && request.body !== undefined) {
    if (apigeeCall && !isFormDataBody(request.body)) {
      try {
        const payload = withApigeeUserId(request.body);
        console.log("[businessBaseQuery] Payload before encryption:", method, request.url, payload);
        fetchArgs.body = { encryptedRequest: await encryptPayload(payload) };
      } catch {
        return customError("Unable to encrypt the request.");
      }
    } else {
      fetchArgs.body = request.body;
    }
  }

  if (!apigeeCall && request.decryptResponse !== false) {
    fetchArgs.responseHandler = "text";
  }

  return { fetchArgs };
}

async function unwrapApigeeResponse(data: unknown): Promise<unknown> {
  if (!isRecord(data)) return data;
  const encrypted = data.encryptedResponse;
  if (typeof encrypted !== "string") return data;
  const ciphertext = encrypted.replaceAll(/\s+/g, "");
  if (ciphertext.length === 0) return data;
  return decryptPayload(ciphertext);
}

function parseTextResponseData(data: string): { data: unknown } | { error: FetchBaseQueryError } {
  const payload = data.trim();
  if (payload.length === 0) return { data };
  if (!payload.startsWith("{") && !payload.startsWith("[")) return { data: payload };

  try {
    return { data: JSON.parse(payload) as unknown };
  } catch {
    return customError("The response could not be read.");
  }
}

export function createBusinessBaseQuery(baseUrl: string): BaseQueryFn<
  string | BusinessRequest,
  unknown,
  FetchBaseQueryError
> {
  const rawBaseQuery = fetchBaseQuery({
    baseUrl,
    prepareHeaders: (headers) => {
      applyBusinessApiAuthHeaders(headers);
      if (!headers.has("Accept")) headers.set("Accept", "application/json");
      return headers;
    },
  });

  return async (args, api, extraOptions) => {
    const request: BusinessRequest = typeof args === "string" ? { url: args } : { ...args };
    const apigeeCall = isApigeeMode() && isApigeeRequestUrl(request.url);
    const prepared = await prepareFetchArgs(request, apigeeCall);
    if ("error" in prepared) return prepared;

    const result = await rawBaseQuery(prepared.fetchArgs, api, extraOptions);
    if (result.error) {
      if (isExpired(result.error)) handleUnauthorized(api.dispatch);
      return result;
    }

    if (apigeeCall) {
      try {
        return { data: await unwrapApigeeResponse(result.data) };
      } catch {
        return customError("Unable to decrypt the response.");
      }
    }

    if (request.decryptResponse === false || typeof result.data !== "string") {
      return result;
    }

    return parseTextResponseData(result.data);
  };
}
