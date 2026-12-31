import type { AuditTrailItem } from "@insurance-poc/common/audit-trail";
import { mapSubSectionsToQuickLinks } from "@insurance-poc/common/quick-link-items";
import type { QuickLinkItem } from "@insurance-poc/common/quick-links";
import type { OpenTaskItem } from "@insurance-poc/common/open-tasks";
import type { PreviousPolicyData } from "@insurance-poc/common/previous-policy";
import type { RiskMember } from "@insurance-poc/common/risk-details";
import type { LifeAssuredApplicant } from "@insurance-poc/common/life-assured";
import { mapApplicantProfileValue } from "./lifeAssuredData";
import { mapMembersPreviousPolicy } from "./previousPolicyData";

type JsonRecord = Record<string, unknown>;

export interface RaiseGrievanceRow {
  id: string;
  fupCode: string;
  profile: string;
  /** Remarks By User, pre-filled from the payload (usually empty). */
  remarks: string;
}

/** `subSections[raiseGrievance].value` of one member. */
export interface RaiseGrievanceData {
  title: string;
  section: string;
  fupCodeHeader: string;
  profileHeader: string;
  remarksHeader: string;
  rows: RaiseGrievanceRow[];
}

/** Data of the Quick Link pages, read from `data.membersDetails[].subSections[]` (DVT). */
export interface QuickLinksSubSections {
  /** Quick links built from the `subSections[]` present in the payload (`name` -> link, `label` -> text). */
  items?: QuickLinkItem[];
  raiseGrievance?: RaiseGrievanceData;
  previousPolicy?: PreviousPolicyData;
  openTasks?: OpenTaskItem[];
  /** `requestHistory` (SUW Reinstatement): same row shape as open tasks. */
  requestHistory?: OpenTaskItem[];
  auditTrail?: AuditTrailItem[];
  riskDetails?: RiskMember[];
  applicantProfile?: LifeAssuredApplicant[];
  /** `proposalFormAndDocuments.value.link` — opened in a new browser tab. */
  proposalFormLink?: string;
}

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const recordList = (value: unknown): JsonRecord[] =>
  Array.isArray(value) ? value.filter(isRecord) : [];

const str = (value: unknown): string => {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return "";
};

/** `value` of the `subSections[]` entry with this name, for every member that has it. */
const subSectionValues = (members: JsonRecord[], name: string): unknown[] =>
  members
    .map((member) => recordList(member.subSections).find((item) => item.name === name)?.value)
    .filter((value) => value !== undefined);

/** Rows of a table section: either a bare list or `{ columns, rows }`. */
const tableRows = (value: unknown): JsonRecord[] => {
  if (Array.isArray(value)) return recordList(value);
  if (isRecord(value)) {
    const rows = recordList(value.rows);
    if (rows.length > 0) return rows;
    return recordList(value.value);
  }
  return [];
};

/**
 * Mapped rows of the first member that has any non-empty row; `[]` when members have the
 * section but no data; `undefined` when no member has the section at all.
 */
function firstFilledRows<T extends object>(
  values: unknown[],
  mapRow: (row: JsonRecord, index: number) => T,
): T[] | undefined {
  if (values.length === 0) return undefined;
  const lists = values.map((value) =>
    tableRows(value)
      .map((row, index) => mapRow(row, index))
      .filter((item) => Object.values(item).some((cell) => typeof cell === "string" && cell !== "")),
  );
  return lists.find((list) => list.length > 0) ?? [];
}

/* ---- Open tasks ---- */

function mapOpenTasks(values: unknown[]): OpenTaskItem[] | undefined {
  const tasks = firstFilledRows(values, (row, index) => ({
    callLogDate: str(row.callLogDate),
    serviceCallId: str(row.callId) || str(row.serviceCallId),
    ct: str(row.ct),
    st: str(row.st),
    callDetails: str(row.callDetails),
    userPool: str(row.userPoll) || str(row.userPool),
    source: str(row.source),
    index,
  }));
  return tasks?.map(({ index, ...task }) => ({ id: `open-task-${index + 1}`, ...task }));
}

/* ---- Audit trail ---- */

function mapAuditTrail(values: unknown[]): AuditTrailItem[] | undefined {
  const items = firstFilledRows(values, (row, index) => ({
    userId: str(row.userId),
    userName: str(row.userName),
    poolName: str(row.poolName),
    caseStatus: str(row.caseStatus),
    decision: str(row.Decision) || str(row.decision),
    comments: str(row.comments),
    assessmentComments: str(row.assessmentComments),
    dateUpdatedOn: str(row.updatedDate) || str(row.dateUpdatedOn),
    index,
  }));
  return items?.map(({ index, ...item }) => ({ id: `audit-${index + 1}`, ...item }));
}

/* ---- Proposal form & documents ---- */

