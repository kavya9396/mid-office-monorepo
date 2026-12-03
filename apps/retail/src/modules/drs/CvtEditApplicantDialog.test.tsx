import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { setMasterData } from "@insurance-poc/utils";
import { renderUi } from "../../test/renderUi";
import { CvtEditApplicantDialog, type CvtEditApplicantValues } from "./CvtEditApplicantDialog";

const initialValues: CvtEditApplicantValues = {
  dob: "1990-01-01",
  gender: "M",
  residentialStatus: "RES",
  panNumber: "ABCDE1234F",
  panFlag: "Verified",
  pranNumber: "123456789012",
  identityProof: "PASSPORT",
  ageProof: "PAN",
  addressProof: "AADHAAR",
  communicationPincode: "110001",
  permanentPincode: "110001",
};

describe("CvtEditApplicantDialog", () => {
  beforeEach(() => {
    setMasterData({
      data: {
        gender: [{ code: "M", description: "Male", isActive: "Y", value: "M" }],
        resident_status: [{ code: "RES", description: "Resident", isActive: "Y", value: "RES" }],
        misc: [
          { code: "PASSPORT", description: "Passport", isActive: "Y", type: "IDENTITY", value: "PASSPORT" },
          { code: "PAN", description: "PAN Card", isActive: "Y", type: "AGE", value: "PAN" },
          { code: "AADHAAR", description: "Aadhaar Card", isActive: "Y", type: "ADDRESS", value: "AADHAAR" },
        ],
      },
      unknownTypes: [],
    });
  });

  it("disables DOB calendar and Gender select when isDobGenderDisabled is true", () => {
    renderUi(
      <CvtEditApplicantDialog
        initialValues={initialValues}
        onClose={vi.fn()}
        onSave={vi.fn()}
        isDobGenderDisabled={true}
      />,
    );

    // DOB date field
    const dobInput = screen.getByRole("textbox", { name: /choose date/i });
    expect(dobInput).toBeDisabled();

    // Gender select is the first select in the dialog
    const genderSelect = screen.getAllByRole("combobox")[0];
    expect(genderSelect).toHaveAttribute("aria-disabled", "true");
  });

  it("enables DOB calendar and Gender select when isDobGenderDisabled is false", () => {
    renderUi(
      <CvtEditApplicantDialog
        initialValues={initialValues}
        onClose={vi.fn()}
        onSave={vi.fn()}
        isDobGenderDisabled={false}
      />,
    );

    const dobInput = screen.getByRole("textbox", { name: /choose date/i });
    expect(dobInput).not.toBeDisabled();

    const genderSelect = screen.getAllByRole("combobox")[0];
    expect(genderSelect).not.toHaveAttribute("aria-disabled", "true");
  });
});
