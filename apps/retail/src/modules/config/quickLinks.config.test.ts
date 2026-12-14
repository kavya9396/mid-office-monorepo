import { describe, expect, it } from "vitest";
import { pickQuickLinks } from "@insurance-poc/common/quick-link-items";
import { RETAIL_QUICK_LINKS_CONFIG } from "./quickLinks.config";

const drsItems = [
  { id: "applicant-profile", label: "Applicant Profile" },
  { id: "proposal-documents", label: "Proposal Form and Document" },
  { id: "open-tasks", label: "Open Tasks" },
  { id: "audit-trail", label: "Audit Trail" },
  { id: "raise-grievance", label: "Raise Grievance" },
];

describe("RETAIL_QUICK_LINKS_CONFIG", () => {
  it("only lists dialog links that the task also shows", () => {
    for (const config of Object.values(RETAIL_QUICK_LINKS_CONFIG)) {
      for (const id of config.dialogLinkIds) expect(config.linkIds).toContain(id);
    }
  });

  it("shows PDR Section only for SUW and Reinstatement", () => {
    for (const [task, config] of Object.entries(RETAIL_QUICK_LINKS_CONFIG)) {
      expect(config.linkIds.includes("pdr-section")).toBe(
        task === "suw" || task === "reinstatement" || task === "cvtReinstatement",
      );
    }
  });

  it("shows only the configured links of the same DRS response, per task", () => {
    const ids = (task: keyof typeof RETAIL_QUICK_LINKS_CONFIG) =>
      pickQuickLinks(drsItems, RETAIL_QUICK_LINKS_CONFIG[task].linkIds).map((item) => item.id);

    expect(ids("cvt")).toEqual(["proposal-documents", "open-tasks", "audit-trail"]);
    expect(ids("pivv")).toEqual(["applicant-profile", "proposal-documents"]);
    expect(ids("cptNmr")).toEqual(["applicant-profile"]);
    expect(ids("mas")).toEqual(["proposal-documents", "open-tasks", "audit-trail", "raise-grievance"]);
  });
});
