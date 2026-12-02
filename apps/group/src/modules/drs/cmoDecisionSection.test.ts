import { describe, expect, it } from "vitest";
import { hasCmoDecisionSection, mapCmoDecisionRows, readCmoDecisionSection } from "./cmoDecisionSection";

describe("HO CMO / Ref CMO / Vendor CMO - decision section header", () => {
  const members = [
    {
      sections: [
        { name: "other", value: {} },
        {
          name: "hoCmoMedicalDecision",
          label: "HO CMO Medical Decision",
          value: { columns: [{ label: " Medical Type " }, { label: "" }, { label: "CMO Remarks" }, { notALabel: 1 }] },
        },
      ],
    },
  ];

  it("reads the title and the non-empty trimmed column labels", () => {
    expect(readCmoDecisionSection(members)).toEqual({
      title: "HO CMO Medical Decision",
      columns: ["Medical Type", "CMO Remarks"],
    });
  });

  it("returns an empty header when the section is missing or members are invalid", () => {
    expect(readCmoDecisionSection([{ sections: [] }])).toEqual({ title: "", columns: [] });
    expect(readCmoDecisionSection(null)).toEqual({ title: "", columns: [] });
    expect(readCmoDecisionSection([null, { sections: "x" }])).toEqual({ title: "", columns: [] });
  });

  it("uses the section label and columns from the response, for any section name", () => {
    expect(readCmoDecisionSection([{
      sections: [{
        name: "vendorCmoMedicalDecision",
        label: "Vendor CMO Medical Decision",
        value: { columns: [{ label: "Medical Type" }, { label: "CMO Decision" }] },
      }],
    }])).toEqual({
      title: "Vendor CMO Medical Decision",
      columns: ["Medical Type", "CMO Decision"],
    });
    expect(readCmoDecisionSection([{
      sections: [{ name: "anyFutureName", label: "From API", value: { columns: [{ label: "CMO Remarks" }] } }],
    }])).toEqual({ title: "From API", columns: ["CMO Remarks"] });
  });

  it("treats an empty, null, or missing sections list as no decision table", () => {
    expect(hasCmoDecisionSection(members)).toBe(true);
    expect(hasCmoDecisionSection([{ sections: [] }])).toBe(false);
    expect(hasCmoDecisionSection([{ sections: null }])).toBe(false);
    expect(hasCmoDecisionSection([{}])).toBe(false);
    expect(hasCmoDecisionSection(null)).toBe(false);
    expect(readCmoDecisionSection([{
      sections: [{ name: "vendorCmoMedicalDecision", label: "CMO Medical Decision", value: null }],
    }])).toEqual({ title: "CMO Medical Decision", columns: [] });
    expect(hasCmoDecisionSection([{
      sections: [{ name: "vendorCmoMedicalDecision", label: "CMO Medical Decision", value: null }],
    }])).toBe(true);
    expect(hasCmoDecisionSection([{
      sections: [{ name: "hoCmoMedicalDecision", label: "Decision", value: { columns: [] } }],
    }])).toBe(true);
    expect(hasCmoDecisionSection([{
      sections: [{ name: "untitled", value: { columns: [{ label: "Medical Type" }] } }],
    }])).toBe(false);
  });
});

describe("HO CMO / Ref CMO / Vendor CMO - decision rows", () => {
  const payload = {
    data: {
      specialTests: [
        {
          testDtlId: 11,
          medicalType: "ECG",
          currentDecision: { cmoRemarks: "Normal", cmoDecision: "Accept" },
          history: [{ poolName: "HO CMO", userName: "Dr Rao", ntid: "N1", updatedOn: "d1", decision: "Accept", remarks: "ok" }],
        },
        null,
        { medicalType: "TMT" },
      ],
    },
  };

  it("maps each special test to a row keyed by its test id", () => {
    const rows = mapCmoDecisionRows(payload);
    expect(rows).toHaveLength(2);
    expect(rows[0].id).toBe("11");
    expect(rows[0].fields).toMatchObject({ medicalType: "ECG", cmoRemarks: "Normal", cmoDecision: "Accept" });
  });

  it("numbers a row that has no test id by its position", () => {
    expect(mapCmoDecisionRows(payload)[1].id).toBe("3");
  });

  it("leaves the decision cells blank for a partial test", () => {
    const row = mapCmoDecisionRows(payload)[1];
    expect(row.fields.cmoRemarks).toBe("");
    expect(row.fields.cmoDecision).toBe("");
  });

  it("maps the remarks history of a test", () => {
    expect(mapCmoDecisionRows(payload)[0].remarksHistory).toEqual([
      { role: "HO CMO", name: "Dr Rao", ntid: "N1", date: "d1", decision: "Accept", remarks: "ok", assignTo: "" },
    ]);
  });

  it("does not put the nested decision or history into the cell values", () => {
    const fields = mapCmoDecisionRows(payload)[0].fields;
    expect(fields).not.toHaveProperty("history");
    expect(fields).not.toHaveProperty("currentDecision");
  });

  it("accepts a JSON string body", () => {
    expect(mapCmoDecisionRows(JSON.stringify(payload))).toHaveLength(2);
  });

  it("returns no rows for an unusable or empty payload", () => {
    expect(mapCmoDecisionRows(null)).toEqual([]);
    expect(mapCmoDecisionRows("not json")).toEqual([]);
    expect(mapCmoDecisionRows({ data: { specialTests: null } })).toEqual([]);
    expect(mapCmoDecisionRows({ data: {} })).toEqual([]);
  });
});
