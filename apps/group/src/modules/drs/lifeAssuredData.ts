import { getMasterList, memberPhotoToDataUrl } from "@insurance-poc/utils";
import type {
  AppointeeRow,
  EditApplicantOptions,
  EditApplicantValues,
  FieldData,
  ImageDetailRecord,
  LifeAssuredApplicant,
  LoanEditValues,
  NomineeEditRow,
  NomineeRow,
  RiderEditRow,
} from "@insurance-poc/common/life-assured";

type JsonRecord = Record<string, unknown>;

export type LifeAssuredSource = {
  /** Raw `sections.applicantProfile.value` entries. */
  members: unknown[];
  /** Rider rows read from the Application Detail card's "Rider Details" table. */
  riders: RiderEditRow[];
};

// KYC values the prototype masks (everything except the last 4 characters)
const MASKED_KYC_LABELS = new Set(["PRAN Number", "PAN Number", "Identity Proof Number"]);

// base_and_loan_details label -> LoanEditValues key (case-insensitive)
const LOAN_KEYS: Record<string, keyof LoanEditValues> = {
  "base sum assured": "baseSumAssured",
  "base summ assured": "baseSumAssured",
  "loan amount": "loanAmount",
  "date of loan disbursement": "loanDisbursementDate",
  "share of loan": "loanShare",
  "loan term": "loanTerm",
  "policy term": "policyTerm",
  "master code": "masterCode",
  "loan account number": "loanAccountNumber",
};

const EMPTY_LOAN: LoanEditValues = {
  baseSumAssured: "",
  loanAmount: "",
  loanDisbursementDate: "",
  loanShare: "",
  loanTerm: "",
  policyTerm: "",
  masterCode: "",
  loanAccountNumber: "",
};

// Prototype masks everything except the last 4 characters
const maskValue = (value?: string) => {
  const text = value?.trim();
  if (!text) return "";
  return text.length <= 4 ? "X".repeat(text.length) : `${"X".repeat(text.length - 4)}${text.slice(-4)}`;
};

// Prototype: one applicant keeps the raw member type, several get the first letter capitalised
const memberLabel = (memberType: string, total: number) => {
  const name = memberType.trim();
  if (total === 1 && name.toLowerCase().startsWith("lifeassured")) return "Life Assured";
  return name ? `${name.charAt(0).toUpperCase()}${name.slice(1)}` : "";
};

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const asRecord = (value: unknown): JsonRecord => (isRecord(value) ? value : {});

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const text = (value: unknown) => (typeof value === "string" || typeof value === "number" ? value : undefined);

const str = (value: unknown) => (typeof value === "string" || typeof value === "number" ? String(value) : "");

const optionalText = (value: unknown) => {
  const result = str(value);
  return result === "" ? undefined : result;
};

/** [{ label, value }] -> FieldData[] */
const readFields = (value: unknown): FieldData[] =>
  asArray(value)
    .filter(isRecord)
    .map((item) => {
      const strVal = str(item.value).trim();
      return {
        label: str(item.label),
        value: strVal,
      };
    });

// Fixed field lists for the Personal & KYC tab. The UI always shows these fields in this order;
// a field missing from the API response renders as "-" instead of disappearing.
const PERSONAL_LABELS = [
  "Applicant Name",
  "Date of Birth",
  "Age",
  "Gender",
  "Marital Status",
  "Nationality",
  "Country of Residence",
  "Education",
  "Resident Status",
  "Designation",
  "Disabled",
  "Percentage Of Impairment",
  "Type Of Impairment",
  "UDID Number",
  "UDS Link",
  "City of Resident",
  "State of Resident",
] as const;

const KYC_LABELS = [
  "PRAN Number",
  "PRAN Number Verification",
  "PAN Number",
  "PAN Flag",
  "PAN Aadhar Seeding Status",
  "Identity Proof Type",
  "Identity Proof Expiry Date",
  "Identity Proof Number",
  "Address Proof",
  "Income Proof",
  "CKYC Number",
  "PEP",
  "Criminal Proceedings",
] as const;

