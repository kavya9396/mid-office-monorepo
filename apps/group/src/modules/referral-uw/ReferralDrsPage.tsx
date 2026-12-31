import { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  canInvokeBreRetrigger,
  clearBreRetriggerCount,
  getDrsApplicationNo,
  getDrsMemberId,
  getDrsRoleLabel,
  getDrsRoleType,
  readApiErrorMessage,
  setBreRetriggerCount,
} from "@insurance-poc/utils";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { DecisionComparisonTable } from "@insurance-poc/common/decision-bar";
import { UnderwritingDecisionHistory } from "@insurance-poc/common/underwriting-decision-history";
import { ApplicantBanner } from "@insurance-poc/common/applicant-banner";
import { BreCard } from "@insurance-poc/common/bre-card";
import { RiskCards, type RiskCardData } from "@insurance-poc/common/risk-cards";
import { QuickLinksModule } from "@insurance-poc/common/quick-links";
import { pickQuickLinks } from "@insurance-poc/common/quick-link-items";
import { ApplicantProfile } from "@insurance-poc/common/applicant-profile";
import { buildQuickLinkItems, withProposalFormLink } from "../drs/guwQuickLinks";
import { GROUP_QUICK_LINKS_CONFIG } from "../config/quickLinks.config";
import { GuwRaiseGrievanceDialog } from "../guw/GuwRaiseGrievanceDialog";
import { drsRoutePath, groupPaths, replaceUrl } from "@insurance-poc/routes";
import {
  CustomButton,
  CustomDialog,
  CustomLoader,
  CustomSnackbar,
  DeleteIcon,
} from "@insurance-poc/ui";
import {
  RequirementMgmt,
  isNewRequirement,
  type RequirementItem,
} from "@insurance-poc/common/requirement-mgmt";
import { requirementStatusOrder, requirementStatusVariants } from "../drs/requirementData";
import { getGroupDrsTaskConfig } from "../../config/drsTaskConfig";
import { useRetriggerGroupBreMutation } from "../../services/breRetriggerApi";
import { formatBreTimestamp, splitDiscrepancies } from "../drs/breFormat";
import { GuwSdtRow } from "../guw/GuwSdtRow";
import { GuwSectionDialogs, type GuwSectionDialogKey } from "../guw/GuwSectionDialogs";
import {
  fetchGuwDrs,
  GUW_LOB,
  mapClaimAuditListPayload,
  readCounterSignFlag,
  readReferralDecisionOptions,
  type GuwClaimAuditSection,
  type GuwDrsRecord,
  type ReferralDecisionHistoryRow,
  type ReferralRoleConfig,
} from "../../services/drsService";
import {
  useGetGuwMemberUwDecisionQuery,
  useGetGuwUwDecisionHistoryQuery,
  useLazyGetGuwClaimAuditListQuery,
  useSaveGroupDrsRequirementsMutation,
} from "../../services/drsApi";
import { useReferralCompleteTask } from "./useReferralCompleteTask";
import { ReferralDecisionSection } from "./ReferralDecisionSection";
import { ReferralSubPage, readReferralSubPageKind, type ActiveMemberInfo } from "./ReferralSubPages";

// Row 0 is the member line (Name / App No. are shown in the banner header); row 1 is the product line (bold); row 2 is Riders; row 3 is Sum at Risk.
// Same Quick Links as the GUW screen.
const quickLinksConfig = GROUP_QUICK_LINKS_CONFIG.guw;

type BreRetriggerFinalOverrides = Partial<
  Record<"status" | "decision" | "remarks" | "discrepancy" | "timestamp", string>
>;

type PageState =
  | { kind: "loading" }
  | { kind: "missing-id" }
  | { kind: "not-found" }
  | { kind: "ready"; record: GuwDrsRecord };

