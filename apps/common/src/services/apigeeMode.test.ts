import { afterEach, describe, expect, it, vi } from "vitest";
import type { BaseQueryApi } from "@reduxjs/toolkit/query";
import {
  absoluteApiBaseUrl,
  authUrls,
  buildApigeeBearerHeaders,
  createBusinessBaseQuery,
  decryptPayload,
  encryptPayload,
  fetchApigeeJwtToken,
  landingUrls,
  setSessionUser,
  setToken,
} from "@insurance-poc/utils";

describe("apigee mode login url", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("uses the mid-office login url when apigee mode is off", () => {
    vi.stubEnv("VITE_USE_APIGEE", "false");
    vi.stubEnv("VITE_AUTH_LOGIN_API", "https://midoffice.test/login");
    vi.stubEnv("VITE_APIGEE_AUTH_LOGIN_API", "https://apigee.test/login");

    expect(authUrls.login).toBe("https://midoffice.test/login");
  });

  it("uses the apigee login url when apigee mode is on", () => {
    vi.stubEnv("VITE_USE_APIGEE", "true");
    vi.stubEnv("VITE_AUTH_LOGIN_API", "https://midoffice.test/login");
    vi.stubEnv("VITE_APIGEE_AUTH_LOGIN_API", "https://apigee.test/login");

    expect(authUrls.login).toBe("https://apigee.test/login");
  });

  it("keeps forgot-password on the mid-office url when apigee mode is off", () => {
    vi.stubEnv("VITE_USE_APIGEE", "false");
    vi.stubEnv("VITE_AUTH_FORGOT_PASSWORD_API", "https://midoffice.test/forgot-password");
    vi.stubEnv("VITE_APIGEE_AUTH_FORGOT_PASSWORD_API", "https://apigee.test/forgotpassword");

    expect(authUrls.forgotPassword).toBe("https://midoffice.test/forgot-password");
  });

  it("uses the apigee forgot-password url when apigee mode is on", () => {
    vi.stubEnv("VITE_USE_APIGEE", "true");
    vi.stubEnv("VITE_AUTH_FORGOT_PASSWORD_API", "https://midoffice.test/forgot-password");
    vi.stubEnv("VITE_APIGEE_AUTH_FORGOT_PASSWORD_API", "https://apigee.test/forgotpassword");

    expect(authUrls.forgotPassword).toBe("https://apigee.test/forgotpassword");
  });

  it("keeps reset-password and change-password on the mid-office urls when apigee mode is off", () => {
    vi.stubEnv("VITE_USE_APIGEE", "false");
    vi.stubEnv("VITE_AUTH_RESET_PASSWORD_API", "https://midoffice.test/reset-password");
    vi.stubEnv("VITE_APIGEE_AUTH_RESET_PASSWORD_API", "https://apigee.test/resetpassword");
    vi.stubEnv("VITE_AUTH_CHANGE_PASSWORD_API", "https://midoffice.test/change-password");
    vi.stubEnv("VITE_APIGEE_AUTH_CHANGE_PASSWORD_API", "https://apigee.test/changepassword");

    expect(authUrls.resetPassword).toBe("https://midoffice.test/reset-password");
    expect(authUrls.changePassword).toBe("https://midoffice.test/change-password");
  });

  it("uses the apigee reset-password and change-password urls when apigee mode is on", () => {
    vi.stubEnv("VITE_USE_APIGEE", "true");
    vi.stubEnv("VITE_AUTH_RESET_PASSWORD_API", "https://midoffice.test/reset-password");
    vi.stubEnv("VITE_APIGEE_AUTH_RESET_PASSWORD_API", "https://apigee.test/resetpassword");
    vi.stubEnv("VITE_AUTH_CHANGE_PASSWORD_API", "https://midoffice.test/change-password");
    vi.stubEnv("VITE_APIGEE_AUTH_CHANGE_PASSWORD_API", "https://apigee.test/changepassword");

    expect(authUrls.resetPassword).toBe("https://apigee.test/resetpassword");
    expect(authUrls.changePassword).toBe("https://apigee.test/changepassword");
  });
});

