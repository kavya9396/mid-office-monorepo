import { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { drsRoutePath } from "@insurance-poc/routes";
import {
  clearBreRetriggerCount,
  clearDrsTaskIds,
  canInvokeBreRetrigger,
  getDrsApplicationNo,
  getDrsRoleLabel,
  getDrsRoleType,
  readApiErrorMessage,
  setBreRetriggerCount,
  getMasterList,
  getSessionUser,
} from "@insurance-poc/utils";
import { getGroupDrsTaskConfig } from "../../config/drsTaskConfig";

import { Box, Typography } from "@mui/material";
import { ErrorPage } from "@insurance-poc/common/error-page";
import {
  CustomButton,
  CustomDialog,
  CustomLoader,
  CustomSnackbar,
  DeleteIcon,
} from "@insurance-poc/ui";
import {
  DecisionBar,
  DecisionComparisonTable,
  type ComparisonRow,
} from "@insurance-poc/common/decision-bar";
import { DetailCard } from "@insurance-poc/common/detail-card";
import { BannerSearch } from "@insurance-poc/common/search-application";
import { DecisionSection, type DecisionSubmitPayload } from "@insurance-poc/common/decision-section";
import { ValidationList, type ValidationRow } from "@insurance-poc/common/validation-list";
import {
  hasPendingPanPendcode,
  LifeAssured,
  type LifeAssuredTab,
  PAN_INVALID_SUBMIT_BLOCKED_MESSAGE,
  type LifeAssuredApplicant,
  type PanStatus,
  type PanValidationInput,
  type PanValidationResult,
} from "@insurance-poc/common/life-assured";
import { Financial } from "@insurance-poc/common/financial";
import { Medical } from "@insurance-poc/common/medical";
import {
  RequirementMgmt,
  isNewRequirement,
  type RequirementItem,
} from "@insurance-poc/common/requirement-mgmt";
import { QuickLinksModule } from "@insurance-poc/common/quick-links";
import { pickQuickLinks } from "@insurance-poc/common/quick-link-items";
import { ApplicantProfile } from "@insurance-poc/common/applicant-profile";
import {
  requirementStatusOrder,
  requirementStatusVariants,
} from "./requirementData";
import { readEditOptions } from "./lifeAssuredData";
import { useRetriggerGroupBreMutation } from "../../services/breRetriggerApi";
import { useCompleteGroupTaskMutation } from "../../services/completeTaskApi";
import {
  useGetGroupDrsQuery,
  useSaveGroupDrsApplicantMutation,
  useSaveGroupDrsRequirementsMutation,
} from "../../services/drsApi";
import {
  useGetGroupFinancialDetailsQuery,
  useSaveGroupFinancialMutation,
} from "../../services/financialApi";
import {
  useGetGroupMedicalDetailsQuery,
  useSaveGroupMedicalMutation,
} from "../../services/medicalApi";
import type { BreRow, CardType } from "../../services/drsService";
import { useFetchDvtValidationMutation } from "../../services/dvtValidationApi";
import { useValidateNsdlPanMutation } from "../../services/nsdlApi";
import {
  createNsdlPanValidateRequest,
  resolveNsdlOutcome,
  type NsdlOutcome,
  type NsdlPanValidateResult,
} from "../../services/nsdlService";
import { GROUP_FINANCIAL_ACTIONS_CONFIG } from "../config/financialActions.config";
import { GROUP_MEDICAL_ACTIONS_CONFIG } from "../config/medicalActions.config";
import { GROUP_QUICK_LINKS_CONFIG } from "../config/quickLinks.config";
import { formatBreTimestamp } from "./breFormat";
import { buildQuickLinkItems, withProposalFormLink } from "./guwQuickLinks";

const CARD_TITLES: Record<CardType, string> = {
  APPLICATION: "Application Detail",
  SOURCE: "Source Detail",
  GROUP: "Group Detail",
  RISK: "Risk Detail",
};


const quickLinksConfig = GROUP_QUICK_LINKS_CONFIG.dvt;

/** The selected applicant travels in the router's navigation state, so the URL stays `/financial` / `/medical`. */
type ApplicantRouteState = { applicantId?: string };

const readApplicantId = (state: unknown): string | undefined => {
  if (typeof state !== "object" || state === null || !("applicantId" in state)) return undefined;
  const { applicantId } = state as ApplicantRouteState;
  return typeof applicantId === "string" && applicantId.trim().length > 0 ? applicantId.trim() : undefined;
};

/** Life assured profile tabs shown on the DVT DRS. */
const DVT_LIFE_ASSURED_TABS: LifeAssuredTab[] = [
  "imageDetails",
  "personalKyc",
  "contactAddress",
  "productDetails",
  "nominee",
  "lifestyle",
];

/** DVT decision dropdown options from the post-login master data (`misc` list, type `DVT_TERM_DESC`). */
const readDvtDecisionOptions = () =>
  getMasterList("misc", "DVT_TERM_DESC")
    .filter((entry) => entry.isActive === "Y")
    .map((entry) => ({ label: entry.description, value: entry.code }));

export interface DvtUserProps {
  previousPolicyMode?: "page" | "modal";
}


function readQueryError(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null) {
    if ("error" in error && typeof error.error === "string" && error.error.length > 0) {
      return error.error;
    }
    if ("message" in error && typeof error.message === "string" && error.message.length > 0) {
      return error.message;
    }
  }
  return undefined;
}

