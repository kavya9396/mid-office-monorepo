import { getSessionUser } from "../auth/session";
import { isApigeeMode } from "../config/appConfig";
import { decryptPayload, encryptPayload } from "./payloadCrypto";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Prepares the request body for the Master Data API:
 * - Normal mode (`VITE_USE_APIGEE=false`): returns `body` untouched (no `userId`, no encryption).
 * - Apigee mode (`VITE_USE_APIGEE=true`): appends `userId` from session `username` and encrypts as `{ encryptedRequest }`.
 */
export async function prepareApigeeMasterRequest<TBody extends object>(
  body: TBody,
): Promise<TBody | { encryptedRequest: string }> {
  if (!isApigeeMode()) return body;
  const payloadWithUserId = {
    ...body,
    userId: getSessionUser()?.username ?? "",
  };
  return { encryptedRequest: await encryptPayload(payloadWithUserId) };
}

/**
 * Unwraps the Master Data API response:
 * - Normal mode (`VITE_USE_APIGEE=false`): returns `payload` untouched.
 * - Apigee mode (`VITE_USE_APIGEE=true`): decrypts `{ encryptedResponse }` into plain JSON.
 */
export async function unwrapApigeeMasterResponse(payload: unknown): Promise<unknown> {
  if (!isApigeeMode() || !isRecord(payload)) return payload;
  const encrypted = payload.encryptedResponse;
  if (typeof encrypted !== "string") return payload;
  const ciphertext = encrypted.replaceAll(/\s+/g, "");
  if (ciphertext.length === 0) return payload;
  return decryptPayload(ciphertext);
}
