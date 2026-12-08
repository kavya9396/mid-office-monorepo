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
import { CustomButton, CustomDialog, CustomLoader, CustomSnackbar, DeleteIcon } from "@insurance-poc/ui";
import { ApplicantBanner, type RowDetailsOptions } from "@insurance-poc/common/applicant-banner";
import { BreCard } from "@insurance-poc/common/bre-card";
import { DecisionComparisonTable } from "@insurance-poc/common/decision-bar";
import { RiskCards, type RiskCardData } from "@insurance-poc/common/risk-cards";
import { Financial } from "@insurance-poc/common/financial";
import { Medical } from "@insurance-poc/common/medical";
import { ApplicantProfile } from "@insurance-poc/common/applicant-profile";
import { QuickLinksModule } from "@insurance-poc/common/quick-links";
import { CuwRaiseGrievanceDialog } from "../cuw/CuwRaiseGrievanceDialog";
import {
  RequirementMgmt,
  isNewRequirement,
  type RequirementItem,
} from "@insurance-poc/common/requirement-mgmt";
import { drsRoutePath, retailPaths } from "@insurance-poc/routes";
import {
  fetchCuwDrs,
  mapClaimAuditListPayload,
  type CuwClaimAuditSection,
  type CuwDrsRecord,
} from "../../services/drsService";
import {
  useLazyGetCuwClaimAuditListQuery,
  useSaveRetailDrsRequirementsMutation,
} from "../../services/drsApi";
import {
  useGetRetailFinancialDetailsQuery,
  useSaveRetailFinancialMutation,
} from "../../services/financialApi";
import { RETAIL_FINANCIAL_ACTIONS_CONFIG } from "../config/financialActions.config";
import { RETAIL_MEDICAL_ACTIONS_CONFIG } from "../config/medicalActions.config";
import { getRetailDrsTaskConfig } from "../../config/drsTaskConfig";
import { RETAIL_QUICK_LINKS_CONFIG } from "../config/quickLinks.config";
import { buildQuickLinkItems, withProposalFormLink } from "./cuwQuickLinks";
import { requirementStatusOrder, requirementStatusVariants } from "./requirementData";
import { CuwSectionDialogs, type CuwSectionDialogKey } from "../cuw/CuwSectionDialogs";
import { CuwUwPanel } from "../cuw/CuwUwPanel";
import { ReinstatementSdtRow } from "../reinstatement/ReinstatementSdtRow";
import { useRetriggerReinstatementBreMutation } from "../../services/breRetriggerApi";
import { formatBreTimestamp, splitDiscrepancies } from "./breFormat";

