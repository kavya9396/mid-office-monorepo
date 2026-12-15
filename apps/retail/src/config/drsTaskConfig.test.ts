import { describe, expect, it } from "vitest";
import {
  DEFAULT_RETAIL_DRS_TASK_CONFIG,
  findRetailDrsTaskConfig,
  getRetailDrsTaskConfig,
  RETAIL_DRS_TASK_CONFIG,
} from "./drsTaskConfig";

describe("Retail DRS task config - screen routing", () => {
  it.each([
    ["CUW_TASK", "CUW"],
    ["HOD_TASK", "CUW"],
    ["HOD", "CUW"],
    ["SR_UW_TASK", "CUW"],
    ["SR_UW", "CUW"],
    ["CVT_TASK", "CVT"],
    ["CVT_REINSTATEMENT_TASK", "CVT_REINSTATEMENT"],
    ["CPT_DATA_ENTRY_NMR_TASK", "CPT_DE_NMR"],
    ["CPT_DATA_ENTRY_MR_TASK", "CPT_DE_MR"],
    ["PIVV_TASK", "PIVV"],
    ["MMT_TASK", "TPA"],
    ["REINSURER_TASK", "REINSURER"],
    ["MAS_TASK", "MAS"],
    ["IT_TASK", "IT"],
    ["IT_EXCEPTIONAL_TASK", "IT"],
    ["TELE_MER_TASK", "TELE_MER"],
    ["TELE_MER", "TELE_MER"],
  ])("opens the %s task on the %s screen", (roleType, screenType) => {
    expect(findRetailDrsTaskConfig(roleType)?.screenType).toBe(screenType);
  });

  it("does not open AMR_NON_MEDICAL or MEDICAL_TPA_ERROR on the TPA screen", () => {
    expect(findRetailDrsTaskConfig("AMR_NON_MEDICAL")).toBeUndefined();
    expect(findRetailDrsTaskConfig("MEDICAL_TPA_ERROR")).toBeUndefined();
  });

  it("marks every task as a RETAIL business type", () => {
    for (const config of Object.values(RETAIL_DRS_TASK_CONFIG)) {
      expect(config.businessType).toBe("RETAIL");
    }
  });

  it("matches the role type ignoring case and surrounding spaces", () => {
    expect(findRetailDrsTaskConfig("  cvt_task ")?.screenType).toBe("CVT");
  });

  it("returns undefined for a blank role type", () => {
    expect(findRetailDrsTaskConfig("")).toBeUndefined();
    expect(findRetailDrsTaskConfig(undefined)).toBeUndefined();
  });

  it("returns undefined for an unknown role type instead of the first record", () => {
    expect(findRetailDrsTaskConfig("UNKNOWN_TASK")).toBeUndefined();
  });

  it("falls back to the CVT config when no role is given", () => {
    expect(getRetailDrsTaskConfig()).toBe(DEFAULT_RETAIL_DRS_TASK_CONFIG);
    expect(getRetailDrsTaskConfig("UNKNOWN_TASK").screenType).toBe("CVT");
  });

  it("gives HOD and Sr UW the same screen as CUW", () => {
    expect(RETAIL_DRS_TASK_CONFIG.HOD_TASK.screenType).toBe(RETAIL_DRS_TASK_CONFIG.CUW_TASK.screenType);
    expect(RETAIL_DRS_TASK_CONFIG.SR_UW_TASK.screenType).toBe(RETAIL_DRS_TASK_CONFIG.CUW_TASK.screenType);
  });
});
