import {
  emptyReferralSheetParty,
  type ReferralSheetForm,
  type ReferralSheetPartyForm,
  type ReferralSheetPolicyRow,
} from "./referralSheet";

/* ------------------------------------------------------------------ */
/* Referral Sheet prefill from the DRS payload (no API call).          */
/* Input is one raw `membersDetails[]` entry (rowDetails, cardDetails,  */
/* subSections) as returned by the DRS API. Fields the DRS does not     */
/* carry stay empty for the user to fill in.                            */
/* ------------------------------------------------------------------ */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function recordList(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function text(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  return "";
}

/** Value of the `{ name, value }` entry called `name` (case-insensitive). */
function namedValue(fields: Record<string, unknown>[], name: string): string {
  const key = name.toLowerCase();
  return text(fields.find((field) => text(field.name).toLowerCase() === key)?.value);
}

/** Value of the `{ label, value }` entry called `label` (case-insensitive). */
function labelledValue(fields: Record<string, unknown>[], label: string): string {
  const key = label.toLowerCase();
  return text(fields.find((field) => text(field.label).toLowerCase() === key)?.value);
}

/** Life Assured details of one raw `membersDetails[]` entry (the row label comes from its "Member" field). */
function lifeAssuredOf(member: unknown): ReferralSheetPartyForm {
  const data = isRecord(member) ? member : {};
  const rowFields = recordList(data.rowDetails).flatMap((row) => recordList(row.fields));
  const profile = recordOf(
    recordList(data.subSections).find((section) => section.name === "applicantProfile")?.value,
  );
  const personal = isRecord(profile.personal_kyc) ? profile.personal_kyc : {};
  const personalFields = (Array.isArray(personal.groups) ? personal.groups : []).flatMap((group) =>
    recordList(group),
  );

  return {
    ...emptyReferralSheetParty(),
    memberLabel: namedValue(rowFields, "Member") || text(profile.memberType),
    name: labelledValue(personalFields, "Applicant Name") || namedValue(rowFields, "Name"),
    partyId: text(profile.partyId),
    dateOfBirth: labelledValue(personalFields, "Date Of Birth"),
    gender: labelledValue(personalFields, "Gender") || namedValue(rowFields, "Gender"),
    education: labelledValue(personalFields, "Education") || namedValue(rowFields, "Education"),
    occupation: namedValue(rowFields, "Occupation"),
    annualIncome: namedValue(rowFields, "Declared income"),
    companyName: namedValue(rowFields, "Organisation"),
  };
}

function recordOf(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

export interface ReferralSheetDrsInput {
  /** `data.applicationNo` of the DRS payload. */
  applicationNo: string;
  /** The raw `membersDetails[]` entry the sheet is opened for; it is listed first in "LA details". */
  member: unknown;
  /** Every raw `membersDetails[]` entry; one "LA details" row each. Defaults to `[member]`. */
  members?: unknown[];
  /** Logged-in underwriter; "" when unknown. */
  uwName?: string;
}

/** Builds the prefilled, editable referral sheet from the DRS member. */
export function buildReferralSheetFromDrs({
  applicationNo,
  member,
  members,
  uwName = "",
}: Readonly<ReferralSheetDrsInput>): ReferralSheetForm {
  const data = isRecord(member) ? member : {};
  const rowFields = recordList(data.rowDetails).flatMap((row) => recordList(row.fields));
  const subSections = recordList(data.subSections);
  const subValue = (name: string): Record<string, unknown> => {
    const hit = subSections.find((section) => section.name === name);
    return isRecord(hit?.value) ? hit.value : {};
  };

  const profile = subValue("applicantProfile");
  const generic = isRecord(profile.generic) && isRecord(profile.generic.value) ? profile.generic.value : {};
  const genericFields = recordList(generic.value);
  const productRows = recordList(
    isRecord(profile.product_details) && isRecord(profile.product_details.value)
      ? profile.product_details.value.rows
      : undefined,
  );

  const personal = isRecord(profile.personal_kyc) ? profile.personal_kyc : {};
  const personalFields = (Array.isArray(personal.groups) ? personal.groups : []).flatMap((group) =>
    recordList(group),
  );
  const age = labelledValue(personalFields, "Age") || namedValue(rowFields, "Age");
  const lifeAssured = lifeAssuredOf(data);
  const { gender, education, occupation, annualIncome } = lifeAssured;

  // One row per DRS member: the member the sheet is opened for first, the others in DRS order
  const others = (members ?? []).filter((entry) => entry !== member).map(lifeAssuredOf);
  const lifeAssureds = [lifeAssured, ...others];
  // "Self" means the proposer is the Life Assured
  const proposer: ReferralSheetPartyForm =
    text(profile.proposerLaRelation).toLowerCase() === "self" ? { ...lifeAssured } : emptyReferralSheetParty();

  const baseProduct = productRows[0];
  const productName = text(baseProduct?.productName);
  const productCode = text(baseProduct?.productCode);
  const product = productName && productCode ? `${productName} (${productCode})` : productName || productCode;

  // Previous policies: `previousPolicies.members[].ipru[]` (members is an object or a list)
  const previous = subValue("previousPolicies");
  const singlePreviousMember = isRecord(previous.members) ? [previous.members] : [];
  const previousMembers = Array.isArray(previous.members) ? recordList(previous.members) : singlePreviousMember;
  const previousPolicies = previousMembers
    .flatMap((entry) => recordList(entry.ipru))
    .map(
      (policy): ReferralSheetPolicyRow => ({
        policyOrApplicationId: text(policy.policyNumber),
        contractNo: "",
        name: "",
        product: text(policy.productName),
        sumAssured: text(policy.sumAssured),
        premium: text(policy.installmentPremium),
        proposalStatus: text(policy.policyStatus),
        policyDecision: text(policy.uwDecision),
        fundValue: "",
        rcd: "",
        paidToDate: "",
      }),
    );

  // Financials / Medical: the filled attributes of the matching DRS card
  const cardText = (type: string): string => {
    const card = recordList(data.cardDetails).find((entry) => text(entry.type).toUpperCase() === type);
    if (!card) return "";
    const attributes = recordList(Array.isArray(card.expandedAttributes) && card.expandedAttributes.length > 0
      ? card.expandedAttributes
      : card.attributes);
    return attributes
      .filter((attribute) => text(attribute.value) !== "")
      .map((attribute) => `${text(attribute.name)}: ${text(attribute.value)}`)
      .join("\n");
  };

  const summary = [gender, age, education, occupation, annualIncome ? `AI ${annualIncome}` : ""]
    .filter((part) => part !== "")
    .join(", ");

  return {
    applicationNumber: applicationNo,
    scope: "PARTY",
    partyId: text(profile.partyId),
    uwName,
    product,
    reinsuranceRefNo: "",
    currentApplicationSa: namedValue(rowFields, "Sum Assured"),
    currentPremium: namedValue(rowFields, "Annual Premium"),
    totalSumAssured: namedValue(rowFields, "TSA"),
    reasonForReferral: "",
    natureOfDuty: "",
    applicationType: labelledValue(genericFields, "Type of Proposal"),
    profile: summary,
    lifeAssureds,
    proposer,
    previousPolicies,
    socialCheck: "",
    financials: cardText("FINANCIAL"),
    medical: cardText("MEDICAL"),
    caseFacts: "",
    ourRecommendation: "",
  };
}