// Placeholder profile image (inline SVG), same as CUW.
const PROFILE_IMAGE_URL = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#302a27"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.2 3.6-7 8-7s8 2.8 8 7z"/></svg>',
)}`;

// Row 0 is the member line (Name / App No. are shown in the banner header); row 1 is the product line (bold);
// row 2 is Riders; row 3 is Sum at Risk (its label comes from the API row; `banner-2`).
const REINSTATEMENT_BANNER_OPTIONS: RowDetailsOptions = {
  emphasisRowIds: [1],
  valueOnlyRowIds: [0],
  skipFieldNames: ["Name", "App No.", "App No"],
  rowLabels: { 2: "Riders", 3: "Sum at Risk" },
};

type BreRetriggerFinalOverrides = Partial<
  Record<"status" | "decision" | "remarks" | "discrepancy" | "timestamp", string>
>;

type PageState =
  | { kind: "loading" }
  | { kind: "missing-id" }
  | { kind: "not-found" }
  | { kind: "ready"; record: CuwDrsRecord };

/** Retail SUW Reinstatement DRS (`RETAIL_REINSTATEMENT_TASK`). Built section by section; currently: `banner`, `risk-cards`, `bre-card`. */
const ReinstatementUser = () => {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { applicationNo: applicationNoParam } = useParams();
  const applicationNo = applicationNoParam?.trim() || getDrsApplicationNo() || "";
  const isFinancialRoute = pathname.toLowerCase().includes("/drs/financial");
  const isMedicalRoute = pathname.toLowerCase().includes("/drs/medical");
  const drsBasePath = applicationNo ? drsRoutePath(applicationNo) : "";
  const financialPath = applicationNo ? drsRoutePath(applicationNo, "financial") : "";
  const medicalPath = applicationNo ? drsRoutePath(applicationNo, "medical") : "";
  const memberId = getDrsMemberId();
  const roleType = getDrsRoleType();
  const roleLabel = getDrsRoleLabel();
  const quickLinksConfig = RETAIL_QUICK_LINKS_CONFIG.reinstatement;

  const [retriggerReinstatementBre, retriggerReinstatementBreState] =
    useRetriggerReinstatementBreMutation();
  const [fetchClaimAuditList] = useLazyGetCuwClaimAuditListQuery();
  const [saveRetailDrsRequirements] = useSaveRetailDrsRequirementsMutation();
  const [saveFinancial] = useSaveRetailFinancialMutation();
  const drsTaskConfig = getRetailDrsTaskConfig(roleType);

  const [page, setPage] = useState<PageState>(
    applicationNo ? { kind: "loading" } : { kind: "missing-id" },
  );
  const activePartyId = page.kind === "ready" ? page.record.partyId : "";
  const financialQuery = useGetRetailFinancialDetailsQuery(
    { applicationNumber: applicationNo, partyId: activePartyId },
    { skip: !isFinancialRoute || !applicationNo || !activePartyId },
  );
  const [sectionDialog, setSectionDialog] = useState<CuwSectionDialogKey | null>(null);
  // Claim Audit rows from the claim-audit list API; null = use the rows that came with the DRS.
  const [claimAuditOverride, setClaimAuditOverride] = useState<CuwClaimAuditSection | null>(null);
  const [applicantProfileOpen, setApplicantProfileOpen] = useState(false);
  const [raiseGrievanceOpen, setRaiseGrievanceOpen] = useState(false);
  // Incremented each time a grievance is raised from Quick Links; CuwUwPanel watches this to open Raise Referral
  const [externalGrievanceRaised, setExternalGrievanceRaised] = useState(0);
  const [requirementOpen, setRequirementOpen] = useState(false);
  // Status of the BRE card chip that opened the Requirement Management dialog ("" = All).
  const [requirementStatus, setRequirementStatus] = useState("");
  const [breDetailOpen, setBreDetailOpen] = useState(false);
  const [breRetriggerFinals, setBreRetriggerFinals] = useState<BreRetriggerFinalOverrides>({});
  const [breRetriggerBarDecision, setBreRetriggerBarDecision] = useState<string | null>(null);
  const [breRetriggerLimitDialogOpen, setBreRetriggerLimitDialogOpen] = useState(false);
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState("");

  const notify = (message: string) => {
    setSnackbarMessage(message);
    setSnackbarOpen(true);
  };

  const handleClaimAuditClick = async (record: CuwDrsRecord) => {
    const appNo = record.applicationNo || applicationNo;
    try {
      const payload = await fetchClaimAuditList({
        applicationNumber: appNo,
        partyId: record.partyId,
      }).unwrap();
      setClaimAuditOverride(mapClaimAuditListPayload(payload, record.sections.claimAudit));
      setSectionDialog("claimAudit");
    } catch (reason: unknown) {
      const message = readApiErrorMessage(reason);
      notify(message.length > 0 ? message : "Unable to load Claim Audit.");
    }
  };

  // View on the Financial / Medical risk cards opens the sub-page; back returns to the DRS (as CUW).
  const openCardPage = (card: RiskCardData) =>
    navigate({ pathname: card.id === "MEDICAL" ? medicalPath : financialPath, search });
  const closeCardPage = () => navigate({ pathname: drsBasePath, search });

  const openRequestHistory = () => {
    const search = new URLSearchParams({ applicationNo }).toString();
    navigate({ pathname: "/request-history", search });
  };

  const handleSaveRequirements = async (updatedRequirements: RequirementItem[]) => {
    try {
      const saved = await saveRetailDrsRequirements({
        applicationNo,
        roleType: drsTaskConfig.roleType,
        lob: "R",
        requirements: updatedRequirements,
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

  const goToInbox = () => {
    clearBreRetriggerCount();
    navigate(retailPaths.inbox, { replace: true });
  };

  const handleBreRetrigger = async () => {
    const appNo = applicationNo.trim();
    if (appNo.length === 0) {
      notify("Application number is missing.");
      return;
    }
    if (retriggerReinstatementBreState.isLoading) return;

    if (!canInvokeBreRetrigger()) {
      setBreRetriggerLimitDialogOpen(true);
      return;
    }

    try {
      const mapped = await retriggerReinstatementBre({ applicationNumber: appNo }).unwrap();
      setBreRetriggerCount(mapped.reTriggerCount);
      setBreRetriggerBarDecision(mapped.barDecision);
      setBreRetriggerFinals(mapped.rows);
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
    void fetchCuwDrs(applicationNo, memberId, roleType).then((record) => {
      if (!active) return;
      setPage(record ? { kind: "ready", record } : { kind: "not-found" });
    });
    return () => {
      active = false;
    };
  }, [applicationNo, memberId, roleType]);

  return (
    <Box data-testid="reinstatement-user-main" sx={{ minHeight: "100%", background: "#fff8f3", pb: 8 }}>
      {retriggerReinstatementBreState.isLoading && (
        <CustomLoader message="Retriggering BRE" fullScreen />
      )}
      {page.kind === "ready" ? (
        <>
          <ApplicantBanner
            name={page.record.applicantName}
            photoUrl={PROFILE_IMAGE_URL}
            applicationNo={page.record.applicationNo}
            rowDetails={page.record.rowDetails}
            rowDetailsOptions={REINSTATEMENT_BANNER_OPTIONS}
          />

          {/* View Financial / View Medical (as CUW): the banner above stays; the page is appended below it */}
          {isMedicalRoute ? (
            <Medical
              applicants={[
                {
                  key: memberId || page.record.applicantName,
                  label: memberId || page.record.applicantName,
                },
              ]}
              actions={RETAIL_MEDICAL_ACTIONS_CONFIG.cuw}
              onBack={closeCardPage}
              onSubmit={(payload) => console.log("Submit medical", payload)}
            />
          ) : isFinancialRoute ? (
            financialQuery.isLoading || financialQuery.isFetching ? (
              <CustomLoader message="Loading financial details" />
            ) : (
              <Financial
                applicationNumber={applicationNo}
                partyId={page.record.partyId || undefined}
                applicants={[
                  {
                    key: memberId || page.record.applicantName,
                    label: memberId || page.record.applicantName,
                    partyId: page.record.partyId || undefined,
                  },
                ]}
                sections={financialQuery.data}
                actions={RETAIL_FINANCIAL_ACTIONS_CONFIG.cuw}
                onBack={closeCardPage}
                onSaveSection={(saveRequest) => saveFinancial(saveRequest).unwrap()}
                onSubmit={closeCardPage}
              />
            )
          ) : (
            <>

          {/* Summary wrap (prototype `.content` > `.summary-wrap`): risk cards, BRE card, SDT row */}
          <Box sx={{ p: "6px 4px 0" }}>
            <Box
              sx={{
                p: "6px",
                border: "1px solid #f1d8c8",
                borderRadius: "6px",
                background: "#fff8f3",
              }}
            >
              {/* top-row: risk panel (3fr) + BRE card (1fr) */}
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "1fr", md: "minmax(0, 3fr) minmax(245px, 1fr)" },
                  gap: "6px",
                  alignItems: "stretch",
                }}
              >
                {/* Financial / Medical / Risk Parameters cards (+ details dialog); data from API `cardDetails` */}
                <RiskCards
                  cards={page.record.riskCards}
                  onView={openCardPage}
                  viewCardIds={["FINANCIAL", "MEDICAL"]}
                />

                {/* BRE card. A status chip click opens the Requirement Management dialog. */}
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

              {/* SDT row: BRE Overall Decision / Remarks + action buttons (dialogs: `dialog-sdt`). */}
              <ReinstatementSdtRow
                data={page.record.sdtRow}
                breOverallDecision={page.record.uwData?.breOverallDecision}
                breOverallRemarks={page.record.uwData?.breOverallRemarks}
                requestHistoryCount={page.record.quickLinks.requestHistory?.length ?? 0}
                onRequestHistory={openRequestHistory}
                onClaimAudit={() => void handleClaimAuditClick(page.record)}
                onUwGuidelines={() => setSectionDialog("uwGuidelines")}
                onSpecialRemarks={() => setSectionDialog("specialRemarks")}
              />
            </Box>
          </Box>

          {/* UW panel: Financial / Medical Decision (read-only) + Case UW Decision select.
              Its Case UW Decision dialog is `dialog-uw-decision`. */}
          <CuwUwPanel
            requirements={page.record.requirements}
            externalGrievanceRaised={externalGrievanceRaised}
            grievance={{
              context: {
                applicationNo: page.record.applicationNo || applicationNo,
                partyId: page.record.partyId || undefined,
                lifeNumber: page.record.lifeNumber || undefined,
                transactionId: page.record.transactionId || null,
              },
              data: page.record.quickLinks.raiseGrievance,
              requirements: page.record.requirements,
            }}
            products={page.record.products}
            applicationNo={applicationNo}
            drsApplicationNo={page.record.applicationNo}
            caseType={page.record.caseType}
            partyId={page.record.partyId}
            requiredValidations={{
              claimAuditRowIds: (claimAuditOverride ?? page.record.sections.claimAudit).rows.map(
                (row) => row.id,
              ),
              specialRemarksRowIds: page.record.sections.specialRemarks.rows.map((row) => row.id),
            }}
            redirectUrl={retailPaths.inbox}
            summaryFields={[
              { label: "Financial Decision", value: page.record.sdtRow.financialDecision },
              { label: "Medical Decision", value: page.record.sdtRow.medicalDecision },
            ]}
            initialSubmittedDecision={page.record.uwData?.submittedDecision}
            referralSheet={page.record.referralSheet}
            onDecisionSubmit={(_decision: string, _remarks: string) => {
              // Submit API handler to be wired
            }}
          />

          {/* Quick Links (`quick-links`): Applicant Profile and Raise Grievance open their dialogs;
              PDR Section opens its own page (`pdr-page`). */}
          <QuickLinksModule
            items={buildQuickLinkItems(
              withProposalFormLink(quickLinksConfig.items, page.record.quickLinks.proposalFormLink),
              notify,
              ["applicant-profile", "raise-grievance", "pdr-section"],
            )}
            title="Quick Links"
            applicationNo={applicationNo}
            roleType={roleLabel || quickLinksConfig.defaultRoleType}
            onNavigate={(path) => navigate(path)}
            onNotify={notify}
            dialogItemIds={["applicant-profile", "raise-grievance", "pdr-section"]}
            onDialogItemClick={(item) => {
              if (item.id === "raise-grievance") setRaiseGrievanceOpen(true);
              else if (item.id === "pdr-section") {
                navigate({ pathname: "/pdr-section", search: new URLSearchParams({ applicationNo }).toString() });
              } else setApplicantProfileOpen(true);
            }}
          />

          {/* Raise Grievance dialog (`dialog-raise-grievance`), same MMT fetch / save APIs as CUW */}
          <CuwRaiseGrievanceDialog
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
            onRaised={(count) => setExternalGrievanceRaised((prev) => prev + count)}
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



          {/* Requirement Management dialog: opens on a BRE status chip click */}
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
                fieldOptions={{
                  profile:
                    page.record.memberTypes.length > 0
                      ? page.record.memberTypes.map((type) => ({ label: type, value: type }))
                      : undefined,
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
            </Box>
          </CustomDialog>

          {/* BRE Decision detail dialog (View Detail / "+N") */}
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
            <DecisionComparisonTable
              headers={page.record.breData.detailHeaders}
              rows={page.record.breData.detailRows.map((row) => ({
                ...row,
                final: readBreRowFinal(row.label, row.final),
              }))}
            />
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

          {/* Claim Audit / UW Guidelines / Special Remarks dialogs (Grievance History is not used here) */}
          <CuwSectionDialogs
            sections={
              claimAuditOverride
                ? { ...page.record.sections, claimAudit: claimAuditOverride }
                : page.record.sections
            }
            open={sectionDialog}
            onClose={() => setSectionDialog(null)}
            notify={notify}
            validationKey={applicationNo}
            grievanceContext={{
              applicationNo: page.record.applicationNo || applicationNo,
              partyId: page.record.partyId,
              lifeNumber: page.record.lifeNumber,
              transactionId: page.record.transactionId,
            }}
          />
        </>
      ) : page.kind === "loading" ? (
        <CustomLoader message="Loading application" />
      ) : (
        <Box sx={{ p: 3 }}>
          <Typography sx={{ fontSize: 14, color: "#302a27" }}>
            {page.kind === "missing-id" ? "Application number is missing." : "Application not found."}
          </Typography>
        </Box>
      )}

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

export default ReinstatementUser;
