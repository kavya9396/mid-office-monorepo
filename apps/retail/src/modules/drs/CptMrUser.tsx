import { useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  CustomBox,
  CustomButton,
  CustomLoader,
  CustomSnackbar,
  CustomTextField,
  CustomTypography,
  DeleteIcon,
} from "@insurance-poc/ui";
import { drsRoutePath } from "@insurance-poc/routes";
import { clearDrsTaskIds, readApiErrorMessage } from "@insurance-poc/utils";
import { Medical } from "@insurance-poc/common/medical";
import {
  hasPendingPanPendcode,
  LifeAssured,
  type LifeAssuredTab,
  type PanValidationInput,
  type PanValidationResult,
} from "@insurance-poc/common/life-assured";
import { ApplicantBanner } from "@insurance-poc/common/applicant-banner";
import {
  RequirementMgmt,
  isNewRequirement,
  type RequirementItem,
} from "@insurance-poc/common/requirement-mgmt";
import { getRetailDrsTaskConfig } from "../../config/drsTaskConfig";
import { useCompleteRetailTaskMutation } from "../../services/completeTaskApi";
import {
  useGetRetailDrsQuery,
  useSaveRetailDrsApplicantMutation,
  useSaveRetailDrsRequirementsMutation,
} from "../../services/drsApi";
import { useGetRetailMedicalDetailsQuery, useSaveRetailMedicalMutation } from "../../services/medicalApi";
import { useValidateNsdlPanMutation } from "../../services/nsdlApi";
import { createNsdlPanValidateRequest, resolveNsdlOutcome } from "../../services/nsdlService";
import { RETAIL_MEDICAL_ACTIONS_CONFIG } from "../config/medicalActions.config";
import { CvtEditApplicantDialog } from "./CvtEditApplicantDialog";
import { isDobGenderEditDisabled } from "./CvtUser";
import { RetailDrsBreDecisionSection } from "./RetailDrsBreDecisionSection";
import { requirementStatusOrder, requirementStatusVariants } from "./requirementData";

/** Row 0 is the product / loan line, row 1 the policy / agent line, row 2 the rider sums assured. */
const CPT_MR_ROLE_TYPE = "CPT_DATA_ENTRY_MR_TASK";



/** Decision sent to the complete-task API when the Data Entry user submits (no decision field on this screen). */
const CPT_MR_SUBMIT_DECISION = "CLS_TASK";

/** Life assured profile tabs on the main CPT MR DRS (same as CVT). */
const CPT_MR_LIFE_ASSURED_TABS: LifeAssuredTab[] = ["imageDetails", "personalKyc", "contactAddress", "paymentPayout"];

/** Maximum length of the remarks sent to the complete-task API. */
const REMARKS_MAX_LENGTH = 10000;

/** Requirement save `lob` for Retail. */
const RETAIL_LOB = "R";

/** The selected applicant travels in the router's navigation state, so the URL stays `/medical`. */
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

/** Loading, error and "not found" states of the medical fetch; `null` when the medical data is ready to render. */
function renderMedicalStatus(medicalQuery: ReturnType<typeof useGetRetailMedicalDetailsQuery>) {
  if (medicalQuery.isLoading || medicalQuery.isFetching) {
    return <CustomLoader message="Loading medical details" />;
  }
  if (medicalQuery.isError) {
    const message = readApiErrorMessage(medicalQuery.error);
    return (
      <CustomBox sx={{ p: 2 }}>
        <CustomTypography>{message.length > 0 ? message : "Unable to load the medical details."}</CustomTypography>
      </CustomBox>
    );
  }
  // `null` means the API found no medical record; show that instead of another record.
  if (medicalQuery.data === null) {
    return (
      <CustomBox sx={{ p: 2 }}>
        <CustomTypography>No medical details found for this applicant.</CustomTypography>
      </CustomBox>
    );
  }
  return null;
}