const ADDRESS_LABELS = [
  "Address Line 1",
  "Address Line 2",
  "Address Line 3",
  "Landmark",
  "City",
  "State",
  "Country",
  "Pin Code",
] as const;

const CONTACT_LABELS = [
  "Mobile Number",
  "Email Id",
  "Alternate Mobile",
  "STD/ISD Code",
  "Land Line Number",
  "Email Pref",
  "SMS Pref",
  "Negative Pincode",
] as const;

const LIFESTYLE_LABELS = [
  "Height",
  "Weight",
  "BMI",
  "Smoker",
  "Alcohol",
  "Any Narcotics Question ticked Positive",
  "Is Occupation Hazardous?",
  "Any Medical Question ticked Positive",
  "Is Family Medical History?",
  "Family Medical History Details",
  "Illness Impairment",
  "Illness Impairment Details",
  "Other Medical History",
] as const;

const normalizeLabel = (label: string) =>
  label.trim().toLowerCase().replace(/[^a-z0-9]/g, "");

const isLabelMatch = (a: string, b: string) => {
  const normA = normalizeLabel(a);
  const normB = normalizeLabel(b);
  if (normA === normB) return true;
  if (
    (normA === "mobileno" || normA === "mobilenumber" || normA === "mobile") &&
    (normB === "mobileno" || normB === "mobilenumber" || normB === "mobile")
  ) {
    return true;
  }
  if (
    (normA === "pincode" || normA === "zipcode" || normA === "postalcode" || normA === "pincode") &&
    (normB === "pincode" || normB === "zipcode" || normB === "postalcode" || normB === "pincode")
  ) {
    return true;
  }
  return false;
};

/** Builds one field per expected label (normalized match); missing labels get "-". */
const readFixedFields = (value: unknown, labels: readonly string[]): FieldData[] => {
  const received = readFields(value);
  return labels.map((label) => ({
    label,
    value: received.find((field) => isLabelMatch(field.label, label))?.value ?? "-",
  }));
};

/** Finds an entry of a [{ label, ... }] list by label (normalized match). */
const findByLabel = (entries: unknown, label: string): JsonRecord | undefined =>
  asArray(entries)
    .filter(isRecord)
    .find((entry) => isLabelMatch(str(entry.label), label));

const maskKycField = (field: FieldData): FieldData =>
  MASKED_KYC_LABELS.has(field.label)
    ? { label: field.label, value: maskValue(typeof field.value === "string" ? field.value : undefined) }
    : field;

const toShare = (value: unknown) => {
  const raw = str(value).trim();
  const parsed = Number(raw);
  return raw !== "" && Number.isFinite(parsed) ? parsed : 0;
};

const readNomineeRows = (nominee: unknown, label: string): JsonRecord[] =>
  asArray(findByLabel(asRecord(nominee).value, label)?.rows)
    .filter(isRecord)
    .filter((row) => Object.values(row).some((cell) => str(cell).trim() !== ""));

/** `{ label, value: { label, value: [{ label, value }] } }` tab (generic, eIA) -> FieldData[]. */
const readNestedFields = (section: unknown): FieldData[] => readFields(asRecord(asRecord(section).value).value);

const readLoan = (baseAndLoan: unknown): LoanEditValues => {
  const loan: LoanEditValues = { ...EMPTY_LOAN };
  for (const item of asArray(asRecord(baseAndLoan).value).filter(isRecord)) {
    const key = LOAN_KEYS[(str(item.name) || str(item.label)).trim().toLowerCase()];
    if (key) loan[key] = str(item.value);
  }
  return loan;
};

