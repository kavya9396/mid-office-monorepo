import { applyBusinessApiAuthHeaders, useMock, userUrls } from "@insurance-poc/utils";

/** Request body of POST `VITE_USER_CREATION_API` (Non-LDAP user creation). */
export interface UserCreationRequest {
  autoGeneratePassword: boolean;
  fullName: string;
  emailId: string;
  empCode: string;
  department: string;
  title: string;
  location: string;
  officeAddress: string;
  accountExpiry: string;
}

/** `data` of a successful user-creation response (only the fields the screen reads). */
export interface UserCreationResult {
  ntid: string;
  emailId: string;
  empCode: string;
  status: string;
  active: boolean;
}

export type UserCreationOutcome =
  | { ok: true; message: string; data: UserCreationResult }
  | { ok: false; message: string };

const FALLBACK_ERROR = "Unable to create user.";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function toResult(data: Record<string, unknown>): UserCreationResult {
  return {
    ntid: readText(data.ntid),
    emailId: readText(data.emailId),
    empCode: readText(data.empCode),
    status: readText(data.status),
    active: data.active === true,
  };
}

/**
 * Creates a Non-LDAP user. Success is `response_code === 200` with `error === false`;
 * any other code returns the API `message` so the screen can show it.
 */
export async function createNonLdapUser(request: UserCreationRequest): Promise<UserCreationOutcome> {
  if (useMock) {
    return {
      ok: true,
      message: "User created",
      data: {
        ntid: `NL${Date.now().toString().slice(-8)}`,
        emailId: request.emailId,
        empCode: request.empCode,
        status: "ACTIVE",
        active: true,
      },
    };
  }

  const url = userUrls.userCreation;
  if (url.length === 0) return { ok: false, message: "VITE_USER_CREATION_API is not configured." };

  try {
    const headers = new Headers();
    headers.set("Accept", "application/json");
    headers.set("Content-Type", "application/json");
    applyBusinessApiAuthHeaders(headers);
    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(request),
    });
    const payload: unknown = await response.json().catch(() => null);
    if (!isRecord(payload)) {
      return { ok: false, message: response.ok ? FALLBACK_ERROR : `${FALLBACK_ERROR} (${response.status})` };
    }

    const message = readText(payload.message);
    if (payload.response_code !== 200 || payload.error === true || !isRecord(payload.data)) {
      return { ok: false, message: message || FALLBACK_ERROR };
    }
    return { ok: true, message: message || "User created", data: toResult(payload.data) };
  } catch (reason: unknown) {
    return { ok: false, message: reason instanceof Error ? reason.message : FALLBACK_ERROR };
  }
}
