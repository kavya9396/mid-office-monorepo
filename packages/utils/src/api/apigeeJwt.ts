import { authUrls } from "../config/appConfig";
import { apigeeGatewayAuthorization } from "./apigeeBasicAuth";

export type ApigeeJwtSuccessResponse = {
  token: string;
};

export type ApigeeJwtErrorResponse = {
  errorCode: string;
  errorMessage: string;
};

export type ApigeeJwtResult =
  | { ok: true; token: string }
  | { ok: false; status: number; errorCode?: string; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Headers for Apigee target APIs called after `fetchApigeeJwtToken()` succeeds. */
export function buildApigeeBearerHeaders(token: string): Record<string, string> {
  const trimmed = token.trim();
  return {
    accept: "*/*",
    "Content-Type": "application/json",
    Authorization: trimmed.startsWith("Bearer ") ? trimmed : `Bearer ${trimmed}`,
  };
}

/**
 * Reusable Apigee gateway JWT fetch (`POST VITE_APIGEE_JWT_API` with Apigee Basic auth).
 *
 * Expected plain JSON responses (never decrypted):
 * - Success: `{ token }`
 * - Error:   `{ errorCode, errorMessage }`
 */
export async function fetchApigeeJwtToken(
  jwtUrl: string = authUrls.apigeeJwt,
): Promise<ApigeeJwtResult> {
  let response: Response;
  try {
    response = await fetch(jwtUrl, {
      method: "POST",
      headers: {
        accept: "*/*",
        "Content-Type": "application/json",
        Authorization: apigeeGatewayAuthorization(),
      },
    });
  } catch (reason: unknown) {
    const detail = reason instanceof Error ? reason.message : "Network error";
    return {
      ok: false,
      status: 0,
      message: `Unable to reach the authentication API (${detail}).`,
    };
  }

  const text = (await response.text()).trim();
  if (text.length === 0) {
    return {
      ok: false,
      status: response.ok ? 502 : response.status,
      message: response.ok
        ? "Authentication token was not returned."
        : "Unable to authenticate the request.",
    };
  }

  let payload: unknown;
  try {
    payload = JSON.parse(text) as unknown;
  } catch {
    return { ok: false, status: response.status, message: text };
  }

  const token = isRecord(payload) ? readText(payload.token) : "";
  if (response.ok && token.length > 0) {
    return { ok: true, token };
  }

  const errorCode = isRecord(payload) ? readText(payload.errorCode) : "";
  const errorMessage = isRecord(payload) ? readText(payload.errorMessage) : "";
  const message =
    errorMessage ||
    (response.ok
      ? "Authentication token was not returned."
      : "Unable to authenticate the request.");

  return {
    ok: false,
    status: response.ok ? 502 : response.status,
    ...(errorCode.length > 0 ? { errorCode } : {}),
    message,
  };
}
