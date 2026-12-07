import type { ComparisonRow } from "../../components/DecisionBar";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Same formatting as Retail/Group `breFormat.formatBreTimestamp`. */
export function formatBreTimestamp(value?: string): string {
  const text = value?.trim() ?? "";
  const legacy = text.match(/^(\d{2})\/(\d{2})\/(\d{4}),?\s+(\d{2})(\d{2})hrs$/i);
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  const parts = legacy
    ? { day: legacy[1], month: legacy[2], year: legacy[3], hours: legacy[4], minutes: legacy[5] }
    : iso
      ? { day: iso[3], month: iso[2], year: iso[1], hours: iso[4], minutes: iso[5] }
      : null;
  if (!parts) return text;
  const { day, month, year, hours, minutes } = parts;
  const hour12 = Number(hours) % 12 || 12;
  const meridiem = Number(hours) < 12 ? "am" : "pm";
  return `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}, ${String(hour12).padStart(2, "0")}:${minutes}:00 ${meridiem}`;
}

const BRE_ROW_DIFF: Record<string, ComparisonRow["diff"]> = {
  decision: "value",
  discrepancy: "tokens",
};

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

/** Maps `latestBreDecision` API value into the BRE detail dialog table (as CUW `mapBreData`). */
export function mapSearchApplicationBreDetail(breValue: Record<string, unknown>): {
  detailHeaders: { label: string; initial: string; final: string };
  detailRows: ComparisonRow[];
} {
  const columns = recordList(breValue.columns);
  const rows = recordList(breValue.rows);
  const header = (key: string, fallback: string) =>
    str(columns.find((c) => str(c.key) === key)?.header) || fallback;

  return {
    detailHeaders: {
      label: header("label", "BRE"),
      initial: header("initial", "Initial BRE"),
      final: header("final", "Final BRE"),
    },
    detailRows: rows.map((row) => {
      const id = str(row.id);
      const format = id === "timestamp" ? formatBreTimestamp : (s: string) => s;
      return {
        label: str(row.label),
        initial: format(str(row.initial)),
        final: format(str(row.final)),
        diff: BRE_ROW_DIFF[id],
      };
    }),
  };
}