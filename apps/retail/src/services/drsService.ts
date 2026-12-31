import type { BannerRowDetail } from "@insurance-poc/common/applicant-banner";
import type { DetailAttribute, DetailTable } from "@insurance-poc/common/detail-card";
import type { DecisionHistoryRow } from "@insurance-poc/common/decision-history";
import {
  grievanceColumns,
  type GrievanceHistoryRow,
} from "@insurance-poc/common/grievance-history";
import type { FieldData, LifeAssuredApplicant } from "@insurance-poc/common/life-assured";
import type { QuickLinkItem } from "@insurance-poc/common/quick-links";
import type { PivvDetailRow } from "@insurance-poc/common/pivv-details";
import type { RequirementItem } from "@insurance-poc/common/requirement-mgmt";
import type { ComparisonRow } from "@insurance-poc/common/decision-bar";
import type { RiskCardData, RiskCardField } from "@insurance-poc/common/risk-cards";
import {
  buildReferralSheetFromDrs,
  mapReferralSheetForm,
  type ReferralSheetForm,
} from "@insurance-poc/common/referral-sheet";
import type { Column } from "@insurance-poc/ui";
import type { PreIssuanceRequestRow } from "@insurance-poc/common/pre-issuance-requests";
import {
  applyBusinessApiAuthHeaders,
  formatDateTime,
  formatIndianCurrency,
  memberPhotoToDataUrl,
  getDrsRoleType,
  getDrsTaskIds,
  getMasterList,
  getSessionUser,
  getToken,
  masterUrls,
  prepareApigeeMasterRequest,
  unwrapApigeeMasterResponse,
  useMock,
} from "@insurance-poc/utils";
import retailMock from "../../../../mock/drs/retail-drs.json";
import cuwValidationMock from "../../../../mock/drs/cuw-validation.json";
import uwDecisionMappingMock from "../../../../mock/drs/cuw-uw-decision-mapping.json";
import { mapCvtApplicants } from "../modules/drs/cvtApplicantData";
import type { CvtEditApplicantValues } from "../modules/drs/CvtEditApplicantDialog";
import { formatBreTimestamp, splitDiscrepancies } from "../modules/drs/breFormat";
import {
  mapMembersQuickLinks,
  mapRaiseGrievance,
  type QuickLinksSubSections,
} from "../modules/drs/quickLinksData";
import { mapPdrDetails } from "../modules/reinstatement/pdr.mapper";
import type { PdrDetails } from "../modules/reinstatement/pdr.types";
import type { MmtGrievanceMemberContext } from "./mmtGrievanceService";
import {
  readCvtValidationResponse,
  readMemberProducts,
  type CvtValidationProduct,
} from "./cvtValidationService";

export type { BannerRowDetail, GrievanceHistoryRow };

export interface DrsRecord {
  applicationNo: string;
  taskId: string;
  customerName: string;
  productName: string;
  businessType: string;
  appliedSa?: number | string | null;
  annualPremium?: number | string | null;
  policyTerm?: number;
  premiumPayingTerm?: number;
  status?: string;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function fetchRetailDrsRecord(
  applicationNo: string,
): Promise<DrsRecord | undefined> {
  await wait(250);

  const raw = retailMock as unknown as { records?: DrsRecord[]; data?: DrsRecord };
  if (Array.isArray(raw.records)) {
    return raw.records.find((record) => record.applicationNo === applicationNo);
  }
  if (raw.data?.applicationNo === applicationNo) {
    return raw.data;
  }
  return undefined;
}

export type CardDetail = {
  /** Card title as sent by the API (e.g. "Application Detail"). */
  type: string;
  attributes: DetailAttribute[];
  expandedAttributes: DetailAttribute[];
  tables: DetailTable[];
};

export type BreRow = {
  id: string;
  label: string;
  initial: string;
  final: string;
};

export type BreDecision = {
  /** Column headers of the BRE comparison table. */
  headers: { label: string; initial: string; final: string };
  rows: BreRow[];
  /** Values of the "decision" row, shown in the BRE decision bar. */
  initialDecision: string;
  decision: string;
};

/** Applicant profile values the MMT banner reads from `membersDetails[].subSections`. */
export type RetailMmtSubSection = {
  partyId: string;
  lifeNumber: string;
};

export type RetailDrsData = {
  applicationNo: string;
  cardDetails: CardDetail[];
  /** Primary member's `rowDetails[]` as returned by the API; rendered by ApplicantBanner. */
  rowDetails: BannerRowDetail[];
  /** Each member's own `rowDetails[]`, keyed by `memberType`. */
  memberRowDetails: Record<string, BannerRowDetail[]>;
  breDecision: BreDecision;
  requirements: RequirementItem[];
  pivvDetails: PivvDetailRow[];
  /** `proposalFormAndDocuments.value.link` of the members' `subSections`; opened in a new tab. */
  proposalFormLink?: string;
  /** Quick links built from the members' `subSections` (`name` -> link, `label` -> text). */
  quickLinkItems?: QuickLinkItem[];
  /** Subsections used by Quick Link pages (previous policy, open tasks, audit trail, risk details). */
  quickLinks?: QuickLinksSubSections;
  applicants: LifeAssuredApplicant[];
  /** Validation request `products` per `partyId` (`membersDetails[].applicantProfile.product_details`). */
  partyProducts: Record<string, CvtValidationProduct[]>;
  profileOptions: Array<{ label: string; value: string }>;
  /** Edit Applicant dialog initial values per applicant id. */
  editValues: Record<string, CvtEditApplicantValues>;
  applicantName: string;
  /** Primary member `photo` as a display URL; `null` when absent. */
  photoUrl: string | null;
  grievanceHistoryTitle: string;
  tpaGrievanceTitle: string;
  grievanceHistoryColumns: Column<GrievanceHistoryRow>[];
  tpaGrievanceColumns: Column<GrievanceHistoryRow>[];
  grievanceHistory: GrievanceHistoryRow[];
  tpaGrievanceDetails: GrievanceHistoryRow[];
  subSections: RetailMmtSubSection;
  /** Party context sent to the MMT grievance fetch and save APIs. */
  memberContext: MmtGrievanceMemberContext;
};

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function readText(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return "";
}

function invalidResponse(): Error {
  return new Error("Retail DRS response is not in the expected format.");
}

function readAttributes(value: unknown): DetailAttribute[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    if (!isRecord(item) || typeof item.name !== "string") return { name: "", value: "-" };
    const val = readText(item.value).trim();
    return { name: item.name, value: val.length > 0 ? val : "-" };
  });
}

function readTables(value: unknown): DetailTable[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    if (!isRecord(item) || typeof item.name !== "string" || !Array.isArray(item.columns)) {
      return { name: "", columns: [], rows: [] };
    }
    if (!item.columns.every((column) => typeof column === "string")) return { name: "", columns: [], rows: [] };
    const columns: string[] = item.columns;
    if (!Array.isArray(item.rows)) return { name: item.name, columns, rows: [] };

    const rows = item.rows.map((row) => {
      if (!isRecord(row)) return {};
      const cells: Record<string, string> = {};
      for (const column of columns) cells[column] = readText(row[column]).trim();
      return cells;
    });
    return { name: item.name, columns, rows };
  });
}

function readCards(value: unknown): CardDetail[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).flatMap((item) =>
    typeof item.type === "string"
      ? [
          {
            type: item.type,
            attributes: readAttributes(item.attributes),
            expandedAttributes: readAttributes(item.expandedAttributes),
            tables: readTables(item.tables),
          },
        ]
      : [],
  );
}

/** Passes `rowDetails[]` through, normalising field names/values to strings. */
function readRowDetails(value: unknown): BannerRowDetail[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((row, index) => ({
    id: typeof row.id === "string" || typeof row.id === "number" ? row.id : index,
    label: typeof row.label === "string" ? row.label : undefined,
    fields: Array.isArray(row.fields)
      ? row.fields
          .filter(isRecord)
          .map((field) => ({ name: readText(field.name), value: readText(field.value) }))
      : [],
  }));
}

/** Finds an entry by name. A missing section list means that section was not sent. */
function findSection(sections: unknown, name: string): Record<string, unknown> | null {
  if (!Array.isArray(sections)) return null;
  return sections.find((s): s is Record<string, unknown> => isRecord(s) && s.name === name) ?? null;
}

const BRE_DECISION_ROW_ID = "decision";

/** BRE cell values are strings, except "decision" which is a list of codes. */
function readBreText(value: unknown): string {
  if (Array.isArray(value)) {
    return value
      .map(readText)
      .filter((item) => item !== "")
      .join(", ");
  }
  return readText(value);
}

function readBreHeader(columns: unknown, key: string, fallback: string): string {
  if (!Array.isArray(columns)) return fallback;
  const column = columns.find((item) => isRecord(item) && item.key === key);
  return isRecord(column) && typeof column.header === "string" ? column.header : fallback;
}

function readBre(section: Record<string, unknown> | null): BreDecision {
  const value = section?.value;
  if (!isRecord(value) || !Array.isArray(value.rows)) {
    return {
      headers: { label: "BRE", initial: "Initial BRE", final: "Final BRE" },
      rows: [],
      initialDecision: "",
      decision: "",
    };
  }

  const rows = value.rows.flatMap((row): BreRow[] => {
    if (!isRecord(row)) return [];
    return [{
      id: readText(row.id),
      label: readText(row.label),
      initial: readBreText(row.initial),
      final: readBreText(row.final),
    }];
  });
  const decisionRow = rows.find((row) => row.id === BRE_DECISION_ROW_ID);

  return {
    headers: {
      label: readBreHeader(value.columns, "label", "BRE"),
      initial: readBreHeader(value.columns, "initial", "Initial BRE"),
      final: readBreHeader(value.columns, "final", "Final BRE"),
    },
    rows,
    initialDecision: decisionRow?.initial ?? "",
    decision: decisionRow?.final ?? "",
  };
}

type PivvRowFields = Omit<PivvDetailRow, "id">;

/**
 * `commonSection.requirementManagement` row -> PIVV row. FUP Code, Profile, Raised Date and Raised Remark
 * come from the requirement; the PIVV decision and remark are entered by the user, so they start empty.
 */
function mapPivvRow(row: Record<string, unknown>): PivvRowFields {
  return {
    fupCode: readText(row.fupCode).trim(),
    profile: readText(row.profile).trim(),
    raisedDate: readText(row.raisedDate).trim(),
    raisedRemark: readText(row.raisedRemark).trim(),
    decisions: [],
    pivvRemark: "",
  };
}

/** Requirements the PIVV team raised (they carry a "PIV" FUP code). */
function isPivvRaised(row: PivvRowFields): boolean {
  return row.fupCode.toUpperCase() === "PIV";
}

/** Reads the PIVV rows from the `requirementManagement` rows of the DRS `commonSection`. */
function readPivvDetails(commonSection: unknown): PivvDetailRow[] {
  return extractRequirementRows(findSection(commonSection, "requirementManagement"))
    .filter(isRecord)
    .map(mapPivvRow)
    .filter(isPivvRaised)
    .map((mapped, index) => ({ id: `pivv-${index + 1}`, ...mapped }));
}

const normaliseStatus = (status: string): string => {
  const value = status.trim().toUpperCase();
  if (value === "PENDING") return "Pending";
  if (value === "WAIVE" || value === "WAIVED") return "Waived";
  if (value === "ACCEPT" || value === "ACCEPTED") return "Accept";
  if (value === "REJECT" || value === "REJECTED") return "Reject";
  if (value === "CANCELLED" || value === "CANCEL") return "Cancelled";
  if (value === "RECEIVED") return "Received";
  const trimmed = status.trim();
  return trimmed.length > 0 ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1) : "";
};

function extractRequirementRows(rowsOrSection: unknown): unknown[] {
  if (Array.isArray(rowsOrSection)) return rowsOrSection;
  if (isRecord(rowsOrSection)) {
    if (Array.isArray(rowsOrSection.rows)) return rowsOrSection.rows;
    if (Array.isArray(rowsOrSection.requirementManagement)) return rowsOrSection.requirementManagement;
  }
  return [];
}

/** Requirement rows parser handling either an array or an object with `.rows`. */
export function mapRawRequirementRows(rowsOrSection: unknown): RequirementItem[] {
  return extractRequirementRows(rowsOrSection).map((row, index) => {
    const source = isRecord(row) ? row : {};
    const reqId = typeof source.requirementId === "number" ? source.requirementId : index + 1;
    return {
      id: reqId,
      requirementId: reqId,
      status: normaliseStatus(readText(source.status)),
      ocrStatus: readText(source.ocrStatus),
      team: readText(source.team),
      profile: readText(source.profile),
      category: readText(source.category),
      subCategory: readText(source.subCategory),
      document: readText(source.document),
      reason: readText(source.reason),
      fupCode: readText(source.fupCode),
      extraRemarks: readText(source.extraRemarks),
      description: readText(source.description),
      requirementPoolType: readText(source.requirementPoolType) || readText(source.team),
      partyId: readText(source.partyId),
      memberType: readText(source.memberType),
    };
  });
}

type ProfileOption = { label: string; value: string };

/** Dropdown option of one `membersDetails[]` entry; null when it has no label or value. */
function readMemberProfileOption(m: Record<string, unknown>): ProfileOption | null {
  const memberType = typeof m.memberType === "string" ? m.memberType.trim() : "";
  const sections = Array.isArray(m.sections) ? m.sections : [];
  const subSections = Array.isArray(m.subSections) ? m.subSections : [];
  const profileSection = [...sections, ...subSections].find(
    (s): s is Record<string, unknown> => isRecord(s) && s.name === "applicantProfile",
  );
  const profileVal = isRecord(profileSection?.value) ? profileSection.value : null;

  const lifeNumber =
    readText(profileVal?.lifeNumber).trim() ||
    readText(m.lifeNumber).trim();

  const label = memberType || (lifeNumber ? `Life ${lifeNumber}` : "");
  const value = lifeNumber || memberType;
  return label && value ? { label, value } : null;
}

export function readProfileOptions(membersDetails: unknown): ProfileOption[] {
  if (!Array.isArray(membersDetails)) return [];
  const options: ProfileOption[] = [];
  const seen = new Set<string>();

  for (const m of membersDetails) {
    const option = isRecord(m) ? readMemberProfileOption(m) : null;
    if (!option) continue;
    const key = `${option.label}:${option.value}`;
    if (seen.has(key)) continue;
    seen.add(key);
    options.push(option);
  }

  return options;
}

const GRIEVANCE_ROW_KEYS: (keyof GrievanceHistoryRow)[] = [
  "userName",
  "fupCode",
  "profile",
  "grievanceRemarks",
  "tpaRemark",
  "raisedDate",
  "updatedDate",
  "raisedBy",
  "updatedBy",
];

const GRIEVANCE_ROW_ALIASES: Record<Exclude<keyof GrievanceHistoryRow, "grievanceTag">, string[]> = {
  userName: ["userName", "user", "raisedBy", "User Name"],
  fupCode: ["fupCode", "FUP Code"],
  profile: ["profile", "Profile"],
  grievanceRemarks: ["grievanceRemarks", "userRemarks", "grievanceRaisedRemark", "Grievance Raised Remark"],
  tpaRemark: ["tpaRemark", "tpaRemarks", "TPA Remarks"],
  raisedDate: ["raisedDate", "grievanceRaisedDate", "Grievance Raised Date"],
  updatedDate: ["updatedDate", "Updated Date"],
  raisedBy: ["raisedBy", "Raised by"],
  updatedBy: ["updatedBy", "Updated by"],
};

function findNamedSection(sections: unknown, name: string): Record<string, unknown> | null {
  if (!Array.isArray(sections)) return null;
  return sections.find((section): section is Record<string, unknown> => isRecord(section) && section.name === name) ?? null;
}

function headerText(column: unknown): string {
  return isRecord(column) ? readText(column.label) : readText(column);
}

function buildGrievanceColumns(sectionValue: unknown): Column<GrievanceHistoryRow>[] {
  const section = isRecord(sectionValue) ? sectionValue : {};
  const labels = Array.isArray(section.columns) ? section.columns.map((column) => headerText(column)) : [];
  const defaults = new Map(grievanceColumns.map((column) => [column.key, column]));
  return GRIEVANCE_ROW_KEYS.map((key, index) => {
    const fallback = defaults.get(key);
    return {
      key,
      header: labels[index] || fallback?.header || key,
      width: fallback?.width,
    };
  });
}

function rowField(row: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    if (key in row) return readText(row[key]);
  }
  return "";
}

function formatGrievanceDate(value: string): string {
  if (value.length === 0) return "";
  const formatted = formatDateTime(value);
  return formatted.length > 0 ? formatted : value;
}

