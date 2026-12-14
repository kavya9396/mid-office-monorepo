import { describe, expect, it } from "vitest";
import { buildCmoDecisionSaveBody, hasCmoDecisionSection, mapCmoDecisionRows, readCmoDecisionSection } from "./cmoDecisionSection";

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

  it("uses only the first profile when multiple members are present", () => {
    expect(
      readCmoDecisionSection([
        {
          sections: [{
            name: "hoCmoMedicalDecision",
            label: "Life 1 Decision",
            value: { columns: [{ label: "Medical Type" }] },
          }],
        },
        {
          sections: [{
            name: "hoCmoMedicalDecision",
            label: "Life 2 Decision",
            value: { columns: [{ label: "CMO Decision" }] },
          }],
        },
      ]),
    ).toEqual({ title: "Life 1 Decision", columns: ["Medical Type"] });
    expect(
      readCmoDecisionSection([
        { sections: [] },
        {
          sections: [{
            name: "hoCmoMedicalDecision",
            label: "Second only",
            value: { columns: [{ label: "Medical Type" }] },
          }],
        },
      ]),
    ).toEqual({ title: "", columns: [] });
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

  it("fills the Assigned To column from the fetch row", () => {
    const rows = mapCmoDecisionRows({
      response_code: 200,
      error: false,
      data: {
        specialTests: [{
          testDtlId: 9,
          fupCode: "ECG",
          profile: "LA",
          medicalType: "ECG",
          raisedDate: "2026-09-18",
          receivedDate: "2026-09-19",
          repeatTestCounter: 0,
          cmoRemarks: "flat remarks",
          cmoDecision: "Accepted",
          assignedTo: "IPRU84213",
          remarksHistory: [{ poolName: "Vendor CMO", userName: "Dr A", ntid: "N1", updatedOn: "d1", decision: "Accepted", remarks: "ok", assignTo: "IPRU84213" }],
        }],
      },
    });
    expect(rows[0].fields).toMatchObject({
      fupCode: "ECG",
      medicalType: "ECG",
      repeatTestCounter: "0",
      cmoRemarks: "flat remarks",
      cmoDecision: "Accepted",
      assignTo: "IPRU84213",
      assignedTo: "IPRU84213",
    });
    expect(rows[0].remarksHistory[0].assignTo).toBe("IPRU84213");
  });

  it("reads specialTests when the live body nests them under response.data", () => {
    const rows = mapCmoDecisionRows({
      response: {
        data: {
          specialTests: [{ testDtlId: 4, medicalType: "TMT", currentDecision: { assignTo: "N2", cmoDecision: "Accepted" } }],
        },
      },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].fields.assignedTo).toBe("N2");
    expect(rows[0].fields.cmoDecision).toBe("Accepted");
  });

  it("shows assignToName in the Assigned To column and the history dialog", () => {
    const rows = mapCmoDecisionRows({
      data: {
        specialTests: [{
          testDtlId: 9,
          section: "ecg",
          medicalType: "ECG",
          currentDecision: { assignTo: "IPRU84213", assignToName: "Alpana", cmoDecision: "Accepted", cmoRemarks: "ok" },
          history: [{ poolName: "Vendor CMO", userName: "Dr A", ntid: "N1", updatedOn: "d1", decision: "Accepted", remarks: "ok", assignTo: "IPRU84213", assignToName: "Alpana" }],
        }],
      },
    });
    expect(rows[0].fields.assignTo).toBe("IPRU84213");
    expect(rows[0].fields.assignedTo).toBe("Alpana");
    expect(rows[0].remarksHistory[0].assignTo).toBe("Alpana");
    const body = buildCmoDecisionSaveBody({
      applicationNumber: "OB90262886",
      createdBy: "UW002",
      poolName: "VENDOR_CMO",
      rows,
      clearAssignTo: false,
      defaultPartyId: "party-1",
    });
    expect(body.specialTests[0].assignTo).toBe("IPRU84213");
    expect(body.specialTests[0].partyId).toBe("party-1");
  });

  it("saves partyId from each special test row", () => {
    const rows = mapCmoDecisionRows({
      data: {
        specialTests: [{
          testDtlId: 1,
          section: "ecg",
          partyId: "party-ecg",
          assignedTo: "IPRU84213",
          cmoDecision: "Accepted",
          cmoRemarks: "ok",
        }],
      },
    });
    const body = buildCmoDecisionSaveBody({
      applicationNumber: "OB90262886",
      createdBy: "UW002",
      poolName: "VENDOR_CMO",
      rows,
      clearAssignTo: false,
    });
    expect(body.specialTests[0].assignTo).toBe("IPRU84213");
    expect(body.specialTests[0].partyId).toBe("party-ecg");
  });

  it("returns no rows for an unusable or empty payload", () => {
    expect(mapCmoDecisionRows(null)).toEqual([]);
    expect(mapCmoDecisionRows("not json")).toEqual([]);
    expect(mapCmoDecisionRows({ data: { specialTests: null } })).toEqual([]);
    expect(mapCmoDecisionRows({ data: {} })).toEqual([]);
  });
});
