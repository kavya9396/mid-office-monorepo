import { beforeEach, describe, expect, it } from "vitest";
import { setMasterData } from "@insurance-poc/utils";
import { mapCvtApplicants } from "./cvtApplicantData";

const field = (label: string, value: string, key = "") => ({ key, label, value });

function member(overrides: Record<string, unknown> = {}) {
  return {
    memberType: "lifeAssured1",
    partyId: "P-1",
    personal_kyc: {
      groups: [
        [field("Applicant Name", "Ravi Kumar"), field("Date of Birth", "25/07/1990", "proposerSummary.dob")],
        [
          field("PAN Number", "ABCDE1234F", "kycDetails.panNumber"),
          field("Identity Proof Number", "1234"),
          field("CKYC Number", "CK123456"),
        ],
      ],
    },
    contact_and_address: {
      value: [
        { label: "Communication Address", value: [field("City", "Chennai", ""), field("Pin Code", "600001", "address.communication.pinCode")] },
        { label: "Permanent Address", value: [field("Pin Code", "400001", "address.permanent.pinCode")] },
      ],
    },
    ...overrides,
  };
}

describe("CVT - applicant mapping", () => {
  beforeEach(() => sessionStorage.clear());

  it("returns no applicants for a missing member list", () => {
    expect(mapCvtApplicants(undefined)).toEqual({ applicants: [], editValues: {} });
  });

  it("labels a single life assured member as Life Assured", () => {
    const { applicants } = mapCvtApplicants([member()]);
    expect(applicants).toHaveLength(1);
    expect(applicants[0].label).toBe("Life Assured");
    expect(applicants[0].partyId).toBe("P-1");
  });

  it("capitalises the member type when there are several members", () => {
    const { applicants } = mapCvtApplicants([member(), member({ memberType: "proposer" })]);
    expect(applicants.map((a) => a.label)).toEqual(["LifeAssured1", "Proposer"]);
  });

  it("returns one personal field per expected label, with a dash for a missing value", () => {
    const [applicant] = mapCvtApplicants([member()]).applicants;
    expect(applicant.personalFields).toHaveLength(17);
    expect(applicant.personalFields[0]).toEqual({ label: "Applicant Name", value: "Ravi Kumar" });
    expect(applicant.personalFields.find((f) => f.label === "Nationality")?.value).toBe("-");
  });

  it("masks the PAN and identity proof numbers except the last four characters", () => {
    const [applicant] = mapCvtApplicants([member()]).applicants;
    expect(applicant.kycFields.find((f) => f.label === "PAN Number")?.value).toBe("XXXXXX234F");
    expect(applicant.kycFields.find((f) => f.label === "Identity Proof Number")?.value).toBe("XXXX");
    expect(applicant.kycFields.find((f) => f.label === "CKYC Number")?.value).toBe("CK123456");
  });

  it("reads the addresses by label", () => {
    const [applicant] = mapCvtApplicants([member()]).applicants;
    expect(applicant.communicationAddress.find((f) => f.label === "City")?.value).toBe("Chennai");
    expect(applicant.permanentAddress.find((f) => f.label === "Pin Code")?.value).toBe("400001");
    expect(applicant.permanentAddress.find((f) => f.label === "City")?.value).toBe("-");
  });

  it("fills the edit dialog values from the response keys", () => {
    const { editValues } = mapCvtApplicants([member()]);
    expect(editValues.lifeAssured1).toMatchObject({
      dob: "",
      panNumber: "ABCDE1234F",
      communicationPincode: "600001",
      permanentPincode: "400001",
    });
  });

  it("converts an ISO date of birth for the edit dialog", () => {
    const iso = member({
      personal_kyc: { groups: [[field("Date of Birth", "1990-07-25", "proposerSummary.dob")], []] },
    });
    expect(mapCvtApplicants([iso]).editValues.lifeAssured1.dob).toBe("1990-07-25");
  });

  it("maps the gender to its master code", () => {
    setMasterData({
      data: { gender: [{ code: "M", description: "Male", value: "Male", isActive: "Y" }] },
      unknownTypes: [],
    });
    const m = member({
      personal_kyc: { groups: [[field("Gender", "Male", "proposerSummary.gender")], []] },
    });
    expect(mapCvtApplicants([m]).editValues.lifeAssured1.gender).toBe("M");
  });

  it("reads the member from the applicantProfile section when present", () => {
    const wrapped = { sections: [{ name: "applicantProfile", value: member({ partyId: "P-9" }) }] };
    expect(mapCvtApplicants([wrapped]).applicants[0].partyId).toBe("P-9");
  });
});
