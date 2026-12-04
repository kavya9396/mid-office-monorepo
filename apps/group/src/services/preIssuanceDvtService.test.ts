import { describe, expect, it } from "vitest";
import preIssuanceDvtDrsMock from "../modules/drs/mock/preIssuanceDvtDrs.json";
import {
  PRE_ISSUANCE_HISTORY_TITLE,
  PRE_ISSUANCE_SERVICING_TITLE,
  SERVICING_VALIDATION_FAILED,
  mapPreIssuanceDvtDrsPayload,
  readServicingValidationMessages,
} from "./preIssuanceDvtService";

type Payload = Record<string, unknown>;

function payload(overrides: Payload = {}): Payload {
  return {
    success: true,
    headerBanner: { applicationNo: "OB1" },
    servicingOverview: { callId: "C1", serviceId: "S1", callType: "Pre-Issuance", subType: "ST" },
    changes: [],
    oldRiders: [],
    newRiders: [],
    history: [],
    ...overrides,
  };
}

describe("mapPreIssuanceDvtDrsPayload", () => {
  it("maps the mock response into banner, servicing details and history", () => {
    const data = mapPreIssuanceDvtDrsPayload(preIssuanceDvtDrsMock);

    expect(data).not.toBeNull();
    expect(data?.applicationNo).toBe("OB90322247");
    expect(data?.callId).toBe("44776655");
    expect(data?.servicing.title).toBe(PRE_ISSUANCE_SERVICING_TITLE);
    expect(data?.servicing.serviceId).toBe("SC-PI-10245");
    expect(data?.servicing.ct).toBe("Pre-Issuance");
    expect(data?.servicing.st).toBe("Change in Address/Pin Code");
    expect(data?.servicing.memberLabel).toBe("LA1 - Rajesh Kumar");
    expect(data?.historyTitle).toBe(PRE_ISSUANCE_HISTORY_TITLE);
    expect(data?.history).toHaveLength(3);
  });

  it("builds the three banner rows with product, agent and rider fields", () => {
    const rows = mapPreIssuanceDvtDrsPayload(preIssuanceDvtDrsMock)?.bannerRows ?? [];

    expect(rows.map((row) => row.id)).toEqual(["product", "agent", "riders"]);
    expect(rows[0]?.fields[0]).toMatchObject({ label: "Product", value: "ICICI Pru GIFT Pro - E36" });
    expect(rows[1]?.fields.map((field) => field.label)).toEqual([
      "Policy Type",
      "Agent Name",
      "Agent Code",
      "Customer Type",
    ]);
    expect(rows[2]?.fields).toHaveLength(5);
    expect(rows[2]?.fields[0]).toMatchObject({ label: "WOP" });
    expect(rows[2]?.fields[0]?.value).toMatch(/^SA /);
  });

  it("leaves out banner fields and rows that have no value", () => {
    const data = mapPreIssuanceDvtDrsPayload(
      payload({ headerBanner: { applicationNo: "OB1", policyType: "Individual" } }),
    );

    expect(data?.bannerRows).toHaveLength(1);
    expect(data?.bannerRows[0]?.fields.map((field) => field.label)).toEqual(["Policy Type"]);
  });

  it("does not repeat the product code when the name already contains it", () => {
    const data = mapPreIssuanceDvtDrsPayload(
      payload({ headerBanner: { productName: "Gift Pro E36", productCode: "E36" } }),
    );

    expect(data?.bannerRows[0]?.fields[0]?.value).toBe("Gift Pro E36");
  });

  it("groups the flat changes by change type in first-appearance order", () => {
    const groups = mapPreIssuanceDvtDrsPayload(
      payload({
        changes: [
          { changeType: "B", fieldName: "b1", oldValue: "1", newValue: "2" },
          { changeType: "A", fieldName: "a1", oldValue: "3", newValue: "4" },
          { changeType: "B", fieldName: "b2", oldValue: "5", newValue: "6" },
        ],
      }),
    )?.servicing.groups;

    expect(groups?.map((group) => group.changeType)).toEqual(["B", "A"]);
    expect(groups?.[0]?.fields).toEqual([
      { name: "b1", oldValue: "1", newValue: "2" },
      { name: "b2", oldValue: "5", newValue: "6" },
    ]);
  });

  it("groups the address changes of the mock under one change type", () => {
    const groups = mapPreIssuanceDvtDrsPayload(preIssuanceDvtDrsMock)?.servicing.groups ?? [];

    expect(groups).toHaveLength(1);
    expect(groups[0]?.changeType).toBe("Address / Pin Code");
    expect(groups[0]?.fields).toHaveLength(9);
    expect(groups[0]?.fields[8]).toEqual({ name: "Pincode", oldValue: "400001", newValue: "411001" });
  });

  it("hides change rows whose jsonFieldPath mentions document, in any case", () => {
    const groups = mapPreIssuanceDvtDrsPayload(
      payload({
        changes: [
          { changeType: "Address", fieldName: "City", jsonFieldPath: "address.city", oldValue: "a", newValue: "b" },
          { changeType: "Address", fieldName: "Proof", jsonFieldPath: "address.documents.proof", oldValue: "c", newValue: "d" },
          { changeType: "KYC", fieldName: "Type", jsonFieldPath: "kyc.DocumentType", oldValue: "e", newValue: "f" },
        ],
      }),
    )?.servicing.groups;

    expect(groups).toEqual([
      { changeType: "Address", fields: [{ name: "City", oldValue: "a", newValue: "b" }] },
    ]);
  });

  it("drops a change group when every row of it is a document row", () => {
    const groups = mapPreIssuanceDvtDrsPayload(
      payload({
        changes: [{ changeType: "Docs", fieldName: "File", jsonFieldPath: "documents.file", oldValue: "", newValue: "x" }],
      }),
    )?.servicing.groups;

    expect(groups).toEqual([]);
  });

  it("keeps rows that have no jsonFieldPath", () => {
    const groups = mapPreIssuanceDvtDrsPayload(
      payload({ changes: [{ changeType: "T", fieldName: "F", oldValue: "1", newValue: "2" }] }),
    )?.servicing.groups;

    expect(groups?.[0]?.fields).toHaveLength(1);
  });

  it("hides document rows from the history change details as well", () => {
    const history = mapPreIssuanceDvtDrsPayload(
      payload({
        history: [
          {
            serviceId: "H1",
            changes: [
              { changeType: "T", fieldName: "Keep", jsonFieldPath: "bank.name", oldValue: "1", newValue: "2" },
              { changeType: "T", fieldName: "Hide", jsonFieldPath: "bank.document", oldValue: "3", newValue: "4" },
            ],
          },
        ],
      }),
    )?.history;

    expect(history?.[0]?.changes).toEqual([{ name: "Keep", oldValue: "1", newValue: "2" }]);
  });

  it("maps history rows with ids, call id fallback and their changes", () => {
    const history = mapPreIssuanceDvtDrsPayload(
      payload({ history: [{ callId: "99", ct: "CT", st: "ST", details: "D", source: "Branch" }] }),
    )?.history;

    expect(history?.[0]).toMatchObject({
      id: "history-1",
      serviceId: "99",
      ct: "CT",
      st: "ST",
      callDetails: "D",
      source: "Branch",
      changes: [],
    });
  });

  it("maps the mock history rows in order", () => {
    const history = mapPreIssuanceDvtDrsPayload(preIssuanceDvtDrsMock)?.history ?? [];

    expect(history.map((row) => row.serviceId)).toEqual(["SC-PI-10192", "SC-PI-10185", "SC-PI-10178"]);
    expect(history[1]?.changes).toHaveLength(3);
  });

  it("maps old and new riders", () => {
    const servicing = mapPreIssuanceDvtDrsPayload(preIssuanceDvtDrsMock)?.servicing;

    expect(servicing?.oldRiders).toHaveLength(3);
    expect(servicing?.newRiders).toHaveLength(4);
    expect(servicing?.newRiders[3]).toMatchObject({ code: "CI Rider", policyTerm: "20", status: "Added" });
    expect(servicing?.newRiders[3]?.sumAssured).toContain("25,00,000");
  });

  it("returns null when the response has no servicingOverview", () => {
    expect(mapPreIssuanceDvtDrsPayload({ success: true })).toBeNull();
    expect(mapPreIssuanceDvtDrsPayload(null)).toBeNull();
    expect(mapPreIssuanceDvtDrsPayload("not an object")).toBeNull();
  });

  it("throws the API message when success is false", () => {
    expect(() => mapPreIssuanceDvtDrsPayload({ success: false, message: "Record locked" })).toThrow(
      "Record locked",
    );
  });

  it("throws a fixed message when success is false and there is no API message", () => {
    expect(() => mapPreIssuanceDvtDrsPayload({ success: false })).toThrow(
      "Unable to load the Pre Issuance DVT DRS.",
    );
  });

  it("ignores values that are not records or arrays instead of throwing", () => {
    const data = mapPreIssuanceDvtDrsPayload(
      payload({ changes: "x", oldRiders: [1, null, "y"], history: { a: 1 } }),
    );

    expect(data?.servicing.groups).toEqual([]);
    expect(data?.servicing.oldRiders).toEqual([]);
    expect(data?.history).toEqual([]);
  });

  it("reads the Proposal Form & Documents link from membersDetails[].subSections", () => {
    const data = mapPreIssuanceDvtDrsPayload(
      payload({
        membersDetails: [
          {
            subSections: [
              { name: "proposalFormAndDocuments", value: { link: "https://example.com/proposal.pdf" } },
            ],
          },
        ],
      }),
    );

    expect(data?.quickLinks.proposalFormLink).toBe("https://example.com/proposal.pdf");
  });

  it("ignores a Proposal Form & Documents link that is not http or https", () => {
    const data = mapPreIssuanceDvtDrsPayload(
      payload({
        membersDetails: [
          { subSections: [{ name: "proposalFormAndDocuments", value: { link: "javascript:alert(1)" } }] },
        ],
      }),
    );

    expect(data?.quickLinks.proposalFormLink).toBeUndefined();
  });

  it("has no proposal form link for the mock, whose member has no sub sections", () => {
    const data = mapPreIssuanceDvtDrsPayload(preIssuanceDvtDrsMock);

    expect(data?.quickLinks.proposalFormLink).toBeUndefined();
  });
});

