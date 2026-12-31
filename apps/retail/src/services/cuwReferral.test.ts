import { beforeEach, describe, expect, it } from "vitest";
import {
  assigneeRoleForReferTo,
  clearAllValidatedRows,
  deriveCaseUwDecision,
  findPendingValidationMessage,
  HOD_CONFIG,
  isReferralRoleType,
  loadValidatedRowIds,
  mapCuwMembers,
  mapReferralDecisionHistory,
  mapUsersByRole,
  markRowValidated,
  readCounterSignFlag,
  readReferralDecisionOptions,
  referralConfigForRoleType,
  referralDecisionTone,
  SR_UW_CONFIG,
} from "./drsService";

describe("HOD / Sr UW - referral roles", () => {
  it.each([
    ["HOD", "HOD"],
    ["hod_task", "HOD"],
    [" SR_UW ", "SR_UW"],
    ["SR_UW_TASK", "SR_UW"],
  ])("resolves %s to the %s role", (roleType, role) => {
    expect(referralConfigForRoleType(roleType)?.role).toBe(role);
  });

  it("returns null for a non referral role", () => {
    expect(referralConfigForRoleType("CUW_TASK")).toBeNull();
    expect(isReferralRoleType("CUW_TASK")).toBe(false);
    expect(isReferralRoleType("HOD_TASK")).toBe(true);
  });

  it("falls back to the static decision options when the master is empty", () => {
    sessionStorage.clear();
    expect(readReferralDecisionOptions(HOD_CONFIG).map((o) => o.label)).toEqual([
      "Agree",
      "Disagree",
      "Refer to HO CMO",
      "Refer back to last UW",
      "Refer to IT",
    ]);
  });

  it("offers Refer to HOD only to Sr UW", () => {
    const hod = readReferralDecisionOptions(HOD_CONFIG).map((o) => o.label);
    const sr = readReferralDecisionOptions(SR_UW_CONFIG).map((o) => o.label);
    expect(hod).not.toContain("Refer to HOD");
    expect(sr).toContain("Refer to HOD");
  });


  it("limits the options to Agree / Disagree / Refer to IT when counterSign is Y", () => {
    sessionStorage.clear();
    const labels = (config: typeof HOD_CONFIG) => readReferralDecisionOptions(config, true).map((o) => o.label);
    expect(labels(HOD_CONFIG)).toEqual(["Agree", "Disagree", "Refer to IT"]);
    expect(labels(SR_UW_CONFIG)).toEqual(["Agree", "Disagree", "Refer to IT"]);
  });

  it("limits the options to Refer to IT / HO CMO / back to last UW when counterSign is not Y", () => {
    sessionStorage.clear();
    const labels = (config: typeof HOD_CONFIG) => readReferralDecisionOptions(config, false).map((o) => o.label);
    expect(labels(HOD_CONFIG)).toEqual(["Refer to HO CMO", "Refer back to last UW", "Refer to IT"]);
    expect(labels(SR_UW_CONFIG)).toEqual(["Refer to HO CMO", "Refer back to last UW", "Refer to IT"]);
  });

  it.each([
    [{ counterSign: "Y" }, true],
    [{ data: { counterSign: "y" } }, true],
    [{ data: { responseData: { counterSign: "Y" } } }, true],
    [{ data: [{ counterSign: "Y" }] }, true],
    [{ counterSign: "N" }, false],
    [{ data: {} }, false],
    [undefined, false],
  ])("reads the counterSign flag of %j as %s", (payload, expected) => {
    expect(readCounterSignFlag(payload)).toBe(expected);
  });
});

describe("HOD / Sr UW - decision history and tone", () => {
  it("maps a decision history list", () => {
    const rows = mapReferralDecisionHistory({
      data: [{ userName: "Asha", roleType: "HOD", decision: "Agree", uwRemarks: "fine" }],
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ userName: "Asha", userRole: "HOD", firstUwDecision: "Agree", firstUwRemarks: "fine" });
  });

  it("shows a blank date as a dash", () => {
    const [row] = mapReferralDecisionHistory({ data: [{ userName: "Asha" }] });
    expect(row.date).toBe("-");
  });

  it("accepts a single decision object", () => {
    expect(mapReferralDecisionHistory({ data: { createdBy: "UW1", decision: "STD" } })).toHaveLength(1);
  });

  it("returns an empty list for an unusable payload", () => {
    expect(mapReferralDecisionHistory(null)).toEqual([]);
  });

  it.each([
    ["Non-STP", "decline"],
    ["Declined", "decline"],
    ["Standard", "standard"],
    ["Approved", "standard"],
    ["Refer to HOD", "refer"],
    ["Something else", "default"],
  ])("shows %s with the %s tone", (decision, tone) => {
    expect(referralDecisionTone(decision)).toBe(tone);
  });
});

describe("CUW - assignee users", () => {
  it.each([
    ["HOD", "HOD"],
    ["ref hod", "HOD"],
    ["Sr UW", "SRUW"],
    ["sr_uw", "SRUW"],
    ["Senior UW", "SRUW"],
    ["Something", ""],
  ])("lists users of role %s -> %s", (referTo, role) => {
    expect(assigneeRoleForReferTo(referTo)).toBe(role);
  });

  it("maps users with full name and ntid", () => {
    expect(mapUsersByRole({ data: { users: [{ fullName: "Asha Rao", ntid: "N1" }, { ntid: "N2" }] } })).toEqual([
      { value: "Asha Rao", label: "Asha Rao", ntid: "N1" },
    ]);
  });

  it("returns an empty list for an unusable payload", () => {
    expect(mapUsersByRole(null)).toEqual([]);
    expect(mapUsersByRole({ data: {} })).toEqual([]);
  });
});

