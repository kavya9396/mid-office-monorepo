import { useCallback, useMemo, useState } from "react";
import type { RequirementColumnKey, RequirementItem, RequirementStatusOption } from "./types";
import { buildRequirementMstRequest, fetchRequirementMstLevel } from "./requirementMstApi";
import { formatFupLabel } from "./requirementMstTypes";
import {
  getRequirementMstRowEntries,
  getRequirementMstRowSession,
  setRequirementMstRowEntries,
  setRequirementMstRowSession,
  type RequirementMstRowSession,
} from "./requirementMstSession";
import type {
  RequirementMstCascadeKey,
  RequirementMstEntry,
  RequirementMstRequest,
} from "./requirementMstTypes";
import { isNewRequirement } from "./useRequirementRows";

const CASCADE_KEYS: RequirementMstCascadeKey[] = [
  "category",
  "subCategory",
  "document",
  "reason",
  "fupCode",
];

const CLEAR_AFTER: Record<string, RequirementColumnKey[]> = {
  team: ["category", "subCategory", "document", "reason", "fupCode", "description", "ocrStatus"],
  category: ["subCategory", "document", "reason", "fupCode", "description", "ocrStatus"],
  subCategory: ["document", "reason", "fupCode", "description", "ocrStatus"],
  document: ["reason", "fupCode", "description", "ocrStatus"],
  reason: ["fupCode", "description", "ocrStatus"],
  fupCode: ["description"],
};

const ENTRY_VALUE: Record<RequirementMstCascadeKey, (entry: RequirementMstEntry) => string> = {
  category: (entry) => entry.category,
  subCategory: (entry) => entry.subCategory,
  document: (entry) => entry.document,
  reason: (entry) => entry.reason,
  fupCode: (entry) => entry.code,
};

type LocalResolution = {
  /** Final value of every cascade field (kept, cleared when no longer valid, or prefilled). */
  values: Record<RequirementMstCascadeKey, string>;
  /**
   * Dropdown options per field. A selected field whose earlier fields are all set lists everything left by
   * those earlier fields (so it can be changed); any other field lists what is left by every other selected field.
   */
  options: Record<RequirementMstCascadeKey, string[]>;
  /** Set when every field has a value. */
  complete: RequirementMstEntry | null;
};

/** Entries matching the selected values of the given cascade fields (all fields by default). */
function filterEntries(
  entries: RequirementMstEntry[],
  values: Partial<Record<RequirementMstCascadeKey, string>>,
  keys: readonly RequirementMstCascadeKey[] = CASCADE_KEYS,
): RequirementMstEntry[] {
  return entries.filter((entry) => keys.every((key) => !values[key] || ENTRY_VALUE[key](entry) === values[key]));
}

function distinctValues(entries: RequirementMstEntry[], key: RequirementMstCascadeKey): string[] {
  return [...new Set(entries.map(ENTRY_VALUE[key]).filter((value) => value.length > 0))];
}

/**
 * Resolves the cascade dropdowns from the team-level `requirements` list. Every dropdown stays open and
 * any of them can be selected first.
 * - Selected values that no longer match the changed field are dropped.
 * - An empty field with only one possible value is prefilled.
 * - Walking forward from the changed field, the first empty field with several possible values stops the
 *   walk so the user selects it. Empty fields before the changed field are just filled when they have a
 *   single possible value and otherwise left as dropdowns.
 */
