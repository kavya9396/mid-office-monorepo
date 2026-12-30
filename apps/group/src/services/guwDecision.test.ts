import { beforeEach, describe, expect, it } from "vitest";
import { setMasterData } from "@insurance-poc/utils";
import {
  readGuwReferralOptions,
  buildGuwCounterSignParallelDecisionRequest,
  buildGuwReferralParallelDecisionRequests,
  buildGuwUwDecisionMappingRequest,
  buildGuwUwDecisionProducts,
  buildGuwUwDecisionRequest,
  buildGuwUwReferralRequests,
  GUW_LOB,
  hasGuwDecisionProducts,
  mapGuwDecisionCodeOptions,
  mapGuwUwDecision,
  mapGuwUwDecisions,
  type GuwDecisionFormInput,
} from "./drsService";

function form(overrides: Partial<GuwDecisionFormInput> = {}): GuwDecisionFormInput {
  return {
    applicationNo: "APP-1",
    partyId: "P-1",
    roleType: "GUW_TASK",
    screenType: "GUW",
    userId: "UW001",
    createdBy: "UW001",
    taskId: "T-1",
    instanceId: "I-1",
    decision: "STD",
    uwRemarks: "ok",
    reasons: [],
    holdReason: "",
    postponePeriod: "",
    reconsiderPossible: "",
    reconsiderAfter: "",
    reconsiderReqType: "",
    reconsiderReqDetails: "",
    rows: [],
    ...overrides,
  };
}

const row = {
  productName: "Term Plan",
  productCode: "TP1",
  isRider: false,
  productType: "BASE",
  type: "Base",
  bstdCode: " BS1 ",
  sa: "â‚¹50,00,000",
  changedSa: "-",
  pt: "30",
  changedPt: "",
  loadingClass: "",
  loadingReason: " Smoker ",
};

describe("GUW - uw-decision request", () => {
  beforeEach(() => sessionStorage.clear());

  it("sends only the base fields for a Standard decision", () => {
    const req = buildGuwUwDecisionRequest(form());
    expect(req).toMatchObject({
      applicationNo: "APP-1",
      partyId: "P-1",
      lob: GUW_LOB,
      level: "member",
      decision: "STD",
      decisionCode: "STD",
      taskId: "T-1",
      instanceId: "I-1",
    });
    expect(req.products).toBeUndefined();
    expect(req.reasons).toBeUndefined();
  });

  it("uses the GROUP line of business code R", () => {
    expect(GUW_LOB).toBe("G");
  });

  it("prefers the picked Decision Code over the decision", () => {
    expect(buildGuwUwDecisionRequest(form({ decisionCode: "STD_01" })).decisionCode).toBe("STD_01");
  });

  it("sends reasons and products for Borderline Standard", () => {
    const req = buildGuwUwDecisionRequest(form({ decision: "BOR_STD", reasons: ["R1"], rows: [row] }));
    expect(req.reasons).toEqual(["R1"]);
    expect(req.products).toHaveLength(1);
  });

  it("sends the reconsideration fields for Reject when reconsideration is allowed", () => {
    const req = buildGuwUwDecisionRequest(
      form({
        decision: "REJ",
        reasons: ["R1"],
        reconsiderPossible: "Yes",
        reconsiderAfter: "30",
        reconsiderReqType: "Medical",
        reconsiderReqDetails: "ECG",
      }),
    );
    expect(req).toMatchObject({
      recAllowed: "Yes",
      reconsiderAfter: "30",
      requirementType: "Medical",
      requirementDetails: "ECG",
    });
  });

  it("omits reconsiderAfter and requirementType when reconsideration is not allowed", () => {
    const req = buildGuwUwDecisionRequest(form({ decision: "DC", reconsiderPossible: "No" }));
    expect(req.recAllowed).toBe("No");
    expect(req.reconsiderAfter).toBeUndefined();
    expect(req.requirementType).toBeUndefined();
  });

  it("sends the postpone period only for Postpone", () => {
    expect(buildGuwUwDecisionRequest(form({ decision: "POSTP", postponePeriod: "6M" })).postponePeriod).toBe("6M");
    expect(buildGuwUwDecisionRequest(form({ decision: "REJ", postponePeriod: "6M" })).postponePeriod).toBeUndefined();
  });

  it("sends the hold reason as a text for Hold", () => {
    expect(buildGuwUwDecisionRequest(form({ decision: "HOLD", holdReason: "Awaiting docs" })).reasons).toBe(
      "Awaiting docs",
    );
  });

  it("adds the Counter Sign fields when an approver is part of the submit", () => {
    const req = buildGuwUwDecisionRequest(
      form({ decision: "APPROVER", approver: { reason: "R", referTo: "HOD", assignedTo: "Asha" } }),
    );
    expect(req).toMatchObject({ reason: "R", referTo: "HOD", assignedTo: "Asha" });
  });

  it("falls back to createdBy for the user id", () => {
    expect(buildGuwUwDecisionRequest(form({ userId: "" })).userId).toBe("UW001");
  });
});