/** Profile dropdown options: the record's own options, else its member types, else none. */
function resolveProfileOptions(
  record: GuwDrsRecord,
): Array<{ label: string; value: string }> | undefined {
  if ((record.profileOptions?.length ?? 0) > 0) return record.profileOptions;
  if (record.memberTypes.length > 0) {
    return record.memberTypes.map((type) => ({ label: type, value: type }));
  }
  return undefined;
}

export interface ReferralDrsPageProps {
  /** HOD or Sr UW — drives the decision card labels and options. */
  config: ReferralRoleConfig;
}

/**
 * Member-level DRS page for the HOD and Sr UW tasks
 * (prototypes: hod-drs-prototype.html, sr-uw-drs-prototype.html).
 * Same top area as the GUW member DRS page (banner with photo, risk cards, BRE card, SDT row), followed by
 *  - BRE Overall Decision / Remarks strip
 *  - Underwriting Decision History table
 *  - decision card (ReferralDecisionSection)
 */
export function ReferralDrsPage({ config }: Readonly<ReferralDrsPageProps>) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { applicationNo: applicationNoParam } = useParams();
  const applicationNo = applicationNoParam?.trim() || getDrsApplicationNo();
  const subPageKind = readReferralSubPageKind(pathname);
  const drsBasePath = applicationNo ? drsRoutePath(applicationNo) : "";
  const financialPath = applicationNo ? drsRoutePath(applicationNo, "financial") : "";
  const medicalPath = applicationNo ? drsRoutePath(applicationNo, "medical") : "";
  const memberId = getDrsMemberId();
  const roleType = getDrsRoleType();
  const roleLabel = getDrsRoleLabel();

  const drsTaskConfig = getGroupDrsTaskConfig(roleType);
  const [saveGroupDrsRequirements] = useSaveGroupDrsRequirementsMutation();
  const [retriggerGroupBre, retriggerGroupBreState] = useRetriggerGroupBreMutation();
  const [fetchClaimAuditList] = useLazyGetGuwClaimAuditListQuery();
  const [page, setPage] = useState<PageState>(
    applicationNo ? { kind: "loading" } : { kind: "missing-id" },
  );
  // Member-level UW decision: `uw-decision/fetch` with `level: "member"` once the member's DRS has loaded;
  // its `counterSign` flag decides the decision dropdown options.
  const memberPartyId = page.kind === "ready" ? page.record.partyId : "";
  // Underwriting Decision History: `parallel-decision` GET once the member's DRS has loaded and its `partyId` is known
  const historyQuery = useGetGuwUwDecisionHistoryQuery(
    {
      appNo: applicationNo,
      partyId: memberPartyId,
      screenType: drsTaskConfig.screenType ?? "GUW",
      lob: GUW_LOB,
    },
    { skip: !applicationNo || !memberPartyId },
  );
  const historyRows: ReferralDecisionHistoryRow[] = historyQuery.data ?? [];
  const memberUwDecision = useGetGuwMemberUwDecisionQuery(
    {
      applicationNumber: applicationNo,
      partyId: memberPartyId,
      screenType: drsTaskConfig.screenType ?? "GUW",
      lob: GUW_LOB,
    },
    { skip: !applicationNo || !memberPartyId },
  );
  const counterSign = readCounterSignFlag(memberUwDecision.data);

  const [sectionDialog, setSectionDialog] = useState<GuwSectionDialogKey | null>(null);
  // Claim Audit rows from the claim-audit list API; null = use the rows that came with the DRS.
  const [claimAuditOverride, setClaimAuditOverride] = useState<GuwClaimAuditSection | null>(null);
  const [applicantProfileOpen, setApplicantProfileOpen] = useState(false);
  const [raiseGrievanceOpen, setRaiseGrievanceOpen] = useState(false);
  const [breDetailOpen, setBreDetailOpen] = useState(false);
  const [requirementOpen, setRequirementOpen] = useState(false);
  // Status of the BRE card chip that opened the Requirement Management dialog ("" = All).
  const [requirementStatus, setRequirementStatus] = useState("");
  const [activeMember, setActiveMember] = useState<ActiveMemberInfo | null>(null);
  const [breRetriggerFinals, setBreRetriggerFinals] = useState<BreRetriggerFinalOverrides>({});
  const [breRetriggerBarDecision, setBreRetriggerBarDecision] = useState<string | null>(null);
  const [breRetriggerLimitDialogOpen, setBreRetriggerLimitDialogOpen] = useState(false);
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState("");

  const notify = (message: string) => {
    setSnackbarMessage(message);
    setSnackbarOpen(true);
  };

  const handleClaimAuditClick = async (record: GuwDrsRecord) => {
    try {
      const payload = await fetchClaimAuditList({
        applicationNumber: record.applicationNo || applicationNo,
        partyId: record.partyId,
      }).unwrap();
      setClaimAuditOverride(mapClaimAuditListPayload(payload, record.sections.claimAudit));
      setSectionDialog("claimAudit");
    } catch (reason: unknown) {
      const message = readApiErrorMessage(reason);
      notify(message.length > 0 ? message : "Unable to load Claim Audit.");
    }
  };

  const handleSaveRequirements = async (updatedRequirements: RequirementItem[]) => {
    const initialRequirements = page.kind === "ready" ? page.record.requirements : undefined;
    try {
      const saved = await saveGroupDrsRequirements({
        applicationNo,
        roleType: drsTaskConfig.roleType,
        screenType: drsTaskConfig.screenType,
        businessType: drsTaskConfig.businessType,
        lob: "G",
        requirements: updatedRequirements,
        initialRequirements,
        ...(page.kind === "ready"
          ? { drsData: page.record.drsData, caseType: page.record.caseType }
          : {}),
      }).unwrap();
      setPage((prev) =>
        prev.kind === "ready"
          ? { kind: "ready", record: { ...prev.record, requirements: saved } }
          : prev,
      );
      notify("Requirements saved successfully.");
    } catch (err: unknown) {
      notify(readApiErrorMessage(err) || "Failed to save requirements.");
    }
  };

  const referralCompleteTask = useReferralCompleteTask(applicationNo, notify);

  const openCardPage = (card: RiskCardData) =>
    navigate({ pathname: card.id === "MEDICAL" ? medicalPath : financialPath, search });
  const closeSubPage = () => navigate({ pathname: drsBasePath, search });

  const goToInbox = () => {
    clearBreRetriggerCount();
    void navigate(groupPaths.inbox, { replace: true });
  };

  const handleBreRetrigger = async () => {
    const appNo = applicationNo.trim();
    if (appNo.length === 0) {
      notify("Application number is missing.");
      return;
    }
    if (retriggerGroupBreState.isLoading) return;

    if (!canInvokeBreRetrigger()) {
      setBreRetriggerLimitDialogOpen(true);
      return;
    }

    try {
      const mapped = await retriggerGroupBre({ applicationNumber: appNo }).unwrap();
      setBreRetriggerCount(mapped.reTriggerCount);
      setBreRetriggerBarDecision(mapped.barDecision);
      setBreRetriggerFinals(mapped.rows);
      // Reload the DRS so the BRE card's requirement chips reflect the retriggered BRE.
      void fetchGuwDrs(applicationNo, memberId, roleType).then((record) => {
        if (record) setPage({ kind: "ready", record });
      });
    } catch (reason: unknown) {
      setBreRetriggerFinals((previous) => ({ ...previous, status: "" }));
      const message = readApiErrorMessage(reason);
      notify(message.length > 0 ? message : "Unable to retrigger BRE.");
    }
  };

  const readBreRowFinal = (rowLabel: string, defaultFinal: string): string => {
    const labelLower = rowLabel.toLowerCase();
    if (labelLower.includes("status") && breRetriggerFinals.status !== undefined) return breRetriggerFinals.status;
    if (labelLower.includes("decision") && breRetriggerFinals.decision !== undefined) return breRetriggerFinals.decision;
    if (labelLower.includes("remark") && breRetriggerFinals.remarks !== undefined) return breRetriggerFinals.remarks;
    if (labelLower.includes("discrepancy") && breRetriggerFinals.discrepancy !== undefined) return breRetriggerFinals.discrepancy;
    if (labelLower.includes("timestamp") && breRetriggerFinals.timestamp !== undefined) return formatBreTimestamp(breRetriggerFinals.timestamp);
    return defaultFinal;
  };

  useEffect(() => {
    setBreRetriggerFinals({});
    setBreRetriggerBarDecision(null);
  }, [applicationNo]);

  useEffect(() => {
    setClaimAuditOverride(null);
  }, [applicationNo, memberId]);

  useEffect(() => {
    if (!applicationNo) {
      setPage({ kind: "missing-id" });
      return;
    }
    let active = true;
    setPage({ kind: "loading" });
    void fetchGuwDrs(applicationNo, memberId, roleType).then((record) => {
      if (!active) return;
      setPage(record ? { kind: "ready", record } : { kind: "not-found" });
    });
    return () => {
      active = false;
    };
  }, [applicationNo, memberId, roleType]);

  return (
    <Box
      data-testid="referral-drs-main"
      sx={{ minHeight: "100%", background: "#fff8f3", pb: 8 }}
    >
      {retriggerGroupBreState.isLoading && (
        <CustomLoader message="Retriggering BRE" fullScreen />
      )}
      <Box>
        {page.kind === "ready" ? (
          <>
            {/* Banner with photo: updates dynamically when member tab changes on sub-pages */}
            <ApplicantBanner
              name={activeMember?.name || page.record.applicantName}
              photoUrl={activeMember?.photoUrl ?? page.record.photoUrl ?? undefined}
              photoPreview={Boolean(activeMember?.photoUrl ?? page.record.photoUrl)}
              showAvatar
              applicationNo={page.record.applicationNo}
              rowDetails={activeMember?.rowDetails && activeMember.rowDetails.length > 0 ? activeMember.rowDetails : page.record.rowDetails}
            />

            {/* View Financial / View Medical: the banner above stays and updates on applicant tab switch */}
            {subPageKind ? (
              <ReferralSubPage
                kind={subPageKind}
                record={page.record}
                applicationNo={applicationNo}
                memberId={memberId}
                onMemberChange={setActiveMember}
                onClose={closeSubPage}
              />
            ) : (
            <>
            {/* Summary wrap: risk cards + BRE card + SDT row */}
            <Box sx={{ p: "6px 4px 0" }}>
              <Box
                sx={{
                  p: "6px",
                  border: "1px solid #f1d8c8",
                  borderRadius: "6px",
                  background: "#fff8f3",
                }}
              >
                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns: {
                      xs: "1fr",
                      md: "minmax(0, 3fr) minmax(245px, 1fr)",
                    },
                    gap: "6px",
                    alignItems: "stretch",
                  }}
                >
                  <RiskCards
                    cards={page.record.riskCards}
                    onView={openCardPage}
                    viewCardIds={["FINANCIAL", "MEDICAL"]}
                  />

                  <BreCard
                    decision={breRetriggerBarDecision ?? page.record.breData.breCode}
                    initialDiscrepancies={page.record.breData.initialDiscrepancy}
                    finalDiscrepancies={
                      breRetriggerFinals.discrepancy !== undefined
                        ? splitDiscrepancies(breRetriggerFinals.discrepancy)
                        : page.record.breData.finalDiscrepancy
                    }
                    statusChips={page.record.breData.statusChips.map((c) => ({
                      key: c.label,
                      label: c.label,
                      count: c.count,
                    }))}
                    onStatusClick={(chip) => {
                      setRequirementStatus(chip.label === "All" ? "" : chip.label);
                      setRequirementOpen(true);
                    }}
                    onViewDetail={() => setBreDetailOpen(true)}
                    onRefresh={handleBreRetrigger}
                  />
                </Box>

                <UnderwritingDecisionHistory rows={historyRows} sx={{ mt: "8px" }} />

                <Box sx={{ mt: "7px" }}>
                  <GuwSdtRow
                    data={page.record.sdtRow}
                    onGrievanceHistory={() => setSectionDialog("grievanceHistory")}
                    onClaimAudit={() => void handleClaimAuditClick(page.record)}
                    onUwGuidelines={() => setSectionDialog("uwGuidelines")}
                    onSpecialRemarks={() => setSectionDialog("specialRemarks")}
                  />
                </Box>
              </Box>
            </Box>

            <Box sx={{ p: "4px 12px 0" }}>
              {/* BRE Overall Decision / Remarks */}
              <Box
                role="group"
                aria-label="SDT decision details"
                sx={{
                  display: "grid",
                  gridTemplateColumns: {
                    xs: "minmax(0, 1fr)",
                    md: "minmax(130px, 0.65fr) minmax(0, 2fr)",
                  },
                  alignItems: "stretch",
                  width: "100%",
                  minWidth: 0,
                  boxSizing: "border-box",
                  border: "1px solid #E4DEDB",
                  borderLeft: "4px solid #E45F14",
                  borderRadius: "8px",
                  bgcolor: "#FCFAF9",
                  overflow: "hidden",
                  boxShadow: "0 2px 7px rgba(60, 42, 35, 0.04)",
                }}
              >
                {[
                  { label: "BRE Overall Decision", value: page.record.uwData?.breOverallDecision },
                  { label: "BRE Overall Remarks", value: page.record.uwData?.breOverallRemarks },
                ].map(({ label, value }, index) => (
                  <Box
                    key={label}
                    sx={{
                      minWidth: 0,
                      px: 1.5,
                      py: 1,
                      borderLeft: { xs: "none", md: index > 0 ? "1px solid #E8E1DE" : "none" },
                      borderTop: { xs: index > 0 ? "1px solid #E8E1DE" : "none", md: "none" },
                    }}
                  >
                    <Typography
                      sx={{
                        color: "#8B807B",
                        fontSize: 9,
                        fontWeight: 700,
                        textTransform: "uppercase",
                        letterSpacing: 0.45,
                        lineHeight: 1.4,
                        mb: 0.4,
                      }}
                    >
                      {label}
                    </Typography>
                    <Typography
                      sx={{
                        color: index === 0 ? "#302A27" : "#4B433F",
                        fontSize: 11,
                        fontWeight: index === 0 ? 800 : 600,
                        lineHeight: 1.5,
                        whiteSpace: "pre-wrap",
                        overflowWrap: "anywhere",
                      }}
                    >
                      {value}
                    </Typography>
                  </Box>
                ))}
              </Box>

              {/* Role decision (HOD / Sr UW) */}
              <Box sx={{ mt: 0.75 }}>
                <ReferralDecisionSection
                  roleLabel={config.label}
                  decisionOptions={readReferralDecisionOptions(config, counterSign)}
                  disabled={referralCompleteTask.isSubmitting}
                  onSubmit={(payload) => {
                    void referralCompleteTask.submit(payload).then((done) => {
                      if (done) {
                        clearBreRetriggerCount();
                        replaceUrl(groupPaths.inbox);
                      }
                    });
                  }}
                />
              </Box>
            </Box>

            <QuickLinksModule
              items={buildQuickLinkItems(
                withProposalFormLink(pickQuickLinks(page.record.quickLinks.items, quickLinksConfig.linkIds), page.record.quickLinks.proposalFormLink),
                notify,
                quickLinksConfig.dialogLinkIds,
              )}
              title="Quick Links"
              applicationNo={applicationNo}
              roleType={roleLabel || quickLinksConfig.defaultRoleType}
              onNavigate={(path) => navigate(path)}
              onNotify={notify}
              dialogItemIds={[...quickLinksConfig.dialogLinkIds]}
              onDialogItemClick={(item) => {
                if (item.id === "raise-grievance") setRaiseGrievanceOpen(true);
                else setApplicantProfileOpen(true);
              }}
            />

            <GuwRaiseGrievanceDialog
              open={raiseGrievanceOpen}
              onClose={() => setRaiseGrievanceOpen(false)}
              data={page.record.quickLinks.raiseGrievance}
              context={{
                applicationNo: page.record.applicationNo || applicationNo,
                partyId: page.record.partyId || undefined,
                lifeNumber: page.record.lifeNumber || undefined,
                transactionId: page.record.transactionId || null,
              }}
              requirements={page.record.requirements}
              notify={notify}
            />

            <ApplicantProfile
              applicants={page.record.quickLinks.applicantProfile ?? []}
              memberTabs
              variant="guw"
              open={applicantProfileOpen}
              onClose={() => setApplicantProfileOpen(false)}
            />
            </>
            )}
          </>
        ) : null}

        {page.kind === "loading" ? <CustomLoader message="Loading application" /> : null}

        {page.kind === "missing-id" ? (
          <Box role="alert" sx={{ p: 2, color: "#302a27", fontSize: "12px" }}>
            Application number is missing.
          </Box>
        ) : null}

        {page.kind === "not-found" ? (
          <Box role="alert" sx={{ p: 2, color: "#302a27", fontSize: "12px" }}>
            No {config.label} record was found for application {applicationNo}.
          </Box>
        ) : null}
      </Box>

      {/* Requirement Management dialog — opens on BRE status chip click */}
      {page.kind === "ready" && (
        <CustomDialog
          open={requirementOpen}
          onClose={() => setRequirementOpen(false)}
          title="Requirement Management"
          maxWidth="xl"
          fullWidth
        >
          <Box sx={{ p: 1 }}>
            <RequirementMgmt
              applicationKey={applicationNo}
              requirements={page.record.requirements}
              statusVariants={requirementStatusVariants}
              statusOrder={requirementStatusOrder}
              initialStatus={requirementStatus || undefined}
              fieldOptions={{ profile: resolveProfileOptions(page.record) }}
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
          </Box>
        </CustomDialog>
      )}

      {/* BRE Detail dialog */}
      <CustomDialog
        open={breDetailOpen}
        onClose={() => setBreDetailOpen(false)}
        title={
          <Typography component="span" sx={{ fontSize: 12, fontWeight: 800 }}>
            BRE Decision
          </Typography>
        }
        maxWidth="lg"
        contentSx={{ p: { xs: 1, sm: 1.5 } }}
      >
        {page.kind === "ready" ? (
          <DecisionComparisonTable
            headers={page.record.breData.detailHeaders}
            rows={page.record.breData.detailRows.map((row) => ({
              ...row,
              final: readBreRowFinal(row.label, row.final),
            }))}
          />
        ) : null}
      </CustomDialog>

      <CustomDialog
        open={breRetriggerLimitDialogOpen}
        onClose={() => setBreRetriggerLimitDialogOpen(false)}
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

      {page.kind === "ready" ? (
        <GuwSectionDialogs
          sections={
            claimAuditOverride
              ? { ...page.record.sections, claimAudit: claimAuditOverride }
              : page.record.sections
          }
          open={sectionDialog}
          onClose={() => setSectionDialog(null)}
          notify={notify}
          grievanceContext={{
            applicationNo: page.record.applicationNo || applicationNo,
            partyId: page.record.partyId,
            lifeNumber: page.record.lifeNumber,
            transactionId: page.record.transactionId,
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
}

export default ReferralDrsPage;
