import { useMemo, useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  CustomBox,
  CustomButton,
  CustomDialog,
  CustomLoader,
  CustomSelect,
  CustomSnackbar,
  CustomTable,
  CustomTabs,
  CustomTextField,
  CustomTypography,
  DeleteIcon,
  type Column,
  type TabItem,
} from "@insurance-poc/ui";
import {
  getDrsRoleLabel,
  getDrsRoleType,
  getMasterList,
  readApiErrorMessage,
} from "@insurance-poc/utils";
import { ApplicantBanner, type RowDetailsOptions } from "@insurance-poc/common/applicant-banner";
import { QuickLinksModule, type QuickLinkItem } from "@insurance-poc/common/quick-links";
import {
  RequirementMgmt,
  isNewRequirement,
  type RequirementItem,
} from "@insurance-poc/common/requirement-mgmt";
import { getRetailDrsTaskConfig } from "../../config/drsTaskConfig";
import { FieldCard, type FieldData } from "@insurance-poc/common/field-card";
import { useGetRetailDrsQuery, useSaveRetailDrsRequirementsMutation } from "../../services/drsApi";
import { withProposalFormLink } from "./cuwQuickLinks";
import { requirementStatusOrder, requirementStatusVariants } from "./requirementData";

/** Requirement save `lob` for Retail (see `resolveBreRetriggerLob` in `apps/common`). */
const RETAIL_LOB = "R";

// Row 0 is the member line (Name / App No. are shown in the banner header); row 1 is the product line (bold); row 2 is Riders.
const PRELOGIN_BANNER_OPTIONS: RowDetailsOptions = {
  emphasisRowIds: [1],
  valueOnlyRowIds: [0],
  skipFieldNames: ["Name", "App No.", "App No"],
  rowLabels: { 2: "Riders" },
};

/** Quick links shown on the PreLogin DRS. Requirement Management opens a dialog, Previous Policy opens its page; Proposal Form & Documents opens the DRS link in a new tab. */
const PRELOGIN_QUICK_LINKS: QuickLinkItem[] = [
  { id: "proposal-documents", label: "View Documents" },
  { id: "requirement-mgmt", label: "Requirement Management" },
  { id: "previous-policy", label: "Previous Policy" },
];

function readQueryError(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    if ("error" in error && typeof error.error === "string" && error.error.length > 0) {
      return error.error;
    }
    if ("message" in error && typeof error.message === "string" && error.message.length > 0) {
      return error.message;
    }
  }
  return "Unable to load the Retail DRS.";
}

type PreLoginTab = "personal" | "medical" | "documents";

const PRELOGIN_TABS: TabItem<PreLoginTab>[] = [
  { key: "personal", label: "Personal" },
  { key: "medical", label: "Medical" },
  { key: "documents", label: "Documents" },
];

// Static values from the approved design; no PreLogin personal-details API field mapping is available yet.
const PERSONAL_FIELDS: FieldData[] = [
  { label: "Profile Type", value: "Individual" },
  { label: "Customer Type", value: "New Customer" },
  { label: "Name", value: "Rudra Prakash Sangha" },
  { label: "DOB", value: "14 Feb 1986" },
  { label: "Gender", value: "Male" },
  { label: "Occupation", value: "Salaried" },
  { label: "Company Name", value: "Sangha Technologies Pvt. Ltd." },
  { label: "Website", value: "https://sanghatech.example.com" },
  { label: "LinkedIn Profile", value: "Not provided" },
  { label: "Designation", value: "Senior Manager" },
  { label: "Earned Income", value: "₹18,00,000 per annum" },
  { label: "PEP", value: "No" },
  { label: "Proposer Name", value: "Rudra Prakash Sangha" },
  { label: "PAN", value: "ABCDE1234F" },
  { label: "Mobile No", value: "+91 98765 43210" },
  { label: "Email ID", value: "rudra.sangha@example.com" },
  { label: "Insurance Type", value: "Life Insurance" },
  { label: "Record Type", value: "New Business" },
];

// Static values from the approved design; no PreLogin medical API field mapping is available yet.
const MEDICAL_FIELDS: FieldData[] = [
  { label: "Past Medical History", value: "Appendectomy in 2012; recovered without complications." },
  { label: "Current Medical History", value: "No ongoing illness or regular medication reported." },
  { label: "Medical Remarks", value: "Routine medical examination pending. No current symptoms reported." },
];

interface PreLoginDocumentRow {
  id: string;
  document: string;
  required: "Yes" | "No";
}

