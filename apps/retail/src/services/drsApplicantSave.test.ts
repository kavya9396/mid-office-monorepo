import { describe, expect, it } from "vitest";
import type { CvtEditApplicantValues } from "../modules/drs/CvtEditApplicantDialog";
import { buildRetailApplicantSavePayload } from "./drsApi";

const EMPTY_EDIT: CvtEditApplicantValues = {
  dob: "",
  gender: "",
  residentialStatus: "",
  panNumber: "",
  panFlag: "",
  pranNumber: "",
  identityProof: "",
  ageProof: "",
  addressProof: "",
  communicationPincode: "",
  permanentPincode: "",
};

describe("Retail DRS applicant save payload (real API contract)", () => {
  it("sends CPT NMR roleType and screenType on PUT drs-data", () => {
    const { payload } = buildRetailApplicantSavePayload({
      applicationNo: "APP-100",
      applicantId: "lifeassured1",
      partyId: "party-1",
      memberType: "lifeassured1",
      values: { ...EMPTY_EDIT, gender: "M" },
      initialValues: EMPTY_EDIT,
      roleType: "CPT_DATA_ENTRY_NMR_TASK",
      screenType: "CPT_DE_NMR",
      businessType: "RETAIL",
      userId: "UW001",
      queryArg: {
        applicationNo: "APP-100",
        roleType: "CPT_DATA_ENTRY_NMR_TASK",
        screenType: "CPT_DE_NMR",
        businessType: "RETAIL",
      },
    });

    expect(payload).toEqual({
      applicationNo: "APP-100",
      userId: "UW001",
      roleType: "CPT_DATA_ENTRY_NMR_TASK",
      screenType: "CPT_DE_NMR",
      businessType: "RETAIL",
      data: {
        membersDetails: [
          {
            memberType: "lifeassured1",
            partyId: "party-1",
            sections: [
              {
                name: "applicantProfile",
                value: {
                  personal_kyc: {
                    groups: [[{ key: "proposerSummary.gender", label: "Gender", value: "M" }]],
                  },
                },
              },
            ],
          },
        ],
      },
    });
  });

  it("sends CPT MR roleType and screenType with changed pincode under contact_and_address", () => {
    const { payload, keysSent } = buildRetailApplicantSavePayload({
      applicationNo: "APP-200",
      applicantId: "proposer",
      partyId: "party-2",
      memberType: "proposer",
      values: { ...EMPTY_EDIT, communicationPincode: "110001" },
      initialValues: EMPTY_EDIT,
      roleType: "CPT_DATA_ENTRY_MR_TASK",
      screenType: "CPT_DE_MR",
      businessType: "RETAIL",
      userId: "UW002",
      queryArg: {
        applicationNo: "APP-200",
        roleType: "CPT_DATA_ENTRY_MR_TASK",
        screenType: "CPT_DE_MR",
        businessType: "RETAIL",
      },
    });

    expect(payload.roleType).toBe("CPT_DATA_ENTRY_MR_TASK");
    expect(payload.screenType).toBe("CPT_DE_MR");
    expect(keysSent).toEqual(["address.communication.pinCode"]);
    expect(payload.data.membersDetails[0].sections[0]).toEqual({
      name: "applicantProfile",
      value: {
        contact_and_address: {
          value: [
            {
              label: "Communication Address",
              value: [{ key: "address.communication.pinCode", label: "Pincode", value: "110001" }],
            },
          ],
        },
      },
    });
  });

  it("includes only fields that changed from initialValues", () => {
    const initial: CvtEditApplicantValues = {
      ...EMPTY_EDIT,
      panNumber: "AAAAA1111A",
      dob: "1990-01-01",
    };
    const { payload, keysSent } = buildRetailApplicantSavePayload({
      applicationNo: "APP-1",
      applicantId: "lifeassured1",
      partyId: "p1",
      values: { ...initial, panNumber: "BBBBB2222B" },
      initialValues: initial,
      roleType: "CPT_DATA_ENTRY_NMR_TASK",
      screenType: "CPT_DE_NMR",
      businessType: "RETAIL",
      userId: "u1",
      queryArg: {
        applicationNo: "APP-1",
        roleType: "CPT_DATA_ENTRY_NMR_TASK",
        screenType: "CPT_DE_NMR",
        businessType: "RETAIL",
      },
    });

    expect(keysSent).toEqual(["kycDetails.panNumber"]);
    const groups = (
      payload.data.membersDetails[0].sections[0].value as {
        personal_kyc: { groups: { key: string }[][] };
      }
    ).personal_kyc.groups[0];
    expect(groups).toHaveLength(1);
    expect(groups[0]?.key).toBe("kycDetails.panNumber");
  });
});