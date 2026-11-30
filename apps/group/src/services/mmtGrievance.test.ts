import { beforeEach, describe, expect, it } from "vitest";
import { setSessionBusinessType, setSessionUser } from "@insurance-poc/utils";
import {
  buildMmtGrievanceFetchRequest,
  buildMmtGrievanceSaveRequest,
  isGrievanceApiFailure,
  mapMmtDrsShell,
  mapMmtGrievanceFetchPayload,
  mapRowDetails,
  readGrievanceApiMessage,
} from "./mmtGrievanceService";

const shellPayload = {
  data: {
    applicationNo: "APP-9",
    transactionId: "TX-1",
    membersDetails: [
      {
        rowDetails: [{ id: 0, fields: [{ name: "Name", value: " Ravi Kumar " }, { name: "App No.", value: "APP-9" }] }],
        subSections: [{ name: "applicantProfile", value: { partyId: "P-1", lifeNumber: "1" } }],
      },
    ],
    commonSection: [
      { name: "grievanceHistory", label: "Grievance Log", value: { columns: [{ label: "User" }, { label: "FUP" }] } },
    ],
  },
};

describe("MMT (Group) - DRS shell", () => {
  it("maps the applicant, application label and member context", () => {
    const shell = mapMmtDrsShell(shellPayload, "REQ-1");
    expect(shell?.applicantName).toBe("Ravi Kumar");
    expect(shell?.applicationNo).toBe("APP-9");
    expect(shell?.applicationLabel).toBe("App No. - APP-9");
    expect(shell?.memberContext).toEqual({
      applicationNo: "APP-9",
      partyId: "P-1",
      lifeNumber: "1",
      transactionId: "TX-1",
    });
  });

  it("uses the API column labels and falls back to the defaults", () => {
    const shell = mapMmtDrsShell(shellPayload, "REQ-1");
    expect(shell?.grievanceHistoryTitle).toBe("Grievance Log");
    expect(shell?.grievanceHistoryColumns[0].header).toBe("User");
    expect(shell?.grievanceHistoryColumns[2].header).not.toBe("");
    expect(shell?.tpaGrievanceTitle).toBe("TPA Grievance Details");
  });

  it("falls back to the requested application number", () => {
    const payload = { data: { membersDetails: [{ rowDetails: [{ id: 0, fields: [{ name: "Name", value: "A" }] }] }] } };
    expect(mapMmtDrsShell(payload, "REQ-1")?.applicationNo).toBe("REQ-1");
  });

  it("returns null when there is no member or no banner rows", () => {
    expect(mapMmtDrsShell({ data: { membersDetails: [] } }, "REQ-1")).toBeNull();
    expect(mapMmtDrsShell({ data: { membersDetails: [{ rowDetails: [] }] } }, "REQ-1")).toBeNull();
    expect(mapMmtDrsShell(null, "REQ-1")).toBeNull();
  });

  it("maps row details and gives a row without an id its position", () => {
    expect(mapRowDetails([{ fields: [{ name: "a", value: 1 }] }, { id: "x" }])).toEqual([
      { id: 0, fields: [{ name: "a", value: "1" }] },
      { id: "x", fields: [] },
    ]);
    expect(mapRowDetails("nope")).toEqual([]);
  });
});

describe("MMT (Group) - grievances", () => {
  beforeEach(() => sessionStorage.clear());

  it("maps grievance history and open grievances", () => {
    const tables = mapMmtGrievanceFetchPayload({
      data: {
        grievanceHistory: [{ raisedBy: "Asha", fupCode: "F1", userRemarks: "r", raisedDate: "2026-08-14T11:08:00" }],
        openGrievances: [{ raisedRole: "UW", fupCode: "F2" }],
      },
    });
    expect(tables.grievanceHistory[0]).toMatchObject({ userName: "Asha", raisedDate: "14 Aug 2026, 11:08:00 am" });
    expect(tables.openGrievances[0].userName).toBe("UW");
  });

  it("throws the API message on a FAILURE status", () => {
    expect(() => mapMmtGrievanceFetchPayload({ status: "FAILURE", message: "No data" })).toThrow("No data");
  });

  it("detects a failure and reads the message with a default", () => {
    expect(isGrievanceApiFailure({ status: "failure" })).toBe(true);
    expect(isGrievanceApiFailure({})).toBe(false);
    expect(readGrievanceApiMessage({})).toBe("Request failed.");
  });

  it("sends lob G for a Group session and lob R for a Retail one", () => {
    setSessionBusinessType("GROUP");
    expect(buildMmtGrievanceFetchRequest({ applicationNo: "A" }).lob).toBe("G");
    setSessionBusinessType("RETAIL");
    expect(buildMmtGrievanceFetchRequest({ applicationNo: "A" }).lob).toBe("R");
  });

  it("builds the save request with the trimmed TPA remark and the MMT role", () => {
    setSessionUser({ username: "UW002", displayName: "Test", roles: [] } as never);
    const request = buildMmtGrievanceSaveRequest({ applicationNo: "A", partyId: "P" }, [
      { userName: "", fupCode: "F1", profile: "Med", grievanceRemarks: "", tpaRemark: " note ", raisedDate: "", updatedDate: "", raisedBy: "", updatedBy: "" },
    ]);
    expect(request.userId).toBe("UW002");
    expect(request.userRole).toBe("MMT");
    expect(request.grievances).toEqual([{ fupCode: "F1", profile: "Med", userRemarks: "note" }]);
  });
});
