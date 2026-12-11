import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  CustomBox,
  CustomButton,
  CustomLoader,
  CustomMultiSelect,
  CustomSnackbar,
  CustomTable,
  CustomTextField,
  CustomTypography,
  type Column,
} from "@insurance-poc/ui";
import {
  clearDrsTaskIds,
  getDrsRoleLabel,
  getDrsTaskIds,
  getDrsRoleType,
  getMasterList,
  getSessionUser,
  readApiErrorMessage,
} from "@insurance-poc/utils";
import {
  ApplicantBanner,
} from "@insurance-poc/common/applicant-banner";
import { ApplicantProfile } from "@insurance-poc/common/applicant-profile";
import type { LifeAssuredTab } from "@insurance-poc/common/life-assured";
import type { PivvDetailRow } from "@insurance-poc/common/pivv-details";
import { QuickLinksModule } from "@insurance-poc/common/quick-links";
import { pickQuickLinks } from "@insurance-poc/common/quick-link-items";
import { RETAIL_QUICK_LINKS_CONFIG } from "../config/quickLinks.config";
import { withProposalFormLink } from "./cuwQuickLinks";
import { getRetailDrsTaskConfig } from "../../config/drsTaskConfig";
import {
  buildCompleteTaskRequestBody,
  resolveCompleteTaskContext,
} from "@insurance-poc/common/complete-task";
import { useCompleteRetailTaskMutation } from "../../services/completeTaskApi";
import { useGetRetailDrsQuery, useSavePivvUwDecisionMutation } from "../../services/drsApi";
import { CUW_LOB, type PivvUwDecisionRequest } from "../../services/drsService";

// Row 0 is the member line (Name / App No. are shown in the banner header); row 1 is the product line (bold); row 2 is Riders.


/** Quick links the PIVV DRS can open (presence and label come from the DRS `subSections`). Applicant Profile opens a popup; Proposal Form & Documents opens the DRS link in a new tab. */
const quickLinksConfig = RETAIL_QUICK_LINKS_CONFIG.pivv;

/** Applicant Profile popup tabs (same set as the CVT DRS life assured profile). */
const PIVV_PROFILE_TABS: LifeAssuredTab[] = ["imageDetails", "personalKyc", "contactAddress"];

/** `misc` master `type` holding the PIVV decisions. */
const PIVV_DECISION_MISC_TYPE = "PIVV_TERM_DESC";

/** Decision sent to the complete-task API on submit (fixed, not taken from the dropdown). */
const PIVV_SUBMIT_DECISION = "CVT";

function readQueryError(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    if (
      "error" in error &&
      typeof error.error === "string" &&
      error.error.length > 0
    ) {
      return error.error;
    }
    if (
      "message" in error &&
      typeof error.message === "string" &&
      error.message.length > 0
    ) {
      return error.message;
    }
  }
  return "Unable to load the Retail DRS.";
}