function readMedicalError(error: unknown): string {
  const message = readApiErrorMessage(error);
  return message.length > 0 ? message : "Unable to load the medical details.";
}

/** Loading, error and "not found" states of the medical fetch; `null` when the medical data is ready to render. */
function renderMedicalStatus(medicalQuery: ReturnType<typeof useGetGroupMedicalDetailsQuery>) {
  if (medicalQuery.isLoading || medicalQuery.isFetching) {
    return <CustomLoader message="Loading medical details" />;
  }
  if (medicalQuery.isError) {
    return (
      <Box sx={{ p: 2 }}>
        <Typography>{readMedicalError(medicalQuery.error)}</Typography>
      </Box>
    );
  }
  // `null` means the API found no medical record; show that instead of another record.
  if (medicalQuery.data === null) {
    return (
      <Box sx={{ p: 2 }}>
        <Typography>No medical details found for this applicant.</Typography>
      </Box>
    );
  }
  return null;
}

// Which BRE rows highlight differences between Initial and Final (as in the prototype)
const BRE_DIFF_BY_ROW_ID: Record<string, ComparisonRow["diff"]> = {
  decision: "value",
  discrepancy: "tokens",
};

type NsdlValidateResponse = Awaited<ReturnType<ReturnType<typeof useValidateNsdlPanMutation>[0]>>;

/** A failed call is an API error: the message is the API's, or the error text. */
const readNsdlResult = (response: NsdlValidateResponse): NsdlPanValidateResult =>
  "data" in response && response.data
    ? response.data
    : {
        apiSuccess: false,
        panValid: false,
        message: readApiErrorMessage(response.error),
        matches: { nameMatching: false, dobMatching: false, aadharSeeding: false },
      };

const toPanValidationResult = (result: NsdlPanValidateResult, outcome: NsdlOutcome): PanValidationResult => ({
  apiFailed: !result.apiSuccess,
  message: result.message,
  matches: result.matches,
  panValid: outcome === "apiErrorShowMessage" ? undefined : outcome === "success",
  raisePendcode: outcome === "apiErrorRaisePendcode",
});

const readApplicantName = (applicant: LifeAssuredApplicant | undefined): string => {
  const value = applicant?.personalFields.find((field) => field.label === "Applicant Name")?.value;
  return value === null || value === undefined ? "" : String(value);
};
type BreRetriggerFinalOverrides = Partial<
  Record<"status" | "decision" | "remarks" | "discrepancy" | "timestamp", string>
>;

type MemberDecision = { remarks: string; decision: string };

/** The API's error message, or `fallback` when it has none. */
const apiMessageOr = (reason: unknown, fallback: string): string => {
  const message = readApiErrorMessage(reason);
  return message.length > 0 ? message : fallback;
};

const isMemberDecisionIncomplete = (value: MemberDecision | undefined): boolean =>
  !value || value.remarks.trim() === "" || value.decision === "";

/** True when the saved PAN check still matches the PAN and birthdate currently entered. */
const isSamePanInput = (invalid: PanValidationInput, status: PanStatus): boolean =>
  invalid.panNumber === status.panNumber && invalid.dob === status.dob;

