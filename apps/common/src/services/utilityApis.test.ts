import { configureStore } from "@reduxjs/toolkit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import dummyPayments from "../modules/caseMovementUtility/dummyPayments.json";
import dummyRoles from "../modules/caseReallocationUtility/dummyRoles.json";
import dummyCommentsType from "../modules/bulkCommentsUtility/dummyCommentsType.json";

const UTILITY_URL = "https://utility.test/utility";

const utilityMode = vi.hoisted(() => ({ useMock: true }));

vi.mock("@insurance-poc/utils", async () => {
  const actual = await vi.importActual<typeof import("@insurance-poc/utils")>(
    "@insurance-poc/utils",
  );
  return {
    ...actual,
    get useMock() {
      return utilityMode.useMock;
    },
  };
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function postedRequest(fetchMock: ReturnType<typeof vi.fn<typeof fetch>>): {
  url: string;
  method: string | undefined;
  body: Record<string, unknown>;
} {
  const call = fetchMock.mock.calls[0];
  if (!call) throw new Error("fetch was not called.");
  const input = call[0];
  const init = call[1];
  const rawBody = init?.body;
  if (typeof rawBody !== "string") throw new Error("Expected a JSON request body.");
  const parsed: unknown = JSON.parse(rawBody);
  if (!isRecord(parsed)) throw new Error("Expected a JSON object body.");
  return { url: typeof input === "string" ? input : String(input), method: init?.method, body: parsed };
}

function saveResponse(code: string, message: string, rows: Array<[string, string]>) {
  return {
    response: { responseCode: code, message },
    nameValue: rows.map(([name, value]) => ({ name, value })),
  };
}

async function loadApis() {
  vi.resetModules();
  const caseMovement = await import("./caseMovementApi");
  const bulkComments = await import("./bulkCommentsApi");
  const caseReallocation = await import("./caseReallocationApi");
  const fupCodeClosure = await import("./fupCodeClosureApi");
  const reinsurerDecision = await import("./reinsurerDecisionApi");
  const decisionUpdate = await import("./decisionUpdateApi");
  const master = await import("./masterApi");
  const store = configureStore({
    reducer: {
      [caseMovement.caseMovementApi.reducerPath]: caseMovement.caseMovementApi.reducer,
      [bulkComments.bulkCommentsApi.reducerPath]: bulkComments.bulkCommentsApi.reducer,
      [caseReallocation.caseReallocationApi.reducerPath]: caseReallocation.caseReallocationApi.reducer,
      [fupCodeClosure.fupCodeClosureApi.reducerPath]: fupCodeClosure.fupCodeClosureApi.reducer,
      [reinsurerDecision.reinsurerDecisionApi.reducerPath]: reinsurerDecision.reinsurerDecisionApi.reducer,
      [decisionUpdate.decisionUpdateApi.reducerPath]: decisionUpdate.decisionUpdateApi.reducer,
      [master.masterApi.reducerPath]: master.masterApi.reducer,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(
        caseMovement.caseMovementApi.middleware,
        bulkComments.bulkCommentsApi.middleware,
        caseReallocation.caseReallocationApi.middleware,
        fupCodeClosure.fupCodeClosureApi.middleware,
        reinsurerDecision.reinsurerDecisionApi.middleware,
        decisionUpdate.decisionUpdateApi.middleware,
        master.masterApi.middleware,
      ),
  });
  return { store, caseMovement, bulkComments, caseReallocation, fupCodeClosure, reinsurerDecision, decisionUpdate, master };
}

function errorText(result: { error?: unknown }): string | undefined {
  const error = result.error;
  return isRecord(error) && typeof error.error === "string" ? error.error : undefined;
}

beforeEach(() => {
  utilityMode.useMock = true;
  vi.stubEnv("VITE_UTILITY_API_URL", `${UTILITY_URL}/`);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Case Movement utility API", () => {
  it("returns every pending payment case from the mock when the application number is blank", async () => {
    const { store, caseMovement } = await loadApis();
    const result = await store.dispatch(
      caseMovement.caseMovementApi.endpoints.getPaymentPending.initiate({ lob: "R", applicationNumber: "" }),
    );
    expect(result.data?.data).toHaveLength(dummyPayments.data.length);
    expect(result.data?.idField).toBe("applicationNumber");
    expect(result.data?.pendingStatus).toBe("Pending");
    expect(result.data?.doneStatus).toBe("Done");
  });

  it("filters the mock payment cases by application number, ignoring case", async () => {
    const { store, caseMovement } = await loadApis();
    const result = await store.dispatch(
      caseMovement.caseMovementApi.endpoints.getPaymentPending.initiate({
        lob: "G",
        applicationNumber: " app7781001 ",
      }),
    );
    expect(result.data?.data).toHaveLength(1);
    expect(result.data?.data[0]?.applicationNumber).toBe("APP7781001");
  });

  it("returns no rows for an unknown application number", async () => {
    const { store, caseMovement } = await loadApis();
    const result = await store.dispatch(
      caseMovement.caseMovementApi.endpoints.getPaymentPending.initiate({ lob: "R", applicationNumber: "NOPE" }),
    );
    expect(result.data?.data).toEqual([]);
  });

  it("saves case movement in mock mode with a SUCCESS result per application", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    const { store, caseMovement } = await loadApis();
    const result = await store.dispatch(
      caseMovement.caseMovementApi.endpoints.saveCaseMovement.initiate({
        applicationNumber: ["APP7781001", "APP7781002"],
        lob: "R",
        remarks: "Payment received",
        userName: "UW001",
      }),
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.data).toEqual({
      message: "Saved successfully",
      results: [
        { applicationNumber: "APP7781001", status: "SUCCESS" },
        { applicationNumber: "APP7781002", status: "SUCCESS" },
      ],
    });
  });

  it("fetches payment cases from the real API and maps the grid metadata", async () => {
    utilityMode.useMock = false;
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({
        response: { responseCode: "200", message: "Fetched" },
        idField: "applicationNumber",
        statusField: "paymentStatus",
        pendingStatus: "Pending",
        doneStatus: "Done",
        columns: [{ key: "applicationNumber", header: "Application number" }],
        data: [{ applicationNumber: "OS1", paymentStatus: "Pending" }],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { store, caseMovement } = await loadApis();
    const request = { lob: "R", applicationNumber: "OS1" };
    const result = await store.dispatch(
      caseMovement.caseMovementApi.endpoints.getPaymentPending.initiate(request),
    );
    const posted = postedRequest(fetchMock);
    expect(posted.url).toBe(`${UTILITY_URL}${caseMovement.PAYMENT_PENDING_PATH}`);
    expect(posted.method).toBe("POST");
    expect(posted.body).toEqual(request);
    expect(result.data?.message).toBe("Fetched");
    expect(result.data?.statusField).toBe("paymentStatus");
    expect(result.data?.data).toEqual([{ applicationNumber: "OS1", paymentStatus: "Pending" }]);
  });

  it("reports the API message when the payment pending response code is not 200", async () => {
    utilityMode.useMock = false;
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        jsonResponse({
          response: { responseCode: "500", message: "Backend unavailable" },
          data: [],
          columns: [],
        }),
      ),
    );
    const { store, caseMovement } = await loadApis();
    const result = await store.dispatch(
      caseMovement.caseMovementApi.endpoints.getPaymentPending.initiate({ lob: "R", applicationNumber: "" }),
    );
    expect(errorText(result)).toBe("Backend unavailable");
  });

  it("rejects a payment pending response that is not in the expected format", async () => {
    utilityMode.useMock = false;
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ unexpected: true })));
    const { store, caseMovement } = await loadApis();
    const result = await store.dispatch(
      caseMovement.caseMovementApi.endpoints.getPaymentPending.initiate({ lob: "R", applicationNumber: "" }),
    );
    expect(errorText(result)).toBe("Payment pending response is not in the expected format.");
  });

  it("posts case movement to the real API and upper-cases the per-case status", async () => {
    utilityMode.useMock = false;
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse(saveResponse("200", "Updated", [["OS1", "success"], ["OS2", "failed"]])));
    vi.stubGlobal("fetch", fetchMock);
    const { store, caseMovement } = await loadApis();
    const request = { applicationNumber: ["OS1", "OS2"], lob: "G", remarks: "Done", userName: "UW002" };
    const result = await store.dispatch(
      caseMovement.caseMovementApi.endpoints.saveCaseMovement.initiate(request),
    );
    const posted = postedRequest(fetchMock);
    expect(posted.url).toBe(`${UTILITY_URL}${caseMovement.CASE_MOVEMENT_PATH}`);
    expect(posted.body).toEqual(request);
    expect(result.data).toEqual({
      message: "Updated",
      results: [
        { applicationNumber: "OS1", status: "SUCCESS" },
        { applicationNumber: "OS2", status: "FAILED" },
      ],
    });
  });

  it("returns the API message when saving case movement fails", async () => {
    utilityMode.useMock = false;
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(saveResponse("400", "Invalid case", []))),
    );
    const { store, caseMovement } = await loadApis();
    const result = await store.dispatch(
      caseMovement.caseMovementApi.endpoints.saveCaseMovement.initiate({
        applicationNumber: ["OS1"],
        lob: "R",
        remarks: "x",
        userName: "UW001",
      }),
    );
    expect(errorText(result)).toBe("Invalid case");
  });

  it("returns the network error message when the case movement request throws", async () => {
    utilityMode.useMock = false;
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockRejectedValue(new Error("Network down")));
    const { store, caseMovement } = await loadApis();
    const result = await store.dispatch(
      caseMovement.caseMovementApi.endpoints.saveCaseMovement.initiate({
        applicationNumber: ["OS1"],
        lob: "R",
        remarks: "x",
        userName: "UW001",
      }),
    );
    expect(errorText(result)).toBe("Network down");
  });
});

