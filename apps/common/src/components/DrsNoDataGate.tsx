import { useState, type ReactNode } from "react";
import { useSelector } from "react-redux";
import { isDrsNoDataError } from "../services/drsNoData";
import { ErrorPage } from "./ErrorPage";

type DrsNoDataGateProps = {
  /** `reducerPath` of the line's DRS api (`retailDrsApi` / `groupDrsApi`). */
  apiReducerPath: string;
  children: ReactNode;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** True when a DRS query started after `since` was rejected with the "no data" error. */
function hasNoDataSince(state: unknown, reducerPath: string, since: number): boolean {
  if (!isRecord(state)) return false;
  const api = state[reducerPath];
  if (!isRecord(api) || !isRecord(api.queries)) return false;
  return Object.values(api.queries).some(
    (entry) =>
      isRecord(entry) &&
      entry.status === "rejected" &&
      typeof entry.startedTimeStamp === "number" &&
      entry.startedTimeStamp >= since &&
      isDrsNoDataError(entry.error),
  );
}

/**
 * Wraps a DRS entry page. When any DRS fetch of this visit returns 200 with an empty `membersDetails`,
 * the screen is replaced by the "No data found" error page.
 */
export function DrsNoDataGate({ apiReducerPath, children }: Readonly<DrsNoDataGateProps>) {
  const [mountedAt] = useState(() => Date.now());
  const noData = useSelector((state: unknown) => hasNoDataSince(state, apiReducerPath, mountedAt));
  return noData ? <ErrorPage status="noData" /> : <>{children}</>;
}