function mapGrievanceRows(section: Record<string, unknown> | null): GrievanceHistoryRow[] {
  const value = section?.value;
  const rows = isRecord(value) && Array.isArray(value.rows) ? value.rows : [];
  return rows.filter(isRecord).map((row) => ({
    userName: rowField(row, GRIEVANCE_ROW_ALIASES.userName),
    fupCode: rowField(row, GRIEVANCE_ROW_ALIASES.fupCode),
    profile: rowField(row, GRIEVANCE_ROW_ALIASES.profile),
    grievanceRemarks: rowField(row, GRIEVANCE_ROW_ALIASES.grievanceRemarks),
    tpaRemark: rowField(row, GRIEVANCE_ROW_ALIASES.tpaRemark),
    raisedDate: formatGrievanceDate(rowField(row, GRIEVANCE_ROW_ALIASES.raisedDate)),
    updatedDate: formatGrievanceDate(rowField(row, GRIEVANCE_ROW_ALIASES.updatedDate)),
    raisedBy: rowField(row, GRIEVANCE_ROW_ALIASES.raisedBy),
    updatedBy: rowField(row, GRIEVANCE_ROW_ALIASES.updatedBy),
  }));
}

function fieldValue(fields: BannerRowDetail["fields"] | undefined, name: string): string {
  return readText(fields?.find((field) => field.name === name)?.value);
}

function mapApplicantSubSection(member: Record<string, unknown> | null): RetailMmtSubSection {
  const subSections = member?.subSections;
  const profileSection = Array.isArray(subSections)
    ? subSections.filter(isRecord).find((entry) => entry.name === "applicantProfile")
    : null;
  const value = isRecord(profileSection?.value) ? profileSection.value : null;
  return {
    partyId: readText(value?.partyId),
    lifeNumber: readText(value?.lifeNumber),
  };
}

/** First non-empty text among the given response fields. */
function firstText(source: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const text = readText(source[key]).trim();
    if (text) return text;
  }
  return "";
}

/**
 * `uw-decision/fetch` response -> Decision History rows. Accepts a bare list, `{ data: [...] }`
 * or `{ data: { ... } }` (one decision). Rows with no values at all are dropped.
 */
export function mapDecisionHistory(payload: unknown): DecisionHistoryRow[] {
  const root = isRecord(payload) && "data" in payload ? payload.data : payload;
  let list: unknown[] = [];
  if (Array.isArray(root)) {
    list = root;
  } else if (isRecord(root)) {
    list = [root];
  }
  return list
    .filter(isRecord)
    .map((row) => ({
      date: formatDateTime(firstText(row, ["createdAt", "updatedAt", "date"])),
      userName: firstText(row, ["userName", "createdBy", "updatedBy"]),
      userRole: firstText(row, ["userRole", "roleType"]),
      remarks: firstText(row, ["uwRemarks", "remarks"]),
    }))
    .filter((row) => Object.values(row).some((value) => value !== ""));
}

/**
 * Maps the response of `uw-decision/fetch` (screenType: "PIVV") into `PivvDetailRow[]`.
 */
export function mapPivvDetailsFromUwDecision(payload: unknown): PivvDetailRow[] {
  const root = isRecord(payload) && "data" in payload ? payload.data : payload;
  let list: unknown[] = [];
  if (Array.isArray(root)) {
    list = root;
  } else if (isRecord(root)) {
    list = [root];
  }
  return list
    .filter(isRecord)
    .map((row, index) => {
      const rawDecisions = row.decision;
      let decisions: string[] = [];
      if (Array.isArray(rawDecisions)) {
        decisions = rawDecisions.map((d) => String(d ?? "").trim()).filter((d) => d.length > 0);
      } else if (typeof rawDecisions === "string" && rawDecisions.trim().length > 0) {
        decisions = [rawDecisions.trim()];
      }
      return {
        id: readText(row.uwDecisionId) || `pivv-uw-${index + 1}`,
        fupCode: firstText(row, ["fupCode", "fup_code"]),
        profile: firstText(row, ["profile", "level", "roleType"]),
        raisedDate: formatDateTime(firstText(row, ["createdAt", "updatedAt", "raisedDate", "date"])),
        raisedRemark: firstText(row, ["raisedRemark", "raised_remark"]),
        decisions,
        pivvRemark: firstText(row, ["uwRemarks", "remarks", "pivvRemark"]),
      };
    })
    .filter((row) => row.fupCode !== "" || row.decisions.length > 0 || row.pivvRemark !== "");
}

function readMemberRowDetails(membersDetails: unknown[]): Record<string, BannerRowDetail[]> {
  const byMember: Record<string, BannerRowDetail[]> = {};
  for (const member of membersDetails.filter(isRecord)) {
    const profileValue = [member.sections, member.subSections]
      .map((entries) => findSection(entries, "applicantProfile")?.value)
      .find(isRecord);
    const memberType = readText(profileValue?.memberType ?? member.memberType).trim();
    if (memberType.length === 0) continue;
    byMember[memberType] = foldMemberRowDetails(readRowDetails(member.rowDetails));
  }
  return byMember;
}

export function mapRetailDrsPayload(value: unknown): RetailDrsData {
  if (!isRecord(value)) throw invalidResponse();
  const data = isRecord(value.data) ? value.data : value;

  const applicationNo = readText(data.applicationNo).trim();
  if (applicationNo.length === 0) throw invalidResponse();

  const membersDetails = Array.isArray(data.membersDetails) ? data.membersDetails : [];
  const primaryMember = membersDetails.find(isRecord) ?? null;
  const { applicants, editValues } = mapCvtApplicants(membersDetails);
  const rowDetails = foldMemberRowDetails(readRowDetails(primaryMember?.rowDetails ?? data.rowDetails));
  const nameRow = rowDetails.find((row) => row.id === 0);
  const historySection = findNamedSection(data.commonSection, "grievanceHistory");
  const tpaSection = findNamedSection(data.commonSection, "tpaGrievanceDetails");
  const subSections = mapApplicantSubSection(primaryMember);
  const memberQuickLinks = mapMembersQuickLinks(membersDetails);
  const partyId = subSections.partyId.trim();
  const lifeNumber = subSections.lifeNumber.trim();

  return {
    applicationNo,
    cardDetails: readCards(primaryMember?.cardDetails ?? data.cardDetails),
    rowDetails,
    memberRowDetails: readMemberRowDetails(membersDetails),
    breDecision: readBre(findSection(data.commonSection, "latestBreDecision")),
    requirements: mapRawRequirementRows(findSection(data.commonSection, "requirementManagement")),
    pivvDetails: readPivvDetails(data.commonSection),
    proposalFormLink: memberQuickLinks.proposalFormLink,
    quickLinkItems: memberQuickLinks.items,
    quickLinks: memberQuickLinks,
    applicants,
    partyProducts: readMemberProducts(membersDetails, applicationNo),
    profileOptions: readProfileOptions(membersDetails),
    editValues,
    applicantName: fieldValue(nameRow?.fields, "Name"),
    photoUrl: memberPhotoToDataUrl(primaryMember?.photo),
    grievanceHistoryTitle: readText(historySection?.label) || "Grievance History",
    tpaGrievanceTitle: readText(tpaSection?.label) || "TPA Grievance Details",
    grievanceHistoryColumns: buildGrievanceColumns(historySection?.value),
    tpaGrievanceColumns: buildGrievanceColumns(tpaSection?.value),
    grievanceHistory: mapGrievanceRows(historySection),
    tpaGrievanceDetails: mapGrievanceRows(tpaSection),
    subSections,
    memberContext: {
      applicationNo,
      partyId: partyId.length > 0 ? partyId : undefined,
      lifeNumber: lifeNumber.length > 0 ? lifeNumber : undefined,
      transactionId: readText(data.transactionId).trim() || null,
    },
  };
}


/** Decision values of one PreLogin customer (`applicantProfile.value.decision`). */
export type PreLoginDecision = {
  approvalRequired: string;
  financialDecision: string;
  medicalDecision: string;
  uwRemarks: string;
};

/** One PreLogin customer (`membersDetails[]`): its tab label, Personal / Medical fields and decision. */
export type PreLoginMember = {
  customerDetailId: string;
  /** `applicantProfile.value.partyId` of this customer; "" when the payload has none. */
  partyId: string;
  memberType: string;
  tabLabel: string;
  personalFields: FieldData[];
  medicalFields: FieldData[];
  decision: PreLoginDecision;
  /** This customer's `sections` -> `requirementManagement` rows. */
  requirements: RequirementItem[];
};

export type PreLoginDrsData = RetailDrsData & { members: PreLoginMember[] };

/** `applicantProfile.value.personal` key -> label, in display order. */
const PRELOGIN_PERSONAL_FIELDS: Array<[string, string]> = [
  ["profileType", "Profile Type"],
  ["customerType", "Customer Type"],
  ["name", "Name"],
  ["maritalStatus", "Marital Status"],
  ["gender", "Gender"],
  ["dob", "DOB"],
  ["education", "Education"],
  ["occupation", "Occupation"],
  ["companyName", "Company Name"],
  ["website", "Website"],
  ["linkedinProfile", "LinkedIn Profile"],
  ["designation", "Designation"],
  ["earnedIncome", "Earned Income"],
  ["criminalHistory", "Criminal History"],
  ["pep", "PEP"],
  ["proposerName", "Proposer Name"],
  ["pan", "PAN"],
  ["mobileNo", "Mobile No"],
  ["emailId", "Email ID"],
  ["insuranceType", "Insurance Type"],
  ["recordType", "Record Type"],
];

/** `applicantProfile.value.medical` key -> label, in display order. */
const PRELOGIN_MEDICAL_FIELDS: Array<[string, string]> = [
  ["pastMedicalHistory", "Past Medical History"],
  ["currentMedicalHistory", "Current Medical History"],
  ["medicalRemarks", "Medical Remarks"],
];

function toProfileFields(source: unknown, mapping: Array<[string, string]>): FieldData[] {
  const values = isRecord(source) ? source : {};
  return mapping.map(([key, label]) => ({ label, value: readText(values[key]).trim() || "-" }));
}

/** `lifeassured1` -> "Life Assured 1"; any other member type is shown as sent. */
function memberTabLabel(memberType: string): string {
  const match = /^lifeassured(\d*)$/i.exec(memberType);
  if (!match) return memberType;
  return match[1] ? `Life Assured ${match[1]}` : "Life Assured";
}

/** Financial Decision, Medical Decision and UW Remarks are not mapped from the DRS API; the user enters them. */
function toPreLoginDecision(source: unknown): PreLoginDecision {
  const value = isRecord(source) ? source : {};
  return {
    approvalRequired: readText(value.approvalRequired).trim(),
    financialDecision: "",
    medicalDecision: "",
    uwRemarks: "",
  };
}

function mapPreLoginMembers(membersDetails: unknown[]): PreLoginMember[] {
  return membersDetails.filter(isRecord).map((member, index) => {
    const profile = findSection(member.subSections, "applicantProfile");
    const profileValue = isRecord(profile?.value) ? profile.value : {};
    const memberType = readText(member.memberType).trim();
    return {
      customerDetailId: readText(member.customerDetailId).trim() || `member-${index + 1}`,
      partyId: readText(profileValue.partyId).trim(),
      memberType,
      tabLabel: memberTabLabel(memberType) || `Member ${index + 1}`,
      personalFields: toProfileFields(profileValue.personal, PRELOGIN_PERSONAL_FIELDS),
      medicalFields: toProfileFields(profileValue.medical, PRELOGIN_MEDICAL_FIELDS),
      decision: toPreLoginDecision(profileValue.decision),
      requirements: mapRawRequirementRows(findSection(member.sections, "requirementManagement")),
    };
  });
}

/**
 * PreLogin `drs-data` -> `PreLoginDrsData`. Same as Retail, except the requirements are per customer:
 * they are read from each `membersDetails[].sections` -> `requirementManagement` -> `rows`
 * (`commonSection` is empty for PRELOGIN). `members` carries one entry per customer for the member tabs.
 */
export function mapPreLoginDrsPayload(value: unknown): PreLoginDrsData {
  const mapped = mapRetailDrsPayload(value);
  const root = isRecord(value) ? value : {};
  const data = isRecord(root.data) ? root.data : root;
  const membersDetails = Array.isArray(data.membersDetails) ? data.membersDetails : [];
  const requirements = membersDetails.filter(isRecord).flatMap((member) =>
    mapRawRequirementRows(findSection(member.sections, "requirementManagement")),
  );
  return { ...mapped, requirements, members: mapPreLoginMembers(membersDetails) };
}

export function readMemberTypes(membersDetails: unknown): string[] {
  if (!Array.isArray(membersDetails)) return [];
  return Array.from(
    new Set(
      membersDetails
        .map((m) => (isRecord(m) && typeof m.memberType === "string" ? m.memberType.trim() : ""))
        .filter((val): val is string => val.length > 0),
    ),
  );
}
/* ------------------------------------------------------------------ */
/* CUW: UW decision / parallel decision requests, DRS record, masters    */
/* (ported from Group's GUW section; Retail uses CUW names and lob R)    */
/* ------------------------------------------------------------------ */
/* ------------------------------------------------------------------ */
/* CUW: UW decision / parallel decision requests                        */
/* ------------------------------------------------------------------ */

/** Line of business sent as `lob` on the CUW `uw-decision` and `parallel-decision` requests (Retail = "R"). */
export const CUW_LOB = "R";


/** Form values the `uw-decision` request is built from (see `buildCuwUwDecisionRequest`). */
export interface CuwDecisionRowInput {
  productName: string;
  productCode: string;
  isRider: boolean;
  /** `productType` of the product_details row; sent as `lineType`. */
  productType: string;
  type: string;
  bstdCode: string;
  sa: string;
  changedSa: string;
  pt: string;
  changedPt: string;
  loadingClass: string;
  loadingReason: string;
}

/** One selected Raise Referral row (Refer To / Reason / Remarks / Assigned To). */
export interface CuwReferralRowInput {
  /** Referral row code, e.g. REF_HOD. Sent as `referTo`. */
  target: string;
  reason: string;
  remarks: string;
  /** Selected user's full name; sent as `assignedTo.name` in the `parallel-decision` request. */
  assignedTo: string;
  /** Selected user's NTID; sent as `assignedTo.value` in the `parallel-decision` request. */
  assignedToNtid?: string;
}

export interface CuwDecisionFormInput {
  applicationNo: string;
  partyId: string;
  roleType: string;
  screenType: string;
  userId?: string;
  createdBy: string;
  taskId?: string;
  instanceId?: string;
  /** Case UW Decision code (STD, BOR_STD, REJ, DC, POSTP, CO, EP, HOLD, APPROVER ...); drives which fields are sent. */
  decision: string;
  /** `decisionTypeCode` of the selected `uw_decision_mapping` row; sent as `decision` (falls back to `decision`). */
  decisionTypeCode?: string;
  /** Decision Code picked from the `uw_decision_mapping` master; sent as `decisionCode` (falls back to `decision`). */
  decisionCode?: string;
  uwRemarks: string;
  /** Multi-select Reasons of Borderline Standard / Reject / Decline / Postpone / Counter Offer / Extra Premium. */
  reasons: string[];
  holdReason: string;
  postponePeriod: string;
  /** Risk Finding (`RISK_FINDINGS` misc master); sent for terminal decisions other than STD / BOR_STD. */
  riskFinding?: string;
  reconsiderPossible: string;
  reconsiderAfter: string;
  reconsiderReqType: string;
  reconsiderReqDetails: string;
  /** Counter Sign fields, set when the Counter Sign form is part of this submit. */
  approver?: { reason: string; referTo: string; assignedTo: string };
  /** Terminal decisions: whether Counter Sign is selected; sent as `counterSign` "Y" / "N". */
  counterSign?: boolean;
  /** Terminal decisions: the Counter Sign `parallelDecision` items (same shape as the referral flow's). */
  parallelDecision?: CuwParallelDecisionItem[];
  rows: CuwDecisionRowInput[];
}

/** One Decision Details table row sent with Borderline Standard / Counter Offer / Extra Premium. */
export interface CuwUwDecisionProduct {
  productLineId: number;
  partyId: string;
  applicationNumber: string;
  productCode: string;
  productName: string;
  lineType: string;
  deciType: string;
  bstdCode: string | null;
  sa: string | null;
  changedSa: string | null;
  pt: string | null;
  changedPt: string | null;
  ppt: string | null;
  changedPpt: string | null;
  loadingClass: string | null;
  loadingReason: string | null;
  createdBy: string;
  updatedBy: string;
}

/**
 * Request of the CUW `uw-decision` API (`/api/v1/drs/uw-decision`), sent when the member decision is submitted.
 * The optional fields depend on the decision: Borderline Standard / Counter Offer / Extra Premium carry
 * `products`; Reject / Decline / Postpone carry the reconsideration fields; Hold carries `reasons`;
 * Counter Sign (APPROVER) carries `reason`, `referTo` and `assignedTo`.
 */
export interface CuwUwDecisionRequest {
  applicationNo: string;
  partyId: string;
  roleType: string;
  lob: typeof CUW_LOB;
  level: "member";
  screenType: string;
  decision: string;
  decisionCode: string;
  uwRemarks: string;
  userId?: string;
  taskId?: string;
  instanceId?: string;
  reasons?: string | string[];
  recAllowed?: string;
  reconsiderAfter?: string;
  requirementType?: string;
  requirementDetails?: string;
  postponePeriod?: string;
  riskFinding?: string;
  reason?: string;
  referTo?: string;
  assignedTo?: string;
  products?: CuwUwDecisionProduct[];
  counterSign?: "Y" | "N";
  parallelDecision?: CuwParallelDecisionItem[];
  createdBy: string;
}

