import { describe, expect, it } from "vitest";
import { readCvtValidationResponse, readMemberProducts } from "./cvtValidationService";

describe("CVT - validation request products", () => {
  it("maps applicantProfile product_details rows per party", () => {
    const result = readMemberProducts(
      [
        {
          subSections: [
            {
              name: "applicantProfile",
              value: {
                partyId: "P-1",
                product_details: {
                  value: {
                    rows: [{ productCode: "GL1", productName: "Group Life", productType: "base", sumAssured: "5000000", term: "20" }],
                  },
                },
              },
            },
          ],
        },
        { partyId: "P-2" },
      ],
      "APP-1",
    );
    expect(result["P-1"]).toEqual([
      {
        productLineId: 1,
        partyId: "P-1",
        applicationNumber: "APP-1",
        productCode: "GL1",
        productName: "Group Life",
        lineType: "BASE",
        deciType: "Standard",
        bstdCode: null,
        sa: "5000000",
        changedSa: null,
        pt: "20",
        changedPt: null,
        ppt: null,
        changedPpt: null,
        loadingClass: null,
        loadingReason: null,
      },
    ]);
    expect(result["P-2"]).toEqual([
      {
        productLineId: 1,
        partyId: "P-2",
        applicationNumber: "APP-1",
        productCode: null,
        productName: null,
        lineType: null,
        deciType: "Standard",
        bstdCode: null,
        sa: null,
        changedSa: null,
        pt: null,
        changedPt: null,
        ppt: null,
        changedPpt: null,
        loadingClass: null,
        loadingReason: null,
      },
    ]);
  });
});

describe("CVT - validation response", () => {
  it("reads a full response", () => {
    const result = readCvtValidationResponse({
      applicationNo: "APP-1",
      correlationId: "C-1",
      status: "SUCCESS",
      partyValidations: [
        {
          partyId: "P-1",
          memberType: "lifeAssured1",
          validations: [{ validationId: 7, reason: "PAN mismatch", remarks: "check", action: "HARD" }],
        },
      ],
    });
    expect(result.applicationNo).toBe("APP-1");
    expect(result.correlationId).toBe("C-1");
    expect(result.status).toBe("SUCCESS");
    expect(result.partyValidations[0].validations[0]).toEqual({
      validationId: 7,
      reason: "PAN mismatch",
      remarks: "check",
      action: "HARD",
    });
  });

  it("throws when the response is not an object", () => {
    expect(() => readCvtValidationResponse(null)).toThrow("could not be read");
    expect(() => readCvtValidationResponse([])).toThrow("could not be read");
  });

  it("treats missing lists as empty", () => {
    expect(readCvtValidationResponse({}).partyValidations).toEqual([]);
  });

  it("leaves action undefined when it is blank", () => {
    const result = readCvtValidationResponse({
      partyValidations: [{ validations: [{ reason: "r", remarks: "m", action: "" }] }],
    });
    expect(result.partyValidations[0].validations[0].action).toBeUndefined();
  });

  it("drops entries that are not objects", () => {
    const result = readCvtValidationResponse({ partyValidations: [null, "x", { partyId: "P", validations: [1] }] });
    expect(result.partyValidations).toHaveLength(1);
    expect(result.partyValidations[0].validations).toEqual([]);
  });

  it("ignores a non numeric validation id", () => {
    const result = readCvtValidationResponse({
      partyValidations: [{ validations: [{ validationId: "7", reason: "r", remarks: "" }] }],
    });
    expect(result.partyValidations[0].validations[0].validationId).toBeUndefined();
  });
});
