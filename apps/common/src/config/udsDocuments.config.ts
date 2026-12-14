/**
 * UDS / Reinsurer Document Fetch Configuration.
 *
 * API endpoint: /api/v1/drs/reinsurer/doc/fetch (VITE_UDS_DOCUMENT_FETCH_API)
 * Request payload structure:
 * {
 *   "applicationNumber": "...",
 *   "type": "medical" | "finance",
 *   "uds_type": "link"
 * }
 *
 * For medical documents, `type` is "medical".
 * For financial documents, `type` is "finance".
 */

export type UdsDocumentType = "medical" | "financial" | "finance";

export const UDS_DOCUMENT_TYPE_CONFIG: Readonly<Record<"medical" | "financial", string>> = {
  medical: "medical",
  financial: "finance",
};

/**
 * Returns the request payload `type` string for the given document category.
 * Maps "financial" (and "finance") to "finance", "medical" to "medical".
 */
export function getUdsDocumentPayloadType(type: UdsDocumentType | string): string {
  if (type === "financial" || type === "finance") {
    return UDS_DOCUMENT_TYPE_CONFIG.financial;
  }
  if (type === "medical") {
    return UDS_DOCUMENT_TYPE_CONFIG.medical;
  }
  return type;
}
