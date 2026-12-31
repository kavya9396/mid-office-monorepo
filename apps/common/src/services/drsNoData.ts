/** `FetchBaseQueryError.error` value set when the DRS API answered 200 with `membersDetails: []`. */
export const DRS_NO_DATA_ERROR = "DRS_NO_DATA";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** True when the DRS payload (`{ data: { membersDetails } }` or the bare data object) has an empty `membersDetails` array. */
export function hasEmptyMembersDetails(payload: unknown): boolean {
  if (!isRecord(payload)) return false;
  const data = isRecord(payload.data) ? payload.data : payload;
  return Array.isArray(data.membersDetails) && data.membersDetails.length === 0;
}

/** True for the query error produced by the DRS endpoints when `hasEmptyMembersDetails` matched. */
export function isDrsNoDataError(error: unknown): boolean {
  return isRecord(error) && error.status === "CUSTOM_ERROR" && error.error === DRS_NO_DATA_ERROR;
}
