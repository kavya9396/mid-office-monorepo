import type { ClaimAuditRow } from "../../components/ClaimAudit";
import type { GrievanceHistoryRow } from "../../components/GrievanceHistory";
import type { SpecialRemarksRow } from "../../components/SpecialRemarks";
import type { UwGuidelineRow } from "../../components/UwGuidelines";
import type { SdtDecisionRowData } from "../../components/SdtDecisionRow";
import type { Column } from "@insurance-poc/ui";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function str(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
    return String(value);
  }
  return "";
}

function recordList(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function recordOf(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function headerText(column: unknown): string {
  return isRecord(column) ? str(column.label) : str(column);
}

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

const hasValues = (row: Record<string, unknown>) => Object.values(row).some((v) => str(v) !== "");

function fieldValue(fields: unknown, name: string): string {
  if (!Array.isArray(fields)) return "";
  const match = fields.find(
    (f) => isRecord(f) && str(f.name).toLowerCase() === name.toLowerCase(),
  );
  return match && isRecord(match) ? str(match.value) : "";
}

function findSection(
  sections: unknown[],
  name: string,
): { value: unknown; label: string } {
  const entry = sections.find((s) => isRecord(s) && str(s.name) === name);
  if (!entry || !isRecord(entry)) return { value: undefined, label: "" };
  return { value: entry.value, label: str(entry.label) };
}

/** Dialog title from `value.title` or the section `label` (same sources as pool DRS API). */
function sectionTitle(value: unknown, sectionLabel: string): string {
  const fromValue = str(recordOf(value).title);
  return fromValue || sectionLabel;
}

export type SearchApplicationClaimAuditSection = {
  title: string;
  columnHeaders: Partial<Record<keyof ClaimAuditRow, string>>;
  rows: ClaimAuditRow[];
};

export type SearchApplicationSpecialRemarksSection = {
  title: string;
  columnHeaders: Partial<Record<keyof SpecialRemarksRow, string>>;
  rows: SpecialRemarksRow[];
};

export type SearchApplicationUwGuidelinesSection = {
  title: string;
  rows: UwGuidelineRow[];
};

export type SearchApplicationGrievanceSection = {
  title: string;
  columns: Column<GrievanceHistoryRow>[];
  rows: GrievanceHistoryRow[];
};

export type SearchApplicationDialogSections = {
  claimAudit: SearchApplicationClaimAuditSection;
  specialRemarks: SearchApplicationSpecialRemarksSection;
  uwGuidelines: SearchApplicationUwGuidelinesSection;
  grievanceHistory: SearchApplicationGrievanceSection;
};

const GRIEVANCE_COLUMN_KEYS = [
  "userName",
  "profile",
  "fupCode",
  "grievanceRemarks",
  "raisedDate",
  "tpaRemark",
] as const;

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

function mapGrievanceSection(value: unknown, sectionLabel: string): SearchApplicationGrievanceSection {
  const section = recordOf(value);
  const headers = headersByKey(GRIEVANCE_COLUMN_KEYS, section.columns);
  const text = (row: Record<string, unknown>, key: Exclude<keyof GrievanceHistoryRow, "grievanceTag">) =>
    str(row[GRIEVANCE_SOURCE_KEYS[key]]);
  return {
    title: sectionTitle(value, sectionLabel),
    columns: GRIEVANCE_COLUMN_KEYS.map((key) => ({
      key,
      header: headers[key] ?? "",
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

function mapClaimAuditSection(value: unknown, sectionLabel: string): SearchApplicationClaimAuditSection {
  const section = recordOf(value);
  return {
    title: sectionTitle(value, sectionLabel),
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

const SPECIAL_REMARKS_COLUMN_KEYS = ["comments", "updatedDate", "updatedBy"] as const;

function mapSpecialRemarksSection(
  value: unknown,
  sectionLabel: string,
): SearchApplicationSpecialRemarksSection {
  const section = recordOf(value);
  return {
    title: sectionTitle(value, sectionLabel),
    columnHeaders: headersByKey(SPECIAL_REMARKS_COLUMN_KEYS, section.columns),
    rows: recordList(section.rows).filter(hasValues).map((r, index) => ({
      id: str(r.id) || String(index + 1),
      comments: str(r.comments),
      updatedDate: str(r.updatedDate),
      updatedBy: str(r.updatedBy),
    })),
  };
}

function mapUwGuidelinesSection(
  value: unknown,
  sectionLabel: string,
): SearchApplicationUwGuidelinesSection {
  const section = recordOf(value);
  return {
    title: sectionTitle(value, sectionLabel),
    rows: recordList(section.reasons)
      .filter(hasValues)
      .map((r) => ({
        reason: str(r.reason),
        remark: str(r.remark),
        systemAction: str(r.systemAction),
        justificationReason: str(r.justificationReason),
        justificationRemark: str(r.justificationRemark || r.justificationRemarks),
      })),
  };
}

/** Maps pool DRS `membersDetails[].sections[]` into Search Application dialog tables. */
export function mapSearchApplicationDialogSections(
  sections: unknown[],
): SearchApplicationDialogSections {
  const grievance = findSection(sections, "grievanceHistory");
  const claimAudit = findSection(sections, "claimAudit");
  const specialRemarks = findSection(sections, "specialRemarks");
  const uwGuidelines = findSection(sections, "uwGuidelines");

  return {
    grievanceHistory: mapGrievanceSection(grievance.value, grievance.label),
    claimAudit: mapClaimAuditSection(claimAudit.value, claimAudit.label),
    specialRemarks: mapSpecialRemarksSection(specialRemarks.value, specialRemarks.label),
    uwGuidelines: mapUwGuidelinesSection(uwGuidelines.value, uwGuidelines.label),
  };
}

export function mapSearchApplicationSdtRow(
  sections: unknown[],
  dialogSections: SearchApplicationDialogSections,
): SdtDecisionRowData {
  const sdtValue = recordOf(findSection(sections, "sdtDecision").value);
  const fields = sdtValue.fields;
  return {
    financialDecision: fieldValue(fields, "Financial Decision"),
    medicalDecision: fieldValue(fields, "Medical Decision"),
    lumiqDecision: fieldValue(fields, "LumiQ Decision"),
    grievanceHistoryCount: dialogSections.grievanceHistory.rows.length,
    claimAuditCount: dialogSections.claimAudit.rows.length,
    specialRemarksCount: dialogSections.specialRemarks.rows.length,
    uwGuidelinesCount: dialogSections.uwGuidelines.rows.length,
  };
}