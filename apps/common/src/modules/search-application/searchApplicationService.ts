import type { BaseQueryApi } from "@reduxjs/toolkit/query";
import {
  absoluteApiBaseUrl,
  createBusinessBaseQuery,
  getDrsRoleType,
  isApiFailureBody,
  memberPhotoToDataUrl,
  readApiErrorMessage,
  searchApplicationUrls,
  useMock,
} from "@insurance-poc/utils";
import searchApplicationMock from "../../../../../mock/drs/search-application.json";
import type { RiskCardData, RiskCardField } from "../../components/RiskCards";
import {
  normalizeRequirementStatus,
  requirementStatusOrder,
  type RequirementItem,
} from "../../components/Requirement Mgmt/RequirementMgmt";
import type { BannerRowDetail } from "../../components/Header/ApplicantBanner";
import type { ComparisonRow } from "../../components/DecisionBar";
import {
  mapSearchApplicationQuickLinks,
  type SearchApplicationQuickLinks,
} from "./searchApplicationQuickLinks";
import { mapSearchApplicationBreDetail } from "./breFormat";
import {
  mapPreIssuanceRequestsSection,
  type SearchApplicationPreIssuanceRequests,
} from "./mapPreIssuanceRequests";
import {
  mapSearchApplicationDialogSections,
  mapSearchApplicationSdtRow,
  type SearchApplicationDialogSections,
} from "./mapDialogSections";
import type { SdtDecisionRowData } from "../../components/SdtDecisionRow";

