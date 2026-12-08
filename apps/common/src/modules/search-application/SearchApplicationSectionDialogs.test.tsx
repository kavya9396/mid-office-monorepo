import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderUi } from "../../test/renderUi";
import {
  SearchApplicationSectionDialogs,
  type SearchApplicationSectionDialogKey,
} from "./SearchApplicationSectionDialogs";
import type { SearchApplicationDialogSections } from "./mapDialogSections";

const sectionsWithRows: SearchApplicationDialogSections = {
  grievanceHistory: {
    title: "Grievance History",
    columns: [{ key: "userName", header: "User Name" }],
    rows: [
      {
        userName: "UW001",
        fupCode: "F1",
        profile: "UW",
        grievanceRemarks: "Note",
        tpaRemark: "TPA",
        raisedDate: "01/01/2026",
        updatedDate: "",
        raisedBy: "",
        updatedBy: "",
      },
    ],
  },
  claimAudit: {
    title: "Claim Audit",
    columnHeaders: {},
    rows: [
      {
        id: "1",
        policyNo: "POL1",
        productCode: "P",
        claimKey: "K",
        canonicalId: "C",
        patientName: "Name",
        ailment: "A",
        claimType: "T",
        subType: "S",
        intimationDate: "d",
        doa: "d",
        dod: "d",
        status: "Approved",
      },
    ],
  },
  specialRemarks: {
    title: "Special Remarks",
    columnHeaders: {},
    rows: [{ id: "1", comments: "C", updatedDate: "d", updatedBy: "U" }],
  },
  uwGuidelines: {
    title: "UW Guidelines",
    rows: [
      {
        reason: "R",
        remark: "M",
        systemAction: "A",
        justificationReason: "J",
        justificationRemark: "JR",
      },
    ],
  },
};

function renderOpen(dialog: SearchApplicationSectionDialogKey) {
  renderUi(
    <SearchApplicationSectionDialogs
      sections={sectionsWithRows}
      open={dialog}
      onClose={() => undefined}
    />,
  );
}

describe("SearchApplicationSectionDialogs", () => {
  it.each(["claimAudit", "specialRemarks", "grievanceHistory"] as const)(
    "does not show Validate or Action columns when %s has rows",
    (dialog) => {
    renderOpen(dialog);
    expect(screen.queryByRole("button", { name: "Validate" })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Action" })).not.toBeInTheDocument();
    },
  );

  it("does not show Save or Close footer actions on UW Guidelines when rows exist", () => {
    renderOpen("uwGuidelines");
    expect(screen.queryByRole("button", { name: "Confirm & Submit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Close" })).not.toBeInTheDocument();
    expect(screen.getByText("R")).toBeInTheDocument();
  });
});