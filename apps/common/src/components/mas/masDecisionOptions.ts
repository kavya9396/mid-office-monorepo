import { getMasterList, type MasterListEntry } from "@insurance-poc/utils";
import type { MasDecisionFieldOption } from "./types";

const MAS_DECISION_MASTER = "misc";
const MAS_DECISION_TYPE = "MAS_DEC";

export const MAS_DECISION_MASTER_EMPTY_MESSAGE = "Need to add data in master";

function isActive(entry: MasterListEntry): boolean {
  return entry.isActive.trim().toUpperCase() === "Y";
}

/** MAS Decision dropdown. Rows come from master `misc` / `MAS_DEC` (value = code, label = description). */
export function getMasDecisionOptions(): MasDecisionFieldOption[] {
  return getMasterList(MAS_DECISION_MASTER, MAS_DECISION_TYPE)
    .filter((entry) => isActive(entry) && entry.description.trim().length > 0)
    .map((entry) => ({ label: entry.description.trim(), value: entry.code.trim() }));
}

/** Maps a fetched value (code, description, or master `value`) to the option code, or "" when unknown. */
export function normalizeMasDecisionCode(
  raw: string,
  options: readonly MasDecisionFieldOption[] = getMasDecisionOptions(),
): string {
  const text = raw.trim();
  if (text.length === 0) return "";
  const lower = text.toLowerCase();
  return (
    options.find(
      (option) =>
        option.value.toLowerCase() === lower ||
        option.label.toLowerCase() === lower,
    )?.value ?? ""
  );
}