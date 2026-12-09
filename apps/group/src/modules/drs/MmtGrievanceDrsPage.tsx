import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ApplicantBanner,
} from "@insurance-poc/common/applicant-banner";
import { GrievanceHistory } from "@insurance-poc/common/grievance-history";
import { MmtGrievanceDecision } from "@insurance-poc/common/mmt-grievance-decision";
import { CustomBox, CustomLoader, CustomSnackbar } from "@insurance-poc/ui";
import {
  resolveCompleteTaskContext,
  resolveMmtCloseTaskDecisionCode,
} from "@insurance-poc/common/complete-task";
import { getDrsRoleType, readApiErrorMessage } from "@insurance-poc/utils";
import { getGroupDrsTaskConfig } from "../../config/drsTaskConfig";
import { useCompleteGroupTaskMutation } from "../../services/completeTaskApi";
import { useGetGroupDrsQuery } from "../../services/drsApi";
import {
  useGetMmtGrievancesQuery,
  useSaveMmtGrievancesMutation,
} from "../../services/mmtGrievanceApi";
import type { GrievanceHistoryRow } from "@insurance-poc/common/grievance-history";
import { completeDrsSubmitAndGoToInbox } from "./cmoPageState";

/** MMT Grievance DRS — `/app/:applicationNo/drs` with task context from session. */
export function MmtGrievanceDrsPage() {
  const navigate = useNavigate();
  const { applicationNo: applicationNoParam } = useParams();
  const applicationNo = applicationNoParam?.trim() ?? "";
  const roleType = getDrsRoleType().trim();
  const drsTaskConfig = getGroupDrsTaskConfig(roleType);

  const drs = useGetGroupDrsQuery(
    {
      applicationNo,
      roleType: roleType || drsTaskConfig.roleType,
      screenType: "MMT",
      businessType: drsTaskConfig.businessType,
    },
    { skip: applicationNo.length === 0 },
  );

  const memberContext = drs.data?.memberContext;
  const grievances = useGetMmtGrievancesQuery(memberContext!, {
    skip: !memberContext || memberContext.applicationNo.length === 0,
  });

  const [saveGrievances, saveState] = useSaveMmtGrievancesMutation();
  const [completeGroupTask, completeGroupTaskState] = useCompleteGroupTaskMutation();
  const [snackbar, setSnackbar] = useState<{
    open: boolean;
    message: string;
    severity: "success" | "error";
  }>({ open: false, message: "", severity: "success" });

  const handleSnackbarClose = () => {
    setSnackbar((current) => ({ ...current, open: false }));
  };

  async function handleSubmit(rows: GrievanceHistoryRow[]): Promise<void> {
    if (!memberContext) {
      return;
    }
    if (saveState.isLoading || completeGroupTaskState.isLoading) return;

    const closeTaskDecision = resolveMmtCloseTaskDecisionCode();
    if (typeof closeTaskDecision !== "string") {
      setSnackbar({ open: true, message: closeTaskDecision.error, severity: "error" });
      return;
    }

    try {
      await saveGrievances({ context: memberContext, rows }).unwrap();
      const remarks = rows
        .map((row) => (row.tpaRemark ?? "").trim())
        .filter((remark) => remark.length > 0)
        .join("; ");
      const completeInput = {
        appNo: applicationNo,
        decision: closeTaskDecision,
        remarks,
      };
      const resolved = resolveCompleteTaskContext(completeInput);
      if ("error" in resolved) {
        setSnackbar({ open: true, message: resolved.error, severity: "error" });
        return;
      }
      try {
        await completeGroupTask(completeInput).unwrap();
        completeDrsSubmitAndGoToInbox(navigate);
      } catch (error: unknown) {
        setSnackbar({
          open: true,
          message: readApiErrorMessage(error, "Unable to complete the task."),
          severity: "error",
        });
      }
    } catch (error: unknown) {
      setSnackbar({
        open: true,
        message: readApiErrorMessage(error, "Unable to save grievances."),
        severity: "error",
      });
    }
  }

  const loading = drs.isLoading || grievances.isLoading;
  const drsError =
    drs.isError && drs.error
      ? readApiErrorMessage(drs.error, "Unable to load MMT DRS details.")
      : "";
  const grievanceError =
    grievances.isError && grievances.error
      ? readApiErrorMessage(grievances.error, "Unable to load grievances.")
      : "";

  return (
    <CustomBox
      component="main"
      data-testid="group-mmt-grievance-drs-main"
      sx={{ minHeight: "100%", background: "#fff8f3" }}
    >
      <CustomSnackbar
        open={snackbar.open}
        message={snackbar.message}
        severity={snackbar.severity}
        onClose={handleSnackbarClose}
      />

      {applicationNo.length === 0 ? (
        <CustomBox role="alert" sx={{ p: 2, color: "#302a27", fontSize: "12px" }}>
          Application number is missing.
        </CustomBox>
      ) : null}

      {loading ? <CustomLoader message="Loading grievance details" /> : null}

      {!loading && drs.isSuccess && drs.data ? (
        <>
          <ApplicantBanner
            name={drs.data.applicantName}
            photoUrl={drs.data.photoUrl ?? undefined}
            photoPreview={Boolean(drs.data.photoUrl)}
            showAvatar
            applicationNo={drs.data.applicationNo}
            rowDetails={drs.data.rowDetails}
          />
          <CustomBox sx={{ px: 0.5, pb: 1.5, display: "grid", gap: 1.25 }}>
            <GrievanceHistory
              title={drs.data.grievanceHistoryTitle}
              columns={drs.data.grievanceHistoryColumns}
              rows={grievances.data?.grievanceHistory ?? []}
            />
            <MmtGrievanceDecision
              title={drs.data.tpaGrievanceTitle}
              columns={drs.data.tpaGrievanceColumns}
              rows={grievances.data?.openGrievances ?? []}
              submitting={saveState.isLoading || completeGroupTaskState.isLoading}
              onSubmit={(rows) => {
                void handleSubmit(rows);
              }}
            />
          </CustomBox>
        </>
      ) : null}

      {!loading && drs.isSuccess && !drs.data ? (
        <CustomBox role="alert" sx={{ p: 2, color: "#302a27", fontSize: "12px" }}>
          No MMT grievance record was found for application {applicationNo}.
        </CustomBox>
      ) : null}

      {drsError.length > 0 ? (
        <CustomBox role="alert" sx={{ p: 2, color: "#302a27", fontSize: "12px" }}>
          {drsError}
        </CustomBox>
      ) : null}

      {grievanceError.length > 0 ? (
        <CustomBox role="alert" sx={{ p: 2, color: "#302a27", fontSize: "12px" }}>
          {grievanceError}
        </CustomBox>
      ) : null}
    </CustomBox>
  );
}

export default MmtGrievanceDrsPage;