describe("Bulk Comments utility API", () => {
  const request = {
    applicationNumber: [
      { name: "APP1001", value: "UNDERWRITER", description: "" },
      { name: "OS99", value: "UNDERWRITER", description: "" },
      { name: "APP1", value: "UNDERWRITER", description: "" },
    ],
    lob: "R",
    userName: "UW001",
    comments: { name: "Dedupe Exception", value: "Reviewed", description: "" },
  };

  it("marks only application numbers starting with APP (min 6 chars) as SUCCESS in mock mode", async () => {
    const { store, bulkComments } = await loadApis();
    const result = await store.dispatch(bulkComments.bulkCommentsApi.endpoints.saveBulkComments.initiate(request));
    expect(result.data?.message).toBe("Saved successfully");
    expect(result.data?.results).toEqual([
      { applicationNumber: "APP1001", status: "SUCCESS" },
      { applicationNumber: "OS99", status: "FAILED" },
      { applicationNumber: "APP1", status: "FAILED" },
    ]);
  });

  it("posts the bulk comments request to the real API and maps the response", async () => {
    utilityMode.useMock = false;
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse(saveResponse("200", "Saved", [["OS99", "success"]])));
    vi.stubGlobal("fetch", fetchMock);
    const { store, bulkComments } = await loadApis();
    const result = await store.dispatch(bulkComments.bulkCommentsApi.endpoints.saveBulkComments.initiate(request));
    const posted = postedRequest(fetchMock);
    expect(posted.url).toBe(`${UTILITY_URL}${bulkComments.BULK_COMMENTS_PATH}`);
    expect(posted.body).toEqual(request);
    expect(result.data).toEqual({ message: "Saved", results: [{ applicationNumber: "OS99", status: "SUCCESS" }] });
  });

  it("returns the API message when the bulk comments response code is not 200", async () => {
    utilityMode.useMock = false;
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(saveResponse("500", "Comments not saved", []))),
    );
    const { store, bulkComments } = await loadApis();
    const result = await store.dispatch(bulkComments.bulkCommentsApi.endpoints.saveBulkComments.initiate(request));
    expect(errorText(result)).toBe("Comments not saved");
  });

  it("falls back to the default message when the failure response has no message", async () => {
    utilityMode.useMock = false;
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(saveResponse("500", "", []))),
    );
    const { store, bulkComments } = await loadApis();
    const result = await store.dispatch(bulkComments.bulkCommentsApi.endpoints.saveBulkComments.initiate(request));
    expect(errorText(result)).toBe("Unable to save bulk comments.");
  });

  it("rejects a bulk comments response that is not in the expected format", async () => {
    utilityMode.useMock = false;
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ nope: 1 })));
    const { store, bulkComments } = await loadApis();
    const result = await store.dispatch(bulkComments.bulkCommentsApi.endpoints.saveBulkComments.initiate(request));
    expect(errorText(result)).toBe("Bulk comments response is not in the expected format.");
  });
});