function resolveLocally(
  entries: RequirementMstEntry[],
  row: RequirementItem,
  changedKey?: RequirementMstCascadeKey,
): LocalResolution {
  const changedIndex = changedKey ? CASCADE_KEYS.indexOf(changedKey) : -1;
  const priority = changedKey ? [changedKey, ...CASCADE_KEYS.filter((key) => key !== changedKey)] : CASCADE_KEYS;
  const values: Partial<Record<RequirementMstCascadeKey, string>> = {};
  for (const key of priority) {
    const wanted = row[key].trim();
    if (wanted && filterEntries(entries, { ...values, [key]: wanted }).length > 0) values[key] = wanted;
  }

  let progress = true;
  while (progress) {
    progress = false;
    for (const [index, key] of CASCADE_KEYS.entries()) {
      if (values[key]) continue;
      const possible = distinctValues(filterEntries(entries, values), key);
      if (possible.length === 1) {
        values[key] = possible[0];
        progress = true;
      } else if (index > changedIndex) {
        break;
      }
    }
  }

  const finalValues = perKey((key) => values[key] ?? "");
  const options = perKey((key) => {
    const index = CASCADE_KEYS.indexOf(key);
    const before = CASCADE_KEYS.slice(0, index);
    // A selected field with every earlier field set is only limited by those (so it can be changed freely).
    // Otherwise a later selection (e.g. FUP Code picked first) also limits it.
    const limitedByLater = !values[key] || before.some((other) => !values[other]);
    const others = limitedByLater ? CASCADE_KEYS.filter((other) => other !== key) : before;
    return distinctValues(filterEntries(entries, values, others), key);
  });
  const complete = CASCADE_KEYS.every((key) => finalValues[key]) ? (filterEntries(entries, values)[0] ?? null) : null;
  return { values: finalValues, options, complete };
}

function perKey<T>(build: (key: RequirementMstCascadeKey) => T): Record<RequirementMstCascadeKey, T> {
  return {
    category: build("category"),
    subCategory: build("subCategory"),
    document: build("document"),
    reason: build("reason"),
    fupCode: build("fupCode"),
  };
}

function rowId(row: RequirementItem): string {
  return String(row.id);
}

function toOptions(values: string[]): RequirementStatusOption[] {
  return values.map((value) => ({ label: value, value }));
}

/** FUP options show "code - description"; the option value (and so the request payload) stays the code only. */
function toFupOptions(codes: string[], entries: RequirementMstEntry[] | undefined): RequirementStatusOption[] {
  return codes.map((code) => {
    const description = entries?.find((entry) => entry.code === code && entry.description)?.description;
    return { label: formatFupLabel(code, description), value: code };
  });
}

function disableFrom(field: RequirementMstCascadeKey): RequirementMstCascadeKey[] {
  const index = CASCADE_KEYS.indexOf(field);
  return CASCADE_KEYS.filter((_, i) => i > index);
}

function resetCascadeSession(current: RequirementMstRowSession, fromKey: RequirementColumnKey): RequirementMstRowSession {
  const next: RequirementMstRowSession = {
    options: { ...current.options },
    enabled: { ...current.enabled },
  };

  if (fromKey === "team") {
    for (const key of CASCADE_KEYS) {
      delete next.options[key];
      delete next.enabled[key];
    }
    return next;
  }

  const fromCascade = fromKey as RequirementMstCascadeKey;
  if (!CASCADE_KEYS.includes(fromCascade)) return next;

  for (const key of disableFrom(fromCascade)) {
    delete next.options[key];
    next.enabled[key] = false;
  }
  return next;
}

function buildMstBody(row: RequirementItem): RequirementMstRequest["requirementMst"] {
  return {
    team: row.team.trim() || undefined,
    category: row.category.trim() || undefined,
    subCategory: row.subCategory.trim() || undefined,
    document: row.document.trim() || undefined,
    reason: row.reason.trim() || undefined,
    fupCode: row.fupCode.trim() || undefined,
  };
}

type PatchRow = (
  id: RequirementItem["id"],
  patch: Partial<RequirementItem>,
) => void;