describe("reusable Apigee JWT helper", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("posts to VITE_APIGEE_JWT_API with Apigee Basic auth and returns the plain token", async () => {
    vi.stubEnv("VITE_APIGEE_JWT_API", "https://apigee.test/v1/oauth/jwt");
    vi.stubEnv("VITE_APIGEE_BASIC_USERNAME", "apigee-user");
    vi.stubEnv("VITE_APIGEE_BASIC_PASSWORD", "apigee-pass");
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ token: "jwt-123" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchApigeeJwtToken();

    expect(result).toEqual({ ok: true, token: "jwt-123" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("https://apigee.test/v1/oauth/jwt");
    expect(init?.method).toBe("POST");
    const headers = new Headers(init?.headers);
    expect(headers.get("Authorization")).toBe(`Basic ${btoa("apigee-user:apigee-pass")}`);
    expect(headers.get("X-Apigee-Authorization")).toBeNull();
  });

  it("returns ok: false with errorCode and errorMessage from the JWT error response", async () => {
    vi.stubEnv("VITE_APIGEE_JWT_API", "https://apigee.test/v1/oauth/jwt");
    vi.stubEnv("VITE_APIGEE_BASIC_USERNAME", "apigee-user");
    vi.stubEnv("VITE_APIGEE_BASIC_PASSWORD", "apigee-pass");
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          errorCode: "AUTHENTICATION_DENIED",
          errorMessage: "Access denied: Invalid or missing credentials.",
        }),
        {
          status: 401,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchApigeeJwtToken();

    expect(result).toEqual({
      ok: false,
      status: 401,
      errorCode: "AUTHENTICATION_DENIED",
      message: "Access denied: Invalid or missing credentials.",
    });
  });

  it("builds Bearer headers without X-Apigee-Authorization", () => {
    expect(buildApigeeBearerHeaders("jwt-123")).toEqual({
      accept: "*/*",
      "Content-Type": "application/json",
      Authorization: "Bearer jwt-123",
    });
    expect(buildApigeeBearerHeaders("Bearer jwt-123").Authorization).toBe("Bearer jwt-123");
  });

  it("switches landing role-list URLs between normal and Apigee mode", () => {
    vi.stubEnv("VITE_RETAIL_ROLE_LIST_API", "https://midoffice.test/v1/role-list");
    vi.stubEnv("VITE_GROUP_ROLE_LIST_API", "https://midoffice.test/v1/role-list");
    vi.stubEnv(
      "VITE_APIGEE_ROLE_LIST_API",
      "https://apignonprod.icicilife.com/v1/api/midoffice/drs/landing/rolelist",
    );

    vi.stubEnv("VITE_USE_APIGEE", "false");
    expect(landingUrls.retailRoleList).toBe("https://midoffice.test/v1/role-list");
    expect(landingUrls.groupRoleList).toBe("https://midoffice.test/v1/role-list");

    vi.stubEnv("VITE_USE_APIGEE", "true");
    expect(landingUrls.retailRoleList).toBe(
      "https://apignonprod.icicilife.com/v1/api/midoffice/drs/landing/rolelist",
    );
    expect(landingUrls.groupRoleList).toBe(
      "https://apignonprod.icicilife.com/v1/api/midoffice/drs/landing/rolelist",
    );
  });
});

