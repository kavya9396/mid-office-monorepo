import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams, type NavigateFunction } from "react-router-dom";
import { ApplicantBanner, type RowDetailsOptions } from "@insurance-poc/common/applicant-banner";
import { ApplicantProfile } from "@insurance-poc/common/applicant-profile";
import { DecisionHistory, type DecisionHistoryRow } from "@insurance-poc/common/cmo";
import { QuickLinksModule } from "@insurance-poc/common/quick-links";
import { RiskCards, type RiskCardData } from "@insurance-poc/common/risk-cards";
import { CustomBox, CustomButton, CustomLoader, CustomSnackbar } from "@insurance-poc/ui";
import {
  resolveCompleteTaskContext,
  resolveMmtCloseTaskDecisionCode,
} from "@insurance-poc/common/complete-task";
import {
  clearDrsTaskIds,
  clearVendorCmoDecisionDrafts,
  getDrsApplicationNo,
  getDrsMemberId,
  getDrsPoolName,
  getDrsRoleLabel,
  getDrsRoleType,
  getSessionUser,
  readApiErrorMessage,
  retainVendorCmoDecisionDraft,
} from "@insurance-poc/utils";
import { getRetailDrsTaskConfig } from "../../config/drsTaskConfig";
import { CuwRaiseGrievanceDialog } from "../cuw/CuwRaiseGrievanceDialog";
import { RETAIL_QUICK_LINKS_CONFIG } from "../config/quickLinks.config";
import { readCuwReferralCodes, type CuwDrsRecord } from "../../services/drsService";
import { CmoPageChrome } from "./CmoPageChrome";
import { CmoViewMedical } from "./CmoViewMedical";
import { buildCmoDecisionSaveBody, hasCmoDecisionSection, readCmoDecisionSection, type CmoDecisionSection } from "./cmoDecisionSection";
import { cmoDrsPath, cmoPageKind, cmoRiskCards, queryStatusMessage, skipCmoDecisionQuery } from "./cmoPageState";
import { buildQuickLinkItems } from "./cuwQuickLinks";
import { useGetCmoDecisionQuery, useSaveCmoDecisionMutation, type CmoVendorTest } from "../../services/cmoDecisionApi";
import { useGetCmoDrsQuery, useGetUsersByRoleQuery } from "../../services/drsApi";
import { useCompleteRetailTaskMutation } from "../../services/completeTaskApi";
import { useLazyGetRetailMedicalDetailsQuery, useSaveRetailMedicalMutation } from "../../services/medicalApi";

const ASSIGN_TO_ROLE = "CMO";

/** Inbox pool `VENDOR_CMO_ECG_TASK` / `VENDOR_CMO_TMT_TASK` picks the fetch mock. */
function vendorDecisionTest(poolName: string): CmoVendorTest | undefined {
  const pool = poolName.toUpperCase();
  if (pool.includes("TMT")) return "TMT";
  if (pool.includes("ECG")) return "ECG";
  return undefined;
}

function vendorAssignChoices(users: readonly { label: string; ntid: string; value: string }[] | undefined) {
  const choices = users ?? [];
  return choices.flatMap((user) => {
    const value = user.ntid.trim() || user.value.trim();
    if (value.length === 0) return [];
    return [{ label: user.label, value }];
  });
}

function openMedicalCard(card: RiskCardData, medicalPath: string, search: string, navigate: NavigateFunction) {
  if (card.id !== "MEDICAL" || medicalPath.length === 0) return;
  void navigate({ pathname: medicalPath, search });
}

