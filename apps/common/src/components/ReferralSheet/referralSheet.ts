/* ------------------------------------------------------------------ */
/* Reinsurer Referral Sheet - form model, mapper and request builder   */
/* Source: the reinsurer-referral API response (header, previous        */
/* policies, LA / proposer, referralSheet), or a form prefilled by the  */
/* app from the DRS record. Only fields those sources carry are         */
/* modelled.                                                            */
/* ------------------------------------------------------------------ */

export interface ReferralSheetPartyForm {
  /** Row label in the LA details table, e.g. "Life Assured 2" (the DRS member); "" when not known. */
  memberLabel: string;
  name: string;
  partyId: string;
  dateOfBirth: string;
  gender: string;
  education: string;
  occupation: string;
  annualIncome: string;
  companyName: string;
  /** Proposer's nature of duty; the Life Assured's one is the top-level `natureOfDuty`. */
  natureOfDuty: string;
}

export interface ReferralSheetPolicyRow {
  policyOrApplicationId: string;
  contractNo: string;
  name: string;
  product: string;
  sumAssured: string;
  premium: string;
  proposalStatus: string;
  policyDecision: string;
  fundValue: string;
  rcd: string;
  paidToDate: string;
}

export interface ReferralSheetForm {
  applicationNumber: string;
  scope: string;
  partyId: string;
  uwName: string;
  product: string;
  reinsuranceRefNo: string;
  currentApplicationSa: string;
  currentPremium: string;
  totalSumAssured: string;
  reasonForReferral: string;
  natureOfDuty: string;
  applicationType: string;
  profile: string;
  /** One entry per DRS member (Life Assured); the member the sheet was opened for comes first. */
  lifeAssureds: ReferralSheetPartyForm[];
  proposer: ReferralSheetPartyForm;
  previousPolicies: ReferralSheetPolicyRow[];
  socialCheck: string;
  financials: string;
  medical: string;
  caseFacts: string;
  ourRecommendation: string;
}

