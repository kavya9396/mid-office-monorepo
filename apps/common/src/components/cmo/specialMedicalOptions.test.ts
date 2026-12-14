import { afterEach, describe, expect, it } from "vitest";
import { clearMasterData, setMasterData } from "@insurance-poc/utils";
import {
  filterSpecialMedicalOptions,
  getSpecialMedicalOptions,
  occupiedSpecialMedicalSlots,
  resolveSpecialMedicalEditSection,
  resolveSpecialMedicalEditSectionForRow,
  resolveSpecialMedicalTestCode,
  specialMedicalSectionForTestCode,
} from "./specialMedicalOptions";

const loadSpecialMedicalMaster = () =>
  setMasterData({
    data: {
      misc: [
        { code: "ECG", description: "ECG", value: "ECG", isActive: "Y", type: "CMO_SPEC_MED" },
        {
          code: "PER_REP",
          description: "Personal_Report",
          value: "Personal_Report",
          isActive: "Y",
          type: "CMO_SPEC_MED",
        },
      ],
    },
    unknownTypes: [],
  });

afterEach(() => {
  clearMasterData();
});

describe("filterSpecialMedicalOptions for existing specialTests", () => {
  it("hides master options when the same section and party are on the decision table", () => {
    loadSpecialMedicalMaster();
    const options = getSpecialMedicalOptions();
    const occupied = occupiedSpecialMedicalSlots([
      { fields: { section: "ecg", medicalType: "ECG", testCode: "ECG", partyId: "party-a" } },
    ]);
    expect(occupied).toEqual([{ sectionKey: "ecg", partyId: "party-a" }]);
    const filteredForA = filterSpecialMedicalOptions(options, occupied, "party-a");
    expect(filteredForA.map((item) => item.value)).not.toContain("ECG");
    expect(filteredForA.map((item) => item.value)).toContain("Personal_Report");
    const filteredForB = filterSpecialMedicalOptions(options, occupied, "party-b");
    expect(filteredForB.map((item) => item.value)).toContain("ECG");
  });

  it("maps 2DECHO row ids to the 2decho section key per party", () => {
    loadSpecialMedicalMaster();
    const occupied = occupiedSpecialMedicalSlots([
      { fields: { section: "2decho", medicalType: "2DECHO", testCode: "2DECHO", fupCode: "2DECHO", partyId: "p1" } },
    ]);
    expect(occupied).toContainEqual({ sectionKey: "2decho", partyId: "p1" });
  });
});

describe("specialMedicalSectionForTestCode", () => {
  it("maps via master description like ECG, not master code PER_REP", () => {
    loadSpecialMedicalMaster();

    expect(specialMedicalSectionForTestCode("PER_REP").section).toBeUndefined();
    expect(specialMedicalSectionForTestCode("Personal_Report").section?.key).toBe("personal_report");
    expect(specialMedicalSectionForTestCode("personal_report").section?.key).toBe("personal_report");
    expect(specialMedicalSectionForTestCode("PERSONAL_REPORT").section?.key).toBe("personal_report");
    expect(specialMedicalSectionForTestCode("ECG").section?.key).toBe("ecg");
  });
});

describe("resolveSpecialMedicalEditSection", () => {
  it("falls back to config when fetch omits personal_report", () => {
    loadSpecialMedicalMaster();
    const resolved = resolveSpecialMedicalEditSection(
      { sections: [{ key: "ecg", groupKey: "special_medical", title: "ECG", cols: 3, fields: [] }], groups: [] },
      "Personal_Report",
    );
    expect(resolved.errorMessage).toBeUndefined();
    expect(resolved.section?.key).toBe("personal_report");
    expect(resolved.section?.fields.map(([label]) => label)).toContain("Report Name");
  });
});

describe("resolveSpecialMedicalTestCode", () => {
  it("reads the first populated row field in Vendor column order", () => {
    expect(
      resolveSpecialMedicalTestCode({
        testCode: "",
        medicalType: "PERSONAL_REPORT",
        section: "personal_report",
      }),
    ).toBe("PERSONAL_REPORT");
    expect(
      resolveSpecialMedicalTestCode({
        testCode: "Personal_Report",
        medicalType: "PERSONAL_REPORT",
      }),
    ).toBe("Personal_Report");
  });

  it("uses fupCode when testCode and medicalType are empty", () => {
    expect(
      resolveSpecialMedicalTestCode({
        testCode: "",
        medicalType: "",
        section: "",
        fupCode: "PERSONAL_REPORT",
      }),
    ).toBe("PERSONAL_REPORT");
    expect(
      resolveSpecialMedicalTestCode({
        fupCode: "personal_report",
      }),
    ).toBe("personal_report");
  });
});

describe("resolveSpecialMedicalEditSectionForRow", () => {
  it("maps personal_report via section when an earlier row id does not match config", () => {
    loadSpecialMedicalMaster();
    const resolved = resolveSpecialMedicalEditSectionForRow(
      {
        sections: [
          {
            key: "personal_report",
            groupKey: "special_medical",
            title: "Personal_Report",
            cols: 3,
            fields: [["Report Name", "Annual health report", true]],
          },
        ],
        groups: [],
      },
      {
        testCode: "UNKNOWN",
        section: "personal_report",
        medicalType: "PERSONAL_REPORT",
      },
    );
    expect(resolved.section?.key).toBe("personal_report");
  });

  it("still resolves ECG from a single consistent id", () => {
    loadSpecialMedicalMaster();
    const resolved = resolveSpecialMedicalEditSectionForRow(
      {
        sections: [
          {
            key: "ecg",
            groupKey: "special_medical",
            title: "ECG",
            cols: 3,
            fields: [["Findings", "Normal"]],
          },
        ],
        groups: [],
      },
      { testCode: "ECG", medicalType: "ECG", section: "ecg", fupCode: "ECG" },
    );
    expect(resolved.section?.key).toBe("ecg");
  });
});

describe("resolveSpecialMedicalEditSection", () => {
  it("maps a live fetch section when the row id is uppercase FUP / medical type", () => {
    loadSpecialMedicalMaster();
    const resolved = resolveSpecialMedicalEditSection(
      {
        sections: [
          {
            key: "personal_report",
            groupKey: "special_medical",
            title: "Personal_Report",
            cols: 3,
            fields: [["Report Name", "Annual health report", true]],
          },
        ],
        groups: [],
      },
      "PERSONAL_REPORT",
    );
    expect(resolved.errorMessage).toBeUndefined();
    expect(resolved.section?.key).toBe("personal_report");
    expect(resolved.section?.fields[0]?.[1]).toBe("Annual health report");
  });
});