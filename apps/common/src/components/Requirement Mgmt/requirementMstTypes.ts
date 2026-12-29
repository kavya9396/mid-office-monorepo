export type RequirementMstRequest = {
  types: ["requirement_mst"];
  requirementMst: {
    team?: string;
    category?: string;
    subCategory?: string;
    document?: string;
    reason?: string;
    fupCode?: string;
  };
};

export type RequirementMstRequirementRow = {
  code: string;
  description: string;
  isActive: string;
  ocrReq?: string;
};

/** One flattened record of the team-level `requirements` list (kept so the cascade can be resolved locally). */
export type RequirementMstEntry = {
  code: string;
  category: string;
  subCategory: string;
  document: string;
  reason: string;
  description: string;
  ocrReq: string;
};

export type RequirementMstLevelResult =
  | { level: "category"; options: string[]; entries?: RequirementMstEntry[] }
  | { level: "subCategory"; options: string[] }
  | { level: "document"; options: string[] }
  | { level: "reason"; options: string[] }
  | { level: "fupCode"; options: string[] }
  | {
      level: "requirement";
      description: string;
      ocrStatus: string;
    };

/** Display label for a FUP code: its description (which may already start with the code), else the bare code. */
export function formatFupLabel(code: string, description?: string): string {
  const text = description?.trim() ?? "";
  if (!text) return code;
  return text.toLowerCase().startsWith(code.toLowerCase()) ? text : `${code} - ${text}`;
}

export const REQUIREMENT_MST_CASCADE_KEYS = [
  "category",
  "subCategory",
  "document",
  "reason",
  "fupCode",
] as const;

export type RequirementMstCascadeKey = (typeof REQUIREMENT_MST_CASCADE_KEYS)[number];