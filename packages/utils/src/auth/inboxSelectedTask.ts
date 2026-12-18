const INBOX_SELECTED_TASK_KEY = "inboxSelectedTask";

function readStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage;
}

/** Last selected inbox bucket/pool key (e.g. `CUW_TASK`, `ALL_CASES`). */
export function getInboxSelectedTask(): string | null {
  const value = readStorage()?.getItem(INBOX_SELECTED_TASK_KEY)?.trim();
  return value && value.length > 0 ? value : null;
}

export function setInboxSelectedTask(taskKey: string): void {
  const trimmed = taskKey.trim();
  if (trimmed.length === 0) {
    readStorage()?.removeItem(INBOX_SELECTED_TASK_KEY);
    return;
  }
  readStorage()?.setItem(INBOX_SELECTED_TASK_KEY, trimmed);
}

export function clearInboxSelectedTask(): void {
  readStorage()?.removeItem(INBOX_SELECTED_TASK_KEY);
}