describe("CUW - member selection", () => {
  it("maps members from rowDetails id 0", () => {
    const members = mapCuwMembers({
      data: {
        membersDetails: [
          {
            rowDetails: [
              {
                id: 0,
                fields: [
                  { name: "Member", value: "Life Assured 1" },
                  { name: "Name", value: "Ravi Kumar" },
                  { name: "Age", value: "31" },
                  { name: "Gender", value: "Male" },
                ],
              },
            ],
          },
        ],
      },
    });
    expect(members).toHaveLength(1);
    expect(members[0].name).toBe("Ravi Kumar");
    expect(members[0].memberId).toBe("Life Assured 1");
    expect(members[0].demographics).toBe("31 yrs / Male");
  });

  it("sorts Life Assured members before Proposer", () => {
    const members = mapCuwMembers({
      data: {
        membersDetails: [
          {
            memberType: "proposer",
            rowDetails: [
              {
                id: 0,
                fields: [
                  { name: "Member", value: "Proposer" },
                  { name: "Name", value: "Navya Naveli" },
                ],
              },
            ],
          },
          {
            memberType: "lifeassured1",
            rowDetails: [
              {
                id: 0,
                fields: [
                  { name: "Member", value: "Life Assured 1" },
                  { name: "Name", value: "Shanti Kumari" },
                ],
              },
            ],
          },
        ],
      },
    });
    expect(members.map((m) => m.name)).toEqual(["Shanti Kumari", "Navya Naveli"]);
  });

  it("returns no members for an empty payload", () => {
    expect(mapCuwMembers(null)).toEqual([]);
    expect(mapCuwMembers({ data: {} })).toEqual([]);
  });
});

describe("CUW - Case UW Decision derived from member decisions", () => {
  const m = (...codes: string[]) => codes.map((decisionCode, i) => ({ memberId: `LA${i + 1}`, decisionCode }));

  it("returns an empty decision for no members", async () => {
    expect(await deriveCaseUwDecision([])).toBe("");
  });

  it("returns an empty decision while a member is undecided", async () => {
    expect(await deriveCaseUwDecision(m("STD", ""))).toBe("");
  });

  it("returns the decision of a single member", async () => {
    expect(await deriveCaseUwDecision(m("STD"))).toBe("STD");
    expect(await deriveCaseUwDecision(m("CO"))).toBe("CO");
  });

  it.each([
    [["STD", "STD"], "STD"],
    [["STD", "BOR_STD"], "BOR_STD"],
    [["STD", "REJ"], "REJ"],
    [["STD", "CO"], "CO"],
    [["STD", "EP"], "EP"],
    [["REJ", "STD"], "REJ"],
    [["DC", "CO"], "REJ"],
    [["CO", "EP"], "EP"],
    [["EP", "BOR_STD"], "EP"],
    [["BOR_STD", "CO"], "CO"],
  ])("combines %j into %s", async (codes, expected) => {
    expect(await deriveCaseUwDecision(m(...codes))).toBe(expected);
  });

  it("folds three members from left to right", async () => {
    expect(await deriveCaseUwDecision(m("STD", "STD", "REJ"))).toBe("REJ");
    expect(await deriveCaseUwDecision(m("STD", "BOR_STD", "CO"))).toBe("CO");
  });

  it("cannot derive a decision the grid does not cover", async () => {
    expect(await deriveCaseUwDecision(m("STD", "HOLD"))).toBe("");
  });
});

describe("CUW - Claim Audit / Special Remarks validation", () => {
  beforeEach(() => sessionStorage.clear());

  it("starts with no validated rows", () => {
    expect(loadValidatedRowIds("APP-1", "claimAudit")).toEqual([]);
  });

  it("records a validated row once", () => {
    markRowValidated("APP-1", "claimAudit", "r1");
    expect(markRowValidated("APP-1", "claimAudit", "r1")).toEqual(["r1"]);
    expect(loadValidatedRowIds("APP-1", "claimAudit")).toEqual(["r1"]);
  });

  it("keeps sections separate", () => {
    markRowValidated("APP-1", "claimAudit", "r1");
    expect(loadValidatedRowIds("APP-1", "specialRemarks")).toEqual([]);
  });

  it("asks to validate Claim Audit records before submitting", () => {
    expect(findPendingValidationMessage("APP-1", { claimAuditRowIds: ["r1"], specialRemarksRowIds: [] })).toBe(
      "Please validate all Claim Audit records before submitting",
    );
  });

  it("asks to validate Special Remarks records before submitting", () => {
    markRowValidated("APP-1", "claimAudit", "r1");
    expect(findPendingValidationMessage("APP-1", { claimAuditRowIds: ["r1"], specialRemarksRowIds: ["s1"] })).toBe(
      "Please validate all Special Remarks records before submitting",
    );
  });

  it("allows submit once every row is validated", () => {
    markRowValidated("APP-1", "claimAudit", "r1");
    markRowValidated("APP-1", "specialRemarks", "s1");
    expect(findPendingValidationMessage("APP-1", { claimAuditRowIds: ["r1"], specialRemarksRowIds: ["s1"] })).toBeNull();
  });

  it("allows submit when nothing needs validation", () => {
    expect(findPendingValidationMessage("APP-1", undefined)).toBeNull();
    expect(findPendingValidationMessage("APP-1", { claimAuditRowIds: [], specialRemarksRowIds: [] })).toBeNull();
  });

  it("clears every held validation", () => {
    markRowValidated("APP-1", "claimAudit", "r1");
    markRowValidated("APP-2", "specialRemarks", "s1");
    clearAllValidatedRows();
    expect(loadValidatedRowIds("APP-1", "claimAudit")).toEqual([]);
    expect(loadValidatedRowIds("APP-2", "specialRemarks")).toEqual([]);
  });
});
