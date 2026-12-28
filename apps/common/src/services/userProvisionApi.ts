import { applyBusinessApiAuthHeaders, useMock, userUrls } from "@insurance-poc/utils";
import { mockUserProvision } from "./mock/userProvision.mock";

export interface UserProvisionKeyValue {
  key: string;
  value: string;
}

/** Request body of POST `VITE_USER_PROVISION_API` (/v1/users/ldap/provision). */
export interface UserProvisionRequest {
  ntid: string;
  emailId: string;
  fullName: string;
  empCode: string;
  department: string;
  title: string;
  location: string;
  officeAddress: string;
  accountExpiry: string;
  mobileNumber?: string;
  processApp: string;
  roles: string[];
  active: boolean;
  medicalAuthorityGroup: UserProvisionKeyValue;
  nonMedicalAuthorityGroup: UserProvisionKeyValue;
  allocationGroups: UserProvisionKeyValue[];
}

/** `data` of a successful user-provision response. */
export interface UserProvisionResult {
  ntid: string;
  ldapUser?: string;
  groupIds?: number[];
  groupNames?: string[];
  medicalAuthorityGroupId?: number;
  medicalAuthorityGroupName?: string;
  nonMedicalAuthorityGroupId?: number;
  nonMedicalAuthorityGroupName?: string;
  allocationGroupIds?: number[];
  allocationGroupNames?: string[];
  groups?: UserProvisionKeyValue[];
  allocationGroups?: UserProvisionKeyValue[];
  availableAllocationGroups?: UserProvisionKeyValue[];
  bpmRolesAdded?: string[];
}

export type UserProvisionOutcome =
  | { ok: true; message: string; data: UserProvisionResult }
  | { ok: false; message: string };

const FALLBACK_ERROR = "Unable to save user access.";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function readKey(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return "";
}

function readNumber(value: unknown): number | undefined {
  return typeof value === "number" ? value : undefined;
}

function readNumberList(value: unknown): number[] {
  return Array.isArray(value) ? value.filter((v): v is number => typeof v === "number") : [];
}

function readTextList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

function readKeyValueList(value: unknown): UserProvisionKeyValue[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((item) => ({
    key: readKey(item.key),
    value: readText(item.value),
  }));
}

function toProvisionResult(data: Record<string, unknown>): UserProvisionResult {
  return {
    ntid: readText(data.ntid),
    ldapUser: readText(data.ldapUser),
    groupIds: readNumberList(data.groupIds),
    groupNames: readTextList(data.groupNames),
    medicalAuthorityGroupId: readNumber(data.medicalAuthorityGroupId),
    medicalAuthorityGroupName: readText(data.medicalAuthorityGroupName),
    nonMedicalAuthorityGroupId: readNumber(data.nonMedicalAuthorityGroupId),
    nonMedicalAuthorityGroupName: readText(data.nonMedicalAuthorityGroupName),
    allocationGroupIds: readNumberList(data.allocationGroupIds),
    allocationGroupNames: readTextList(data.allocationGroupNames),
    groups: readKeyValueList(data.groups),
    allocationGroups: readKeyValueList(data.allocationGroups),
    availableAllocationGroups: readKeyValueList(data.availableAllocationGroups),
    bpmRolesAdded: readTextList(data.bpmRolesAdded),
  };
}

/**
 * Saves/provisions user access (LDAP / Non-LDAP user access configuration).
 * Success is `response_code === 200` with `error === false`;
 * any other code returns the API `message` so the screen can display it.
 */
export async function provisionUser(request: UserProvisionRequest): Promise<UserProvisionOutcome> {
  if (useMock) {
    return {
      ok: true,
      message: "User access saved successfully.",
      data: mockUserProvision(request),
    };
  }

  const url = userUrls.userProvision;
  if (url.length === 0) return { ok: false, message: "VITE_USER_PROVISION_API is not configured." };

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
    return { ok: true, message: message || "User access saved successfully.", data: toProvisionResult(payload.data) };
  } catch (reason: unknown) {
    return { ok: false, message: reason instanceof Error ? reason.message : FALLBACK_ERROR };
  }
}
