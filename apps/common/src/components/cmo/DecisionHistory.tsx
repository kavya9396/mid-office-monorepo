import { useEffect, useRef, useState } from "react";
import { readVendorCmoDecisionDrafts, writeVendorCmoDecisionDrafts } from "@insurance-poc/utils";
import {
  CustomBox,
  CustomButton,
  CustomDialog,
  CustomSelect,
  CustomTable,
  CustomTextField,
  CustomTypography,
  DeleteIcon,
  EditIcon,
  EyeIcon,
  type Column,
} from "@insurance-poc/ui";

import AddMedicalReportDialog, { type AddedCmoDecision } from "./AddMedicalReportDialog";
import type { MedicalFetchResult } from "../../modules/Medical/medical.mapper";
import type { MedicalSaveRequest, MedicalSaveResponse } from "../../modules/Medical/medical.save";
import EditSpecialMedicalDialog, { type FetchMedicalDetails } from "./EditSpecialMedicalDialog";
import {
  CMO_DECISION_MASTER_EMPTY_MESSAGE,
  getCmoDecisionOptions,
  isReferToSecondOpinion,
} from "./cmoDecisionOptions";
import type { CmoMemberProfile } from "./cmoMemberProfiles";
import { resolveSpecialMedicalTestCode } from "./specialMedicalOptions";
import { cmoDecisionFieldKey, type CmoRemarksHistoryEntry, type DecisionHistoryRow } from "./types";
import {
  applyVendorCmoDecisionDrafts,
  persistVendorDraftRows,
  readVendorDraftForRow,
  vendorDraftTargetId,
} from "./vendorCmoDraftRows";

