const DRAFT_KEY = "vendorCmoDecisionDraft";

/** Temporary Vendor CMO remarks, decision, and assign-to for one decision-table row. */
export type VendorCmoDecisionDraft = {
  remarks: string;
  decision: string;
  assignTo: string;
  medicalTest: string;
  sectionKey: string;
};

const DRAFT_FIELDS = ["remarks", "decision", "assignTo", "medicalTest", "sectionKey"] as const;

function readStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage;
}

function isDraft(value: unknown): value is VendorCmoDecisionDraft {
  if (!value || typeof value !== "object") return false;
  const draft = value as Record<string, unknown>;
  return DRAFT_FIELDS.every((key) => typeof draft[key] === "string");
}

export function readVendorCmoDecisionDrafts(): Record<string, VendorCmoDecisionDraft> {
  const raw = readStorage()?.getItem(DRAFT_KEY);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const drafts: Record<string, VendorCmoDecisionDraft> = {};
    for (const [id, value] of Object.entries(parsed)) {
      if (id.trim().length === 0 || !isDraft(value)) continue;
      drafts[id] = value;
    }
    return drafts;
  } catch {
    return {};
  }
}

export function writeVendorCmoDecisionDrafts(drafts: Record<string, VendorCmoDecisionDraft>): void {
  const storage = readStorage();
  if (!storage) return;
  if (Object.keys(drafts).length === 0) {
    storage.removeItem(DRAFT_KEY);
    return;
  }
  storage.setItem(DRAFT_KEY, JSON.stringify(drafts));
}

export function saveVendorCmoDecisionDraft(rowId: string, draft: VendorCmoDecisionDraft): void {
  const id = rowId.trim();
  if (id.length === 0) return;
  const drafts = readVendorCmoDecisionDrafts();
  drafts[id] = draft;
  writeVendorCmoDecisionDrafts(drafts);
}

export function clearVendorCmoDecisionDrafts(): void {
  readStorage()?.removeItem(DRAFT_KEY);
}

let pageUnloading = false;
let openScreens = 0;

function bindLeaveGuards(): void {
  if (typeof window === "undefined") return;
  window.addEventListener("beforeunload", () => {
    pageUnloading = true;
  });
  window.addEventListener("pageshow", () => {
    pageUnloading = false;
  });
}

bindLeaveGuards();

/**
 * Keeps the draft across a refresh. A real navigation unmounts the screen and then clears it.
 * React Strict Mode's extra unmount does not clear, because the screen mounts again first.
 */
export function retainVendorCmoDecisionDraft(): () => void {
  openScreens += 1;
  return () => {
    openScreens -= 1;
    queueMicrotask(() => {
      if (openScreens > 0 || pageUnloading) return;
      clearVendorCmoDecisionDrafts();
    });
  };
}