describe("Case Reallocation utility API", () => {
  const request = {
    applicationNumber: [
      { name: "OS1", value: "U100", description: "" },
      { name: "OS2", value: "U200", description: "" },
    ],
    role: { name: "Underwriter", value: "UNDERWRITER", description: "Underwriter role" },
    lob: "R",
    userName: "UW001",
  };

  it("reassigns every case with SUCCESS in mock mode", async () => {
    const { store, caseReallocation } = await loadApis();
    const result = await store.dispatch(
      caseReallocation.caseReallocationApi.endpoints.saveCaseReallocation.initiate(request),
    );
    expect(result.data).toEqual({
      message: "Saved successfully",
      results: [
        { applicationNumber: "OS1", status: "SUCCESS" },
        { applicationNumber: "OS2", status: "SUCCESS" },
      ],
    });
  });

  it("posts the reassignment to the real API", async () => {
    utilityMode.useMock = false;
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse(saveResponse("200", "Reassigned", [["OS1", "success"], ["OS2", "failed"]])));
    vi.stubGlobal("fetch", fetchMock);
    const { store, caseReallocation } = await loadApis();
    const result = await store.dispatch(
      caseReallocation.caseReallocationApi.endpoints.saveCaseReallocation.initiate(request),
    );
    const posted = postedRequest(fetchMock);
    expect(posted.url).toBe(`${UTILITY_URL}${caseReallocation.CASE_REALLOCATION_PATH}`);
    expect(posted.body).toEqual(request);
    expect(result.data?.results).toEqual([
      { applicationNumber: "OS1", status: "SUCCESS" },
      { applicationNumber: "OS2", status: "FAILED" },
    ]);
  });

  it("returns the API message when reassignment fails", async () => {
    utilityMode.useMock = false;
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(saveResponse("400", "User not found", []))),
    );
    const { store, caseReallocation } = await loadApis();
    const result = await store.dispatch(
      caseReallocation.caseReallocationApi.endpoints.saveCaseReallocation.initiate(request),
    );
    expect(errorText(result)).toBe("User not found");
  });

  it("returns the network error message when the reassignment request throws", async () => {
    utilityMode.useMock = false;
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockRejectedValue(new Error("Timeout")));
    const { store, caseReallocation } = await loadApis();
    const result = await store.dispatch(
      caseReallocation.caseReallocationApi.endpoints.saveCaseReallocation.initiate(request),
    );
    expect(errorText(result)).toBe("Timeout");
  });
});

