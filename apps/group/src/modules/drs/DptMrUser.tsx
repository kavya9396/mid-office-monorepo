import { useMemo, useState, type ReactNode } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Box, Typography } from "@mui/material";
import { ErrorPage } from "@insurance-poc/common/error-page";
import { CustomButton, CustomLoader, CustomSnackbar, DeleteIcon } from "@insurance-poc/ui";
import { drsRoutePath } from "@insurance-poc/routes";
import { clearDrsTaskIds, getDrsApplicationNo, getDrsRoleLabel, getMasterList, readApiErrorMessage } from "@insurance-poc/utils";
import { DecisionSection, type DecisionSubmitPayload } from "@insurance-poc/common/decision-section";
import { DetailCard } from "@insurance-poc/common/detail-card";
import { BannerSearch } from "@insurance-poc/common/search-application";
import { ApplicantProfile } from "@insurance-poc/common/applicant-profile";
import type { LifeAssuredTab } from "@insurance-poc/common/life-assured";
import { Medical } from "@insurance-poc/common/medical";
import { QuickLinksModule } from "@insurance-poc/common/quick-links";
import { pickQuickLinks } from "@insurance-poc/common/quick-link-items";
import {
  RequirementMgmt,
  isNewRequirement,
  type RequirementItem,
} from "@insurance-poc/common/requirement-mgmt";
import { getGroupDrsTaskConfig } from "../../config/drsTaskConfig";
import { useCompleteGroupTaskMutation } from "../../services/completeTaskApi";
import { useGetGroupDrsQuery, useSaveGroupDrsRequirementsMutation } from "../../services/drsApi";
import { useGetGroupMedicalDetailsQuery, useSaveGroupMedicalMutation } from "../../services/medicalApi";
import type { CardType } from "../../services/drsService";
import { GROUP_MEDICAL_ACTIONS_CONFIG } from "../config/medicalActions.config";
import { GROUP_QUICK_LINKS_CONFIG } from "../config/quickLinks.config";
import { buildQuickLinkItems, withProposalFormLink } from "./guwQuickLinks";
import { requirementStatusOrder, requirementStatusVariants } from "./requirementData";

const DPT_MR_ROLE_TYPE = "GROUP_DATA_ENTRY_MR_TASK";

const quickLinksConfig = GROUP_QUICK_LINKS_CONFIG.dptMr;

const APPLICANT_PROFILE_LINK_ID = "applicant-profile";
const APPLICANT_PROFILE_LINK_LABEL = "Applicant Profile";
const NO_APPLICANT_PROFILE_MESSAGE = "No data available for Applicant Profile.";

const DPT_MR_PROFILE_TABS: LifeAssuredTab[] = ["imageDetails", "personalKyc", "contactAddress", "paymentPayout"];

/** `misc` master row type holding the decision options (same as DVT). */
const DPT_MR_DECISION_MISC_TYPE = "DVT_TERM_DESC";

/** Requirement save `lob` for Group. */
const GROUP_LOB = "G";

const CARD_TITLES: Record<CardType, string> = {
  APPLICATION: "Application Detail",
  SOURCE: "Source Detail",
  GROUP: "Group Detail",
  RISK: "Risk Detail",
};

/** The selected applicant travels in the router's navigation state, so the URL stays `/medical`. */
type ApplicantRouteState = { applicantId?: string };

const readApplicantId = (state: unknown): string | undefined => {
  if (typeof state !== "object" || state === null || !("applicantId" in state)) return undefined;
  const { applicantId } = state as ApplicantRouteState;
  return typeof applicantId === "string" && applicantId.trim().length > 0 ? applicantId.trim() : undefined;
};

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

