import { useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  CustomBox,
  CustomButton,
  CustomLoader,
  CustomSnackbar,
  CustomTypography,
  DeleteIcon,
} from "@insurance-poc/ui";
import { drsRoutePath } from "@insurance-poc/routes";
import { clearDrsTaskIds, getDrsRoleLabel, readApiErrorMessage } from "@insurance-poc/utils";
import { Financial } from "@insurance-poc/common/financial";
import { QuickLinksModule } from "@insurance-poc/common/quick-links";
import { pickQuickLinks } from "@insurance-poc/common/quick-link-items";
import { RETAIL_QUICK_LINKS_CONFIG } from "../config/quickLinks.config";
import { ApplicantProfile } from "@insurance-poc/common/applicant-profile";
import type { LifeAssuredTab } from "@insurance-poc/common/life-assured";
import { ApplicantBanner } from "@insurance-poc/common/applicant-banner";
import {
  RequirementMgmt,
  isNewRequirement,
  type RequirementItem,
} from "@insurance-poc/common/requirement-mgmt";
import { getRetailDrsTaskConfig } from "../../config/drsTaskConfig";
import { useCompleteRetailTaskMutation } from "../../services/completeTaskApi";
import { useGetRetailDrsQuery, useSaveRetailDrsRequirementsMutation } from "../../services/drsApi";
import {
  useGetRetailFinancialDetailsQuery,
  useSaveRetailFinancialMutation,
} from "../../services/financialApi";
import { RETAIL_FINANCIAL_ACTIONS_CONFIG } from "../config/financialActions.config";
import { requirementStatusOrder, requirementStatusVariants } from "./requirementData";

/** Row 0 is the product / loan line, row 1 the policy / agent line, row 2 the rider sums assured. */
const CPT_NMR_ROLE_TYPE = "CPT_DATA_ENTRY_NMR_TASK";



/** Decision sent to the complete-task API when the Data Entry user submits (no decision field on this screen). */
const CPT_NMR_SUBMIT_DECISION = "CLS_TASK";

/** Only Applicant Profile is shown in Quick Links on the CPT NMR DRS. */
const quickLinksConfig = RETAIL_QUICK_LINKS_CONFIG.cptNmr;

const APPLICANT_PROFILE_LINK_ID = "applicant-profile";
const APPLICANT_PROFILE_LINK_LABEL = "Applicant Profile";
const NO_APPLICANT_PROFILE_MESSAGE = "No data available for Applicant Profile.";

/** Applicant Profile popup tabs (same set as the CVT DRS life assured profile). */
const CPT_NMR_PROFILE_TABS: LifeAssuredTab[] = ["imageDetails", "personalKyc", "contactAddress", "paymentPayout"];

/** Requirement save `lob` for Retail. */
const RETAIL_LOB = "R";

/** The selected applicant travels in the router's navigation state, so the URL stays `/financial`. */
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