describe("FUP Code Closure utility API", () => {
  const request = {
    lob: "G",
    userName: "UW002",
    data: [
      {
        applicationNumber: "APP9001",
        fupCode: "F01",
        comments: "Received",
        requestBy: "UW002",
        role: "UNDERWRITER",
        status: "Closed",
      },
      {
        applicationNumber: "OS7",
        fupCode: "F02",
        comments: "Not required",
        requestBy: "UW002",
        role: "UNDERWRITER",
        status: "Waived",
      },
    ],
  };

  it("marks only application numbers starting with APP (min 6 chars) as SUCCESS in mock mode", async () => {
    const { store, fupCodeClosure } = await loadApis();
    const result = await store.dispatch(
      fupCodeClosure.fupCodeClosureApi.endpoints.saveFupCodeClosure.initiate(request),
    );
    expect(result.data?.results).toEqual([
      { applicationNumber: "APP9001", status: "SUCCESS" },
      { applicationNumber: "OS7", status: "FAILED" },
    ]);
  });

  it("posts the closure to the real API", async () => {
    utilityMode.useMock = false;
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse(saveResponse("200", "Closed", [["APP9001", "success"]])));
    vi.stubGlobal("fetch", fetchMock);
    const { store, fupCodeClosure } = await loadApis();
    const result = await store.dispatch(
      fupCodeClosure.fupCodeClosureApi.endpoints.saveFupCodeClosure.initiate(request),
    );
    const posted = postedRequest(fetchMock);
    expect(posted.url).toBe(`${UTILITY_URL}${fupCodeClosure.FUP_CODE_CLOSURE_PATH}`);
    expect(posted.body).toEqual(request);
    expect(result.data).toEqual({ message: "Closed", results: [{ applicationNumber: "APP9001", status: "SUCCESS" }] });
  });

  it("returns the API message when the FUP closure fails", async () => {
    utilityMode.useMock = false;
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(saveResponse("422", "FUP code already closed", []))),
    );
    const { store, fupCodeClosure } = await loadApis();
    const result = await store.dispatch(
      fupCodeClosure.fupCodeClosureApi.endpoints.saveFupCodeClosure.initiate(request),
    );
    expect(errorText(result)).toBe("FUP code already closed");
  });

  it("rejects a FUP closure response that is not in the expected format", async () => {
    utilityMode.useMock = false;
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(jsonResponse([])));
    const { store, fupCodeClosure } = await loadApis();
    const result = await store.dispatch(
      fupCodeClosure.fupCodeClosureApi.endpoints.saveFupCodeClosure.initiate(request),
    );
    expect(errorText(result)).toBe("FUP code closure response is not in the expected format.");
  });
});

