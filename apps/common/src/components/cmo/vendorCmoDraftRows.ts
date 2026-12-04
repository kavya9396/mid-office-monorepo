import {
  readVendorCmoDecisionDrafts,
  writeVendorCmoDecisionDrafts,
  type VendorCmoDecisionDraft,
} from "@insurance-poc/utils";

import type { AddedCmoDecision } from "./AddMedicalReportDialog";
import { cmoDecisionFieldKey, type DecisionHistoryRow } from "./types";

const REMARKS_FIELD = cmoDecisionFieldKey("CMO Remarks");
const DECISION_FIELD = cmoDecisionFieldKey("CMO Decision");
const ASSIGN_TO_FIELD = cmoDecisionFieldKey("Assign To");
const ASSIGNED_TO_FIELD = cmoDecisionFieldKey("Assigned To");
const MEDICAL_TYPE_FIELD = cmoDecisionFieldKey("Medical Type");

function matchKeys(medicalTest: string, sectionKey: string): string[] {
  return [medicalTest, sectionKey]
    .map((value) => value.trim().toLowerCase())
    .filter((value, index, all) => value.length > 0 && all.indexOf(value) === index);
}

function rowMatches(row: DecisionHistoryRow, medicalTest: string, sectionKey: string): boolean {
  const keys = new Set(matchKeys(medicalTest, sectionKey));
  return [row.fields[MEDICAL_TYPE_FIELD], row.fields.testCode, row.fields.section].some((value) => {
    const key = (value ?? "").trim().toLowerCase();
    return key.length > 0 && keys.has(key);
  });
}

export function vendorDraftId(decision: Pick<AddedCmoDecision, "medicalTest" | "sectionKey">): string {
  const key = decision.sectionKey.trim() || decision.medicalTest.trim() || "added";
  return `local-${key.toLowerCase()}`;
}

/** The one existing row this add belongs to. A shared medical type keeps a separate local row. */
export function vendorDraftTargetId(rows: readonly DecisionHistoryRow[], decision: AddedCmoDecision): string {
  const matches = rows.filter((row) => rowMatches(row, decision.medicalTest, decision.sectionKey));
  if (matches.length === 1) return matches[0].id;
  return vendorDraftId(decision);
}

export function draftFromRow(row: DecisionHistoryRow): VendorCmoDecisionDraft {
  return {
    remarks: row.fields[REMARKS_FIELD] ?? "",
    decision: row.fields[DECISION_FIELD] ?? "",
    assignTo: row.fields[ASSIGN_TO_FIELD] || row.fields[ASSIGNED_TO_FIELD] || "",
    medicalTest: row.fields[MEDICAL_TYPE_FIELD] || row.fields.testCode || "",
    sectionKey: row.fields.section ?? "",
  };
}

function withDraft(row: DecisionHistoryRow, draft: VendorCmoDecisionDraft): DecisionHistoryRow {
  return {
    ...row,
    fields: {
      ...row.fields,
      [REMARKS_FIELD]: draft.remarks,
      [DECISION_FIELD]: draft.decision,
      [ASSIGN_TO_FIELD]: draft.assignTo,
      [ASSIGNED_TO_FIELD]: draft.assignTo,
    },
  };
}

function localRow(id: string, draft: VendorCmoDecisionDraft): DecisionHistoryRow {
  return {
    id,
    fields: {
      [MEDICAL_TYPE_FIELD]: draft.medicalTest,
      testCode: draft.medicalTest,
      section: draft.sectionKey,
      [REMARKS_FIELD]: draft.remarks,
      [DECISION_FIELD]: draft.decision,
      [ASSIGN_TO_FIELD]: draft.assignTo,
      [ASSIGNED_TO_FIELD]: draft.assignTo,
    },
    remarksHistory: [],
  };
}

/**
 * Puts each saved draft on its own row id. A draft whose id is gone after fetch moves onto the
 * single unmatched row with the same medical test. Two such rows are left alone.
 */
export function applyVendorCmoDecisionDrafts(
  rows: readonly DecisionHistoryRow[],
  drafts: Record<string, VendorCmoDecisionDraft>,
): { rows: DecisionHistoryRow[]; drafts: Record<string, VendorCmoDecisionDraft> } {
  const nextDrafts = { ...drafts };
  const claimed = new Set<string>();
  const next = rows.map((row) => {
    const draft = nextDrafts[row.id];
    if (!draft) return row;
    claimed.add(row.id);
    return withDraft(row, draft);
  });

  for (const [id, draft] of Object.entries(drafts)) {
    if (claimed.has(id)) continue;
    const open = next.filter((row) => !claimed.has(row.id) && rowMatches(row, draft.medicalTest, draft.sectionKey));
    if (open.length === 1) {
      const target = open[0];
      const index = next.findIndex((row) => row.id === target.id);
      next[index] = withDraft(target, draft);
      delete nextDrafts[id];
      nextDrafts[target.id] = draft;
      claimed.add(target.id);
      continue;
    }
    if (next.some((row) => row.id === id)) continue;
    next.push(localRow(id, draft));
  }

  return { rows: next, drafts: nextDrafts };
}

export function persistVendorDraftRows(rows: readonly DecisionHistoryRow[], ids: readonly string[]): void {
  if (ids.length === 0) return;
  const drafts = readVendorCmoDecisionDrafts();
  for (const id of ids) {
    const row = rows.find((item) => item.id === id);
    if (!row) continue;
    drafts[id] = draftFromRow(row);
  }
  writeVendorCmoDecisionDrafts(drafts);
}

export function readVendorDraftForRow(
  rows: readonly DecisionHistoryRow[],
  medicalTest: string,
  sectionKey: string,
): { remarks: string; decision: string; assignTo: string } | undefined {
  const probe: AddedCmoDecision = { medicalTest, sectionKey, remarks: "", decision: "", assignTo: "" };
  const targetId = vendorDraftTargetId(rows, probe);
  const row = rows.find((item) => item.id === targetId);
  if (!row) return undefined;
  const draft = draftFromRow(row);
  return { remarks: draft.remarks, decision: draft.decision, assignTo: draft.assignTo };
}
