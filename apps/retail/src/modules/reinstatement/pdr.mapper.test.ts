import { describe, expect, it } from "vitest";
import suwReinstatementMock from "../../../../../mock/drs/suw-reinstatement-drs.json";
import { mapPdrDetails, getVisiblePdrQuestions, initialPdrAnswers, validatePdr } from "./pdr.mapper";

describe("pdr.mapper", () => {
  it("maps pdrSection from subSections in suw-reinstatement-drs mock", () => {
    const subSections = suwReinstatementMock.data.membersDetails[0].subSections;
    const pdr = mapPdrDetails(subSections);

    expect(pdr).toBeDefined();
    expect(pdr?.title).toBe("PDR Section");
    expect(pdr?.subtitle).toContain("Personal Health Declaration");
    expect(pdr?.meta).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ label: "Application No.", value: "OS31229864" }),
      ]),
    );

    expect(pdr?.questions.length).toBeGreaterThan(0);

    // Question 1 (Height and weight) parent and child fields
    const q1 = pdr?.questions.find((q) => q.id === "q1");
    expect(q1).toBeDefined();
    expect(q1?.questionDesc).toContain("Height and weight");

    const q1Height = pdr?.questions.find((q) => q.id === "q1_height");
    expect(q1Height).toBeDefined();
    expect(q1Height?.parentId).toBe("q1");
    expect(q1Height?.questionDesc).toBe("Height (cms)");
    expect(q1Height?.response).toBe("153");

    const q1Weight = pdr?.questions.find((q) => q.id === "q1_weight");
    expect(q1Weight).toBeDefined();
    expect(q1Weight?.parentId).toBe("q1");
    expect(q1Weight?.questionDesc).toBe("Weight (kgs)");
    expect(q1Weight?.response).toBe("51");

    // Habits section
    expect(pdr?.habits).toBeDefined();
    expect(pdr?.habits?.rows.length).toBeGreaterThan(0);

    // Other proposals section
    expect(pdr?.otherProposals).toBeDefined();
    expect(pdr?.otherProposals?.rows.length).toBeGreaterThan(0);
  });

  it("handles empty subSections by returning undefined", () => {
    expect(mapPdrDetails([])).toBeUndefined();
    expect(mapPdrDetails(null)).toBeUndefined();
  });

  it("initializes answers and validates correctly", () => {
    const subSections = suwReinstatementMock.data.membersDetails[0].subSections;
    const pdr = mapPdrDetails(subSections)!;
    const answers = initialPdrAnswers(pdr.questions);

    expect(Object.keys(answers)).toHaveLength(pdr.questions.length);
    expect(answers["q1_height"]?.response).toBe("153");
    expect(answers["q1_weight"]?.response).toBe("51");

    const visibleQuestions = getVisiblePdrQuestions(pdr.questions, (id) => answers[id]?.response ?? "");
    expect(visibleQuestions.length).toBeGreaterThan(0);

    // Initial answers should return an error map
    const errors = validatePdr(pdr.questions, answers);
    expect(typeof errors).toBe("object");
  });
});
