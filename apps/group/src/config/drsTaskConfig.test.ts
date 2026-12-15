import { describe, expect, it } from "vitest";
import {
  DEFAULT_GROUP_DRS_TASK_CONFIG,
  findGroupDrsTaskConfig,
  getGroupDrsTaskConfig,
  GROUP_DRS_TASK_CONFIG,
} from "./drsTaskConfig";

describe("Group DRS task config - screen routing", () => {
  it.each([
    ["GUW_TASK", "GUW_INFORMAL"],
    ["HOD_TASK", "GUW_INFORMAL"],
    ["HOD", "GUW_INFORMAL"],
    ["SR_UW_TASK", "GUW_INFORMAL"],
    ["SR_UW", "GUW_INFORMAL"],
    ["DVT_TASK", "DVT_INFORMAL"],
    ["MMT_TASK", "TPA"],
    ["REF_CMO_TASK", "REF_CMO"],
    ["CMO_TASK", "HO_CMO"],
    ["HO_CMO_TASK", "HO_CMO"],
    ["VENDOR_CMO_TASK", "VENDOR_CMO"],
    ["REINSURER_TASK", "REINSURER"],
    ["GROUP_DATA_ENTRY_NMR_TASK", "GRP_DE_NMR"],
    ["GROUP_DATA_ENTRY_MR_TASK", "GRP_DE_MR"],
    ["MAS_TASK", "MAS"],
  ])("opens the %s task on the %s screen", (roleType, screenType) => {
    expect(findGroupDrsTaskConfig(roleType)?.screenType).toBe(screenType);
  });

  it("does not open TPA_MEDICAL_ERROR_TASK on the TPA screen", () => {
    expect(findGroupDrsTaskConfig("TPA_MEDICAL_ERROR_TASK")).toBeUndefined();
  });

  it("marks every task as a GROUP business type", () => {
    for (const config of Object.values(GROUP_DRS_TASK_CONFIG)) {
      expect(config.businessType).toBe("GROUP");
    }
  });

  it("matches the role type ignoring case and surrounding spaces", () => {
    expect(findGroupDrsTaskConfig("  dvt_task ")?.screenType).toBe("DVT_INFORMAL");
  });

  it("returns undefined for a blank role type", () => {
    expect(findGroupDrsTaskConfig("")).toBeUndefined();
    expect(findGroupDrsTaskConfig(undefined)).toBeUndefined();
  });

  it("returns undefined for an unknown role type instead of the first record", () => {
    expect(findGroupDrsTaskConfig("UNKNOWN_TASK")).toBeUndefined();
  });

  it("falls back to the DVT config when no role is given", () => {
    expect(getGroupDrsTaskConfig()).toBe(DEFAULT_GROUP_DRS_TASK_CONFIG);
    expect(getGroupDrsTaskConfig("UNKNOWN_TASK").screenType).toBe("DVT_INFORMAL");
  });

  it("gives HOD and Sr UW the same screen as GUW", () => {
    expect(GROUP_DRS_TASK_CONFIG.HOD_TASK.screenType).toBe(GROUP_DRS_TASK_CONFIG.GUW_TASK.screenType);
    expect(GROUP_DRS_TASK_CONFIG.SR_UW_TASK.screenType).toBe(GROUP_DRS_TASK_CONFIG.GUW_TASK.screenType);
  });
});
