import { describe, expect, it } from "vitest";
import medicalDataFetchMock from "../../../../../mock/medical/medical-data-fetch.json";
import { mapMedicalFetchPayload } from "../Medical/medical.mapper";
import { buildInitialApplicantState } from "./TelemerScreen";
import { buildTelemerSaveRequest, mapTelemerFetch, mapTelemerHistory } from "./telemer.mapper";

const result = mapMedicalFetchPayload(medicalDataFetchMock);

describe("telemer mapper", () => {
  it("maps every section of the medical fetch response", () => {
    expect(result).not.toBeNull();
    if (!result) return;
    const data = mapTelemerFetch(result);

    // 1. Application Form Medical & Lifestyle
    expect(data.appHeight).toBe("170");
    expect(data.appWeight).toBe("70");
    // 2. Tele/Video MER
    expect(data.teleFirstName).toBe("ARYA");
    expect(data.teleExaminerName).toBe("Mina");
    expect(data.teleAddress).toBe("ok");
    // 3. Measurements
    expect(data.heightCms).toBe("160");
    expect(data.bmi).toBe("23.44");
    // 4. Family History
    expect(data.familyHistory?.[0]).toMatchObject({ relation: "Father", age: "66" });
    // 5. Habit and Addiction
    expect(data.habits).toHaveLength(4);
    expect(data.habits?.[0]).toMatchObject({ habit: "Cigarette/beedis/cigar", quantity: "2", years: "10" });
    // 6. Question Table
    expect(data.questions?.find((q) => q.id === "1")).toMatchObject({ response: "YES", remarks: "check run" });
    // 7. Disposition Details
    expect(data.tuwStatus).toBe("COMPLETED");
    expect(data.dispositionRemark).toBe("OK");
  });

  it("maps history[] to one attempt per entry", () => {
    const attempts = mapTelemerHistory(result ?? undefined);
    expect(attempts).toHaveLength(1);
    expect(attempts[0]?.attemptNumber).toBe(1);
    expect(attempts[0]?.data.teleExaminerName).toBe("Mina");
    expect(attempts[0]?.data.heightCms).toBe("160");
    expect(attempts[0]?.data.tuwStatus).toBe("COMPLETED");
    expect(attempts[0]?.data.questions?.find((q) => q.id === "1")?.response).toBe("YES");
  });

  it("returns no history when the response has none", () => {
    expect(mapTelemerHistory(undefined)).toEqual([]);
  });
});

describe("telemer save request", () => {
  const build = (partyId: string) => {
    if (!result) throw new Error("fetch mock did not map");
    const data = { ...buildInitialApplicantState("lifeAssured1", "APP-1"), ...mapTelemerFetch(result) };
    return { data, request: buildTelemerSaveRequest({ applicationNumber: "APP-1", partyId, createdBy: "UW001", fetched: result, data }) };
  };

  it("sends only the open member and the Tele/Video MER sections", () => {
    const { request } = build("P-2");
    expect(request).toMatchObject({ applicationNumber: "APP-1", partyId: "P-2", createdBy: "UW001" });
    expect(Object.keys(request.sections)).toEqual(["tele_mer"]);
    expect(Object.keys(request.sections.tele_mer as Record<string, unknown>).sort()).toEqual([
      "details",
      "disposition",
      "family_history",
      "habit_and_addictions",
      "measurement",
      "question_table",
    ]);
  });

  it("sends the edited values in the shape of the fetch", () => {
    const { request } = build("P-2");
    const tele = request.sections.tele_mer as Record<string, Record<string, unknown>>;
    expect(tele.measurement).toMatchObject({ heightCms: 160, bmi: 23.44 });
    expect(tele.disposition).toMatchObject({ tuwStatus: "COMPLETED", remark: "OK" });
    expect(tele.family_history?.members).toEqual(
      expect.arrayContaining([expect.objectContaining({ relationType: "Father", age: 66, isActive: "Y" })]),
    );
    expect(tele.habit_and_addictions?.value).toHaveLength(4);
    const question = (tele.question_table?.questions as { id: string; response: string; remarks: string }[]).find(
      (q) => q.id === "1",
    );
    expect(question).toMatchObject({ response: "YES", remarks: "check run" });
  });

  it("sends a removed fetched family member as inactive and a new one without a member id", () => {
    const { data } = build("P-2");
    if (!result) return;
    const edited = {
      ...data,
      familyHistory: [
        { id: "fam-1700000000000", relation: "Mother", age: "60", deadOrAlive: "ALIVE", healthStatus: "" },
      ],
    };
    const request = buildTelemerSaveRequest({
      applicationNumber: "APP-1",
      partyId: "P-2",
      createdBy: "UW001",
      fetched: result,
      data: edited,
    });
    const tele = request.sections.tele_mer as { family_history: { members: { memberId: unknown; isActive: string }[] } };
    const members = tele.family_history.members;
    expect(members[0]).toMatchObject({ memberId: null, isActive: "Y" });
    expect(members.slice(1).every((member) => member.isActive === "N")).toBe(true);
  });
});
