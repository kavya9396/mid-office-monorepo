import {
  authUrls,
  buildApigeeBearerHeaders,
  buildJsonAuthPostHeaders,
  buildLoginAuthHeaders,
  decryptPayload,
  encodeBase64,
  encryptPayload,
  fetchApigeeJwtToken,
  getLastLoginAt,
  isApigeeMode,
  getSessionId,
  getSessionUser,
  getToken,
  meetsPasswordPolicy,
  useMock,
} from "@insurance-poc/utils";
import changePasswordMock from "../modules/login/mock/changePassword.json";
import forgotPasswordMock from "../modules/login/mock/forgotPassword.json";
import loginMock from "../modules/login/mock/login.json";
import logoutMock from "../modules/login/mock/logout.json";
import resetPasswordMock from "../modules/login/mock/resetPassword.json";

export type BusinessType = "RETAIL" | "GROUP";

/**
 * Mock-only in-memory flag so first-login → change-password → second-login works
 * without a server. Never written to sessionStorage; real API uses server flags.
 */
const mockPasswordChangedUserIds = new Set<string>();

function markMockPasswordChanged(userId: string): void {
  const normalized = userId.trim();
  if (normalized.length > 0) mockPasswordChangedUserIds.add(normalized);
}

function hasMockPasswordChanged(userId: string): boolean {
  return mockPasswordChangedUserIds.has(userId.trim());
}

export interface AuthenticatedUser {
  /** Login username (API `data.username`). */
  username: string;
  displayName: string;
  authorizedBusinessTypes: BusinessType[];
  roles: string[];
}

export type LoginSuccess = {
  status: "SUCCESS";
  message: string;
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  firstLogin: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string;
  businessType: BusinessType;
  user: AuthenticatedUser;
};

export type LoginResult =
  | LoginSuccess
  | {
      status: "FAILURE" | "UNAUTHORIZED";
      message: string;
      user: null;
    };

export type LoginRequest = {
  userId: string;
  password: string;
  businessType: BusinessType;
};

/** Wire shape shared by mock JSON and the real Apigee login API. */
export type LoginApiEnvelope = {
  response_code: number;
  error: boolean;
  message: string;
  data: {
    token: string;
    expiresIn?: number;
    refreshToken?: string | null;
    refreshExpiresIn?: number;
    sessionId?: string;
    username: string;
    displayName?: string;
    firstLogin?: boolean;
    firstLoginAt?: string | null;
    lastLoginAt?: string | null;
    mustChangePassword?: boolean;
    roles?: string[];
    authorizedBusinessTypes?: BusinessType[];
  } | null;
};

export type AuthActionResponse = {
  response_code: number;
  error: boolean;
  message: string;
  data: null;
};

export type ForgotPasswordRequest = {
  userId: string;
};

export type ResetPasswordRequest = {
  token: string;
  newPassword: string;
};

export type ChangePasswordRequest = {
  username: string;
  oldPassword: string;
  newPassword: string;
};

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function isBusinessType(value: string): value is BusinessType {
  return value === "RETAIL" || value === "GROUP";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Accepts strict booleans and common IAM wire forms (`"Y"`, `"true"`, `1`). */
export function readApiBoolean(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (value === false || value === 0 || value === null || value === undefined) return false;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    return normalized === "true" || normalized === "y" || normalized === "yes" || normalized === "1";
  }
  return false;
}

/** Redirect to change-password when login returns `mustChangePassword: true`. */
export function loginRequiresPasswordChange(mustChangePassword: boolean): boolean {
  return mustChangePassword;
}

function failure(message: string): LoginResult {
  return { status: "FAILURE", message, user: null };
}

function messageFromPayload(value: unknown): string {
  if (!isRecord(value)) return "";

  const direct = [value.message, value.errorMessage, value.error_description, value.error]
    .map(readText)
    .find((item) => item.length > 0);
  if (direct) return direct;

  if (isRecord(value.error)) {
    const nested = messageFromPayload(value.error);
    if (nested.length > 0) return nested;
  }
  if (isRecord(value.data)) return messageFromPayload(value.data);
  if (isRecord(value.fault)) return readText(value.fault.faultstring);
  return "";
}

function isFailedAuthEnvelope(error: unknown, responseCode: number): boolean {
  if (error === true) return true;
  if (responseCode === 0) return false;
  return responseCode < 200 || responseCode >= 300;
}

