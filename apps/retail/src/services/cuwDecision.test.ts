import { beforeEach, describe, expect, it } from "vitest";
import { setMasterData } from "@insurance-poc/utils";
import {
  buildCuwCounterSignParallelDecisionRequest,
  buildCuwReferralParallelDecisionRequests,
  buildCuwUwDecisionMappingRequest,
  buildCuwUwDecisionProducts,
  buildCuwUwDecisionRequest,
  buildCuwUwReferralRequests,
  CUW_LOB,
  hasCuwDecisionProducts,
  mapCuwDecisionCodeOptions,
  mapCuwUwDecision,
  mapCuwUwDecisions,
  type CuwDecisionFormInput,
} from "./drsService";

function form(overrides: Partial<CuwDecisionFormInput> = {}): CuwDecisionFormInput {
  return {
    applicationNo: "APP-1",
    partyId: "P-1",
    roleType: "CUW_TASK",
    screenType: "CUW",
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
  sa: "₹50,00,000",
  changedSa: "-",
  pt: "30",
  changedPt: "",
  loadingClass: "",
  loadingReason: " Smoker ",
};

describe("CUW - uw-decision request", () => {
  beforeEach(() => sessionStorage.clear());

  it("sends only the base fields for a Standard decision", () => {
    const req = buildCuwUwDecisionRequest(form());
    expect(req).toMatchObject({
      applicationNo: "APP-1",
      partyId: "P-1",
      lob: CUW_LOB,
      level: "member",
      decision: "STD",
      decisionCode: "STD",
      taskId: "T-1",
      instanceId: "I-1",
    });
    expect(req.products).toBeUndefined();
    expect(req.reasons).toBeUndefined();
  });

  it("uses the Retail line of business code R", () => {
    expect(CUW_LOB).toBe("R");
  });

  it("prefers the picked Decision Code over the decision", () => {
    expect(buildCuwUwDecisionRequest(form({ decisionCode: "STD_01" })).decisionCode).toBe("STD_01");
  });

  it("sends reasons and products for Borderline Standard", () => {
    const req = buildCuwUwDecisionRequest(form({ decision: "BOR_STD", reasons: ["R1"], rows: [row] }));
    expect(req.reasons).toEqual(["R1"]);
    expect(req.products).toHaveLength(1);
  });

  it("sends the reconsideration fields for Reject when reconsideration is allowed", () => {
    const req = buildCuwUwDecisionRequest(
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
    const req = buildCuwUwDecisionRequest(form({ decision: "DC", reconsiderPossible: "No" }));
    expect(req.recAllowed).toBe("No");
    expect(req.reconsiderAfter).toBeUndefined();
    expect(req.requirementType).toBeUndefined();
  });

  it("sends the postpone period only for Postpone", () => {
    expect(buildCuwUwDecisionRequest(form({ decision: "POSTP", postponePeriod: "6M" })).postponePeriod).toBe("6M");
    expect(buildCuwUwDecisionRequest(form({ decision: "REJ", postponePeriod: "6M" })).postponePeriod).toBeUndefined();
  });

  it("sends the hold reason as a text for Hold", () => {
    expect(buildCuwUwDecisionRequest(form({ decision: "HOLD", holdReason: "Awaiting docs" })).reasons).toBe(
      "Awaiting docs",
    );
  });

  it("adds the Counter Sign fields when an approver is part of the submit", () => {
    const req = buildCuwUwDecisionRequest(
      form({ decision: "APPROVER", approver: { reason: "R", referTo: "HOD", assignedTo: "Asha" } }),
    );
    expect(req).toMatchObject({ reason: "R", referTo: "HOD", assignedTo: "Asha" });
  });

  it("falls back to createdBy for the user id", () => {
    expect(buildCuwUwDecisionRequest(form({ userId: "" })).userId).toBe("UW001");
  });
});

describe("CUW - decision products", () => {
  it("maps a decision row to a product line with cleaned amounts", () => {
    const [product] = buildCuwUwDecisionProducts("APP-1", "P-1", "UW001", [row]);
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
    const products = buildCuwUwDecisionProducts("A", "P", "U", [row, row, row]);
    expect(products.map((p) => p.productLineId)).toEqual([1, 2, 3]);
  });

  it.each([
    ["BOR_STD", true],
    ["CO", true],
    ["EP", true],
    ["STD", false],
    ["REJ", false],
  ])("hasCuwDecisionProducts(%s) is %s", (decision, expected) => {
    expect(hasCuwDecisionProducts(decision)).toBe(expected);
  });
});

describe("CUW - Raise Referral and Counter Sign", () => {
  const base = { applicationNo: "APP-1", partyId: "P-1", screenType: "CUW", userId: "UW001", taskId: "T-1", instanceId: "I-1" };

  // The opinion rows are recognised by the master CUW_REF_TO codes, not by a hard-coded code
  beforeEach(() => {
    sessionStorage.clear();
    const entry = (code: string, value: string) => ({ code, description: value, value, isActive: "Y", type: "CUW_REF_TO" });
    setMasterData({
      data: { misc: [entry("REF_HOD", "HOD Opinion"), entry("REF_SRUW", "SR UW Opinion"), entry("RFE_IT", "IT")] },
      unknownTypes: [],
    });
  });

  it("builds one uw-decision request per referral row", () => {
    const requests = buildCuwUwReferralRequests(
      { applicationNo: "APP-1", partyId: "P-1", roleType: "CUW_TASK", screenType: "CUW", createdBy: "UW001", taskId: "T-1" },
      [
        { target: "REF_HOD", reason: "Big SA", remarks: " check ", assignedTo: "Asha" },
        { target: "REF_IT", reason: "Tech", remarks: "x", assignedTo: "  " },
      ],
    );
    expect(requests).toHaveLength(2);
    expect(requests[0]).toMatchObject({ decision: "REFERRAL", referTo: "REF_HOD", uwRemarks: "check", assignedTo: "Asha" });
    expect(requests[1].assignedTo).toBeUndefined();
  });

  it("sends a HOD opinion referral as OPINION", () => {
    const requests = buildCuwReferralParallelDecisionRequests(base, [
      { target: "REF_HOD", label: "HOD Opinion", reason: "R", remarks: "m", assignedTo: "Asha", assignedToNtid: "N1" },
    ]);
    expect(requests).toHaveLength(1);
    expect(requests[0].action).toBe("OPINION");
    expect(requests[0].parallelDecision[0].assignedTo).toEqual({ name: "Asha", description: "Asha", value: "N1" });
  });

  it("splits opinion rows and plain referrals into two requests", () => {
    const requests = buildCuwReferralParallelDecisionRequests(base, [
      { target: "REF_HOD", label: "HOD", reason: "R", remarks: "", assignedTo: "" },
      { target: "REF_IT", label: "IT", reason: "R", remarks: "", assignedTo: "" },
    ]);
    expect(requests.map((r) => r.action)).toEqual(["OPINION", "RAISE_REFERRAL"]);
  });

  it("returns no request when no rows are selected", () => {
    expect(buildCuwReferralParallelDecisionRequests(base, [])).toEqual([]);
  });

  it("always sends an empty decision and a single-space remarks when none provided", () => {
    const [request] = buildCuwReferralParallelDecisionRequests(base, [
      { target: "REF_IT", label: "IT", reason: "R", remarks: "", assignedTo: "" },
    ]);
    expect(request.decision).toBe("");
    expect(request.remarks).toBe(" ");
    expect(request.lob).toBe("R");
  });

  it("passes main popup remarks into the request remarks key", () => {
    const [request] = buildCuwReferralParallelDecisionRequests({ ...base, remarks: "Main referral note" }, [
      { target: "REF_IT", label: "IT", reason: "R", remarks: "", assignedTo: "" },
    ]);
    expect(request.remarks).toBe("Main referral note");
  });

  it("builds a COUNTER_SIGN request", () => {
    const request = buildCuwCounterSignParallelDecisionRequest(base, {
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

describe("CUW - Decision Code master", () => {
  it.each([
    ["STD", "STD"],
    ["REJ", "REJECT"],
    ["DC", "DEC"],
    ["POSTP", "POST"],
    ["CO", "COFF"],
    ["EP", "XRT"],
  ])("maps the %s decision to decisionTypeCode %s", (decision, code) => {
    expect(buildCuwUwDecisionMappingRequest(decision, "NMR")?.uwDecisionMapping.decisionTypeCode).toBe(code);
  });

  it("returns null for a decision with no Decision Code list", () => {
    expect(buildCuwUwDecisionMappingRequest("HOLD", "NMR")).toBeNull();
  });

  it("returns null when the case type is blank", () => {
    expect(buildCuwUwDecisionMappingRequest("STD", "  ")).toBeNull();
  });

  it("lists only active rows ordered by displayOrder", () => {
    const options = mapCuwDecisionCodeOptions({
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
    expect(mapCuwDecisionCodeOptions(null)).toEqual([]);
    expect(mapCuwDecisionCodeOptions({ data: {} })).toEqual([]);
  });
});

describe("CUW - saved decision response", () => {
  it("reads a bare or wrapped decision", () => {
    expect(mapCuwUwDecision({ uwDecisionId: "1", decision: "STD" }).decision).toBe("STD");
    expect(mapCuwUwDecision({ data: { uwDecisionId: "2" } }).uwDecisionId).toBe("2");
  });

  it("throws when the response is not an object", () => {
    expect(() => mapCuwUwDecision(null)).toThrow("not in the expected format");
  });

  it("reads a list of saved decisions", () => {
    expect(mapCuwUwDecisions({ data: [{ uwDecisionId: "1" }, { uwDecisionId: "2" }] })).toHaveLength(2);
  });
});
