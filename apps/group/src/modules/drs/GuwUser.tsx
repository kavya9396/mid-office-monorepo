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
import { groupPaths } from "@insurance-poc/routes";
import type { RiskCardData } from "@insurance-poc/common/risk-cards";
import { GuwSectionDialogs, type GuwSectionDialogKey } from "../guw/GuwSectionDialogs";
import { fetchGuwDrs, guwMemberDecisionKey } from "../../services/drsService";
import { GuwSubPage, readGuwSubPageKind, type ActiveMemberInfo } from "./GuwSubPages";
import {
  GuwBreDetailDialog,
  GuwDrsSummary,
  GuwPageStatus,
  GuwRequirementDialog,
} from "./GuwDrsParts";
import { GuwDecisionSection } from "./GuwDecisionSection";
import {
  readGuwPaths,
  useGuwBreRetrigger,
  useGuwClaimAudit,
  useGuwDecisionHistory,
  useGuwDrsPage,
  useGuwMemberUwDecision,
  useGuwSaveRequirements,
} from "./useGuwDrs";

// Row 0 is the member line (Name / App No. are shown in the banner header); row 1 is the product line (bold); row 2 is Riders; row 3 is Sum at Risk.
const GuwUser = () => {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { applicationNo: applicationNoParam } = useParams();
  const [searchParams] = useSearchParams();
  const applicationNo =
    getDrsApplicationNo() || applicationNoParam?.trim() || searchParams.get("applicationNo")?.trim() || "";
  const subPageKind = readGuwSubPageKind(pathname);
  const { drsBasePath, financialPath, medicalPath } = readGuwPaths(applicationNo);
  const isMultiLife = getDrsMemberCount() > 1;
  const postSubmitUrl = isMultiLife ? groupPaths.guwMemberSelection : groupPaths.inbox;
  const memberId = getDrsMemberId();
  const roleLabel = getDrsRoleLabel();
  const roleType = getDrsRoleType();
  const memberStorageKey = isMultiLife ? guwMemberDecisionKey(applicationNo, memberId) : undefined;

  const [sectionDialog, setSectionDialog] = useState<GuwSectionDialogKey | null>(null);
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

  const [page, setPage] = useGuwDrsPage(applicationNo, memberId, roleType);
  const memberPartyId = page.kind === "ready" ? page.record.partyId : "";
  const historyRows = useGuwDecisionHistory(applicationNo, memberPartyId, roleType);
  useGuwMemberUwDecision(
    applicationNo,
    memberId,
    roleType,
    memberPartyId,
  );
  // Reload the DRS so the BRE card's requirement chips reflect the retriggered BRE.
  const bre = useGuwBreRetrigger(applicationNo, notify, () => {
    void fetchGuwDrs(applicationNo, memberId, roleType).then((record) => {
      if (record) setPage({ kind: "ready", record });
    });
  });
  const claimAudit = useGuwClaimAudit(applicationNo, memberId, notify, () =>
    setSectionDialog("claimAudit"),
  );
  const handleSaveRequirements = useGuwSaveRequirements(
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
    void navigate(groupPaths.inbox, { replace: true });
  };

  const readyRecord = page.kind === "ready" ? page.record : null;

  return (
    <Box
      data-testid="guw-user-main"
      sx={{ minHeight: "100%", background: "#fff8f3", pb: 8 }}
    >
      {bre.isLoading && <CustomLoader message="Retriggering BRE" fullScreen />}
      <Box>
        {readyRecord ? (
          <>
            {/* Banner with photo: updates dynamically when member tab changes on sub-pages */}
            <ApplicantBanner
              name={activeMember?.name || readyRecord.applicantName}
              photoUrl={activeMember?.photoUrl ?? readyRecord.photoUrl ?? undefined}
              photoPreview={Boolean(activeMember?.photoUrl ?? readyRecord.photoUrl)}
              showAvatar
              applicationNo={readyRecord.applicationNo}
              rowDetails={activeMember?.rowDetails && activeMember.rowDetails.length > 0 ? activeMember.rowDetails : readyRecord.rowDetails}
            />

            {/* View Financial / View Medical: the banner above stays and updates on applicant tab switch */}
            {subPageKind ? (
              <GuwSubPage
                kind={subPageKind}
                record={readyRecord}
                applicationNo={applicationNo}
                memberId={memberId}
                onMemberChange={setActiveMember}
                onClose={closeSubPage}
              />
            ) : (
              <>
                <GuwDrsSummary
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
                <GuwDecisionSection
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

        <GuwPageStatus kind={page.kind} applicationNo={applicationNo} />
      </Box>

      {/* Requirement Management dialog — opens on chip click */}
      {readyRecord ? (
        <GuwRequirementDialog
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
      <GuwBreDetailDialog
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
        <GuwSectionDialogs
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

export default GuwUser;