// Static values from the approved design; no PreLogin documents API field mapping is available yet.
const DOCUMENT_ROWS: PreLoginDocumentRow[] = [
  { id: "1", document: "INDIVIDUAL AL ITR OF LAST 3 ASSESSMENT YEARS", required: "Yes" },
  { id: "2", document: "INDIVIDUAL CA CERTIFIED COMPUTATION OF INCOME", required: "No" },
  { id: "3", document: "ITR OF FIRM OF LAST 3 ASSESSMENT YEARS", required: "Yes" },
  { id: "4", document: "CA CERTIFIED COMPUTATION OF INCOME OF FIRM", required: "Yes" },
  { id: "5", document: "AUDITED ACCOUNTS OF THE FIRM OF LAST 3 ASSESSMENT YEARS", required: "Yes" },
  { id: "6", document: "BENEFICIARY OWNERSHIP DECLARATION", required: "No" },
  { id: "7", document: "BOARD RESOLUTION", required: "Yes" },
  { id: "8", document: "COI", required: "Yes" },
  { id: "9", document: "MOA, AOA", required: "No" },
  { id: "10", document: "ENDORSEMENT 1 AND 2", required: "Yes" },
  { id: "11", document: "KEYMAN QUESTIONNAIRE", required: "Yes" },
];

const DOCUMENT_COLUMNS: Column<PreLoginDocumentRow>[] = [
  { key: "document", header: "Documents", width: "85%" },
  { key: "required", header: "Required", width: "15%" },
];

/** `misc` master `type` holding the PreLogin decision options. */
const PRELOGIN_DECISION_MISC_TYPE = "PRELOGIN_TERM_DESC";

function DecisionField({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <CustomBox sx={{ px: 2, py: 1.5, borderRight: "1px solid #e4dedb", minWidth: 0 }}>
      <CustomTypography sx={{ mb: 0.75, fontSize: "12px", fontWeight: 700, color: "#7b716c" }}>
        {label}
      </CustomTypography>
      {children}
    </CustomBox>
  );
}

