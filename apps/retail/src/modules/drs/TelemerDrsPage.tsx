import { useCallback, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ApplicantBanner, type RowDetailsOptions } from "@insurance-poc/common/applicant-banner";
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
import { useGetRetailMedicalDetailsQuery, useSaveRetailMedicalMutation } from "../../services/medicalApi";

const TELEMER_BANNER_OPTIONS: RowDetailsOptions = {
  emphasisRowIds: [1],
  valueOnlyRowIds: [0],
  skipFieldNames: ["Name", "App No.", "App No"],
  rowLabels: { 2: "Product", 3: "Riders" },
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

  const applicants = drs.data?.applicants ?? [];
  const [activeApplicantKey, setActiveApplicantKey] = useState<string>("lifeassured1");

  const effectiveApplicantKey = useMemo(() => {
    if (applicants.length === 0) return activeApplicantKey;
    const exists = applicants.some((a) => a.id === activeApplicantKey);
    return exists ? activeApplicantKey : applicants[0]?.id ?? "lifeassured1";
  }, [applicants, activeApplicantKey]);

  const activeApplicant = useMemo(() => {
    return applicants.find((a) => a.id === effectiveApplicantKey) ?? applicants[0];
  }, [applicants, effectiveApplicantKey]);

  const activePartyId = activeApplicant?.partyId ?? "PARTY-001";

  const medicalQuery = useGetRetailMedicalDetailsQuery(
    { applicationNumber: applicationNo, partyId: activePartyId },
    { skip: applicationNo.length === 0 },
  );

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

  const applicantBanner = (
    <ApplicantBanner
      sticky={false}
      applicationNo={applicationNo}
      name={activeApplicant?.label || drs.data?.applicantName || "ARYA YAN"}
      showAvatar={true}
      photoUrl="data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22%23ffffff%22%3E%3Ccircle%20cx%3D%2212%22%20cy%3D%228%22%20r%3D%224%22%2F%3E%3Cpath%20d%3D%22M4%2021c0-4.2%203.6-7%208-7s8%202.8%208%207z%22%2F%3E%3C%2Fsvg%3E"
      rowDetails={drs.data?.rowDetails}
      rowDetailsOptions={TELEMER_BANNER_OPTIONS}
    />
  );

  return (
    <TelemerScreen
      summary={applicantBanner}
      applicationNo={applicationNo}
      taskId={taskIds.taskId || "1360"}
      applicants={applicantTabs}
      initialApplicantKey={activeApplicantKey}
      onApplicantChange={setActiveApplicantKey}
      partyIds={partyIds}
      groups={medicalQuery.data?.groups}
      sections={medicalQuery.data?.sections}
      history={medicalQuery.data?.history}
      onSaveSection={(saveRequest) => saveMedical(saveRequest).unwrap()}
      onSubmitTask={handleSubmitTask}
      onNavigateInbox={handleNavigateInbox}
      onBack={handleNavigateInbox}
    />
  );
}

export default TelemerDrsPage;