const formatRaisedDate = (isoDate: string) => {
  if (!isoDate) return "-";
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

type ViewRow = Record<string, string>;

type DecisionHistoryProps = Readonly<{
  title: string;
  columns: readonly string[];
  rows?: DecisionHistoryRow[] | null;
  readOnly?: boolean;
  /** Decision fetch in progress. Spinner stays in the table body. */
  loading?: boolean;
  /** API failure text, shown in the table body. */
  statusMessage?: string;
  /** Assign To choices. Passed only by Vendor CMO, after "refer to 2nd Opinion". */
  assignToOptions?: readonly { label: string; value: string }[];
  assignToLoading?: boolean;
  assignToMessage?: string;
  onReferToSecondOpinionChange?: (active: boolean) => void;
  /** Latest table rows, including edits, for cmo-decision save. */
  onRowsChange?: (rows: DecisionHistoryRow[]) => void;
  /** DRS application number sent on medical-data/save from Add Special Medical. */
  applicationNumber?: string;
  /** DRS applicant party id sent on medical-data/save from Add Special Medical. */
  partyId?: string;
  /** When multiple DRS members exist, Add uses per-profile party ids (see `readCmoMemberProfiles`). */
  memberProfiles?: readonly CmoMemberProfile[];
  onSaveSpecialMedical?: (request: MedicalSaveRequest) => Promise<MedicalSaveResponse>;
  /** Vendor edit: fetch the applicant's medical record when the edit icon is clicked. */
  onFetchMedical?: FetchMedicalDetails;
  /** Vendor edit: save the fetched test. Does not call cmo-decision save. */
  onSaveEditedMedical?: (request: MedicalSaveRequest) => Promise<MedicalSaveResponse>;
  /** Vendor edit: reload medical details after Confirm saves them. */
  onRefetchMedical?: () => Promise<MedicalFetchResult | null>;
  onNotify?: (message: string, severity?: "success" | "error" | "info") => void;
  /** First column with an Edit icon. Vendor CMO only. Opens the special-medical form for the row `testCode`. */
  showActionColumn?: boolean;
  /** Table header Add control and Add Special Medical dialog. Vendor CMO sets this to false. */
  showAddButton?: boolean;
  /**
   * HO CMO: Add also asks for CMO Remarks, CMO Decision, and Assign To. The Action column gets Edit on every row
   * and Delete on rows added in this session. Needs the same medical fetch/save props as Vendor edit.
   */
  showEditDelete?: boolean;
  /** Bumped after a successful cmo-decision save and fetch so the table drops the session draft. */
  draftResetKey?: number;
}>;

const REMARKS_FIELD = cmoDecisionFieldKey("CMO Remarks");
const DECISION_FIELD = cmoDecisionFieldKey("CMO Decision");
const HISTORY_FIELD = cmoDecisionFieldKey("Remarks History");
const ASSIGN_TO_FIELD = cmoDecisionFieldKey("Assign To");
const ASSIGNED_TO_FIELD = cmoDecisionFieldKey("Assigned To");
const MEDICAL_TYPE_FIELD = cmoDecisionFieldKey("Medical Type");
const RAISED_DATE_FIELD = cmoDecisionFieldKey("Raised Date");
const RECEIVED_DATE_FIELD = cmoDecisionFieldKey("Received Date");
const REPEAT_TEST_COUNTER_LABEL = "Repeat Test Counter";
const REPEAT_TEST_COUNTER_FIELD = cmoDecisionFieldKey(REPEAT_TEST_COUNTER_LABEL);
const ACTION_COLUMN_KEY = "action";

/** Pixel weight from the longest response value, then turned into a share of the table. */
function columnWeight(field: string, label: string, values: readonly string[]): number {
  const longest = values.reduce((max, value) => Math.max(max, value.trim().length), 0);
  if (field === ACTION_COLUMN_KEY || field === HISTORY_FIELD) return 64;
  if (field === REMARKS_FIELD) return Math.max(168, Math.min(280, longest * 8 + 48));
  if (field === DECISION_FIELD || isAssignToField(field)) return Math.max(132, Math.min(200, longest * 8 + 64));
  const measured = longest > 0 ? longest : Math.min(label.trim().length, 10);
  return Math.max(64, Math.min(160, measured * 8 + 28));
}

function columnWidths(
  labels: readonly string[],
  rows: readonly ViewRow[],
  includeAction: boolean,
  actionWeight: number,
): Record<string, string> {
  const weights: { key: string; weight: number }[] = [];
  if (includeAction) {
    weights.push({ key: ACTION_COLUMN_KEY, weight: actionWeight });
  }
  for (const label of labels) {
    const field = cmoDecisionFieldKey(label);
    const values = rows.map((row) => row[field] ?? "");
    weights.push({ key: field, weight: columnWeight(field, label, values) });
  }
  const total = weights.reduce((sum, item) => sum + item.weight, 0) || 1;
  return Object.fromEntries(weights.map((item) => [item.key, `${(item.weight / total) * 100}%`]));
}

function isAssignToField(field: string): boolean {
  return field === ASSIGN_TO_FIELD || field === ASSIGNED_TO_FIELD;
}

/**
 * The decision fetch sends `repeatTestCounter` before DRS has a column for it.
 * Insert the same label DRS will use, and leave a column DRS already sent in place.
 */
function withRepeatTestCounterColumn(labels: readonly string[]): string[] {
  if (labels.length === 0 || labels.some((label) => cmoDecisionFieldKey(label) === REPEAT_TEST_COUNTER_FIELD)) {
    return [...labels];
  }
  const next = [...labels];
  const receivedIndex = next.findIndex((label) => cmoDecisionFieldKey(label) === RECEIVED_DATE_FIELD);
  const remarksIndex = next.findIndex((label) => cmoDecisionFieldKey(label) === REMARKS_FIELD);
  const fallbackIndex = remarksIndex >= 0 ? remarksIndex : next.length;
  const insertAt = receivedIndex >= 0 ? receivedIndex + 1 : fallbackIndex;
  next.splice(insertAt, 0, REPEAT_TEST_COUNTER_LABEL);
  return next;
}

/** Assign To follows CMO Decision. Remarks History stays the last column. */
function orderDecisionColumns(labels: readonly string[]): string[] {
  const history: string[] = [];
  const assignTo: string[] = [];
  const rest: string[] = [];
  for (const label of labels) {
    const field = cmoDecisionFieldKey(label);
    if (field === HISTORY_FIELD) history.push(label);
    else if (isAssignToField(field)) assignTo.push(label);
    else rest.push(label);
  }
  const decisionIndex = rest.findIndex((label) => cmoDecisionFieldKey(label) === DECISION_FIELD);
  if (decisionIndex >= 0) rest.splice(decisionIndex + 1, 0, ...assignTo);
  else rest.push(...assignTo);
  return [...rest, ...history];
}

function assignToValue(fields: Record<string, string> | undefined): string {
  return fields?.[ASSIGN_TO_FIELD] || fields?.[ASSIGNED_TO_FIELD] || "";
}

function withAssignTo(fields: Record<string, string>, value: string): Record<string, string> {
  if (value.trim().length === 0) return clearAssignToFields(fields);
  return { ...fields, [ASSIGN_TO_FIELD]: value, [ASSIGNED_TO_FIELD]: value };
}

function clearAssignToFields(fields: Record<string, string>): Record<string, string> {
  return {
    ...fields,
    [ASSIGN_TO_FIELD]: "",
    [ASSIGNED_TO_FIELD]: "",
    assignToName: "",
  };
}

function decisionMatchKeys(decision: AddedCmoDecision): string[] {
  return [decision.medicalTest, decision.sectionKey]
    .map((value) => value.trim().toLowerCase())
    .filter((value, index, all) => value.length > 0 && all.indexOf(value) === index);
}

function rowMatchesDecision(row: DecisionHistoryRow, decision: AddedCmoDecision): boolean {
  const keys = new Set(decisionMatchKeys(decision));
  return [row.fields[MEDICAL_TYPE_FIELD], row.fields.testCode, row.fields.section].some((value) => {
    const key = (value ?? "").trim().toLowerCase();
    return key.length > 0 && keys.has(key);
  });
}

function withEnteredDecision(row: DecisionHistoryRow, decision: AddedCmoDecision): DecisionHistoryRow {
  return {
    ...row,
    fields: {
      ...row.fields,
      [REMARKS_FIELD]: decision.remarks,
      [DECISION_FIELD]: decision.decision,
      ...withAssignTo({}, decision.assignTo),
    },
  };
}

/** Keeps Vendor decisions typed in Add/Edit on the table after cmo-decision fetch replaces the rows. */
function applyEnteredDecisions(
  rows: DecisionHistoryRow[],
  entered: readonly AddedCmoDecision[],
): DecisionHistoryRow[] {
  if (entered.length === 0) return rows;
  const used = new Set<number>();
  const next = rows.map((row) => {
    const matchIndex = entered.findIndex((item, index) => !used.has(index) && rowMatchesDecision(row, item));
    if (matchIndex < 0) return row;
    used.add(matchIndex);
    return withEnteredDecision(row, entered[matchIndex]);
  });
  entered.forEach((item, index) => {
    if (used.has(index)) return;
    const key = decisionMatchKeys(item)[0] ?? `added-${index}`;
    next.push({
      id: `local-${key}`,
      fields: {
        [MEDICAL_TYPE_FIELD]: item.medicalTest,
        testCode: item.medicalTest,
        section: item.sectionKey,
        [REMARKS_FIELD]: item.remarks,
        [DECISION_FIELD]: item.decision,
        ...withAssignTo({}, item.assignTo),
      },
      remarksHistory: [],
    });
  });
  return next;
}

function rememberEnteredDecision(
  current: readonly AddedCmoDecision[],
  next: AddedCmoDecision,
): AddedCmoDecision[] {
  const keys = new Set(decisionMatchKeys(next));
  return [
    ...current.filter((item) => !decisionMatchKeys(item).some((key) => keys.has(key))),
    next,
  ];
}

function safeRows(rows: DecisionHistoryRow[] | null | undefined): DecisionHistoryRow[] {
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const id = typeof row.id === "string" && row.id.length > 0 ? row.id : "";
    if (id.length === 0) return [];
    const fields: Record<string, string> = {};
    if (row.fields && typeof row.fields === "object") {
      for (const [key, value] of Object.entries(row.fields)) {
        fields[key] = value == null ? "" : String(value);
      }
    }
    const specialMedicalValues = row.specialMedicalValues && typeof row.specialMedicalValues === "object"
      ? Object.fromEntries(
          Object.entries(row.specialMedicalValues).map(([key, value]) => [key, value == null ? "" : String(value)]),
        )
      : undefined;
    return [{
      id,
      fields,
      remarksHistory: Array.isArray(row.remarksHistory) ? row.remarksHistory : [],
      ...(specialMedicalValues ? { specialMedicalValues } : {}),
    }];
  });
}

