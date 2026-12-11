import { afterEach, describe, expect, it } from "vitest";
import { clearMasterData, setMasterData } from "@insurance-poc/utils";
import { getCmoHoldReasonOptions } from "./cmoHoldOptions";

afterEach(() => {
  clearMasterData();
});

describe("getCmoHoldReasonOptions", () => {
  it("reads active misc rows for CMO_HOLD_RSN", () => {
    setMasterData({
      data: {
        misc: [
          { code: "1", description: "IT issue", value: "IT issue", isActive: "Y", type: "CMO_HOLD_RSN" },
          { code: "2", description: "Inactive", value: "Inactive", isActive: "N", type: "CMO_HOLD_RSN" },
        ],
      },
      unknownTypes: [],
    });
    expect(getCmoHoldReasonOptions()).toEqual([
      { label: "IT issue", value: "IT issue" },
    ]);
  });
});