function readStringRoles(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((role): role is string => typeof role === "string");
}

function readAuthorizedBusinessTypes(
  value: unknown,
  fallback: BusinessType,
): BusinessType[] {
  if (!Array.isArray(value)) return [fallback];
  const fromApi = value.filter(
    (item): item is BusinessType => typeof item === "string" && isBusinessType(item),
  );
  return fromApi.length > 0 ? fromApi : [fallback];
}

function buildLoginSuccess(
  data: Record<string, unknown>,
  message: string,
  businessType: BusinessType,
): LoginResult {
  const accessToken = readText(data.token);
  const username = readText(data.username);
  if (accessToken.length === 0 || username.length === 0) {
    throw new Error("Authentication token was not returned.");
  }

  const authorizedBusinessTypes = readAuthorizedBusinessTypes(
    data.authorizedBusinessTypes,
    businessType,
  );
  if (!authorizedBusinessTypes.includes(businessType)) {
    authorizedBusinessTypes.push(businessType);
  }

  return {
    status: "SUCCESS",
    message: message.length > 0 ? message : "Login successful",
    accessToken,
    refreshToken: readText(data.refreshToken),
    sessionId: readText(data.sessionId),
    firstLogin: readApiBoolean(data.firstLogin),
    mustChangePassword: readApiBoolean(data.mustChangePassword),
    lastLoginAt: readText(data.lastLoginAt),
    businessType,
    user: {
      username,
      displayName: readText(data.displayName) || username,
      authorizedBusinessTypes,
      roles: readStringRoles(data.roles),
    },
  };
}

/**
 * Single parser for mock and real login responses.
 * Expected wire shape:
 * { response_code, error, message, data: { token, username, refreshToken?, mustChangePassword?, roles?, ... } }
 */
function readLoginResponse(value: unknown, businessType: BusinessType): LoginResult {
  if (!isRecord(value)) {
    throw new Error("Login response is not in the expected format.");
  }

  const message = readText(value.message);
  const responseCode = typeof value.response_code === "number" ? value.response_code : 0;
  if (isFailedAuthEnvelope(value.error, responseCode)) {
    return failure(message.length > 0 ? message : "Unable to sign in.");
  }

  if (!isRecord(value.data)) {
    throw new Error("Login response is not in the expected format.");
  }

  return buildLoginSuccess(value.data, message, businessType);
}

function hasLoginEnvelopeShape(payload: unknown): payload is Record<string, unknown> {
  if (!isRecord(payload)) return false;
  return (
    typeof payload.message === "string" ||
    typeof payload.error === "boolean" ||
    typeof payload.response_code === "number"
  );
}

function parseLoginPayload(
  payload: unknown,
  businessType: BusinessType,
  responseOk: boolean,
): LoginResult {
  if (!hasLoginEnvelopeShape(payload)) {
    if (!responseOk) {
      const message = messageFromPayload(payload);
      return failure(message.length > 0 ? message : "Unable to sign in.");
    }
    return readLoginResponse(payload, businessType);
  }

  try {
    return readLoginResponse(payload, businessType);
  } catch (reason: unknown) {
    const fromApi = messageFromPayload(payload);
    if (fromApi.length > 0) return failure(fromApi);
    if (!responseOk) return failure("Unable to sign in.");
    throw reason;
  }
}

/** Builds the same envelope the real API returns so mock/real share one parser. */
function buildMockLoginEnvelope(userId: string, businessType: BusinessType): LoginApiEnvelope {
  const mockUser = loginMock.users.find((user) => user.userId === userId);
  const passwordAlreadyChanged = hasMockPasswordChanged(userId);
  const firstLogin = mockUser?.firstLogin === true && !passwordAlreadyChanged;
  const mustChangePassword =
    mockUser?.mustChangePassword === true && !passwordAlreadyChanged;
  const forcePasswordChange = mustChangePassword;
  const token = (forcePasswordChange ? loginMock.token.restricted : loginMock.token.access).trim();

  if (token.length === 0) {
    return {
      response_code: 500,
      error: true,
      message: "Authentication token was not returned.",
      data: null,
    };
  }

  return {
    response_code: 200,
    error: false,
    message: "Login successful",
    data: {
      token,
      expiresIn: forcePasswordChange ? 600 : 1200,
      refreshToken: forcePasswordChange ? null : loginMock.token.refresh.trim(),
      refreshExpiresIn: forcePasswordChange ? 0 : 300,
      sessionId: forcePasswordChange
        ? (mockUser?.sessionId ?? "mock-first-login-session-id")
        : (mockUser?.sessionIdAfterLogin ?? "mock-session-id"),
      username: mockUser?.userId ?? userId,
      displayName: mockUser?.displayName ?? userId,
      firstLogin,
      firstLoginAt: mockUser?.firstLoginAt ?? null,
      lastLoginAt: forcePasswordChange ? null : (mockUser?.lastLoginAt ?? "2026-10-06T14:10:20"),
      mustChangePassword,
      roles: mockUser?.roles ?? [],
      authorizedBusinessTypes: [businessType],
    },
  };
}

