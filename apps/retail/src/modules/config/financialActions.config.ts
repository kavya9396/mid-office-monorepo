import type { FinancialActionsConfig } from "@insurance-poc/common/financial";

export type RetailFinancialScreen = "cvt" | "cptNmr" | "cuw";

/**
 * Which sections and buttons each Retail screen shows on the Financial page.
 * - `hiddenSectionKeys`: sections that are not rendered, even when the API returns them
 * - `defaultMode` / `sectionModes`: the buttons of the sections that are shown
 *   - "edit":          Edit / Reset / Save
 *   - "review":        Agree / Disagree
 *   - "editAndReview": Both
 *   - "readOnly":      no buttons
 */
export const RETAIL_FINANCIAL_ACTIONS_CONFIG: Record<
  RetailFinancialScreen,
  FinancialActionsConfig
> = {
  cvt: {
    hiddenSectionKeys: [
      "bre_financial_decision", // BRE Financial Decision
      "decision", // Decision
    ],
    defaultMode: "readOnly",
    sectionModes: {},
  },
  cptNmr: {
    hiddenSectionKeys: [
      "bre_financial_decision", // BRE Financial Decision
      "decision", // Decision
    ],
    defaultMode: "edit",
    sectionModes: {},
  },
  // Same as Group GUW: every section shown, with Edit / Reset / Save and Agree,
  // except Credit Bureau Details, which is read-only.
  cuw: {
    hiddenSectionKeys: [],
    defaultMode: "editAndReview",
    sectionModes: {
      credit_bureau_details: "readOnly", // Credit Bureau Details
    },
  },
};
