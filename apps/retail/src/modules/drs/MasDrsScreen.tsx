import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ApplicantBanner, type RowDetailsOptions } from "@insurance-poc/common/applicant-banner";
import { resolveCompleteTaskContext } from "@insurance-poc/common/complete-task";
import {
  MasDecisionFormSection,
  hasMasDecisionSection,
  readMasDecisionSection,
  readMasMemberSaveContext,
  type MasDecisionFormValues,
} from "@insurance-poc/common/mas";
import { QuickLinksModule } from "@insurance-poc/common/quick-links";
import { CustomBox, CustomLoader, CustomSnackbar } from "@insurance-poc/ui";
import {
  clearDrsTaskIds,
  getDrsApplicationNo,
  getDrsMemberId,
  getDrsRoleLabel,
  getDrsRoleType,
  readApiErrorMessage,
} from "@insurance-poc/utils";
import { getRetailDrsTaskConfig } from "../../config/drsTaskConfig";
import { useCompleteRetailTaskMutation } from "../../services/completeTaskApi";
import { useGetMasDrsQuery, useSaveRetailDrsMasDecisionMutation } from "../../services/drsApi";
import { CuwRaiseGrievanceDialog } from "../cuw/CuwRaiseGrievanceDialog";
import { RETAIL_QUICK_LINKS_CONFIG } from "../config/quickLinks.config";
import { CmoPageChrome } from "./CmoPageChrome";
import { cmoPageKind } from "./cmoPageState";
import { buildQuickLinkItems, withProposalFormLink } from "./cuwQuickLinks";

const PROFILE_IMAGE_URL = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#302a27"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.2 3.6-7 8-7s8 8 2.8 8 7z"/></svg>',
)}`;

const BANNER_OPTIONS: RowDetailsOptions = {
  emphasisRowIds: [1],
  valueOnlyRowIds: [0],
  skipFieldNames: ["Name", "App No.", "App No"],
  rowLabels: { 2: "Riders", 3: "Sum at Risk" },
};

const quickLinksConfig = RETAIL_QUICK_LINKS_CONFIG.mas;

type SnackbarSeverity = "success" | "error" | "info";

/** Retail MAS DRS (`screenType` MAS). */
export function MasDrsScreen() {
  const navigate = useNavigate();
  const { applicationNo: applicationNoParam } = useParams();
  const applicationNo = applicationNoParam?.trim() || getDrsApplicationNo();
  const memberId = getDrsMemberId();
  const roleType = getDrsRoleType();
  const taskConfig = getRetailDrsTaskConfig(roleType);
  const masQueryArg = {
    applicationNo,
    roleType: taskConfig.roleType,
    screenType: taskConfig.screenType,
    businessType: taskConfig.businessType,
    memberId: memberId || undefined,
  };
  const drs = useGetMasDrsQuery(masQueryArg, { skip: applicationNo.length === 0 });
  const record = drs.data;
  const pageKind = cmoPageKind(applicationNo, drs);
  const masSection = readMasDecisionSection(record?.drsData.membersDetails);
  const showMasForm = hasMasDecisionSection(record?.drsData.membersDetails);
  const [saveMasDecision, saveState] = useSaveRetailDrsMasDecisionMutation();
  const [completeRetailTask, completeState] = useCompleteRetailTaskMutation();
  const submitting = saveState.isLoading || completeState.isLoading;
  const [raiseGrievanceOpen, setRaiseGrievanceOpen] = useState(false);
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState("");
  const [snackbarSeverity, setSnackbarSeverity] = useState<SnackbarSeverity>("info");

  const notify = (message: string, severity: SnackbarSeverity = "info") => {
    setSnackbarMessage(message);
    setSnackbarSeverity(severity);
    setSnackbarOpen(true);
  };

  const submitMasDecision = async (values: MasDecisionFormValues) => {
    if (!record || !masSection || submitting) return;
    const decision = values.masDecision?.trim() ?? "";
    const remarks = values.remarks?.trim() ?? "";
    const memberContext = readMasMemberSaveContext(record.drsData.membersDetails);
    const completeInput = {
      appNo: record.applicationNo || applicationNo,
      decision,
      remarks,
    };
    try {
      await saveMasDecision({
        applicationNo: record.applicationNo || applicationNo,
        section: masSection,
        values,
        memberType: memberContext?.memberType,
        partyId: record.partyId || memberContext?.partyId,
        lifeNumber: record.lifeNumber || memberContext?.lifeNumber,
        roleType: taskConfig.roleType,
        screenType: taskConfig.screenType,
        businessType: taskConfig.businessType,
        queryArg: masQueryArg,
      }).unwrap();
    } catch (error: unknown) {
      notify(readApiErrorMessage(error), "error");
      return;
    }

    const resolved = resolveCompleteTaskContext(completeInput);
    if ("error" in resolved) {
      notify(resolved.error, "error");
      return;
    }
    try {
      const result = await completeRetailTask(completeInput).unwrap();
      notify(result.message || "Task completed successfully.", "success");
      clearDrsTaskIds();
      void navigate("/inbox");
    } catch (error: unknown) {
      notify(readApiErrorMessage(error), "error");
    }
  };

  return (
    <CustomBox component="main" sx={{ minHeight: "100%", background: "#fff8f3" }}>
      {submitting ? <CustomLoader message="Submitting decision" fullScreen /> : null}
      <CmoPageChrome pageKind={pageKind} applicationNo={applicationNo} />
      {pageKind === "ready" && record && masSection ? (
        <>
          <ApplicantBanner
            name={record.applicantName}
            photoUrl={PROFILE_IMAGE_URL}
            applicationNo={record.applicationNo}
            rowDetails={record.rowDetails}
            rowDetailsOptions={BANNER_OPTIONS}
          />
          <CustomBox sx={{ p: "6px 4px 20px", display: "flex", flexDirection: "column", gap: 1.5 }}>
            {showMasForm ? (
              <MasDecisionFormSection
                section={masSection}
                submitting={submitting}
                onSubmit={(values) => {
                  void submitMasDecision(values);
                }}
              />
            ) : null}
            <QuickLinksModule
              items={buildQuickLinkItems(
                withProposalFormLink(quickLinksConfig.items, record.quickLinks.proposalFormLink),
                notify,
                ["raise-grievance"],
              )}
              title="Quick Links"
              applicationNo={applicationNo}
              roleType={getDrsRoleLabel() || quickLinksConfig.defaultRoleType}
              onNavigate={(path) => {
                void navigate(path);
              }}
              onNotify={notify}
              dialogItemIds={["raise-grievance"]}
              onDialogItemClick={(item) => {
                if (item.id === "raise-grievance") setRaiseGrievanceOpen(true);
              }}
            />
          </CustomBox>
          <CuwRaiseGrievanceDialog
            open={raiseGrievanceOpen}
            onClose={() => setRaiseGrievanceOpen(false)}
            data={record.quickLinks.raiseGrievance}
            context={{
              applicationNo: record.applicationNo || applicationNo,
              partyId: record.partyId || undefined,
              lifeNumber: record.lifeNumber || undefined,
              transactionId: record.transactionId || null,
            }}
            notify={notify}
          />
        </>
      ) : null}
      <CustomSnackbar
        open={snackbarOpen}
        message={snackbarMessage}
        severity={snackbarSeverity}
        onClose={() => setSnackbarOpen(false)}
        autoHideDuration={2000}
      />
    </CustomBox>
  );
}

export default MasDrsScreen;