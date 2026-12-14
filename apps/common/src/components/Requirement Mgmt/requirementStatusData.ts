/**
 * Maps API / mock codes to the labels used by requirement filter chips and `Badge` variants.
 * Matches `normaliseStatus` in Retail `drsService` and Group `requirementData`.
 */
export function normalizeRequirementStatus(status?: string | null): string {
  if (!status || typeof status !== "string") return "";
  const value = status.trim().toUpperCase();
  if (value === "PENDING") return "Pending";
  if (value === "WAIVE" || value === "WAIVED") return "Waived";
  if (value === "ACCEPT" || value === "ACCEPTED") return "Accept";
  if (value === "REJECT" || value === "REJECTED") return "Reject";
  if (value === "CANCELLED" || value === "CANCEL") return "Cancelled";
  if (value === "RECEIVED") return "Received";
  const trimmed = status.trim();
  return trimmed.length > 0 ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1) : "";
}

/** Status pill order and badge variants — aligned with Retail/Group `requirementData.ts`. */
export const requirementStatusOrder = [
  "Accept",
  "Reject",
  "Cancelled",
  "Waived",
  "Received",
  "Pending",
];

export const requirementStatusVariants = {
  Pending: "Pending",
  Accept: "Accept",
  Reject: "Reject",
  Cancelled: "Cancelled",
  Waived: "Waived",
  Received: "Received",
} as const;