/** Retail DRS for `roleType` `CPT_DATA_ENTRY_NMR_TASK`. */
const CptNmrUser = () => {
  const { applicationNo: applicationNoParam } = useParams();
  const applicationNo = applicationNoParam?.trim() ?? "";
  const navigate = useNavigate();
  const { search, pathname, state: locationState } = useLocation();
  const isFinancialRoute = pathname.toLowerCase().includes("/drs/financial");
  const drsBasePath = applicationNo.length > 0 ? drsRoutePath(applicationNo) : "";
  const financialPath = applicationNo.length > 0 ? drsRoutePath(applicationNo, "financial") : "";
  const currentApplicantId = readApplicantId(locationState);

  const drsTaskConfig = getRetailDrsTaskConfig(CPT_NMR_ROLE_TYPE);
  const drsQueryArg = { applicationNo, ...drsTaskConfig };
  const drs = useGetRetailDrsQuery(drsQueryArg, {
    skip: applicationNo.length === 0,
    // Always hit the DRS API when the screen mounts instead of serving the cached result.
    refetchOnMountOrArgChange: true,
  });
  const applicants = drs.data?.applicants ?? [];
  const selectedApplicant = applicants.find((applicant) => applicant.id === currentApplicantId) ?? applicants[0];
  const activePartyId = selectedApplicant?.partyId ?? "";
  const financialQuery = useGetRetailFinancialDetailsQuery(
    { applicationNumber: applicationNo, partyId: activePartyId },
    { skip: !isFinancialRoute || !applicationNo || !activePartyId },
  );
  const [saveFinancial] = useSaveRetailFinancialMutation();
  const [saveRetailDrsRequirements] = useSaveRetailDrsRequirementsMutation();
  const [completeRetailTask, completeRetailTaskState] = useCompleteRetailTaskMutation();
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);
  const [applicantProfileOpen, setApplicantProfileOpen] = useState(false);

  const handleSubmit = async () => {
    if (completeRetailTaskState.isLoading) return;
    if (applicationNo.length === 0) {
      setSnackbarMessage("Application number is missing.");
      return;
    }
    const payload = { appNo: applicationNo, decision: CPT_NMR_SUBMIT_DECISION, remarks: "" };
    try {
      await completeRetailTask(payload).unwrap();
      clearDrsTaskIds();
      void navigate("/inbox", { replace: true });
    } catch (reason: unknown) {
      setSnackbarMessage(readApiErrorMessage(reason) || "Unable to complete the task.");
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

  const closeSubPage = () => {
    void navigate({ pathname: drsBasePath, search });
  };

  // The DRS may omit the `applicantProfile` sub-section; the link must still be listed.
  const drsQuickLinks = pickQuickLinks(drs.data.quickLinkItems, quickLinksConfig.linkIds);
  const quickLinkItems = drsQuickLinks.some((item) => item.id === APPLICANT_PROFILE_LINK_ID)
    ? drsQuickLinks
    : [{ id: APPLICANT_PROFILE_LINK_ID, label: APPLICANT_PROFILE_LINK_LABEL }, ...drsQuickLinks];

  const handleApplicantProfileClick = () => {
    if (applicants.length === 0) {
      setSnackbarMessage(NO_APPLICANT_PROFILE_MESSAGE);
      return;
    }
    setApplicantProfileOpen(true);
  };

  const applicantBanner = (
    <ApplicantBanner
      sticky={false}
      applicationNo={applicationNo}
      rowDetails={drs.data.rowDetails}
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
        applicants={applicants.map((applicant) => ({
          key: applicant.id,
          label: applicant.label,
          partyId: applicant.partyId,
        }))}
        initialApplicantKey={selectedApplicant?.id}
        sections={financialQuery.data}
        actions={RETAIL_FINANCIAL_ACTIONS_CONFIG.cptNmr}
        onApplicantChange={(applicantKey) => {
          void navigate(
            { pathname: financialPath, search },
            { replace: true, state: { applicantId: applicantKey } satisfies ApplicantRouteState },
          );
        }}
        onBack={closeSubPage}
        onSaveSection={(saveRequest) => saveFinancial(saveRequest).unwrap()}
        onSubmit={closeSubPage}
      />
    );
  }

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
      {applicantBanner}

      <QuickLinksModule
        items={quickLinkItems}
        applicationNo={applicationNo}
        roleType={getDrsRoleLabel() || quickLinksConfig.defaultRoleType}
        onNavigate={(path) => {
          void navigate(path);
        }}
        onNotify={(message) => setSnackbarMessage(message)}
        title="Quick Links"
        dialogItemIds={[...quickLinksConfig.dialogLinkIds]}
        onDialogItemClick={handleApplicantProfileClick}
      />

      <ApplicantProfile
        applicants={drs.data.applicants}
        memberTabs
        variant="guw"
        tabs={CPT_NMR_PROFILE_TABS}
        open={applicantProfileOpen}
        onClose={() => setApplicantProfileOpen(false)}
      />

      <RequirementMgmt
        applicationKey={applicationNo}
        requirements={drs.data.requirements}
        statusOrder={requirementStatusOrder}
        statusVariants={requirementStatusVariants}
        fieldOptions={{
          profile: drs.data.profileOptions,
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

      <CustomBox sx={{ display: "flex", justifyContent: "center", gap: "15px", py: 1 }}>
        <CustomButton
          onClick={() => {
            void navigate(
              { pathname: financialPath, search },
              { state: { applicantId: selectedApplicant?.id } satisfies ApplicantRouteState },
            );
          }}
        >
          View Financial
        </CustomButton>
        <CustomButton onClick={() => void handleSubmit()} disabled={completeRetailTaskState.isLoading}>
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

export default CptNmrUser;