describe("Reinsurer Decision utility API", () => {
  const request = {
    data: [
      { applicationNumber: "OS1", reinsurerLoading: "25", reinsurerDecision: "Accept", reinsurerRecom: "Standard" },
    ],
    lob: "R",
    userName: "UW001",
    reinsurerName: { name: "Swiss Re", value: "SWISS_RE", description: "" },
  };

  it("returns SUCCESS for every record in mock mode", async () => {
    const { store, reinsurerDecision } = await loadApis();
    const result = await store.dispatch(
      reinsurerDecision.reinsurerDecisionApi.endpoints.saveReinsurerDecision.initiate(request),
    );
    expect(result.data).toEqual({
      message: "Saved successfully",
      results: [{ applicationNumber: "OS1", status: "SUCCESS" }],
    });
  });

  it("posts the reinsurer decision to the real API", async () => {
    utilityMode.useMock = false;
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse(saveResponse("200", "Updated", [["OS1", "success"]])));
    vi.stubGlobal("fetch", fetchMock);
    const { store, reinsurerDecision } = await loadApis();
    const result = await store.dispatch(
      reinsurerDecision.reinsurerDecisionApi.endpoints.saveReinsurerDecision.initiate(request),
    );
    const posted = postedRequest(fetchMock);
    expect(posted.url).toBe(`${UTILITY_URL}${reinsurerDecision.REINSURER_DECISION_PATH}`);
    expect(posted.body).toEqual(request);
    expect(result.data?.results).toEqual([{ applicationNumber: "OS1", status: "SUCCESS" }]);
  });

  it("returns the API message when the reinsurer decision update fails", async () => {
    utilityMode.useMock = false;
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(saveResponse("500", "Reinsurer not mapped", []))),
    );
    const { store, reinsurerDecision } = await loadApis();
    const result = await store.dispatch(
      reinsurerDecision.reinsurerDecisionApi.endpoints.saveReinsurerDecision.initiate(request),
    );
    expect(errorText(result)).toBe("Reinsurer not mapped");
  });

  it("returns the network error message when the reinsurer decision request throws", async () => {
    utilityMode.useMock = false;
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockRejectedValue(new Error("Connection reset")));
    const { store, reinsurerDecision } = await loadApis();
    const result = await store.dispatch(
      reinsurerDecision.reinsurerDecisionApi.endpoints.saveReinsurerDecision.initiate(request),
    );
    expect(errorText(result)).toBe("Connection reset");
  });
});

