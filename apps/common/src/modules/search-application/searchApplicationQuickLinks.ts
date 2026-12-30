import type { QuickLinkItem } from "../quick-links/QuickLinksModule";
import { mapSubSectionsToQuickLinks } from "../quick-links/quickLinkItems";
import type {
  AppointeeRow,
  FieldData,
  ImageDetailRecord,
  LifeAssuredApplicant,
  NomineeRow,
} from "../../components/LifeAssured/LifeAssured";
import type {
  PreviousPolicyData,
  PreviousPolicyIpru,
  PreviousPolicyMember,
  Row,
} from "../../components/Quick Links/PreviousPolicy";
import type { OpenTaskItem } from "../../components/Quick Links/OpenTasks";
import type { AuditTrailItem } from "../../components/Quick Links/AuditTrail";
import type { RiskMember } from "../../components/Quick Links/RiskDetails";

type JsonRecord = Record<string, unknown>;

/* -------------------------------------------------------------------------- */
/* Quick link items (links come from the DRS `subSections`; Raise Grievance is not shown here) */
/* -------------------------------------------------------------------------- */

/**
 * Query param added to the Quick Link page URLs (`/drs/{applicationNo}/previous-policy`, …) opened from the
 * Search Application DRS, so those shared pages read the Search Application payload.
 */
export const SEARCH_APPLICATION_SOURCE_PARAM = "source";
export const SEARCH_APPLICATION_SOURCE = "search-application";

/** Links that open a dialog on the DRS; every other link opens its own page (same as GUW). */
export const SEARCH_APPLICATION_DIALOG_LINK_IDS: string[] = ["applicant-profile"];

/** Query param holding the member (tab id) selected on the Search Application DRS. */
export const SEARCH_APPLICATION_MEMBER_PARAM = "member";

/**
 * Adds the Search Application source marker (and the selected member, when there are several) to a Quick Link
 * page path (`/drs/{applicationNo}/previous-policy`).
 */
export function withSearchApplicationSource(
  path: string,
  member?: string | null,
): { pathname: string; search: string } {
  const [pathname, query = ""] = path.split("?");
  const params = new URLSearchParams(query);
  params.set(SEARCH_APPLICATION_SOURCE_PARAM, SEARCH_APPLICATION_SOURCE);
  if (member) params.set(SEARCH_APPLICATION_MEMBER_PARAM, member);
  return { pathname, search: `?${params.toString()}` };
}

export const SEARCH_APPLICATION_ROLE_LABEL = "Search Application";

/** "Proposal Form & Documents" opens `link` in a new tab; without a link the module shows its notice. */
export function withProposalFormLink(
  items: ReadonlyArray<QuickLinkItem>,
  link: string | undefined,
): QuickLinkItem[] {
  return items.map((item) =>
    item.id === "proposal-documents" && link ? { ...item, href: link, target: "_blank" } : item,
  );
}

/* -------------------------------------------------------------------------- */
/* Mapped data (from `membersDetails[].subSections[]`)                         */
/* -------------------------------------------------------------------------- */

export interface SearchApplicationQuickLinks {
  /** Quick links built from the member's `subSections` (`name` -> link, `label` -> text). */
  items?: QuickLinkItem[];
  proposalFormLink?: string;
  applicantProfile?: LifeAssuredApplicant[];
  previousPolicy?: PreviousPolicyData;
  openTasks?: OpenTaskItem[];
  riskDetails?: RiskMember[];
  auditTrail?: AuditTrailItem[];
}

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const asRecord = (value: unknown): JsonRecord => (isRecord(value) ? value : {});

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const recordList = (value: unknown): JsonRecord[] => asArray(value).filter(isRecord);

const str = (value: unknown): string => {
  if (typeof value === "string") return value;
  return typeof value === "number" ? String(value) : "";
};

const optionalText = (value: unknown): string | undefined => {
  const result = str(value);
  return result === "" ? undefined : result;
};

/** `value` of the `subSections[]` entry with this name. */
const subSectionValue = (subSections: unknown, name: string): unknown =>
  recordList(subSections).find((item) => item.name === name)?.value;

/** Rows of a table section: either a bare list or `{ columns, rows }`. */
const tableRows = (value: unknown): JsonRecord[] =>
  Array.isArray(value) ? recordList(value) : recordList(asRecord(value).rows);

/** Mapped rows that have at least one non-empty cell (the payload sends one blank placeholder row). */
const filledRows = <T extends object>(value: unknown, mapRow: (row: JsonRecord) => T): T[] =>
  tableRows(value)
    .map((row) => mapRow(row))
    .filter((item) => Object.values(item).some((cell) => typeof cell === "string" && cell !== ""));

