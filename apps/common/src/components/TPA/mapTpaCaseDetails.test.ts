import { describe, expect, it } from "vitest";
import { mapTpaCaseDetailsPayload } from "./mapTpaCaseDetails";

describe("TPA case details mapping", () => {
  it("copies the detail fields and the API failure reason", () => {
    const record = mapTpaCaseDetailsPayload({
      data: {
        tpaApiFailureReason: "Provider API timed out",
        details: { Application_no: "OS90442849", Case_Type: "NEW", Premium: 127204, nested: { a: 1 } },
      },
    }, "OS00000000");

    expect(record).toMatchObject({
      applicationNo: "OS90442849",
      failureReason: "Provider API timed out",
      failureDetail: "",
      details: { Application_no: "OS90442849", Case_Type: "NEW", Premium: "127204", nested: "" },
    });
  });

  it("uses the requested application number when Application_no is blank", () => {
    const record = mapTpaCaseDetailsPayload({
      data: { details: { Application_no: "  ", Case_Type: "NEW" } },
    }, " OS11111111 ");

    expect(record?.applicationNo).toBe("OS11111111");
  });

  it("returns null when the payload has no details object", () => {
    expect(mapTpaCaseDetailsPayload({ data: { tpaApiFailureReason: "x" } }, "OS11111111")).toBeNull();
    expect(mapTpaCaseDetailsPayload(null, "OS11111111")).toBeNull();
  });

  it("returns null when neither the payload nor the request has an application number", () => {
    expect(mapTpaCaseDetailsPayload({ details: { Case_Type: "NEW" } }, "  ")).toBeNull();
  });
});
