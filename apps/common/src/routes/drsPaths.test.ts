import { describe, expect, it } from "vitest";
import {
  drsRoutePath,
  drsUrl,
  parseDrsApplicationNo,
  parseQuickLinkApplicationNo,
  quickLinkRoutePath,
  tpaMedicalRoutePath,
} from "@insurance-poc/routes";

describe("quickLinkRoutePath", () => {
  it("builds /{page} paths without application number", () => {
    expect(quickLinkRoutePath("OS30413327", "audit-trail")).toBe("/audit-trail");
    expect(quickLinkRoutePath("previous-policy")).toBe("/previous-policy");
  });

  it("parses the application number back from legacy pathnames", () => {
    expect(parseQuickLinkApplicationNo("/drs/OS30413327/audit-trail")).toBe("OS30413327");
    expect(parseQuickLinkApplicationNo("/drs/OS30413327/open-tasks/")).toBe("OS30413327");
    expect(parseQuickLinkApplicationNo("/app/OS30413327/drs")).toBeNull();
    expect(parseQuickLinkApplicationNo("/audit-trail")).toBeNull();
  });
});

describe("drsRoutePath", () => {
  it("builds static DRS paths without application number", () => {
    expect(drsRoutePath("RET-CVT-001")).toBe("/drs");
    expect(drsRoutePath("RET-CVT-001", "financial")).toBe("/drs/financial");
    expect(drsRoutePath("financial")).toBe("/drs/financial");
    expect(drsRoutePath("medical")).toBe("/drs/medical");
  });

  it("parses application numbers from legacy pathnames", () => {
    expect(parseDrsApplicationNo("/app/RET-CVT-001/drs")).toBe("RET-CVT-001");
    expect(parseDrsApplicationNo("/app/GRP-DVT-001/drs/financial")).toBe("GRP-DVT-001");
    expect(tpaMedicalRoutePath("OS31231001")).toBe("/tpa-medical");
    expect(parseDrsApplicationNo("/app/OS31231001/tpa-medical")).toBe("OS31231001");
  });
});

describe("drsUrl", () => {
  it("returns gateway URLs with business prefix without application number", () => {
    expect(drsUrl("RETAIL", "RET-CVT-001")).toBe("/retail/drs");
    expect(drsUrl("GROUP", "GRP-DVT-001")).toBe("/group/drs");
  });
});