/* ---- Open tasks ---- */

function mapOpenTasks(value: unknown): OpenTaskItem[] {
  return filledRows(value, (row) => ({
    callLogDate: str(row.callLogDate),
    serviceCallId: str(row.callId) || str(row.serviceCallId),
    ct: str(row.ct),
    st: str(row.st),
    callDetails: str(row.callDetails),
    userPool: str(row.userPoll) || str(row.userPool),
    source: str(row.source),
  })).map((task, index) => ({ id: `open-task-${index + 1}`, ...task }));
}

/* ---- Audit trail ---- */

function mapAuditTrail(value: unknown): AuditTrailItem[] {
  return filledRows(value, (row) => ({
    userId: str(row.userId),
    userName: str(row.userName),
    poolName: str(row.poolName),
    caseStatus: str(row.caseStatus),
    decision: str(row.Decision) || str(row.decision),
    comments: str(row.comments),
    assessmentComments: str(row.assessmentComments),
    dateUpdatedOn: str(row.updatedDate) || str(row.dateUpdatedOn),
  })).map((item, index) => ({ id: `audit-${index + 1}`, ...item }));
}

/* ---- Risk details (one entry per member) ---- */

const labelValues = (value: unknown) =>
  recordList(value).map((item) => ({ label: str(item.label), value: str(item.value) }));

function mapRiskMember(entry: JsonRecord, index: number): RiskMember {
  const risk = asRecord(entry.risk_details);
  const assessment = asRecord(risk.riskAssessament);
  const decision = asRecord(risk.riskDecision);
  return {
    id: `risk-member-${index + 1}`,
    name: str(entry.member) || `Member ${index + 1}`,
    details: labelValues(asRecord(risk.memberDetails).value),
    assessment: labelValues(assessment.value).map((field, fieldIndex) => ({
      id: `f${fieldIndex}`,
      ...field,
    })),
    remark: str(decision.riskRemark),
    decision: str(decision.riskCode),
  };
}

function mapRiskDetails(value: unknown): RiskMember[] {
  return recordList(value).map((entry, index) => mapRiskMember(entry, index));
}

/* ---- Previous policies ---- */

/** Keeps the string / number cells of an API object; other values are dropped. */
function toRow(source: JsonRecord, aliases: Record<string, string> = {}): Row {
  const row: Row = {};
  for (const [key, value] of Object.entries(source)) {
    if (typeof value === "string" || typeof value === "number") row[aliases[key] ?? key] = value;
  }
  return row;
}

// API key -> key used by the table column
const IPRU_ALIASES: Record<string, string> = { sumAssured: "appliedSumAssured" };
const IIB_ALIASES: Record<string, string> = { questCompanyName: "questCompanyNumber" };

function mapIpru(source: JsonRecord): PreviousPolicyIpru {
  const row = toRow(source, IPRU_ALIASES);
  return {
    row,
    riders: recordList(source.riderDetails).map((rider) => ({
      clientRole: row.clientRole ?? "",
      ...toRow(rider),
      policyNumber: row.policyNumber ?? "",
    })),
  };
}

function mapPolicyMember(source: JsonRecord, index: number): PreviousPolicyMember {
  const key = str(source.memberKey) || `member${index + 1}`;
  return {
    key,
    label: str(source.label) || key,
    dedupePosidex: recordList(source.dedupePosidex).map((item) => toRow(item)),
    ipru: recordList(source.ipru).map((item) => mapIpru(item)),
    iibNonIpru: recordList(source.iibNonIpru).map((item) => toRow(item, IIB_ALIASES)),
    applicationForm: recordList(source.applicationFormDetails).map((item) => toRow(item)),
  };
}

function mapPreviousPolicy(value: unknown): PreviousPolicyData | undefined {
  if (!isRecord(value)) return undefined;
  const singleMember = isRecord(value.members) ? [value.members] : [];
  const members = Array.isArray(value.members) ? recordList(value.members) : singleMember;
  return {
    members: members.map((member, index) => mapPolicyMember(member, index)),
    familyPolicies: recordList(value.familyPolicies).map((item) => toRow(item)),
  };
}

/* ---- Applicant profile ---- */

// KYC values the prototype masks (everything except the last 4 characters)
const MASKED_KYC_LABELS = new Set(["PRAN Number", "PAN Number", "Identity Proof Number"]);

