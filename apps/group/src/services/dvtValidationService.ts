/** One `product_details.value.rows[]` entry of a member, as the validation request needs it. */
export type DvtValidationProduct = {
  productLineId: number;
  partyId: string;
  applicationNumber: string;
  productCode: string | null;
  productName: string | null;
  lineType: string | null;
  deciType: string;
  bstdCode: string | null;
  sa: string | null;
  changedSa: string | null;
  pt: string | null;
  changedPt: string | null;
  ppt: string | null;
  changedPpt: string | null;
  loadingClass: string | null;
  loadingReason: string | null;
};

export type DvtPartyDecision = {
  partyId: string;
  decision: string;
  referTo: string[];
  products: DvtValidationProduct[];
};

export type DvtValidationRequest = {
  userId: string;
  role: string;
  applicationNo: string;
  partyDecision: DvtPartyDecision[];
};

export type DvtValidationItem = {
  validationId?: number;
  reason: string;
  remarks: string;
  action?: string;
};

export type DvtPartyValidation = {
  partyId: string;
  memberType: string;
  validations: DvtValidationItem[];
};

export type DvtValidationResult = {
  applicationNo: string;
  correlationId: string;
  status: string;
  partyValidations: DvtPartyValidation[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const readText = (value: unknown): string => (typeof value === "string" ? value : "");

const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const orNull = (value: unknown): string | null => {
  const text = readText(value).trim();
  return text.length > 0 ? text : null;
};

/** "5000000" / 5000000 / "₹50,00,000" -> "5000000"; blank -> null. */
const toAmount = (value: unknown): string | null => {
  const digits = (typeof value === "number" ? String(value) : readText(value)).replace(/[^\d.]/g, "");
  return digits.length > 0 ? digits : null;
};

/** The member's `applicantProfile` value (its `partyId` and `product_details`); the member itself when absent. */
function readProfileValue(member: Record<string, unknown>): Record<string, unknown> {
  const profile = [...asList(member.sections), ...asList(member.subSections)]
    .filter(isRecord)
    .find((section) => section.name === "applicantProfile");
  return profile && isRecord(profile.value) ? profile.value : member;
}

/**
 * `membersDetails[]` of the drs-data response -> validation `products` per `partyId`
 * (`applicantProfile.product_details.value.rows[]`). The decision-specific fields stay null.
 */
export function readMemberProducts(
  membersDetails: unknown,
  applicationNo: string,
): Record<string, DvtValidationProduct[]> {
  const byParty: Record<string, DvtValidationProduct[]> = {};
  for (const member of asList(membersDetails).filter(isRecord)) {
    const profile = readProfileValue(member);
    const partyId = (readText(profile.partyId) || readText(member.partyId)).trim();
    if (partyId.length === 0) continue;
    const productDetails = isRecord(profile.product_details) ? profile.product_details : null;
    const rows = isRecord(productDetails?.value) ? asList(productDetails.value.rows) : [];
    // A member without product rows still sends one product object with every key (values null).
    const productRows = rows.filter(isRecord);
    byParty[partyId] = (productRows.length > 0 ? productRows : [{}]).map((row, index) => ({
      productLineId: index + 1,
      partyId,
      applicationNumber: applicationNo,
      productCode: orNull(row.productCode),
      productName: orNull(row.productName),
      lineType: orNull(row.productType)?.toUpperCase() ?? null,
      deciType: "Standard",
      bstdCode: null,
      sa: toAmount(row.sumAssured),
      changedSa: null,
      pt: toAmount(row.term),
      changedPt: null,
      ppt: null,
      changedPpt: null,
      loadingClass: null,
      loadingReason: null,
    }));
  }
  return byParty;
}

function readValidationItem(value: unknown): DvtValidationItem | null {
  if (!isRecord(value)) return null;
  const action = readText(value.action);
  return {
    validationId: typeof value.validationId === "number" ? value.validationId : undefined,
    reason: readText(value.reason),
    remarks: readText(value.remarks),
    action: action === "" ? undefined : action,
  };
}

function readPartyValidation(value: unknown): DvtPartyValidation | null {
  if (!isRecord(value)) return null;
  const validations = Array.isArray(value.validations) ? value.validations : [];
  return {
    partyId: readText(value.partyId),
    memberType: readText(value.memberType),
    validations: validations.map(readValidationItem).filter((item): item is DvtValidationItem => item !== null),
  };
}

export function readDvtValidationResponse(value: unknown): DvtValidationResult {
  if (!isRecord(value)) throw new Error("The DVT validation response could not be read.");
  const partyValidations = Array.isArray(value.partyValidations) ? value.partyValidations : [];
  return {
    applicationNo: readText(value.applicationNo),
    correlationId: readText(value.correlationId),
    status: readText(value.status),
    partyValidations: partyValidations
      .map(readPartyValidation)
      .filter((item): item is DvtPartyValidation => item !== null),
  };
}
