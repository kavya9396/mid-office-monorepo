export type MasDecisionFieldType = "date" | "text" | "select";

export type MasDecisionFieldOption = {
  label: string;
  value: string;
};

export type MasDecisionField = {
  key: string;
  label: string;
  value: string;
  type: MasDecisionFieldType;
  options?: readonly MasDecisionFieldOption[];
};

/** DRS `sections[]` entry `masDecision`, keyed for the form and save body. */
export type MasDecisionSection = {
  title: string;
  masId?: number;
  fields: readonly MasDecisionField[];
};

export type MasDecisionFormValues = Record<string, string>;