function mockLogin(userId: string, businessType: BusinessType): LoginResult {
  return readLoginResponse(buildMockLoginEnvelope(userId, businessType), businessType);
}

type AuthActionPayload = {
  response_code: number;
  error: boolean;
  message: string;
};

function asAuthAction(payload: AuthActionPayload): AuthActionResponse {
  return {
    response_code: payload.response_code,
    error: payload.error,
    message: payload.message,
    data: null,
  };
}

function postAuth(
  url: string,
  body: unknown,
  bearerToken?: string,
  headers?: HeadersInit,
): Promise<Response> {
  return fetch(url, {
    method: "POST",
    headers: headers ?? buildJsonAuthPostHeaders(bearerToken),
    body: JSON.stringify(body),
  });
}

type ParsedBody =
  | { kind: "empty" }
  | { kind: "text"; text: string }
  | { kind: "json"; payload: unknown };

async function parseResponseBody(response: Response): Promise<ParsedBody> {
  const text = (await response.text()).trim();
  if (text.length === 0) return { kind: "empty" };
  try {
    return { kind: "json", payload: JSON.parse(text) as unknown };
  } catch {
    return { kind: "text", text };
  }
}

async function resolveAuth<T>(mock: () => T, real: () => Promise<T>): Promise<T> {
  if (!useMock) return real();
  await wait(200);
  return mock();
}

/** Apigee mode returns `{ encryptedResponse, statusCode }`. Mid-office responses stay plain. */
async function unwrapLoginPayload(payload: unknown): Promise<unknown> {
  if (!isApigeeMode() || !isRecord(payload)) return payload;
  const encrypted = payload.encryptedResponse;
  if (typeof encrypted !== "string") return payload;
  const ciphertext = encrypted.replaceAll(/\s+/g, "");
  if (ciphertext.length === 0) return payload;
  return decryptPayload(ciphertext);
}

async function realLogin(request: LoginRequest): Promise<LoginResult> {
  const apigee = isApigeeMode();
  let response: Response;
  try {
    const credentials = {
      username: encodeBase64(request.userId),
      password: encodeBase64(request.password),
      businessType: request.businessType,
    };
    // Apigee mode sends { encryptedRequest }. Mid-office mode sends the credentials as JSON.
    const body = apigee ? { encryptedRequest: await encryptPayload(credentials) } : credentials;
    const headers = buildLoginAuthHeaders();
    if (import.meta.env.DEV) {
      console.info("[Login] POST", authUrls.login);
      console.info("[Login] apigee mode", apigee);
      console.info("[Login] headers", headers);
      console.info("[Login] request body", body);
    }
    response = await postAuth(authUrls.login, body, undefined, headers);
  } catch (reason: unknown) {
    const detail = reason instanceof Error ? reason.message : "Network error";
    const urlName = apigee ? "VITE_APIGEE_AUTH_LOGIN_API" : "VITE_AUTH_LOGIN_API";
    return failure(`Unable to reach the login API (${detail}). Check VPN/DNS and ${urlName}.`);
  }

  const body = await parseResponseBody(response);
  if (body.kind === "empty") return failure("Unable to sign in.");
  if (body.kind === "text") return failure(body.text);
  try {
    const payload = await unwrapLoginPayload(body.payload);
    return parseLoginPayload(payload, request.businessType, response.ok);
  } catch (reason: unknown) {
    const detail = reason instanceof Error ? reason.message : "Unable to read the login response.";
    return failure(detail);
  }
}

function mockForgotPassword(userId: string): AuthActionResponse {
  const known = forgotPasswordMock.knownUserIds.some(
    (id) => id.toLowerCase() === userId.toLowerCase(),
  );
  const payload = known ? forgotPasswordMock.success : forgotPasswordMock.failure;
  return asAuthAction(payload);
}