describe("GUW - decision products", () => {
  it("maps a decision row to a product line with cleaned amounts", () => {
    const [product] = buildGuwUwDecisionProducts("APP-1", "P-1", "UW001", [row]);
    expect(product).toMatchObject({
      productLineId: 1,
      applicationNumber: "APP-1",
      lineType: "BASE",
      deciType: "Base",
      bstdCode: "BS1",
      sa: "5000000",
      changedSa: null,
      pt: "30",
      changedPt: null,
      loadingClass: null,
      loadingReason: "Smoker",
      createdBy: "UW001",
      updatedBy: "UW001",
    });
  });

  it("numbers product lines from 1", () => {
    const products = buildGuwUwDecisionProducts("A", "P", "U", [row, row, row]);
    expect(products.map((p) => p.productLineId)).toEqual([1, 2, 3]);
  });

  it.each([
    ["BOR_STD", true],
    ["CO", true],
    ["EP", true],
    ["STD", false],
    ["REJ", false],
  ])("hasGuwDecisionProducts(%s) is %s", (decision, expected) => {
    expect(hasGuwDecisionProducts(decision)).toBe(expected);
  });
});

describe("GUW - Raise Referral and Counter Sign", () => {
  const base = { applicationNo: "APP-1", partyId: "P-1", screenType: "GUW", userId: "UW001", taskId: "T-1", instanceId: "I-1" };

  // The opinion rows are recognised by the master GUW_REF_TO codes, not by a hard-coded code
  beforeEach(() => {
    sessionStorage.clear();
    const entry = (code: string, value: string) => ({ code, description: value, value, isActive: "Y", type: "GUW_REF_TO" });
    setMasterData({
      data: { misc: [entry("REF_HOD", "HOD Opinion"), entry("REF_SRUW", "SR UW Opinion"), entry("RFE_IT", "IT")] },
      unknownTypes: [],
    });
  });

  it("builds one uw-decision request per referral row", () => {
    const requests = buildGuwUwReferralRequests(
      { applicationNo: "APP-1", partyId: "P-1", roleType: "GUW_TASK", screenType: "GUW", createdBy: "UW001", taskId: "T-1" },
      [
        { target: "REF_HOD", reason: "Big SA", remarks: " check ", assignedTo: "Asha" },
        { target: "REF_IT", reason: "Tech", remarks: "x", assignedTo: "  " },
      ],
    );
    expect(requests).toHaveLength(2);
    expect(requests[0]).toMatchObject({ decision: "REFERRAL", referTo: "REF_HOD", uwRemarks: "check", assignedTo: "Asha" });
    expect(requests[1].assignedTo).toBeUndefined();
  });

  it("sends the GUW_REF_TO master code as referValue (IT -> RFE_IT, HOD Opinion -> REF_HOD)", () => {
    const options = readGuwReferralOptions();
    const codeOf = (label: string) => options.find((o) => o.label === label)?.value ?? "";
    expect(codeOf("IT")).toBe("RFE_IT");
    expect(codeOf("HOD Opinion")).toBe("REF_HOD");
    const requests = buildGuwReferralParallelDecisionRequests(base, [
      { target: codeOf("IT"), label: "IT", reason: "R", remarks: "", assignedTo: "" },
      { target: codeOf("HOD Opinion"), label: "HOD Opinion", reason: "R", remarks: "", assignedTo: "" },
    ]);
    expect(requests.map((r) => r.parallelDecision[0].referTo.referValue)).toEqual(["REF_HOD", "RFE_IT"]);
  });

  it("sends a HOD opinion referral as OPINION", () => {
    const requests = buildGuwReferralParallelDecisionRequests(base, [
      { target: "REF_HOD", label: "HOD Opinion", reason: "R", remarks: "m", assignedTo: "Asha", assignedToNtid: "N1" },
    ]);
    expect(requests).toHaveLength(1);
    expect(requests[0].action).toBe("OPINION");
    expect(requests[0].parallelDecision[0].assignedTo).toEqual({ name: "Asha", description: "Asha", value: "N1" });
  });

  it("splits opinion rows and plain referrals into two requests", () => {
    const requests = buildGuwReferralParallelDecisionRequests(base, [
      { target: "REF_HOD", label: "HOD", reason: "R", remarks: "", assignedTo: "" },
      { target: "REF_IT", label: "IT", reason: "R", remarks: "", assignedTo: "" },
    ]);
    expect(requests.map((r) => r.action)).toEqual(["OPINION", "RAISE_REFERRAL"]);
  });

  it("returns no request when no rows are selected", () => {
    expect(buildGuwReferralParallelDecisionRequests(base, [])).toEqual([]);
  });

  it("always sends an empty decision and a single-space remarks when none provided", () => {
    const [request] = buildGuwReferralParallelDecisionRequests(base, [
      { target: "REF_IT", label: "IT", reason: "R", remarks: "", assignedTo: "" },
    ]);
    expect(request.decision).toBe("");
    expect(request.remarks).toBe(" ");
    expect(request.lob).toBe("G");
  });

  it("passes main popup remarks into the request remarks key", () => {
    const [request] = buildGuwReferralParallelDecisionRequests({ ...base, remarks: "Main referral note" }, [
      { target: "REF_IT", label: "IT", reason: "R", remarks: "", assignedTo: "" },
    ]);
    expect(request.remarks).toBe("Main referral note");
  });

  it("builds a COUNTER_SIGN request", () => {
    const request = buildGuwCounterSignParallelDecisionRequest(base, {
      reason: "Over limit",
      referTo: "HOD",
      assignedTo: "Asha",
      assignedToNtid: "N1",
      remarks: " ok ",
    });
    expect(request.action).toBe("COUNTER_SIGN");
    expect(request.parallelDecision[0].referTo.remarks).toBe("ok");
  });
});