describe("Decision Update utility API", () => {
  const request = {
    lob: "R",
    userName: "UW001",
    data: [
      {
        applicationNumber: "APP9001",
        userId: "UW001",
        comments: "Approved with standard terms",
        uwDecision: "ACCEPT",
        decisionType: "STANDARD",
        reasonRemarks: "Good health history",
      },
      {
        applicationNumber: "OS7",
        userId: "UW001",
        comments: "Declined due to medical risk",
        uwDecision: "DECLINE",
        decisionType: "MEDICAL",
        reasonRemarks: "High risk profile",
      },
    ],
  };

  it("marks only application numbers starting with APP (min 6 chars) as SUCCESS in mock mode", async () => {
    const { store, decisionUpdate } = await loadApis();
    const result = await store.dispatch(
      decisionUpdate.decisionUpdateApi.endpoints.saveDecisionUpdate.initiate(request),
    );
    expect(result.data?.results).toEqual([
      { applicationNumber: "APP9001", status: "SUCCESS" },
      { applicationNumber: "OS7", status: "FAILED" },
    ]);
  });

  it("posts the decision update to the real API", async () => {
    utilityMode.useMock = false;
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse(saveResponse("200", "Updated", [["APP9001", "success"]])));
    vi.stubGlobal("fetch", fetchMock);
    const { store, decisionUpdate } = await loadApis();
    const result = await store.dispatch(
      decisionUpdate.decisionUpdateApi.endpoints.saveDecisionUpdate.initiate(request),
    );
    const posted = postedRequest(fetchMock);
    expect(posted.url).toBe(`${UTILITY_URL}${decisionUpdate.DECISION_UPDATE_PATH}`);
    expect(posted.body).toEqual(request);
    expect(result.data).toEqual({ message: "Updated", results: [{ applicationNumber: "APP9001", status: "SUCCESS" }] });
  });

  it("returns the API message when the decision update fails", async () => {
    utilityMode.useMock = false;
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(saveResponse("422", "Invalid decision type", []))),
    );
    const { store, decisionUpdate } = await loadApis();
    const result = await store.dispatch(
      decisionUpdate.decisionUpdateApi.endpoints.saveDecisionUpdate.initiate(request),
    );
    expect(errorText(result)).toBe("Invalid decision type");
  });

  it("rejects a decision update response that is not in the expected format", async () => {
    utilityMode.useMock = false;
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(jsonResponse([])));
    const { store, decisionUpdate } = await loadApis();
    const result = await store.dispatch(
      decisionUpdate.decisionUpdateApi.endpoints.saveDecisionUpdate.initiate(request),
    );
    expect(errorText(result)).toBe("Decision update response is not in the expected format.");
  });
});

describe("Utility master data API", () => {
  it("returns the mock roles for the ROLE_MASTER type", async () => {
    const { store, master } = await loadApis();
    const result = await store.dispatch(
      master.masterApi.endpoints.getMasterData.initiate({ type: "ROLE_MASTER", lob: "R" }),
    );
    expect(result.data).toEqual(dummyRoles);
  });

  it("falls back to the comment types for any other mock master type", async () => {
    const { store, master } = await loadApis();
    const result = await store.dispatch(
      master.masterApi.endpoints.getMasterData.initiate({ type: "COMMENT_TYPE", lob: "G" }),
    );
    expect(result.data).toEqual(dummyCommentsType);
  });

  it("posts the type and lob to the real master API and maps the items", async () => {
    utilityMode.useMock = false;
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({
        response: { responseCode: "200", responseStatus: "SUCCESS", message: "OK" },
        data: [{ name: "Operations", value: "OPERATIONS", description: "Operations role" }, "ignored"],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { store, master } = await loadApis();
    const result = await store.dispatch(
      master.masterApi.endpoints.getMasterData.initiate({ type: "ROLE_MASTER", lob: "R" }),
    );
    const posted = postedRequest(fetchMock);
    expect(posted.url).toBe(`${UTILITY_URL}${master.MASTER_DATA_PATH}`);
    expect(posted.body).toEqual({ type: "ROLE_MASTER", lob: "R" });
    expect(result.data).toEqual([{ name: "Operations", value: "OPERATIONS", description: "Operations role" }]);
    consoleSpy.mockRestore();
  });

  it("returns the API message when the master data response code is not 200", async () => {
    utilityMode.useMock = false;
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        jsonResponse({
          response: { responseCode: "500", responseStatus: "FAILURE", message: "Master unavailable" },
          data: [],
        }),
      ),
    );
    const { store, master } = await loadApis();
    const result = await store.dispatch(
      master.masterApi.endpoints.getMasterData.initiate({ type: "ROLE_MASTER", lob: "R" }),
    );
    expect(errorText(result)).toBe("Master unavailable");
    consoleSpy.mockRestore();
  });

  it("rejects a master data response that is not in the expected format", async () => {
    utilityMode.useMock = false;
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ data: "bad" })));
    const { store, master } = await loadApis();
    const result = await store.dispatch(
      master.masterApi.endpoints.getMasterData.initiate({ type: "ROLE_MASTER", lob: "R" }),
    );
    expect(errorText(result)).toBe("Master data response is not in the expected format.");
    consoleSpy.mockRestore();
  });
});
