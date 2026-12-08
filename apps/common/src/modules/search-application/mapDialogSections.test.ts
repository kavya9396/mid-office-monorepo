import { describe, expect, it } from "vitest";
import {
  mapSearchApplicationDialogSections,
  mapSearchApplicationSdtRow,
} from "./mapDialogSections";

describe("mapSearchApplicationDialogSections", () => {
  const sections = [
    {
      name: "grievanceHistory",
      label: "Grievance History",
      value: {
        columns: [{ label: "User Name" }],
        rows: [{ userName: "", userRole: "", fupCode: "" }],
      },
    },
    {
      name: "claimAudit",
      label: "Claim Audit",
      value: {
        title: "Claim Audit",
        columns: [{ label: "Policy Number" }],
        rows: [{ policyNumber: "", productCode: "" }],
      },
    },
    {
      name: "specialRemarks",
      label: "Special Remarks",
      value: {
        title: "Special Remarks",
        columns: [{ label: "Comments" }],
        rows: [{ comments: "", updatedDate: "", updatedBy: "" }],
      },
    },
    {
      name: "uwGuidelines",
      label: "UW Guidelines",
      value: {
        reasons: [{ reason: "", remark: "", systemAction: "" }],
      },
    },
    {
      name: "sdtDecision",
      label: "SDT Decision",
      value: {
        fields: [
          { name: "Financial Decision", value: "NON-FSTP" },
          { name: "Medical Decision", value: "STP" },
          { name: "LumiQ Decision", value: "Pending" },
        ],
      },
    },
  ];

  it("maps only non-empty API rows and does not invent cell values", () => {
    const dialogs = mapSearchApplicationDialogSections(sections);
    expect(dialogs.grievanceHistory.rows).toHaveLength(0);
    expect(dialogs.claimAudit.rows).toHaveLength(0);
    expect(dialogs.specialRemarks.rows).toHaveLength(0);
    expect(dialogs.uwGuidelines.rows).toHaveLength(0);
    expect(dialogs.claimAudit.title).toBe("Claim Audit");
    expect(dialogs.uwGuidelines.title).toBe("UW Guidelines");
  });

  it("builds SDT counts from filtered row lengths and decision fields from API", () => {
    const dialogs = mapSearchApplicationDialogSections(sections);
    const sdt = mapSearchApplicationSdtRow(sections, dialogs);
    expect(sdt.financialDecision).toBe("NON-FSTP");
    expect(sdt.medicalDecision).toBe("STP");
    expect(sdt.lumiqDecision).toBe("Pending");
    expect(sdt.grievanceHistoryCount).toBe(0);
    expect(sdt.claimAuditCount).toBe(0);
  });
});