export interface SearchApplicationRecord {
  applicationNo: string;
  applicantName: string;
  applicationLabel: string;
  /** Primary member `photo` as a display URL; `null` when absent. */
  photoUrl: string | null;
  partyId: string;
  caseType: string;
  rowDetails: BannerRowDetail[];
  riskCards: RiskCardData[];
  breData: {
    breCode: string;
    initialDiscrepancy: string[];
    finalDiscrepancy: string[];
    statusChips: Array<{ label: string; count: number }>;
    detailHeaders: { label: string; initial: string; final: string };
    detailRows: ComparisonRow[];
  };
  sdtRow: SdtDecisionRowData;
  sections: SearchApplicationDialogSections;
  uwData: {
    decisionLabel: string;
    decisionCode: string;
    remarks: string;
    outlier: string;
    smokerStatus: string;
    breOverallDecision: string;
    breOverallRemarks: string;
  };
  requirements: RequirementItem[];
  quickLinks: SearchApplicationQuickLinks;
  /** Present only when the DRS section has at least one request row. */
  preIssuanceRequests?: SearchApplicationPreIssuanceRequests;
  /** `pendingStatus` section: where the case is currently pending (e.g. "Pending with NML"). */
  pendingStatus: { title: string; items: string[] };
  /** Present only when `membersDetails` has more than one member: one full record per member (tab). */
  memberRecords?: Array<{ id: string; label: string; record: SearchApplicationRecord }>;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function recordOf(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function recordList(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function str(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") return String(value);
  return "";
}

function fieldValue(fields: unknown, label: string): string {
  if (!Array.isArray(fields)) return "";
  const match = fields.find(
    (f) => isRecord(f) && (str(f.label).toLowerCase() === label.toLowerCase() || str(f.name).toLowerCase() === label.toLowerCase()),
  );
  return match && isRecord(match) ? str(match.value) : "";
}

/**
 * Banner rows (same shape as GUW): id 0 = member line, 1 = product, 2 = riders, 3 = sum at risk.
 * Some payloads send Name / App No. as their own row and the member fields as the next row; fold that
 * into row 0 and renumber the rest so the banner options (value-only member line, bold product line) line up.
 */
function foldMemberRow(rows: BannerRowDetail[]): BannerRowDetail[] {
  const hasField = (row: BannerRowDetail | undefined, name: string) =>
    row?.fields.some((f) => f.name === name) ?? false;
  const [first, second, ...rest] = rows;
  if (!first || !second || !hasField(first, "Name") || hasField(first, "Member") || !hasField(second, "Member")) {
    return rows;
  }
  return [{ ...first, fields: [...first.fields, ...second.fields] }, ...rest].map((row, index) => ({
    ...row,
    id: index,
  }));
}

function mapRowDetails(raw: unknown): BannerRowDetail[] {
  if (!Array.isArray(raw)) return [];
  return foldMemberRow(raw.map((item, index) => {
    const rec = recordOf(item);
    const fields = Array.isArray(rec.fields)
      ? rec.fields.filter(isRecord).map((f) => ({
          name: str(f.name || f.label),
          value: str(f.value),
        }))
      : [];
    return {
      id: typeof rec.id === "number" || typeof rec.id === "string" ? rec.id : index,
      fields,
    };
  }));
}

// Risk cards are mapped exactly as on the CUW DRS (retail `drsService.mapCard`).
const CARD_TONES: Record<string, RiskCardData["tone"]> = {
  FINANCIAL: "danger",
  MEDICAL: "success",
  RISK_PARAMETERS: "danger",
};
// Only Financial / Medical show the "View …" pill (Risk Parameters has the arrow only).
const CARD_VIEW_LABELS: Record<string, string> = {
  FINANCIAL: "View Financial",
  MEDICAL: "View Medical",
};
/** Attributes shown on the card face; the rest appear only in the details dialog. */
const CARD_SUMMARY_FIELDS: Record<string, string[]> = {
  FINANCIAL: [
    "BRE Financial decision",
    "Financial Eligibility",
    "Derived Income",
    "BIU Financial status (Match/Mismatch)",
  ],
  MEDICAL: [
    "BRE Physical Medical Decision",
    "MunichRe Medical decision",
    "BIU Medical status (Match/Mismatch)",
  ],
  RISK_PARAMETERS: [
    "PEP Question Response (LA)",
    "FATF/OFAC Country Login",
    "Health Question Positive",
  ],
};
const CARD_SUMMARY_FALLBACK_COUNT = 3;
const RISK_PARAMETERS_TYPE = "RISK_PARAMETERS";
const NO_ADVERSE_PARAMETERS_MESSAGE = "No adverse parameters are there";

/** "Y" / "Yes" (case-insensitive) answers are the only ones shown on the Risk Parameters card face. */
function isYesAnswer(field: RiskCardField): boolean {
  const answer = field.value.trim().toLowerCase();
  return answer === "y" || answer === "yes";
}

function mapCardFields(arr: unknown): RiskCardField[] {
  return recordList(arr).map((a) => ({ name: str(a.name), value: str(a.value) }));
}

function mapRiskCard(raw: unknown): RiskCardData | null {
  if (!isRecord(raw)) return null;
  const type = str(raw.type);
  const title = str(raw.label) || type;
  const expanded = mapCardFields(raw.expandedAttributes);
  const explicit = mapCardFields(raw.attributes);
  const summaryNames = CARD_SUMMARY_FIELDS[type];
  const isRiskParameters = type === RISK_PARAMETERS_TYPE;
  let fields: RiskCardField[];
  if (isRiskParameters) {
    fields = (expanded.length > 0 ? expanded : explicit).filter(isYesAnswer);
  } else if (explicit.length > 0) {
    fields = explicit;
  } else if (summaryNames) {
    fields = summaryNames
      .map((name) => expanded.find((f) => f.name === name))
      .filter((f): f is RiskCardField => f !== undefined);
  } else {
    fields = expanded.slice(0, CARD_SUMMARY_FALLBACK_COUNT);
  }

  // Remark attributes can be long, so the dialog shows them as standalone rows below the grid.
  const isRemark = (f: RiskCardField) => /remark/i.test(f.name);
  const remarks = expanded.filter(isRemark);

  return {
    id: type,
    title,
    tone: isRiskParameters ? (fields.length > 0 ? "danger" : "success") : (CARD_TONES[type] ?? "success"),
    viewLabel: CARD_VIEW_LABELS[type],
    fields,
    ...(isRiskParameters ? { emptyMessage: NO_ADVERSE_PARAMETERS_MESSAGE } : {}),
    details:
      expanded.length > 0
        ? {
            title: `${title} Details`,
            fields: expanded.filter((f) => !isRemark(f)),
            ...(remarks.length > 0 ? { remarks } : {}),
          }
        : undefined,
  };
}

/** "All" plus one chip per status present in the requirements, in the shared status order. */
function buildStatusChips(requirements: RequirementItem[]): Array<{ label: string; count: number }> {
  const present = Array.from(new Set(requirements.map((req) => req.status).filter(Boolean)));
  const rank = (status: string) => {
    const index = requirementStatusOrder.indexOf(status);
    return index === -1 ? requirementStatusOrder.length : index;
  };
  present.sort((a, b) => rank(a) - rank(b));
  const chips: Array<{ label: string; count: number }> = [];
  if (requirements.length > 0) {
    chips.push({ label: "All", count: requirements.length });
    for (const label of present) {
      const count = requirements.filter((req) => req.status === label).length;
      if (count > 0) {
        chips.push({ label, count });
      }
    }
  }
  return chips;
}

function mapMemberRecord(
  root: Record<string, unknown>,
  members: Record<string, unknown>[],
  memberIndex: number,
  searchedAppNo?: string,
): SearchApplicationRecord {
  const data = members[memberIndex] ?? {};
  const sections = Array.isArray(data.sections) ? data.sections : [];
  const commonSection = Array.isArray(root.commonSection) ? root.commonSection : [];

  const applicationNo = searchedAppNo?.trim() || str(root.applicationNo);

  // Banner Rows
  const rowDetails = mapRowDetails(data.rowDetails);

  const applicantName = fieldValue(rowDetails[0]?.fields, "Name");

  // Risk Cards
  const riskCards: RiskCardData[] = recordList(data.cardDetails)
    .map(mapRiskCard)
    .filter((c): c is RiskCardData => c !== null);

  // BRE Decision
  const breSection = commonSection.find((s) => isRecord(s) && str(s.name) === "latestBreDecision");
  const breValue = isRecord(breSection?.value) ? breSection.value : {};
  const breCode = str(breValue.code);
  const breRows = recordList(breValue.rows).map((r) => ({
    id: str(r.id),
    label: str(r.label),
    initial: str(r.initial),
    final: str(r.final),
  }));
  const { detailHeaders, detailRows } = mapSearchApplicationBreDetail(breValue);

  const splitDiscrepancies = (value?: string): string[] => {
    if (!value) return [];
    return value
      .split("#")
      .map((token) => token.trim())
      .filter((token) => token !== "" && token !== "-");
  };

  const discrepancyRow = breRows.find(
    (r) => r.id === "discrepancy" || r.label.toLowerCase().includes("discrepancy"),
  );
  const initialDiscrepancies = splitDiscrepancies(discrepancyRow?.initial);
  const finalDiscrepancies = splitDiscrepancies(discrepancyRow?.final);

  // Same fallback as the discrepancy row: the API row id may differ, the label is what View Detail shows.
  const decisionRow =
    breRows.find((r) => r.id === "decision") ??
    breRows.find((r) => r.label.toLowerCase() === "bre decision");
  const finalDecision = str(decisionRow?.final) || str(decisionRow?.initial) || breCode;

  // Requirements
  const reqSection = commonSection.find((s) => isRecord(s) && str(s.name) === "requirementManagement");
  const reqValue = isRecord(reqSection?.value) ? reqSection.value : {};
  const rawReqList = [reqSection?.rows, reqValue.rows, reqSection?.value].find(Array.isArray) ?? [];

  // Skip placeholder rows whose requirement keys are all blank, so they are not counted or listed.
  const hasRequirementData = (r: Record<string, unknown>): boolean =>
    Object.values(r).some((v) => (typeof v === "string" ? v.trim() !== "" : v != null));

  const requirements: RequirementItem[] = recordList(rawReqList).filter(hasRequirementData).map((r, index) => ({
    id: str(r.id) || str(r.requirementId) || String(index + 1),
    status: normalizeRequirementStatus(str(r.status || r.requirementStatus)),
    ocrStatus: str(r.ocrStatus),
    team: str(r.team),
    profile: str(r.profile || r.memberType),
    category: str(r.category),
    subCategory: str(r.subCategory),
    document: str(r.document || r.documentName),
    reason: str(r.reason),
    fupCode: str(r.fupCode),
    extraRemarks: str(r.extraRemarks),
    description: str(r.description),
    requirementPoolType: str(r.requirementPoolType) || undefined,
    requirementId: typeof r.requirementId === "number" ? r.requirementId : undefined,
    partyId: str(r.partyId) || undefined,
    memberType: str(r.memberType) || undefined,
  }));

  const statusChips = buildStatusChips(requirements);

  const dialogSections = mapSearchApplicationDialogSections(sections);
  const sdtRow = mapSearchApplicationSdtRow(sections, dialogSections);

  // Subsections for Quick Links (applicantProfile, previousPolicies, openOtherTasks, riskDetails, auditTrail)
  const subSections = recordList(data.subSections);
  const applicantProfile = recordOf(subSections.find((s) => s.name === "applicantProfile")?.value);

  // UW Decision Summary (Prototype Case UW Decision)
  const caseUwSection = sections.find((s) => isRecord(s) && str(s.name) === "caseUwDecision");
  const caseUwFields = recordOf(caseUwSection?.value).fields;
  const decisionLabel = fieldValue(caseUwFields, "Case UW Decision") || fieldValue(caseUwFields, "Decision");
  const remarks = fieldValue(caseUwFields, "Case UW Remarks") || fieldValue(caseUwFields, "Remarks");

  // Pool DRS shape: `data.membersDetails[].sections[]` where `name` is `preIssuanceRequests`.
  const preIssuanceSection = sections.find(
    (section) => isRecord(section) && str(section.name) === "preIssuanceRequests",
  );
  const preIssuanceRequests = mapPreIssuanceRequestsSection(
    isRecord(preIssuanceSection) ? preIssuanceSection.value : undefined,
    isRecord(preIssuanceSection) ? str(preIssuanceSection.label) : "",
  );

  const pendingSection = recordOf(
    [...sections, ...recordList(data.subSections)].find((s) => isRecord(s) && str(s.name) === "pendingStatus"),
  );
  const pendingStatus = {
    title: str(pendingSection.label),
    items: Array.isArray(pendingSection.value) ? pendingSection.value.map(str).filter(Boolean) : [],
  };

  return {
    applicationNo,
    applicantName,
    applicationLabel: `App No. - ${applicationNo}`,
    photoUrl: memberPhotoToDataUrl(data.photo),
    partyId: str(applicantProfile.partyId),
    caseType: str(root.caseType),
    rowDetails,
    riskCards,
    breData: {
      breCode: finalDecision,
      initialDiscrepancy: initialDiscrepancies,
      finalDiscrepancy: finalDiscrepancies,
      statusChips,
      detailHeaders,
      detailRows,
    },
    sdtRow,
    sections: dialogSections,
    uwData: {
      decisionLabel,
      decisionCode: fieldValue(caseUwFields, "Decision Code"),
      remarks,
      outlier: fieldValue(caseUwFields, "Outlier") || fieldValue(caseUwFields, "Outliers"),
      smokerStatus: fieldValue(caseUwFields, "Smoker Status"),
      breOverallDecision: fieldValue(caseUwFields, "BRE Overall Decision"),
      breOverallRemarks: fieldValue(caseUwFields, "BRE Overall Remarks"),
    },
    requirements,
    quickLinks: mapSearchApplicationQuickLinks(data),
    ...(preIssuanceRequests ? { preIssuanceRequests } : {}),
    pendingStatus,
  };
}

export function mapSearchApplicationDrs(
  payload: unknown,
  searchedAppNo?: string,
): SearchApplicationRecord {
  const root = isRecord(payload) && isRecord(payload.data) ? payload.data : recordOf(payload);
  const members = recordList(root.membersDetails);
  const base = mapMemberRecord(root, members, 0, searchedAppNo);
  if (members.length <= 1) return base;
  return {
    ...base,
    memberRecords: members.map((member, index) => ({
      id: String(index),
      label: fieldValue(mapRowDetails(member.rowDetails)[0]?.fields, "Member") || `Member ${index + 1}`,
      record: mapMemberRecord(root, members, index, searchedAppNo),
    })),
  };
}

export interface SearchApplicationApiResponse {
  success: boolean;
  data: SearchApplicationRecord;
}

const searchApplicationBaseQuery = createBusinessBaseQuery(absoluteApiBaseUrl);

function createBaseQueryApi(endpoint: string): BaseQueryApi {
  return {
    signal: new AbortController().signal,
    abort: () => {},
    dispatch: () => ({ type: "" }),
    getState: () => ({}),
    extra: undefined,
    endpoint,
    type: "query",
  };
}

function resolveSearchApplicationUrl(): string {
  const endpoint = searchApplicationUrls.fetch;
  if (!endpoint) return "";
  return endpoint.startsWith("http://") || endpoint.startsWith("https://")
    ? endpoint
    : `${absoluteApiBaseUrl}${endpoint}`;
}

/** Request payload of the Search Application API. */
export interface SearchApplicationRequest {
  applicationNo: string;
  roleType: string;
}

/**
 * Calls the Search Application API (request is `{ applicationNo, roleType }`) via `createBusinessBaseQuery`.
 * `roleType` defaults to the role type of the current DRS task context.
 * Throws with a user-readable message on failure.
 */
export async function searchApplicationApi(
  applicationNo: string,
  roleType: string = getDrsRoleType(),
): Promise<SearchApplicationApiResponse> {
  const appNo = applicationNo.trim();
  const requestBody: SearchApplicationRequest = { applicationNo: appNo, roleType: roleType.trim() };
  if (useMock) {
    await wait(300);
    return { success: true, data: mapSearchApplicationDrs(searchApplicationMock, appNo) };
  }

  const url = resolveSearchApplicationUrl();
  if (!url) throw new Error("Search application API not found.");

  const result = await searchApplicationBaseQuery(
    {
      url,
      method: "POST",
      body: requestBody,
      headers: { Accept: "*/*", "Content-Type": "application/json" },
      decryptResponse: false,
    },
    createBaseQueryApi("searchApplication"),
    {},
  );

  if (result.error) {
    const status = typeof result.error.status === "number" ? ` (${result.error.status})` : "";
    throw new Error(readApiErrorMessage(result.error, `Search application request failed${status}.`));
  }
  const payload = result.data;
  if (isApiFailureBody(payload)) {
    throw new Error(readApiErrorMessage(payload, "Search application request failed."));
  }
  return { success: true, data: mapSearchApplicationDrs(payload, appNo) };
}

/** Record fetched by the dialog's Search click; the DRS page reuses it once so the API is not called twice. */
let prefetched: { applicationNo: string; record: SearchApplicationRecord } | null = null;

export async function searchApplicationAndCache(
  applicationNo: string,
): Promise<SearchApplicationRecord> {
  const response = await searchApplicationApi(applicationNo);
  prefetched = { applicationNo: applicationNo.trim(), record: response.data };
  return response.data;
}

/** Last record shown on the Search Application DRS; the Quick Link pages reuse it instead of calling the API again. */
let lastRecord: SearchApplicationRecord | null = null;

export async function fetchSearchApplicationDrs(
  applicationNo: string,
): Promise<SearchApplicationRecord | null> {
  const appNo = applicationNo?.trim() ?? "";
  if (appNo.length === 0) {
    return null;
  }
  if (prefetched?.applicationNo === appNo) {
    const { record } = prefetched;
    prefetched = null;
    lastRecord = record;
    return record;
  }
  try {
    lastRecord = (await searchApplicationApi(appNo)).data;
    return lastRecord;
  } catch {
    return null;
  }
}

/** Record for the Quick Link pages: the one the DRS just showed, otherwise a fresh fetch. */
export async function loadSearchApplicationRecord(
  applicationNo: string,
): Promise<SearchApplicationRecord | null> {
  const appNo = applicationNo?.trim() ?? "";
  if (lastRecord?.applicationNo === appNo) return lastRecord;
  return fetchSearchApplicationDrs(appNo);
}
