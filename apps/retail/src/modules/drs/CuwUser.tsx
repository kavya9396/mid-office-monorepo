import { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  clearBreRetriggerCount,
  getDrsApplicationNo,
  getDrsMemberCount,
  getDrsMemberId,
  getDrsRoleLabel,
  getDrsRoleType,
} from "@insurance-poc/utils";
import Box from "@mui/material/Box";
import { CustomButton, CustomDialog, CustomLoader, CustomSnackbar } from "@insurance-poc/ui";
import { ApplicantBanner } from "@insurance-poc/common/applicant-banner";
import { retailPaths } from "@insurance-poc/routes";
import type { RiskCardData } from "@insurance-poc/common/risk-cards";
import { CuwSectionDialogs, type CuwSectionDialogKey } from "../cuw/CuwSectionDialogs";
import { cuwMemberDecisionKey, fetchCuwDrs } from "../../services/drsService";
import { CuwSubPage, readCuwSubPageKind, type ActiveMemberInfo } from "./CuwSubPages";
import {
  CuwBreDetailDialog,
  CuwDrsSummary,
  CuwPageStatus,
  CuwRequirementDialog,
} from "./CuwDrsParts";
import { CuwDecisionSection } from "./CuwDecisionSection";
import {
  readCuwPaths,
  useCuwBreRetrigger,
  useCuwClaimAudit,
  useCuwDecisionHistory,
  useCuwDrsPage,
  useCuwMemberUwDecision,
  useCuwSaveRequirements,
} from "./useCuwDrs";