/** Finds a field value by label in a [{ label, value }] list. */
const fieldValue = (fields: FieldData[], label: string): string => {
  const found = fields.find((field) => isLabelMatch(field.label, label))?.value;
  return found === "-" ? "" : str(found);
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "09 Aug 1988" | "1988-08-09" -> "1988-08-09" (the format the Birthdate picker expects). */
const toIsoDate = (value: string): string => {
  const text = value.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  const match = /^(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\s+(\d{4})$/.exec(text);
  if (!match) return "";
  const month = MONTHS.indexOf(match[2].toLowerCase());
  if (month < 0) return "";
  return `${match[3]}-${String(month + 1).padStart(2, "0")}-${match[1].padStart(2, "0")}`;
};

const toMasterOptions = (masterType: string, type?: string) =>
  getMasterList(masterType, type)
    .filter((entry) => entry.isActive === "Y")
    .map((entry) => ({ label: entry.description, value: entry.code }));

/** Dropdown options for the Edit dialog, read from the post-login master data. */
export const readEditOptions = (): Partial<EditApplicantOptions> => ({
  gender: toMasterOptions("gender"),
  yesNo: toMasterOptions("misc", "YESNO"),
  dobDocument: toMasterOptions("misc", "AGE"),
  genderDocument: toMasterOptions("misc", "IDENTITY"),
  pincodeDocument: toMasterOptions("misc", "ADDRESS"),
  residentStatus: toMasterOptions("resident_status"),
  applicantStatus: toMasterOptions("misc", "applicant_status"),
  riders: toMasterOptions("rider"),
});

/** Maps a displayed value (description / value / code) to the master code used as the select value. */
const toMasterCode = (masterType: string, displayed: string, type?: string): string => {
  const target = displayed.trim().toLowerCase();
  if (!target) return "";
  const entry = getMasterList(masterType, type).find(
    (item) =>
      item.description.trim().toLowerCase() === target ||
      item.value?.trim().toLowerCase() === target ||
      item.code.trim().toLowerCase() === target,
  );
  return entry?.code ?? "";
};

/** "Yes" | "Seeded" -> "Y", "No" | "Not Seeded" -> "N" (the YESNO master codes), anything else -> "". */
const toYesNo = (value: string): string => {
  const text = value.trim().toLowerCase();
  if (["yes", "y", "true", "seeded", "matched", "valid"].includes(text)) return "Y";
  if (["no", "n", "false", "not seeded", "not matched", "invalid"].includes(text)) return "N";
  return "";
};

type EditValuesSource = {
  personal: FieldData[];
  kyc: FieldData[];
  rawPersonalKyc?: FieldData[];
  communicationAddress: FieldData[];
  contactDetails: FieldData[];
  financialAndProfession: FieldData[];
  health: FieldData[];
};

const readEditValues = (source: EditValuesSource): Partial<EditApplicantValues> => {
  const rawApplicantStatus = fieldValue(source.rawPersonalKyc ?? [], "Applicant Status");

  const rawKyc = source.rawPersonalKyc ?? [];

  return {
    dobDocument: toMasterCode("misc", fieldValue(rawKyc, "Dob Document"), "AGE"),
    genderDocument: toMasterCode("misc", fieldValue(rawKyc, "Gender Document"), "IDENTITY"),
    pincodeDocument: toMasterCode("misc", fieldValue(rawKyc, "Pincode Document"), "ADDRESS"),
    dob: toIsoDate(fieldValue(source.personal, "Date of Birth")),
    gender: toMasterCode("gender", fieldValue(source.personal, "Gender")),
    zipCode: fieldValue(source.communicationAddress, "Pin Code"),
    mobileNo: fieldValue(source.contactDetails, "Mobile Number"),
    immigrationStatus: toMasterCode("resident_status", fieldValue(rawKyc, "Immigration Status")),
    panNumber: fieldValue(source.kyc, "PAN Number"),
    isPanValid: toYesNo(fieldValue(source.kyc, "PAN Flag")),
    aadharSeedingStatus: toYesNo(fieldValue(source.kyc, "PAN Aadhar Seeding Status")),
    nsdlNameMatching: toYesNo(fieldValue(rawKyc, "Nsdl Name Matching")),
    nsdlDobMatching: toYesNo(fieldValue(rawKyc, "Nsdl Dob Matching")),
    emailId: fieldValue(source.contactDetails, "Email Id"),
    height: fieldValue(source.health, "Height"),
    weight: fieldValue(source.health, "Weight"),
    annualIncome: fieldValue(source.financialAndProfession, "Annual Income"),
    applicantStatus:
      toMasterCode("misc", rawApplicantStatus, "applicant_status") ||
      rawApplicantStatus.trim().toLowerCase() ||
      "applicant",
  };
};

// product_details row key + default label, in column order. The row keys keep the API's own
// spelling (`foundSource`, `partnertype`); labels come from `columns` by position when present.
const PRODUCT_COLUMNS = [
  { key: "productCode", label: "Product Code" },
  { key: "productType", label: "Product Type" },
  { key: "foundSource", label: "Fund Source" },
  { key: "partnertype", label: "Partner Type" },
] as const;

/**
 * product_details table -> FieldData[] (one field per column). An applicant has one product, so only
 * the first row is used; the field card keys fields by label, so extra rows would repeat the labels.
 */
const readProductFields = (productDetails: unknown): FieldData[] => {
  const value = asRecord(asRecord(productDetails).value);
  const columns = asArray(value.columns);
  const row = asArray(value.rows).find(isRecord) ?? {};
  return PRODUCT_COLUMNS.map(({ key, label }, index) => ({
    label: optionalText(asRecord(columns[index]).label) ?? label,
    value: text(row[key]),
  }));
};

const readImageRecords = (imageDetails: unknown): ImageDetailRecord[] =>
  asArray(asRecord(asRecord(imageDetails).value).rows)
    .filter(isRecord)
    .map((row) => ({
      imageType: optionalText(row.imageType),
      document: optionalText(row.document),
      faceMatchScore: optionalText(row.faceMatchScore),
      imageQuality: optionalText(row.imageQuality),
      remarks: optionalText(row.remarks),
    }));

const toApplicant = (
  member: JsonRecord,
  total: number,
  riders: RiderEditRow[],
  memberPhoto?: unknown,
): LifeAssuredApplicant => {
  const memberType = str(member.memberType);
  const groups = asArray(asRecord(member.personal_kyc).groups);

  const contactAndAddress = asRecord(member.contact_and_address).value;
  const healthInformation = findByLabel(asRecord(member.medical_and_lifestyle).value, "Health Information");

  const nomineeRows = readNomineeRows(member.nominee, "Nominee Details");
  const appointeeRows = readNomineeRows(member.nominee, "Appointee Details");

  const nominees: NomineeRow[] = nomineeRows.map((row) => ({
    nomineeName: str(row.name),
    nomineeDOB: str(row.dob),
    gender: str(row.gender),
    relationship: str(row.relationship),
    sharePercentage: toShare(row.share),
    isLASame: "",
    relationShipWithJL: "",
    laFlag: "",
  }));

  const appointees: AppointeeRow[] = appointeeRows.map((row) => ({
    appointeeName: str(row.name),
    appointeeGender: str(row.gender),
    appointeeDOB: str(row.dob),
    appointeeRelationship: str(row.relationship),
  }));

  const editNominees: NomineeEditRow[] = nomineeRows.map((row) => ({
    firstName: str(row.firstName),
    lastName: str(row.lastName),
    dob: str(row.dob).slice(0, 10),
    gender: toMasterCode("gender", str(row.gender)),
    proposerNomineeRelation: str(row.proposerNomineeRelation) || str(row.relationship),
    percentage: str(row.share),
    accountNumber: str(row.accountNumber),
    ifsc: str(row.ifsc),
  }));

  const personalFields = readFixedFields(groups[0], PERSONAL_LABELS);
  const rawKycFields = readFixedFields(groups[1], KYC_LABELS);
  const communicationEntries = findByLabel(contactAndAddress, "Communication Address")?.value;
  const communicationAddress = readFixedFields(communicationEntries, ADDRESS_LABELS);
  // "Negative Pincode" is sent with the communication address; it is shown under Contact Details.
  // Communication entries come first, so they win over a same-named Contact Details entry.
  const contactDetails = readFixedFields(
    [...asArray(communicationEntries), ...asArray(findByLabel(contactAndAddress, "Contact Details")?.value)],
    CONTACT_LABELS,
  );

  return {
    id: memberType,
    partyId: optionalText(member.partyId),
    memberType,
    label: memberLabel(memberType, total),
    profileImage: memberPhotoToDataUrl(memberPhoto ?? member.photo) ?? undefined,
    imageRecords: readImageRecords(member.image_details),
    personalFields,
    kycFields: rawKycFields.map(maskKycField),
    communicationAddress,
    permanentAddress: readFixedFields(findByLabel(contactAndAddress, "Permanent Address")?.value, ADDRESS_LABELS),
    contactDetails,
    productFields: readProductFields(member.product_details),
    nominees,
    appointees,
    editValues: readEditValues({
      personal: personalFields,
      kyc: rawKycFields,
      rawPersonalKyc: [...readFields(groups[0]), ...readFields(groups[1])],
      communicationAddress,
      contactDetails,
      financialAndProfession: readFields(asRecord(member.financial_and_profession).value),
      health: readFields(healthInformation?.value),
    }),
    editNominees,
    editRiders: riders,
    editLoan: readLoan(member.base_and_loan_details),
    lifestyleFields: readFixedFields(healthInformation?.value, LIFESTYLE_LABELS).map((field) => ({
      ...field,
      value: str(field.value).trim() === "" ? "-" : field.value,
    })),
    genericFields: readNestedFields(member.generic),
    eiaFields: readNestedFields(member.eia),
    paymentDetails: readFields(findByLabel(asRecord(member.payment_and_payout).value, "Payment Details")?.value),
    payoutDetails: readFields(findByLabel(asRecord(member.payment_and_payout).value, "Payout Details")?.value),
  };
};

/**
 * Maps ONE `applicantProfile` value (the Quick Links payload) with the same field lists, masking and
 * defaults as the DVT Applicant Profile tab.
 */
export function mapApplicantProfileValue(profile: unknown, memberPhoto?: unknown): LifeAssuredApplicant {
  return toApplicant(asRecord(profile), 1, [], memberPhoto);
}

function isProposerApplicant(applicant: LifeAssuredApplicant): boolean {
  const text = `${applicant.label} ${applicant.id} ${applicant.memberType ?? ""}`.toLowerCase();
  return text.includes("proposer") || text.includes("pr");
}

export function mapApplicants(source: LifeAssuredSource): LifeAssuredApplicant[] {
  const rawMembers = source.members.filter(isRecord);
  const resolved = rawMembers.map((rawMember) => {
    const sections = asArray(rawMember.sections).filter(isRecord);
    const profileSection = sections.find((s) => str(s.name) === "applicantProfile");
    const memberData =
      profileSection && isRecord(profileSection.value) ? profileSection.value : rawMember;
    return { memberData: asRecord(memberData), photo: rawMember.photo };
  });
  const applicants = resolved.map(({ memberData, photo }) =>
    toApplicant(memberData, resolved.length, source.riders, photo),
  );
  return [...applicants].sort((a, b) => {
    const aIsProposer = isProposerApplicant(a);
    const bIsProposer = isProposerApplicant(b);
    if (aIsProposer && !bIsProposer) return 1;
    if (!aIsProposer && bIsProposer) return -1;
    return 0;
  });
}
