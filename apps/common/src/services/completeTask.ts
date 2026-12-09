import type { FetchBaseQueryError } from "@reduxjs/toolkit/query";
import type { BusinessRequest } from "@insurance-poc/utils";
import {
  clearDrsTaskIds,
  getDrsTaskIds,
  getMasterList,
  getSessionUser,
  hasDrsTaskIds,
  isApiFailureBody,
  readApiErrorMessage,
  readApiMessageFromBody,
  toCustomQueryError,
  useMock,
  type MasterListEntry,
} from "@insurance-poc/utils";
import completeTaskMock from "./mock/completeTask.json";

export type CompleteTaskRequestContext = {
  appNo: string;
  userId: string;
  taskId: string;
  instanceId: string;
  decision: string;
  remarks: string;
};

export type CompleteTaskRequestBody = {
  requestContext: CompleteTaskRequestContext;
};

export type CompleteTaskInput = {
  appNo: string;
  decision: string;
  remarks: string;
};

/** `misc` master row `type` for inbox MMT / TPA complete-task (decision = row `code`). */
export const MMT_CLOSE_TASK_MISC_TYPE = "CLOSE_TASK";

function isActiveMasterEntry(entry: MasterListEntry): boolean {
  const active = entry.isActive;
  if (typeof active === "string" && active.trim().toUpperCase() === "N") {
    return false;
  }
  return true;
}

/** Decision code from `misc` + `CLOSE_TASK` for grievance save / TPA realign complete-task. */
export function resolveMmtCloseTaskDecisionCode(): string | { error: string } {
  let closeTaskRows = getMasterList("misc", MMT_CLOSE_TASK_MISC_TYPE).filter(isActiveMasterEntry);
  if (closeTaskRows.length === 0) {
    closeTaskRows = getMasterList("misc").filter((entry) => {
      if (!isActiveMasterEntry(entry)) return false;
      const rowType = typeof entry.type === "string" ? entry.type.trim().toUpperCase() : "";
      if (rowType === MMT_CLOSE_TASK_MISC_TYPE) return true;
      return String(entry.code ?? "").trim().toUpperCase() === "CLS_TASK";
    });
  }
  const code =
    closeTaskRows
      .map((entry) => {
        const fromCode = String(entry.code ?? "").trim();
        if (fromCode.length > 0) return fromCode;
        if (typeof entry.value === "string") {
          const fromValue = entry.value.trim();
          if (fromValue.length > 0) return fromValue;
        }
        return "";
      })
      .find((value) => value.length > 0) ?? "";

  if (code.length === 0) {
    console.warn("[complete-task] CLOSE_TASK master lookup failed", {
      miscCount: getMasterList("misc").length,
      filteredCount: getMasterList("misc", MMT_CLOSE_TASK_MISC_TYPE).length,
      masterType: "misc",
      type: MMT_CLOSE_TASK_MISC_TYPE,
    });
    return {
      error: "Close task decision is not available. Refresh master data and try again.",
    };
  }

  return code;
}

export type CompleteTaskMutationTrigger = (
  input: CompleteTaskInput,
) => { unwrap: () => Promise<CompleteTaskResult> };

export type CompleteInboxTaskOutcome =
  | { ok: true; message: string }
  | { ok: false; message: string };

/** Complete-task after save using `misc` / `CLOSE_TASK` decision code (CMO / MMT inbox flows). */
export async function completeInboxTaskWithCloseDecision(
  applicationNo: string,
  completeTask: CompleteTaskMutationTrigger,
): Promise<CompleteInboxTaskOutcome> {
  const closeTaskDecision = resolveMmtCloseTaskDecisionCode();
  if (typeof closeTaskDecision !== "string") {
    return { ok: false, message: closeTaskDecision.error };
  }
  const completeInput: CompleteTaskInput = {
    appNo: applicationNo,
    decision: closeTaskDecision,
    remarks: "",
  };
  const resolved = resolveCompleteTaskContext(completeInput);
  console.log("[complete-task] misc/CLOSE_TASK decision code:", closeTaskDecision);
  console.log("[complete-task] complete-task input:", completeInput);
  if ("error" in resolved) {
    console.warn("[complete-task] complete-task skipped:", resolved.error);
    return { ok: false, message: resolved.error };
  }
  console.log("[complete-task] POST body:", buildCompleteTaskRequestBody(resolved));
  try {
    const result = await completeTask(completeInput).unwrap();
    clearDrsTaskIds();
    const message = (result.message ?? "").trim();
    return {
      ok: true,
      message: message.length > 0 ? message : "Task completed successfully.",
    };
  } catch (error: unknown) {
    return { ok: false, message: readApiErrorMessage(error, "Unable to complete the task.") };
  }
}

export type CompleteTaskResult = {
  message: string;
};

export type CompleteTaskBaseQuery = (
  args: string | BusinessRequest,
) => Promise<{ data: unknown } | { error: FetchBaseQueryError }>;

function customError(message: string): FetchBaseQueryError {
  return { status: "CUSTOM_ERROR", error: message };
}

export function buildCompleteTaskRequestBody(
  context: CompleteTaskRequestContext,
): CompleteTaskRequestBody {
  return { requestContext: context };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readCompleteTaskSuccessMessage(value: unknown): string {
  const message = readApiMessageFromBody(value);
  if (message.length > 0) return message;
  if (isRecord(value) && isRecord(value.data)) {
    return readApiMessageFromBody(value.data);
  }
  return "";
}

export function resolveCompleteTaskContext(
  input: CompleteTaskInput,
): CompleteTaskRequestContext | { error: string } {
  const appNo = input.appNo.trim();
  if (appNo.length === 0) {
    return { error: "Application number is required to complete the task." };
  }
  const userId = getSessionUser()?.username?.trim() ?? "";
  if (userId.length === 0) {
    return { error: "Sign in before completing the task." };
  }
  if (!hasDrsTaskIds()) {
    return { error: "Task details are missing. Open the case from the inbox and try again." };
  }
  const { taskId, instanceId } = getDrsTaskIds();
  const decision = input.decision.trim();
  const remarks = input.remarks.trim();
  if (decision.length === 0) {
    return { error: "Select a decision before submitting." };
  }
  return {
    appNo,
    userId,
    taskId,
    instanceId,
    decision,
    remarks,
  };
}

export async function mutateCompleteTask(
  baseQuery: CompleteTaskBaseQuery,
  completeTaskUrl: string,
  input: CompleteTaskInput,
): Promise<{ data: CompleteTaskResult } | { error: FetchBaseQueryError }> {
  const resolved = resolveCompleteTaskContext(input);
  if ("error" in resolved) {
    return { error: customError(resolved.error) };
  }

  if (useMock) {
    return { data: { message: completeTaskMock.success.message } };
  }

  if (completeTaskUrl.length === 0) {
    return { error: customError("Complete task API is not configured.") };
  }

  const requestBody = buildCompleteTaskRequestBody(resolved);
  console.log("[complete-task] HTTP POST body:", requestBody);

  const result = await baseQuery({
    url: completeTaskUrl,
    method: "POST",
    body: requestBody,
    headers: { accept: "*/*", "Content-Type": "application/json" },
    encryptRequest: false,
    decryptResponse: false,
  });

  if ("error" in result) {
    return { error: toCustomQueryError(result.error) };
  }

  if (isApiFailureBody(result.data)) {
    return { error: customError(readApiErrorMessage(result.data)) };
  }

  const successMessage = readCompleteTaskSuccessMessage(result.data);
  return { data: { message: successMessage.length > 0 ? successMessage : "Task completed successfully." } };
}