/** Saved decision returned by the `uw-decision` API. */
export interface CuwUwDecisionResult {
  uwDecisionId: string;
  level: string;
  screenType: string;
  applicationNumber: string;
  partyId: string;
  roleType: string;
  caseUwDecision: string;
  decision: string;
  decisionCode: string;
  uwRemarks: string;
  reasons: string;
  outlier: string;
  smokerStatus: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

/** Request of the PIVV `uw-decision` API: one FUP code with one or more decisions. */
export interface PivvUwDecisionRequest {
  applicationNumber: string;
  lob: typeof CUW_LOB;
  level: string;
  partyId: string;
  screenType: string;
  roleType: string;
  decision: string[];
  fupCode: string;
  uwRemarks: string;
  userId: string;
  taskId?: string;
  instanceId?: string;
}

/** Request of the PreLogin `uw-decision` API: one decision set per customer (`partyId`). */
export interface PreLoginUwDecisionRequest {
  applicationNo: string;
  lob: typeof CUW_LOB;
  level: string;
  partyId: string;
  roleType: string;
  screenType: string;
  decision: string;
  financialDecision: string;
  medicalDecision: string;
  uwRemarks: string;
  userId: string;
  taskId?: string;
  instanceId?: string;
}

/** Saved decision returned by the PIVV `uw-decision` API. */
export interface PivvUwDecisionResult {
  applicationNo: string;
  decision: string;
  decisionCode: string;
  fupCode: string;
  uwRemarks: string;
}

/** DTO -> domain. Accepts the bare object or one wrapped in `{ data }`; throws when it is neither. */
export function mapPivvUwDecision(payload: unknown): PivvUwDecisionResult {
  const root = isRecord(payload) ? payload : null;
  const dto = root && isRecord(root.data) ? root.data : root;
  if (!dto) throw new Error("PIVV UW decision response is not in the expected format.");
  return {
    applicationNo: readText(dto.applicationNo),
    decision: readText(dto.decision),
    decisionCode: readText(dto.decisionCode),
    fupCode: readText(dto.fupCode),
    uwRemarks: readText(dto.uwRemarks),
  };
}

/** "Ã¢â€šÂ¹50,00,000" -> "5000000"; a blank or dash value -> null. */
function toAmount(value: string): string | null {
  const digits = value.replace(/[^\d.]/g, "");
  return digits.length > 0 ? digits : null;
}

function orNull(value: string): string | null {
  const text = value.trim();
  return text.length > 0 ? text : null;
}

const RECONSIDER_DECISIONS = new Set(["REJ", "DC", "POSTP"]);
/** Terminal decisions that carry a Risk Finding (every terminal decision except STD / BOR_STD). */
const RISK_FINDING_DECISIONS = new Set(["REJ", "DC", "POSTP", "CO", "EP"]);

const PRODUCT_DECISIONS = new Set(["BOR_STD", "CO", "EP"]);

/** Decision Details table rows -> `products` entries (shared by `uw-decision` and the validation request). */
export function buildCuwUwDecisionProducts(
  applicationNo: string,
  partyId: string,
  createdBy: string,
  rows: CuwDecisionRowInput[],
): CuwUwDecisionProduct[] {
  return rows.map((row, index) => ({
    productLineId: index + 1,
    partyId,
    applicationNumber: applicationNo,
    productCode: row.productCode,
    productName: row.productName,
    lineType: row.productType,
    deciType: row.type,
    bstdCode: orNull(row.bstdCode),
    sa: toAmount(row.sa),
    changedSa: toAmount(row.changedSa),
    pt: toAmount(row.pt),
    changedPt: toAmount(row.changedPt),
    ppt: null,
    changedPpt: null,
    loadingClass: orNull(row.loadingClass),
    loadingReason: orNull(row.loadingReason),
    createdBy,
    updatedBy: createdBy,
  }));
}

/** Decisions that carry the Decision Details table (Borderline Standard / Counter Offer / Extra Premium). */
export function hasCuwDecisionProducts(decision: string): boolean {
  return PRODUCT_DECISIONS.has(decision);
}

/** One `products` entry of the validation request (same keys as the DVT / CVT validation request). */
export interface CuwValidationProduct {
  productLineId: number;
  partyId: string;
  applicationNumber: string;
  productCode: string | null;
  productName: string | null;
  lineType: string | null;
  deciType: string;
  bstdCode: string | null;
  sa: string | null;
  changedSa: string | null;
  pt: string | null;
  changedPt: string | null;
  ppt: string | null;
  changedPpt: string | null;
  loadingClass: string | null;
  loadingReason: string | null;
}

const EMPTY_VALIDATION_ROW: CuwDecisionRowInput = {
  productName: "",
  productCode: "",
  isRider: false,
  productType: "",
  type: "",
  bstdCode: "",
  sa: "",
  changedSa: "",
  pt: "",
  changedPt: "",
  loadingClass: "",
  loadingReason: "",
};

/**
 * Rows -> validation `products`, for every decision. A decision without rows still sends one product object
 * with every key (values null), and a row without a type is sent as "Standard".
 */
export function buildCuwValidationProducts(
  applicationNo: string,
  partyId: string,
  rows: CuwDecisionRowInput[],
): CuwValidationProduct[] {
  return (rows.length > 0 ? rows : [EMPTY_VALIDATION_ROW]).map((row, index) => ({
    productLineId: index + 1,
    partyId,
    applicationNumber: applicationNo,
    productCode: orNull(row.productCode),
    productName: orNull(row.productName),
    lineType: orNull(row.productType)?.toUpperCase() ?? null,
    deciType: row.type.trim() || "Standard",
    bstdCode: orNull(row.bstdCode),
    sa: toAmount(row.sa),
    changedSa: toAmount(row.changedSa),
    pt: toAmount(row.pt),
    changedPt: toAmount(row.changedPt),
    ppt: null,
    changedPpt: null,
    loadingClass: orNull(row.loadingClass),
    loadingReason: orNull(row.loadingReason),
  }));
}

/**
 * Domain -> `uw-decision` DTO. Which fields are sent depends on the decision:
 * STD: base fields only. BOR_STD / CO / EP: reasons + products. REJ / DC / POSTP: reasons, recAllowed,
 * requirementDetails, reconsiderAfter + requirementType (only when reconsideration is allowed), postponePeriod (POSTP).
 * HOLD: reasons. APPROVER: reason, referTo, assignedTo.
 */
export function buildCuwUwDecisionRequest(input: CuwDecisionFormInput): CuwUwDecisionRequest {
  const { decision } = input;
  const taskIds = getDrsTaskIds();
  const taskId = input.taskId?.trim() || taskIds.taskId;
  const instanceId = input.instanceId?.trim() || taskIds.instanceId;
  const userId = input.userId?.trim() || input.createdBy?.trim() || getSessionUser()?.username || "";
  const request: CuwUwDecisionRequest = {
    applicationNo: input.applicationNo,
    partyId: input.partyId,
    roleType: input.roleType,
    lob: CUW_LOB,
    level: "member",
    screenType: input.screenType,
    decision: input.decisionTypeCode?.trim() || decision,
    decisionCode: input.decisionCode?.trim() || decision,
    uwRemarks: input.uwRemarks,
    userId,
    createdBy: input.createdBy,
    ...(taskId ? { taskId } : {}),
    ...(instanceId ? { instanceId } : {}),
  };

  if (PRODUCT_DECISIONS.has(decision) || RECONSIDER_DECISIONS.has(decision)) {
    // Always sent as a list, even when only one reason is selected
    if (input.reasons.length > 0) request.reasons = input.reasons;
  }

  if (PRODUCT_DECISIONS.has(decision)) {
    request.products = buildCuwUwDecisionProducts(input.applicationNo, input.partyId, input.createdBy, input.rows);
  }

  if (input.counterSign !== undefined) {
    request.counterSign = input.counterSign ? "Y" : "N";
    if (input.counterSign && input.parallelDecision && input.parallelDecision.length > 0) {
      request.parallelDecision = input.parallelDecision;
    }
  }

  if (RISK_FINDING_DECISIONS.has(decision) && input.riskFinding) request.riskFinding = input.riskFinding;

  if (RECONSIDER_DECISIONS.has(decision)) {
    if (decision === "POSTP") request.postponePeriod = input.postponePeriod;
    request.recAllowed = input.reconsiderPossible;
    if (input.reconsiderPossible === "Yes") {
      request.reconsiderAfter = input.reconsiderAfter;
      request.requirementType = input.reconsiderReqType;
    }
    request.requirementDetails = input.reconsiderReqDetails;
  }

  if (decision === "HOLD") request.reasons = input.holdReason;

  if (input.approver) {
    request.reason = input.approver.reason;
    request.referTo = input.approver.referTo;
    request.assignedTo = input.approver.assignedTo;
  }

  return request;
}

/** Base fields shared by every referral request (the per-row fields are added by the caller). */
export type CuwReferralBaseInput = Pick<
  CuwDecisionFormInput,
  "applicationNo" | "partyId" | "roleType" | "screenType" | "createdBy" | "taskId" | "instanceId"
> & {
  userId?: string;
};

/**
 * Raise Referral: one `uw-decision` request per selected referral row, sent together as an array.
 * Each item carries `reason`, `referTo`, `uwRemarks` and (when entered) `assignedTo`.
 */
export function buildCuwUwReferralRequests(
  base: CuwReferralBaseInput,
  rows: CuwReferralRowInput[],
): CuwUwDecisionRequest[] {
  const taskIds = getDrsTaskIds();
  const taskId = base.taskId?.trim() || taskIds.taskId;
  const instanceId = base.instanceId?.trim() || taskIds.instanceId;
  const userId = base.userId?.trim() || base.createdBy?.trim() || getSessionUser()?.username || "";
  return rows.map((row) => {
    const request: CuwUwDecisionRequest = {
      applicationNo: base.applicationNo,
      partyId: base.partyId,
      roleType: base.roleType,
      lob: CUW_LOB,
      level: "member",
      screenType: base.screenType,
      decision: "REFERRAL",
      decisionCode: "REFERRAL",
      uwRemarks: row.remarks.trim(),
      reason: row.reason,
      referTo: row.target,
      userId,
      createdBy: base.createdBy,
      ...(taskId ? { taskId } : {}),
      ...(instanceId ? { instanceId } : {}),
    };
    const assignedTo = row.assignedTo.trim();
    if (assignedTo) request.assignedTo = assignedTo;
    return request;
  });
}

/** Action sent as `action` to the `parallel-decision` API. */
export type CuwParallelDecisionAction = "OPINION" | "COUNTER_SIGN" | "RAISE_REFERRAL";

/** One `parallelDecision` item: who the case is referred to and (optionally) who it is assigned to. */
export interface CuwParallelDecisionItem {
  referTo: {
    referValue: string;
    description: string;
    referName: string;
    remarks: string;
    reason: string;
  };
  assignedTo?: {
    name: string;
    description: string;
    value: string;
  };
}

/** Request of the CUW `parallel-decision` API (`/api/v1/drs/parallel-decision`). */
export interface CuwParallelDecisionRequest {
  screenType: string;
  lob: typeof CUW_LOB;
  parallelDecision: CuwParallelDecisionItem[];
  appNo: string;
  partyId: string;
  action: CuwParallelDecisionAction;
  /** Always sent, always an empty string. */
  decision: string;
  remarks: string;
  userId: string;
  taskId?: string;
  instanceId?: string;
  // Extra top-level object, not sent. Raise Referral only: the Refer To values (master CUW_REF_TO) of the selected rows.
  // refer_to?: string[];
}

export type CuwParallelDecisionBaseInput = Pick<CuwDecisionFormInput, "applicationNo" | "partyId" | "screenType"> & {
  userId: string;
  taskId?: string;
  instanceId?: string;
  remarks?: string;
};

/**
 * Behaviour of a Raise Referral row. The code that is sent (`referTo` / `referValue`) is always the `code` of the
 * master `misc` type CUW_REF_TO; the master has no field for behaviour, so the kind (found from the master value)
 * only tells the panel which rules apply to the row. A master value without a kind is still offered, as a plain
 * referral row.
 */
export const CUW_REFERRAL_KINDS = [
  "IT",
  "REINSURER",
  "HOD",
  "SR_UW",
  "HO_CMO",
  "CMO",
  "RISK",
  "ACCUITY",
  "CLAIM",
  "TELE_MER",
  "VIDEO_MER",
  "MMT_GRIEVANCE",
  "VMER",
  "RAISE_REQUIREMENT",
  "COPS",
] as const;

export type CuwReferralKind = (typeof CUW_REFERRAL_KINDS)[number];

/** Master `CUW_REF_TO` value (lower case) -> behaviour of its Raise Referral row. */
const CUW_REFERRAL_KIND_BY_MASTER_VALUE: Record<string, CuwReferralKind | undefined> = {
  it: "IT",
  reinsurer: "REINSURER",
  "hod opinion": "HOD",
  "sr uw opinion": "SR_UW",
  "ho cmo": "HO_CMO",
  cmo: "CMO",
  risk: "RISK",
  accuity: "ACCUITY",
  "cuw claim": "CLAIM",
  "tele mer": "TELE_MER",
  "video mer": "VIDEO_MER",
  "mmt grievance": "MMT_GRIEVANCE",
  mmt: "MMT_GRIEVANCE",
  vmer: "VMER",
  "raise requirement": "RAISE_REQUIREMENT",
  cops: "COPS",
};

/** One Raise Referral row from the master: `value` is the master code, `label` the master value. */
export interface CuwReferralOption {
  value: string;
  label: string;
  kind: CuwReferralKind | undefined;
}

/** Master code of each referral kind; "" when the master has no such entry. */
export type CuwReferralCodes = Record<CuwReferralKind, string>;

const normalizeReferralText = (text: string) => text.trim().toLowerCase().replace(/[\s_.-]+/g, " ");
const isNumericCode = (code: string) => /^\d+$/.test(code.trim());

/**
 * Raise Referral rows from the master `misc` type CUW_REF_TO, in master order (code = master code, label = master
 * value). The plain "HOD" / "Sr UW" values are Counter Sign values and are skipped. The master can list one value
 * twice (numeric and coded entries); the coded one is kept. Read at call time because the master data is only in
 * session after login.
 */
export function readCuwReferralOptions(): CuwReferralOption[] {
  const options: CuwReferralOption[] = [];
  const keys: string[] = [];
  for (const entry of getMasterList("misc", "CUW_REF_TO")) {
    if (entry.isActive !== "Y") continue;
    const label = entry.value ?? entry.description;
    if (assigneeRoleForReferTo(label) !== "") continue;
    const key = label.trim().toLowerCase();
    const option: CuwReferralOption = {
      value: entry.code,
      label,
      kind: CUW_REFERRAL_KIND_BY_MASTER_VALUE[key],
    };
    const index = keys.indexOf(key);
    if (index === -1) {
      keys.push(key);
      options.push(option);
    } else if (isNumericCode(options[index].value) && !isNumericCode(entry.code)) {
      options[index] = option;
    }
  }
  return options;
}

export function readCuwReferralCodes(options: CuwReferralOption[] = readCuwReferralOptions()): CuwReferralCodes {
  const codes: CuwReferralCodes = {
    IT: "",
    REINSURER: "",
    HOD: "",
    SR_UW: "",
    HO_CMO: "",
    CMO: "",
    RISK: "",
    ACCUITY: "",
    CLAIM: "",
    TELE_MER: "",
    VIDEO_MER: "",
    MMT_GRIEVANCE: "",
    VMER: "",
    RAISE_REQUIREMENT: "",
    COPS: "",
  };
  for (const option of options) {
    if (option.kind && codes[option.kind] === "") codes[option.kind] = option.value;
  }
  return codes;
}

/** Whether `code` is the master `CUW_REF_TO` code of a Raise Referral row. */
export function isCuwReferralCode(code: string): boolean {
  return code !== "" && readCuwReferralOptions().some((option) => option.value === code);
}

export function isCuwReferralKind(codes: CuwReferralCodes, target: string, kind: CuwReferralKind): boolean {
  return codes[kind] !== "" && target === codes[kind];
}

/** Behaviour of the referral row with this master code; undefined for a row without a known behaviour. */
export function cuwReferralKindOf(codes: CuwReferralCodes, target: string): CuwReferralKind | undefined {
  return CUW_REFERRAL_KINDS.find((kind) => isCuwReferralKind(codes, target, kind));
}

/**
 * The referral option a text refers to: "HOD" / "Refer to Sr.UW" / "CUW Claim Audit" -> the master entry
 * ("HOD Opinion" / "SR UW Opinion" / "CUW Claim"). Exact value first, then without a trailing "Opinion",
 * then by the value the text starts with.
 */
export function findCuwReferralOption(options: CuwReferralOption[], text: string): CuwReferralOption | undefined {
  const wanted = normalizeReferralText(text);
  if (wanted === "") return undefined;
  const labelOf = (option: CuwReferralOption) => normalizeReferralText(option.label);
  const bareOf = (option: CuwReferralOption) => labelOf(option).replace(/ opinion$/, "");
  return (
    options.find((option) => labelOf(option) === wanted) ??
    options.find((option) => bareOf(option) === wanted) ??
    options.find((option) => wanted.startsWith(`${bareOf(option)} `))
  );
}

/** Referral code of Sr UW Opinion from the master; "" when the master has none. */
export function cuwSrUwReferralCode(): string {
  return readCuwReferralCodes().SR_UW;
}

export function isCuwSrUwReferral(target: string): boolean {
  return isCuwReferralKind(readCuwReferralCodes(), target, "SR_UW");
}

/** Referral rows whose Refer To is an opinion (Sr UW Opinion / HOD Opinion); every other row is a plain referral. */
const isOpinionReferral = (codes: CuwReferralCodes, target: string) =>
  isCuwReferralKind(codes, target, "SR_UW") || isCuwReferralKind(codes, target, "HOD");

function toParallelDecisionRequest(
  base: CuwParallelDecisionBaseInput,
  action: CuwParallelDecisionAction,
  parallelDecision: CuwParallelDecisionItem[],
  // referTo?: string[],
): CuwParallelDecisionRequest {
  const taskIds = getDrsTaskIds();
  const taskId = base.taskId?.trim() || taskIds.taskId;
  const instanceId = base.instanceId?.trim() || taskIds.instanceId;
  const userId = base.userId?.trim() || getSessionUser()?.username || "";
  return {
    screenType: base.screenType,
    lob: CUW_LOB,
    parallelDecision,
    appNo: base.applicationNo,
    partyId: base.partyId,
    action,
    decision: "",
    remarks: base.remarks !== undefined ? base.remarks : " ",
    userId,
    ...(taskId ? { taskId } : {}),
    ...(instanceId ? { instanceId } : {}),
    // ...(referTo ? { refer_to: referTo } : {}),
  };
}

// const referToOf = (items: CuwParallelDecisionItem[]) => items.map((item) => item.referTo.referName);

/** Master `CUW_REF_CVT_RSN` code of the Reason picked on the COPS row; "" when none is picked or it is not in the master. */
function copsReasonCode(reason: string): string {
  const wanted = reason.trim();
  if (wanted === "") return "";
  const entry = getMasterList("misc", "CUW_REF_CVT_RSN").find(
    (item) => item.isActive === "Y" && (item.value ?? item.description) === wanted,
  );
  return entry?.code ?? "";
}

/**
 * Raise Referral: selected rows -> `parallel-decision` requests. `action` is one value per request, so
 * Sr UW / HOD Opinion rows are sent as OPINION and the other rows as RAISE_REFERRAL (one request each, when present).
 * A COPS row sends its Reason code (CUW_REF_CVT_RSN) as `referTo.referValue`.
 */
export function buildCuwReferralParallelDecisionRequests(
  base: CuwParallelDecisionBaseInput,
  rows: (CuwReferralRowInput & { label: string })[],
): CuwParallelDecisionRequest[] {
  const codes = readCuwReferralCodes();
  const toItem = (row: CuwReferralRowInput & { label: string }): CuwParallelDecisionItem => {
    const assignedTo = row.assignedTo.trim();
    const ntid = row.assignedToNtid?.trim() ?? "";
    // COPS row: the selected Reason code (CUW_REF_CVT_RSN) is sent as `referValue`; without a reason it stays the row code
    const referValue = isCuwReferralKind(codes, row.target, "COPS") ? copsReasonCode(row.reason) || row.target : row.target;
    return {
      referTo: {
        referValue,
        description: row.label,
        referName: row.label,
        remarks: row.remarks.trim(),
        reason: row.reason,
      },
      ...(assignedTo ? { assignedTo: { name: assignedTo, description: assignedTo, value: ntid } } : {}),
    };
  };
  const opinions = rows.filter((row) => isOpinionReferral(codes, row.target)).map(toItem);
  const referrals = rows.filter((row) => !isOpinionReferral(codes, row.target)).map(toItem);
  const requests: CuwParallelDecisionRequest[] = [];
  if (opinions.length > 0) requests.push(toParallelDecisionRequest(base, "OPINION", opinions));
  if (referrals.length > 0) {
    requests.push(toParallelDecisionRequest(base, "RAISE_REFERRAL", referrals));
  }
  return requests;
}

/** Counter Sign: Reason / Refer To / Assigned To / UW Remarks -> one `parallel-decision` request. */
export function buildCuwCounterSignParallelDecisionRequest(
  base: CuwParallelDecisionBaseInput,
  input: {
    reason: string;
    referTo: string;
    /** Master code of `referTo` (CUW_CS_REF_TO); sent as `referValue` when given. */
    referToCode?: string;
    assignedTo: string;
    assignedToNtid?: string;
    remarks: string;
  },
): CuwParallelDecisionRequest {
  return toParallelDecisionRequest({ ...base, remarks: input.remarks.trim() }, "COUNTER_SIGN", [
    {
      referTo: {
        referValue: input.referToCode || input.referTo,
        description: input.referTo,
        referName: input.referTo,
        remarks: input.remarks.trim(),
        reason: input.reason,
      },
      assignedTo: { name: input.assignedTo, description: input.assignedTo, value: input.assignedToNtid?.trim() ?? "" },
    },
  ]);
}

/** Fixed request value for the CUW screen. */
export const CUW_UW_DECISION_SCREEN_TYPE = "CUW";


/**
 * DTO -> domain list. Accepts a bare object, an array, or either one wrapped in `{ data }`
 * (Raise Referral returns one saved decision per referral); throws when it is none of these.
 */
export function mapCuwUwDecisions(payload: unknown): CuwUwDecisionResult[] {
  const root = isRecord(payload) && "data" in payload ? payload.data : payload;
  if (Array.isArray(root)) return root.map((item) => mapCuwUwDecision(item));
  return [mapCuwUwDecision(root)];
}

/** DTO -> domain. Accepts the bare object or one wrapped in `{ data }`; throws when it is neither. */
export function mapCuwUwDecision(payload: unknown): CuwUwDecisionResult {
  const root = isRecord(payload) ? payload : null;
  const dto = root && isRecord(root.data) ? root.data : root;
  if (!dto) throw new Error("CUW UW decision response is not in the expected format.");
  return {
    uwDecisionId: readText(dto.uwDecisionId),
    level: readText(dto.level),
    screenType: readText(dto.screenType),
    applicationNumber: readText(dto.applicationNumber),
    partyId: readText(dto.partyId),
    roleType: readText(dto.roleType),
    caseUwDecision: readText(dto.caseUwDecision),
    decision: readText(dto.decision),
    decisionCode: readText(dto.decisionCode),
    uwRemarks: readText(dto.uwRemarks),
    reasons: readText(dto.reasons),
    outlier: readText(dto.outlier),
    smokerStatus: readText(dto.smokerStatus),
    createdAt: readText(dto.createdAt),
    createdBy: readText(dto.createdBy),
    updatedAt: readText(dto.updatedAt),
    updatedBy: readText(dto.updatedBy),
  };
}

/* ------------------------------------------------------------------ */
/* CUW: assignee users                                                  */
/* ------------------------------------------------------------------ */

/**
 * "Assigned To" users for Raise Referral / Counter Sign. The users-by-role API returns the people of one role
 * (HOD or Sr UW); the dropdown shows each user's `fullName`.
 */

export interface CuwAssigneeOption {
  value: string;
  label: string;
  /** The user's NTID (`users[].ntid`); sent as `assignedTo.value` in the `parallel-decision` request. */
  ntid: string;
}

/** `roleName` path value sent to the users-by-role API. */
export const CUW_ASSIGNEE_ROLE = {
  HOD: "HOD",
  SR_UW: "SRUW",
  CMO: "CMO",
  HO_CMO: "HOCMO",
} as const;

/** Role whose users are listed for a Counter Sign "Refer To" value ("HOD" / "Sr UW"); "" when none. */
export function assigneeRoleForReferTo(referTo: string): string {
  const key = referTo.trim().toLowerCase().replace(/[\s_.-]+/g, " ");
  if (key === "hod" || key === "ref hod") return CUW_ASSIGNEE_ROLE.HOD;
  if (key === "sr uw" || key === "sruw" || key === "sr_uw" || key === "senior uw" || key === "ref sruw" || key === "ref sr uw") return CUW_ASSIGNEE_ROLE.SR_UW;
  return "";
}

/** Role whose users are listed for a Raise Referral row code; "" when the row is not assignable. */
export function assigneeRoleForReferralRow(target: string): string {
  const codes = readCuwReferralCodes();
  if (isCuwReferralKind(codes, target, "HOD")) return CUW_ASSIGNEE_ROLE.HOD;
  if (isCuwReferralKind(codes, target, "SR_UW")) return CUW_ASSIGNEE_ROLE.SR_UW;
  if (isCuwReferralKind(codes, target, "CMO")) return CUW_ASSIGNEE_ROLE.CMO;
  if (isCuwReferralKind(codes, target, "HO_CMO")) return CUW_ASSIGNEE_ROLE.HO_CMO;
  return "";
}

/** Maps the users-by-role response (`data.users[].fullName` / `ntid`) to dropdown options. */
export function mapUsersByRole(payload: unknown): CuwAssigneeOption[] {
  if (!isRecord(payload)) return [];
  const root = isRecord(payload.data) ? payload.data : payload;
  let users: unknown[] = [];
  if (Array.isArray(root.users)) {
    users = root.users;
  } else if (Array.isArray(payload.data)) {
    users = payload.data;
  } else if (Array.isArray(root.data)) {
    users = root.data;
  }
  return users.flatMap((user) => {
    if (!isRecord(user)) return [];
    const fullName =
      (typeof user.fullName === "string" && user.fullName.trim()) ||
      (typeof user.name === "string" && user.name.trim()) ||
      (typeof user.userName === "string" && user.userName.trim()) ||
      (typeof user.userFullName === "string" && user.userFullName.trim()) ||
      (typeof user.username === "string" && user.username.trim()) ||
      "";
    const ntid =
      (typeof user.ntid === "string" && user.ntid.trim()) ||
      (typeof user.userId === "string" && user.userId.trim()) ||
      (typeof user.id === "string" && user.id.trim()) ||
      (typeof user.username === "string" && user.username.trim()) ||
      "";
    return fullName ? [{ value: fullName, label: fullName, ntid }] : [];
  });
}

/** One row of the Reinsurer referral response (`reinsurerDetails[]`), listed in Reinsurer Details. */
export interface ReinsurerReferralRow {
  partyId: string;
  code: string;
  systemName: string;
  uwName: string;
}

/** Request of the Reinsurer referral fetch API: `{ applicationNumber, lob, partyId }`. */
export interface ReinsurerReferralRequest {
  applicationNumber: string;
  lob: typeof CUW_LOB;
  partyId: string;
}

/** What the UI uses of the Reinsurer referral response: `reinsurerDetails[]`, `documents[]`, and `referralSheet`. */
export interface ReinsurerReferralData {
  reinsurers: ReinsurerReferralRow[];
  documents: ReinsurerReferralDocument[];
  referralSheet?: ReferralSheetForm | null;
  raw?: unknown;
}

/** One document of the Reinsurer referral response (`documents[]`), listed in Assign Documents. */
export interface ReinsurerReferralDocument {
  udsUrnNumber: string;
  fileName: string;
  url: string;
  selected: boolean;
}

/** Maps `documents[]` of the reinsurer-referral response (the only part the UI uses); rows without a file name are dropped. */
export function mapReinsurerReferralDocuments(payload: unknown): ReinsurerReferralDocument[] {
  if (!isRecord(payload)) return [];
  const root = isRecord(payload.data) ? payload.data : payload;
  if (!Array.isArray(root.documents)) return [];
  return root.documents.flatMap((doc) => {
    if (!isRecord(doc)) return [];
    const fileName = typeof doc.fileName === "string" ? doc.fileName.trim() : "";
    if (!fileName) return [];
    return [
      {
        udsUrnNumber: typeof doc.udsUrnNumber === "string" ? doc.udsUrnNumber : "",
        fileName,
        url: typeof doc.url === "string" ? doc.url : "",
        selected: doc.selected === true,
      },
    ];
  });
}

/** Maps `reinsurerDetails[]` (rows without a code are dropped) and `documents[]` of the reinsurer-referral response. */
export function mapReinsurerReferral(payload: unknown): ReinsurerReferralData {
  const root = isRecord(payload) && isRecord(payload.data) ? payload.data : payload;
  const rawRows = isRecord(root) && Array.isArray(root.reinsurerDetails) ? root.reinsurerDetails : [];
  const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
  const reinsurers = rawRows.flatMap((row): ReinsurerReferralRow[] => {
    if (!isRecord(row)) return [];
    const code = text(row.code);
    if (!code) return [];
    return [
      {
        partyId: text(row.partyId),
        code,
        systemName: text(row.reinsurerNameSystem),
        uwName: text(row.reinsurerNameUw),
      },
    ];
  });
  return {
    reinsurers,
    documents: mapReinsurerReferralDocuments(payload),
    referralSheet: mapReferralSheetForm(payload),
    raw: payload,
  };
}

/* ------------------------------------------------------------------ */
/* CUW: DRS record, members, submitted decision, validation, masters    */
/* ------------------------------------------------------------------ */

/* ---- Types ---- */

export interface ClaimAuditRow {
  id: string;
  policyNo: string;
  productCode: string;
  claimKey: string;
  canonicalId: string;
  patientName: string;
  ailment: string;
  claimType: string;
  subType: string;
  intimationDate: string;
  doa: string;
  dod: string;
  status: string;
}

export interface SpecialRemarksRow {
  id: string;
  comments: string;
  updatedDate: string;
  updatedBy: string;
}

export interface UwGuidelineRow {
  reason: string;
  remark: string;
  systemAction: string;
  justificationReason: string;
  justificationRemark: string;
}

export interface CuwSdtRow {
  financialDecision: string;
  medicalDecision: string;
  lumiqDecision: string;
  grievanceHistoryCount: number;
  claimAuditCount: number;
  uwGuidelinesCount: number;
  specialRemarksCount: number;
}

export interface CuwBreStatusChip {
  label: string;
  count: number;
}

export interface CuwBreData {
  breCode: string;
  initialDiscrepancy: string[];
  finalDiscrepancy: string[];
  statusChips: CuwBreStatusChip[];
  /** Headers of the "View Detail" comparison table (`latestBreDecision.columns`). */
  detailHeaders: { label: string; initial: string; final: string };
  /** Initial vs Final rows for the "View Detail" dialog (`latestBreDecision.rows`). */
  detailRows: ComparisonRow[];
}

/** Sections shown in the DRS dialogs; each one is driven by its `data.sections[]` entry. */
export interface CuwGrievanceSection {
  title: string;
  columns: Column<GrievanceHistoryRow>[];
  rows: GrievanceHistoryRow[];
}

export interface CuwClaimAuditSection {
  title: string;
  columnHeaders: Partial<Record<keyof ClaimAuditRow, string>>;
  rows: ClaimAuditRow[];
}

export interface CuwSpecialRemarksSection {
  title: string;
  columnHeaders: Partial<Record<keyof SpecialRemarksRow, string>>;
  rows: SpecialRemarksRow[];
}

/** `sections[preIssuanceRequests]`: the Pre Issuance Requests table (Pre Issuance screens only). */
export interface CuwPreIssuanceRequestsSection {
  title: string;
  columnHeaders: Partial<Record<keyof PreIssuanceRequestRow, string>>;
  rows: PreIssuanceRequestRow[];
}

export interface CuwUwGuidelinesSection {
  title: string;
  rows: UwGuidelineRow[];
  /** `uwGuidelines.justificationChoices`; undefined = component default. */
  justificationReasons?: string[];
}

export interface CuwDialogSections {
  grievanceHistory: CuwGrievanceSection;
  claimAudit: CuwClaimAuditSection;
  specialRemarks: CuwSpecialRemarksSection;
  uwGuidelines: CuwUwGuidelinesSection;
}

export interface CuwSubmittedField {
  label: string;
  value: string;
  wide?: boolean;
}

export interface CuwSubmittedCounterOfferRow {
  id: string;
  productName: string;
  isRider: boolean;
  productType: string;
  type: string;
  bstdCode: string;
  sa: string;
  changedSa: string;
  pt: string;
  changedPt: string;
  loadingClass: string;
  loadingReason: string;
}

export interface CuwSubmittedGuideline {
  reason: string;
  remark: string;
  systemAction: string;
  justificationReason: string;
  justificationRemark: string;
}

/* ---- Decision-validation (UW Guidelines) domain types ---- */

export type CuwGuidelineCategory = "justification" | "checklist" | "hardAlert" | "softAlert";

export interface CuwJustificationOption {
  code: string;
  text: string;
  /** `justificationReason[].selectedBefore`: true = the reason was picked earlier, so the dropdown is prefilled. */
  selectedBefore?: boolean;
  /** `justificationReason[].reasonRemark`: the remark saved with the reason picked earlier. */
  reasonRemark?: string;
}

/**
 * `partyValidations[].validations[].validationType`: J = justification (reason + mandatory remark), V = display only,
 * C = checklist (every answer must be Yes).
 */
export type CuwValidationType = "J" | "V" | "C";

/** One UW Guidelines table row, produced by the validation mapper. */
export interface CuwValidationRow {
  validationId: string;
  category: CuwGuidelineCategory;
  /** `partyValidations[].partyId` / `memberType` of the party the row belongs to; only set for `partyValidations` rows. */
  partyId?: string;
  memberType?: string;
  /** Only set for rows of `partyValidations`; absent rows keep the category behaviour. */
  validationType?: CuwValidationType;
  reason: string;
  remark: string;
  /** Hard alert / justification action; empty when the API sends none. */
  systemAction: string;
  /** Dropdown options; only populated for the justification and checklist categories. */
  justificationOptions: CuwJustificationOption[];
}

/** One party-level validation failure (`partyValidations[].validations[]`), shown in the Validations modal. */
export interface CuwPartyValidationRow {
  memberType: string;
  reason: string;
  remarks: string;
}

export interface CuwValidationResult {
  applicationNo: string;
  correlationId: string;
  success: boolean;
  /** `blocker` = "Y": the user is blocked from doing anything; `blockerMessage` is shown instead. */
  blocker: boolean;
  blockerMessage: string;
  referralRequired: boolean;
  counterSignRequired: boolean;
  mandatoryReferTo?: string;
  /** Justification rows first, then checklist, hard alerts and soft alerts. */
  rows: CuwValidationRow[];
  /** Party-level failures (same shape as the DVT validation API); any entry stops the submit. */
  partyValidations: CuwPartyValidationRow[];
}

/** A validation row together with what the user saved for it. */
export interface CuwSavedValidationRow extends CuwValidationRow {
  selectedReasonCode: string;
  justificationRemark: string;
}

export interface CuwValidationPartyDecision {
  partyId: string;
  decision: string;
  /** Raise Referral: the master CUW_REF_TO codes of the selected Refer To rows; `[]` for every other decision. */
  referTo: string[];
  /** Always sent: the Decision Details rows for Borderline Standard / Counter Offer / Extra Premium, else the member's products. */
  products: CuwValidationProduct[];
}

export interface CuwValidationRequest {
  userId: string;
  role: string;
  applicationNo: string;
  partyDecision: CuwValidationPartyDecision[];
}

export interface CuwSubmittedDecision {
  decisionCode: string;
  remarks: string;
  fields: CuwSubmittedField[];
  reconsiderationFields: CuwSubmittedField[];
  counterOfferRows: CuwSubmittedCounterOfferRow[];
  showBstdColumn: boolean;
  reinsurerRows: { code: string; systemName: string; uwName: string }[];
  documentRows: { name: string; assigned: boolean[] }[];
  guidelines: CuwSubmittedGuideline[];
  /** UW Guidelines rows from the validation API with saved justifications (absent on older snapshots). */
  validationRows?: CuwSavedValidationRow[];
  referralRows?: {
    target: string;
    label: string;
    selected: boolean;
    reason: string;
    remarks: string;
    assignedTo: string;
  }[];
  /** Raise Referral -> MMT Grievance: number of grievances raised from the Raise Grievance screen. */
  grievancesRaised?: number;
}

export interface CuwUwData {
  breOverallDecision: string;
  breOverallRemarks: string;
  submittedDecision?: CuwSubmittedDecision;
}

/** One `product_details.value.rows[]` entry of the member's applicant profile (Decision Details products). */
export interface CuwProductDetail {
  /** `productCode`, sent as `productCode` in the validation / `uw-decision` requests. */
  code: string;
  /** `productName` */
  name: string;
  /** `productType` other than "base" */
  isRider: boolean;
  /** `productType` of the row (e.g. "base"); sent as `lineType` in the `uw-decision` request. */
  productType: string;
  /** `sumAssured`, formatted for display ("â€”" when absent). */
  sa: string;
  /** `term`, "â€”" when absent. */
  pt: string;
}

export interface CuwDrsRecord {
  applicationNo: string;
  /** `partyId` of the member (`subSections[applicantProfile]`); "" when the payload has none. */
  partyId: string;
  /** `subSections[applicantProfile].lifeNumber` of the member; "" when absent. */
  lifeNumber: string;
  /** Envelope `transactionId`; "" when absent. */
  transactionId: string;
  /** `data.caseType` of the DRS payload (e.g. "Medical"); sent as `dataEntry` to the `uw_decision_mapping` master. "" when absent. */
  caseType: string;

