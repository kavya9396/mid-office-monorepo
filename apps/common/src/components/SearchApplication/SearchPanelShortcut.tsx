import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { SearchApplicationDialog } from "./SearchApplicationDialog";
import { openSearchApplication } from "./openSearchApplication";
import { OPEN_SEARCH_PANEL_EVENT } from "./searchPanelEvents";

/** Mount once per app layout: Ctrl+K (or Cmd+K) and the banner hint open the centred search panel. */
export function SearchPanelShortcut() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(OPEN_SEARCH_PANEL_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(OPEN_SEARCH_PANEL_EVENT, onOpen);
    };
  }, []);

  return (
    <SearchApplicationDialog
      open={open}
      onClose={() => setOpen(false)}
      onSubmit={(applicationNo) => {
        setOpen(false);
        openSearchApplication(navigate, pathname, applicationNo);
      }}
    />
  );
}
