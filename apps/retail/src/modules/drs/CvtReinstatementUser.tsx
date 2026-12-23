import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  CustomBox,
  CustomButton,
  CustomDialog,
  CustomLoader,
  CustomSnackbar,
  CustomTypography,
  DeleteIcon,
} from "@insurance-poc/ui";
import { drsRoutePath } from "@insurance-poc/routes";
import {
  canInvokeBreRetrigger,
  clearBreRetriggerCount,
  clearDrsTaskIds,
  getDrsRoleLabel,
  getDrsRoleType,
  getMasterList,
  getSessionUser,
  readApiErrorMessage,
  setBreRetriggerCount,
} from "@insurance-poc/utils";
import { Financial } from "@insurance-poc/common/financial";
import { Medical } from "@insurance-poc/common/medical";
import { QuickLinksModule } from "@insurance-poc/common/quick-links";
import { pickQuickLinks } from "@insurance-poc/common/quick-link-items";
import { RETAIL_QUICK_LINKS_CONFIG } from "../config/quickLinks.config";
import { DecisionHistory } from "@insurance-poc/common/decision-history";
import {
  DecisionBar,
  DecisionComparisonTable,
  type ComparisonRow,
} from "@insurance-poc/common/decision-bar";
import { ApplicantBanner } from "@insurance-poc/common/applicant-banner";
import { DecisionSection, type DecisionSubmitPayload } from "@insurance-poc/common/decision-section";
import { ValidationList, type ValidationRow } from "@insurance-poc/common/validation-list";
import { LifeAssured, type LifeAssuredTab } from "@insurance-poc/common/life-assured";
import {
  RequirementMgmt,
  isNewRequirement,
  type RequirementItem,
} from "@insurance-poc/common/requirement-mgmt";
import { getRetailDrsTaskConfig } from "../../config/drsTaskConfig";
import { useRetriggerReinstatementBreMutation } from "../../services/breRetriggerApi";
import { useCompleteRetailTaskMutation } from "../../services/completeTaskApi";
import { useFetchCvtValidationMutation } from "../../services/cvtValidationApi";
import {
  useGetRetailDrsQuery,
  useGetRetailUwDecisionHistoryQuery,
  useSaveRetailDrsRequirementsMutation,
} from "../../services/drsApi";
import {
  useGetRetailFinancialDetailsQuery,
  useSaveRetailFinancialMutation,
} from "../../services/financialApi";
import {
  useGetRetailMedicalDetailsQuery,
  useSaveRetailMedicalMutation,
} from "../../services/medicalApi";
import { RETAIL_FINANCIAL_ACTIONS_CONFIG } from "../config/financialActions.config";
import { RETAIL_MEDICAL_ACTIONS_CONFIG } from "../config/medicalActions.config";
import { formatBreTimestamp } from "./breFormat";
import { buildQuickLinkItems, withProposalFormLink } from "./cuwQuickLinks";
import { requirementStatusOrder, requirementStatusVariants } from "./requirementData";

/** Row 0 is the product / loan line, row 1 the policy / agent line, row 2 the rider sums assured. */
/** Quick links the CVT DRS can open (presence and label come from the DRS `subSections`). Proposal Form & Documents opens the DRS link in a new tab. */
const quickLinksConfig = RETAIL_QUICK_LINKS_CONFIG.cvtReinstatement;

/** `misc` master row type holding CVT Reinstatement decision options. */
const CVT_REINSTATEMENT_DECISION_MISC_TYPE = "CVT_RINSTMT_TERM_DEC";

/** Requirement save `lob` for Retail (see `resolveBreRetriggerLob` in `apps/common`). */
const RETAIL_LOB = "R";

/** Life assured profile tabs on the CVT Reinstatement DRS. */
const CVT_LIFE_ASSURED_TABS: LifeAssuredTab[] = ["imageDetails", "personalKyc", "contactAddress", "paymentPayout"];

