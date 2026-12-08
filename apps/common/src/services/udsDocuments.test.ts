import { describe, expect, it } from "vitest";
import { buildUdsDocumentRequest, readUdsDocumentLink } from "./udsDocuments";
import udsDocumentsMock from "./mock/udsDocuments.json";

describe("UDS documents", () => {
  it("builds the fetch request", () => {
    expect(buildUdsDocumentRequest(" OB25175115 ", "medical")).toEqual({
      applicationNumber: "OB25175115",
      type: "medical",
      uds_type: "link",
    });
  });

  it("reads an http(s) link from the mock", () => {
    expect(readUdsDocumentLink(udsDocumentsMock, "medical")).toMatch(/^https?:\/\//);
  });

  it("picks the entry whose doc_type matches", () => {
    const body = {
      success: true,
      data: [
        { doc_type: "medical", link: "https://uds.test/m" },
        { doc_type: "financial", link: "https://uds.test/f" },
      ],
    };
    expect(readUdsDocumentLink(body, "financial")).toBe("https://uds.test/f");
  });

  it("returns null for a failure, an empty list or a non-http link", () => {
    expect(readUdsDocumentLink({ success: false, data: [] }, "medical")).toBeNull();
    expect(readUdsDocumentLink({ success: true, data: [] }, "medical")).toBeNull();
    expect(
      readUdsDocumentLink({ success: true, data: [{ doc_type: "medical", link: "javascript:alert(1)" }] }, "medical"),
    ).toBeNull();
  });
});
