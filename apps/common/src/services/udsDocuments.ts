import {
  applyBusinessApiAuthHeaders,
  isApiFailureBody,
  readApiErrorMessage,
  udsDocumentUrls,
  useMock,
} from "@insurance-poc/utils";
import {
  getUdsDocumentPayloadType,
  type UdsDocumentType,
} from "../config/udsDocuments.config";
import udsDocumentsMock from "./mock/udsDocuments.json";

export {
  UDS_DOCUMENT_TYPE_CONFIG,
  getUdsDocumentPayloadType,
  type UdsDocumentType,
} from "../config/udsDocuments.config";

export type UdsDocumentRequest = {
  applicationNumber: string;
  type: string;
  uds_type: "link";
};

const MOCK_UDS_DELAY_MS = 100;

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === "https:" || protocol === "http:";
  } catch {
    return false;
  }
}

export function buildUdsDocumentRequest(
  applicationNumber: string,
  type: UdsDocumentType | string,
): UdsDocumentRequest {
  return {
    applicationNumber: applicationNumber.trim(),
    type: getUdsDocumentPayloadType(type),
    uds_type: "link",
  };
}

/**
 * Reads the UDS viewer link of `type` from `{ success, data: [{ doc_type, link }] }`.
 * Returns `null` when the response has no usable http(s) link.
 */
export function readUdsDocumentLink(value: unknown, type: UdsDocumentType | string): string | null {
  if (!isRecord(value) || value.success === false || !Array.isArray(value.data)) return null;
  const entries = value.data.filter(isRecord);
  const payloadType = getUdsDocumentPayloadType(type);
  const entry =
    entries.find((item) => item.doc_type === payloadType || item.doc_type === type) ?? entries[0];
  const link = typeof entry?.link === "string" ? entry.link.trim() : "";
  return isHttpUrl(link) ? link : null;
}

async function fetchUdsDocumentLink(
  request: UdsDocumentRequest,
): Promise<{ link: string } | { error: string }> {
  console.log("[UDS] request", {
    mock: useMock,
    url: useMock ? "(mock)" : udsDocumentUrls.fetch,
    body: request,
  });

  if (useMock) {
    await waitMs(MOCK_UDS_DELAY_MS);
    const link = readUdsDocumentLink(udsDocumentsMock, request.type);
    return link ? { link } : { error: "" };
  }

  const url = udsDocumentUrls.fetch;
  if (url.length === 0) return { error: "UDS document API is not configured." };

  const headers = new Headers();
  headers.set("Accept", "application/json");
  headers.set("Content-Type", "application/json");
  applyBusinessApiAuthHeaders(headers);

  const response = await fetch(url, { method: "POST", body: JSON.stringify(request), headers });
  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = text;
  }

  if (!response.ok || isApiFailureBody(payload)) {
    return {
      error: readApiErrorMessage(payload, `Unable to fetch documents (${response.status}).`),
    };
  }
  const link = readUdsDocumentLink(payload, request.type);
  return link ? { link } : { error: "" };
}

/**
 * Fetches the UDS viewer link and opens it in a new tab. The tab is opened before the request so
 * the browser's popup blocker allows it, then pointed at the link (or closed on failure).
 * Resolves `{ error }` with `unavailableMessage` when no link came back, or the API / network message.
 */
export async function openUdsDocuments(
  applicationNumber: string | undefined,
  type: UdsDocumentType,
  unavailableMessage: string,
): Promise<{ error: string } | null> {
  const appNo = applicationNumber?.trim() ?? "";
  if (appNo.length === 0) return { error: unavailableMessage };

  const tab = window.open("", "_blank");
  if (tab) tab.opener = null;

  try {
    const result = await fetchUdsDocumentLink(buildUdsDocumentRequest(appNo, type));
    if ("link" in result) {
      if (tab) {
        tab.location.href = result.link;
      } else {
        window.open(result.link, "_blank", "noopener,noreferrer");
      }
      return null;
    }
    tab?.close();
    return { error: result.error || unavailableMessage };
  } catch (reason: unknown) {
    tab?.close();
    return { error: reason instanceof Error && reason.message ? reason.message : unavailableMessage };
  }
}
