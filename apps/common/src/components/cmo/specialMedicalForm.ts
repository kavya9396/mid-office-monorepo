import { getSessionUser, readApiErrorMessage } from "@insurance-poc/utils";
import { MEDICAL_GROUPS, MEDICAL_MESSAGES, type MedicalSection } from "../../modules/Medical/medical.config";
import {
  buildMedicalSaveRequest,
  formatMedicalSaveMessage,
  type MedicalSaveRequest,
  type MedicalSaveResponse,
} from "../../modules/Medical/medical.save";

/** Label-keyed values already mapped from a medical fetch section. */
export function labelValuesFromSection(section: MedicalSection): Record<string, string> {
  return Object.fromEntries(section.fields.map(([label, value]) => [label, value ?? ""]));
}

/** Label-keyed form values in the ids `buildMedicalSaveRequest` reads (`sectionKey-index`). */
export function specialMedicalStoreValues(
  section: MedicalSection,
  values: Readonly<Record<string, string>>,
): Record<string, string> {
  const stored: Record<string, string> = {};
  section.fields.forEach(([label], index) => {
    stored[`${section.key}-${index}`] = values[label] ?? "";
  });
  return stored;
}

/**
 * Normalizes master / row / API labels so different casing (`PERSONAL_REPORT`) still matches
 * `medical.config` title or section key (`personal_report`).
 */
export function normalizeSpecialMedicalToken(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "_")
    .replaceAll(/_+/g, "_")
    .replaceAll(/^_|_$/g, "");
}

/** Special Medical section for a master description or API section / FUP / medical-type label. */
export function findSpecialMedicalSection(description: string): MedicalSection | undefined {
  const token = normalizeSpecialMedicalToken(description);
  if (token.length === 0) return undefined;
  const group = MEDICAL_GROUPS.find((item) => item.key === "special_medical");
  return group?.sections.find(
    (section) =>
      normalizeSpecialMedicalToken(section.title) === token ||
      normalizeSpecialMedicalToken(section.key) === token,
  );
}

const firstFilled = (values: Readonly<Record<string, string>>, labels: readonly string[]) =>
  labels.map((label) => values[label]?.trim() ?? "").find((value) => value.length > 0) ?? "";

/** Maps a section's field values onto the draft the decision table already reads. */
export function draftFromSpecialMedical(
  medicalTest: string,
  values: Readonly<Record<string, string>>,
) {
  return {
    medicalTest,
    testDate: firstFilled(values, ["Test Date", "Date"]),
    findings: firstFilled(values, ["Findings"]),
    examineeName: firstFilled(values, ["Examinee Name"]),
    examineeAge: firstFilled(values, ["Examinee Age"]),
    diagnosticCentreName: firstFilled(values, ["Diagnostic Centre Name"]),
    doctorName: firstFilled(values, ["Doctor Name"]),
    doctorRegistrationNo: firstFilled(values, ["Doctor Registration No"]),
    remarks: firstFilled(values, ["Remarks", "Remark"]),
    values: { ...values },
  };
}

/** Builds, logs, and sends one special-medical section to medical-data/save. */
export async function submitSpecialMedicalSave(input: {
  section: MedicalSection;
  fieldValues: Readonly<Record<string, string>>;
  applicationNumber: string;
  partyId: string;
  save: (request: MedicalSaveRequest) => Promise<MedicalSaveResponse>;
}): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  const party = input.partyId.trim();
  if (party.length === 0) return { ok: false, message: MEDICAL_MESSAGES.partyMissing };
  const createdBy = getSessionUser()?.username.trim() ?? "";
  if (createdBy.length === 0) return { ok: false, message: MEDICAL_MESSAGES.sessionMissing };
  const request = buildMedicalSaveRequest({
    applicationNumber: input.applicationNumber.trim(),
    partyId: party,
    createdBy,
    sections: [input.section],
    values: specialMedicalStoreValues(input.section, input.fieldValues),
  });
  try {
    const response = await input.save(request);
    const failed = response.error || response.response_code !== 200;
    const message = formatMedicalSaveMessage(
      response,
      failed ? MEDICAL_MESSAGES.saveFailed : "Medical details saved successfully.",
    );
    return failed ? { ok: false, message } : { ok: true, message };
  } catch (reason: unknown) {
    return { ok: false, message: readApiErrorMessage(reason) || MEDICAL_MESSAGES.saveFailed };
  }
}