describe("GUW - Decision Code master", () => {
  it.each([
    ["STD", "STD"],
    ["REJ", "REJECT"],
    ["DC", "DEC"],
    ["POSTP", "POST"],
    ["CO", "COFF"],
    ["EP", "XRT"],
  ])("maps the %s decision to decisionTypeCode %s", (decision, code) => {
    expect(buildGuwUwDecisionMappingRequest(decision, "NMR")?.uwDecisionMapping.decisionTypeCode).toBe(code);
  });

  it("returns null for a decision with no Decision Code list", () => {
    expect(buildGuwUwDecisionMappingRequest("HOLD", "NMR")).toBeNull();
  });

  it("returns null when the case type is blank", () => {
    expect(buildGuwUwDecisionMappingRequest("STD", "  ")).toBeNull();
  });

  it("lists only active rows ordered by displayOrder", () => {
    const options = mapGuwDecisionCodeOptions({
      data: {
        uw_decision_mapping: [
          { decisionTypeCode: "T", decisionCode: "B", decisionDescriptionCode: "Second", isActive: "Y", displayOrder: 2 },
          { decisionTypeCode: "T", decisionCode: "A", decisionDescriptionCode: "First", isActive: "Y", displayOrder: 1 },
          { decisionCode: "C", decisionDescriptionCode: "Off", isActive: "N", displayOrder: 0 },
          { decisionCode: "", isActive: "Y", displayOrder: 0 },
        ],
      },
    });
    expect(options).toEqual([
      { value: "A", label: "A - First", decisionTypeCode: "T" },
      { value: "B", label: "B - Second", decisionTypeCode: "T" },
    ]);
  });

  it("returns an empty list for an unexpected payload", () => {
    expect(mapGuwDecisionCodeOptions(null)).toEqual([]);
    expect(mapGuwDecisionCodeOptions({ data: {} })).toEqual([]);
  });
});

describe("GUW - saved decision response", () => {
  it("reads a bare or wrapped decision", () => {
    expect(mapGuwUwDecision({ uwDecisionId: "1", decision: "STD" }).decision).toBe("STD");
    expect(mapGuwUwDecision({ data: { uwDecisionId: "2" } }).uwDecisionId).toBe("2");
  });

  it("throws when the response is not an object", () => {
    expect(() => mapGuwUwDecision(null)).toThrow("not in the expected format");
  });

  it("reads a list of saved decisions", () => {
    expect(mapGuwUwDecisions({ data: [{ uwDecisionId: "1" }, { uwDecisionId: "2" }] })).toHaveLength(2);
  });
});
