import { useEffect, useState } from "react";
import type { RequirementColumnKey, RequirementItem } from "./types";

export const isNewRequirement = (row: RequirementItem): boolean =>
  Boolean(row.isNew) || (typeof row.id === "string" && row.id.startsWith("req-"));

export const createEmptyRequirement = (template?: Partial<RequirementItem>): RequirementItem => ({
  id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
  status: "Pending",
  ocrStatus: "-",
  team: "",
  profile: "",
  category: "",
  subCategory: "",
  document: "",
  reason: "",
  fupCode: "",
  extraRemarks: "",
  description: "",
  isNew: true,
  requirementPoolType: "",
  partyId: "",
  memberType: "lifeassured1",
  ...template,
});

const ENTRY_FIELDS: RequirementColumnKey[] = [
  "team",
  "profile",
  "category",
  "subCategory",
  "document",
  "reason",
  "fupCode",
  "extraRemarks",
  "description",
];

/** Team and profile are prefilled on add, so they do not count as user entry. */
const PREFILLED_FIELDS: RequirementColumnKey[] = ["team", "profile"];

/** A newly added row where the user has not entered anything yet. */
export const isEmptyNewRequirement = (row: RequirementItem): boolean =>
  isNewRequirement(row) &&
  ENTRY_FIELDS.filter((key) => !PREFILLED_FIELDS.includes(key)).every(
    (key) => String(row[key] ?? "").trim() === "",
  );

/** Local copy of the rows (edits / removals live here until Save) plus the Save flow. */
export function useRequirementRows(
  requirements: RequirementItem[],
  onSave?: (requirements: RequirementItem[]) => void | Promise<void>,
) {
  const [rows, setRows] = useState<RequirementItem[]>(requirements);
  const [savedRequirements, setSavedRequirements] = useState<RequirementItem[]>(requirements);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setRows(requirements);
    setSavedRequirements(requirements);
  }, [requirements]);

  /** True while an added row is still blank - another one must not be added / saved. */
  const hasEmptyNewRow = rows.some(isEmptyNewRequirement);

  const addRow = (template?: Partial<RequirementItem>) => {
    if (hasEmptyNewRow) return null;
    const newRow = createEmptyRequirement(template);
    setRows((current) => [newRow, ...current]);
    return newRow;
  };

  const updateRow = (row: RequirementItem, key: RequirementColumnKey, value: string) =>
    setRows((current) => current.map((item) => (item.id === row.id ? { ...item, [key]: value } : item)));

  const patchRow = (id: RequirementItem["id"], patch: Partial<RequirementItem>) =>
    setRows((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );

  const removeRow = (id: RequirementItem["id"]) =>
    setRows((current) => current.filter((item) => item.id !== id));

  /** True while the local rows differ from the last saved `requirements`. */
  const isDirty = JSON.stringify(rows) !== JSON.stringify(savedRequirements);

  const save = async () => {
    if (!onSave || saving || hasEmptyNewRow) return;
    setSaving(true);
    try {
      await onSave(rows);
      setSavedRequirements(rows);
    } finally {
      setSaving(false);
    }
  };

  return {
    rows,
    savedRequirements,
    saving,
    isDirty,
    hasEmptyNewRow,
    addRow,
    updateRow,
    patchRow,
    removeRow,
    save,
  };
}
