import { useRef } from "react";
import { getMasterList } from "@insurance-poc/utils";

/** `misc` master row `type` holding the inbox auto-refresh interval, in seconds. */
export const REFRESH_INBOX_MISC_TYPE = "REFRESH_INBOX";

/**
 * Inbox auto-refresh interval in milliseconds, from the active `misc` / `REFRESH_INBOX` master row
 * (`value`, falling back to `description`, is the number of seconds).
 * Returns `0` (no polling) when the row is missing, inactive or not a positive number.
 */
export function getInboxRefreshIntervalMs(): number {
  const row = getMasterList("misc", REFRESH_INBOX_MISC_TYPE).find(
    (entry) => entry.isActive.trim().toUpperCase() !== "N",
  );
  const seconds = Number(row?.value ?? row?.description);
  if (!Number.isFinite(seconds) || seconds <= 0) return 0;
  return seconds * 1000;
}

type InboxQueryState = {
  isLoading: boolean;
  isError: boolean;
  data?: unknown;
  fulfilledTimeStamp?: number;
};

/**
 * Loader flag for an inbox role-list query: true on first load, and while the data is still the
 * cached result from before this visit (so completed tasks are never shown). Background polling
 * refreshes do not count, so the table keeps its filters/page while refreshing.
 */
export function useInboxLoading(query: Readonly<InboxQueryState>): boolean {
  const mountedAt = useRef(Date.now());
  const staleFromPreviousVisit =
    query.data !== undefined &&
    !query.isError &&
    (query.fulfilledTimeStamp ?? 0) < mountedAt.current;
  return query.isLoading || staleFromPreviousVisit;
}