const PROFILE_IMAGE_URL = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#302a27"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.2 3.6-7 8-7s8 2.8 8 7z"/></svg>',
)}`;

const BANNER_OPTIONS: RowDetailsOptions = {
  emphasisRowIds: [1],
  valueOnlyRowIds: [0],
  skipFieldNames: ["Name", "App No.", "App No"],
  rowLabels: { 2: "Riders", 3: "Sum at Risk" },
};

const quickLinksConfig = RETAIL_QUICK_LINKS_CONFIG.cmo;

type CmoDrsRecord = CuwDrsRecord & { screenType: string };
type SnackbarSeverity = "success" | "error" | "info";

type DecisionView = {
  data?: DecisionHistoryRow[] | null;
  isLoading: boolean;
  isError: boolean;
  error?: unknown;
  refetch: () => Promise<unknown>;
};

type VendorCmoReadyProps = {
  record: CmoDrsRecord;
  applicationNo: string;
  memberId: string;
  search: string;
  isMedicalRoute: boolean;
  drsBasePath: string;
  medicalPath: string;
  showDecisionTable: boolean;
  decisionSection: CmoDecisionSection;
  decision: DecisionView;
  riskCards: RiskCardData[];
  saveDisabled: boolean;
  navigate: NavigateFunction;
  saveMedical: ReturnType<typeof useSaveRetailMedicalMutation>[0];
  fetchMedical: ReturnType<typeof useLazyGetRetailMedicalDetailsQuery>[0];
  assignToOptions: { label: string; value: string }[];
  assignToLoading: boolean;
  assignToMessage: string;
  onReferToSecondOpinionChange: (active: boolean) => void;
  onSubmit: () => void;
  onNotify: (message: string, severity?: SnackbarSeverity) => void;
  onRowsChange: (rows: DecisionHistoryRow[]) => void;
  draftResetKey: number;
  applicantProfileOpen: boolean;
  raiseGrievanceOpen: boolean;
  onOpenApplicantProfile: () => void;
  onOpenRaiseGrievance: () => void;
  onCloseApplicantProfile: () => void;
  onCloseRaiseGrievance: () => void;
};

function VendorCmoReady({
  record,
  applicationNo,
  memberId,
  search,
  isMedicalRoute,
  drsBasePath,
  medicalPath,
  showDecisionTable,
  decisionSection,
  decision,
  riskCards,
  saveDisabled,
  navigate,
  saveMedical,
  fetchMedical,
  assignToOptions,
  assignToLoading,
  assignToMessage,
  onReferToSecondOpinionChange,
  onSubmit,
  onNotify,
  onRowsChange,
  draftResetKey,
  applicantProfileOpen,
  raiseGrievanceOpen,
  onOpenApplicantProfile,
  onOpenRaiseGrievance,
  onCloseApplicantProfile,
  onCloseRaiseGrievance,
}: VendorCmoReadyProps) {
  const applicantLabel = memberId || record.applicantName;
  const decisionBody = showDecisionTable ? (
    <DecisionHistory
      title={decisionSection.title}
      columns={decisionSection.columns}
      rows={decision.data}
      loading={decision.isLoading}
      statusMessage={queryStatusMessage(decision.isError, decision.error)}
      assignToOptions={assignToOptions}
      assignToLoading={assignToLoading}
      assignToMessage={assignToMessage}
      onReferToSecondOpinionChange={onReferToSecondOpinionChange}
      onRowsChange={onRowsChange}
      applicationNumber={record.applicationNo}
      partyId={record.partyId}
      onSaveSpecialMedical={async (request) => {
        const result = await saveMedical(request).unwrap();
        if (!result.error && result.response_code === 200) await decision.refetch();
        return result;
      }}
      onFetchMedical={(request) => fetchMedical(request).unwrap()}
      onSaveEditedMedical={(request) => saveMedical(request).unwrap()}
      onRefetchMedical={() =>
        fetchMedical({
          applicationNumber: record.applicationNo,
          partyId: record.partyId,
        }).unwrap()
      }
      onNotify={onNotify}
      showActionColumn={decisionSection.columns.length > 0}
      draftResetKey={draftResetKey}
    />
  ) : null;

  return (
    <>
      <ApplicantBanner
        name={record.applicantName}
        photoUrl={PROFILE_IMAGE_URL}
        applicationNo={record.applicationNo}
        rowDetails={record.rowDetails}
        rowDetailsOptions={BANNER_OPTIONS}
      />
      {isMedicalRoute ? (
        <CmoViewMedical
          applicationNumber={record.applicationNo}
          partyId={record.partyId}
          applicantKey={applicantLabel}
          applicantLabel={applicantLabel}
          onBack={() => {
            void navigate({ pathname: drsBasePath, search });
          }}
        />
      ) : (
        <CustomBox sx={{ p: "6px 4px 20px", display: "flex", flexDirection: "column", gap: 1.5 }}>
          <RiskCards
            cards={riskCards}
            onView={(card) => openMedicalCard(card, medicalPath, search, navigate)}
            viewCardIds={["MEDICAL"]}
          />
          {decisionBody}
          <CustomBox
            sx={{
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              width: "100%",
              mt: 1.5,
              mb: 2.5,
            }}
          >
            <CustomButton variant="contained" disabled={saveDisabled} sx={{ borderRadius: "50px" }} onClick={onSubmit}>
              Submit
            </CustomButton>
          </CustomBox>
          <QuickLinksModule
            items={buildQuickLinkItems(quickLinksConfig.items, onNotify, [
              "applicant-profile",
              "raise-grievance",
            ])}
            title="Quick Links"
            applicationNo={applicationNo}
            roleType={getDrsRoleLabel() || quickLinksConfig.defaultRoleType}
            onNavigate={(path) => {
              void navigate(path);
            }}
            onNotify={onNotify}
            dialogItemIds={["applicant-profile", "raise-grievance"]}
            onDialogItemClick={(item) => {
              if (item.id === "raise-grievance") onOpenRaiseGrievance();
              else onOpenApplicantProfile();
            }}
          />
        </CustomBox>
      )}
      <CuwRaiseGrievanceDialog
        open={raiseGrievanceOpen}
        onClose={onCloseRaiseGrievance}
        data={record.quickLinks.raiseGrievance}
        context={{
          applicationNo: record.applicationNo || applicationNo,
          partyId: record.partyId || undefined,
          lifeNumber: record.lifeNumber || undefined,
          transactionId: record.transactionId || null,
        }}
        notify={onNotify}
      />
      <ApplicantProfile
        applicants={record.quickLinks.applicantProfile ?? []}
        memberTabs
        variant="guw"
        open={applicantProfileOpen}
        onClose={onCloseApplicantProfile}
      />
    </>
  );
}

/** Vendor CMO DRS. ECG and TMT both open this screen. */
export function VendorCmoDrs() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { applicationNo: applicationNoParam } = useParams();
  const applicationNo = applicationNoParam?.trim() || getDrsApplicationNo();
  const isMedicalRoute = pathname.toLowerCase().includes("/drs/medical");
  const memberId = getDrsMemberId();
  const roleType = getDrsRoleType();
  const taskConfig = getRetailDrsTaskConfig(roleType);
  const drs = useGetCmoDrsQuery(
    {
      applicationNo,
      roleType: taskConfig.roleType,
      screenType: taskConfig.screenType,
      businessType: taskConfig.businessType,
      memberId: memberId || undefined,
    },
    { skip: applicationNo.length === 0 },
  );
  const record = drs.data;
  const pageKind = cmoPageKind(applicationNo, drs);
  const decisionSection = readCmoDecisionSection(record?.drsData.membersDetails);
  const showDecisionTable = hasCmoDecisionSection(record?.drsData.membersDetails);
  const decisionRequest = {
    applicationNumber: record?.applicationNo?.trim() ?? "",
    partyId: record?.partyId?.trim() ?? "",
    vendorTest: vendorDecisionTest(getDrsPoolName()),
  };
  const decision = useGetCmoDecisionQuery(decisionRequest, {
    skip: skipCmoDecisionQuery(pageKind, showDecisionTable, decisionRequest.applicationNumber, decisionRequest.partyId),
  });
  const [referToSecondOpinion, setReferToSecondOpinion] = useState(false);
  const assignees = useGetUsersByRoleQuery(readCuwReferralCodes().CMO || ASSIGN_TO_ROLE, { skip: !referToSecondOpinion });
  const [decisionRows, setDecisionRows] = useState<DecisionHistoryRow[]>([]);
  const draftResetKey = 0;
  const [saveDecision] = useSaveCmoDecisionMutation();
  const [completeRetailTask] = useCompleteRetailTaskMutation();
  const [saveMedical] = useSaveRetailMedicalMutation();
  const [fetchMedical] = useLazyGetRetailMedicalDetailsQuery();
  const [applicantProfileOpen, setApplicantProfileOpen] = useState(false);
  const [raiseGrievanceOpen, setRaiseGrievanceOpen] = useState(false);
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState("");
  const [snackbarSeverity, setSnackbarSeverity] = useState<SnackbarSeverity>("info");
  const [submitting, setSubmitting] = useState(false);
  const notify = (message: string, severity: SnackbarSeverity = "info") => {
    setSnackbarMessage(message);
    setSnackbarSeverity(severity);
    setSnackbarOpen(true);
  };
  const redirectToInboxAfterSnackbar = useRef(false);
  const handleSnackbarClose = () => {
    setSnackbarOpen(false);
    if (redirectToInboxAfterSnackbar.current) {
      redirectToInboxAfterSnackbar.current = false;
      void navigate("/inbox");
    }
  };
  useEffect(() => retainVendorCmoDecisionDraft(), []);
  const submitDecision = async () => {
    if (!record || !showDecisionTable || submitting) return;
    setSubmitting(true);
    const closeTaskDecision = resolveMmtCloseTaskDecisionCode();
    if (typeof closeTaskDecision !== "string") {
      notify(closeTaskDecision.error, "error");
      setSubmitting(false);
      return;
    }
    try {
      const result = await saveDecision(buildCmoDecisionSaveBody({
        applicationNumber: record.applicationNo,
        partyId: record.partyId,
        createdBy: getSessionUser()?.username ?? "",
        poolName: record.screenType ?? "",
        rows: decisionRows,
        clearAssignTo: false,
      })).unwrap();
      clearVendorCmoDecisionDrafts();
      const completeInput = {
        appNo: record.applicationNo,
        decision: closeTaskDecision,
        remarks: "",
      };
      const resolved = resolveCompleteTaskContext(completeInput);
      if ("error" in resolved) {
        notify(resolved.error, "error");
        return;
      }
      const completeResult = await completeRetailTask(completeInput).unwrap();
      clearDrsTaskIds();
      const saveMessage = (result.message ?? "").trim();
      const completeMessage = (completeResult.message ?? "").trim();
      redirectToInboxAfterSnackbar.current = true;
      notify(saveMessage.length > 0 ? saveMessage : completeMessage || "Task completed successfully.", "success");
    } catch (error: unknown) {
      notify(readApiErrorMessage(error), "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <CustomBox component="main" sx={{ minHeight: "100%", background: "#fff8f3" }}>
      {submitting ? <CustomLoader message="Saving decision" fullScreen /> : null}
      <CmoPageChrome pageKind={pageKind} applicationNo={applicationNo} />
      {pageKind === "ready" && record ? (
        <VendorCmoReady
          record={record}
          applicationNo={applicationNo}
          memberId={memberId}
          search={search}
          isMedicalRoute={isMedicalRoute}
          drsBasePath={cmoDrsPath(applicationNo)}
          medicalPath={cmoDrsPath(applicationNo, "medical")}
          showDecisionTable={showDecisionTable}
          decisionSection={decisionSection}
          decision={decision}
          riskCards={cmoRiskCards(pageKind, record.riskCards)}
          saveDisabled={submitting || !showDecisionTable}
          navigate={navigate}
          saveMedical={saveMedical}
          fetchMedical={fetchMedical}
          assignToOptions={vendorAssignChoices(assignees.data)}
          assignToLoading={assignees.isLoading}
          assignToMessage={queryStatusMessage(assignees.isError, assignees.error)}
          onReferToSecondOpinionChange={setReferToSecondOpinion}
          onSubmit={() => {
            void submitDecision();
          }}
          onNotify={notify}
          onRowsChange={setDecisionRows}
          draftResetKey={draftResetKey}
          applicantProfileOpen={applicantProfileOpen}
          raiseGrievanceOpen={raiseGrievanceOpen}
          onOpenApplicantProfile={() => setApplicantProfileOpen(true)}
          onOpenRaiseGrievance={() => setRaiseGrievanceOpen(true)}
          onCloseApplicantProfile={() => setApplicantProfileOpen(false)}
          onCloseRaiseGrievance={() => setRaiseGrievanceOpen(false)}
        />
      ) : null}
      <CustomSnackbar
        open={snackbarOpen}
        message={snackbarMessage}
        severity={snackbarSeverity}
        onClose={handleSnackbarClose}
        autoHideDuration={2000}
      />
    </CustomBox>
  );
}

export default VendorCmoDrs;
