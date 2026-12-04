import { afterEach, describe, expect, it } from "vitest";
import { clearMasterData, setMasterData } from "@insurance-poc/utils";
import { getMasDecisionOptions, normalizeMasDecisionCode } from "./masDecisionOptions";

const loadMasDecisions = () =>
  setMasterData({
    data: {
      misc: [
        { code: "1", description: "Accept", value: "Accept", isActive: "Y", type: "MAS_DEC" },
        { code: "2", description: "Reject", value: "Reject", isActive: "Y", type: "MAS_DEC" },
      ],
    },
    unknownTypes: [],
  });

afterEach(() => {
  clearMasterData();
});

describe("getMasDecisionOptions", () => {
  it("reads active misc / MAS_DEC rows as label and code", () => {
    loadMasDecisions();
    expect(getMasDecisionOptions()).toEqual([
      { label: "Accept", value: "1" },
      { label: "Reject", value: "2" },
    ]);
  });

  it("normalizes a fetched description or code to the master code", () => {
    loadMasDecisions();
    expect(normalizeMasDecisionCode("Accept")).toBe("1");
    expect(normalizeMasDecisionCode("2")).toBe("2");
    expect(normalizeMasDecisionCode("Unknown")).toBe("");
  });
});