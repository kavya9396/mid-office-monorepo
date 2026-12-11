import type { CmoRemarksHistoryEntry, DecisionHistoryRow } from "@insurance-poc/common/cmo";

/** `membersDetails[].sections[]` table. Title and columns come from the section the API sends. */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export type CmoDecisionSection = {
  title: string;
  columns: string[];
};

function emptySection(): CmoDecisionSection {
  return { title: "", columns: [] };
}

function columnLabel(column: unknown): string {
  if (!isRecord(column) || typeof column.label !== "string") return "";
  return column.label.trim();
}

function columnLabels(columns: unknown): string[] {
  if (!Array.isArray(columns)) return [];
  return columns.flatMap((column) => {
    const label = columnLabel(column);
    return label.length > 0 ? [label] : [];
  });
}

function sectionTitle(section: Record<string, unknown>): string {
  if (typeof section.label !== "string") return "";
  return section.label;
}

function decisionSection(section: unknown): CmoDecisionSection | undefined {
  if (!isRecord(section)) return undefined;
  const title = sectionTitle(section).trim();
  if (title.length === 0) return undefined;
  const value = isRecord(section.value) ? section.value : null;
  const columns = value && Array.isArray(value.columns) ? columnLabels(value.columns) : [];
  return { title, columns };
}

function decisionSectionFromMember(member: unknown): CmoDecisionSection | undefined {
  if (!isRecord(member) || !Array.isArray(member.sections)) return undefined;
  for (const section of member.sections) {
    const found = decisionSection(section);
    if (found) return found;
  }
  return undefined;
}

export function readCmoDecisionSection(membersDetails: unknown): CmoDecisionSection {
  if (!Array.isArray(membersDetails) || membersDetails.length === 0) return emptySection();
  // Multi-life: decision table metadata comes from the first `membersDetails[]` profile only.
  const found = decisionSectionFromMember(membersDetails[0]);
  return found ?? emptySection();
}

/** True when DRS sends a named decision section. A null `value` or empty `columns` still counts. */
export function hasCmoDecisionSection(membersDetails: unknown): boolean {
  return readCmoDecisionSection(membersDetails).title.length > 0;
}

function text(value: unknown): string {
  if (typeof value === "string") return value;
  if (value == null) return "";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "";
}

function parsedBody(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const payload = value.trim();
  if (!payload.startsWith("{") && !payload.startsWith("[")) return value;
  try {
    return JSON.parse(payload) as unknown;
  } catch {
    return value;
  }
}

function payloadRecord(payload: unknown): Record<string, unknown> {
  const root = parsedBody(payload);
  if (!isRecord(root)) return {};
  const envelope = isRecord(parsedBody(root.response)) ? parsedBody(root.response) : root;
  if (!isRecord(envelope)) return root;
  const data = parsedBody(envelope.data);
  if (!isRecord(data)) return envelope;
  if (Array.isArray(data.specialTests)) return data;
  const nested = parsedBody(data.data);
  if (isRecord(nested) && Array.isArray(nested.specialTests)) return nested;
  return data;
}

function historyEntry(entry: unknown): CmoRemarksHistoryEntry | undefined {
  if (!isRecord(entry)) return undefined;
  return {
    role: text(entry.poolName),
    name: text(entry.userName),
    ntid: text(entry.ntid),
    date: text(entry.updatedOn),
    decision: text(entry.decision),
    remarks: text(entry.remarks),
    assignTo: firstText([entry.assignToName, entry.assignTo, entry.assignedTo]),
  };
}

function mapHistory(value: unknown): CmoRemarksHistoryEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const mapped = historyEntry(entry);
    return mapped ? [mapped] : [];
  });
}

function isScalarField(value: unknown): boolean {
  return value == null || typeof value === "string" || typeof value === "number" || typeof value === "boolean";
}

function isNestedField(key: string): boolean {
  return key === "currentDecision" || key === "history";
}

function firstText(values: readonly unknown[]): string {
  for (const value of values) {
    const next = text(value);
    if (next.length > 0) return next;
  }
  return "";
}

function historyList(test: Record<string, unknown>): unknown {
  if (Array.isArray(test.history)) return test.history;
  if (Array.isArray(test.remarksHistory)) return test.remarksHistory;
  return [];
}

