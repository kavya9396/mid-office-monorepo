import { describe, expect, it } from "vitest";
import { getMasterList } from "@insurance-poc/utils";
import { buildMasDecisionSavePayload, readMasDecisionSection, readMasMemberSaveContext } from "./masDecisionSection";

describe("readMasDecisionSection", () => {
  it("reads the masDecision section from membersDetails", () => {
    const section = readMasDecisionSection([
      {
        sections: [
          {
            name: "masDecision",
            label: "MAS Decision",
            value: {
              masId: 1,
              fields: [
                { key: "premiumDebitDate", label: "Date of Premium Debit", value: "2026-12-01", type: "date" },
                { key: "masDecision", label: "MAS Decision", value: "", type: "select", options: [] },
                { key: "remarks", label: "Remarks", value: "note", type: "text" },
              ],
            },
          },
        ],
      },
    ]);

    expect(section?.title).toBe("MAS Decision");
    expect(section?.masId).toBe(1);
    expect(section?.fields.map((field) => field.key)).toEqual([
      "premiumDebitDate",
      "masDecision",
      "remarks",
    ]);
    expect(section?.fields[0].value).toBe("2026-12-01");
  });
});

describe("buildMasDecisionSavePayload", () => {
  const section = readMasDecisionSection([
    {
      memberType: "lifeassured1",
      partyId: "p1",
      lifeNumber: "01",
      sections: [
        {
          name: "masDecision",
          label: "MAS Decision",
          value: {
            masId: 1,
            fields: [
              { key: "premiumDebitDate", label: "Date of Premium Debit", value: "", type: "date" },
              { key: "masDecision", label: "MAS Decision", value: "", type: "select", options: [] },
              { key: "remarks", label: "Remarks", value: "", type: "text" },
            ],
          },
        },
      ],
    },
  ]);

  it("builds the DRS PUT envelope with masDecision fields", () => {
    expect(section).toBeDefined();
    const body = buildMasDecisionSavePayload({
      applicationNo: "APP1",
      userId: "UW001",
      roleType: "MAS_TASK",
      screenType: "MAS",
      businessType: "GROUP",
      section: section!,
      values: {
        premiumDebitDate: "2026-12-04",
        masDecision: "ACC",
        remarks: "done",
      },
      memberType: "lifeassured1",
      partyId: "p1",
      lifeNumber: "01",
    });

    expect(body.applicationNo).toBe("APP1");
    expect(body.data.membersDetails[0]).toMatchObject({
      memberType: "lifeassured1",
      partyId: "p1",
      lifeNumber: "01",
    });
    const mas = (
      body.data.membersDetails[0].sections as {
        name: string;
        value: {
          masId: number;
          fields: { key: string; value: string; options?: { label: string; value: string }[] }[];
        };
      }[]
    )[0];
    expect(mas.name).toBe("masDecision");
    expect(mas.value.masId).toBe(1);
    expect(mas.value.fields.find((f) => f.key === "remarks")?.value).toBe("done");
    const masDecisionField = mas.value.fields.find((f) => f.key === "masDecision");
    expect(masDecisionField?.value).toBe("ACC");
    const masterOptions = getMasterList("misc", "MAS_DEC")
      .filter((entry) => entry.isActive.trim().toUpperCase() === "Y")
      .map((entry) => ({ label: entry.description.trim(), value: entry.code.trim() }));
    if (masterOptions.length > 0) {
      expect(masDecisionField?.options).toEqual(masterOptions);
    }
  });

  it("reads member context from membersDetails", () => {
    expect(
      readMasMemberSaveContext([
        { memberType: "lifeassured1", partyId: "x", sections: [{ name: "masDecision", value: { fields: [] } }] },
      ]),
    ).toEqual({ memberType: "lifeassured1", partyId: "x" });
  });
});