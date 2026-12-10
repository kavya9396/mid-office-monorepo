import { getMasterList, type MasterListEntry } from "@insurance-poc/utils";

const CMO_HOLD_MASTER = "misc";
const CMO_HOLD_TYPE = "CMO_HOLD_RSN";

export const CMO_HOLD_MASTER_EMPTY_MESSAGE = "Need to add data in master";

function isActive(entry: MasterListEntry): boolean {
  return entry.isActive.trim().toUpperCase() === "Y";
}

/** Hold Reasons dropdown (`misc` / `CMO_HOLD_RSN`). */
export function getCmoHoldReasonOptions(): { label: string; value: string }[] {
  return getMasterList(CMO_HOLD_MASTER, CMO_HOLD_TYPE)
    .filter((entry) => isActive(entry) && entry.description.trim().length > 0)
    .map((entry) => ({ label: entry.description, value: entry.description }));
}