// Placeholder profile image (inline SVG).
const PROFILE_IMAGE_URL = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#302a27"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.2 3.6-7 8-7s8 2.8 8 7z"/></svg>',
)}`;

/** Retail DRS for `roleType` `PRELOGIN_TASK`. */
const PreLoginUser = () => {
  const { applicationNo: applicationNoParam } = useParams();
  const applicationNo = applicationNoParam?.trim() ?? "";
  const navigate = useNavigate();
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);
  const [requirementOpen, setRequirementOpen] = useState(false);

  const decisionOptions = useMemo(
    () =>
      getMasterList("misc", PRELOGIN_DECISION_MISC_TYPE)
        .filter((entry) => entry.isActive === "Y")
        .map((entry) => ({
          label: entry.description,
          value: entry.code,
        })),
    [],
  );
  const [activeTab, setActiveTab] = useState<PreLoginTab>("personal");
  const [financialDecision, setFinancialDecision] = useState("");
  const [medicalDecision, setMedicalDecision] = useState("");
  const [uwRemarks, setUwRemarks] = useState("");

  const drsTaskConfig = getRetailDrsTaskConfig(getDrsRoleType());
  const drsQueryArg = { applicationNo, ...drsTaskConfig };
  const drs = useGetRetailDrsQuery(drsQueryArg, {
    skip: applicationNo.length === 0,
    // Always hit the DRS API when the screen mounts instead of serving the cached result.
    refetchOnMountOrArgChange: true,
  });
  const [saveRetailDrsRequirements] = useSaveRetailDrsRequirementsMutation();

  const handleSaveRequirements = async (updatedRequirements: RequirementItem[]) => {
    try {
      await saveRetailDrsRequirements({
        applicationNo,
        roleType: drsTaskConfig.roleType,
        screenType: drsTaskConfig.screenType,
        businessType: drsTaskConfig.businessType,
        lob: RETAIL_LOB,
        requirements: updatedRequirements,
        initialRequirements: drs.data?.requirements,
        queryArg: drsQueryArg,
      }).unwrap();
      setSnackbarMessage("Requirements saved successfully.");
    } catch (reason: unknown) {
      setSnackbarMessage(readApiErrorMessage(reason) || "Failed to save requirements.");
    }
  };

  if (drs.isLoading) {
    return <CustomLoader message="Loading application" />;
  }

  if (drs.isError || !drs.data) {
    return (
      <CustomBox sx={{ p: 2 }}>
        <CustomTypography>{readQueryError(drs.error)}</CustomTypography>
      </CustomBox>
    );
  }

  return (
    <CustomBox
      sx={{
        position: "relative",
        minHeight: "100%",
        p: 2,
        display: "flex",
        gap: 2,
        flexDirection: "column",
      }}
    >
      <ApplicantBanner
        photoUrl={PROFILE_IMAGE_URL}
        name={drs.data.applicantName}
        applicationNo={drs.data.applicationNo}
        applicationLabel={`Pre Login ID - ${drs.data.applicationNo || "-"}`}
        rowDetails={drs.data.rowDetails}
        rowDetailsOptions={PRELOGIN_BANNER_OPTIONS}
      />

      <QuickLinksModule
        items={withProposalFormLink(PRELOGIN_QUICK_LINKS, drs.data.proposalFormLink)}
        applicationNo={applicationNo}
        roleType={getDrsRoleLabel()}
        onNavigate={(path) => {
          void navigate(path);
        }}
        onNotify={(message) => setSnackbarMessage(message)}
        title="Quick Links"
        dialogItemIds={["requirement-mgmt"]}
        onDialogItemClick={() => setRequirementOpen(true)}
      />

      <CustomDialog
        open={requirementOpen}
        onClose={() => setRequirementOpen(false)}
        title="Requirement Management"
        maxWidth="xl"
        fullWidth
      >
        <CustomBox sx={{ p: 1 }}>
          <RequirementMgmt
            applicationKey={applicationNo}
            requirements={drs.data.requirements}
            statusOrder={requirementStatusOrder}
            statusVariants={requirementStatusVariants}
            fieldOptions={{
              profile: drs.data.profileOptions,
            }}
            addButton={{
              label: "+ Add Requirement",
              onClick: () => console.log("Add Requirement clicked"),
            }}
            rowActions={[
              {
                key: "delete",
                label: "Remove requirement",
                icon: <DeleteIcon width={16} height={16} />,
                tone: "danger",
                hidden: (row) => !isNewRequirement(row),
                onClick: (row, { removeRow }) => {
                  console.log("Delete requirement", row.id);
                  removeRow();
                },
              },
            ]}
            onSave={handleSaveRequirements}
          />
        </CustomBox>
      </CustomDialog>

      <CustomTabs tabs={PRELOGIN_TABS} value={activeTab} onChange={setActiveTab} sx={{ alignSelf: "center" }} />

      {activeTab === "personal" && (
        <CustomBox sx={{ borderRadius: "8px", "&& > *": { backgroundColor: "#ffffff" } }}>
          <FieldCard title="Personal" fields={PERSONAL_FIELDS} columns={5} />
        </CustomBox>
      )}

      {activeTab === "medical" && (
        <CustomBox sx={{ borderRadius: "8px", "&& > *": { backgroundColor: "#ffffff" } }}>
          <FieldCard title="Medical" fields={MEDICAL_FIELDS} columns={3} />
        </CustomBox>
      )}

      {activeTab === "documents" && (
        <CustomTable<PreLoginDocumentRow>
          columns={DOCUMENT_COLUMNS}
          data={DOCUMENT_ROWS}
          getRowId={(row) => row.id}
        />
      )}

      <CustomBox
        component="section"
        aria-label="PreLogin Decision"
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "1fr 1fr 1fr 2fr auto" },
          alignItems: "stretch",
          border: "1px solid #e4dedb",
          borderLeft: (theme) => `4px solid ${theme.palette.primary.main}`,
          borderRadius: "10px",
          backgroundColor: "#ffffff",
          overflow: "hidden",
        }}
      >
        <DecisionField label="Approval Required">
          <CustomTextField
            fullWidth
            value={"Finance and Medical"}
            disabled={true}
            sx={{
              "& .MuiOutlinedInput-root.Mui-disabled": { backgroundColor: "#f5f2ef" },
            }}
          />
        </DecisionField>

        <DecisionField label="Financial Decision">
          <CustomSelect
            placeholder="Select Decision"
            options={decisionOptions}
            value={financialDecision}
            onChange={setFinancialDecision}
          />
        </DecisionField>

        <DecisionField label="Medical Decision">
          <CustomSelect
            placeholder="Select Decision"
            options={decisionOptions}
            value={medicalDecision}
            onChange={setMedicalDecision}
          />
        </DecisionField>

        <DecisionField label="UW Remarks">
          <CustomTextField
            fullWidth
            multiline
            // minRows={2}
            placeholder="Enter remarks"
            value={uwRemarks}
            onChange={(event) => setUwRemarks(event.target.value)}
          />
        </DecisionField>

        <CustomBox sx={{ px: 2, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <CustomButton>Submit</CustomButton>
        </CustomBox>
      </CustomBox>

      <CustomSnackbar
        open={Boolean(snackbarMessage)}
        message={snackbarMessage ?? ""}
        onClose={() => setSnackbarMessage(null)}
      />
    </CustomBox>
  );
};

export default PreLoginUser;
