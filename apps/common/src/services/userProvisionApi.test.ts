import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { provisionUser, type UserProvisionRequest } from "./userProvisionApi";

const testMode = vi.hoisted(() => ({
  useMock: true,
  userProvisionUrl: "https://example.com/v1/users/ldap/provision",
}));

vi.mock("@insurance-poc/utils", async () => {
  const actual = await vi.importActual<typeof import("@insurance-poc/utils")>("@insurance-poc/utils");
  return {
    ...actual,
    get useMock() {
      return testMode.useMock;
    },
    buildJsonAuthPostHeaders: vi.fn(() => ({
      accept: "*/*",
      "Content-Type": "application/json",
      "X-Apigee-Authorization": "Basic dGVzdDp0ZXN0",
    })),
    userUrls: {
      ...actual.userUrls,
      get userProvision() {
        return testMode.userProvisionUrl;
      },
    },
  };
});

const SAMPLE_REQUEST: UserProvisionRequest = {
  ntid: "IPRU76673",
  emailId: "ramanjineyulu.chennekki@ext.icicilife.com",
  fullName: "Ramanjineyulu Chennekki",
  empCode: "IPRU74573",
  department: "IT SC",
  title: "CONSULTANT",
  location: "Mumbai",
  officeAddress: "Mumbai - Malad Prism Tower",
  accountExpiry: "2027-03-11",
  mobileNumber: "9515919368",
  processApp: "RETAIL",
  roles: ["GROUP_MMT_USER", "group1", "group3"],
  active: true,
  medicalAuthorityGroup: { key: "19", value: "UW authority group 0" },
  nonMedicalAuthorityGroup: { key: "21", value: "UW authority group 2" },
  allocationGroups: [{ key: "16", value: "GROUP_MMT_USER" }],
};

describe("userProvisionApi", () => {
  beforeEach(() => {
    testMode.useMock = true;
    testMode.userProvisionUrl = "https://example.com/v1/users/ldap/provision";
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns mock response when useMock is true", async () => {
    testMode.useMock = true;
    const outcome = await provisionUser(SAMPLE_REQUEST);
    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.data.ntid).toBe("IPRU76673");
      expect(outcome.data.medicalAuthorityGroupId).toBe(19);
      expect(outcome.data.nonMedicalAuthorityGroupId).toBe(21);
      expect(outcome.data.bpmRolesAdded).toEqual(["GROUP_MMT_USER", "group1", "group3"]);
    }
  });

  it("calls fetch with JSON body and returns success when API responds 200", async () => {
    testMode.useMock = false;

    const mockResponse = {
      response_code: 200,
      error: false,
      message: "OK",
      data: {
        ntid: "IPRU76673",
        ldapUser: "Y",
        groupIds: [19, 21, 16],
        groupNames: ["CUW assignment group 1", "UW authority group 0", "UW authority group 2"],
        medicalAuthorityGroupId: 19,
        medicalAuthorityGroupName: "UW authority group 0",
        nonMedicalAuthorityGroupId: 21,
        nonMedicalAuthorityGroupName: "UW authority group 2",
        allocationGroupIds: [16],
        allocationGroupNames: ["CUW assignment group 1"],
        groups: [
          { key: "16", value: "CUW assignment group 1" },
          { key: "19", value: "UW authority group 0" },
          { key: "21", value: "UW authority group 2" },
        ],
        allocationGroups: [{ key: "16", value: "CUW assignment group 1" }],
        availableAllocationGroups: [
          { key: "17", value: "CUW assignment group 2" },
          { key: "18", value: "CUW assignment group 3" },
        ],
        bpmRolesAdded: ["GROUP_MMT_USER"],
      },
    };

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockResponse),
    });
    vi.stubGlobal("fetch", fetchMock);

    const outcome = await provisionUser(SAMPLE_REQUEST);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://example.com/v1/users/ldap/provision",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify(SAMPLE_REQUEST),
      }),
    );
    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.data.ntid).toBe("IPRU76673");
      expect(outcome.data.ldapUser).toBe("Y");
      expect(outcome.data.groupIds).toEqual([19, 21, 16]);
    }
  });

  it("handles error response from API", async () => {
    testMode.useMock = false;

    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      json: () => Promise.resolve({ response_code: 400, error: true, message: "User not found" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const outcome = await provisionUser(SAMPLE_REQUEST);
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.message).toBe("User not found");
    }
  });
});