function readAuthActionResponse(value: unknown, action: string): AuthActionResponse {
  if (
    !isRecord(value) ||
    typeof value.response_code !== "number" ||
    typeof value.error !== "boolean"
  ) {
    throw new Error(`${action} response is not in the expected format.`);
  }

  const message = readText(value.message);
  if (message.length === 0) {
    throw new Error(`${action} response did not include a message.`);
  }

  return asAuthAction({
    response_code: value.response_code,
    error: isFailedAuthEnvelope(value.error, value.response_code),
    message,
  });
}

function toAuthActionError(status: number, message: string): AuthActionResponse {
  return asAuthAction({ response_code: status, error: true, message });
}

async function readAuthActionHttp(
  response: Response,
  action: string,
  decryptResponse: boolean,
): Promise<AuthActionResponse> {
  const parsed = await parseResponseBody(response);
  if (parsed.kind === "empty") {
    throw new Error(`${action} response did not include a message.`);
  }
  if (parsed.kind === "text") return toAuthActionError(response.status, parsed.text);

  const payload = decryptResponse ? await unwrapLoginPayload(parsed.payload) : parsed.payload;
  if (
    isRecord(payload) &&
    typeof payload.response_code === "number" &&
    typeof payload.error === "boolean"
  ) {
    const result = readAuthActionResponse(payload, action);
    return response.ok ? result : { ...result, error: true };
  }

  const message = messageFromPayload(payload);
  if (message.length > 0) return toAuthActionError(response.status, message);

  throw new Error(`${action} response is not in the expected format.`);
}

async function postAuthAction(
  url: string,
  body: unknown,
  action: string,
  bearerToken?: string,
): Promise<AuthActionResponse> {
  const response = await postAuth(url, body, bearerToken);
  return readAuthActionHttp(response, action, false);
}

/**
 * Apigee gateway JWT via shared `fetchApigeeJwtToken()` in `@insurance-poc/utils`.
 * Returns the API failure when the token is missing, and does not continue.
 */
export async function fetchApigeeGatewayToken(): Promise<
  { token: string } | { error: AuthActionResponse }
> {
  const result = await fetchApigeeJwtToken(authUrls.apigeeJwt);
  if (!result.ok) {
    return { error: toAuthActionError(result.status, result.message) };
  }
  return { token: result.token };
}

async function postApigeeAuthAction(
  url: string,
  plainBody: unknown,
  action: string,
): Promise<AuthActionResponse> {
  const gateway = await fetchApigeeGatewayToken();
  if ("error" in gateway) return gateway.error;

  const body = { encryptedRequest: await encryptPayload(plainBody) };
  const response = await postAuth(
    url,
    body,
    undefined,
    buildApigeeBearerHeaders(gateway.token),
  );
  return readAuthActionHttp(response, action, true);
}

async function postApigeeForgotPassword(userId: string): Promise<AuthActionResponse> {
  return postApigeeAuthAction(authUrls.forgotPassword, { userId }, "Forgot password");
}

export async function fetchForgotPassword(
  request: ForgotPasswordRequest,
): Promise<AuthActionResponse> {
  const userId = request.userId.trim();
  return resolveAuth(
    () => mockForgotPassword(userId),
    () =>
      isApigeeMode()
        ? postApigeeForgotPassword(userId)
        : postAuthAction(authUrls.forgotPassword, { userId }, "Forgot password"),
  );
}

function mockResetPassword(token: string, newPassword: string): AuthActionResponse {
  const known = resetPasswordMock.knownTokens.includes(token);
  if (!known) return asAuthAction(resetPasswordMock.failure);
  if (!meetsPasswordPolicy(newPassword)) {
    return asAuthAction(changePasswordMock.policyFailure);
  }
  return asAuthAction(resetPasswordMock.success);
}

export async function fetchResetPassword(
  request: ResetPasswordRequest,
): Promise<AuthActionResponse> {
  const token = request.token.trim();
  return resolveAuth(
    () => mockResetPassword(token, request.newPassword),
    () =>
      isApigeeMode()
        ? postApigeeAuthAction(
            authUrls.resetPassword,
            { token, newPassword: request.newPassword },
            "Reset password",
          )
        : postAuthAction(
            authUrls.resetPassword,
            { token, newPassword: request.newPassword },
            "Reset password",
          ),
  );
}

