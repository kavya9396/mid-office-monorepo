import type { NavigateFunction } from "react-router-dom";
import type { RiskCardData } from "@insurance-poc/common/risk-cards";
import { drsRoutePath } from "@insurance-poc/routes";
import { clearDrsTaskIds, readApiErrorMessage } from "@insurance-poc/utils";

export type CmoPageKind = "missing-id" | "loading" | "not-found" | "ready";

type CmoQueryState = {
  isLoading: boolean;
  isUninitialized: boolean;
  isError: boolean;
  data?: unknown;
};

const RISK_CARD_IDS = ["MEDICAL", "RISK_PARAMETERS"] as const;

export function cmoPageKind(applicationNo: string, query: CmoQueryState): CmoPageKind {
  if (applicationNo.length === 0) return "missing-id";
  if (query.isLoading || query.isUninitialized) return "loading";
  if (query.isError || !query.data) return "not-found";
  return "ready";
}

export function skipCmoDecisionQuery(
  pageKind: CmoPageKind,
  showDecisionTable: boolean,
  applicationNumber: string,
  partyId: string,
): boolean {
  if (pageKind !== "ready") return true;
  if (!showDecisionTable) return true;
  if (applicationNumber.length === 0) return true;
  return partyId.length === 0;
}

export function cmoRiskCards(pageKind: CmoPageKind, cards: readonly RiskCardData[] | undefined): RiskCardData[] {
  if (pageKind !== "ready" || !cards) return [];
  return RISK_CARD_IDS.flatMap((id) => cards.filter((card) => card.id === id));
}

export function cmoDrsPath(applicationNo: string, section?: "medical"): string {
  if (applicationNo.length === 0) return "";
  if (section) return drsRoutePath(applicationNo, section);
  return drsRoutePath(applicationNo);
}

export function queryStatusMessage(isError: boolean, error: unknown): string {
  if (!isError) return "";
  return readApiErrorMessage(error);
}

/** Successful DRS task submit: clear session task context and leave the DRS route (same as DVT / CMO). */
export function completeDrsSubmitAndGoToInbox(navigate: NavigateFunction): void {
  clearDrsTaskIds();
  void navigate("/inbox", { replace: true });
}

export function completeCmoSubmitAndGoToInbox(navigate: NavigateFunction): void {
  completeDrsSubmitAndGoToInbox(navigate);
}