// Which BRE rows highlight differences between Initial and Final (as in the prototype)
const BRE_DIFF_BY_ROW_ID: Record<string, ComparisonRow["diff"]> = {
  decision: "value",
  discrepancy: "tokens",
};

type BreRetriggerFinalOverrides = Partial<
  Record<"status" | "decision" | "remarks" | "discrepancy" | "timestamp", string>
>;

/** The selected applicant travels in the router's navigation state, so the URL stays `/financial` / `/medical`. */
type ApplicantRouteState = { applicantId?: string };

const readApplicantId = (state: unknown): string | undefined => {
  if (typeof state !== "object" || state === null || !("applicantId" in state)) return undefined;
  const { applicantId } = state as ApplicantRouteState;
  return typeof applicantId === "string" && applicantId.trim().length > 0 ? applicantId.trim() : undefined;
};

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

/** Retail CVT Reinstatement DRS (`CVT_REINSTATEMENT_TASK`). */
const CvtReinstatementUser = () => {
  const { applicationNo: applicationNoParam } = useParams();
  const applicationNo = applicationNoParam?.trim() ?? "";
  const navigate = useNavigate();
  const { pathname, search, state: locationState } = useLocation();
  const lowerPath = pathname.toLowerCase();
  const isFinancialRoute = lowerPath.includes("/drs/financial");
  const isMedicalRoute = lowerPath.includes("/drs/medical");
  const drsBasePath = applicationNo.length > 0 ? drsRoutePath(applicationNo) : "";
  const financialPath = applicationNo.length > 0 ? drsRoutePath(applicationNo, "financial") : "";
  const medicalPath = applicationNo.length > 0 ? drsRoutePath(applicationNo, "medical") : "";
  const currentApplicantId = readApplicantId(locationState);

  const drsTaskConfig = getRetailDrsTaskConfig(getDrsRoleType());
  const drsQueryArg = { applicationNo, ...drsTaskConfig };
  const drs = useGetRetailDrsQuery(drsQueryArg, {
    skip: applicationNo.length === 0,
    // Always hit the DRS API when the screen mounts instead of serving the cached result.
    refetchOnMountOrArgChange: true,
  });
  // Decision History: `uw-decision/fetch` on page load
  const decisionHistoryQuery = useGetRetailUwDecisionHistoryQuery(
    { applicationNumber: applicationNo },
    { skip: applicationNo.length === 0 },
  );
  const applicants = drs.data?.applicants ?? [];
  const selectedApplicant = applicants.find((applicant) => applicant.id === currentApplicantId) ?? applicants[0];
  const activePartyId = selectedApplicant?.partyId ?? "";
  const financialQuery = useGetRetailFinancialDetailsQuery(
    { applicationNumber: applicationNo, partyId: activePartyId },
    { skip: !isFinancialRoute || !applicationNo || !activePartyId },
  );
  const medicalQuery = useGetRetailMedicalDetailsQuery(
    { applicationNumber: applicationNo, partyId: activePartyId },
    { skip: !isMedicalRoute || !applicationNo || !activePartyId },
  );
  const [saveFinancial] = useSaveRetailFinancialMutation();
  const [saveMedical] = useSaveRetailMedicalMutation();
  const [saveRetailDrsRequirements] = useSaveRetailDrsRequirementsMutation();
  const [completeRetailTask, completeRetailTaskState] = useCompleteRetailTaskMutation();
  const [fetchCvtValidation, fetchCvtValidationState] = useFetchCvtValidationMutation();
  const [validationRows, setValidationRows] = useState<ValidationRow[]>([]);
  const [retriggerReinstatementBre, retriggerReinstatementBreState] =
    useRetriggerReinstatementBreMutation();

  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);
  const [breDetailOpen, setBreDetailOpen] = useState(false);
  const [breRetriggerFinals, setBreRetriggerFinals] = useState<BreRetriggerFinalOverrides>({});
  const [breRetriggerBarDecision, setBreRetriggerBarDecision] = useState<string | null>(null);
  const [breRetriggerLimitDialogOpen, setBreRetriggerLimitDialogOpen] = useState(false);
  // Requirement Management has edits that were not saved yet.
  const [requirementsDirty, setRequirementsDirty] = useState(false);
  const [saveRequirementsNoticeOpen, setSaveRequirementsNoticeOpen] = useState(false);
  const decisionOptions = useMemo(
    () =>
      getMasterList("misc", CVT_REINSTATEMENT_DECISION_MISC_TYPE)
        .filter((entry) => entry.isActive === "Y")
        .map((entry) => ({ label: entry.description, value: entry.code })),
    [],
  );
  const [decision, setDecision] = useState("");
  const [remarks, setRemarks] = useState("");
  useEffect(() => {
    setBreRetriggerFinals({});
    setBreRetriggerBarDecision(null);
  }, [applicationNo]);

  const goToInbox = () => {
    clearBreRetriggerCount();
    void navigate("/inbox", { replace: true });
  };

  const handleBreRetrigger = async () => {
    if (applicationNo.length === 0) {
      setSnackbarMessage("Application number is missing.");
      return;
    }
    if (retriggerReinstatementBreState.isLoading) return;

    if (!canInvokeBreRetrigger()) {
      setBreRetriggerLimitDialogOpen(true);
      return;
    }

    try {
      const mapped = await retriggerReinstatementBre({ applicationNumber: applicationNo }).unwrap();
      setBreRetriggerCount(mapped.reTriggerCount);
      setBreRetriggerBarDecision(mapped.barDecision);
      setBreRetriggerFinals(mapped.rows);
    } catch (reason: unknown) {
      setBreRetriggerFinals((previous) => ({ ...previous, status: "" }));
      const message = readApiErrorMessage(reason);
      setSnackbarMessage(message.length > 0 ? message : "Unable to retrigger BRE.");
    }
  };

  const handleDecisionSubmit = async (payload: DecisionSubmitPayload) => {
    if (requirementsDirty) {
      setSaveRequirementsNoticeOpen(true);
      return;
    }
    if (applicationNo.length === 0) {
      setSnackbarMessage("Application number is missing.");
      return;
    }
    // Validation API first; the complete-task API is called only when it returns no validations.
    try {
      const validation = await fetchCvtValidation({
        userId: getSessionUser()?.username ?? "",
        role: "CVT_REINSTATEMENT",
        applicationNo,
        partyDecision: applicants.map((applicant) => {
          const partyId = applicant.partyId ?? "";
          return {
            partyId,
            decision: payload.decision,
            referTo: [],
            products: drs.data?.partyProducts[partyId] ?? [],
          };
        }),
      }).unwrap();
      const rows: ValidationRow[] = validation.partyValidations.flatMap((party) =>
        party.validations.map((item) => ({
          memberType: party.memberType,
          reason: item.reason,
          remarks: item.remarks,
        })),
      );
      if (rows.length > 0) {
        setValidationRows(rows);
        return;
      }
    } catch (reason: unknown) {
      const apiMessage = readApiErrorMessage(reason);
      setSnackbarMessage(apiMessage.length > 0 ? apiMessage : "Unable to validate the CVT Reinstatement decision.");
      return;
    }
    try {
      await completeRetailTask({
        appNo: applicationNo,
        decision: payload.decision,
        remarks: payload.remarks,
      }).unwrap();
      clearDrsTaskIds();
      goToInbox();
    } catch (reason: unknown) {
      const apiMessage = readApiErrorMessage(reason);
      if (apiMessage.length > 0) setSnackbarMessage(apiMessage);
    }
  };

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

  const { rowDetails, breDecision, requirements } = drs.data;
  const applicantOptions = applicants.map((applicant) => ({ key: applicant.id, label: applicant.label }));

  const openFinancial = (applicantId: string) => {
    void navigate({ pathname: financialPath, search }, { state: { applicantId } satisfies ApplicantRouteState });
  };
  const openMedical = (applicantId: string) => {
    void navigate({ pathname: medicalPath, search }, { state: { applicantId } satisfies ApplicantRouteState });
  };
  const closeSubPage = () => {
    void navigate({ pathname: drsBasePath, search });
  };
  const handleFinancialApplicantChange = (applicantKey: string) => {
    void navigate(
      { pathname: financialPath, search },
      { replace: true, state: { applicantId: applicantKey } satisfies ApplicantRouteState },
    );
  };
  const handleMedicalApplicantChange = (applicantKey: string) => {
    void navigate(
      { pathname: medicalPath, search },
      { replace: true, state: { applicantId: applicantKey } satisfies ApplicantRouteState },
    );
  };

  const applicantBanner = (
    <ApplicantBanner
      applicationNo={applicationNo}
      rowDetails={rowDetails}
    />
  );

  if (isFinancialRoute) {
    if (financialQuery.isLoading || financialQuery.isFetching) {
      return <CustomLoader message="Loading financial details" />;
    }
    return (
      <Financial
        applicationNumber={applicationNo}
        partyId={selectedApplicant?.partyId}
        summary={applicantBanner}
        applicants={applicantOptions.map((option) => ({
          ...option,
          partyId: applicants.find((applicant) => applicant.id === option.key)?.partyId,
        }))}
        initialApplicantKey={selectedApplicant?.id}
        sections={financialQuery.data}
        actions={RETAIL_FINANCIAL_ACTIONS_CONFIG.cptNmr}
        onApplicantChange={handleFinancialApplicantChange}
        onBack={closeSubPage}
        onSaveSection={(saveRequest) => saveFinancial(saveRequest).unwrap()}
        onSubmit={closeSubPage}
      />
    );
  }

  if (isMedicalRoute) {
    if (medicalQuery.isLoading || medicalQuery.isFetching) {
      return <CustomLoader message="Loading medical details" />;
    }
    if (medicalQuery.isError) {
      return (
        <CustomBox sx={{ p: 2 }}>
          <CustomTypography>
            {readApiErrorMessage(medicalQuery.error) || "Unable to load the medical details."}
          </CustomTypography>
        </CustomBox>
      );
    }
    if (medicalQuery.data === null) {
      return (
        <CustomBox sx={{ p: 2 }}>
          <CustomTypography>No medical details found for this applicant.</CustomTypography>
        </CustomBox>
      );
    }
    return (
      <Medical
        key={activePartyId}
        applicationNumber={applicationNo}
        partyId={activePartyId || undefined}
        summary={applicantBanner}
        applicants={applicantOptions}
        initialApplicantKey={selectedApplicant?.id}
        groups={medicalQuery.data?.groups}
        sections={medicalQuery.data?.sections}
        history={medicalQuery.data?.history}
        actions={RETAIL_MEDICAL_ACTIONS_CONFIG.cptMr}
        onApplicantChange={handleMedicalApplicantChange}
        onBack={closeSubPage}
        onSaveSection={(saveRequest) => saveMedical(saveRequest).unwrap()}
        onSubmit={closeSubPage}
      />
    );
  }

  const readBreRowFinal = (rowId: string, defaultFinal: string): string => {
    if (Object.hasOwn(breRetriggerFinals, rowId)) {
      return breRetriggerFinals[rowId as keyof BreRetriggerFinalOverrides] ?? "";
    }
    return defaultFinal;
  };

  const breRows: ComparisonRow[] = breDecision.rows.map((row) => {
    const finalRaw = readBreRowFinal(row.id, row.final);
    return {
      label: row.label,
      initial: row.id === "timestamp" ? formatBreTimestamp(row.initial) : row.initial,
      final: row.id === "timestamp" ? formatBreTimestamp(finalRaw) : finalRaw,
      diff: BRE_DIFF_BY_ROW_ID[row.id],
    };
  });
  const breDiscrepancyRow = breDecision.rows.find((row) => row.id === "discrepancy");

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
      {retriggerReinstatementBreState.isLoading && <CustomLoader message="Retriggering BRE" fullScreen />}

      {applicantBanner}

      <QuickLinksModule
        items={buildQuickLinkItems(
          withProposalFormLink(
            pickQuickLinks(drs.data.quickLinkItems, quickLinksConfig.linkIds),
            drs.data.proposalFormLink,
          ),
          (message) => setSnackbarMessage(message),
          quickLinksConfig.dialogLinkIds,
        )}
        applicationNo={applicationNo}
        roleType={getDrsRoleLabel() || quickLinksConfig.defaultRoleType}
        onNavigate={(path) => {
          void navigate(path);
        }}
        onNotify={(message) => setSnackbarMessage(message)}
        dialogItemIds={[...quickLinksConfig.dialogLinkIds]}
        onDialogItemClick={(item) => {
          if (item.id === "pdr-section") {
            void navigate({
              pathname: "/pdr-section",
              search: new URLSearchParams({ applicationNo }).toString(),
            });
          }
        }}
        title="Quick Links"
      />

      <DecisionBar
        title="BRE Decision"
        items={[
          { label: "Initial", value: breDecision.initialDecision },
          { label: "Final", value: breRetriggerBarDecision ?? breDecision.decision, tone: "success" },
        ]}
        onRefresh={handleBreRetrigger}
        refreshLabel="BRE Retrigger"
        onViewDetail={() => setBreDetailOpen(true)}
      />

      <DecisionBar
        title="BRE Discrepancy"
        items={[{ label: "Final", value: breDiscrepancyRow?.final ?? "", tone: "success" }]}
      />

      <RequirementMgmt
        applicationKey={applicationNo}
        requirements={requirements}
        statusOrder={requirementStatusOrder}
        statusVariants={requirementStatusVariants}
        fieldOptions={{
          profile: drs.data?.profileOptions,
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
        onDirtyChange={setRequirementsDirty}
      />

      {/* `variant="guw"` hides the profile Edit control; tabs come from `tabs` below. */}
      <LifeAssured
        applicants={applicants}
        variant="guw"
        tabs={CVT_LIFE_ASSURED_TABS}
        onViewMedical={openMedical}
        onViewFinancial={openFinancial}
      />

      <DecisionHistory rows={decisionHistoryQuery.data ?? []} layout="accordion" sx={{ mt: "8px" }} />

      <DecisionSection
        ariaLabel="CVT Reinstatement Decision"
        remarksLabel="CVT Reinstatement Remarks"
        decisionLabel="CVT Reinstatement Decision"
        decisionOptions={decisionOptions}
        decision={decision}
        remarks={remarks}
        onDecisionChange={setDecision}
        onRemarksChange={setRemarks}
        onSubmit={handleDecisionSubmit}
        isSubmitting={fetchCvtValidationState.isLoading || completeRetailTaskState.isLoading}
      />

      <CustomDialog
        open={validationRows.length > 0}
        onClose={() => setValidationRows([])}
        title={
          <CustomTypography
            component="span"
            sx={{ fontSize: 16, fontWeight: 700 }}
          >
            Validations
          </CustomTypography>
        }
        maxWidth="md"
        fullWidth
      >
        <ValidationList rows={validationRows} />
      </CustomDialog>

      <CustomSnackbar
        open={Boolean(snackbarMessage)}
        message={snackbarMessage ?? ""}
        onClose={() => setSnackbarMessage(null)}
      />

      <CustomSnackbar
        open={saveRequirementsNoticeOpen}
        message="Please save the requirements before submitting."
        severity="warning"
        onClose={() => setSaveRequirementsNoticeOpen(false)}
      />

      <CustomDialog
        open={breDetailOpen}
        onClose={() => setBreDetailOpen(false)}
        title={
          <CustomTypography
            component="span"
            sx={{ fontSize: 16, fontWeight: 700 }}
          >
            BRE Decision
          </CustomTypography>
        }
        maxWidth="lg"
      >
        <DecisionComparisonTable
          headers={breDecision.headers}
          rows={breRows}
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
    </CustomBox>
  );
};

export default CvtReinstatementUser;