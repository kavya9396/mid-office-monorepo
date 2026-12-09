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

/** Request body of the referral-sheet save API (`referral/update`): only the fields that API documents. */
export interface ReferralSheetRequest {
  applicationNumber: string;
  socialCheck: string;
  ourRecommendation: string;
  header: {
    product: string;
    currentApplicationSa: string;
  };
  /** The member the sheet was opened for (first of `lifeAssureds`). */
  lifeAssured: {
    name: string;
    education: string;
    annualIncome: string;
  };
  proposer: {
    name: string;
  };
  previousPolicies: {
    policyOrApplicationId: string;
    fundValue: string;
    contractNo: string;
  }[];
}

/** One Reinsurer Details row of the Raise Referral Save request (`reinsurerDetails[]`). */
export interface ReinsurerReferralSaveRow {
  code: string;
  reinsurerNameSystem: string;
  reinsurerNameUw: string;
}

/** One document of the Raise Referral Save request (`documents[]`). */
export interface ReinsurerReferralSaveDocument {
  udsUrnNumber: string;
  fileName: string;
  url: string;
  selected: boolean;
}

/** Request body of the Raise Referral main Save API (`referral/sheet/save`): picked reinsurers and documents. */
export interface ReinsurerReferralSaveRequest {
  applicationNumber: string;
  lob: string;
  reinsurerDetails: ReinsurerReferralSaveRow[];
  documents: ReinsurerReferralSaveDocument[];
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

/** Builds the referral-sheet save request from the (edited) form. */
export function toReferralSheetRequest(form: ReferralSheetForm): ReferralSheetRequest {
  const lifeAssured = form.lifeAssureds[0] ?? emptyReferralSheetParty();
  return {
    applicationNumber: form.applicationNumber,
    socialCheck: form.socialCheck,
    ourRecommendation: form.ourRecommendation,
    header: {
      product: form.product,
      currentApplicationSa: form.currentApplicationSa,
    },
    lifeAssured: {
      name: lifeAssured.name,
      education: lifeAssured.education,
      annualIncome: lifeAssured.annualIncome,
    },
    proposer: { name: form.proposer.name },
    previousPolicies: form.previousPolicies.map((row) => ({
      policyOrApplicationId: row.policyOrApplicationId,
      fundValue: row.fundValue,
      contractNo: row.contractNo,
    })),
  };
}


/** Builds the Raise Referral main Save request: the picked "Reinsurer Name - UW" per reinsurer and the ticked documents. */
export function toReinsurerReferralSaveRequest(input: {
  applicationNumber: string;
  lob: string;
  reinsurers: { code: string; systemName: string; uwName: string }[];
  /** `selected` is true when the document is ticked for at least one reinsurer. */
  documents: { udsUrnNumber: string; fileName: string; url: string; selected: boolean }[];
}): ReinsurerReferralSaveRequest {
  return {
    applicationNumber: input.applicationNumber,
    lob: input.lob,
    reinsurerDetails: input.reinsurers.map((row) => ({
      code: row.code,
      reinsurerNameSystem: row.systemName,
      reinsurerNameUw: row.uwName,
    })),
    documents: input.documents.map((doc) => ({
      udsUrnNumber: doc.udsUrnNumber,
      fileName: doc.fileName,
      url: doc.url,
      selected: doc.selected,
    })),
  };
}