/** Request body of the referral-sheet save API: the whole form, in the shape of the reinsurer-referral response. */
export interface ReferralSheetRequest {
  applicationNumber: string;
  scope: string;
  partyId: string;
  uwName: string;
  product: string;
  currentApplicationSa: string;
  currentPremium: string;
  totalSumAssured: string;
  natureOfDuty: string;
  applicationType: string;
  profile: string;
  reinsuranceRefNo: string;
  reasonForReferral: string;
  /** The member the sheet was opened for (first of `lifeAssureds`). */
  lifeAssured: ReferralSheetPartyForm;
  /** Every member shown in the LA details table. */
  lifeAssureds: ReferralSheetPartyForm[];
  proposer: ReferralSheetPartyForm;
  previousPolicies: ReferralSheetPolicyRow[];
  referralSheet: {
    socialCheck: string;
    financials: string;
    medical: string;
    caseFacts: string;
    ourRecommendation: string;
    reinsuranceRefNo: string;
    reasonForReferral: string;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  return "";
}

function cleanDate(value: unknown): string {
  const s = text(value);
  if (!s) return "";
  if (s.includes(" ")) {
    const [datePart] = s.split(" ");
    if (datePart && /^\d{4}-\d{2}-\d{2}$/.test(datePart)) return datePart;
  }
  if (s.includes("T")) {
    const [datePart] = s.split("T");
    if (datePart && /^\d{4}-\d{2}-\d{2}$/.test(datePart)) return datePart;
  }
  return s;
}

function mapParty(value: unknown): ReferralSheetPartyForm {
  const record = isRecord(value) ? value : {};
  return {
    memberLabel: text(record.memberLabel),
    name: text(record.name),
    partyId: text(record.partyId),
    dateOfBirth: cleanDate(record.dateOfBirth || record.dob),
    gender: text(record.gender),
    education: text(record.education),
    occupation: text(record.occupation),
    annualIncome: text(record.annualIncome) || text(record.income),
    companyName: text(record.companyName) || text(record.organisation),
    natureOfDuty: text(record.natureOfDuty),
  };
}

/** An empty party, for forms prefilled by the app rather than mapped from the API. */
export function emptyReferralSheetParty(): ReferralSheetPartyForm {
  return mapParty(null);
}

/** Maps the reinsurer-referral response to the editable sheet; `null` when the payload carries no application. */
export function mapReferralSheetForm(payload: unknown): ReferralSheetForm | null {
  const root = isRecord(payload) && isRecord(payload.data) ? payload.data : payload;
  if (!isRecord(root)) return null;
  const applicationNumber = text(root.applicationNumber) || text(root.applicationNo);
  if (!applicationNumber) return null;
  const sheet = isRecord(root.referralSheet) ? root.referralSheet : {};
  const policies = Array.isArray(root.previousPolicies) ? root.previousPolicies : [];
  const la = isRecord(root.lifeAssured) ? root.lifeAssured : null;
  const lifeAssureds = Array.isArray(root.lifeAssureds) && root.lifeAssureds.length > 0
    ? root.lifeAssureds.map(mapParty)
    : [mapParty(la)];

  const profile =
    text(root.profile) ||
    text(la?.profileLine) ||
    text(root.profileLine) ||
    [text(la?.gender), text(la?.age), text(la?.occupation)].filter(Boolean).join(", ");

  return {
    applicationNumber,
    scope: text(root.scope) || "APPLICATION",
    partyId: text(root.partyId),
    uwName: text(root.uwName),
    product: text(root.product),
    reinsuranceRefNo: text(sheet.reinsuranceRefNo) || text(root.reinsuranceRefNo),
    currentApplicationSa: text(root.currentApplicationSa),
    currentPremium: text(root.currentPremium),
    totalSumAssured: text(root.totalSumAssured),
    reasonForReferral: text(sheet.reasonForReferral) || text(root.reasonForReferral),
    natureOfDuty: text(root.natureOfDuty),
    applicationType: text(root.applicationType),
    profile,
    lifeAssureds,
    proposer: mapParty(root.proposer),
    previousPolicies: policies.flatMap((row): ReferralSheetPolicyRow[] => {
      if (!isRecord(row)) return [];
      return [
        {
          policyOrApplicationId: text(row.policyOrApplicationId) || text(row.policyNumber) || text(row.applicationNumber),
          contractNo: text(row.contractNo),
          name: text(row.name),
          product: text(row.product) || text(row.productName),
          sumAssured: text(row.sumAssured),
          premium: text(row.premium) || text(row.installmentPremium),
          proposalStatus: text(row.proposalStatus) || text(row.policyStatus),
          policyDecision: text(row.policyDecision) || text(row.uwDecision),
          fundValue: text(row.fundValue),
          rcd: text(row.rcd),
          paidToDate: text(row.paidToDate),
        },
      ];
    }),
    socialCheck: text(sheet.socialCheck) || text(root.socialCheck),
    financials: text(sheet.financials) || text(root.financialsReferral) || text(root.financialsOriginal) || text(root.financials),
    medical: text(sheet.medical) || text(root.medicalReferral) || text(root.medicalOriginal) || text(root.medical),
    caseFacts: text(sheet.caseFacts) || text(root.caseFacts),
    ourRecommendation: text(sheet.ourRecommendation) || text(root.ourRecommendation),
  };
}

/** Builds the save request from the (edited) form: the whole form, nothing dropped. */
export function toReferralSheetRequest(form: ReferralSheetForm): ReferralSheetRequest {
  return {
    applicationNumber: form.applicationNumber,
    scope: form.scope,
    partyId: form.partyId,
    uwName: form.uwName,
    product: form.product,
    currentApplicationSa: form.currentApplicationSa,
    currentPremium: form.currentPremium,
    totalSumAssured: form.totalSumAssured,
    natureOfDuty: form.natureOfDuty,
    applicationType: form.applicationType,
    profile: form.profile,
    reinsuranceRefNo: form.reinsuranceRefNo,
    reasonForReferral: form.reasonForReferral,
    lifeAssured: { ...(form.lifeAssureds[0] ?? emptyReferralSheetParty()) },
    lifeAssureds: form.lifeAssureds.map((party) => ({ ...party })),
    proposer: { ...form.proposer },
    previousPolicies: form.previousPolicies.map((row) => ({ ...row })),
    referralSheet: {
      socialCheck: form.socialCheck,
      financials: form.financials,
      medical: form.medical,
      caseFacts: form.caseFacts,
      ourRecommendation: form.ourRecommendation,
      reinsuranceRefNo: form.reinsuranceRefNo,
      reasonForReferral: form.reasonForReferral,
    },
  };
}

export interface ReinsurerReferralUpdateInput {
  /** Reinsurer-referral fetch response as received (`{ data: {...} }` or the data object itself). */
  raw: unknown;
  applicationNumber: string;
  /** Reinsurer Details rows with the "Reinsurer Name - UW" picked in the dropdown. */
  reinsurers: { code: string; uwName: string }[];
  /** Assign Documents rows; `selected` is true when the document is ticked for at least one reinsurer. */
  documents: { fileName: string; selected: boolean }[];
  /** The Referral Sheet as last saved in the popup; the fetched sheet is sent unchanged when absent. */
  sheet?: ReferralSheetForm | null;
}

/**
 * Builds the `referral/update` request: the fetch response `data` sent back with the picked
 * `reinsurerNameUw` per reinsurer, `selected` per document, and the (edited) referral sheet.
 */
export function toReinsurerReferralUpdateRequest(input: ReinsurerReferralUpdateInput): Record<string, unknown> {
  const raw = isRecord(input.raw) ? input.raw : {};
  const root = isRecord(raw.data) ? raw.data : raw;
  const uwNameByCode = new Map(input.reinsurers.map((row) => [row.code, row.uwName]));
  const selectedByFileName = new Map(input.documents.map((doc) => [doc.fileName, doc.selected]));

  const reinsurerDetails = (Array.isArray(root.reinsurerDetails) ? root.reinsurerDetails : []).map((row: unknown) => {
    if (!isRecord(row)) return row;
    const uwName = uwNameByCode.get(text(row.code));
    return uwName === undefined ? row : { ...row, reinsurerNameUw: uwName };
  });
  const documents = (Array.isArray(root.documents) ? root.documents : []).map((doc: unknown) => {
    if (!isRecord(doc)) return doc;
    const selected = selectedByFileName.get(text(doc.fileName));
    return selected === undefined ? doc : { ...doc, selected };
  });

  return {
    applicationNumber: input.applicationNumber,
    ...root,
    ...(input.sheet ? toReferralSheetRequest(input.sheet) : {}),
    reinsurerDetails,
    documents,
  };
}

