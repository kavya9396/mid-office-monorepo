import type { MedicalActionsConfig } from "@insurance-poc/common/medical";

export type RetailMedicalScreen = "cvt" | "cptNmr" | "cptMr" | "cuw" | "cmo";

/** Every section of the SPECIAL MEDICAL group. */
const SPECIAL_MEDICAL_SECTION_KEYS: readonly string[] = [
  "2decho",
  "blood_urea_and_nitro",
  "cxr",
  "dobutamine_stress_echocardiogram",
  "exercise_stress_echocardiogram",
  "ecg",
  "mammogram",
  "pap_smear",
  "pft",
  "stool_test",
  "tmt",
  "usg",
  "fundoscopy_test",
  "personal_report",
  "other_report",
];

/**
 * Which sections and buttons each Retail screen shows on the Medical page.
 * - `hiddenSectionKeys`: sections that are not rendered (cards, left navigation, document dropdown),
 *   even when the API returns them
 * - `defaultMode` / `sectionModes`: the buttons of the sections that are shown
 *   - "edit":          Edit / Reset / Save
 *   - "review":        Agree
 *   - "editAndReview": Both
 *   - "readOnly":      no buttons (History stays)
 */
export const RETAIL_MEDICAL_ACTIONS_CONFIG: Record<RetailMedicalScreen, MedicalActionsConfig> = {
  cvt: {
    hiddenSectionKeys: [
      "bre_medical_decision", // BRE Medical Decision
      "decision", // Decision
    ],
    defaultMode: "readOnly",
    sectionModes: {},
  },
  cptNmr: {
    hiddenSectionKeys: [
      "bre_medical_decision", // BRE Medical Decision
      "decision", // Decision
    ],
    defaultMode: "edit",
    sectionModes: {},
  },
  // CPT_DATA_ENTRY_MR_TASK has no rights on Special Medical: its sections are neither shown nor offered in the
  // "Search and add new document" dropdown, so they cannot be added.
  cptMr: {
    hiddenSectionKeys: [
      "bre_medical_decision", // BRE Medical Decision
      "decision", // Decision
      ...SPECIAL_MEDICAL_SECTION_KEYS,
    ],
    defaultMode: "edit",
    sectionModes: {},
  },
  // Same sections as CVT. Fields stay read-only: no Edit / Reset / Save.
  cmo: {
    hiddenSectionKeys: [
      "bre_medical_decision", // BRE Medical Decision
      "decision", // Decision
    ],
    defaultMode: "readOnly",
    sectionModes: {},
  },
  // Every section shown, with Edit / Reset / Save only (no Agree).
  cuw: {
    hiddenSectionKeys: [],
    defaultMode: "edit",
    sectionModes: {},
  },
};