export function useRequirementMstCascade(patchRow: PatchRow) {
  const [sessionRevision, setSessionRevision] = useState(0);
  const bumpSessionRevision = useCallback(
    () => setSessionRevision((value) => value + 1),
    [],
  );

  const resolveRowFieldOptions = useCallback(
    (row: RequirementItem, key: RequirementColumnKey): RequirementStatusOption[] | undefined => {
      if (!isNewRequirement(row)) return undefined;
      if (!CASCADE_KEYS.includes(key as RequirementMstCascadeKey)) return undefined;
      const session = getRequirementMstRowSession(rowId(row));
      const list = session.options[key as RequirementMstCascadeKey];
      if (!list) return [];
      if (key === "fupCode") return toFupOptions(list, getRequirementMstRowEntries(rowId(row)));
      return toOptions(list);
    },
    [],
  );

  const isRowFieldDisabled = useCallback((row: RequirementItem, key: RequirementColumnKey): boolean => {
    if (!isNewRequirement(row)) return false;
    if (!CASCADE_KEYS.includes(key as RequirementMstCascadeKey)) return false;
    const session = getRequirementMstRowSession(rowId(row));
    return session.enabled[key as RequirementMstCascadeKey] !== true;
  }, []);

  const applyCascadeResult = useCallback(
    (row: RequirementItem, session: RequirementMstRowSession, result: Awaited<ReturnType<typeof fetchRequirementMstLevel>>) => {
      const id = rowId(row);
      if (result.level === "requirement") {
        patchRow(row.id, {
          description: result.description,
        });
        setRequirementMstRowSession(id, session);
        bumpSessionRevision();
        return;
      }

      const nextKey = result.level;
      session.options[nextKey] = result.options;
      session.enabled[nextKey] = result.options.length > 0;
      for (const key of disableFrom(nextKey)) {
        delete session.options[key];
        session.enabled[key] = false;
      }
      setRequirementMstRowSession(id, session);
      bumpSessionRevision();
    },
    [bumpSessionRevision, patchRow],
  );

  /** Fills every cascade dropdown from the cached team-level `requirements` list (no API call). */
  const applyLocalResolution = useCallback(
    (row: RequirementItem, entries: RequirementMstEntry[], changedKey?: RequirementMstCascadeKey) => {
      const resolution = resolveLocally(entries, row, changedKey);
      patchRow(row.id, {
        ...resolution.values,
        description: resolution.complete?.description ?? "",
        ocrStatus: resolution.complete?.ocrReq || "-",
      });

      const session = getRequirementMstRowSession(rowId(row));
      for (const key of CASCADE_KEYS) {
        session.options[key] = resolution.options[key];
        session.enabled[key] = true;
      }
      setRequirementMstRowSession(rowId(row), session);
      bumpSessionRevision();
    },
    [bumpSessionRevision, patchRow],
  );

  const onCascadeFieldChange = useCallback(
    async (row: RequirementItem, key: RequirementColumnKey, value: string) => {
      if (!isNewRequirement(row)) return;

      const id = rowId(row);

      // After a team is chosen its `requirements` list is cached; every other dropdown is resolved from it.
      const cascadeKey = CASCADE_KEYS.find((candidate) => candidate === key);
      const cached = cascadeKey ? getRequirementMstRowEntries(id) : undefined;
      if (cascadeKey && cached) {
        applyLocalResolution({ ...row, [cascadeKey]: value }, cached, cascadeKey);
        return;
      }

      const toClear = CLEAR_AFTER[key] ?? [];
      const patch: Partial<RequirementItem> = { [key]: value };
      for (const field of toClear) {
        patch[field] = field === "ocrStatus" ? "-" : "";
      }
      patchRow(row.id, patch);

      if (key === "team") setRequirementMstRowEntries(id, undefined);
      if (key === "team" && value.trim().length === 0) return;

      const triggers: RequirementColumnKey[] = ["team", "category", "subCategory", "document", "reason", "fupCode"];
      if (!triggers.includes(key)) return;

      let session = getRequirementMstRowSession(id);
      session = resetCascadeSession(session, key);

      const bodyRow: RequirementItem = { ...row, ...patch };

      try {
        const result = await fetchRequirementMstLevel(buildRequirementMstRequest(buildMstBody(bodyRow)));
        if (key === "team") {
          const entries = result.level === "category" ? result.entries : undefined;
          setRequirementMstRowEntries(id, entries);
          if (entries && entries.length > 0) {
            applyLocalResolution(bodyRow, entries);
            return;
          }
        }
        applyCascadeResult(bodyRow, session, result);
      } catch {
        setRequirementMstRowSession(id, session);
        bumpSessionRevision();
      }
    },
    [applyCascadeResult, applyLocalResolution, bumpSessionRevision, patchRow],
  );

  return useMemo(
    () => ({
      resolveRowFieldOptions,
      isRowFieldDisabled,
      onCascadeFieldChange,
    }),
    [isRowFieldDisabled, onCascadeFieldChange, resolveRowFieldOptions, sessionRevision],
  );
}