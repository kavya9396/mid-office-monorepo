import type { BannerRowDetail } from "./Header/ApplicantBanner";
import type { ReinsurerDetailRow, ReinsurerDocumentRow, ReinsurerDrsRecord } from "./ReinsurerPanel";

/* ------------------------------------------------------------------ */
/* Reinsurer fetch response (`{ applicationNumber, lob, partyId }`)     */
/* -> ReinsurerDrsRecord. Shared by Retail and Group (same response).   */
/* ------------------------------------------------------------------ */

/** Banner data comes from the drs-data API, not from the reinsurer fetch response. */
export type ReinsurerBannerContext = {
  applicationNo: string;
  applicantName: string;
  rowDetails: BannerRowDetail[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

const records = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.filter(isRecord) : []);

/** `products[]` rows (fallback `reinsurerDetails[]`) of the response, one Reinsurer Details row each. */
function mapRows(root: Record<string, unknown>): ReinsurerDetailRow[] {
  const products = records(root.products).flatMap((product, index): ReinsurerDetailRow[] => {
    const productCode = text(product.productCode) || text(product.code);
    if (!productCode) return [];
    return [
      {
        id: `${productCode}-${index}`,
        productCode,
        reinsurerNameSystem: text(product.reinsurerNameSystem),
        reinsurerNameUw: text(product.reinsurerNameUw),
        remarks: text(product.reinsurerRemarks),
        decision: text(product.reinsurerDecision),
        decisionId: text(product.reinsurerDecisionId),
        decisionMatch: text(product.reinsurerUwDecisionMatch),
      },
    ];
  });
  if (products.length > 0) return products;

  return records(root.reinsurerDetails).flatMap((detail, index): ReinsurerDetailRow[] => {
    const code = text(detail.code);
    if (!code) return [];
    return [
      {
        id: `${code}-${index}`,
        productCode: code,
        reinsurerNameSystem: text(detail.reinsurerNameSystem),
        reinsurerNameUw: text(detail.reinsurerNameUw),
      },
    ];
  });
}

/** `documents[]`: a selected document is shown assigned to every reinsurer of the case (rows without a file name are dropped). */
function mapDocuments(root: Record<string, unknown>, reinsurerNames: string[]): ReinsurerDocumentRow[] {
  return records(root.documents).flatMap((doc, index): ReinsurerDocumentRow[] => {
    const documentName = text(doc.fileName);
    if (!documentName) return [];
    return [
      {
        id: `${text(doc.udsUrnNumber) || documentName}-${index}`,
        documentName,
        assignedReinsurers: doc.selected === true ? reinsurerNames : [],
      },
    ];
  });
}

/** `null` = the API returned no record for the application (never defaults to another one). */
export function mapReinsurerFetchResponse(
  payload: unknown,
  banner: ReinsurerBannerContext,
): ReinsurerDrsRecord | null {
  const root = isRecord(payload) && isRecord(payload.data) ? payload.data : payload;
  if (!isRecord(root)) return null;

  const reinsurerRows = mapRows(root);
  const reinsurerNames = Array.from(new Set(reinsurerRows.map((row) => row.reinsurerNameSystem)));

  return {
    applicationNo: banner.applicationNo,
    applicantName: banner.applicantName,
    rowDetails: banner.rowDetails,
    reinsurerRows,
    documents: mapDocuments(root, reinsurerNames),
    remarks: text(root.ourRecommendation),
  };
}
