import type { BannerRowDetail } from "./Header/ApplicantBanner";
import { mapReferralSheetForm } from "./ReferralSheet/referralSheet";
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

const productCodeOf = (product: Record<string, unknown>): string => text(product.productCode) || text(product.code);


/** Member types (case-insensitive) whose `partyId` is sent with the Reinsurer `uw-decision` requests. */
const LIFE_ASSURED_MEMBER_TYPES = new Set(["lifeassured", "lifeassured1"]);

/** `partyId` of the member whose `memberType` is `lifeassured` / `lifeassured1`; "" when there is none. */
export function resolveLifeAssuredPartyId(
  applicants: ReadonlyArray<{ partyId?: string; memberType?: string }>,
): string {
  const match = applicants.find(
    (applicant) =>
      LIFE_ASSURED_MEMBER_TYPES.has(text(applicant.memberType).toLowerCase()) && text(applicant.partyId).length > 0,
  );
  return text(match?.partyId);
}

/**
 * One Reinsurer Details row per `reinsurerDetails[]` entry (it carries the reinsurer names), prefilled with the
 * decision fields of the `products[]` row of the same product code. Without `reinsurerDetails[]` the
 * `products[]` rows are used on their own.
 */
function mapRows(root: Record<string, unknown>, referralRoot?: Record<string, unknown> | null): ReinsurerDetailRow[] {
  const rootDetails = records(root.reinsurerDetails);
  const referralDetails = records(referralRoot?.reinsurerDetails);
  const details = referralDetails.length > 0 ? referralDetails : rootDetails;

  const rootProducts = records(root.products);
  const referralProducts = records(referralRoot?.products);
  const products = rootProducts.length > 0 ? rootProducts : referralProducts;

  const toRow = (
    productCode: string,
    index: number,
    product: Record<string, unknown> | undefined,
    detail: Record<string, unknown> | undefined,
  ): ReinsurerDetailRow => ({
    id: `${productCode}-${index}`,
    productCode,
    reinsurerNameSystem: text(detail?.reinsurerNameSystem) || text(product?.reinsurerNameSystem),
    reinsurerNameUw: text(detail?.reinsurerNameUw) || text(product?.reinsurerNameUw),
    remarks: text(product?.reinsurerRemarks),
    decision: text(product?.reinsurerDecision),
    decisionId: text(product?.reinsurerDecisionId),
    decisionMatch: text(product?.reinsurerUwDecisionMatch),
  });

  if (details.length > 0) {
    return details.flatMap((detail, index): ReinsurerDetailRow[] => {
      const code = text(detail.code) || text(detail.productCode);
      if (!code) return [];
      return [toRow(code, index, products.find((product) => productCodeOf(product) === code), detail)];
    });
  }

  return products.flatMap((product, index): ReinsurerDetailRow[] => {
    const code = productCodeOf(product);
    return code ? [toRow(code, index, product, undefined)] : [];
  });
}

/** `documents[]`: every document is shown assigned to every reinsurer of the case (rows without a file name are dropped). */
function mapDocuments(
  root: Record<string, unknown>,
  reinsurerNames: string[],
  referralRoot?: Record<string, unknown> | null,
): ReinsurerDocumentRow[] {
  const rootDocs = records(root.documents);
  const referralDocs = records(referralRoot?.documents);
  const docs = rootDocs.length > 0 ? rootDocs : referralDocs;

  const defaultReinsurers = reinsurerNames.length > 0 ? reinsurerNames : ["Assigned"];
  return docs.flatMap((doc, index): ReinsurerDocumentRow[] => {
    const documentName = text(doc.fileName);
    if (!documentName) return [];
    return [
      {
        id: `${text(doc.udsUrnNumber) || documentName}-${index}`,
        documentName,
        assignedReinsurers: defaultReinsurers,
      },
    ];
  });
}

/**
 * `null` = the API returned no record for the application (never defaults to another one).
 * `referralPayload` is the response of the referral fetch API; the Referral Sheet is mapped from it.
 */
export function mapReinsurerFetchResponse(
  payload: unknown,
  banner: ReinsurerBannerContext,
  referralPayload?: unknown,
): ReinsurerDrsRecord | null {
  const root = isRecord(payload) && isRecord(payload.data) ? payload.data : payload;
  if (!isRecord(root)) return null;

  const referralRoot =
    isRecord(referralPayload) && isRecord(referralPayload.data)
      ? referralPayload.data
      : isRecord(referralPayload)
        ? referralPayload
        : null;

  const reinsurerRows = mapRows(root, referralRoot);
  const reinsurerNames = Array.from(
    new Set(
      reinsurerRows
        .flatMap((row) => [row.reinsurerNameSystem, row.reinsurerNameUw])
        .filter((name) => name.trim().length > 0),
    ),
  );

  return {
    applicationNo: banner.applicationNo,
    applicantName: banner.applicantName,
    rowDetails: banner.rowDetails,
    reinsurerRows,
    documents: mapDocuments(root, reinsurerNames, referralRoot),
    remarks:
      text(root.remarks) ||
      text(referralRoot?.remarks) ||
      text(referralRoot?.ourRecommendation) ||
      text(root.ourRecommendation),
    referralSheet: mapReferralSheetForm(referralPayload ?? payload),
  };
}