const DecisionHistory = ({
  title,
  columns,
  rows,
  readOnly = false,
  loading = false,
  statusMessage = "",
  assignToOptions,
  assignToLoading = false,
  assignToMessage = "",
  onReferToSecondOpinionChange,
  onRowsChange,
  showActionColumn = false,
  showAddButton = true,
  showEditDelete = false,
  applicationNumber = "",
  partyId = "",
  memberProfiles = [],
  onSaveSpecialMedical,
  onFetchMedical,
  onSaveEditedMedical,
  onRefetchMedical,
  onNotify,
  draftResetKey = 0,
}: Readonly<DecisionHistoryProps>) => {
  const [items, setItems] = useState<DecisionHistoryRow[]>(() => safeRows(rows));
  const [addOpen, setAddOpen] = useState(false);
  const [editRowId, setEditRowId] = useState<string | null>(null);
  const [draftDecision, setDraftDecision] = useState("");
  const [addDraftDecision, setAddDraftDecision] = useState("");
  const enteredDecisionsRef = useRef<AddedCmoDecision[]>([]);
  /** Decisions added through Add in this session. Only their rows can be deleted. */
  const addedDecisionsRef = useRef<AddedCmoDecision[]>([]);
  /** Deleted rows. A decision refetch must not bring them back. */
  const removedRowsRef = useRef<Map<string, DecisionHistoryRow>>(new Map());
  const hasActions = showActionColumn || showEditDelete;
  const pendingDraftIds = useRef<string[]>([]);
  const [historyRow, setHistoryRow] = useState<{ label: string; entries: CmoRemarksHistoryEntry[] } | null>(null);

  useEffect(() => {
    if (!showActionColumn) {
      setItems(
        applyEnteredDecisions(safeRows(rows), enteredDecisionsRef.current).filter(
          (row) => !removedRowsRef.current.has(row.id),
        ),
      );
      return;
    }
    const stored = readVendorCmoDecisionDrafts();
    const merged = applyVendorCmoDecisionDrafts(safeRows(rows), stored);
    if (JSON.stringify(merged.drafts) !== JSON.stringify(stored)) {
      writeVendorCmoDecisionDrafts(merged.drafts);
    }
    setItems(merged.rows);
  }, [rows, showActionColumn, draftResetKey]);

  useEffect(() => {
    if (!showActionColumn || pendingDraftIds.current.length === 0) return;
    const ids = pendingDraftIds.current;
    pendingDraftIds.current = [];
    persistVendorDraftRows(items, ids);
  }, [items, showActionColumn]);

  const rememberDecision = (decision: AddedCmoDecision) => {
    const normalized: AddedCmoDecision = {
      ...decision,
      assignTo: isReferToSecondOpinion(decision.decision) ? decision.assignTo : "",
    };
    if (showActionColumn) {
      setItems((current) => {
        const targetId = vendorDraftTargetId(current, normalized);
        const existing = current.some((row) => row.id === targetId);
        const next = existing
          ? current.map((row) => (row.id === targetId ? withEnteredDecision(row, normalized) : row))
          : [
              ...current,
              withEnteredDecision(
                {
                  id: targetId,
                  fields: {
                    [MEDICAL_TYPE_FIELD]: normalized.medicalTest,
                    testCode: normalized.medicalTest,
                    section: normalized.sectionKey,
                  },
                  remarksHistory: [],
                },
                normalized,
              ),
            ];
        pendingDraftIds.current = [targetId];
        return next;
      });
      return;
    }
    enteredDecisionsRef.current = rememberEnteredDecision(enteredDecisionsRef.current, normalized);
    addedDecisionsRef.current = rememberEnteredDecision(addedDecisionsRef.current, normalized);
    for (const [id, removed] of removedRowsRef.current) {
      if (rowMatchesDecision(removed, normalized)) removedRowsRef.current.delete(id);
    }
    setItems((current) => applyEnteredDecisions(current, enteredDecisionsRef.current));
  };

  const isAddedRow = (row: DecisionHistoryRow) =>
    addedDecisionsRef.current.some((decision) => rowMatchesDecision(row, decision));

  const deleteRow = (id: string) => {
    const row = items.find((item) => item.id === id);
    if (!row) return;
    removedRowsRef.current.set(id, row);
    addedDecisionsRef.current = addedDecisionsRef.current.filter((decision) => !rowMatchesDecision(row, decision));
    enteredDecisionsRef.current = enteredDecisionsRef.current.filter((decision) => !rowMatchesDecision(row, decision));
    setItems((current) => current.filter((item) => item.id !== id));
  };

  const referToSecondOpinion =
    items.some((row) => isReferToSecondOpinion(row.fields[DECISION_FIELD] ?? "")) ||
    (hasActions && editRowId !== null && isReferToSecondOpinion(draftDecision)) ||
    (hasActions && showAddButton && addOpen && isReferToSecondOpinion(addDraftDecision));
  useEffect(() => {
    onReferToSecondOpinionChange?.(referToSecondOpinion);
  }, [onReferToSecondOpinionChange, referToSecondOpinion]);

  useEffect(() => {
    onRowsChange?.(items);
  }, [items, onRowsChange]);

  const updateField = (id: string, field: string, value: string) => {
    if (showActionColumn && (field === REMARKS_FIELD || field === DECISION_FIELD || isAssignToField(field))) {
      pendingDraftIds.current = [id];
    }
    setItems((current) =>
      current.map((row) => {
        if (row.id !== id) return row;
        if (field === DECISION_FIELD) {
          const nextFields = { ...row.fields, [field]: value };
          if (!isReferToSecondOpinion(value)) {
            return { ...row, fields: clearAssignToFields(nextFields) };
          }
          return { ...row, fields: nextFields };
        }
        if (!isAssignToField(field)) return { ...row, fields: { ...row.fields, [field]: value } };
        const label = assignToOptions?.find((option) => option.value === value)?.label ?? "";
        return {
          ...row,
          fields: {
            ...withAssignTo(row.fields, value),
            ...(label ? { [ASSIGNED_TO_FIELD]: label, assignToName: label } : {}),
          },
        };
      }),
    );
  };
  const cmoDecisionOptions = getCmoDecisionOptions();
  const missingCmoDecisions = cmoDecisionOptions.length === 0;
  const viewRows: ViewRow[] = items.map((row) => ({ id: row.id, ...(row.fields) }));
  const draftRevision = items
    .map((row) =>
      [row.id, row.fields[REMARKS_FIELD] ?? "", row.fields[DECISION_FIELD] ?? "", assignToValue(row.fields)].join("|"),
    )
    .join("||");
  const columnLabels = orderDecisionColumns(
    withRepeatTestCounterColumn(Array.isArray(columns) ? columns.filter((label) => label.trim().length > 0) : []),
  );

  const editRow = items.find((row) => row.id === editRowId);
  const widths = columnWidths(columnLabels, viewRows, hasActions, showEditDelete ? 88 : 64);
  const actionColumn: Column<ViewRow> = {
    key: ACTION_COLUMN_KEY,
    header: "Action",
    width: widths[ACTION_COLUMN_KEY],
    render: (_value, row) => (
      <CustomBox sx={{ display: "flex", alignItems: "center", justifyContent: "flex-start", gap: 0.5 }}>
        <CustomButton
          type="button"
          variant="outlined"
          size="small"
          aria-label="Edit"
          onClick={() => {
            setDraftDecision(items.find((item) => item.id === row.id)?.fields[DECISION_FIELD] ?? "");
            setEditRowId(row.id);
          }}
          sx={{ width: 32, minWidth: 32, height: 28, p: 0.5, borderRadius: "6px" }}
        >
          <EditIcon width={16} height={16} />
        </CustomButton>
        {showEditDelete && items.some((item) => item.id === row.id && isAddedRow(item)) ? (
          <CustomButton
            type="button"
            variant="outlined"
            size="small"
            aria-label="Delete"
            onClick={() => deleteRow(row.id)}
            sx={{ width: 32, minWidth: 32, height: 28, p: 0.5, borderRadius: "6px" }}
          >
            <DeleteIcon width={16} height={16} />
          </CustomButton>
        ) : null}
      </CustomBox>
    ),
  };
  const tableColumns: Column<ViewRow>[] = [
    ...(hasActions ? [actionColumn] : []),
    ...columnLabels.map((label): Column<ViewRow> => {
    const field = cmoDecisionFieldKey(label);
    if (field === REMARKS_FIELD) {
      return {
        key: field,
        header: label,
        width: widths[field],
        render: (_value, row) => (
          <CustomTextField
            fullWidth
            placeholder="Enter CMO remarks"
            disabled={readOnly}
            value={row[field] ?? ""}
            onChange={(event) => updateField(row.id, field, event.target.value)}
            sx={{
              "& .MuiOutlinedInput-root": { height: 40, minHeight: 40 },
            }}
          />
        ),
      };
    }
    if (field === DECISION_FIELD) {
      return {
        key: field,
        header: label,
        width: widths[field],
        render: (_value, row) => (
          <CustomSelect
            fullWidth
            placeholder={missingCmoDecisions ? CMO_DECISION_MASTER_EMPTY_MESSAGE : "Select decision"}
            disabled={readOnly || missingCmoDecisions}
            error={missingCmoDecisions}
            value={row[field] ?? ""}
            options={cmoDecisionOptions}
            onChange={(value) => updateField(row.id, field, value)}
          />
        ),
      };
    }
    if (isAssignToField(field) && assignToOptions) {
      return {
        key: field,
        header: label,
        width: widths[field],
        render: (_value, row) => {
          if (!isReferToSecondOpinion(row[DECISION_FIELD] ?? "")) {
            return "—";
          }
          const assignedCode = row[ASSIGN_TO_FIELD] || row[field] || "";
          return (
            <CustomSelect
              fullWidth
              placeholder={assignToLoading ? "Loading" : "Select"}
              disabled={readOnly || assignToLoading}
              error={assignToMessage.length > 0}
              helperText={assignToMessage}
              value={assignedCode}
              options={[...assignToOptions]}
              onChange={(value) => updateField(row.id, ASSIGN_TO_FIELD, value)}
            />
          );
        },
      };
    }
    if (field === HISTORY_FIELD) {
      return {
        key: field,
        header: label,
        width: widths[field],
        render: (_value, row) => {
          const history = items.find((item) => item.id === row.id)?.remarksHistory;
          const entries = Array.isArray(history) ? history : [];
          return (
            <CustomBox sx={{ display: "flex", justifyContent: "center" }}>
              <CustomButton
                variant="text"
                aria-label={label}
                disabled={entries.length === 0}
                onClick={() => setHistoryRow({ label, entries })}
                sx={{ minWidth: 0, p: 0.5 }}
              >
                <EyeIcon />
              </CustomButton>
            </CustomBox>
          );
        },
      };
    }
    return { key: field, header: label, width: widths[field] };
  }),
  ];

  return (
    <>
      <CustomTable
        title={title}
        columns={tableColumns}
        data={loading || statusMessage.length > 0 ? [] : viewRows}
        loading={loading}
        emptyMessage={statusMessage.length > 0 ? statusMessage : "No data available"}
        getRowId={(row) => row.id}
        headerAction={
          readOnly || !showAddButton ? null : (
            <CustomButton
              variant="outlined"
              onClick={() => setAddOpen(true)}
              sx={{
                minWidth: 72,
                borderRadius: "18px",
                backgroundColor: "#FFFFFF",
                color: "#A92129",
                borderColor: "#FFFFFF",
                "&:hover": { backgroundColor: "#FFF4EC", borderColor: "#FFFFFF" },
              }}
            >
              Add
            </CustomButton>
          )
        }
      />

      <EditSpecialMedicalDialog
        open={hasActions && editRowId !== null}
        testCode={resolveSpecialMedicalTestCode(editRow?.fields)}
        rowFields={editRow?.fields}
        applicationNumber={applicationNumber}
        partyId={partyId}
        decision={{
          remarks: editRow?.fields[REMARKS_FIELD] ?? "",
          decision: editRow?.fields[DECISION_FIELD] ?? "",
          assignTo: assignToValue(editRow?.fields),
        }}
        assignToOptions={assignToOptions}
        assignToLoading={assignToLoading}
        assignToMessage={assignToMessage}
        onDecisionChange={setDraftDecision}
        onFetchMedical={onFetchMedical}
        onSaveMedical={onSaveEditedMedical}
        onClose={() => {
          setDraftDecision("");
          setEditRowId(null);
        }}
        onConfirmed={async (decisionDraft, message) => {
          if (!editRowId) return;
          const rowId = editRowId;
          const assignTo = isReferToSecondOpinion(decisionDraft.decision) ? decisionDraft.assignTo : "";
          pendingDraftIds.current = [rowId];
          const editedRow = items.find((row) => row.id === rowId);
          if (!showActionColumn && editedRow) {
            const medicalTest = editedRow.fields.testCode || editedRow.fields[MEDICAL_TYPE_FIELD] || "";
            const sectionKey = editedRow.fields.section ?? "";
            if (medicalTest.length > 0 || sectionKey.length > 0) {
              enteredDecisionsRef.current = rememberEnteredDecision(enteredDecisionsRef.current, {
                medicalTest,
                sectionKey,
                remarks: decisionDraft.remarks,
                decision: decisionDraft.decision,
                assignTo,
              });
            }
          }
          setItems((current) =>
            current.map((row) =>
              row.id === rowId
                ? {
                    ...row,
                    fields: withAssignTo(
                      {
                        ...row.fields,
                        [REMARKS_FIELD]: decisionDraft.remarks,
                        [DECISION_FIELD]: decisionDraft.decision,
                      },
                      assignTo,
                    ),
                  }
                : row,
            ),
          );
          try {
            await onRefetchMedical?.();
          } catch {
            // The medical save already succeeded. The next edit loads the record again.
          }
          if (message.length > 0) onNotify?.(message, "success");
          setDraftDecision("");
          setEditRowId(null);
        }}
      />

      {showAddButton ? (
        <AddMedicalReportDialog
          open={addOpen}
          onClose={() => {
            setAddDraftDecision("");
            setAddOpen(false);
          }}
          applicationNumber={applicationNumber}
          partyId={partyId}
          onSaveSpecialMedical={onSaveSpecialMedical}
          showCmoDecisionFields={hasActions}
          hideAddedTests={!showActionColumn}
          assignToOptions={assignToOptions}
          assignToLoading={assignToLoading}
          assignToMessage={assignToMessage}
          onCmoDecisionChange={setAddDraftDecision}
          readCmoDraft={(medicalTest, sectionKey) => readVendorDraftForRow(items, medicalTest, sectionKey)}
          draftRevision={draftRevision}
          decisionTableRows={items}
          memberProfiles={memberProfiles}
          onSpecialMedicalSaved={(message, decision) => {
            if (decision) rememberDecision(decision);
            setAddDraftDecision("");
            setAddOpen(false);
            if (message.length > 0) onNotify?.(message, "success");
          }}
          onSave={(draft) => {
            setItems((current) => [
              ...current,
              {
                id: `${Date.now()}`,
                fields: {
                  [MEDICAL_TYPE_FIELD]: draft.medicalTest,
                  [RAISED_DATE_FIELD]: formatRaisedDate(draft.testDate),
                  [REMARKS_FIELD]: draft.remarks,
                },
                remarksHistory: [],
              },
            ]);
            setAddOpen(false);
          }}
        />
      ) : null}

      <CustomDialog
        open={historyRow !== null}
        onClose={() => setHistoryRow(null)}
        title={historyRow?.label ?? ""}
        maxWidth="sm"
      >
        <CustomBox sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
          {historyRow?.entries.map((entry, index) => (
            <CustomBox key={`${entry?.ntid ?? ""}-${entry?.date ?? ""}-${index}`}>
              <CustomTypography sx={{ fontSize: "12px", fontWeight: 700 }}>
                {entry?.role ?? ""} · {entry?.name ?? ""} · {entry?.ntid ?? ""}
              </CustomTypography>
              <CustomTypography sx={{ fontSize: "11px", color: "#4A4A4A" }}>
                {entry?.date ?? ""}
              </CustomTypography>
              <CustomTypography sx={{ fontSize: "12px", mt: 0.5 }}>
                {entry?.decision ?? ""} - {entry?.remarks ?? ""}
              </CustomTypography>
              {entry?.assignTo ? (
                <CustomTypography sx={{ fontSize: "12px", mt: 0.5 }}>
                  {entry.assignTo}
                </CustomTypography>
              ) : null}
            </CustomBox>
          ))}
        </CustomBox>
      </CustomDialog>
    </>
  );
};

export default DecisionHistory;