const maskValue = (value?: string): string => {
  const text = value?.trim();
  if (!text) return "";
  return text.length <= 4 ? "X".repeat(text.length) : `${"X".repeat(text.length - 4)}${text.slice(-4)}`;
};

const memberLabel = (memberType: string): string => {
  const name = memberType.trim();
  if (name.toLowerCase().startsWith("lifeassured")) return "Life Assured";
  return name ? `${name.charAt(0).toUpperCase()}${name.slice(1)}` : "";
};

// Fixed field lists: a field missing from the response renders as "-" instead of disappearing.
const PERSONAL_LABELS = [
  "Applicant Name",
  "Date of Birth",
  "Age",
  "Gender",
  "Marital Status",
  "Nationality",
  "Country of Residence",
  "Education",
  "Resident Status",
  "Designation",
  "Disabled",
  "Percentage Of Impairment",
  "Type Of Impairment",
  "UDID Number",
  "UDS Link",
  "City of Resident",
  "State of Resident",
] as const;

const KYC_LABELS = [
  "PRAN Number",
  "PRAN Number Verification",
  "PAN Number",
  "PAN Flag",
  "PAN Aadhar Seeding Status",
  "Identity Proof Type",
  "Identity Proof Expiry Date",
  "Identity Proof Number",
  "Address Proof",
  "Income Proof",
  "CKYC Number",
  "PEP",
  "Criminal Proceedings",
] as const;

const ADDRESS_LABELS = [
  "Address Line 1",
  "Address Line 2",
  "Address Line 3",
  "Landmark",
  "City",
  "State",
  "Country",
  "Pin Code",
] as const;

const CONTACT_LABELS = [
  "Mobile Number",
  "Email Id",
  "Alternate Mobile",
  "STD/ISD Code",
  "Land Line Number",
  "Email Pref",
  "SMS Pref",
  "Negative Pincode",
] as const;

const normalizeLabel = (label: string) => label.trim().toLowerCase().replaceAll(/[^a-z0-9]/g, "");

const MOBILE_ALIASES = new Set(["mobileno", "mobilenumber", "mobile"]);
const PINCODE_ALIASES = new Set(["pincode", "zipcode", "postalcode"]);

const isLabelMatch = (a: string, b: string): boolean => {
  const normA = normalizeLabel(a);
  const normB = normalizeLabel(b);
  return (
    normA === normB ||
    (MOBILE_ALIASES.has(normA) && MOBILE_ALIASES.has(normB)) ||
    (PINCODE_ALIASES.has(normA) && PINCODE_ALIASES.has(normB))
  );
};

/** [{ label, value }] -> FieldData[] */
const readFields = (value: unknown): FieldData[] =>
  recordList(value).map((item) => ({ label: str(item.label), value: str(item.value).trim() }));

/** One field per expected label (normalised match); missing labels get "-". */
const readFixedFields = (value: unknown, labels: readonly string[]): FieldData[] => {
  const received = readFields(value);
  return labels.map((label) => ({
    label,
    value: received.find((field) => isLabelMatch(field.label, label))?.value ?? "-",
  }));
};

/** Finds an entry of a [{ label, ... }] list by label (normalised match). */
const findByLabel = (entries: unknown, label: string): JsonRecord | undefined =>
  recordList(entries).find((entry) => isLabelMatch(str(entry.label), label));

const maskKycField = (field: FieldData): FieldData =>
  MASKED_KYC_LABELS.has(field.label)
    ? { label: field.label, value: maskValue(typeof field.value === "string" ? field.value : undefined) }
    : field;

const toShare = (value: unknown): number => {
  const raw = str(value).trim();
  const parsed = Number(raw);
  return raw !== "" && Number.isFinite(parsed) ? parsed : 0;
};

const readNomineeRows = (nominee: unknown, label: string): JsonRecord[] =>
  recordList(findByLabel(asRecord(nominee).value, label)?.rows).filter((row) =>
    Object.values(row).some((cell) => str(cell).trim() !== ""),
  );

/** `{ label, value: { label, value: [{ label, value }] } }` tab (generic, eIA) -> FieldData[]. */
const readNestedFields = (section: unknown): FieldData[] =>
  readFields(asRecord(asRecord(section).value).value);

// product_details row key + default label, in column order (the row keys keep the API's own spelling).
const PRODUCT_COLUMNS = [
  { key: "productCode", label: "Product Code" },
  { key: "productType", label: "Product Type" },
  { key: "foundSource", label: "Fund Source" },
  { key: "partnertype", label: "Partner Type" },
] as const;

