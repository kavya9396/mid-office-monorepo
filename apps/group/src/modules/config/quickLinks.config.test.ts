import { describe, expect, it } from "vitest";
import { pickQuickLinks } from "@insurance-poc/common/quick-link-items";
import { GROUP_QUICK_LINKS_CONFIG } from "./quickLinks.config";

const drsItems = [
  { id: "applicant-profile", label: "Applicant Profile" },
  { id: "proposal-documents", label: "Proposal Form and Document" },
  { id: "open-tasks", label: "Open Tasks" },
  { id: "raise-grievance", label: "Raise Grievance" },
];

describe("GROUP_QUICK_LINKS_CONFIG", () => {
  it("only lists dialog links that the task also shows", () => {
    for (const config of Object.values(GROUP_QUICK_LINKS_CONFIG)) {
      for (const id of config.dialogLinkIds) expect(config.linkIds).toContain(id);
    }
  });

  it("shows only the configured links of the same DRS response, per task", () => {
    const ids = (task: keyof typeof GROUP_QUICK_LINKS_CONFIG) =>
      pickQuickLinks(drsItems, GROUP_QUICK_LINKS_CONFIG[task].linkIds).map((item) => item.id);

    expect(ids("dvt")).toEqual(["applicant-profile", "proposal-documents", "open-tasks"]);
    expect(ids("dptNmr")).toEqual(["applicant-profile", "proposal-documents", "open-tasks"]);
    expect(ids("dptMr")).toEqual(["applicant-profile", "proposal-documents", "open-tasks"]);
    expect(ids("guw")).toEqual(["applicant-profile", "proposal-documents", "open-tasks", "raise-grievance"]);
  });
});
