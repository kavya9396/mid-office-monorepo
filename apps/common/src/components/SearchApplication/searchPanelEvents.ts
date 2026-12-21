/** Dispatched on `window` to open the centred search panel (see `SearchPanelShortcut`). */
export const OPEN_SEARCH_PANEL_EVENT = "app:open-search-panel";

export function openSearchPanel(): void {
  window.dispatchEvent(new Event(OPEN_SEARCH_PANEL_EVENT));
}
