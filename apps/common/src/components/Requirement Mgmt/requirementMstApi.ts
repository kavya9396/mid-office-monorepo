import {
  applyBusinessApiAuthHeaders,
  getToken,
  masterUrls,
  prepareApigeeMasterRequest,
  unwrapApigeeMasterResponse,
  useMock,
} from "@insurance-poc/utils";
import type {
  RequirementMstEntry,
  RequirementMstLevelResult,
  RequirementMstRequest,
} from "./requirementMstTypes";
import cascadeMock from "./mock/requirementMstCascade.json";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

function readText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function readRequirementEntries(value: unknown): RequirementMstEntry[] {
  if (!Array.isArray(value)) return [];
  const entries: RequirementMstEntry[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    if (readText(item.isActive).toUpperCase() === "N") continue;
    entries.push({
      code: readText(item.code),
      category: readText(item.requirementCategory),
      subCategory: readText(item.requirementSubCategory),
      document: readText(item.document),
      reason: readText(item.reason),
      description: readText(item.description),
      ocrReq: readText(item.ocrReq),
    });
  }
  return entries;
}

function parseRequirementMstPayload(payload: unknown): RequirementMstLevelResult {
  const root = isRecord(payload) ? payload : {};
  const data = isRecord(root.data) ? root.data : root;
  const mst = isRecord(data.requirement_mst) ? data.requirement_mst : {};
  const level = typeof mst.level === "string" ? mst.level.trim().toLowerCase() : "";

  if (level === "category") {
    return {
      level: "category",
      options: readStringList(mst.categories),
      entries: readRequirementEntries(mst.requirements),
    };
  }
  if (level === "subcategory") {
    return { level: "subCategory", options: readStringList(mst.subCategories) };
  }
  if (level === "document") {
    return { level: "document", options: readStringList(mst.documents) };
  }
  if (level === "reason") {
    return { level: "reason", options: readStringList(mst.reasons) };
  }
  if (level === "fupcode") {
    return { level: "fupCode", options: readStringList(mst.fupCodes) };
  }

  const requirements = Array.isArray(mst.requirements) ? mst.requirements : [];
  const first = requirements.find(isRecord);
  const description =
    first && typeof first.description === "string" ? first.description.trim() : "";
  const ocrRaw = first && typeof first.ocrReq === "string" ? first.ocrReq.trim() : "";
  return {
    level: "requirement",
    description,
    ocrStatus: ocrRaw.length > 0 ? ocrRaw : "-",
  };
}

/** Mock of the masters POST response for a team (same shape as the real API). */
function mockPayload(request: RequirementMstRequest): unknown {
  const team = request.requirementMst.team?.trim() ?? "";
  const byTeam: Record<string, unknown> = cascadeMock.byTeam;
  const requirementMst = byTeam[team] ?? { level: "category", profiles: [], categories: [], requirements: [] };
  return { data: { requirement_mst: requirementMst }, unknownTypes: [] };
}

export function buildRequirementMstRequest(
  selection: RequirementMstRequest["requirementMst"],
): RequirementMstRequest {
  return {
    types: ["requirement_mst"],
    requirementMst: { ...selection },
  };
}

function logRequirementMstTrace(
  mode: "mock" | "api",
  request: RequirementMstRequest,
  wireResponse: unknown,
): void {
  if (!import.meta.env.DEV) return;
  console.info(`[RequirementMgmt] masters POST (${mode})`);
  console.info("[RequirementMgmt] request", request);
  console.info("[RequirementMgmt] response", wireResponse);
}

/** POST `VITE_MASTERS_API` — Requirement Management cascade (login GET flow unchanged). */
export async function fetchRequirementMstLevel(
  request: RequirementMstRequest,
): Promise<RequirementMstLevelResult> {
  if (useMock) {
    await new Promise((resolve) => setTimeout(resolve, 120));
    const payload = mockPayload(request);
    logRequirementMstTrace("mock", request, payload);
    return parseRequirementMstPayload(payload);
  }

  const url = masterUrls.masters;
  if (url.length === 0) {
    throw new Error("VITE_MASTERS_API is not configured.");
  }
  const token = getToken()?.trim() ?? "";
  if (token.length === 0) {
    throw new Error("Sign in before loading requirement masters.");
  }

  const headers = new Headers();
  headers.set("Accept", "application/json");
  headers.set("Content-Type", "application/json");
  applyBusinessApiAuthHeaders(headers);

  const requestBody = await prepareApigeeMasterRequest(request);
  const response = await fetch(url, {
    method: "POST",
    body: JSON.stringify(requestBody),
    headers,
  });
  const text = await response.text();
  if (!response.ok) {
    const message = text.trim().length > 0 ? text.trim() : `Masters request failed (${response.status}).`;
    throw new Error(message);
  }

  let payload: unknown;
  try {
    payload = text.length > 0 ? JSON.parse(text) : null;
  } catch {
    throw new Error("Masters response is not valid JSON.");
  }

  const resolvedPayload = await unwrapApigeeMasterResponse(payload);
  const result = parseRequirementMstPayload(resolvedPayload);
  logRequirementMstTrace("api", request, resolvedPayload);
  return result;
}
