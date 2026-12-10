import type { PreIssuanceRequestRow } from "../../components/PreIssuanceRequests";

export type SearchApplicationPreIssuanceRequests = {
  title: string;
  columnHeaders: Partial<Record<keyof PreIssuanceRequestRow, string>>;
  rows: PreIssuanceRequestRow[];
};

const PRE_ISSUANCE_COLUMN_KEYS = [
  "callLogDate",
  "serviceCallId",
  "ct",
  "st",
  "callDetails",
  "userPool",
  "source",
  "changeDetails",
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function str(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
    return String(value);
  }
  return "";
}

function recordList(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function headerText(column: unknown): string {
  return isRecord(column) ? str(column.label) : str(column);
}

function headersByKey<K extends string>(
  keys: readonly K[],
  headers: unknown,
): Partial<Record<K, string>> {
  const out: Partial<Record<K, string>> = {};
  if (!Array.isArray(headers)) return out;
  keys.forEach((key, index) => {
    const text = headerText(headers[index]);
    if (text) out[key] = text;
  });
  return out;
}

/** Same shape as GUW/CUW `mapPreIssuanceRequestsSection`; omitted when there are no rows. */
export function mapPreIssuanceRequestsSection(
  value: unknown,
  sectionLabel = "",
): SearchApplicationPreIssuanceRequests | undefined {
  if (value == null) return undefined;
  const section = isRecord(value) ? value : {};
  const rows = recordList(section.rows).map((row, index) => ({
    id: str(row.id) || str(row.serviceCallId) || String(index + 1),
    callLogDate: str(row.callLogDate),
    serviceCallId: str(row.serviceCallId),
    ct: str(row.ct),
    st: str(row.st),
    callDetails: str(row.callDetails),
    userPool: str(row.userPool),
    source: str(row.source),
    changeDetails: recordList(row.changeDetails).map((detail) => ({
      fieldName: str(detail.fieldName),
      oldValue: str(detail.oldValue),
      newValue: str(detail.newValue),
    })),
  }));
  if (rows.length === 0) return undefined;
  return {
    title: str(section.title) || sectionLabel,
    columnHeaders: headersByKey(PRE_ISSUANCE_COLUMN_KEYS, section.columns),
    rows,
  };
}