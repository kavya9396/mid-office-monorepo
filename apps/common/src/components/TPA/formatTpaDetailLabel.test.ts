import { describe, expect, it } from "vitest";
import { formatTpaDetailLabel } from "./formatTpaDetailLabel";

describe("formatTpaDetailLabel", () => {
  it("replaces underscores with spaced title-case labels", () => {
    expect(formatTpaDetailLabel("Application_no")).toBe("Application No");
    expect(formatTpaDetailLabel("Case_Type")).toBe("Case Type");
    expect(formatTpaDetailLabel("Reschedule_Flag")).toBe("Reschedule Flag");
  });

  it("leaves keys without underscores unchanged apart from casing", () => {
    expect(formatTpaDetailLabel("Premium")).toBe("Premium");
  });
});