describe("createBusinessBaseQuery Apigee encryption/decryption", () => {
  const mockApi = {
    signal: new AbortController().signal,
    abort: vi.fn(),
    dispatch: vi.fn(),
    getState: vi.fn(),
    extra: undefined,
    endpoint: "test",
    type: "query" as const,
  } as unknown as BaseQueryApi;

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    sessionStorage.clear();
  });

  it("encrypts request with top-level userId and decrypts response for Apigee URLs when VITE_USE_APIGEE=true", async () => {
    vi.stubEnv("VITE_USE_APIGEE", "true");
    vi.stubEnv("VITE_APIGEE_BASE_URL", "https://apignonprod.icicilife.com");
    vi.stubEnv("VITE_CLIENT_ID", "nJASKecQNSXaqNGCj4nXoI8uNcUNQ9klaMpDLGvyi0yHb4WB");
    setToken("login-bearer-token");
    setSessionUser({ username: "IPRU71827", displayName: "Test User" });

    const plainResponse = { roles: [{ roleName: "CUW" }] };
    const encryptedResponse = await encryptPayload(plainResponse);

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ encryptedResponse }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const baseQuery = createBusinessBaseQuery(absoluteApiBaseUrl);
    const result = await baseQuery(
      {
        url: "https://apignonprod.icicilife.com/v1/api/midoffice/drs/landing/rolelist",
        method: "POST",
        body: { requestContext: { appNo: "APP001", userId: "nested-user" } },
        encryptRequest: false,
        decryptResponse: false,
      },
      mockApi,
      {},
    );

    expect("data" in result && result.data).toEqual(plainResponse);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const req = fetchMock.mock.calls[0]?.[0] as Request;
    expect(req.url).toBe("https://apignonprod.icicilife.com/v1/api/midoffice/drs/landing/rolelist");
    expect(req.headers.get("Authorization")).toBe("Bearer login-bearer-token");

    const sentBody = (await req.clone().json()) as { encryptedRequest?: string };
    expect(typeof sentBody.encryptedRequest).toBe("string");
    const decryptedRequest = await decryptPayload(sentBody.encryptedRequest!);
    expect(decryptedRequest).toEqual({
      requestContext: { appNo: "APP001", userId: "nested-user" },
      userId: "IPRU71827",
    });
  });

  it("keeps non-Apigee URLs plain even when VITE_USE_APIGEE=true", async () => {
    vi.stubEnv("VITE_USE_APIGEE", "true");
    vi.stubEnv("VITE_APIGEE_BASE_URL", "https://apignonprod.icicilife.com");
    setToken("login-bearer-token");

    const plainResponse = { ok: true };
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify(plainResponse), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const baseQuery = createBusinessBaseQuery(absoluteApiBaseUrl);
    const result = await baseQuery(
      {
        url: "https://midoffice-uat-api.icicilife.com/icic-drs-landing-service/v1/pool-columns",
        method: "POST",
        body: { poolKey: "CUW" },
        encryptRequest: false,
        decryptResponse: false,
      },
      mockApi,
      {},
    );

    expect("data" in result && result.data).toEqual(plainResponse);
    const req = fetchMock.mock.calls[0]?.[0] as Request;
    const sentBody = (await req.clone().json()) as Record<string, unknown>;
    expect(sentBody).toEqual({ poolKey: "CUW" });
  });

  it("keeps normal mode plain when VITE_USE_APIGEE=false", async () => {
    vi.stubEnv("VITE_USE_APIGEE", "false");
    vi.stubEnv("VITE_APIGEE_BASE_URL", "https://apignonprod.icicilife.com");
    setToken("login-bearer-token");

    const plainResponse = { roles: [{ roleName: "GROUP" }] };
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify(plainResponse), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const baseQuery = createBusinessBaseQuery(absoluteApiBaseUrl);
    const result = await baseQuery(
      {
        url: "https://midoffice-uat-api.icicilife.com/icic-drs-landing-service/v1/role-list",
        method: "POST",
        body: { businessType: "GROUP" },
        encryptRequest: false,
        decryptResponse: false,
      },
      mockApi,
      {},
    );

    expect("data" in result && result.data).toEqual(plainResponse);
    const req = fetchMock.mock.calls[0]?.[0] as Request;
    const sentBody = (await req.clone().json()) as Record<string, unknown>;
    expect(sentBody).toEqual({ businessType: "GROUP" });
  });
});
