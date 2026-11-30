import { describe, expect, it } from "vitest";
import { mapGroupInboxPayload } from "./inboxService";

const task = (role: string, applicationNo: string) => ({ id: 1, taskId: "T", applicationNo, role });

describe("Group inbox - CMO pool split", () => {
  it("splits the Vendor CMO pool into ECG and TMT tasks by role", () => {
    const data = mapGroupInboxPayload({
      username: "UW002",
      poolData: {
        VENDOR_CMO_TASK: [
          task("GROUP_VENDORCMOECG_USER", "A1"),
          task("GROUP_VENDORCMOTMT_USER", "A2"),
          task("group_vendorcmoecg_user", "A3"),
        ],
      },
    });
    expect(Object.keys(data.poolData)).toEqual(["VENDOR_CMO_ECG_TASK", "VENDOR_CMO_TMT_TASK"]);
    expect(data.poolData.VENDOR_CMO_ECG_TASK.map((c) => c.applicationNo)).toEqual(["A1", "A3"]);
    expect(data.poolData.VENDOR_CMO_TMT_TASK.map((c) => c.applicationNo)).toEqual(["A2"]);
  });

  it("splits the HO CMO pool into Special and Referral tasks by role", () => {
    const data = mapGroupInboxPayload({
      poolData: {
        HO_CMO_TASK: [task("GROUP_HOCMOSPECIAL_USER", "A1"), task("GROUP_HOCMOREF_USER", "A2")],
      },
    });
    expect(Object.keys(data.poolData)).toEqual(["HO_CMO_SPECIAL_TASK", "HO_CMO_REFERRAL_TASK"]);
  });

  it("updates the pool name of each moved case", () => {
    const data = mapGroupInboxPayload({ poolData: { HO_CMO_TASK: [task("GROUP_HOCMOREF_USER", "A1")] } });
    expect(data.poolData.HO_CMO_REFERRAL_TASK[0].poolName).toBe("HO_CMO_REFERRAL_TASK");
  });

  it("keeps a CMO case with an unknown role in its own pool", () => {
    const data = mapGroupInboxPayload({ poolData: { HO_CMO_TASK: [task("SOMETHING_ELSE", "A1")] } });
    expect(Object.keys(data.poolData)).toEqual(["HO_CMO_TASK"]);
    expect(data.poolData.HO_CMO_TASK[0].poolName).toBe("HO_CMO_TASK");
  });

  it("leaves the other pools unchanged", () => {
    const data = mapGroupInboxPayload({
      poolData: { GUW: [task("GROUP_GUW_USER", "A1")], DVT_POOL: [] },
    });
    expect(Object.keys(data.poolData)).toEqual(["GUW", "DVT_POOL"]);
    expect(data.poolData.GUW[0].poolName).toBe("GUW");
  });

  it("reads the user name and rejects an unexpected response", () => {
    expect(mapGroupInboxPayload({ username: " UW002 ", poolData: {} }).username).toBe("UW002");
    expect(() => mapGroupInboxPayload(null)).toThrow("not in the expected format");
  });
});
