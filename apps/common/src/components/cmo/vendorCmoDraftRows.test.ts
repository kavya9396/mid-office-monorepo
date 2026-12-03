import { describe, expect, it } from "vitest";
import { applyVendorCmoDecisionDrafts } from "./vendorCmoDraftRows";
import type { DecisionHistoryRow } from "./types";

const row = (id: string, medicalType: string, remarks: string): DecisionHistoryRow => ({
  id,
  fields: {
    medicalType,
    testCode: medicalType,
    section: medicalType.toLowerCase(),
    cmoRemarks: remarks,
    cmoDecision: "",
    assignTo: "",
    assignedTo: "",
  },
  remarksHistory: [],
});

const draft = (remarks: string, medicalTest: string) => ({
  remarks,
  decision: "Accept",
  assignTo: "NT1",
  medicalTest,
  sectionKey: medicalTest.toLowerCase(),
});

describe("Vendor CMO decision draft rows", () => {
  it("moves a new-row draft onto the one fetched row with the same medical test", () => {
    const merged = applyVendorCmoDecisionDrafts(
      [row("99", "ECG", "")],
      { "local-ecg": draft("from add", "ECG") },
    );

    expect(merged.rows).toHaveLength(1);
    expect(merged.rows[0].id).toBe("99");
    expect(merged.rows[0].fields.cmoRemarks).toBe("from add");
    expect(merged.drafts["99"]?.remarks).toBe("from add");
    expect(merged.drafts["local-ecg"]).toBeUndefined();
  });

  it("keeps a new-row draft separate when two fetched rows share the medical test", () => {
    const merged = applyVendorCmoDecisionDrafts(
      [row("1", "ECG", "first"), row("2", "ECG", "second")],
      { "local-ecg": draft("from add", "ECG") },
    );

    expect(merged.rows.map((item) => [item.id, item.fields.cmoRemarks])).toEqual([
      ["1", "first"],
      ["2", "second"],
      ["local-ecg", "from add"],
    ]);
  });
});