/** DRS, Financial and Medical page paths; all empty until the application number is known. */
const buildDrsPaths = (applicationNo: string) => {
  if (applicationNo.length === 0) return { drsBasePath: "", financialPath: "", medicalPath: "" };
  return {
    drsBasePath: drsRoutePath(applicationNo),
    financialPath: drsRoutePath(applicationNo, "financial"),
    medicalPath: drsRoutePath(applicationNo, "medical"),
  };
};

/** The Financial / Medical fetch runs only on its own route, once the application and party are known. */
const shouldSkipDetails = (isRoute: boolean, applicationNo: string, partyId: string): boolean =>
  !isRoute || !applicationNo || !partyId;

const orUndefined = <T,>(list: T[]): T[] | undefined => (list.length > 0 ? list : undefined);

type SubmitBlocker = "memberDecision" | "requirementsUnsaved" | "invalidPan" | "missingApplication";

/** First reason the decision cannot be submitted yet, in the order the user must fix them. */
const findSubmitBlocker = (state: {
  memberDecisionMissing: boolean;
  requirementsDirty: boolean;
  hasInvalidPan: boolean;
  appNo: string;
}): SubmitBlocker | null => {
  if (state.memberDecisionMissing) return "memberDecision";
  if (state.requirementsDirty) return "requirementsUnsaved";
  if (state.hasInvalidPan) return "invalidPan";
  if (state.appNo.length === 0) return "missingApplication";
  return null;
};

const readBreRowFinal = (
  finals: BreRetriggerFinalOverrides,
  rowId: string,
  defaultFinal: string,
): string => {
  if (Object.hasOwn(finals, rowId)) {
    return finals[rowId as keyof BreRetriggerFinalOverrides] ?? "";
  }
  return defaultFinal;
};

const buildBreRows = (rows: BreRow[], finals: BreRetriggerFinalOverrides): ComparisonRow[] =>
  rows.map((row) => {
    const finalRaw = readBreRowFinal(finals, row.id, row.final);
    return {
      label: row.label,
      initial: row.id === "timestamp" ? formatBreTimestamp(row.initial) || row.initial : row.initial,
      final: row.id === "timestamp" ? formatBreTimestamp(finalRaw) || finalRaw : finalRaw,
      diff: BRE_DIFF_BY_ROW_ID[row.id],
    };
  });