  applicantName: string;
  applicationLabel: string;
  /** `data.rowDetails[]` exactly as returned by the API; rendered by ApplicantBanner. */
  rowDetails: BannerRowDetail[];
  /** `membersDetails[].photo` converted to a display URL; `null` when absent. */
  photoUrl: string | null;
  /** `data.cardDetails[]` mapped for the common `RiskCards` component. */
  riskCards: RiskCardData[];
  sdtRow: CuwSdtRow;
  breData: CuwBreData;
  /** Data for the Grievance / Claim Audit / Special Remarks / UW Guidelines dialogs. */
  sections: CuwDialogSections;
  /** Pre Issuance Requests table; undefined when the member's DRS has no `preIssuanceRequests` section. */
  preIssuanceRequests?: CuwPreIssuanceRequestsSection;
  uwData?: CuwUwData;
  requirements: RequirementItem[];
  /** `data.commonSection` / `data.membersDetails` exactly as returned; sent back when requirements are saved. */
  drsData: { commonSection: unknown; membersDetails: unknown };
  /** Distinct `membersDetails[].memberType` values; options for the requirement "Profile" field. */
  memberTypes: string[];
  /** `data.subSections[]` mapped for the Quick Links dialogs. */
  quickLinks: QuickLinksSubSections;
  /** `subSections[applicantProfile].product_details.value.rows[]` of the member. */
  products: CuwProductDetail[];
  /** Referral Sheet (Reinsurer) prefilled from this DRS member; the user edits it, no fetch API is called. */
  referralSheet: ReferralSheetForm;
  /** `subSections[pdrDetails]` of the member (SUW Reinstatement PDR page); undefined when the DRS has none. */
  pdr?: PdrDetails;
}

/* ------------------------------------------------------------------ */
/* Mapper helpers                                                        */
/* ------------------------------------------------------------------ */

function str(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean" || typeof v === "bigint") return String(v);
  if (Array.isArray(v)) return v.map(str).join(",");
  return "";
}

/** The named entry of a `sections[]` / `commonSection[]` list. */
function findSectionEntry(sections: unknown, name: string): Record<string, unknown> | null {
  if (!Array.isArray(sections)) return null;
  return sections.filter(isRecord).find((s) => s.name === name) ?? null;
}

/** `value` of a named section from `membersDetails[].sections[]`. */
function findSectionValue(sections: unknown, name: string): unknown {
  return findSectionEntry(sections, name)?.value ?? null;
}

/** Pass `data.rowDetails[]` through unchanged (normalising only name/value to strings). */
function mapRowDetails(rowDetails: unknown): BannerRowDetail[] {
  if (!Array.isArray(rowDetails)) return [];
  return rowDetails.filter(isRecord).map((row, index) => ({
    id: typeof row.id === "number" || typeof row.id === "string" ? row.id : index,
    label: typeof row.label === "string" ? row.label : undefined,
    fields: Array.isArray(row.fields)
      ? row.fields.filter(isRecord).map((f) => ({ name: str(f.name), value: str(f.value) }))
      : [],
  }));
}

/**
 * CUW rows: id 0 = member line (Name, App No., Member, demographics), 1 = product, 2 = riders, 3 = sum at risk.
 * Some payloads send Name / App No. as their own row and the member fields as the next row; fold that
 * into row 0 and renumber the rest so the product and rider rows keep their expected ids.
 */
function foldMemberRowDetails(rows: BannerRowDetail[]): BannerRowDetail[] {
  const hasField = (row: BannerRowDetail | undefined, ...names: string[]) =>
    row?.fields.some((f) => names.includes(f.name)) ?? false;
  const [first, second, ...rest] = rows;
  if (
    !first ||
    !second ||
    !hasField(first, "Name") ||
    hasField(first, "Member", "Profile") ||
    !hasField(second, "Member", "Profile")
  ) {
    return rows;
  }
  return [{ ...first, fields: [...first.fields, ...second.fields] }, ...rest].map((row, index) => ({
    ...row,
    id: index,
  }));
}

function mapCuwRowDetails(rowDetails: unknown): BannerRowDetail[] {
  return foldMemberRowDetails(mapRowDetails(rowDetails));
}

/** Display text of a mock cell that may be a string or a list of strings. */
function textOf(v: unknown): string {
  return Array.isArray(v) ? v.map(str).join(", ") : str(v);
}

function recordOf(v: unknown): Record<string, unknown> {
  return isRecord(v) ? v : {};
}

/** Value of the `{ name, value }` entry called `name`. */
function fieldValueOf(fields: unknown, name: string): string {
  const hit = recordList(fields).find((f) => str(f.name) === name);
  return str(hit?.value);
}

/** Zips positional header labels (`columns: (string | { label })[]`) onto the keys they describe. */
function headersByKey<K extends string>(
  keys: readonly K[],
  headers: unknown,
): Partial<Record<K, string>> {
  const out: Partial<Record<K, string>> = {};
  if (!Array.isArray(headers)) return out;
  keys.forEach((key, index) => {
    const text = headerText(headers[index]);
    if (text) out[key] = text;
  });
  return out;
}

/* ---- Risk cards ---- */

const CARD_TONES: Record<string, RiskCardData["tone"]> = {
  FINANCIAL: "danger",
  MEDICAL: "success",
  RISK_PARAMETERS: "danger",
};
// Only Financial / Medical show the "View â€¦" pill (Risk Parameters has the arrow only).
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

/** Map a single `cardDetails[]` entry to the common `RiskCardData`. */
function mapCard(raw: unknown): RiskCardData | null {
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

/* ---- BRE ---- */

const BRE_ROW_DIFF: Record<string, ComparisonRow["diff"]> = {
  decision: "value",
  discrepancy: "tokens",
};

/** BRE card status chips ("All" + one per requirement status) counted from the requirement rows. */
export function buildBreStatusChips(requirements: ReadonlyArray<{ status: string }>): CuwBreStatusChip[] {
  const statuses = ["Pending", "Received", "Accept", "Cancelled", "Reject", "Waived"];
  const chips: CuwBreStatusChip[] = [];
  if (requirements.length > 0) {
    chips.push({ label: "All", count: requirements.length });
    for (const label of statuses) {
      const count = requirements.filter((r) => (r.status || "").toLowerCase() === label.toLowerCase()).length;
      if (count > 0) {
        chips.push({ label, count });
      }
    }
  }
  return chips;
}

/**
 * Map `sections.latestBreDecision` â€” `code`, `columns` (table headers) and `rows`
 * (BRE Status / Decision / Remarks / Discrepancy / Timestamp, each with initial + final).
 */
function mapBreData(latestSection: unknown, requirements: unknown[]): CuwBreData {
  const latest = recordOf(latestSection);
  const columns = recordList(latest.columns);
  const rows = recordList(latest.rows);
  const header = (key: string, fallback: string) =>
    str(columns.find((c) => str(c.key) === key)?.header) || fallback;
  const discrepancy = rows.find((r) => str(r.id) === "discrepancy");
  // Final BRE decision of the latest BRE section; `code` is only a fallback when the row is empty.
  const finalDecision = textOf(rows.find((r) => str(r.id) === "decision")?.final);

  // Status chips from the requirements array
  const chips = buildBreStatusChips(
    requirements.filter(isRecord).map((r) => ({ status: str(r.status) })),
  );

  return {
    breCode: finalDecision || str(latest.code),
    initialDiscrepancy: splitDiscrepancies(textOf(discrepancy?.initial)),
    finalDiscrepancy: splitDiscrepancies(textOf(discrepancy?.final)),
    statusChips: chips,
    detailHeaders: {
      label: header("label", "BRE"),
      initial: header("initial", "Initial BRE"),
      final: header("final", "Final BRE"),
    },
    detailRows: rows.map((r) => {
      const id = str(r.id);
      const format = id === "timestamp" ? formatBreTimestamp : (s: string) => s;
      return {
        label: str(r.label),
        initial: format(textOf(r.initial)),
        final: format(textOf(r.final)),
        diff: BRE_ROW_DIFF[id],
      };
    }),
  };
}

/* ---- Dialog sections ---- */

/** Column order of `grievanceHistory.columns` (headers are positional in the API). */
const GRIEVANCE_COLUMN_KEYS = [
  "userName",
  "profile",
  "fupCode",
  "grievanceRemarks",
  "raisedDate",
  "tpaRemark",
] as const;

const GRIEVANCE_DEFAULT_HEADERS: Record<string, string> = {
  userName: "User Name",
  profile: "Profile",
  fupCode: "FUP Code",
  grievanceRemarks: "Grievance Raised Remark",
  raisedDate: "Grievance Raised Date",
  tpaRemark: "TPA Remarks",
};

/** Row field -> API row key. */
const GRIEVANCE_SOURCE_KEYS: Record<Exclude<keyof GrievanceHistoryRow, "grievanceTag">, string> = {
  userName: "userName",
  profile: "userRole",
  fupCode: "fupCode",
  grievanceRemarks: "grievanceRaisedRemark",
  tpaRemark: "tpaRemarks",
  raisedDate: "grievanceRaisedDate",
  updatedDate: "updatedDate",
  raisedBy: "raisedBy",
  updatedBy: "updatedBy",
};

function mapGrievanceSection(value: unknown): CuwGrievanceSection {
  const section = recordOf(value);
  const headers = headersByKey(GRIEVANCE_COLUMN_KEYS, section.columns);
  const text = (row: Record<string, unknown>, key: Exclude<keyof GrievanceHistoryRow, "grievanceTag">) =>
    str(row[GRIEVANCE_SOURCE_KEYS[key]]);
  return {
    title: str(section.title) || "Grievance History",
    columns: GRIEVANCE_COLUMN_KEYS.map((key) => ({
      key,
      header: headers[key] ?? GRIEVANCE_DEFAULT_HEADERS[key] ?? key,
    })),
    rows: recordList(section.rows).filter(hasValues).map((r) => ({
      userName: text(r, "userName"),
      fupCode: text(r, "fupCode"),
      profile: text(r, "profile"),
      grievanceRemarks: text(r, "grievanceRemarks"),
      tpaRemark: text(r, "tpaRemark"),
      raisedDate: text(r, "raisedDate"),
      updatedDate: text(r, "updatedDate"),
      raisedBy: text(r, "raisedBy"),
      updatedBy: text(r, "updatedBy"),
    })),
  };
}

/** Column order of `claimAudit.columns`. */
const CLAIM_AUDIT_COLUMN_KEYS = [
  "policyNo",
  "productCode",
  "claimKey",
  "canonicalId",
  "patientName",
  "ailment",
  "claimType",
  "subType",
  "intimationDate",
  "doa",
  "dod",
  "status",
] as const;

/** A claim-audit row is empty when the API sends the placeholder row with blank values only. */
const hasValues = (row: Record<string, unknown>) => Object.values(row).some((v) => str(v) !== "");

function mapClaimAuditSection(value: unknown): CuwClaimAuditSection {
  const section = recordOf(value);
  return {
    title: str(section.title) || "Claim Audit",
    columnHeaders: headersByKey(CLAIM_AUDIT_COLUMN_KEYS, section.columns),
    rows: recordList(section.rows)
      .filter(hasValues)
      .map((r, index) => ({
        id: str(r.id) || str(r.claimId) || String(index + 1),
        policyNo: str(r.policyNumber),
        productCode: str(r.productCode),
        claimKey: str(r.claimKey),
        canonicalId: str(r.canonicalId),
        patientName: str(r.patientName),
        ailment: str(r.ailmentForCommunication),
        claimType: str(r.claimType),
        subType: str(r.subtype),
        intimationDate: str(r.intimationDate),
        doa: str(r.doa),
        dod: str(r.dod),
        status: str(r.decisionStatus),
      })),
  };
}

/**
 * Rows of the claim-audit list API, using the same row keys as the DRS `claimAudit.rows`.
 * Accepts `{ data: { rows } }`, `{ data: [...] }`, `{ rows }` or a bare array; titles / headers stay from `fallback`.
 */
export function mapClaimAuditListPayload(
  payload: unknown,
  fallback: CuwClaimAuditSection,
): CuwClaimAuditSection {
  const root = recordOf(payload);
  const body = root.data ?? payload;
  const list = Array.isArray(body) ? body : recordOf(body).rows;
  return { ...fallback, rows: mapClaimAuditSection({ rows: list }).rows };
}

/** Column order of `specialRemarks.columns`. */
const SPECIAL_REMARKS_COLUMN_KEYS = ["comments", "updatedDate", "updatedBy"] as const;

function mapSpecialRemarksSection(value: unknown): CuwSpecialRemarksSection {
  const section = recordOf(value);
  return {
    title: str(section.title) || "Special Remarks",
    columnHeaders: headersByKey(SPECIAL_REMARKS_COLUMN_KEYS, section.columns),
    rows: recordList(section.rows).filter(hasValues).map((r, index) => ({
      id: str(r.id) || String(index + 1),
      comments: str(r.comments),
      updatedDate: str(r.updatedDate),
      updatedBy: str(r.updatedBy),
    })),
  };
}

/** Column order of `preIssuanceRequests.columns` (the trailing "View Change Details" header is optional). */
const PRE_ISSUANCE_COLUMN_KEYS = [
  "callLogDate",
  "serviceCallId",
  "ct",
  "st",
  "callDetails",
  "userPool",
  "source",
  "changeDetails",
] as const;

function mapPreIssuanceRequestsSection(value: unknown): CuwPreIssuanceRequestsSection {
  const section = recordOf(value);
  return {
    title: str(section.title) || "Pre Issuance Requests",
    columnHeaders: headersByKey(PRE_ISSUANCE_COLUMN_KEYS, section.columns),
    rows: recordList(section.rows).map((r, index) => ({
      id: str(r.id) || str(r.serviceCallId) || String(index + 1),
      callLogDate: str(r.callLogDate),
      serviceCallId: str(r.serviceCallId),
      ct: str(r.ct),
      st: str(r.st),
      callDetails: str(r.callDetails),
      userPool: str(r.userPool),
      source: str(r.source),
      changeDetails: recordList(r.changeDetails).map((c) => ({
        fieldName: str(c.fieldName),
        oldValue: str(c.oldValue),
        newValue: str(c.newValue),
      })),
    })),
  };
}

function mapUwGuidelinesSection(value: unknown): CuwUwGuidelinesSection {
  const section = recordOf(value);
  const choices = Array.isArray(section.justificationChoices)
    ? section.justificationChoices.map(str).filter(Boolean)
    : [];
  return {
    title: str(section.title) || "UW Guidelines",
    rows: recordList(section.reasons).filter(hasValues).map((r) => ({
      reason: str(r.reason),
      remark: str(r.remark),
      systemAction: str(r.systemAction),
      justificationReason: str(r.justificationReason),
      justificationRemark: str(r.justificationRemarks ?? r.justificationRemark),
    })),
    justificationReasons: choices.length > 0 ? choices : undefined,
  };
}

/** `sections.sdtDecision.fields` + the dialog row counts. */
function mapSdtRow(sdtSection: unknown, dialogs: CuwDialogSections): CuwSdtRow {
  const fields = recordOf(sdtSection).fields;
  return {
    financialDecision: fieldValueOf(fields, "Financial Decision"),
    medicalDecision: fieldValueOf(fields, "Medical Decision"),
    lumiqDecision: fieldValueOf(fields, "LumiQ Decision"),
    grievanceHistoryCount: dialogs.grievanceHistory.rows.length,
    claimAuditCount: dialogs.claimAudit.rows.length,
    uwGuidelinesCount: dialogs.uwGuidelines.rows.length,
    specialRemarksCount: dialogs.specialRemarks.rows.length,
  };
}

/* ------------------------------------------------------------------ */
/* Member list (one entry per object in `data.membersDetails[]`)         */
/* ------------------------------------------------------------------ */

export interface CuwMemberSummary {
  /** e.g. "Life Assured 1" â€” also the member id used in the DRS url and decision storage key */
  memberId: string;
  name: string;
  /** e.g. "31 yrs / Male / Graduate / PROF / CHENNAI" */
  demographics: string;
  /** `sections.caseUwDecision` "Case UW Decision" value ("" when none yet) */
  uwDecision: string;
}

/** `data` of the payload (the response envelope's `data`, or the bare payload). */
function payloadData(payload: unknown): Record<string, unknown> {
  const root = recordOf(payload);
  return isRecord(root.data) ? root.data : root;
}

function isProposerMember(member: Record<string, unknown>): boolean {
  const memberType = String(member.memberType ?? "").toLowerCase();
  if (memberType.includes("proposer") || memberType === "pr") return true;
  const lifeType = String(member.lifeType ?? "").toLowerCase();
  if (lifeType.includes("proposer") || lifeType === "pr") return true;
  if (Array.isArray(member.rowDetails)) {
    for (const row of member.rowDetails) {
      if (row && typeof row === "object" && Array.isArray((row as Record<string, unknown>).fields)) {
        for (const f of (row as Record<string, unknown>).fields as Record<string, unknown>[]) {
          if (String(f?.name).toLowerCase() === "member" && String(f?.value).toLowerCase().includes("proposer")) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

export function sortMembersLifeAssuredFirst(records: Record<string, unknown>[]): Record<string, unknown>[] {
  return [...records].sort((a, b) => {
    const aIsProposer = isProposerMember(a);
    const bIsProposer = isProposerMember(b);
    if (aIsProposer && !bIsProposer) return 1;
    if (!aIsProposer && bIsProposer) return -1;
    return 0;
  });
}

/** The per-member objects of the payload (`data.membersDetails[]`), sorted with Life Assured first. */
function memberRecords(payload: unknown): Record<string, unknown>[] {
  return sortMembersLifeAssuredFirst(recordList(payloadData(payload).membersDetails));
}

/** Member id of one `membersDetails[]` object: the "Member" field of `rowDetails` id 0 (e.g. "Life Assured 1"). */
function memberIdOf(member: Record<string, unknown>, index: number): string {
  const memberFields = mapCuwRowDetails(member.rowDetails).find((r) => r.id === 0)?.fields;
  return fieldValueOf(memberFields, "Member") || `Life Assured ${index + 1}`;
}

/** Member rows for the member selection screen, from `rowDetails` id 0 (name, member and demographics). */
export function mapCuwMembers(payload: unknown): CuwMemberSummary[] {
  return memberRecords(payload).map((data, index) => {
    const rows = mapCuwRowDetails(data.rowDetails);
    const memberFields = rows.find((r) => r.id === 0)?.fields;
    const detail = (name: string) => fieldValueOf(memberFields, name);
    const age = fieldValueOf(memberFields, "Age");
    const caseDecisionFields = recordOf(findSectionValue(data.sections, "caseUwDecision")).fields;
    return {
      memberId: memberIdOf(data, index),
      name: fieldValueOf(memberFields, "Name"),
      demographics: [
        age ? `${age} yrs` : "",
        detail("Gender"),
        detail("Education"),
        detail("Occupation"),
        detail("City, State"),
      ]
        .filter(Boolean)
        .join(" / "),
      uwDecision: fieldValueOf(caseDecisionFields, "Case UW Decision"),
    };
  });
}

/**
 * Loads the CUW DRS payload through `retailDrsApi` (same POST body as DVT: `applicationNo`, `roleType`,
 * `screenType`, `businessType`; the last three come from `drsTaskConfig` for the task's `roleType`,
 * e.g. CUW_TASK -> CUW_INFORMAL). Returns `null` on error. In mock mode the API serves the mock file.
 */
async function loadCuwPayload(applicationNo: string, roleType?: string): Promise<unknown> {
  const taskType = roleType?.trim() || getDrsRoleType() || "CUW";
  const [{ store }, { retailDrsApi }] = await Promise.all([
    import("../app/store"),
    import("./drsApi"),
  ]);
  // forceRefetch: the cached result (kept 60s after unsubscribe) would otherwise be served when the same
  // application is re-opened after claiming, so drs-data would not be called. In-flight requests are still shared.
  const request = store.dispatch(
    retailDrsApi.endpoints.getCuwDrsPayload.initiate({ applicationNo, taskType }, { forceRefetch: true }),
  );
  try {
    const result = await request;
    return result.error ? null : (result.data ?? null);
  } finally {
    request.unsubscribe();
  }
}

export async function fetchCuwMembers(applicationNo: string, roleType?: string): Promise<CuwMemberSummary[]> {
  if (!applicationNo) return [];
  const payload = await loadCuwPayload(applicationNo, roleType);
  return payload ? mapCuwMembers(payload) : [];
}

/** Product (id 1) and rider (id 2) rows of the first `membersDetails[]` object, for the member selection banner. */
export function mapCuwProductRowDetails(payload: unknown): BannerRowDetail[] {
  const firstMember = memberRecords(payload)[0];
  return mapCuwRowDetails(firstMember?.rowDetails).filter((row) => row.id === 1 || row.id === 2);
}

export async function fetchCuwProductRowDetails(applicationNo: string, roleType?: string): Promise<BannerRowDetail[]> {
  if (!applicationNo) return [];
  const payload = await loadCuwPayload(applicationNo, roleType);
  return payload ? mapCuwProductRowDetails(payload) : [];
}

/* ------------------------------------------------------------------ */
/* Public mapper                                                         */
/* ------------------------------------------------------------------ */

/**
 * Maps one member of `data.membersDetails[]` together with the case-level `data.commonSection[]`
 * (requirements and BRE decision). `memberId` (e.g. "Life Assured 2") picks the member; when it is
 * omitted or matches nothing, the first member is used.
 */
export function mapCuwDrsPayload(payload: unknown, memberId?: string): CuwDrsRecord {
  const root = payloadData(payload);
  const records = memberRecords(payload);
  const data =
    (memberId ? records.find((r, i) => memberIdOf(r, i) === memberId) : undefined) ?? records[0] ?? {};

  const applicationNo = str(root.applicationNo);
  const sections = Array.isArray(data.sections) ? data.sections : [];
  const commonSection = root.commonSection;

  // Requirements: `commonSection` rows (shared by all members)
  const requirementSection = findSectionEntry(commonSection, "requirementManagement");
  const requirementValue = requirementSection?.value;
  // Rows may sit on the section, on `value.rows` (as in the DVT payload) or be `value` itself.
  const rawReqs = recordList(
    requirementSection?.rows ??
      (isRecord(requirementValue) ? requirementValue.rows : requirementValue),
  );
  const requirements: RequirementItem[] = mapRawRequirementRows(rawReqs);

  const rowDetails = mapCuwRowDetails(data.rowDetails);
  const applicantName = fieldValueOf(rowDetails[0]?.fields, "Name");

  const riskCards: RiskCardData[] = Array.isArray(data.cardDetails)
    ? data.cardDetails.map(mapCard).filter((c): c is RiskCardData => c !== null)
    : [];

  const dialogSections: CuwDialogSections = {
    grievanceHistory: mapGrievanceSection(findSectionValue(sections, "grievanceHistory")),
    claimAudit: mapClaimAuditSection(findSectionValue(sections, "claimAudit")),
    specialRemarks: mapSpecialRemarksSection(findSectionValue(sections, "specialRemarks")),
    uwGuidelines: mapUwGuidelinesSection(findSectionValue(sections, "uwGuidelines")),
  };

  const caseDecisionFields = recordOf(findSectionValue(sections, "caseUwDecision")).fields;
  const caseDecisionVal =
    fieldValueOf(caseDecisionFields, "Case UW Decision") ||
    fieldValueOf(caseDecisionFields, "Decision");
  const caseRemarksVal =
    fieldValueOf(caseDecisionFields, "Case UW Remarks") ||
    fieldValueOf(caseDecisionFields, "Remarks");

  const applicantProfile = recordOf(
    recordList(data.subSections).find((s) => s.name === "applicantProfile")?.value,
  );
  const baseProducts: CuwProductDetail[] = recordList(
    recordOf(recordOf(applicantProfile.product_details).value).rows,
  ).map((r) => {
    const amount = str(r.sumAssured).trim();
    const term = str(r.term).trim();
    const rawProductType = str(r.productType).trim();
    const isRider = rawProductType.toLowerCase() === "rider";
    return {
      code: str(r.productCode),
      name: str(r.productName),
      isRider,
      productType: isRider ? "rider" : (rawProductType || "base"),
      sa: amount ? formatIndianCurrency(amount) : "—",
      pt: term || "—",
    };
  });
  // Riders: `previousPolicies.members[].ipru[].riderDetails[]` (members is an object or a list)
  const previousPolicies = recordOf(
    recordList(data.subSections).find((s) => s.name === "previousPolicies")?.value,
  );
  const policyMembers = Array.isArray(previousPolicies.members)
    ? recordList(previousPolicies.members)
    : [recordOf(previousPolicies.members)];
  const riderProducts: CuwProductDetail[] = policyMembers
    .flatMap((member) => recordList(member.ipru))
    .flatMap((policy) => recordList(policy.riderDetails))
    .filter((r) => str(r.riderName).trim() !== "")
    .map((r) => {
      const amount = str(r.sumAssured).trim();
      return {
        code: str(r.riderCode),
        name: str(r.riderName).trim(),
        isRider: true,
        productType: "rider",
        sa: amount ? formatIndianCurrency(amount) : "â€”",
        pt: "â€”",
      };
    });
  const products: CuwProductDetail[] = [
    ...baseProducts,
    ...riderProducts.filter((rider) => !baseProducts.some((base) => base.name === rider.name)),
  ];

  return {
    applicationNo,
    referralSheet: buildReferralSheetFromDrs({ applicationNo, member: data, members: records }),
    partyId: str(applicantProfile.partyId),
    lifeNumber: str(applicantProfile.lifeNumber),
    transactionId: str(root.transactionId),
    caseType: str(root.caseType),
    applicantName,
    applicationLabel: `App No. - ${applicationNo}`,
    rowDetails,
    photoUrl: memberPhotoToDataUrl(data.photo),
    riskCards,
    sdtRow: mapSdtRow(findSectionValue(sections, "sdtDecision"), dialogSections),
    breData: mapBreData(findSectionValue(commonSection, "latestBreDecision"), rawReqs),
    sections: dialogSections,
    ...(findSectionEntry(sections, "preIssuanceRequests")
      ? {
          preIssuanceRequests: mapPreIssuanceRequestsSection(
            findSectionValue(sections, "preIssuanceRequests"),
          ),
        }
      : {}),
    requirements,
    drsData: { commonSection: root.commonSection, membersDetails: records },
    memberTypes: readMemberTypes(records),
    quickLinks: {
      ...mapMembersQuickLinks(records),
      raiseGrievance: mapRaiseGrievance(data.subSections),
    },
    pdr: mapPdrDetails(data.subSections),
    products,
    uwData: {
      breOverallDecision: fieldValueOf(caseDecisionFields, "BRE Overall Decision"),
      breOverallRemarks: fieldValueOf(caseDecisionFields, "BRE Overall Remarks"),
      ...(caseDecisionVal
        ? {
            submittedDecision: {
              decisionCode: cuwDecisionCodeOfLabel(caseDecisionVal),
              remarks: caseRemarksVal,
              fields: [
                { label: "Case UW Decision", value: caseDecisionVal },
                ...(caseRemarksVal ? [{ label: "Remarks", value: caseRemarksVal, wide: true }] : []),
              ],
              reconsiderationFields: [],
              counterOfferRows: [],
              showBstdColumn: false,
              reinsurerRows: [],
              documentRows: [],
              guidelines: [],
              validationRows: dialogSections.uwGuidelines.rows.map((r, i) => ({
                validationId: String(i + 1),
                category: "justification" as const,
                reason: r.reason,
                remark: r.remark,
                systemAction: r.systemAction,
                selectedReasonCode: r.justificationReason,
                justificationRemark: r.justificationRemark,
                justificationOptions: (
                  dialogSections.uwGuidelines.justificationReasons ?? DEFAULT_JUSTIFICATION_REASONS
                ).map((t) => ({ code: t, text: t })),
              })),
            },
          }
        : {}),
    },
  };
}

/* ------------------------------------------------------------------ */
/* Service                                                               */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Submitted decision kept in the browser session (per application)      */
/* ------------------------------------------------------------------ */

function getSessionValue(key: string): string | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage.getItem(key);
}

function setSessionValue(key: string, value: string): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(key, value);
}

function removeSessionValue(key: string): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(key);
}

const submittedDecisionKey = (applicationNo: string) => `cuwSubmittedDecision:${applicationNo}`;

function isSubmittedDecision(v: unknown): v is CuwSubmittedDecision {
  return (
    isRecord(v) &&
    typeof v.decisionCode === "string" &&
    typeof v.remarks === "string" &&
    Array.isArray(v.fields) &&
    Array.isArray(v.guidelines)
  );
}

export function loadCuwSubmittedDecision(applicationNo: string): CuwSubmittedDecision | null {
  if (!applicationNo) return null;
  const raw = getSessionValue(submittedDecisionKey(applicationNo));
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isSubmittedDecision(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Fired on `window` whenever a held decision is saved or cleared, so open pages can refresh. */
export const CUW_DECISION_CHANGED_EVENT = "cuw-decision-changed";

function notifyDecisionChanged(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CUW_DECISION_CHANGED_EVENT));
}

export function saveCuwSubmittedDecision(
  applicationNo: string,
  decision: CuwSubmittedDecision,
): void {
  if (!applicationNo) return;
  setSessionValue(submittedDecisionKey(applicationNo), JSON.stringify(decision));
  notifyDecisionChanged();
}

/** Session key of one member's decision; the summary page and the member DRS page must agree on it. */
export function cuwMemberDecisionKey(applicationNo: string, memberId: string): string {
  return `${applicationNo}:${memberId}`;
}

export function clearCuwSubmittedDecision(applicationNo: string): void {
  if (!applicationNo) return;
  removeSessionValue(submittedDecisionKey(applicationNo));
  notifyDecisionChanged();
}

/** Drops every held decision (all applications / members); used when a case is opened afresh from the inbox. */
export function clearAllCuwSubmittedDecisions(): void {
  if (typeof window === "undefined") return;
  const prefix = submittedDecisionKey("");
  const keys: string[] = [];
  for (let i = 0; i < window.sessionStorage.length; i += 1) {
    const key = window.sessionStorage.key(i);
    if (key?.startsWith(prefix)) keys.push(key);
  }
  keys.forEach((key) => window.sessionStorage.removeItem(key));
}

/** DRS record of one member (`memberId`, e.g. "Life Assured 2"); the first member when omitted. */
export async function fetchCuwDrs(
  applicationNo: string,
  memberId?: string,
  roleType?: string,
): Promise<CuwDrsRecord | null> {
  const payload = await loadCuwPayload(applicationNo, roleType);
  if (!payload) return null;
  const record = mapCuwDrsPayload(payload, memberId);
  const sessionDecision = loadCuwSubmittedDecision(applicationNo) ?? undefined;
  const submittedDecision = sessionDecision ?? record.uwData?.submittedDecision ?? undefined;
  const resolvedAppNo = record.applicationNo || applicationNo;

  let updatedDialogSections = record.sections;
  let updatedSdtRow = record.sdtRow;
  if (submittedDecision?.validationRows && submittedDecision.validationRows.length > 0) {
    if (updatedDialogSections.uwGuidelines.rows.length === 0) {
      updatedDialogSections = {
        ...updatedDialogSections,
        uwGuidelines: {
          ...updatedDialogSections.uwGuidelines,
          rows: submittedDecision.validationRows.map((r) => ({
            reason: r.reason,
            remark: r.remark,
            systemAction: r.systemAction,
            justificationReason: r.selectedReasonCode || "",
            justificationRemark: r.justificationRemark || "",
          })),
        },
      };
      updatedSdtRow = {
        ...updatedSdtRow,
        uwGuidelinesCount: submittedDecision.validationRows.length,
      };
    }
  }

  return {
    ...record,
    applicationNo: resolvedAppNo,
    applicationLabel: `App No. - ${resolvedAppNo}`,
    sections: updatedDialogSections,
    sdtRow: updatedSdtRow,
    uwData: submittedDecision
      ? {
          breOverallDecision: record.uwData?.breOverallDecision ?? "",
          breOverallRemarks: record.uwData?.breOverallRemarks ?? "",
          submittedDecision,
        }
      : record.uwData,
  };
}

/* ------------------------------------------------------------------ */
/* Decision validation (mock until the real endpoint is available)       */
/* ------------------------------------------------------------------ */

/** Role sent with the CUW decision-validation request. */
const VALIDATION_ROLE = "CUW";

/** Order in which categories appear in the UW Guidelines table. */
const CATEGORY_ORDER: CuwGuidelineCategory[] = ["justification", "checklist", "hardAlert", "softAlert"];

export function toCuwValidationRequest(
  applicationNo: string,
  partyDecision: CuwValidationPartyDecision,
): CuwValidationRequest {
  return {
    userId: getSessionUser()?.username ?? "",
    role: VALIDATION_ROLE,
    applicationNo,
    partyDecision: [partyDecision],
  };
}

/** Request of the `uw-guidelines/save` API: the reasons / remarks the user picked for the UW Guidelines rows. */
export interface CuwUwGuidelinesSaveRequest {
  applicationNo: string;
  lob: typeof CUW_LOB;
  role: string;
  userId: string;
  partyValidations: {
    partyId: string;
    memberType: string | null;
    validations: {
      validationId: number;
      validationType: CuwValidationType;
      action: string | null;
      selectedReasonCode: number;
      reasonRemarks: string;
    }[];
  }[];
}

/**
 * Domain -> `uw-guidelines/save` request. Only the justification (J) and checklist (C) rows of `partyValidations`
 * with a picked reason are sent, grouped by party. Returns `null` when there is nothing to save.
 */
export function toCuwUwGuidelinesSaveRequest(
  applicationNo: string,
  rows: CuwSavedValidationRow[],
): CuwUwGuidelinesSaveRequest | null {
  const parties = new Map<string, CuwUwGuidelinesSaveRequest["partyValidations"][number]>();
  for (const row of rows) {
    const validationId = Number(row.validationId);
    const selectedReasonCode = Number(row.selectedReasonCode);
    if (
      !row.partyId ||
      (row.validationType !== "J" && row.validationType !== "C") ||
      row.selectedReasonCode === "" ||
      !Number.isFinite(validationId) ||
      !Number.isFinite(selectedReasonCode)
    ) {
      continue;
    }
    let party = parties.get(row.partyId);
    if (!party) {
      party = { partyId: row.partyId, memberType: row.memberType || null, validations: [] };
      parties.set(row.partyId, party);
    }
    party.validations.push({
      validationId,
      validationType: row.validationType,
      action: row.systemAction || null,
      selectedReasonCode,
      reasonRemarks: row.justificationRemark,
    });
  }
  if (parties.size === 0) return null;
  return {
    applicationNo,
    lob: CUW_LOB,
    role: VALIDATION_ROLE,
    userId: getSessionUser()?.username ?? "",
    partyValidations: [...parties.values()],
  };
}

function recordList(v: unknown): Record<string, unknown>[] {
  return Array.isArray(v) ? v.filter(isRecord) : [];
}

function mapOptionRows(v: unknown, category: "justification" | "checklist"): CuwValidationRow[] {
  return recordList(v).map((j) => ({
    validationId: str(j.validationId),
    category,
    reason: str(j.justificationReason),
    remark: str(j.justificationRemarks),
    systemAction: str(j.action),
    justificationOptions: recordList(j.reason).map((o) => ({
      code: str(o.reasonCode),
      text: str(o.reasonText),
    })),
  }));
}

function mapAlertRows(v: unknown, category: "hardAlert" | "softAlert"): CuwValidationRow[] {
  return recordList(v).map((a) => ({
    validationId: str(a.validationId),
    category,
    reason: str(a.reason),
    remark: str(a.remarks),
    systemAction: str(a.action),
    justificationOptions: [],
  }));
}

const DEFAULT_JUSTIFICATION_REASONS = [
  "Requirement waived",
  "Document pending",
  "Financial assessment",
  "Medical assessment",
  "Counter signing",
  "Other",
];

/**
 * Decisions raised from the action buttons. They are not part of the `CUW_TERM_DESC` master (Standard, Reject,
 * Counter Offer ... come from the master, see `readCuwCaseDecisionOptions`); the "Refer to ..." labels are
 * resolved from the master `CUW_REF_TO` (see `cuwDecisionCodeOfLabel`).
 */
const CUW_ACTION_DECISION_CODE_BY_LABEL: Record<string, string> = {
  hold: "HOLD",
  "counter sign": "APPROVER",
  "raise referral": "REFERRAL",
};

const REFER_TO_LABEL_PREFIX = /^refer to\s+/i;

/**
 * Decision code of a submitted Case UW Decision label. "Refer to <X>" resolves to the code of the master
 * `CUW_REF_TO` entry for X (e.g. "Refer to Sr.UW" -> the SR UW Opinion code).
 */
function cuwDecisionCodeOfLabel(label: string): string {
  const key = label.toLowerCase();
  const fromMaster = readCuwCaseDecisionOptions().find(
    (option) => option.label.trim().toLowerCase() === key,
  );
  if (fromMaster) return fromMaster.value;
  if (REFER_TO_LABEL_PREFIX.test(label)) {
    const referral = findCuwReferralOption(readCuwReferralOptions(), label.replace(REFER_TO_LABEL_PREFIX, ""));
    if (referral) return referral.value;
  }
  return CUW_ACTION_DECISION_CODE_BY_LABEL[key] ?? label;
}


const isCuwValidationType = (value: string): value is CuwValidationType =>
  value === "J" || value === "V" || value === "C";

/** `validationType` of a party validation item; undefined when it is not J / V / C. */
function readCuwValidationType(item: Record<string, unknown>): CuwValidationType | undefined {
  const validationType = str(item.validationType).toUpperCase();
  return isCuwValidationType(validationType) ? validationType : undefined;
}

/** J / C: the dropdown lists `justificationReason[].reasonText`; V: no dropdown; untyped: the default reasons. */
function readCuwJustificationOptions(
  item: Record<string, unknown>,
  typed: CuwValidationType | undefined,
): CuwJustificationOption[] {
  if (typed === "J" || typed === "C") {
    return recordList(item.justificationReason).map((o) => ({
      code: str(o.reasonCode),
      text: str(o.reasonText),
      selectedBefore: ["true", "yes", "y"].includes(str(o.selectedBefore).trim().toLowerCase()),
      reasonRemark: str(o.reasonRemark),
    }));
  }
  if (typed === "V") return [];
  return DEFAULT_JUSTIFICATION_REASONS.map((text) => ({ code: text, text }));
}

function mapPartyGuidelineRow(party: Record<string, unknown>, item: Record<string, unknown>): CuwValidationRow {
  const typed = readCuwValidationType(item);
  return {
    validationId: str(item.validationId),
    category: "justification",
    partyId: str(party.partyId),
    memberType: str(party.memberType),
    validationType: typed,
    reason: str(item.reason),
    remark: str(item.remarks),
    systemAction: str(item.action),
    justificationOptions: readCuwJustificationOptions(item, typed),
  };
}

/**
 * Guideline rows and the mandatory referral from `partyValidations`. The first referral found wins:
 * the response-level `REFER_TO`, else a party's `REFER_TO` / `referTo`, else the first referral `action`.
 */
function readPartyGuidelines(src: Record<string, unknown>): {
  rows: CuwValidationRow[];
  mandatoryReferTo: string | undefined;
} {
  const rows: CuwValidationRow[] = [];
  // `REFER_TO` of the response limits the case to that referral (response level, or per party)
  let mandatoryReferTo: string | undefined = str(src.REFER_TO) || undefined;

  for (const party of recordList(src.partyValidations)) {
    const refTo = str(party.REFER_TO) || str(party.referTo);
    if (refTo && !mandatoryReferTo) mandatoryReferTo = refTo;
    for (const item of recordList(party.validations)) {
      const row = mapPartyGuidelineRow(party, item);
      rows.push(row);
      if (isCuwReferralCode(row.systemAction) && !mandatoryReferTo) mandatoryReferTo = row.systemAction;
    }
  }
  return { rows, mandatoryReferTo };
}

/** DTO -> domain. Unknown fields are dropped; missing lists become empty. */
export function fromCuwValidationResponse(dto: unknown): CuwValidationResult {
  const src = isRecord(dto) ? dto : {};
  const { rows: partyGuidelineRows, mandatoryReferTo } = readPartyGuidelines(src);

  const rows = [
    ...partyGuidelineRows,
    ...mapOptionRows(src.justifications, "justification"),
    ...mapOptionRows(src.checklist, "checklist"),
    ...mapAlertRows(src.HardAlert, "hardAlert"),
    ...mapAlertRows(src.SoftAlert, "softAlert"),
  ].sort((a, b) => CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category));

  const hasReferralAction =
    Boolean(mandatoryReferTo) ||
    rows.some((r) => isCuwReferralCode(r.systemAction) || /^refer to /i.test(r.systemAction));
  const hasCounterSignAction =
    mandatoryReferTo === "REFER_TO_CS" ||
    rows.some((r) => r.systemAction === "REFER_TO_CS" || /counter sign/i.test(r.systemAction));

  // Same `partyValidations` contract and reader as the DVT validation API
  const partyValidations = readCvtValidationResponse(src).partyValidations.flatMap((party) =>
    party.validations.map((item) => ({
      memberType: party.memberType,
      reason: item.reason,
      remarks: item.remarks,
    })),
  );

  return {
    applicationNo: str(src.applicationNo),
    correlationId: str(src.correlationId),
    success: str(src.status).toUpperCase() === "SUCCESS",
    blocker: str(src.blocker).trim().toUpperCase() === "Y",
    blockerMessage: str(src.blockerMessage),
    referralRequired: src.referralReqd === "Y" || hasReferralAction,
    counterSignRequired: src.counterSignReqd === "Y" || hasCounterSignAction,
    mandatoryReferTo,
    rows,
    partyValidations,
  };
}

/**
 * Validates the chosen Case UW Decision.
 * `mockDecisionCode` only selects a mock scenario and is NOT part of the request;
 * drop it when the real endpoint replaces this function.
 */
export async function validateCuwDecision(
  request: CuwValidationRequest,
  mockDecisionCode: string,
): Promise<CuwValidationResult> {
  await wait(250);
  const fixtures: unknown = cuwValidationMock;
  const table = isRecord(fixtures) ? fixtures : {};
  const dto = table[mockDecisionCode] ?? table.default;
  const result = fromCuwValidationResponse(dto);
  return { ...result, applicationNo: request.applicationNo };
}

/* ------------------------------------------------------------------ */
/* Dropdown option types & constants (used by CuwUwPanel)               */
/* ------------------------------------------------------------------ */

export interface DropdownOption {
  value: string;
  label: string;
}

// Three `CUW_TERM_DESC` master codes differ from the codes used by the decision rules, validation, saved
// decisions and the `uw-decision` API (BOR_STD, DC, POSTP), so they are translated to those codes.
const DECISION_CODE_BY_MASTER_CODE: Record<string, string | undefined> = {
  BSD_STD: "BOR_STD",
  DEC: "DC",
  POS_PON: "POSTP",
};

/**
 * Case UW Decision options from the post-login master data (`misc` / `CUW_TERM_DESC`). Read at call time
 * because the master data is only in session after login.
 */
export function readCuwCaseDecisionOptions(): DropdownOption[] {
  return getMasterList("misc", "CUW_TERM_DESC")
    .filter((entry) => entry.isActive === "Y")
    .map((entry) => ({
      value: DECISION_CODE_BY_MASTER_CODE[entry.code] ?? entry.code,
      label: entry.value ?? entry.description,
    }));
}

/* ------------------------------------------------------------------ */
/* CUW: Decision Code options (uw_decision_mapping master) */
/* ------------------------------------------------------------------ */

/** Request of the masters POST API for the `uw_decision_mapping` type. */
export interface CuwUwDecisionMappingRequest {
  types: ["uw_decision_mapping"];
  uwDecisionMapping: {
    decisionTypeCode: string;
    dataEntry: string;
  };
}

/**
 * One Decision Code dropdown option (`value` is the `decisionCode` and `decisionTypeCode` the `decision`
 * sent to the `uw-decision` API).
 */
export interface CuwDecisionCodeOption {
  value: string;
  label: string;
  decisionTypeCode: string;
}

/**
 * Case UW Decision dropdown code -> `decisionTypeCode` of the `uw_decision_mapping` master.
 * Codes not listed (HOLD, APPROVER, REFERRAL ...) have no Decision Code list.
 */
const DECISION_TYPE_CODE_BY_CASE_DECISION: Readonly<Record<string, string | undefined>> = {
  STD: "STD",
  BOR_STD: "BOR_STD",
  REJ: "REJECT",
  DC: "DEC",
  POSTP: "POST",
  CO: "COFF",
  EP: "XRT",
};

interface DecisionMappingRow {
  decisionTypeCode: string;
  decisionCode: string;
  decisionDescriptionCode: string;
  displayOrder: number;
}

function readTrimmedText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Domain request for a Case UW Decision code; `dataEntry` is the DRS `caseType`.
 * `null` when that decision has no Decision Code list or the DRS has no `caseType`.
 */
export function buildCuwUwDecisionMappingRequest(
  caseDecision: string,
  caseType: string,
): CuwUwDecisionMappingRequest | null {
  const decisionTypeCode = DECISION_TYPE_CODE_BY_CASE_DECISION[caseDecision];
  const dataEntry = caseType.trim();
  if (!decisionTypeCode || dataEntry.length === 0) return null;
  return {
    types: ["uw_decision_mapping"],
    uwDecisionMapping: { decisionTypeCode, dataEntry },
  };
}

/** DTO -> dropdown options: active rows only, ordered by `displayOrder`. */
export function mapCuwDecisionCodeOptions(payload: unknown): CuwDecisionCodeOption[] {
  const root = isRecord(payload) ? payload : null;
  const data = root && isRecord(root.data) ? root.data : root;
  const list = data?.uw_decision_mapping;
  if (!Array.isArray(list)) return [];

  const rows: DecisionMappingRow[] = [];
  for (const item of list) {
    if (!isRecord(item) || item.isActive !== "Y") continue;
    const decisionCode = readTrimmedText(item.decisionCode);
    if (decisionCode.length === 0) continue;
    rows.push({
      decisionTypeCode: readTrimmedText(item.decisionTypeCode),
      decisionCode,
      decisionDescriptionCode: readTrimmedText(item.decisionDescriptionCode),
      displayOrder: typeof item.displayOrder === "number" ? item.displayOrder : Number.MAX_SAFE_INTEGER,
    });
  }

  rows.sort((a, b) => a.displayOrder - b.displayOrder);
  return rows.map((row) => ({
    value: row.decisionCode,
    decisionTypeCode: row.decisionTypeCode,
    label:
      row.decisionDescriptionCode.length > 0
        ? `${row.decisionCode} - ${row.decisionDescriptionCode}`
        : row.decisionCode,
  }));
}

function mockResponse(request: CuwUwDecisionMappingRequest): unknown {
  const { decisionTypeCode, dataEntry } = request.uwDecisionMapping;
  const rows = uwDecisionMappingMock.data.uw_decision_mapping.filter(
    (row) => row.decisionTypeCode === decisionTypeCode && row.dataEntry === dataEntry,
  );
  return { data: { uw_decision_mapping: rows }, unknownTypes: [] };
}

/**
 * POST `VITE_MASTERS_API` for the Decision Code options of a Case UW Decision.
 * Returns `[]` (no call) when the decision has no Decision Code list.
 */
export async function fetchCuwDecisionCodeOptions(
  caseDecision: string,
  caseType: string,
): Promise<CuwDecisionCodeOption[]> {
  const request = buildCuwUwDecisionMappingRequest(caseDecision, caseType);
  if (!request) return [];
  console.log("[cuwDecisionMapping] request payload:", request);

  if (useMock) {
    const response = mockResponse(request);
    console.log("[cuwDecisionMapping] response (mock):", response);
    return mapCuwDecisionCodeOptions(response);
  }

  const url = masterUrls.masters;
  if (url.length === 0) throw new Error("VITE_MASTERS_API is not configured.");
  if ((getToken()?.trim() ?? "").length === 0) throw new Error("Sign in before loading decision codes.");

  const headers = new Headers();
  headers.set("Accept", "application/json");
  headers.set("Content-Type", "application/json");
  applyBusinessApiAuthHeaders(headers);

  const requestBody = await prepareApigeeMasterRequest(request);
  const response = await fetch(url, { method: "POST", body: JSON.stringify(requestBody), headers });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(text.trim().length > 0 ? text.trim() : `Masters request failed (${response.status}).`);
  }

  let payload: unknown;
  try {
    payload = text.length > 0 ? JSON.parse(text) : null;
  } catch {
    throw new Error("Masters response is not valid JSON.");
  }
  const resolvedPayload = await unwrapApigeeMasterResponse(payload);
  console.log("[cuwDecisionMapping] response:", resolvedPayload);
  return mapCuwDecisionCodeOptions(resolvedPayload);
}

/* ------------------------------------------------------------------ */
/* CUW: Case UW Decision derived from the member decisions */
/* ------------------------------------------------------------------ */

/**
 * Derives the case-level "Case UW Decision" (member selection / summary page) from the individual
 * member decisions.
 *
 * This file is the single place for that logic. To move to an API later, replace the body of
 * `deriveCaseUwDecision` with the service call; the signature (async, members in, decision code out)
 * and its only caller (`CuwMemberSelection`) stay as they are.
 *
 * The business grid is data (`DECISION_GRID`). The grid combines two decisions; for any number of
 * members the decisions are folded left to right (LA1 + LA2 -> result, result + LA3 -> result, ...),
 * so adding members needs no code change.
 */

/** One member's decision as saved on the member DRS page. `decisionCode` is "" when none is saved yet. */
export interface CuwMemberDecisionInput {
  memberId: string;
  /** Case UW Decision code, e.g. STD, BOR_STD, REJ, DC, POSTP, CO, EP */
  decisionCode: string;
}

/** Decision groups used by the grid. */
type DecisionGroup = "STD" | "BSTD" | "DECLINE_POSTPONE" | "CO" | "XRT";

/** Case UW Decision codes the grid can return (same codes as the Case UW Decision dropdown). */
type FinalDecisionCode = "STD" | "BOR_STD" | "REJ" | "CO" | "EP";

/** Decision code (member decision or grid result) -> grid group. Codes not listed cannot be derived. */
const GROUP_OF_CODE: Readonly<Record<string, DecisionGroup>> = {
  STD: "STD",
  BOR_STD: "BSTD",
  REJ: "DECLINE_POSTPONE",
  DC: "DECLINE_POSTPONE",
  POSTP: "DECLINE_POSTPONE",
  CO: "CO",
  EP: "XRT",
};

/** Grid row: [first decision (LA1 / running result), next decision (LA2 / Proposer with WOP), final decision]. */
type GridRow = readonly [DecisionGroup, DecisionGroup, FinalDecisionCode];

const DECISION_GRID: readonly GridRow[] = [
  ["STD", "STD", "STD"],
  ["STD", "BSTD", "BOR_STD"],
  ["STD", "DECLINE_POSTPONE", "REJ"],
  ["STD", "CO", "CO"],
  ["STD", "XRT", "EP"],

  ["DECLINE_POSTPONE", "STD", "REJ"],
  ["DECLINE_POSTPONE", "BSTD", "REJ"],
  ["DECLINE_POSTPONE", "DECLINE_POSTPONE", "REJ"],
  ["DECLINE_POSTPONE", "CO", "REJ"],
  ["DECLINE_POSTPONE", "XRT", "REJ"],

  ["CO", "STD", "CO"],
  ["CO", "BSTD", "CO"],
  ["CO", "DECLINE_POSTPONE", "REJ"],
  ["CO", "CO", "CO"],
  ["CO", "XRT", "EP"],

  ["XRT", "STD", "EP"],
  ["XRT", "BSTD", "EP"],
  ["XRT", "DECLINE_POSTPONE", "REJ"],
  ["XRT", "CO", "EP"],
  ["XRT", "XRT", "EP"],

  ["BSTD", "STD", "BOR_STD"],
  ["BSTD", "BSTD", "BOR_STD"],
  ["BSTD", "DECLINE_POSTPONE", "REJ"],
  ["BSTD", "CO", "CO"],
  ["BSTD", "XRT", "EP"],
];

/**
 * When true, no case decision is derived until every member has a decision.
 * Set to false if the grid should also work on partial member decisions.
 */
const REQUIRE_ALL_MEMBERS_DECIDED = true;

function lookup(first: DecisionGroup, next: DecisionGroup): FinalDecisionCode | "" {
  return DECISION_GRID.find(([a, b]) => a === first && b === next)?.[2] ?? "";
}

/**
 * Case UW Decision code for the given member decisions, or "" when none can be derived
 * (no members, a member still undecided, a decision the grid does not cover, e.g. Referral / Hold).
 * Members are taken in the given order (LA1 first).
 */
export function deriveCaseUwDecision(
  members: readonly CuwMemberDecisionInput[],
): Promise<string> {
  return Promise.resolve(computeCaseUwDecision(members));
}

function computeCaseUwDecision(members: readonly CuwMemberDecisionInput[]): string {
  if (members.length === 0) return "";
  const decided = members.filter((m) => m.decisionCode);
  if (decided.length === 0) return "";
  if (REQUIRE_ALL_MEMBERS_DECIDED && decided.length !== members.length) return "";

  const groups: DecisionGroup[] = [];
  for (const m of decided) {
    const group = GROUP_OF_CODE[m.decisionCode];
    if (!group) return "";
    groups.push(group);
  }

  // A single member combines with itself (grid diagonal); more members fold left to right
  let result = lookup(groups[0], groups[0]);
  for (let i = 1; i < groups.length && result; i += 1) {
    const running = GROUP_OF_CODE[result];
    result = running ? lookup(running, groups[i]) : "";
  }
  return result;
}

/* ------------------------------------------------------------------ */
/* CUW: Claim Audit / Special Remarks section validation */
/* ------------------------------------------------------------------ */

/**
 * Claim Audit / Special Remarks "Validate" clicks. There is no validation API: the clicks are kept in the browser
 * session, per logged-in user, application (or member) and section. Main Submit requires every row to be validated.
 */

export type CuwValidationSection = "claimAudit" | "specialRemarks";

export interface CuwRequiredValidations {
  /** Ids of the Claim Audit rows that must be validated (empty = nothing to validate). */
  claimAuditRowIds: string[];
  /** Ids of the Special Remarks rows that must be validated (empty = nothing to validate). */
  specialRemarksRowIds: string[];
}

const SECTION_LABELS: Record<CuwValidationSection, string> = {
  claimAudit: "Claim Audit",
  specialRemarks: "Special Remarks",
};

const STORAGE_PREFIX = "cuwSectionValidation:";

const storageKeyOf = (key: string, section: CuwValidationSection) =>
  `${STORAGE_PREFIX}${getSessionUser()?.username ?? ""}:${key}:${section}`;

export function loadValidatedRowIds(key: string, section: CuwValidationSection): string[] {
  if (!key || typeof window === "undefined") return [];
  const raw = window.sessionStorage.getItem(storageKeyOf(key, section));
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/** Drops every held Validate click (all applications / members / sections); a DRS opened from the inbox or member selection starts unvalidated. */
export function clearAllValidatedRows(): void {
  if (typeof window === "undefined") return;
  const keys: string[] = [];
  for (let i = 0; i < window.sessionStorage.length; i += 1) {
    const key = window.sessionStorage.key(i);
    if (key?.startsWith(STORAGE_PREFIX)) keys.push(key);
  }
  keys.forEach((key) => window.sessionStorage.removeItem(key));
}

/** Records one validated row and returns the updated list of validated ids. */
export function markRowValidated(key: string, section: CuwValidationSection, rowId: string): string[] {
  const ids = loadValidatedRowIds(key, section);
  if (ids.includes(rowId)) return ids;
  const next = [...ids, rowId];
  if (key && typeof window !== "undefined") {
    window.sessionStorage.setItem(storageKeyOf(key, section), JSON.stringify(next));
  }
  return next;
}

/** Error message for the first section that still has rows not validated, or null when all are validated. */
export function findPendingValidationMessage(
  key: string,
  required: CuwRequiredValidations | undefined,
): string | null {
  if (!required) return null;
  const checks: [CuwValidationSection, string[]][] = [
    ["claimAudit", required.claimAuditRowIds],
    ["specialRemarks", required.specialRemarksRowIds],
  ];
  for (const [section, rowIds] of checks) {
    if (rowIds.length === 0) continue;
    const validated = loadValidatedRowIds(key, section);
    if (rowIds.some((id) => !validated.includes(id))) {
      return `Please validate all ${SECTION_LABELS[section]} records before submitting`;
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Referral UW (HOD / Sr UW) */
/* ------------------------------------------------------------------ */


export type ReferralRole = "HOD" | "SR_UW";

export interface ReferralRoleConfig {
  role: ReferralRole;
  /** Prefix of the decision card labels: "<label> Remarks" / "<label> Decision". */
  label: string;
  /** `roleType` values (upper-case) the inbox sends for this role. */
  roleTypes: string[];
  /** Master `misc` type holding the decision dropdown options of this role. */
  decisionMasterType: string;
  /** Used only when the master data has no active entries for `decisionMasterType`. */
  decisionOptions: string[];
}

/** Decisions offered when the UW decision API returns `counterSign` "Y" (master `code` / static label). */
const COUNTER_SIGN_DECISIONS = [
  { code: "AGREE", label: "Agree" },
  { code: "DISAG", label: "Disagree" },
  { code: "REF_IT", label: "Refer to IT" },
];

/** Decisions offered when `counterSign` is not "Y". */
const NON_COUNTER_SIGN_DECISIONS = [
  { code: "REF_IT", label: "Refer to IT" },
  { code: "REF_CMO", label: "Refer to HO CMO" },
  { code: "SND_BK_UW", label: "Refer back to last UW" },
];

/**
 * Decision dropdown options of a role from the post-login master data (`misc` list); falls back to the static list.
 * `counterSign` (the UW decision API flag) limits the list: `true` = Agree / Disagree / Refer to IT, `false` = Refer to IT /
 * Refer to HO CMO / Refer back to last UW. Left undefined, every option of the role is returned.
 */
export function readReferralDecisionOptions(
  config: ReferralRoleConfig,
  counterSign?: boolean,
): { label: string; value: string }[] {
  const fromMaster = getMasterList("misc", config.decisionMasterType)
    .filter((entry) => entry.isActive === "Y")
    .map((entry) => ({ label: entry.value ?? entry.description, value: entry.code }));
  const options =
    fromMaster.length > 0
      ? fromMaster
      : config.decisionOptions.map((option) => ({ label: option, value: option }));
  if (counterSign === undefined) return options;
  const allowed = counterSign ? COUNTER_SIGN_DECISIONS : NON_COUNTER_SIGN_DECISIONS;
  return options.filter((option) =>
    allowed.some((entry) => entry.code === option.value || entry.label === option.value),
  );
}

/**
 * `counterSign` flag of the member-level `uw-decision/fetch` response: true when it is "Y". Looks at the response, its
 * `data`, `responseData` and the first row of a list.
 */
export function readCounterSignFlag(payload: unknown): boolean {
  const candidates: unknown[] = [payload];
  if (isRecord(payload) && "data" in payload) candidates.push(payload.data);
  for (const candidate of [...candidates]) {
    if (isRecord(candidate) && candidate.responseData) candidates.push(candidate.responseData);
  }
  for (const candidate of [...candidates]) {
    if (Array.isArray(candidate)) candidates.push(candidate[0]);
  }
  return candidates.some(
    (candidate) => isRecord(candidate) && readText(candidate.counterSign).trim().toUpperCase() === "Y",
  );
}

export const HOD_CONFIG: ReferralRoleConfig = {
  role: "HOD",
  label: "HOD",
  roleTypes: ["HOD", "HOD_TASK"],
  decisionMasterType: "HOD_TERM_DEC",
  decisionOptions: ["Agree", "Disagree", "Refer to HO CMO", "Refer back to last UW", "Refer to IT"],
};

export const SR_UW_CONFIG: ReferralRoleConfig = {
  role: "SR_UW",
  label: "Sr UW",
  roleTypes: ["SR_UW", "SR_UW_TASK"],
  decisionMasterType: "SRUW_TERM_DEC",
  decisionOptions: [
    "Agree",
    "Disagree",
    "Refer to HO CMO",
    "Refer back to last UW",
    "Refer to HOD",
    "Refer to IT",
  ],
};

export function referralConfigForRoleType(roleType: string): ReferralRoleConfig | null {
  const upper = roleType.trim().toUpperCase();
  return [HOD_CONFIG, SR_UW_CONFIG].find((c) => c.roleTypes.includes(upper)) ?? null;
}

export function isReferralRoleType(roleType: string): boolean {
  return referralConfigForRoleType(roleType) !== null;
}

/* ---------------------------- Decision history --------------------- */

export interface ReferralDecisionHistoryRow {
  userName: string;
  userRole: string;
  decision: string;
  firstUwDecision: string;
  remarks: string;
  firstUwRemarks: string;
  date: string;
  financialDecision: string;
  medicalDecision: string;
  smokerStatus: string;
  referralReason: string;
  referralRemarks: string;
}

/**
 * `parallel-decision` / `uw-decision/fetch` response -> Underwriting Decision History rows.
 * Accepts a bare list, `{ data: [...] }`, `{ responseData: ... }`, `{ parallelDecision: [...] }`
 * or `{ data: { ... } }` (one decision). Rows with no values at all are dropped.
 */
export function mapReferralDecisionHistory(payload: unknown): ReferralDecisionHistoryRow[] {
  let root = isRecord(payload) && "data" in payload ? payload.data : payload;
  if (isRecord(root) && "responseData" in root && root.responseData) {
    root = root.responseData;
  }
  let list: unknown[] = [];
  if (Array.isArray(root)) {
    list = root;
  } else if (isRecord(root)) {
    if (Array.isArray(root.parallelDecision)) {
      list = root.parallelDecision;
    } else if (Array.isArray(root.decisionHistory)) {
      list = root.decisionHistory;
    } else if (Array.isArray(root.decisions)) {
      list = root.decisions;
    } else {
      list = [root];
    }
  }
  return list
    .filter(isRecord)
    .map((row) => {
      const assignedToName = isRecord(row.assignedTo) ? readText(row.assignedTo.name) : "";
      const referToReason = isRecord(row.referTo) ? readText(row.referTo.referValue) : "";
      const referToRemarks = isRecord(row.referTo) ? readText(row.referTo.remarks) : "";
      const decision = firstText(row, ["decision", "firstUwDecision", "caseUwDecision", "uwDecision", "action", "decisionCode"]);
      const remarks = firstText(row, ["remarks", "firstUwRemarks", "uwRemarks", "comment", "comments", "userRemarks"]) || referToRemarks;
      return {
        userName: firstText(row, ["userName", "createdBy", "updatedBy", "user", "userId", "assignedToName"]) || assignedToName,
        userRole: firstText(row, ["userRole", "roleType", "role", "designation"]),
        decision,
        firstUwDecision: decision,
        remarks,
        firstUwRemarks: remarks,
        date: formatDateTime(firstText(row, ["date", "createdAt", "updatedAt", "createdDate", "decisionDate"])),
        financialDecision: firstText(row, ["financialDecision", "finDecision"]),
        medicalDecision: firstText(row, ["medicalDecision", "medDecision"]),
        smokerStatus: firstText(row, ["smokerStatus"]),
        referralReason: firstText(row, ["referralReason", "reasons", "reason", "referValue"]) || referToReason,
        referralRemarks: firstText(row, ["referralRemarks", "referRemarks"]) || referToRemarks,
      };
    })
    .filter((row) => Object.values(row).some((value) => value !== ""));
}

export type ReferralDecisionTone = "decline" | "standard" | "refer" | "default";

/** Same keyword rules as the prototype's decision pill. */
export function referralDecisionTone(decision: string): ReferralDecisionTone {
  const upper = decision.toUpperCase();
  if (/(NON[- ]?STP|DECLIN|REJECT|DC)/.test(upper)) return "decline";
  if (/(STP|STANDARD|APPROV|ACCEPT)/.test(upper)) return "standard";
  if (/(REFER|REVIEW|PENDING|TUW|RM)/.test(upper)) return "refer";
  return "default";
}
