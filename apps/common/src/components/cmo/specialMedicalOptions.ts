import { getMasterList, type MasterListEntry } from "@insurance-poc/utils";
import { findSpecialMedicalSection } from "./specialMedicalForm";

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

/**
 * Fetch `testCode` matches master `code`. The entry `description` then selects the
 * special-medical section in `medical.config.ts`, the same match the Add dialog uses.
 */
export function specialMedicalSectionForTestCode(testCode: string) {
  const code = testCode.trim().toLowerCase();
  const entry = specialMedicalEntries().find((item) => item.code.trim().toLowerCase() === code);
  if (!entry) return { description: "", section: undefined };
  return {
    description: entry.description.trim(),
    section: findSpecialMedicalSection(entry.description),
  };
}
