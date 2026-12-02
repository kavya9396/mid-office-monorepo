import type { MedicalTpaDetails, MedicalTpaDrsRecord } from "./types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function detailText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "";
}

/**
 * Maps POST /icic-medical-service/v1/tpa/case-details/fetch onto the TPA screen.
 * `data.details` is copied key-for-value. `tpaApiFailureReason` fills the failure strip.
 */
export function mapTpaCaseDetailsPayload(
  payload: unknown,
  applicationNumber: string,
): MedicalTpaDrsRecord | null {
  if (!isRecord(payload)) return null;
  const data = isRecord(payload.data) ? payload.data : payload;
  if (!isRecord(data.details)) return null;

  const details: MedicalTpaDetails = {};
  for (const [key, value] of Object.entries(data.details)) {
    details[key] = detailText(value);
  }

  const fromDetails = details.Application_no?.trim() ?? "";
  const applicationNo = fromDetails.length > 0 ? fromDetails : applicationNumber.trim();
  if (applicationNo.length === 0) return null;

  return {
    applicationNo,
    failureReason: detailText(data.tpaApiFailureReason),
    failureDetail: "",
    details,
  };
}
