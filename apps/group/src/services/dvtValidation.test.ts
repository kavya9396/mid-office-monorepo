import { describe, expect, it } from "vitest";
import { readDvtValidationResponse } from "./dvtValidationService";

describe("Dvt - validation response", () => {
  it("reads a full response", () => {
    const result = readDvtValidationResponse({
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
    expect(() => readDvtValidationResponse(null)).toThrow("could not be read");
    expect(() => readDvtValidationResponse([])).toThrow("could not be read");
  });

  it("treats missing lists as empty", () => {
    expect(readDvtValidationResponse({}).partyValidations).toEqual([]);
  });

  it("leaves action undefined when it is blank", () => {
    const result = readDvtValidationResponse({
      partyValidations: [{ validations: [{ reason: "r", remarks: "m", action: "" }] }],
    });
    expect(result.partyValidations[0].validations[0].action).toBeUndefined();
  });

  it("drops entries that are not objects", () => {
    const result = readDvtValidationResponse({ partyValidations: [null, "x", { partyId: "P", validations: [1] }] });
    expect(result.partyValidations).toHaveLength(1);
    expect(result.partyValidations[0].validations).toEqual([]);
  });

  it("ignores a non numeric validation id", () => {
    const result = readDvtValidationResponse({
      partyValidations: [{ validations: [{ validationId: "7", reason: "r", remarks: "" }] }],
    });
    expect(result.partyValidations[0].validations[0].validationId).toBeUndefined();
  });
});
