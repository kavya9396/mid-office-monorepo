import { describe, expect, it } from "vitest";
import {
  createNsdlPanValidateRequest,
  formatDobForNsdl,
  readNsdlPanValidateResponse,
  resolveNsdlOutcome,
} from "./nsdlService";

describe("CVT - NSDL PAN validation request", () => {
  it("converts the date of birth from YYYY-MM-DD to DD/MM/YYYY", () => {
    expect(formatDobForNsdl("1990-07-25")).toBe("25/07/1990");
  });

  it("leaves any other date format unchanged", () => {
    expect(formatDobForNsdl("25/07/1990")).toBe("25/07/1990");
    expect(formatDobForNsdl("")).toBe("");
  });

  it("builds the request with the converted date of birth", () => {
    expect(
      createNsdlPanValidateRequest({
        applicationNumber: "APP-1",
        pan: "ABCDE1234F",
        name: "Ravi Kumar",
        dob: "1990-07-25",
        fatherName: "Mohan Kumar",
      }),
    ).toEqual({
      applicationNumber: "APP-1",
      pan: "ABCDE1234F",
      name: "Ravi Kumar",
      dob: "25/07/1990",
      fatherName: "Mohan Kumar",
    });
  });
});

describe("CVT - NSDL PAN validation response", () => {
  const ok = {
    error: false,
    pan_validation: true,
    message: "PAN is valid",
    data: { panValidation: { name: "Y", dob: "y", aadharSeedingStatus: "N" } },
  };

  it("reads a successful response", () => {
    expect(readNsdlPanValidateResponse(ok)).toEqual({
      apiSuccess: true,
      panValid: true,
      message: "PAN is valid",
      matches: { nameMatching: true, dobMatching: true, aadharSeeding: false },
    });
  });

  it("treats only pan_validation true as valid", () => {
    expect(readNsdlPanValidateResponse({ ...ok, pan_validation: "true" }).panValid).toBe(false);
    expect(readNsdlPanValidateResponse({ error: false }).panValid).toBe(false);
  });

  it("sets every match flag to false when the call failed", () => {
    const result = readNsdlPanValidateResponse({ ...ok, error: true });
    expect(result.apiSuccess).toBe(false);
    expect(result.matches).toEqual({ nameMatching: false, dobMatching: false, aadharSeeding: false });
  });

  it("sets every match flag to false when panValidation is missing", () => {
    expect(readNsdlPanValidateResponse({ error: false, data: {} }).matches.nameMatching).toBe(false);
  });

  it("rejects a response where error is not a boolean", () => {
    expect(() => readNsdlPanValidateResponse({ error: "false" })).toThrow("not in the expected format");
    expect(() => readNsdlPanValidateResponse(null)).toThrow("not in the expected format");
  });
});

describe("CVT - NSDL PAN outcome", () => {
  const base = { apiSuccess: true, panValid: true, message: "", matches: { nameMatching: true, dobMatching: true, aadharSeeding: true } };

  it("is success when the PAN is valid", () => {
    expect(resolveNsdlOutcome(base, false)).toBe("success");
  });

  it("is blocked when the API worked but the PAN is not valid", () => {
    expect(resolveNsdlOutcome({ ...base, panValid: false }, false)).toBe("blocked");
  });

  it("asks to raise a pendcode on an API error with no pending PAN pendcode", () => {
    expect(resolveNsdlOutcome({ ...base, apiSuccess: false }, false)).toBe("apiErrorRaisePendcode");
  });

  it("only shows the message on an API error when a PAN pendcode is already pending", () => {
    expect(resolveNsdlOutcome({ ...base, apiSuccess: false }, true)).toBe("apiErrorShowMessage");
  });
});
