import { describe, expect, it } from "vitest";
import { fetchMedicalTpaDrs, submitMedicalTpaServiceProvider } from "./tpaService";

describe("Retail TPA service", () => {
  it("loads the mock case for the application number that was searched", async () => {
    const record = await fetchMedicalTpaDrs("OS11111111");
    expect(record?.applicationNo).toBe("OS11111111");
    expect(record?.details.Application_no).toBe("OS11111111");
    expect(record?.failureReason).toBe("Provider API timed out");
  });

  it("returns the realign success message in mock mode", async () => {
    const result = await submitMedicalTpaServiceProvider({
      applicationNo: "OS11111111",
      serviceProvider: "SP1",
      reason: "R1",
      remarks: "check",
    });
    expect(result).toEqual({
      message: "Service provider details submitted successfully.",
      redirectToInbox: true,
    });
  });
});