const PivvUser = () => {
  const { applicationNo: applicationNoParam } = useParams();
  const applicationNo = applicationNoParam?.trim() ?? "";
  const navigate = useNavigate();

  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);
  const [applicantProfileOpen, setApplicantProfileOpen] = useState(false);
  // Every PIVV_TERM_DESC row shares the same `code`, so the unique `value` is the option value.
  const decisionOptions = useMemo(
    () =>
      getMasterList("misc", PIVV_DECISION_MISC_TYPE)
        .filter((entry) => entry.isActive === "Y")
        .map((entry) => ({ label: entry.description, value: entry.code })),
    [],
  );
  const [decisionByRow, setDecisionByRow] = useState<Record<string, string[]>>({});
  const [remarkByRow, setRemarkByRow] = useState<Record<string, string>>({});
  const [showErrors, setShowErrors] = useState(false);
  const [savePivvUwDecision, savePivvUwDecisionState] = useSavePivvUwDecisionMutation();
  const [completeRetailTask, completeRetailTaskState] = useCompleteRetailTaskMutation();

  const drsTaskConfig = getRetailDrsTaskConfig(getDrsRoleType());
  const drs = useGetRetailDrsQuery(
    { applicationNo, ...drsTaskConfig },
    {
      skip: applicationNo.length === 0,
      // Always hit the DRS API when the screen mounts instead of serving the cached result.
      refetchOnMountOrArgChange: true,
    },
  );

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

  const isDecisionMissing = (row: PivvDetailRow) => (decisionByRow[String(row.id)] ?? []).length === 0;
  const isRemarkMissing = (row: PivvDetailRow) =>
    (remarkByRow[String(row.id)] ?? row.pivvRemark ?? "").trim().length === 0;

  const handleSubmit = async () => {
    if (applicationNo.length === 0) {
      setSnackbarMessage("Application number is missing.");
      return;
    }
    setShowErrors(true);
    if (drs.data.pivvDetails.some((row) => isDecisionMissing(row) || isRemarkMissing(row))) {
      return;
    }
    // PIVV has a single row (one FUP code) that can carry several decisions.
    const [row] = drs.data.pivvDetails;
    if (!row) {
      setSnackbarMessage("No PIVV detail found for this application.");
      return;
    }
    const remarks = (remarkByRow[String(row.id)] ?? row.pivvRemark ?? "").trim();
    const partyId = drs.data.applicants[0]?.partyId ?? drs.data.memberContext?.partyId ?? "";
    // uw-decision first; the complete-task API is called only when it succeeds.
    const { taskId, instanceId } = getDrsTaskIds();
    const uwDecisionPayload: PivvUwDecisionRequest = {
      applicationNumber: applicationNo,
      lob: CUW_LOB,
      level: "member",
      partyId,
      screenType: drsTaskConfig.screenType ?? "PIVV",
      roleType: drsTaskConfig.roleType,
      decision: decisionByRow[String(row.id)] ?? [],
      fupCode: row.fupCode,
      uwRemarks: remarks,
      userId: getSessionUser()?.username ?? "",
      ...(taskId ? { taskId } : {}),
      ...(instanceId ? { instanceId } : {}),
    };
    console.log("[PivvUser] Submit - uw-decision request:", uwDecisionPayload);
    try {
      const uwDecision = await savePivvUwDecision(uwDecisionPayload).unwrap();
      console.log("[PivvUser] Submit - uw-decision response:", uwDecision);
    } catch (reason: unknown) {
      const apiMessage = readApiErrorMessage(reason);
      setSnackbarMessage(apiMessage.length > 0 ? apiMessage : "Unable to save the PIVV decision.");
      return;
    }
    const payload = {
      appNo: applicationNo,
      decision: PIVV_SUBMIT_DECISION,
      remarks,
    };
    // Same context the API call builds: adds userId, taskId and instanceId from the session.
    const resolved = resolveCompleteTaskContext(payload);
    console.log(
      "[PivvUser] Submit - complete-task request body:",
      "error" in resolved ? resolved : buildCompleteTaskRequestBody(resolved),
    );
    try {
      await completeRetailTask(payload).unwrap();
      clearDrsTaskIds();
      void navigate("/inbox", { replace: true });
    } catch (reason: unknown) {
      const apiMessage = readApiErrorMessage(reason);
      setSnackbarMessage(apiMessage.length > 0 ? apiMessage : "Unable to submit the PIVV task.");
    }
  };

  const columns: Column<PivvDetailRow>[] = [
    { key: "fupCode", header: "FUP Code", width: "10%" },
    { key: "profile", header: "Profile", width: "12%" },
    { key: "raisedDate", header: "Raised Date", width: "12%" },
    {
      key: "raisedRemark",
      header: "Raised Remark",
      width: "16%",
      render: (_value, row) => row.raisedRemark || "-",
    },
    {
      key: "decisions",
      header: "PIVV Decision",
      width: "25%",
      render: (_value, row) => (
        <CustomMultiSelect
          showSelectAll
          placeholder="Select PIVV decision"
          error={showErrors && isDecisionMissing(row)}
          helperText={showErrors && isDecisionMissing(row) ? "PIVV decision is required." : undefined}
          options={decisionOptions}
          value={decisionByRow[String(row.id)] ?? []}
          onChange={(value) =>
            setDecisionByRow((previous) => ({ ...previous, [String(row.id)]: value }))
          }
        />
      ),
    },
    {
      key: "pivvRemark",
      header: "PIVV Remark",
      width: "25%",
      render: (_value, row) => (
        <CustomTextField
          fullWidth
          multiline
          placeholder="Enter PIVV remark"
          error={showErrors && isRemarkMissing(row)}
          helperText={showErrors && isRemarkMissing(row) ? "PIVV remark is required." : undefined}
          value={remarkByRow[String(row.id)] ?? row.pivvRemark}
          onChange={(event) =>
            setRemarkByRow((previous) => ({ ...previous, [String(row.id)]: event.target.value }))
          }
        />
      ),
    },
  ];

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
      {/* Banner with photo */}
      <ApplicantBanner
        name={drs.data.applicantName}
        photoUrl={drs.data.photoUrl ?? undefined}
        photoPreview={Boolean(drs.data.photoUrl)}
        showAvatar
        applicationNo={drs.data.applicationNo}
        rowDetails={drs.data.rowDetails}
      />

      <QuickLinksModule
        items={withProposalFormLink(pickQuickLinks(drs.data.quickLinkItems, quickLinksConfig.linkIds), drs.data.proposalFormLink)}
        applicationNo={applicationNo}
        roleType={getDrsRoleLabel() || quickLinksConfig.defaultRoleType}
        onNavigate={(path) => {
          void navigate(path);
        }}
        onNotify={(message) => setSnackbarMessage(message)}
        title="Quick Links"
        dialogItemIds={[...quickLinksConfig.dialogLinkIds]}
        onDialogItemClick={() => setApplicantProfileOpen(true)}
      />

      <ApplicantProfile
        applicants={drs.data.applicants}
        memberTabs
        variant="guw"
        tabs={PIVV_PROFILE_TABS}
        open={applicantProfileOpen}
        onClose={() => setApplicantProfileOpen(false)}
      />

      <CustomTable<PivvDetailRow>
        title="PIVV Details"
        columns={columns}
        data={drs.data.pivvDetails}
        getRowId={(row) => row.id}
      />

      <CustomBox sx={{ display: "flex", justifyContent: "center", py: 1 }}>
        <CustomButton
          onClick={() => void handleSubmit()}
          disabled={savePivvUwDecisionState.isLoading || completeRetailTaskState.isLoading}
        >
          Submit
        </CustomButton>
      </CustomBox>

      <CustomSnackbar
        open={Boolean(snackbarMessage)}
        message={snackbarMessage ?? ""}
        onClose={() => setSnackbarMessage(null)}
      />
    </CustomBox>
  );
};

export default PivvUser;