describe("readServicingValidationMessages", () => {
  it("returns every errors[].errorMessage of a SERVICING_VALIDATION_FAILED body", () => {
    const messages = readServicingValidationMessages({
      code: SERVICING_VALIDATION_FAILED,
      message: "Validation failed",
      errors: [{ errorMessage: "PAN is missing" }, { errorMessage: "Address is incomplete" }],
    });

    expect(messages).toEqual(["PAN is missing", "Address is incomplete"]);
  });

  it("falls back to the body message when there are no error messages", () => {
    expect(
      readServicingValidationMessages({
        code: SERVICING_VALIDATION_FAILED,
        message: "Validation failed",
        errors: [{ errorMessage: "  " }],
      }),
    ).toEqual(["Validation failed"]);
  });

  it("reads the body from an RTK Query error, also when data is JSON text", () => {
    const body = { code: SERVICING_VALIDATION_FAILED, errors: [{ errorMessage: "Bad pin code" }] };

    expect(readServicingValidationMessages({ status: 400, data: body })).toEqual(["Bad pin code"]);
    expect(readServicingValidationMessages({ status: 400, data: JSON.stringify(body) })).toEqual([
      "Bad pin code",
    ]);
  });

  it("returns an empty list for any other error", () => {
    expect(readServicingValidationMessages({ code: "OTHER", message: "x" })).toEqual([]);
    expect(readServicingValidationMessages(new Error("boom"))).toEqual([]);
    expect(readServicingValidationMessages("not json")).toEqual([]);
    expect(readServicingValidationMessages(null)).toEqual([]);
  });
});