function mockChangePassword(request: ChangePasswordRequest): AuthActionResponse {
  const meetsPolicy =
    meetsPasswordPolicy(request.oldPassword) && meetsPasswordPolicy(request.newPassword);
  const payload = meetsPolicy ? changePasswordMock.success : changePasswordMock.policyFailure;
  return asAuthAction(payload);
}

function mockLogout(userId: string, sessionId: string): AuthActionResponse {
  const payload =
    userId.trim().length > 0 && sessionId.trim().length > 0
      ? logoutMock.success
      : logoutMock.failure;
  return asAuthAction(payload);
}

async function postApigeeLogout(
  payload: { userId: string; sessionId: string },
  token: string,
): Promise<AuthActionResponse> {
  console.log("[loginService] Logout payload before encryption:", "POST", authUrls.logout, payload);
  const body = { encryptedRequest: await encryptPayload(payload) };
  const response = await postAuth(
    authUrls.logout,
    body,
    undefined,
    buildApigeeBearerHeaders(token),
  );
  return readAuthActionHttp(response, "Logout", true);
}

export async function fetchLogout(): Promise<AuthActionResponse> {
  const userId = getSessionUser()?.username?.trim() ?? "";
  const sessionId = getSessionId()?.trim() ?? "";
  return resolveAuth(
    () => mockLogout(userId, sessionId),
    () => {
      const token = getToken()?.trim() ?? "";
      if (token.length === 0 || userId.length === 0 || sessionId.length === 0) {
        throw new Error("Sign in before logging out.");
      }
      const payload = { userId, sessionId };
      return isApigeeMode()
        ? postApigeeLogout(payload, token)
        : postAuthAction(authUrls.logout, payload, "Logout", token);
    },
  );
}

async function postApigeeChangePassword(
  payload: ChangePasswordRequest,
  token: string,
): Promise<AuthActionResponse> {
  const body = { encryptedRequest: await encryptPayload(payload) };
  const response = await postAuth(
    authUrls.changePassword,
    body,
    undefined,
    buildApigeeBearerHeaders(token),
  );
  return readAuthActionHttp(response, "Change password", true);
}

export async function fetchChangePassword(
  request: ChangePasswordRequest,
): Promise<AuthActionResponse> {
  return resolveAuth(
    () => {
      const result = mockChangePassword(request);
      if (!result.error) {
        const sessionUsername = getSessionUser()?.username;
        if (sessionUsername) markMockPasswordChanged(sessionUsername);
      }
      return result;
    },
    () => {
      const token = getToken()?.trim() ?? "";
      if (token.length === 0) {
        throw new Error("Sign in before changing your password.");
      }
      const username = request.username.trim();
      if (username.length === 0) {
        throw new Error("Sign in before changing your password.");
      }
      const payload: ChangePasswordRequest = {
        username,
        oldPassword: request.oldPassword,
        newPassword: request.newPassword,
      };
      return isApigeeMode()
        ? postApigeeChangePassword(payload, token)
        : postAuthAction(authUrls.changePassword, payload, "Change password", token);
    },
  );
}

export async function fetchLogin(request: LoginRequest): Promise<LoginResult> {
  return resolveAuth(
    () => mockLogin(request.userId, request.businessType),
    () => realLogin(request),
  );
}

/**
 * Retail/Group guards confirm the login session, then keep the selected business.
 * Mock and real use the same session check so a later endpoint change stays isolated to fetchLogin.
 */
export async function authorizeBusiness(
  userId: string,
  businessType: BusinessType,
): Promise<LoginResult> {
  return resolveAuth(
    () => authorizeFromSession(userId, businessType),
    () => Promise.resolve(authorizeFromSession(userId, businessType)),
  );
}

function authorizeFromSession(
  userId: string,
  businessType: BusinessType,
): LoginResult {
  const token = getToken()?.trim() ?? "";
  const user = getSessionUser();
  if (token.length === 0 || user?.username !== userId) {
    return failure("Session expired. Please sign in again.");
  }

  return {
    status: "SUCCESS",
    message: "Authorized",
    accessToken: token,
    refreshToken: "",
    sessionId: getSessionId()?.trim() ?? "",
    firstLogin: false,
    mustChangePassword: false,
    lastLoginAt: getLastLoginAt()?.trim() ?? "",
    businessType,
    user: {
      username: user.username,
      displayName: user.displayName,
      authorizedBusinessTypes: [businessType],
      roles: [],
    },
  };
}
