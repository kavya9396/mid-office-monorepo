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
  it("builds /drs/{applicationNo}/{page} paths", () => {
    expect(quickLinkRoutePath("OS30413327", "audit-trail")).toBe("/drs/OS30413327/audit-trail");
    expect(quickLinkRoutePath("OS30413327", "previous-policy")).toBe("/drs/OS30413327/previous-policy");
  });

  it("parses the application number back from the pathname", () => {
    expect(parseQuickLinkApplicationNo("/drs/OS30413327/audit-trail")).toBe("OS30413327");
    expect(parseQuickLinkApplicationNo("/drs/OS30413327/open-tasks/")).toBe("OS30413327");
    expect(parseQuickLinkApplicationNo("/app/OS30413327/drs")).toBeNull();
    expect(parseQuickLinkApplicationNo("/audit-trail")).toBeNull();
  });
});

describe("drsRoutePath", () => {
  it("builds app-scoped DRS paths", () => {
    expect(drsRoutePath("RET-CVT-001")).toBe("/app/RET-CVT-001/drs");
    expect(drsRoutePath("RET-CVT-001", "financial")).toBe("/app/RET-CVT-001/drs/financial");
  });

  it("parses application numbers from pathnames", () => {
    expect(parseDrsApplicationNo("/app/RET-CVT-001/drs")).toBe("RET-CVT-001");
    expect(parseDrsApplicationNo("/app/GRP-DVT-001/drs/financial")).toBe("GRP-DVT-001");
    expect(tpaMedicalRoutePath("OS31231001")).toBe("/app/OS31231001/tpa-medical");
    expect(parseDrsApplicationNo("/app/OS31231001/tpa-medical")).toBe("OS31231001");
  });
});

describe("drsUrl", () => {
  it("returns gateway URLs with business prefix and no query by default", () => {
    expect(drsUrl("RETAIL", "RET-CVT-001")).toBe("/retail/app/RET-CVT-001/drs");
    expect(drsUrl("GROUP", "GRP-DVT-001")).toBe("/group/app/GRP-DVT-001/drs");
  });
});
