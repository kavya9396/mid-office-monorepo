import { beforeEach, describe, expect, it } from "vitest";
import { setSessionBusinessType, setSessionUser } from "@insurance-poc/utils";
import {
  buildMmtGrievanceFetchRequest,
  buildMmtGrievanceSaveRequest,
  isGrievanceApiFailure,
  mapMmtGrievanceFetchPayload,
  readGrievanceApiMessage,
} from "./mmtGrievanceService";

const grievanceRow = {
  userName: "",
  fupCode: "F1",
  profile: "Medical",
  grievanceRemarks: "",
  tpaRemark: "  tpa note ",
  raisedDate: "",
  updatedDate: "",
  raisedBy: "",
  updatedBy: "",
};

describe("MMT grievance - fetch payload", () => {
  it("maps grievance history and open grievances", () => {
    const tables = mapMmtGrievanceFetchPayload({
      data: {
        grievanceHistory: [{ raisedBy: "Asha", fupCode: "F1", profile: "Medical", userRemarks: "r", raisedDate: "2026-08-14T11:08:00" }],
        openGrievances: [{ raisedRole: "UW", fupCode: "F2" }],
      },
    });
    expect(tables.grievanceHistory).toHaveLength(1);
    expect(tables.grievanceHistory[0]).toMatchObject({
      userName: "Asha",
      fupCode: "F1",
      grievanceRemarks: "r",
      raisedDate: "14 Aug 2026, 11:08:00 am",
    });
    expect(tables.openGrievances[0].userName).toBe("UW");
  });

  it("shows a dash for a missing date or updater", () => {
    const [row] = mapMmtGrievanceFetchPayload({ grievanceHistory: [{ fupCode: "F1" }] }).grievanceHistory;
    expect(row.raisedDate).toBe("-");
    expect(row.updatedDate).toBe("-");
    expect(row.updatedBy).toBe("-");
  });

  it("returns empty tables for an unusable payload", () => {
    expect(mapMmtGrievanceFetchPayload(null)).toEqual({ grievanceHistory: [], openGrievances: [] });
  });

  it("throws the API message when the status is FAILURE", () => {
    expect(() => mapMmtGrievanceFetchPayload({ status: "failure", message: "No data" })).toThrow("No data");
  });

  it("throws a default message when a failure carries none", () => {
    expect(() => mapMmtGrievanceFetchPayload({ status: "FAILURE" })).toThrow("Unable to fetch grievances.");
  });
});

describe("MMT grievance - API response helpers", () => {
  it("detects a failure status ignoring case", () => {
    expect(isGrievanceApiFailure({ status: "Failure" })).toBe(true);
    expect(isGrievanceApiFailure({ status: "SUCCESS" })).toBe(false);
    expect(isGrievanceApiFailure(null)).toBe(false);
  });

  it("reads the API message with a default", () => {
    expect(readGrievanceApiMessage({ message: "Boom" })).toBe("Boom");
    expect(readGrievanceApiMessage({})).toBe("Request failed.");
    expect(readGrievanceApiMessage(null)).toBe("Request failed.");
  });
});

describe("MMT grievance - requests", () => {
  beforeEach(() => sessionStorage.clear());

  it("sends lob R for a Retail session", () => {
    setSessionBusinessType("RETAIL");
    expect(buildMmtGrievanceFetchRequest({ applicationNo: "APP-1", partyId: "P-1", lifeNumber: "1" })).toEqual({
      applicationNo: "APP-1",
      lob: "R",
      lifeNumber: "1",
      partyFilterComplete: true,
      partyId: "P-1",
    });
  });

  it("sends lob G for a Group session and omits a blank party id", () => {
    setSessionBusinessType("GROUP");
    const request = buildMmtGrievanceFetchRequest({ applicationNo: "APP-1" });
    expect(request.lob).toBe("G");
    expect(request.lifeNumber).toBe("");
    expect(request.partyId).toBeUndefined();
  });

  it("builds the save request with the trimmed TPA remark", () => {
    setSessionUser({ username: "UW001", displayName: "Test", roles: [] } as never);
    const request = buildMmtGrievanceSaveRequest({ applicationNo: "APP-1", partyId: "P-1" }, [grievanceRow]);
    expect(request.userId).toBe("UW001");
    expect(request.userRole).toBe("MMT");
    expect(request.transactionId).toBeNull();
    expect(request.grievances).toEqual([{ fupCode: "F1", profile: "Medical", userRemarks: "tpa note" }]);
  });
});