const DvtUser = () => {
  const navigate = useNavigate();
  const { pathname, search, state: locationState } = useLocation();
  const [params] = useSearchParams();
  const { applicationNo: applicationNoParam } = useParams();
  const lowerPath = pathname.toLowerCase();
  const isFinancialRoute = lowerPath.includes("/drs/financial");
  const isMedicalRoute = lowerPath.includes("/drs/medical");
  const requestedApplicationNo = applicationNoParam?.trim() || getDrsApplicationNo();
  const roleType = getDrsRoleType();
  const drsTaskConfig = getGroupDrsTaskConfig(roleType);
  const drs = useGetGroupDrsQuery(
    {
      applicationNo: requestedApplicationNo,
      ...drsTaskConfig,
    },
    // Always hit the DRS API when the screen mounts; otherwise RTK Query serves the cached
    // result (keepUnusedDataFor defaults to 60s) when the user comes back to the same task.
    { skip: requestedApplicationNo.length === 0, refetchOnMountOrArgChange: true },
  );
  const applicationNo = requestedApplicationNo || drs.data?.applicationNo || "";
  const { drsBasePath, financialPath, medicalPath } = buildDrsPaths(applicationNo);

  const applicants = drs.data?.applicants ?? [];
  const memberTypes = drs.data?.memberTypes ?? [];
  const profileOptions = drs.data?.profileOptions ?? memberTypes.map((type) => ({ label: type, value: type }));
  const currentApplicantId = readApplicantId(locationState);
  const selectedApplicant =
    applicants.find((a) => a.id === currentApplicantId) ?? applicants[0];
  const activePartyId = selectedApplicant?.partyId ?? "";

  const financialQuery = useGetGroupFinancialDetailsQuery(
    { applicationNumber: applicationNo, partyId: activePartyId },
    { skip: shouldSkipDetails(isFinancialRoute, applicationNo, activePartyId) },
  );
  const [saveFinancial] = useSaveGroupFinancialMutation();
  const medicalQuery = useGetGroupMedicalDetailsQuery(
    { applicationNumber: applicationNo, partyId: activePartyId },
    { skip: shouldSkipDetails(isMedicalRoute, applicationNo, activePartyId) },
  );
  const [saveMedical] = useSaveGroupMedicalMutation();
  const [saveGroupDrsRequirements] = useSaveGroupDrsRequirementsMutation();
  const [saveGroupDrsApplicant] = useSaveGroupDrsApplicantMutation();

  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);
  const [applicantProfileOpen, setApplicantProfileOpen] = useState(false);
  const [breDetailOpen, setBreDetailOpen] = useState(false);
  const [decision, setDecision] = useState("");
  const [remarks, setRemarks] = useState("");
  // Remarks + decision entered in each life assured's own decision section, keyed by applicant id.
  const [memberDecisions, setMemberDecisions] = useState<Record<string, { remarks: string; decision: string }>>({});
  const [showMemberDecisionErrors, setShowMemberDecisionErrors] = useState(false);
  const [completeGroupTask, completeGroupTaskState] = useCompleteGroupTaskMutation();
  const [fetchDvtValidation, fetchDvtValidationState] = useFetchDvtValidationMutation();
  const [validationRows, setValidationRows] = useState<ValidationRow[]>([]);
  const [validateNsdlPan] = useValidateNsdlPanMutation();
  // Last NSDL result per applicant; kept here so it survives closing the dialog and the submit step can read it.
  const [panStatusByApplicant, setPanStatusByApplicant] = useState<Record<string, PanStatus>>({});
  // Applicants whose PAN NSDL found invalid (API ok, pan_validation false). Any of them blocks case submission.
  // Cleared when that applicant's PAN or Birthdate changes, or when a later validation succeeds.
  const [invalidPanByApplicant, setInvalidPanByApplicant] = useState<Record<string, PanValidationInput>>({});
  const [panBlockedNoticeOpen, setPanBlockedNoticeOpen] = useState(false);
  // Requirement Management has edits (status change, added rows...) that were not saved yet.
  const [requirementsDirty, setRequirementsDirty] = useState(false);
  const [saveRequirementsNoticeOpen, setSaveRequirementsNoticeOpen] = useState(false);
  const handlePanStatusChange = (applicantId: string, status: PanStatus) => {
    setPanStatusByApplicant((current) => ({ ...current, [applicantId]: status }));
    setInvalidPanByApplicant((current) => {
      const invalid = current[applicantId];
      if (!invalid || isSamePanInput(invalid, status)) return current;
      const { [applicantId]: _removed, ...rest } = current;
      return rest;
    });
  };
  const handleValidatePan = async (
    applicantId: string,
    input: PanValidationInput,
  ): Promise<PanValidationResult> => {
    const applicant = applicants.find((item) => item.id === applicantId);
    const request = createNsdlPanValidateRequest({
      applicationNumber: applicationNo,
      pan: input.panNumber,
      name: readApplicantName(applicant),
      dob: input.dob,
      fatherName: "",
    });
    const pendingPanPendcode = hasPendingPanPendcode(drs.data?.requirements ?? []);
    const response = await validateNsdlPan(request);
    const result = readNsdlResult(response);
    const outcome = resolveNsdlOutcome(result, pendingPanPendcode);
    if (outcome === "blocked") {
      setInvalidPanByApplicant((current) => ({ ...current, [applicantId]: input }));
    } else {
      // Success or an API failure: the applicant no longer blocks case submission.
      setInvalidPanByApplicant((current) => {
        const { [applicantId]: _removed, ...rest } = current;
        return rest;
      });
    }
    return toPanValidationResult(result, outcome);
  };
  const [retriggerGroupBre, retriggerGroupBreState] = useRetriggerGroupBreMutation();
  const [breRetriggerFinals, setBreRetriggerFinals] = useState<BreRetriggerFinalOverrides>({});
  const [breRetriggerBarDecision, setBreRetriggerBarDecision] = useState<string | null>(null);
  const [breRetriggerLimitDialogOpen, setBreRetriggerLimitDialogOpen] = useState(false);

  const goToInbox = () => {
    clearBreRetriggerCount();
    void navigate("/inbox", { replace: true });
  };

  useEffect(() => {
    setBreRetriggerFinals({});
    setBreRetriggerBarDecision(null);
  }, [applicationNo]);

  const openFinancial = (applicantId: string) => {
    void navigate({ pathname: financialPath, search }, { state: { applicantId } satisfies ApplicantRouteState });
  };
  const closeFinancial = () => {
    void navigate({ pathname: drsBasePath, search });
  };
  const openMedical = (applicantId: string) => {
    void navigate({ pathname: medicalPath, search }, { state: { applicantId } satisfies ApplicantRouteState });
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

  const handleBreRetrigger = async () => {
    const appNo = applicationNo.trim();
    if (appNo.length === 0) {
      setSnackbarMessage("Application number is missing.");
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
    } catch (reason: unknown) {
      setBreRetriggerFinals((previous) => ({ ...previous, status: "" }));
      setSnackbarMessage(apiMessageOr(reason, "Unable to retrigger BRE."));
    }
  };
  const handleApplicantAction = (action: string) => (applicantId: string) =>
    console.log(`${action} clicked`, applicantId);
  const handleMemberDecisionChange = (applicantId: string, value: MemberDecision) =>
    setMemberDecisions((current) => ({ ...current, [applicantId]: value }));
  const isMemberDecisionMissing = applicants.some((applicant) =>
    isMemberDecisionIncomplete(memberDecisions[applicant.id]),
  );
  const submitBlockerActions: Record<SubmitBlocker, () => void> = {
    memberDecision: () => undefined,
    requirementsUnsaved: () => setSaveRequirementsNoticeOpen(true),
    invalidPan: () => setPanBlockedNoticeOpen(true),
    missingApplication: () => setSnackbarMessage("Application number is missing."),
  };
  const handleDecisionSubmit = async (payload: DecisionSubmitPayload) => {
    const appNo = applicationNo.trim();
    const blocker = findSubmitBlocker({
      memberDecisionMissing: isMemberDecisionMissing,
      requirementsDirty,
      hasInvalidPan: Object.keys(invalidPanByApplicant).length > 0,
      appNo,
    });
    if (blocker) {
      submitBlockerActions[blocker]();
      return;
    }
    // Validation API first; the complete-task API is called only when it returns no validations.
    try {
      // One entry per life assured, each with the decision chosen in its own decision section.
      const validation = await fetchDvtValidation({
        userId: getSessionUser()?.username ?? "",
        role: "DVT",
        applicationNo: appNo,
        partyDecision: applicants.map((applicant) => {
          const partyId = applicant.partyId ?? "";
          return {
            partyId,
            decision: memberDecisions[applicant.id]?.decision ?? "",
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
      setSnackbarMessage(apiMessageOr(reason, "Unable to validate the DVT decision."));
      return;
    }
    try {
      await completeGroupTask({
        appNo,
        decision: payload.decision,
        remarks: payload.remarks,
      }).unwrap();
      clearDrsTaskIds();
      goToInbox();
    } catch (reason: unknown) {
      const apiMessage = readApiErrorMessage(reason);
      if (apiMessage.length > 0) {
        setSnackbarMessage(apiMessage);
      }
    }
  };

  const handleSaveRequirements = async (updatedRequirements: RequirementItem[]) => {
    console.log("[handleSaveRequirements] On click Save - Requirements list:", updatedRequirements);
    try {
      await saveGroupDrsRequirements({
        applicationNo,
        roleType: drsTaskConfig.roleType,
        screenType: drsTaskConfig.screenType,
        businessType: drsTaskConfig.businessType,
        lob: "G",
        requirements: updatedRequirements,
        initialRequirements: drs.data?.requirements,
        queryArg: {
          applicationNo: requestedApplicationNo,
          ...drsTaskConfig,
        },
      }).unwrap();
      setSnackbarMessage("Requirements saved successfully.");
    } catch (err: unknown) {
      setSnackbarMessage(readApiErrorMessage(err) || "Failed to save requirements.");
    }
  };

  const handleSaveEditApplicant = async (
    applicantId: string,
    values: Parameters<NonNullable<React.ComponentProps<typeof LifeAssured>["onSaveEdit"]>>[1],
    nominees: Parameters<NonNullable<React.ComponentProps<typeof LifeAssured>["onSaveEdit"]>>[2],
    riders: Parameters<NonNullable<React.ComponentProps<typeof LifeAssured>["onSaveEdit"]>>[3],
    loan: Parameters<NonNullable<React.ComponentProps<typeof LifeAssured>["onSaveEdit"]>>[4],
  ) => {
    const applicant = applicants.find((a) => a.id === applicantId);
    console.log("[handleSaveEditApplicant] Saving applicant:", applicantId, { values, nominees, riders, loan });
    try {
      await saveGroupDrsApplicant({
        applicationNo,
        applicantId,
        partyId: applicant?.partyId,
        memberType: applicant?.memberType ?? applicantId,
        values,
        nominees,
        riders,
        loan,
        initialValues: applicant?.editValues,
        initialNominees: applicant?.editNominees,
        initialRiders: applicant?.editRiders,
        initialLoan: applicant?.editLoan,
        roleType: drsTaskConfig.roleType,
        screenType: drsTaskConfig.screenType,
        businessType: drsTaskConfig.businessType,
        queryArg: {
          applicationNo: requestedApplicationNo,
          ...drsTaskConfig,
        },
      }).unwrap();
      setSnackbarMessage("Member profile updated successfully.");
    } catch (err: unknown) {
      setSnackbarMessage(readApiErrorMessage(err) || "Failed to update member profile.");
    }
  };

  if (drs.isLoading) {
    return <CustomLoader message="Loading application" />;
  }

  if (drs.isError || !drs.data) {
    return <ErrorPage status={500} description={readQueryError(drs.error)} />;
  }

  const { cardDetails, breDecision, dvtDecision, requirements } = drs.data;
  // Master data first, then the DRS response; undefined lets DecisionSection use its defaults.
  const decisionOptions = [readDvtDecisionOptions(), dvtDecision.decisionOptions].find((options) => options.length > 0);

  const detailCards = (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
          gap: 2,
        }}
      >
        {cardDetails.map((card) => (
          <DetailCard
            key={card.type}
            title={CARD_TITLES[card.type]}
            attributes={card.attributes}
            expandedAttributes={card.expandedAttributes}
            tables={card.tables}
          />
        ))}
      </Box>
      <BannerSearch mt={0} />
    </Box>
  );

  if (isFinancialRoute) {
    if (financialQuery.isLoading || financialQuery.isFetching) {
      return <CustomLoader message="Loading financial details" />;
    }
    const financialApplicants = applicants.map((applicant) => ({
      key: applicant.id,
      label: applicant.label,
      partyId: applicant.partyId,
    }));
    return (
      <Financial
        applicationNumber={applicationNo}
        partyId={selectedApplicant?.partyId}
        summary={detailCards}
        applicants={orUndefined(financialApplicants)}
        initialApplicantKey={selectedApplicant?.id || undefined}
        sections={financialQuery.data}
        actions={GROUP_FINANCIAL_ACTIONS_CONFIG.dvt}
        onApplicantChange={handleFinancialApplicantChange}
        onSaveSection={(saveRequest) => saveFinancial(saveRequest).unwrap()}
        onSubmit={closeFinancial}
      />
    );
  }

  if (isMedicalRoute) {
    const medicalApplicants = applicants.map((applicant) => ({ key: applicant.id, label: applicant.label }));
    const medicalStatus = renderMedicalStatus(medicalQuery);
    if (medicalStatus) return medicalStatus;
    return (
      <Medical
        // A new key per applicant resets the form state held inside Medical.
        key={`${activePartyId}`}
        summary={detailCards}
        applicationNumber={applicationNo}
        partyId={activePartyId}
        applicants={orUndefined(medicalApplicants)}
        initialApplicantKey={currentApplicantId}
        groups={medicalQuery.data?.groups}
        sections={medicalQuery.data?.sections}
        history={medicalQuery.data?.history}
        actions={GROUP_MEDICAL_ACTIONS_CONFIG.dvt}
        onApplicantChange={handleMedicalApplicantChange}
        onSaveSection={(saveRequest) => saveMedical(saveRequest).unwrap()}
        onSubmit={(payload) => console.log("Submit medical", payload)}
      />
    );
  }

  const breRows = buildBreRows(breDecision.rows, breRetriggerFinals);

  return (
    <Box sx={{ position: "relative", minHeight: "100%", p:2, display: "flex", gap:2, flexDirection: "column" }}>
      {retriggerGroupBreState.isLoading && (
        <CustomLoader message="Retriggering BRE" fullScreen />
      )}

      {detailCards}

      <QuickLinksModule
        items={buildQuickLinkItems(
          withProposalFormLink(pickQuickLinks(drs.data.quickLinks.items, quickLinksConfig.linkIds), drs.data.quickLinks.proposalFormLink),
          (message) => setSnackbarMessage(message),
          quickLinksConfig.dialogLinkIds,
        )}
        applicationNo={applicationNo}
        roleType={getDrsRoleLabel() || params.get("role")?.trim() || quickLinksConfig.defaultRoleType}
        onNavigate={(path) => {
          void navigate(path);
        }}
        onNotify={(message) => setSnackbarMessage(message)}
        dialogItemIds={[...quickLinksConfig.dialogLinkIds]}
        onDialogItemClick={() => setApplicantProfileOpen(true)}
        title="Quick Links"
      />

      <ApplicantProfile
        applicants={drs.data.quickLinks.applicantProfile ?? []}
        open={applicantProfileOpen}
        onClose={() => setApplicantProfileOpen(false)}
      />

      <CustomSnackbar
        open={Boolean(snackbarMessage)}
        message={snackbarMessage ?? ""}
        onClose={() => setSnackbarMessage(null)}
      />

      <CustomSnackbar
        open={panBlockedNoticeOpen}
        message={PAN_INVALID_SUBMIT_BLOCKED_MESSAGE}
        severity="error"
        autoHideDuration={8000}
        onClose={() => setPanBlockedNoticeOpen(false)}
      />

      <CustomSnackbar
        open={saveRequirementsNoticeOpen}
        message="Please save the requirements before submitting."
        severity="warning"
        onClose={() => setSaveRequirementsNoticeOpen(false)}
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

      <RequirementMgmt
        applicationKey={applicationNo}
        requirements={requirements}
        statusOrder={requirementStatusOrder}
        statusVariants={requirementStatusVariants}
        fieldOptions={{
          profile: orUndefined(profileOptions),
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

      <LifeAssured
        applicants={applicants}
        tabs={DVT_LIFE_ASSURED_TABS}
        editOptions={readEditOptions()}
        onEdit={handleApplicantAction("Edit")}
        onSaveEdit={handleSaveEditApplicant}
        onViewMedical={openMedical}
        onViewFinancial={openFinancial}
        onValidatePan={handleValidatePan}
        panStatusByApplicant={panStatusByApplicant}
        onPanStatusChange={handlePanStatusChange}
        showDecision
        showDecisionErrors={showMemberDecisionErrors}
        onMemberDecisionChange={handleMemberDecisionChange}
        decisionOptions={decisionOptions}
        decisionCode={dvtDecision.decisionCode}
      />

      <DecisionSection
        decisionOptions={decisionOptions}
        decision={decision}
        remarks={remarks}
        onDecisionChange={setDecision}
        onRemarksChange={setRemarks}
        defaultDecisionCode={dvtDecision.decisionCode}
        onSubmit={handleDecisionSubmit}
        onSubmitAttempt={() => setShowMemberDecisionErrors(true)}
        isSubmitting={fetchDvtValidationState.isLoading || completeGroupTaskState.isLoading}
      />

      <CustomDialog
        open={validationRows.length > 0}
        onClose={() => setValidationRows([])}
        title={
          <Typography component="span" sx={{ fontSize: 16, fontWeight: 700 }}>
            Validations
          </Typography>
        }
        maxWidth="md"
        fullWidth
      >
        <ValidationList rows={validationRows} />
      </CustomDialog>

      <CustomDialog
        open={breDetailOpen}
        onClose={() => setBreDetailOpen(false)}
        title={
          <Typography
            component="span"
            sx={{ fontSize: 16, fontWeight: 700 }}
          >
            BRE Decision
          </Typography>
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
    </Box>
  );
};

export default DvtUser;