/** Fetch `specialTests[]` fields, keyed the same way as a DRS column label (`medicalType`, `cmoRemarks`). */
function fieldsFromTest(test: Record<string, unknown>): Record<string, string> {
  const current = isRecord(test.currentDecision) ? test.currentDecision : {};
  const fields: Record<string, string> = {};
  for (const [key, value] of Object.entries(test)) {
    if (isNestedField(key) || !isScalarField(value)) continue;
    fields[key] = text(value);
  }
  fields.cmoRemarks = firstText([current.cmoRemarks, fields.cmoRemarks]);
  fields.cmoDecision = firstText([current.cmoDecision, fields.cmoDecision]);
  const assignedCode = firstText([current.assignTo, current.assignedTo, fields.assignTo, fields.assignedTo]);
  const assignedName = firstText([current.assignToName, fields.assignToName]);
  fields.assignTo = assignedCode;
  fields.assignToName = assignedName;
  fields.assignedTo = assignedName || assignedCode;
  return fields;
}

function rowId(test: Record<string, unknown>, index: number): string {
  const id = text(test.testDtlId);
  if (id.length > 0) return id;
  return String(index + 1);
}

function rowFromTest(test: unknown, index: number): DecisionHistoryRow | undefined {
  if (!isRecord(test)) return undefined;
  return {
    id: rowId(test, index),
    fields: fieldsFromTest(test),
    remarksHistory: mapHistory(historyList(test)),
  };
}

/** `data.specialTests[]` into decision-table rows. Null, empty, or partial tests become blank cells. */
export function mapCmoDecisionRows(payload: unknown): DecisionHistoryRow[] {
  try {
    const tests = payloadRecord(payload).specialTests;
    if (!Array.isArray(tests)) return [];
    return tests.flatMap((test, index) => {
      const row = rowFromTest(test, index);
      return row ? [row] : [];
    });
  } catch {
    return [];
  }
}

/** `data.screenType` of the DRS payload. Sent as `poolName` on cmo-decision save. */
export function readDrsScreenType(payload: unknown): string {
  const screenType = payloadRecord(payload).screenType;
  if (typeof screenType !== "string") return "";
  return screenType.trim();
}

export type CmoDecisionSaveTest = {
  section: string;
  partyId: string;
  cmoDecision: string;
  cmoRemarks: string;
  assignTo: string | null;
};

export type CmoDecisionSaveBody = {
  applicationNumber: string;
  createdBy: string;
  poolName: string;
  specialTests: CmoDecisionSaveTest[];
};

function trimmedField(fields: Record<string, string>, key: string): string {
  const value = fields[key];
  if (typeof value !== "string") return "";
  return value.trim();
}

function remarksField(fields: Record<string, string>): string {
  const value = fields.cmoRemarks;
  if (typeof value !== "string") return "";
  return value;
}

function assignToField(fields: Record<string, string>, clearAssignTo: boolean): string | null {
  if (clearAssignTo) return null;
  const assigned = trimmedField(fields, "assignTo") || trimmedField(fields, "assignedTo");
  if (assigned.length === 0) return null;
  return assigned;
}

function saveTest(row: DecisionHistoryRow, clearAssignTo: boolean, defaultPartyId: string): CmoDecisionSaveTest {
  const fields = row.fields ?? {};
  return {
    section: trimmedField(fields, "section"),
    partyId: trimmedField(fields, "partyId") || defaultPartyId,
    cmoDecision: trimmedField(fields, "cmoDecision"),
    cmoRemarks: remarksField(fields),
    assignTo: assignToField(fields, clearAssignTo),
  };
}

/** Decision-table rows into the cmo-decision save body. HO CMO always sends `assignTo: null`. */
export function buildCmoDecisionSaveBody(input: {
  applicationNumber: string;
  createdBy: string;
  poolName: string;
  rows: readonly DecisionHistoryRow[];
  clearAssignTo: boolean;
  /** Used when a row has no `partyId` from cmo-decision fetch (e.g. new draft rows). */
  defaultPartyId?: string;
}): CmoDecisionSaveBody {
  const defaultPartyId = input.defaultPartyId?.trim() ?? "";
  return {
    applicationNumber: input.applicationNumber.trim(),
    createdBy: input.createdBy.trim(),
    poolName: input.poolName.trim(),
    specialTests: input.rows.map((row) => saveTest(row, input.clearAssignTo, defaultPartyId)),
  };
}