// Row 0 is the member line (Name / App No. are shown in the banner header); row 1 is the product line (bold); row 2 is Riders; row 3 is Sum at Risk.
const CuwUser = () => {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { applicationNo: routeAppNo } = useParams<{ applicationNo?: string }>();
  const [searchParams] = useSearchParams();
  const applicationNo =
    getDrsApplicationNo() || routeAppNo?.trim() || searchParams.get("applicationNo")?.trim() || "";
  const subPageKind = readCuwSubPageKind(pathname);
  const { drsBasePath, financialPath, medicalPath } = readCuwPaths(applicationNo);
  const isMultiLife = getDrsMemberCount() > 1;
  const postSubmitUrl = isMultiLife ? retailPaths.cuwMemberSelection : retailPaths.inbox;
  const memberId = getDrsMemberId();
  const roleLabel = getDrsRoleLabel();
  const roleType = getDrsRoleType();
  const memberStorageKey = isMultiLife ? cuwMemberDecisionKey(applicationNo, memberId) : undefined;

  const [sectionDialog, setSectionDialog] = useState<CuwSectionDialogKey | null>(null);
  const [breDetailOpen, setBreDetailOpen] = useState(false);
  const [requirementOpen, setRequirementOpen] = useState(false);
  // Status of the BRE card chip that opened the Requirement Management dialog ("" = All).
  const [requirementStatus, setRequirementStatus] = useState("");
  // Requirement Management has edits that were not saved yet; Submit is blocked until they are saved.
  const [requirementsDirty, setRequirementsDirty] = useState(false);
  const [requirementsTableKey, setRequirementsTableKey] = useState(0);
  const [activeMember, setActiveMember] = useState<ActiveMemberInfo | null>(null);
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState("");

  const notify = (message: string) => {
    setSnackbarMessage(message);
    setSnackbarOpen(true);
  };

  const [page, setPage] = useCuwDrsPage(applicationNo, memberId, roleType);
  const memberPartyId = page.kind === "ready" ? page.record.partyId : "";
  const historyRows = useCuwDecisionHistory(applicationNo, memberPartyId, roleType);
  useCuwMemberUwDecision(
    applicationNo,
    memberId,
    roleType,
    memberPartyId,
  );
  // Reload the DRS so the BRE card's requirement chips reflect the retriggered BRE.
  const bre = useCuwBreRetrigger(applicationNo, notify, () => {
    void fetchCuwDrs(applicationNo, memberId, roleType).then((record) => {
      if (record) setPage({ kind: "ready", record });
    });
  });
  const claimAudit = useCuwClaimAudit(applicationNo, memberId, notify, () =>
    setSectionDialog("claimAudit"),
  );
  const handleSaveRequirements = useCuwSaveRequirements(
    page,
    setPage,
    applicationNo,
    roleType,
    notify,
  );

  const openRequirements = (status: string) => {
    setRequirementStatus(status);
    // Unsaved edits are kept as they are; otherwise the table restarts with the chip's status filter.
    if (!requirementsDirty) setRequirementsTableKey((key) => key + 1);
    setRequirementOpen(true);
  };
  useEffect(() => {
    if (!subPageKind) {
      setActiveMember(null);
    }
  }, [subPageKind]);

  const openCardPage = (card: RiskCardData) =>
    navigate({ pathname: card.id === "MEDICAL" ? medicalPath : financialPath, search });
  const closeSubPage = () => {
    setActiveMember(null);
    void navigate({ pathname: drsBasePath, search });
  };

  const goToInbox = () => {
    clearBreRetriggerCount();
    void navigate(retailPaths.inbox, { replace: true });
  };

  const readyRecord = page.kind === "ready" ? page.record : null;

  return (
    <Box
      data-testid="cuw-user-main"
      sx={{ minHeight: "100%", background: "#fff8f3", pb: 8 }}
    >
      {bre.isLoading && <CustomLoader message="Retriggering BRE" fullScreen />}
      <Box>
        {readyRecord ? (
          <>
            {/* Banner with photo: updates dynamically when member tab changes on sub-pages; restores original on return */}
            <ApplicantBanner
              name={subPageKind ? (activeMember?.name || readyRecord.applicantName) : readyRecord.applicantName}
              photoUrl={subPageKind ? (activeMember?.photoUrl ?? readyRecord.photoUrl ?? undefined) : (readyRecord.photoUrl ?? undefined)}
              photoPreview={Boolean(subPageKind ? (activeMember?.photoUrl ?? readyRecord.photoUrl) : readyRecord.photoUrl)}
              showAvatar
              applicationNo={readyRecord.applicationNo}
              rowDetails={
                subPageKind && activeMember?.rowDetails && activeMember.rowDetails.length > 0
                  ? activeMember.rowDetails
                  : readyRecord.rowDetails
              }
            />

            {/* View Financial / View Medical: the banner above stays and updates on applicant tab switch */}
            {subPageKind ? (
              <CuwSubPage
                kind={subPageKind}
                record={readyRecord}
                applicationNo={applicationNo}
                memberId={memberId}
                onMemberChange={setActiveMember}
                onClose={closeSubPage}
              />
            ) : (
              <>
                <CuwDrsSummary
                  record={readyRecord}
                  breRetriggerFinals={bre.finals}
                  breRetriggerBarDecision={bre.barDecision}
                  onViewCard={openCardPage}
                  onOpenRequirements={openRequirements}
                  onViewBreDetail={() => setBreDetailOpen(true)}
                  onRefreshBre={bre.retrigger}
                  onValidatePreIssuance={(serviceCallId) =>
                    notify(`Service call ${serviceCallId} validated successfully`)
                  }
                  onOpenSection={setSectionDialog}
                  onClaimAudit={() => void claimAudit.open(readyRecord)}
                  historyRows={historyRows}
                />
                <CuwDecisionSection
                  record={readyRecord}
                  applicationNo={applicationNo}
                  memberStorageKey={memberStorageKey}
                  postSubmitUrl={postSubmitUrl}
                  roleLabel={roleLabel}
                  requirementsDirty={requirementsDirty}
                  claimAuditOverride={claimAudit.override}
                  notify={notify}
                  onNavigate={(path) => navigate(path)}
                />
              </>
            )}
          </>
        ) : null}

        <CuwPageStatus kind={page.kind} applicationNo={applicationNo} />
      </Box>

      {/* Requirement Management dialog — opens on chip click */}
      {readyRecord ? (
        <CuwRequirementDialog
          record={readyRecord}
          applicationNo={applicationNo}
          open={requirementOpen}
          status={requirementStatus}
          tableKey={requirementsTableKey}
          onClose={() => setRequirementOpen(false)}
          onSave={handleSaveRequirements}
          onDirtyChange={setRequirementsDirty}
        />
      ) : null}

      {/* BRE Detail dialog */}
      <CuwBreDetailDialog
        record={readyRecord}
        open={breDetailOpen}
        breRetriggerFinals={bre.finals}
        onClose={() => setBreDetailOpen(false)}
      />

      <CustomDialog
        open={bre.limitDialogOpen}
        onClose={() => bre.setLimitDialogOpen(false)}
        showCloseIcon={false}
        disableEscapeKeyDown
        title="BRE Retrigger"
        actions={
          <CustomButton variant="contained" onClick={goToInbox}>
            Ok
          </CustomButton>
        }
      >
        Kindly raise ticket with IT team
      </CustomDialog>

      {readyRecord ? (
        <CuwSectionDialogs
          sections={
            claimAudit.override
              ? { ...readyRecord.sections, claimAudit: claimAudit.override }
              : readyRecord.sections
          }
          open={sectionDialog}
          onClose={() => setSectionDialog(null)}
          notify={notify}
          validationKey={memberStorageKey ?? applicationNo}
          grievanceContext={{
            applicationNo: readyRecord.applicationNo || applicationNo,
            partyId: readyRecord.partyId,
            lifeNumber: readyRecord.lifeNumber,
            transactionId: readyRecord.transactionId,
          }}
        />
      ) : null}

      <CustomSnackbar
        open={snackbarOpen}
        message={snackbarMessage}
        severity="info"
        onClose={() => setSnackbarOpen(false)}
        autoHideDuration={2000}
      />
    </Box>
  );
};

export default CuwUser;
