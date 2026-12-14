import { describe, expect, it } from "vitest";
import { filterQuickLinks, mapSubSectionsToQuickLinks } from "./quickLinkItems";

const member = (...sections: Array<{ name: string; label?: string }>) => ({ subSections: sections });

describe("mapSubSectionsToQuickLinks", () => {
  it("returns no links when members have no subSections", () => {
    expect(mapSubSectionsToQuickLinks([{}])).toEqual([]);
    expect(mapSubSectionsToQuickLinks(undefined)).toEqual([]);
  });

  it("builds one link per known sub-section, labelled from the payload and in display order", () => {
    const links = mapSubSectionsToQuickLinks([
      member(
        { name: "auditTrail", label: "Audit Trail" },
        { name: "applicantProfile", label: "Applicant Profile" },
        { name: "proposalFormAndDocuments", label: "Proposal Form and Document" },
      ),
    ]);
    expect(links).toEqual([
      { id: "applicant-profile", label: "Applicant Profile" },
      { id: "proposal-documents", label: "Proposal Form and Document" },
      { id: "audit-trail", label: "Audit Trail" },
    ]);
  });

  it("includes a link when any member carries the sub-section and ignores unknown names", () => {
    const links = mapSubSectionsToQuickLinks([
      member({ name: "unknownSection", label: "Unknown" }),
      member({ name: "riskDetails", label: "Risk Details" }),
      member({ name: "pdrSection", label: "PDR Section" }),
    ]);
    expect(links).toEqual([
      { id: "pdr-section", label: "PDR Section" },
      { id: "risk-details", label: "Risk Details" },
    ]);
  });

  it("maps pdrSection and pdrDetails to pdr-section with fallback label", () => {
    expect(mapSubSectionsToQuickLinks([member({ name: "pdrSection" })])).toEqual([
      { id: "pdr-section", label: "PDR Section" },
    ]);
    expect(mapSubSectionsToQuickLinks([member({ name: "pdrDetails" })])).toEqual([
      { id: "pdr-section", label: "PDR Section" },
    ]);
  });

  it("uses a readable default label when the DRS sends no label", () => {
    expect(
      mapSubSectionsToQuickLinks([member({ name: "applicantProfile" }, { name: "openOtherTasks", label: "" })]),
    ).toEqual([
      { id: "applicant-profile", label: "Applicant Profile" },
      { id: "open-tasks", label: "Open Tasks" },
    ]);
  });

  it("falls back to the sub-section name when it has no label and no default", () => {
    expect(mapSubSectionsToQuickLinks([member({ name: "riskDetails" })])).toEqual([
      { id: "risk-details", label: "riskDetails" },
    ]);
  });
});

describe("filterQuickLinks", () => {
  const items = [
    { id: "applicant-profile", label: "Applicant Profile" },
    { id: "open-tasks", label: "Open Tasks" },
    { id: "pdr-section", label: "PDR Section" },
    { id: "raise-grievance", label: "Raise Grievance" },
  ];

  it("keeps page links and only the dialog links the screen handles", () => {
    expect(filterQuickLinks(items, ["applicant-profile"]).map((item) => item.id)).toEqual([
      "applicant-profile",
      "open-tasks",
    ]);
  });

  it("drops the PDR Section link unless the screen handles it", () => {
    expect(filterQuickLinks(items).map((item) => item.id)).not.toContain("pdr-section");
    expect(filterQuickLinks(items, ["pdr-section"]).map((item) => item.id)).toContain("pdr-section");
  });

  it("returns an empty list when the DRS provided no items", () => {
    expect(filterQuickLinks(undefined)).toEqual([]);
  });
});
