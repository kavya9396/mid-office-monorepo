import { applyBusinessApiAuthHeaders, useMock, userUrls } from "@insurance-poc/utils";
import { mockUserLookupData } from "./mock/userLookup.mock";

/** One role from `availableAssignmentGroup` / `selectedAssignmentGroup`. */
export interface UserRole {
  processApp: string;
  parentKey: string;
  parentValue: string;
  childKey: string;
  childValue: string;
}

export interface UserKeyValue {
  key: string;
  value: string;
}

/** One row of `allocationGroupTable.allocationGroup`. `id` is the group id, so rows of one group share it. */
export interface UserAllocationGroup {
  id: string;
  groupCode: string;
  groupName: string;
  minTsa: number | null;
  maxTsa: number | null;
  nonMedical: string;
  medical: string;
  risk: string;
  taskPriority: string;
  medicalDecision: string;
  financialDecision: string;
  breOverallDecision: string;
  isAccess: boolean;
}

/** Everything the User Management screen needs from GET `VITE_USER_DETAILS_API`/{ntid}. */
export interface UserLookup {
  ntid: string;
  fullName: string;
  emailId: string;
  empCode: string;
  department: string;
  title: string;
  location: string;
  officeAddress: string;
  accountExpiry: string;
  ticketId: string;
  lastLogin: string;
  active: boolean;
  mobileNumber?: string;
  /** Roles the user can still be given plus the ones already given. */
  availableRoles: UserRole[];
  selectedRoles: UserRole[];
  medicalAuthorityGroups: UserKeyValue[];
  nonMedicalAuthorityGroups: UserKeyValue[];
  selectedMedicalAuth: string;
  selectedNonMedicalAuth: string;
  allocationGroups: UserAllocationGroup[];
}

export type UserLookupOutcome = { ok: true; data: UserLookup } | { ok: false; message: string };

const FALLBACK_ERROR = "Unable to fetch user.";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function readNumber(value: unknown): number | null {
  return typeof value === "number" ? value : null;
}

function readId(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return "";
}

function stripTrailingSlashes(url: string): string {
  let clean = url;
  while (clean.endsWith("/")) {
    clean = clean.slice(0, -1);
  }
  return clean;
}

function readList(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
const DATE_TIME_FORMAT = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

/** `2027-01-29` -> `29 Jan 2027`. Unparseable or empty values are returned as received. */
function formatDate(value: string): string {
  const date = new Date(value);
  return value.length > 0 && !Number.isNaN(date.getTime()) ? DATE_FORMAT.format(date) : value;
}

/** `2026-12-15T10:41:42.512859` -> `15 Dec 2026, 10:41 am`. Unparseable or empty values are returned as received. */
function formatDateTime(value: string): string {
  const date = new Date(value.replace(/(\.\d{3})\d+/, "$1"));
  return value.length > 0 && !Number.isNaN(date.getTime()) ? DATE_TIME_FORMAT.format(date) : value;
}

function toRole(item: Record<string, unknown>): UserRole {
  return {
    processApp: readText(item.processApp),
    parentKey: readText(item.parentKey),
    parentValue: readText(item.parentValue),
    childKey: readText(item.childKey),
    childValue: readText(item.childValue),
  };
}

function toKeyValue(item: Record<string, unknown>): UserKeyValue {
  return { key: readText(item.key), value: readText(item.value) };
}

function toAllocationGroup(item: Record<string, unknown>): UserAllocationGroup {
  return {
    id: readId(item.groupId),
    groupCode: readText(item.groupCode),
    groupName: readText(item.groupName),
    minTsa: readNumber(item.minTsa),
    maxTsa: readNumber(item.maxTsa),
    nonMedical: readText(item.nonMedical),
    medical: readText(item.medical),
    risk: readText(item.risk),
    taskPriority: readText(item.taskPriority),
    medicalDecision: readText(item.medicalDecision),
    financialDecision: readText(item.financialDecision),
    breOverallDecision: readText(item.breOverallDecision),
    isAccess: item.isAccess === true,
  };
}

function toUserLookup(data: Record<string, unknown>): UserLookup {
  const table = isRecord(data.allocationGroupTable) ? data.allocationGroupTable : {};
  return {
    ntid: readText(data.ntid),
    fullName: readText(data.fullName),
    emailId: readText(data.emailId),
    empCode: readText(data.empCode),
    department: readText(data.department),
    title: readText(data.title),
    location: readText(data.location),
    officeAddress: readText(data.officeAddress),
    accountExpiry: formatDate(readText(data.accountExpiry)),
    ticketId: readText(data.ticketId),
    lastLogin: formatDateTime(readText(data.lastLogin)),
    active: data.active === true,
    mobileNumber: readText(data.mobileNumber || data.mobile || data.contactNumber),
    availableRoles: readList(data.availableAssignmentGroup).map(toRole),
    selectedRoles: readList(data.selectedAssignmentGroup).map(toRole),
    medicalAuthorityGroups: readList(data.medicalAuthorityGroups).map(toKeyValue),
    nonMedicalAuthorityGroups: readList(data.nonMedicalAuthorityGroups).map(toKeyValue),
    selectedMedicalAuth: readText(data.selectMedicalAuth),
    selectedNonMedicalAuth: readText(data.selectNonMedicalAuth),
    allocationGroups: readList(table.allocationGroup).map(toAllocationGroup),
  };
}

/**
 * Fetches one user with the role, authority-group and allocation-group data in a single call.
 * Success is `response_code === 200` with `error === false`; otherwise the API `message` is returned
 * (for example "user not found" on 404).
 */
export async function fetchUserByNtid(ntid: string): Promise<UserLookupOutcome> {
  if (useMock) return { ok: true, data: toUserLookup(mockUserLookupData(ntid)) };

  const baseUrl = userUrls.userDetails;
  if (baseUrl.length === 0) return { ok: false, message: "VITE_USER_DETAILS_API is not configured." };

  try {
    const headers = new Headers();
        headers.set("Accept", "application/json");
        headers.set("Content-Type", "application/json");
        applyBusinessApiAuthHeaders(headers);
    const response = await fetch(`${stripTrailingSlashes(baseUrl)}/${encodeURIComponent(ntid)}`, {
      method: "GET",
      headers,
    });
    const payload: unknown = await response.json().catch(() => null);
    if (!isRecord(payload)) {
      return { ok: false, message: response.ok ? FALLBACK_ERROR : `${FALLBACK_ERROR} (${response.status})` };
    }

    if (payload.response_code !== 200 || payload.error === true || !isRecord(payload.data)) {
      return { ok: false, message: readText(payload.message) || FALLBACK_ERROR };
    }
    return { ok: true, data: toUserLookup(payload.data) };
  } catch (reason: unknown) {
    return { ok: false, message: reason instanceof Error ? reason.message : FALLBACK_ERROR };
  }
}
