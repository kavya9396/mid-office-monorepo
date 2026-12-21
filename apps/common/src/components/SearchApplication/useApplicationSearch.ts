import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  searchApplicationAndCache,
  searchApplicationApi,
} from "../../modules/search-application/searchApplicationService";
import { APP_NO_PATTERN } from "./SearchApplicationDialog";
import { isInboxPathname, openSearchApplication } from "./openSearchApplication";

export const APPLICATION_NO_HINT = "Enter exactly 10 or 15 letters or numbers.";

/** Validates the application number, calls the search API, then opens the Search Application page. */
export function useApplicationSearch() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const search = async (raw: string): Promise<boolean> => {
    if (loading) return false;
    const applicationNo = raw.trim();
    if (!APP_NO_PATTERN.test(applicationNo)) {
      setError(`${APPLICATION_NO_HINT} No spaces or special characters.`);
      return false;
    }
    setLoading(true);
    try {
      // Same tab (Inbox): keep the result so the page does not call the API again.
      // New tab: the other tab has its own memory, so only check the application exists here.
      if (isInboxPathname(pathname)) await searchApplicationAndCache(applicationNo);
      else await searchApplicationApi(applicationNo);
      openSearchApplication(navigate, pathname, applicationNo);
      return true;
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Unable to search the application.");
      return false;
    } finally {
      setLoading(false);
    }
  };

  return { search, loading, error, clearError: () => setError("") };
}