/** Retail DRS for `roleType` `CPT_DATA_ENTRY_MR_TASK`. */
const CptMrUser = () => {
  const { applicationNo: applicationNoParam } = useParams();
  const applicationNo = applicationNoParam?.trim() ?? "";
  const navigate = useNavigate();
  const { search, pathname, state: locationState } = useLocation();
  const isMedicalRoute = pathname.toLowerCase().includes("/drs/medical");
  const drsBasePath = applicationNo.length > 0 ? drsRoutePath(applicationNo) : "";
  const medicalPath = applicationNo.length > 0 ? drsRoutePath(applicationNo, "medical") : "";
  const currentApplicantId = readApplicantId(locationState);

  const drsTaskConfig = getRetailDrsTaskConfig(CPT_MR_ROLE_TYPE);
  const drsQueryArg = { applicationNo, ...drsTaskConfig };
  const drs = useGetRetailDrsQuery(drsQueryArg, {
    skip: applicationNo.length === 0,
    // Always hit the DRS API when the screen mounts instead of serving the cached result.
    refetchOnMountOrArgChange: true,
  });
  const applicants = drs.data?.applicants ?? [];
  const selectedApplicant = applicants.find((applicant) => applicant.id === currentApplicantId) ?? applicants[0];
  const activePartyId = selectedApplicant?.partyId ?? "";
  const medicalQuery = useGetRetailMedicalDetailsQuery(
    { applicationNumber: applicationNo, partyId: activePartyId },
    { skip: !isMedicalRoute || !applicationNo || !activePartyId },
  );
  const [saveMedical] = useSaveRetailMedicalMutation();
  const [saveRetailDrsRequirements] = useSaveRetailDrsRequirementsMutation();
  const [saveRetailDrsApplicant] = useSaveRetailDrsApplicantMutation();
  const [validateNsdlPan] = useValidateNsdlPanMutation();
  const [completeRetailTask, completeRetailTaskState] = useCompleteRetailTaskMutation();
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);
  const [remarks, setRemarks] = useState("");
  const isDobGenderDisabled = useMemo(
    () => isDobGenderEditDisabled(drs.data?.rowDetails),
    [drs.data?.rowDetails],
  );

  const handleSubmit = async () => {
    if (completeRetailTaskState.isLoading) return;
    if (applicationNo.length === 0) {
      setSnackbarMessage("Application number is missing.");
      return;
    }
    const payload = { appNo: applicationNo, decision: CPT_MR_SUBMIT_DECISION, remarks };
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

  const { requirements, editValues, breDecision } = drs.data;

  const closeSubPage = () => {
    void navigate({ pathname: drsBasePath, search });
  };

  const openMedical = (applicantId: string) => {
    void navigate({ pathname: medicalPath, search }, { state: { applicantId } satisfies ApplicantRouteState });
  };
  const handleMedicalApplicantChange = (applicantKey: string) => {
    void navigate(
      { pathname: medicalPath, search },
      { replace: true, state: { applicantId: applicantKey } satisfies ApplicantRouteState },
    );
  };

  const handleSaveEditApplicant = async (
    applicantId: string,
    values: Parameters<typeof saveRetailDrsApplicant>[0]["values"],
  ) => {
    const applicant = applicants.find((item) => item.id === applicantId);
    try {
      await saveRetailDrsApplicant({
        applicationNo,
        applicantId,
        partyId: applicant?.partyId,
        memberType: applicant?.memberType ?? applicantId,
        values,
        initialValues: editValues[applicantId],
        roleType: drsTaskConfig.roleType,
        screenType: drsTaskConfig.screenType,
        businessType: drsTaskConfig.businessType,
        queryArg: drsQueryArg,
      }).unwrap();
      setSnackbarMessage("Applicant details updated successfully.");
    } catch (reason: unknown) {
      setSnackbarMessage(readApiErrorMessage(reason) || "Failed to update applicant details.");
    }
  };

  const handleValidatePan = async (applicantId: string, input: PanValidationInput): Promise<PanValidationResult> => {
    const applicant = applicants.find((item) => item.id === applicantId);
    const applicantName = applicant?.personalFields.find((field) => field.label === "Applicant Name")?.value;
    const request = createNsdlPanValidateRequest({
      applicationNumber: applicationNo,
      pan: input.panNumber,
      name: applicantName === null || applicantName === undefined ? "" : String(applicantName),
      dob: input.dob,
      fatherName: "",
    });
    const response = await validateNsdlPan(request);
    const result =
      "data" in response && response.data
        ? response.data
        : {
            apiSuccess: false,
            panValid: false,
            message: readApiErrorMessage(response.error),
            matches: { nameMatching: false, dobMatching: false, aadharSeeding: false },
          };
    const outcome = resolveNsdlOutcome(result, hasPendingPanPendcode(requirements));
    return {
      apiFailed: !result.apiSuccess,
      message: result.message,
      matches: result.matches,
      panValid: outcome === "apiErrorShowMessage" ? undefined : outcome === "success",
      raisePendcode: outcome === "apiErrorRaisePendcode",
    };
  };

  const applicantBanner = (
    <ApplicantBanner
      sticky={false}
      applicationNo={applicationNo}
      rowDetails={drs.data.rowDetails}
    />
  );

  if (isMedicalRoute) {
    const medicalApplicants = applicants.map((applicant) => ({ key: applicant.id, label: applicant.label }));
    const medicalStatus = renderMedicalStatus(medicalQuery);
    if (medicalStatus) return medicalStatus;
    return (
      <Medical
        // A new key per applicant resets the form state held inside Medical.
        key={activePartyId}
        summary={applicantBanner}
        applicationNumber={applicationNo}
        partyId={activePartyId}
        applicants={medicalApplicants.length > 0 ? medicalApplicants : undefined}
        initialApplicantKey={selectedApplicant?.id}
        groups={medicalQuery.data?.groups}
        sections={medicalQuery.data?.sections}
        history={medicalQuery.data?.history}
        actions={RETAIL_MEDICAL_ACTIONS_CONFIG.cptMr}
        onApplicantChange={handleMedicalApplicantChange}
        onSaveSection={(saveRequest) => saveMedical(saveRequest).unwrap()}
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

      <RetailDrsBreDecisionSection
        applicationNo={applicationNo}
        breDecision={breDecision}
        onNotify={setSnackbarMessage}
      />

      <RequirementMgmt
        applicationKey={applicationNo}
        requirements={requirements}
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

      <LifeAssured
        applicants={applicants}
        tabs={CPT_MR_LIFE_ASSURED_TABS}
        hideEdit
        onViewMedical={openMedical}
        renderEditDialog={(applicant, onClose) => {
          const initialValues = editValues[applicant.id];
          if (!initialValues) return null;
          return (
            <CvtEditApplicantDialog
              key={applicant.id}
              initialValues={initialValues}
              isDobGenderDisabled={isDobGenderDisabled}
              onClose={onClose}
              onSave={(values) => {
                void handleSaveEditApplicant(applicant.id, values);
                onClose();
              }}
              onValidatePan={(input) => handleValidatePan(applicant.id, input)}
            />
          );
        }}
      />

      <CustomBox sx={{ display: "flex", alignItems: "flex-start", gap: 2, py: 1 }}>
        <CustomBox sx={{ flex: 1 }}>
          <CustomTextField
            value={remarks}
            onChange={(e) => setRemarks(e.target.value.slice(0, REMARKS_MAX_LENGTH))}
            placeholder="Enter comments..."
            multiline
            rows={2}
            fullWidth
            htmlInputProps={{ maxLength: REMARKS_MAX_LENGTH }}
            sx={{
              "& .MuiOutlinedInput-root.MuiInputBase-multiline": {
                height: "auto",
                minHeight: "56px",
                padding: "8px 14px",
              },
            }}
          />
        </CustomBox>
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

export default CptMrUser;