/** An applicant has one product, so only the first row is used. */
const readProductFields = (productDetails: unknown): FieldData[] => {
  const value = asRecord(asRecord(productDetails).value);
  const columns = asArray(value.columns);
  const row = asArray(value.rows).find(isRecord) ?? {};
  return PRODUCT_COLUMNS.map(({ key, label }, index) => ({
    label: optionalText(asRecord(columns[index]).label) ?? label,
    value: str(row[key]) || undefined,
  }));
};

const readImageRecords = (imageDetails: unknown): ImageDetailRecord[] =>
  recordList(asRecord(asRecord(imageDetails).value).rows).map((row) => ({
    imageType: optionalText(row.imageType),
    document: optionalText(row.document),
    faceMatchScore: optionalText(row.faceMatchScore),
    imageQuality: optionalText(row.imageQuality),
    remarks: optionalText(row.remarks),
  }));

function mapApplicantProfile(profile: JsonRecord): LifeAssuredApplicant {
  const memberType = str(profile.memberType);
  const groups = asArray(asRecord(profile.personal_kyc).groups);
  // Personal and KYC lists are looked up across both groups (e.g. "UDS Link" is sent with KYC).
  const personalAndKyc = groups.flatMap(asArray);

  const contactAndAddress = asRecord(profile.contact_and_address).value;
  const communicationEntries = findByLabel(contactAndAddress, "Communication Address")?.value;

  const nominees: NomineeRow[] = readNomineeRows(profile.nominee, "Nominee Details").map((row) => ({
    nomineeName: str(row.name),
    nomineeDOB: str(row.dob),
    gender: str(row.gender),
    relationship: str(row.relationship),
    sharePercentage: toShare(row.share),
    isLASame: "",
    relationShipWithJL: "",
    laFlag: "",
  }));

  const appointees: AppointeeRow[] = readNomineeRows(profile.nominee, "Appointee Details").map((row) => ({
    appointeeName: str(row.name),
    appointeeGender: str(row.gender),
    appointeeDOB: str(row.dob),
    appointeeRelationship: str(row.relationship),
  }));

  const paymentAndPayout = asRecord(profile.payment_and_payout).value;

  return {
    id: memberType || "member-1",
    partyId: optionalText(profile.partyId),
    memberType,
    label: memberLabel(memberType) || "Life Assured",
    imageRecords: readImageRecords(profile.image_details),
    personalFields: readFixedFields(personalAndKyc, PERSONAL_LABELS),
    kycFields: readFixedFields(personalAndKyc, KYC_LABELS).map(maskKycField),
    communicationAddress: readFixedFields(communicationEntries, ADDRESS_LABELS),
    permanentAddress: readFixedFields(
      findByLabel(contactAndAddress, "Permanent Address")?.value,
      ADDRESS_LABELS,
    ),
    // "Negative Pincode" is sent with the communication address; communication entries win.
    contactDetails: readFixedFields(
      [...asArray(communicationEntries), ...asArray(findByLabel(contactAndAddress, "Contact Details")?.value)],
      CONTACT_LABELS,
    ),
    productFields: readProductFields(profile.product_details),
    nominees,
    appointees,
    lifestyleFields: [],
    genericFields: readNestedFields(profile.generic),
    eiaFields: readNestedFields(profile.eia),
    paymentDetails: readFields(findByLabel(paymentAndPayout, "Payment Details")?.value),
    payoutDetails: readFields(findByLabel(paymentAndPayout, "Payout Details")?.value),
  };
}

/* ---- Entry point ---- */

/** Maps one member's `subSections[]` (and `proposalFormAndDocuments.link`) into the Quick Link data. */
export function mapSearchApplicationQuickLinks(member: JsonRecord): SearchApplicationQuickLinks {
  const subSections = member.subSections;
  const profile = subSectionValue(subSections, "applicantProfile");
  const proposalLink =
    str(member.proposalFormLink).trim() ||
    str(asRecord(subSectionValue(subSections, "proposalFormAndDocuments")).link).trim();

  return {
    items: mapSubSectionsToQuickLinks([member]),
    proposalFormLink: /^https?:\/\//i.test(proposalLink) ? proposalLink : undefined,
    applicantProfile: isRecord(profile) ? [mapApplicantProfile(profile)] : undefined,
    previousPolicy: mapPreviousPolicy(subSectionValue(subSections, "previousPolicies")),
    openTasks: mapOpenTasks(subSectionValue(subSections, "openOtherTasks")),
    riskDetails: mapRiskDetails(subSectionValue(subSections, "riskDetails")),
    auditTrail: mapAuditTrail(subSectionValue(subSections, "auditTrail")),
  };
}