function mapProposalFormLink(values: unknown[]): string | undefined {
  for (const value of values) {
    const link = isRecord(value) ? str(value.link).trim() : "";
    if (/^https?:\/\//i.test(link)) return link;
  }
  return undefined;
}

/* ---- Raise grievance (one member) ---- */

/**
 * Maps `subSections[raiseGrievance]` of ONE member (`member.subSections`). Rows with neither a
 * FUP code nor a profile are dropped. `undefined` when the member has no such section.
 */
export function mapRaiseGrievance(subSections: unknown): RaiseGrievanceData | undefined {
  const value = recordList(subSections).find((item) => item.name === "raiseGrievance")?.value;
  if (!isRecord(value)) return undefined;
  const headers = recordList(value.columns).map((column) => str(column.label));
  return {
    title: str(value.title) || "Raise Grievance",
    section: str(value.section) || "Medical Requirements",
    fupCodeHeader: headers[0] || "FUP Code",
    profileHeader: headers[1] || "Profile",
    remarksHeader: headers[2] || "Remarks By User",
    rows: recordList(value.rows)
      .map((row) => ({
        fupCode: str(row.fupCode).trim(),
        profile: str(row.profile).trim(),
        remarks: str(row.Remarks) || str(row.remarks),
      }))
      .filter((row) => row.fupCode !== "" || row.profile !== "")
      .map((row, index) => ({ id: `grievance-${index + 1}`, ...row })),
  };
}

/* ---- Risk details (one entry per member) ---- */

const labelValues = (value: unknown) =>
  recordList(value).map((item) => ({ label: str(item.label), value: str(item.value) }));

/** Display label of a `membersDetails[]` entry: its `Member` row field (e.g. "Proposer", "Life Assured 1"). */
const memberRowLabel = (member: JsonRecord): string =>
  str(
    recordList(member.rowDetails)
      .flatMap((row) => recordList(row.fields))
      .find((field) => str(field.name) === "Member")?.value,
  );

function mapRiskMember(entry: JsonRecord, index: number, memberLabel: string): RiskMember {
  // Everything sits under `risk_details`: memberDetails, riskAssessament and riskDecision.
  const risk = isRecord(entry.risk_details) ? entry.risk_details : {};
  const details = labelValues(isRecord(risk.memberDetails) ? risk.memberDetails.value : undefined);
  const assessment = isRecord(risk.riskAssessament) ? risk.riskAssessament : {};
  const decision = isRecord(risk.riskDecision) ? risk.riskDecision : {};
  return {
    id: `risk-member-${index + 1}`,
    name: memberLabel || str(entry.member) || `Member ${index + 1}`,
    details,
    assessment: labelValues(assessment.value).map((field, fieldIndex) => ({
      id: `f${fieldIndex}`,
      ...field,
    })),
    remark: str(decision.riskRemark),
    decision: str(decision.riskCode),
  };
}

function mapRiskDetails(members: JsonRecord[]): RiskMember[] | undefined {
  const entries = members.flatMap((member) => {
    const value = recordList(member.subSections).find((item) => item.name === "riskDetails")?.value;
    const label = memberRowLabel(member);
    return Array.isArray(value) ? recordList(value).map((entry) => ({ entry, label })) : [];
  });
  return entries.length > 0
    ? entries.map(({ entry, label }, index) => mapRiskMember(entry, index, label))
    : undefined;
}

/* ---- Applicant profile (one entry per member) ---- */

/** Same mapping as the DVT Applicant Profile tab; only id/label come from the member row. */
function mapApplicantProfile(
  profile: JsonRecord,
  memberLabel: string,
  index: number,
  memberPhoto?: unknown,
): LifeAssuredApplicant {
  const applicant = mapApplicantProfileValue(profile, memberPhoto);
  return {
    ...applicant,
    id: applicant.memberType || `member-${index + 1}`,
    label: memberLabel,
  };
}

function isProposerApplicant(applicant: LifeAssuredApplicant): boolean {
  const text = `${applicant.label} ${applicant.id} ${applicant.memberType ?? ""}`.toLowerCase();
  return text.includes("proposer") || text.includes("pr");
}

function mapApplicantProfiles(members: JsonRecord[]): LifeAssuredApplicant[] | undefined {
  const applicants = members.flatMap((member, index) => {
    const profile = recordList(member.subSections).find((item) => item.name === "applicantProfile")
      ?.value;
    if (!isRecord(profile)) return [];
    const memberField = recordList(member.rowDetails)
      .flatMap((row) => recordList(row.fields))
      .find((field) => str(field.name) === "Member");
    return [
      mapApplicantProfile(
        profile,
        str(memberField?.value) || `Life Assured ${index + 1}`,
        index,
        member.photo,
      ),
    ];
  });
  if (applicants.length === 0) return undefined;
  return [...applicants].sort((a, b) => {
    const aIsProposer = isProposerApplicant(a);
    const bIsProposer = isProposerApplicant(b);
    if (aIsProposer && !bIsProposer) return 1;
    if (!aIsProposer && bIsProposer) return -1;
    return 0;
  });
}

/**
 * DVT: maps `data.membersDetails[]` — every member carries its own `subSections[]`.
 * Previous policies and risk details are collected member-wise; open tasks and audit trail
 * use the first member that has them.
 */
export function mapMembersQuickLinks(membersDetails: unknown): QuickLinksSubSections {
  const members = recordList(membersDetails);
  return {
    items: mapSubSectionsToQuickLinks(membersDetails),
    previousPolicy: mapMembersPreviousPolicy(membersDetails),
    openTasks: mapOpenTasks(subSectionValues(members, "openOtherTasks")),
    requestHistory: mapOpenTasks(subSectionValues(members, "requestHistory")),
    auditTrail: mapAuditTrail(subSectionValues(members, "auditTrail")),
    riskDetails: mapRiskDetails(members),
    applicantProfile: mapApplicantProfiles(members),
    proposalFormLink: mapProposalFormLink(subSectionValues(members, "proposalFormAndDocuments")),
  };
}
