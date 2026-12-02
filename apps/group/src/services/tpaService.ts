import { mapTpaCaseDetailsPayload, type MedicalTpaDrsRecord, type MedicalTpaSubmitPayload } from "@insurance-poc/common/tpa";
import {
  applyBusinessApiAuthHeaders,
  getToken,
  isApiFailureBody,
  readApiErrorMessage as readFailureMessage,
  tpaCaseDetailsUrls,
  useMock,
} from "@insurance-poc/utils";
import tpaCaseDetailsMock from "../../../../mock/drs/tpa-case-details-fetch.json";

const tpaApi = {
  submit:
    import.meta.env.VITE_GROUP_MEDICAL_TPA_SUBMIT_URL ??
    import.meta.env.VITE_MEDICAL_TPA_SUBMIT_URL ??
    "",
};

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function readJsonBody(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/** POST `{ applicationNumber }` only. Inbox claim already ran before this screen opens. */
async function callTpaCaseDetailsApi(
  applicationNumber: string,
): Promise<MedicalTpaDrsRecord | null> {
  const url = tpaCaseDetailsUrls.fetch;
  if (url.length === 0) {
    throw new Error(
      "TPA case details API is not configured. Set VITE_TPA_CASE_DETAILS_FETCH_API or use mock mode.",
    );
  }

  const headers = new Headers({
    accept: "*/*",
    "Content-Type": "application/json",
  });
  applyBusinessApiAuthHeaders(headers);
  const loginToken = getToken()?.trim() ?? "";
  if (loginToken.length > 0) {
    headers.set(
      "Authorization",
      loginToken.startsWith("Bearer ") ? loginToken : `Bearer ${loginToken}`,
    );
  }

  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({ applicationNumber }),
  });
  const body = await readJsonBody(response);
  if (!response.ok || isApiFailureBody(body)) {
    throw new Error(
      readFailureMessage(body, `TPA details request failed (${response.status}).`),
    );
  }
  return mapTpaCaseDetailsPayload(body, applicationNumber);
}

export async function fetchMedicalTpaDrs(
  applicationNo: string,
): Promise<MedicalTpaDrsRecord | null> {
  if (!useMock) {
    return callTpaCaseDetailsApi(applicationNo);
  }

  await wait(250);
  const record = mapTpaCaseDetailsPayload(tpaCaseDetailsMock, applicationNo);
  if (!record) return null;

  return {
    ...record,
    applicationNo,
    details: { ...record.details, Application_no: applicationNo },
  };
}

export type MedicalTpaSubmitResult = {
  message: string;
  redirectToInbox: boolean;
};

const DEFAULT_SUBMIT_SUCCESS =
  "Service provider details submitted successfully.";

function readResponseMessage(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") {
    return undefined;
  }
  const record = payload as Record<string, unknown>;
  for (const key of ["message", "successMessage", "statusMessage"] as const) {
    const value = record[key];
    if (typeof value === "string" && value.trim().length > 0) {
      return value.trim();
    }
  }
  const errorValue = record.error;
  if (typeof errorValue === "string" && errorValue.trim().length > 0) {
    return errorValue.trim();
  }
  if (
    errorValue &&
    typeof errorValue === "object" &&
    typeof (errorValue as Record<string, unknown>).message === "string"
  ) {
    const nested = (errorValue as Record<string, unknown>).message as string;
    if (nested.trim().length > 0) {
      return nested.trim();
    }
  }
  return undefined;
}

async function readApiErrorMessage(response: Response): Promise<string> {
  try {
    const payload = await response.json();
    const fromBody = readResponseMessage(payload);
    if (fromBody) {
      return fromBody;
    }
  } catch {
    // ignore non-JSON error bodies
  }
  return `Medical TPA submit failed (${response.status}).`;
}

export async function submitMedicalTpaServiceProvider(
  payload: MedicalTpaSubmitPayload,
): Promise<MedicalTpaSubmitResult> {
  if (useMock) {
    await wait(200);
    return {
      message: DEFAULT_SUBMIT_SUCCESS,
      redirectToInbox: false,
    };
  }

  const baseUrl = tpaApi.submit;
  if (!baseUrl) {
    throw new Error(
      "Medical TPA submit API URL is not configured. Set VITE_GROUP_MEDICAL_TPA_SUBMIT_URL (or VITE_MEDICAL_TPA_SUBMIT_URL) or use mock mode.",
    );
  }

  const response = await fetch(baseUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", accept: "*/*" },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(await readApiErrorMessage(response));
  }

  let message = DEFAULT_SUBMIT_SUCCESS;
  try {
    const payloadJson: unknown = await response.json();
    message = readResponseMessage(payloadJson) ?? DEFAULT_SUBMIT_SUCCESS;
  } catch {
    // empty or non-JSON success body
  }

  return { message, redirectToInbox: true };
}
