import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  decryptPayload,
  encryptPayload,
  getMasterData,
  masterUrls,
  prepareApigeeMasterRequest,
  setSessionUser,
  setToken,
  unwrapApigeeMasterResponse,
} from "@insurance-poc/utils";
import { MASTER_DATA_TYPES } from "./masterData/masterTypesConfig";
import { buildMasterTypesPayload, buildMastersRequestUrl } from "./masterData/buildMasterQuery";
import { parseMasterDataResponse } from "./masterDataService";

describe("parseMasterDataResponse", () => {
  it("normalizes list entries under data", () => {
    const payload = parseMasterDataResponse({
      data: {
        gender: [{ code: "M", description: "Male", value: "Male", isActive: "Y" }],
      },
      unknownTypes: [],
    });
    expect(payload.data.gender).toHaveLength(1);
    expect(payload.unknownTypes).toEqual([]);
  });

});

describe("fetchAndStoreMasterData", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.stubEnv("VITE_USE_MOCK", "true");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("stores mock master data in sessionStorage", async () => {
    vi.resetModules();
    const { fetchAndStoreMasterData } = await import("./masterDataService");
    await fetchAndStoreMasterData();
    const stored = getMasterData();
    expect(stored?.data.gender?.length).toBeGreaterThan(0);
    expect(stored?.unknownTypes).toEqual([]);
  });
});

describe("MASTER_DATA_TYPES query and payload", () => {
  it("builds the POST payload with all configured types", () => {
    const payload = buildMasterTypesPayload(MASTER_DATA_TYPES);
    expect(payload.types).toEqual(MASTER_DATA_TYPES);
  });

  it("includes every configured type in the URL", () => {
    const url = buildMastersRequestUrl("https://midoffice-uat-api.icicilife.com/masters", MASTER_DATA_TYPES);
    for (const type of MASTER_DATA_TYPES) {
      expect(url).toContain(`types=${encodeURIComponent(type)}`);
    }
  });
});

describe("masters API normal vs Apigee mode", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    sessionStorage.clear();
  });

  it("normal mode keeps VITE_MASTERS_API, plain payload without userId, and plain response", async () => {
    vi.stubEnv("VITE_USE_APIGEE", "false");
    vi.stubEnv("VITE_MASTERS_API", "https://midoffice.test/v1/masters");
    vi.stubEnv(
      "VITE_APIGEE_MASTERS_API",
      "https://apignonprod.icicilife.com/v1/api/midoffice/masterservice/master",
    );
    setToken("login-bearer-token");
    setSessionUser({ username: "IPRU71827", displayName: "Test User" });

    expect(masterUrls.masters).toBe("https://midoffice.test/v1/masters");

    const plainBody = { types: ["uw_decision_mapping"] };
    const wireBody = await prepareApigeeMasterRequest(plainBody);
    expect(wireBody).toEqual({ types: ["uw_decision_mapping"] });
    expect("userId" in wireBody).toBe(false);
    expect("encryptedRequest" in wireBody).toBe(false);

    const plainResponse = {
      data: {
        uw_decision_mapping: [{ code: "STD", description: "Standard", value: "STD", isActive: "Y" }],
      },
      unknownTypes: [],
    };
    const unwrapped = await unwrapApigeeMasterResponse(plainResponse);
    expect(unwrapped).toEqual(plainResponse);
  });

  it("Apigee mode uses VITE_APIGEE_MASTERS_API, appends userId from session username, encrypts request, and decrypts response", async () => {
    vi.stubEnv("VITE_USE_APIGEE", "true");
    vi.stubEnv("VITE_CLIENT_ID", "nJASKecQNSXaqNGCj4nXoI8uNcUNQ9klaMpDLGvyi0yHb4WB");
    vi.stubEnv("VITE_MASTERS_API", "https://midoffice.test/v1/masters");
    vi.stubEnv(
      "VITE_APIGEE_MASTERS_API",
      "https://apignonprod.icicilife.com/v1/api/midoffice/masterservice/master",
    );
    setToken("apigee-login-bearer-token");
    setSessionUser({ username: "IPRU71827", displayName: "Test User" });

    expect(masterUrls.masters).toBe(
      "https://apignonprod.icicilife.com/v1/api/midoffice/masterservice/master",
    );

    const wireBody = (await prepareApigeeMasterRequest({
      types: ["uw_decision_mapping"],
    })) as { encryptedRequest?: string };
    expect(typeof wireBody.encryptedRequest).toBe("string");
    const decryptedRequest = await decryptPayload(wireBody.encryptedRequest!);
    expect(decryptedRequest).toEqual({
      types: ["uw_decision_mapping"],
      userId: "IPRU71827",
    });

    const plainResponse = {
      data: {
        uw_decision_mapping: [{ code: "STD", description: "Standard", value: "STD", isActive: "Y" }],
      },
      unknownTypes: [],
    };
    const encryptedResponse = await encryptPayload(plainResponse);
    const unwrapped = await unwrapApigeeMasterResponse({ encryptedResponse });
    expect(parseMasterDataResponse(unwrapped)).toEqual(parseMasterDataResponse(plainResponse));
  });
});
