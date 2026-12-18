import { beforeEach, describe, expect, it } from "vitest";
import { setMasterData } from "@insurance-poc/utils";
import { getInboxRefreshIntervalMs } from "../modules/inbox/inboxRefresh";

function setRefreshRow(row: { value: string | null; description?: string; isActive?: string } | null) {
  setMasterData({
    data: {
      misc: row
        ? [
            {
              code: "REFRESH_INBOX",
              description: row.description ?? "",
              value: row.value,
              isActive: row.isActive ?? "Y",
              type: "REFRESH_INBOX",
            },
          ]
        : [],
    },
    unknownTypes: [],
  });
}

describe("getInboxRefreshIntervalMs", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("converts the REFRESH_INBOX seconds value to milliseconds", () => {
    setRefreshRow({ value: "30" });
    expect(getInboxRefreshIntervalMs()).toBe(30_000);
  });

  it("falls back to description when value is empty", () => {
    setRefreshRow({ value: null, description: "45" });
    expect(getInboxRefreshIntervalMs()).toBe(45_000);
  });

  it("returns 0 (no polling) when the row is missing, inactive or invalid", () => {
    expect(getInboxRefreshIntervalMs()).toBe(0);
    setRefreshRow(null);
    expect(getInboxRefreshIntervalMs()).toBe(0);
    setRefreshRow({ value: "30", isActive: "N" });
    expect(getInboxRefreshIntervalMs()).toBe(0);
    setRefreshRow({ value: "abc" });
    expect(getInboxRefreshIntervalMs()).toBe(0);
    setRefreshRow({ value: "0" });
    expect(getInboxRefreshIntervalMs()).toBe(0);
  });
});
