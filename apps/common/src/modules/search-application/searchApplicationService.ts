import {
  absoluteApiBaseUrl,
  applyBusinessApiAuthHeaders,
  getDrsRoleType,
  isApiFailureBody,
  readApiErrorMessage,
  searchApplicationUrls,
  useMock,
} from "@insurance-poc/utils";
import searchApplicationMock from "../../../../../mock/drs/search-application.json";
import type { RiskCardData, RiskCardField } from "../../components/RiskCards";
import type { RequirementItem } from "../../components/Requirement Mgmt/RequirementMgmt";
import type { BannerRowDetail } from "../../components/Header/ApplicantBanner";
import {
  mapSearchApplicationQuickLinks,
  type SearchApplicationQuickLinks,
} from "./searchApplicationQuickLinks";

export interface SearchApplicationRecord {
  applicationNo: string;
  applicantName: string;
  applicationLabel: string;
  partyId: string;
  caseType: string;
  rowDetails: BannerRowDetail[];
  riskCards: RiskCardData[];
  breData: {
    breCode: string;
    initialDiscrepancy: string[];
    finalDiscrepancy: string[];
    statusChips: Array<{ label: string; count: number }>;
    rows?: Array<{ id: string; label: string; initial: string; final: string }>;
  };
  sdtRow: {
    financialDecision?: string;
    medicalDecision?: string;
    grievanceHistoryCount: number;
    claimAuditCount: number;
    uwGuidelinesCount: number;
    specialRemarksCount: number;
  };
  sections: {
    claimAudit: {
      title: string;
      rows: Array<Record<string, unknown> & { id: string }>;
    };
    specialRemarks: {
      title: string;
      rows: Array<{ id: string; comments: string; updatedDate: string; updatedBy: string }>;
    };
    uwGuidelines: {
      title: string;
      rows: Array<{
        reason: string;
        remark: string;
        systemAction: string;
        justificationReason?: string;
        justificationRemark?: string;
      }>;
    };
    grievanceHistory: {
      title: string;
      columns: string[];
      rows: Array<Record<string, unknown>>;
    };
  };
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
  if (value === undefined || value === null) return "";
  return String(value).trim();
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

const CARD_TONES: Record<string, RiskCardData["tone"]> = {
  FINANCIAL: "danger",
  MEDICAL: "success",
  RISK_PARAMETERS: "danger",
};

const CARD_VIEW_LABELS: Record<string, string> = {
  FINANCIAL: "View Financial",
  MEDICAL: "View Medical",
};

const CARD_SUMMARY_FIELDS: Record<string, string[]> = {
  FINANCIAL: [
    "Financial Decision",
    "BRE Financial decision",
    "Financial Eligibility",
    "Derived Income",
    "Verified Income",
  ],
  MEDICAL: [
    "Physical Medical Decision",
    "BRE Physical Medical Decision",
  ],
  RISK_PARAMETERS: [
    "DRC Response",
    "Criminal Question Response LA",
    "PEP Question Response LA",
    "PEP Question Response (LA)",
  ],
};

const CARD_SUMMARY_FALLBACK_COUNT = 3;

function mapCardFields(arr: unknown): RiskCardField[] {
  return recordList(arr).map((a) => {
    const rawVal = str(a.value);
    return {
      name: str(a.name || a.label),
      value: rawVal || "—",
    };
  });
}

function mapRiskCard(raw: unknown): RiskCardData | null {
  if (!isRecord(raw)) return null;
  const type = str(raw.type).toUpperCase();
  const title = str(raw.label) || type;
  const expanded = mapCardFields(raw.expandedAttributes);
  const explicit = mapCardFields(raw.attributes);
  const summaryNames = CARD_SUMMARY_FIELDS[type];
  const fields =
    summaryNames && summaryNames.length > 0
      ? summaryNames
          .map((name) => {
            const found =
              explicit.find((f) => f.name.toLowerCase() === name.toLowerCase()) ??
              expanded.find((f) => f.name.toLowerCase() === name.toLowerCase());
            return found;
          })
          .filter((f): f is RiskCardField => f !== undefined)
      : explicit.length > 0
        ? explicit.slice(0, CARD_SUMMARY_FALLBACK_COUNT)
        : expanded.slice(0, CARD_SUMMARY_FALLBACK_COUNT);

  return {
    id: type,
    title,
    tone: CARD_TONES[type] ?? "success",
    viewLabel: CARD_VIEW_LABELS[type],
    fields,
    details: expanded.length > 0 ? { title: `${title} Details`, fields: expanded } : undefined,
  };
}

export function mapSearchApplicationDrs(
  payload: unknown,
  searchedAppNo?: string,
): SearchApplicationRecord {
  const root = isRecord(payload) && isRecord(payload.data) ? payload.data : recordOf(payload);
  const members = recordList(root.membersDetails);
  const data = members[0] ?? {};
  const sections = Array.isArray(data.sections) ? data.sections : [];
  const commonSection = Array.isArray(root.commonSection) ? root.commonSection : [];

  const rawAppNo = str(root.applicationNo) || "OB90390582";
  const applicationNo = searchedAppNo?.trim() || rawAppNo;

  // Banner Rows
  const rowDetails = mapRowDetails(data.rowDetails);
  // Ensure the App No field in row details shows the searched app number
  rowDetails.forEach((row) => {
    row.fields.forEach((f) => {
      if (f.name.toLowerCase() === "app no." || f.name.toLowerCase() === "app no") {
        (f as { name: string; value: string }).value = applicationNo;
      }
    });
  });

  const applicantName = fieldValue(rowDetails[0]?.fields, "Name") || "RAMESHWAR DAS";

  // Risk Cards (mapped cleanly as 3 cards matching GUW)
  const rawCards = Array.isArray(data.cardDetails) ? data.cardDetails : [];
  const riskCards: RiskCardData[] =
    rawCards.length > 0
      ? rawCards.map(mapRiskCard).filter((c): c is RiskCardData => c !== null)
      : [
          {
            id: "FINANCIAL",
            title: "Financial",
            tone: "danger",
            viewLabel: "View Financial",
            fields: [
              { name: "BRE Financial decision", value: "NON-FSTP" },
              { name: "Financial Eligibility", value: "₹4,80,000" },
              { name: "Derived Income", value: "₹6,00,000" },
              { name: "BIU Financial status (Match/Mismatch)", value: "Match" },
            ],
          },
          {
            id: "MEDICAL",
            title: "Medical",
            tone: "success",
            viewLabel: "View Medical",
            fields: [
              { name: "BRE Physical Medical Decision", value: "STP" },
              { name: "MunichRe Medical decision", value: "Standard" },
              { name: "BIU Medical status (Match/Mismatch)", value: "Match" },
            ],
          },
          {
            id: "RISK_PARAMETERS",
            title: "Risk Parameters",
            tone: "danger",
            fields: [
              { name: "PEP Question Response (LA)", value: "No" },
              { name: "FATF/OFAC Country Login", value: "No" },
              { name: "Health Question Positive", value: "No" },
            ],
          },
        ];

  // BRE Decision
  const breSection = commonSection.find((s) => isRecord(s) && str(s.name) === "latestBreDecision");
  const breValue = isRecord(breSection?.value) ? breSection.value : {};
  const breCode = str(breValue.code) || "RM";
  const breRows = recordList(breValue.rows).map((r) => ({
    id: str(r.id),
    label: str(r.label),
    initial: str(r.initial),
    final: str(r.final),
  }));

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

  const decisionRow = breRows.find((r) => r.id === "decision");
  const finalDecision = str(decisionRow?.final) || breCode;

  // Requirements
  const reqSection = commonSection.find((s) => isRecord(s) && str(s.name) === "requirementManagement");
  const reqValue = isRecord(reqSection?.value) ? reqSection.value : {};
  const rawReqList = Array.isArray(reqSection?.rows)
    ? reqSection.rows
    : Array.isArray(reqValue.rows)
      ? reqValue.rows
      : Array.isArray(reqSection?.value)
        ? reqSection.value
        : [];

  const requirements: RequirementItem[] = recordList(rawReqList).map((r, index) => ({
    id: str(r.id) || String(index + 1),
    status: str(r.status || r.requirementStatus) || "Pending",
    ocrStatus: str(r.ocrStatus) || "—",
    team: str(r.team) || "UW",
    profile: str(r.profile || r.memberType) || "Primary Life Assured",
    category: str(r.category) || "Identity Proof",
    subCategory: str(r.subCategory) || "Aadhaar Card",
    document: str(r.document || r.documentName) || "Aadhaar",
    reason: str(r.reason) || "Age and ID verification",
    fupCode: str(r.fupCode) || "FUP01",
    extraRemarks: str(r.extraRemarks) || "",
    description: str(r.description) || "Standard verification requirement",
  }));

  const statusCounts: Record<string, number> = { All: requirements.length };
  requirements.forEach((req) => {
    const st = req.status || "Pending";
    statusCounts[st] = (statusCounts[st] || 0) + 1;
  });

  const statusChips = [
    { label: "All", count: statusCounts.All || 0 },
    { label: "Received", count: statusCounts.Received || 0 },
    { label: "Pending", count: statusCounts.Pending || 0 },
    { label: "Cancelled", count: statusCounts.Cancelled || 0 },
    { label: "Waived", count: statusCounts.Waived || 0 },
  ];

  // SDT row
  const sdtSection = sections.find((s) => isRecord(s) && str(s.name) === "sdtDecision");
  const sdtFields = recordOf(sdtSection?.value).fields;
  const financialDecision = fieldValue(sdtFields, "Financial Decision") || "Non-FSTP";
  const medicalDecision = fieldValue(sdtFields, "Medical Decision") || "STP";

  // Section dialogs
  const claimAuditSection = sections.find((s) => isRecord(s) && str(s.name) === "claimAudit");
  const claimAuditVal = recordOf(claimAuditSection?.value);
  const claimAuditRows = recordList(claimAuditVal.rows).map((r, i) => ({
    id: str(r.id) || String(i + 1),
    policyNumber: str(r.policyNumber) || "09823412",
    productCode: str(r.productCode) || "GIFT PRO",
    claimKey: str(r.claimKey) || "CLM-001",
    canonicalId: str(r.canonicalId) || "CN-890",
    patientName: str(r.patientName) || applicantName,
    ailmentForCommunication: str(r.ailmentForCommunication) || "None",
    claimType: str(r.claimType) || "Death",
    subtype: str(r.subtype) || "Normal",
    intimationDate: str(r.intimationDate) || "12/04/2026",
    doa: str(r.doa) || "—",
    dod: str(r.dod) || "—",
    decisionStatus: str(r.decisionStatus) || "Approved",
  }));

  const specialRemarksSection = sections.find((s) => isRecord(s) && str(s.name) === "specialRemarks");
  const specialRemarksVal = recordOf(specialRemarksSection?.value);
  const specialRemarksRows = recordList(specialRemarksVal.rows).map((r, i) => ({
    id: str(r.id) || String(i + 1),
    comments: str(r.comments) || "Verified documentation with credit bureau.",
    updatedDate: str(r.updatedDate) || "2026-08-05 11:30",
    updatedBy: str(r.updatedBy) || "UW001",
  }));

  const uwGuidelinesSection = sections.find((s) => isRecord(s) && str(s.name) === "uwGuidelines");
  const uwGuidelinesVal = recordOf(uwGuidelinesSection?.value);
  const uwGuidelinesRows = recordList(uwGuidelinesVal.reasons || uwGuidelinesVal.rows).map((r) => ({
    reason: str(r.reason),
    remark: str(r.remark),
    systemAction: str(r.systemAction),
    justificationReason: str(r.justificationReason || "Standard acceptance"),
    justificationRemark: str(r.justificationRemark || r.justificationRemarks || "Approved under guidelines"),
  }));

  const grievanceHistorySection = sections.find((s) => isRecord(s) && str(s.name) === "grievanceHistory");
  const grievanceHistoryVal = recordOf(grievanceHistorySection?.value);
  const grievanceRows = recordList(grievanceHistoryVal.rows);

  // Subsections for Quick Links (applicantProfile, previousPolicies, openOtherTasks, riskDetails, auditTrail)
  const subSections = recordList(data.subSections);
  const applicantProfile = recordOf(subSections.find((s) => s.name === "applicantProfile")?.value);

  // UW Decision Summary (Prototype Case UW Decision)
  const caseUwSection = sections.find((s) => isRecord(s) && str(s.name) === "caseUwDecision");
  const caseUwFields = recordOf(caseUwSection?.value).fields;
  const decisionLabel =
    fieldValue(caseUwFields, "Case UW Decision") ||
    fieldValue(caseUwFields, "Decision") ||
    "Standard";
  const remarks =
    fieldValue(caseUwFields, "Case UW Remarks") ||
    fieldValue(caseUwFields, "Remarks") ||
    "Medical and financial assessment completed. Case accepted at standard terms.";

  return {
    applicationNo,
    applicantName,
    applicationLabel: `App No. - ${applicationNo}`,
    partyId: str(applicantProfile.partyId),
    caseType: str(root.caseType) || "Non-Medical",
    rowDetails,
    riskCards,
    breData: {
      breCode: finalDecision,
      initialDiscrepancy:
        initialDiscrepancies.length > 0
          ? initialDiscrepancies
          : ["GCD", "MCF", "MER", "TMT", "RUA", "S12", "HV1", "AUS", "CBC", "H1C", "ACY", "OID", "2TR", "LDL", "CAM"],
      finalDiscrepancy:
        finalDiscrepancies.length > 0
          ? finalDiscrepancies
          : ["GCD", "MCF", "ACY", "OID", "MER", "TMT", "RUA", "S12", "HV1", "AUS", "CBC", "H1C", "2TR", "LDL", "CAM"],
      statusChips,
      rows: breRows,
    },
    sdtRow: {
      financialDecision,
      medicalDecision,
      claimAuditCount: claimAuditRows.length,
      specialRemarksCount: specialRemarksRows.length,
      uwGuidelinesCount: uwGuidelinesRows.length,
      grievanceHistoryCount: grievanceRows.length,
    },
    sections: {
      claimAudit: {
        title: str(claimAuditVal.title) || "Claim Audit",
        rows: claimAuditRows,
      },
      specialRemarks: {
        title: str(specialRemarksVal.title) || "Special Remarks",
        rows: specialRemarksRows,
      },
      uwGuidelines: {
        title: str(uwGuidelinesVal.title) || "UW Guidelines",
        rows: uwGuidelinesRows,
      },
      grievanceHistory: {
        title: str(grievanceHistoryVal.title) || "Grievance History",
        columns: ["Grievance ID", "Type", "Status", "Raised Date", "Remarks"],
        rows: grievanceRows,
      },
    },
    uwData: {
      decisionLabel,
      decisionCode: "STD",
      remarks,
      outlier: "None",
      smokerStatus: "Non Smoker",
      breOverallDecision: fieldValue(caseUwFields, "BRE Overall Decision") || "—",
      breOverallRemarks: fieldValue(caseUwFields, "BRE Overall Remarks") || "—",
    },
    requirements,
    quickLinks: mapSearchApplicationQuickLinks(data),
  };
}

export interface SearchApplicationApiResponse {
  success: boolean;
  data: SearchApplicationRecord;
}

function parseJsonSafely(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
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
 * Calls the Search Application API (request is `{ applicationNo, roleType }`).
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

  const headers = new Headers();
  headers.set("Accept", "*/*");
  headers.set("Content-Type", "application/json");
  applyBusinessApiAuthHeaders(headers);

  const response = await fetch(url, {
    method: "POST",
    body: JSON.stringify(requestBody),
    headers,
  });
  const payload = parseJsonSafely(await response.text());

  if (!response.ok || isApiFailureBody(payload)) {
    throw new Error(readApiErrorMessage(payload, `Search application request failed (${response.status}).`));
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
  if (prefetched && prefetched.applicationNo === appNo) {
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
  if (lastRecord && lastRecord.applicationNo === appNo) return lastRecord;
  return fetchSearchApplicationDrs(appNo);
}
