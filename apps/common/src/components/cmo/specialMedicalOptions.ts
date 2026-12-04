import { getMasterList, type MasterListEntry } from "@insurance-poc/utils";
import type { MedicalSection } from "../../modules/Medical/medical.config";
import type { MedicalFetchResult } from "../../modules/Medical/medical.mapper";
import { findSpecialMedicalSection, normalizeSpecialMedicalToken } from "./specialMedicalForm";
import { cmoDecisionFieldKey } from "./types";

const SPECIAL_MEDICAL_MASTER = "misc";
const SPECIAL_MEDICAL_TYPE = "CMO_SPEC_MED";

export const SPECIAL_MEDICAL_MASTER_EMPTY_MESSAGE = "Need to add data in master";
export const SPECIAL_MEDICAL_FIELDS_MISSING_MESSAGE = "Need to add fields in medical config";

function isActive(entry: MasterListEntry): boolean {
  return entry.isActive.trim().toUpperCase() === "Y";
}

function specialMedicalEntries(): MasterListEntry[] {
  return getMasterList(SPECIAL_MEDICAL_MASTER, SPECIAL_MEDICAL_TYPE).filter(
    (entry) => isActive(entry) && entry.description.trim().length > 0,
  );
}

/** Special Medical dropdown. Rows come from master `misc` / `CMO_SPEC_MED` (mock now, the same type in real mode). */
export function getSpecialMedicalOptions(): { label: string; value: string }[] {
  return specialMedicalEntries().map((entry) => ({ label: entry.description, value: entry.description }));
}

/** Keys the live cmo-decision fetch uses for the same test (Vendor table is not always `testCode`). */
const SPECIAL_MEDICAL_ROW_ID_KEYS = [
  "testCode",
  cmoDecisionFieldKey("Medical Type"),
  "medicalType",
  "section",
  cmoDecisionFieldKey("FUP Code"),
  "fupCode",
] as const;

/** Every non-empty test id on a cmo-decision row (order preserved, duplicates dropped). */
export function specialMedicalRowIdentifiers(
  fields: Readonly<Record<string, string>> | undefined,
): string[] {
  if (!fields) return [];
  const seenKeys = new Set<string>();
  const identifiers: string[] = [];
  for (const key of SPECIAL_MEDICAL_ROW_ID_KEYS) {
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    const value = fields[key]?.trim() ?? "";
    if (value.length === 0) continue;
    if (identifiers.includes(value)) continue;
    identifiers.push(value);
  }
  return identifiers;
}

/** First row identifier (dialog title). Some tests use different labels per column (`section` vs FUP code). */
export function resolveSpecialMedicalTestCode(
  fields: Readonly<Record<string, string>> | undefined,
): string {
  return specialMedicalRowIdentifiers(fields)[0] ?? "";
}

/**
 * Maps row / API labels to `medical.config` the same way Add does: master **description** (then config title),
 * not master `code`. `findSpecialMedicalSection` also accepts API section keys when they match a config section.
 */
export function specialMedicalSectionForTestCode(testCode: string) {
  const raw = testCode.trim();
  if (raw.length === 0) return { description: "", section: undefined };

  const directSection = findSpecialMedicalSection(raw);
  if (directSection) return { description: directSection.title, section: directSection };

  const token = normalizeSpecialMedicalToken(raw);
  const entries = specialMedicalEntries();

  const byDescription = entries.find((item) => {
    if (normalizeSpecialMedicalToken(item.description) === token) return true;
    return typeof item.value === "string" && normalizeSpecialMedicalToken(item.value) === token;
  });
  if (byDescription) {
    const description = byDescription.description.trim();
    return { description, section: findSpecialMedicalSection(description) };
  }

  return { description: raw, section: undefined };
}

/**
 * Edit dialog: use fetched values when present; otherwise the config section (same as Add).
 */
export function resolveSpecialMedicalEditSection(
  fetchResult: MedicalFetchResult,
  testCode: string,
): { section?: MedicalSection; errorMessage?: string } {
  const match = specialMedicalSectionForTestCode(testCode);
  if (!match.section) {
    return {
      errorMessage:
        match.description.length === 0
          ? SPECIAL_MEDICAL_MASTER_EMPTY_MESSAGE
          : SPECIAL_MEDICAL_FIELDS_MISSING_MESSAGE,
    };
  }
  const fetched = fetchResult.sections.find((item) => item.key === match.section?.key);
  return { section: fetched ?? match.section };
}

/**
 * Vendor edit: try each row id until one maps (section / FUP / medical type labels may differ per field).
 */
export function resolveSpecialMedicalEditSectionForRow(
  fetchResult: MedicalFetchResult,
  fields: Readonly<Record<string, string>> | undefined,
): { section?: MedicalSection; errorMessage?: string } {
  const identifiers = specialMedicalRowIdentifiers(fields);
  for (const id of identifiers) {
    const resolved = resolveSpecialMedicalEditSection(fetchResult, id);
    if (resolved.section) return resolved;
  }
  if (identifiers.length === 0) {
    return { errorMessage: SPECIAL_MEDICAL_MASTER_EMPTY_MESSAGE };
  }
  const last = specialMedicalSectionForTestCode(identifiers[identifiers.length - 1] ?? "");
  return {
    errorMessage:
      last.section === undefined && last.description.length === 0
        ? SPECIAL_MEDICAL_MASTER_EMPTY_MESSAGE
        : SPECIAL_MEDICAL_FIELDS_MISSING_MESSAGE,
  };
}
