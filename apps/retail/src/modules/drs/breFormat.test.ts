import { describe, expect, it } from "vitest";
import { buildBreRows, formatBreTimestamp, splitDiscrepancies } from "./breFormat";

describe("BRE - timestamp format", () => {
  it("formats a legacy timestamp", () => {
    expect(formatBreTimestamp("14/08/2026, 1108hrs")).toBe("14 Aug 2026, 11:08:00 am");
  });

  it("formats an ISO timestamp", () => {
    expect(formatBreTimestamp("2026-08-14T16:05:09+05:30")).toBe("14 Aug 2026, 04:05:00 pm");
  });

  it("formats a retrigger (Oracle) timestamp", () => {
    expect(formatBreTimestamp("29-DEC-26 04.42.46.000000000 PM")).toBe("29 Dec 2026, 04:42:00 pm");
    expect(formatBreTimestamp("29-DEC-26 12.05.00.000000000 AM")).toBe("29 Dec 2026, 12:05:00 am");
    expect(formatBreTimestamp("29-DEC-26 12.05.00.000000000 PM")).toBe("29 Dec 2026, 12:05:00 pm");
  });

  it("shows midnight and noon on a 12 hour clock", () => {
    expect(formatBreTimestamp("2026-08-14T00:30:00")).toBe("14 Aug 2026, 12:30:00 am");
    expect(formatBreTimestamp("2026-08-14T12:00:00")).toBe("14 Aug 2026, 12:00:00 pm");
  });

  it("returns an empty text for a missing or unknown format", () => {
    expect(formatBreTimestamp()).toBe("");
    expect(formatBreTimestamp("yesterday")).toBe("");
  });
});

describe("BRE - discrepancies", () => {
  it("splits on # and trims", () => {
    expect(splitDiscrepancies("ACR# OCD #PAN")).toEqual(["ACR", "OCD", "PAN"]);
  });

  it("treats a lone dash or blank as no discrepancy", () => {
    expect(splitDiscrepancies("-")).toEqual([]);
    expect(splitDiscrepancies("")).toEqual([]);
  });
});

describe("BRE - comparison rows", () => {
  const initial = { decision: "STP", remarks: "r1", discrepancy: "A#B", timestamp: "2026-08-14T11:08:00" };
  const final = { decision: "Non-STP", remarks: "r2", discrepancy: "A", timestamp: "" };

  it("lists the five BRE rows in order", () => {
    expect(buildBreRows(initial, final).map((row) => row.label)).toEqual([
      "BRE Status",
      "BRE Decision",
      "BRE Remarks",
      "BRE Discrepancy",
      "BRE Timestamp",
    ]);
  });

  it("shows Success only when a decision exists", () => {
    const [status] = buildBreRows(initial, { ...final, decision: "" });
    expect(status.initial).toBe("Success");
    expect(status.final).toBe("");
  });

  it("marks the decision and discrepancy rows for a difference highlight", () => {
    const rows = buildBreRows(initial, final);
    expect(rows[1].diff).toBe("value");
    expect(rows[3].diff).toBe("tokens");
  });
});