/** Loading, error and "not found" states of the medical fetch; `null` when the medical data is ready to render. */
function renderMedicalStatus(medicalQuery: ReturnType<typeof useGetGroupMedicalDetailsQuery>) {
  if (medicalQuery.isLoading || medicalQuery.isFetching) {
    return <CustomLoader message="Loading medical details" />;
  }
  if (medicalQuery.isError) {
    const message = readApiErrorMessage(medicalQuery.error);
    return (
      <Box sx={{ p: 2 }}>
        <Typography>{message.length > 0 ? message : "Unable to load the medical details."}</Typography>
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

/** Group DRS for `roleType` `GROUP_DATA_ENTRY_MR_TASK`. */
const DptMrUser = () => {
  const { applicationNo: applicationNoParam } = useParams();
  const applicationNo = applicationNoParam?.trim() || getDrsApplicationNo();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { search, pathname, state: locationState } = useLocation();
  const isMedicalRoute = pathname.toLowerCase().includes("/drs/medical");
  const drsBasePath = applicationNo.length > 0 ? drsRoutePath(applicationNo) : "";
  const medicalPath = applicationNo.length > 0 ? drsRoutePath(applicationNo, "medical") : "";
  const currentApplicantId = readApplicantId(locationState);

  const drsTaskConfig = getGroupDrsTaskConfig(DPT_MR_ROLE_TYPE);
  const drsQueryArg = { applicationNo, ...drsTaskConfig };
  const drs = useGetGroupDrsQuery(drsQueryArg, {
    skip: applicationNo.length === 0,
    // Always hit the DRS API when the screen mounts instead of serving the cached result.
    refetchOnMountOrArgChange: true,
  });
  const applicants = drs.data?.applicants ?? [];
  const selectedApplicant = applicants.find((applicant) => applicant.id === currentApplicantId) ?? applicants[0];
  const activePartyId = selectedApplicant?.partyId ?? "";
  const medicalQuery = useGetGroupMedicalDetailsQuery(
    { applicationNumber: applicationNo, partyId: activePartyId },
    { skip: !isMedicalRoute || !applicationNo || !activePartyId },
  );
  const [saveMedical] = useSaveGroupMedicalMutation();
  const [saveGroupDrsRequirements] = useSaveGroupDrsRequirementsMutation();
  const [completeGroupTask, completeGroupTaskState] = useCompleteGroupTaskMutation();
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);
  const [remarks, setRemarks] = useState("");
  const [decision, setDecision] = useState("");
  const decisionOptions = useMemo(
    () =>
      getMasterList("misc", DPT_MR_DECISION_MISC_TYPE)
        .filter((entry) => entry.isActive === "Y")
        .map((entry) => ({ label: entry.description, value: entry.code })),
    [],
  );
  const [applicantProfileOpen, setApplicantProfileOpen] = useState(false);

  const handleSubmit = async (submitted: DecisionSubmitPayload) => {
    if (completeGroupTaskState.isLoading) return;
    if (applicationNo.length === 0) {
      setSnackbarMessage("Application number is missing.");
      return;
    }
    const payload = { appNo: applicationNo, decision: submitted.decision, remarks: submitted.remarks };
    try {
      await completeGroupTask(payload).unwrap();
      clearDrsTaskIds();
      void navigate("/inbox", { replace: true });
    } catch (reason: unknown) {
      setSnackbarMessage(readApiErrorMessage(reason) || "Unable to complete the task.");
    }
  };

  const handleSaveRequirements = async (updatedRequirements: RequirementItem[]) => {
    try {
      await saveGroupDrsRequirements({
        applicationNo,
        roleType: drsTaskConfig.roleType,
        screenType: drsTaskConfig.screenType,
        businessType: drsTaskConfig.businessType,
        lob: GROUP_LOB,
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
    return <ErrorPage status={500} description={readQueryError(drs.error)} />;
  }

  const profileOptions = drs.data.profileOptions ?? (drs.data.memberTypes ?? []).map((type) => ({ label: type, value: type }));
  const closeSubPage = () => {
    void navigate({ pathname: drsBasePath, search });
  };

  const renderDetailCards = (action?: ReactNode) => (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 2 }}>
        {drs.data.cardDetails.map((card) => (
          <DetailCard
            key={card.type}
            title={CARD_TITLES[card.type]}
            attributes={card.attributes}
            expandedAttributes={card.expandedAttributes}
            tables={card.tables}
          />
        ))}
      </Box>
      <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
        {action}
        <Box sx={{ flex: 1 }}>
          <BannerSearch mt={0} />
        </Box>
      </Box>
    </Box>
  );

  // The DRS may omit the `applicantProfile` sub-section; the link must still be listed.
  const drsQuickLinks = pickQuickLinks(drs.data.quickLinks.items, quickLinksConfig.linkIds);
  const quickLinkItems = drsQuickLinks.some((item) => item.id === APPLICANT_PROFILE_LINK_ID)
    ? drsQuickLinks
    : [{ id: APPLICANT_PROFILE_LINK_ID, label: APPLICANT_PROFILE_LINK_LABEL }, ...drsQuickLinks];
  const applicantProfiles = drs.data.quickLinks.applicantProfile ?? [];

  const handleApplicantProfileClick = () => {
    if (applicantProfiles.length === 0) {
      setSnackbarMessage(NO_APPLICANT_PROFILE_MESSAGE);
      return;
    }
    setApplicantProfileOpen(true);
  };

  if (isMedicalRoute) {
    const medicalApplicants = applicants.map((applicant) => ({ key: applicant.id, label: applicant.label }));
    const medicalStatus = renderMedicalStatus(medicalQuery);
    if (medicalStatus) return medicalStatus;
    return (
      <Medical
        // A new key per applicant resets the form state held inside Medical.
        key={activePartyId}
        summary={renderDetailCards()}
        applicationNumber={applicationNo}
        partyId={activePartyId}
        applicants={medicalApplicants.length > 0 ? medicalApplicants : undefined}
        initialApplicantKey={selectedApplicant?.id}
        groups={medicalQuery.data?.groups}
        sections={medicalQuery.data?.sections}
        history={medicalQuery.data?.history}
        actions={GROUP_MEDICAL_ACTIONS_CONFIG.dptMr}
        onApplicantChange={(applicantKey) => {
          void navigate(
            { pathname: medicalPath, search },
            { replace: true, state: { applicantId: applicantKey } satisfies ApplicantRouteState },
          );
        }}
        onSaveSection={(saveRequest) => saveMedical(saveRequest).unwrap()}
        onSubmit={closeSubPage}
      />
    );
  }

  return (
    <Box sx={{ position: "relative", minHeight: "100%", p: 2, display: "flex", gap: 2, flexDirection: "column" }}>
      {renderDetailCards(
        <CustomButton
          onClick={() => {
            void navigate(
              { pathname: medicalPath, search },
              { state: { applicantId: selectedApplicant?.id } satisfies ApplicantRouteState },
            );
          }}
        >
          View Medical
        </CustomButton>,
      )}

      <QuickLinksModule
        items={buildQuickLinkItems(
          withProposalFormLink(quickLinkItems, drs.data.quickLinks.proposalFormLink),
          (message) => setSnackbarMessage(message),
          quickLinksConfig.dialogLinkIds,
        )}
        applicationNo={applicationNo}
        roleType={getDrsRoleLabel() || params.get("role")?.trim() || quickLinksConfig.defaultRoleType}
        onNavigate={(path) => {
          void navigate(path);
        }}
        onNotify={(message) => setSnackbarMessage(message)}
        title="Quick Links"
        dialogItemIds={[...quickLinksConfig.dialogLinkIds]}
        onDialogItemClick={handleApplicantProfileClick}
      />

      <ApplicantProfile
        applicants={applicantProfiles}
        memberTabs
        variant="guw"
        tabs={DPT_MR_PROFILE_TABS}
        open={applicantProfileOpen}
        onClose={() => setApplicantProfileOpen(false)}
      />

      <RequirementMgmt
        applicationKey={applicationNo}
        requirements={drs.data.requirements}
        statusOrder={requirementStatusOrder}
        statusVariants={requirementStatusVariants}
        fieldOptions={{
          profile: profileOptions.length > 0 ? profileOptions : undefined,
        }}
        addButton={{ label: "+ Add Requirement" }}
        rowActions={[
          {
            key: "delete",
            label: "Remove requirement",
            icon: <DeleteIcon width={16} height={16} />,
            tone: "danger",
            hidden: (row) => !isNewRequirement(row),
            onClick: (_row, { removeRow }) => removeRow(),
          },
        ]}
        onSave={handleSaveRequirements}
      />

      <DecisionSection
        ariaLabel="DPT Decision"
        remarksLabel="DPT Remarks"
        decisionLabel="DPT Decision"
        decisionOptions={decisionOptions}
        decision={decision}
        remarks={remarks}
        onDecisionChange={setDecision}
        onRemarksChange={setRemarks}
        onSubmit={(submitted) => void handleSubmit(submitted)}
        isSubmitting={completeGroupTaskState.isLoading}
      />

      <CustomSnackbar
        open={Boolean(snackbarMessage)}
        message={snackbarMessage ?? ""}
        onClose={() => setSnackbarMessage(null)}
      />
    </Box>
  );
};

export default DptMrUser;
