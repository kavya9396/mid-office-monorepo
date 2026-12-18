import { useCallback, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ApplicantBanner } from "@insurance-poc/common/applicant-banner";
import { TelemerScreen } from "@insurance-poc/common/telemer";
import { CustomBox, CustomLoader, CustomTypography } from "@insurance-poc/ui";
import {
  clearDrsTaskIds,
  getDrsApplicationNo,
  getDrsRoleType,
  getDrsTaskIds,
} from "@insurance-poc/utils";
import { getRetailDrsTaskConfig } from "../../config/drsTaskConfig";
import { useCompleteRetailTaskMutation } from "../../services/completeTaskApi";
import { useGetRetailDrsQuery } from "../../services/drsApi";
import { useSaveRetailMedicalMutation } from "../../services/medicalApi";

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

export function TelemerDrsPage() {
  const { applicationNo: applicationNoParam } = useParams();
  const applicationNo = applicationNoParam?.trim() || getDrsApplicationNo();
  const navigate = useNavigate();
  const roleType = getDrsRoleType();
  const taskConfig = getRetailDrsTaskConfig(roleType || "TELE_MER_TASK");
  const taskIds = getDrsTaskIds();

  const drsQueryArg = {
    applicationNo,
    roleType: taskConfig.roleType,
    screenType: taskConfig.screenType,
    businessType: taskConfig.businessType,
  };

  const drs = useGetRetailDrsQuery(drsQueryArg, {
    skip: applicationNo.length === 0,
    refetchOnMountOrArgChange: true,
  });

  const applicants = useMemo(
    () => (drs.data?.applicants ?? []).filter((a) => a.id.trim().length > 0),
    [drs.data?.applicants],
  );
  const [activeApplicantKey, setActiveApplicantKey] = useState<string>("");

  const effectiveApplicantKey = useMemo(() => {
    if (applicants.length === 0) return activeApplicantKey;
    const exists = applicants.some((a) => a.id === activeApplicantKey);
    return exists ? activeApplicantKey : (applicants[0]?.id ?? "");
  }, [applicants, activeApplicantKey]);

  const [saveMedical] = useSaveRetailMedicalMutation();
  const [completeRetailTask] = useCompleteRetailTaskMutation();

  const applicantTabs = useMemo(() => {
    if (applicants.length === 0) return undefined;
    return applicants.map((app) => ({
      key: app.id,
      label: app.label,
    }));
  }, [applicants]);

  const partyIds = useMemo(() => {
    const map: Record<string, string> = {};
    for (const app of applicants) {
      map[app.id] = app.partyId ?? "";
    }
    return map;
  }, [applicants]);

  const handleSubmitTask = useCallback(
    async (payload: { taskId: string; applicationNo: string; completedApplicants: string[] }) => {
      await completeRetailTask({
        appNo: payload.applicationNo || applicationNo,
        decision: "TELE_MER_COMPLETED",
        remarks: "Tele-MER task completed",
      }).unwrap();
      clearDrsTaskIds();
    },
    [applicationNo, completeRetailTask],
  );

  const handleNavigateInbox = useCallback(() => {
    void navigate("/inbox", { replace: true });
  }, [navigate]);

  if (drs.isLoading) {
    return <CustomLoader message="Loading application" />;
  }

  if (drs.isError) {
    return (
      <CustomBox sx={{ p: 2 }}>
        <CustomTypography>{readQueryError(drs.error)}</CustomTypography>
      </CustomBox>
    );
  }

  if (applicants.length === 0) {
    return (
      <CustomBox sx={{ p: 2 }}>
        <CustomTypography>No data available.</CustomTypography>
      </CustomBox>
    );
  }

  // Header is always the life assured's: `lifeassured1` (multiple lives) or `lifeassured` (single life).
  const headerApplicant =
    applicants.find((a) => a.id.trim().toLowerCase() === "lifeassured1") ??
    applicants.find((a) => a.id.trim().toLowerCase() === "lifeassured") ??
    applicants[0];
  const headerRowDetails = headerApplicant
    ? (drs.data?.memberRowDetails[headerApplicant.id] ?? drs.data?.rowDetails)
    : drs.data?.rowDetails;
  const headerPhotoUrl = headerApplicant?.profileImage ?? drs.data?.photoUrl ?? undefined;

  const applicantBanner = (
    <ApplicantBanner
      sticky={false}
      applicationNo={applicationNo}
      photoUrl={headerPhotoUrl}
      photoPreview={Boolean(headerPhotoUrl)}
      showAvatar
      rowDetails={headerRowDetails}
    />
  );

  return (
    <TelemerScreen
      summary={applicantBanner}
      applicationNo={applicationNo}
      taskId={taskIds.taskId}
      applicants={applicantTabs}
      initialApplicantKey={effectiveApplicantKey}
      onApplicantChange={setActiveApplicantKey}
      partyIds={partyIds}
      onSaveSection={(saveRequest) => saveMedical(saveRequest).unwrap()}
      onSubmitTask={handleSubmitTask}
      onNavigateInbox={handleNavigateInbox}
      onBack={handleNavigateInbox}
    />
  );
}

export default TelemerDrsPage;
