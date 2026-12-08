import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  MedicalTpaDrsPanel,
  TPA_MISC_MASTER_TYPE,
  type MedicalTpaDrsRecord,
  type MedicalTpaSubmitPayload,
} from "@insurance-poc/common/tpa";
import {
  resolveCompleteTaskContext,
  resolveMmtCloseTaskDecisionCode,
} from "@insurance-poc/common/complete-task";
import { clearDrsTaskIds, getDrsTaskIds, getMasterList, readApiErrorMessage } from "@insurance-poc/utils";
import { CustomBox, CustomLoader, CustomSnackbar } from "@insurance-poc/ui";
import { useCompleteGroupTaskMutation } from "../../services/completeTaskApi";
import {
  fetchMedicalTpaDrs,
  submitMedicalTpaServiceProvider,
} from "../../services/tpaService";

type PageState =
  | { kind: "loading" }
  | { kind: "missing-id" }
  | { kind: "ready"; record: MedicalTpaDrsRecord; fetchFailed: boolean };

function readFetchFailureMessage(reason: unknown): string {
  if (reason instanceof Error && reason.message.trim().length > 0) {
    return reason.message;
  }
  return "Unable to load Medical TPA details.";
}

/** Fetch failed: keep the screen open so Service Provider Details can still be submitted. */
function recordAfterFailedFetch(applicationNo: string, message: string): MedicalTpaDrsRecord {
  return {
    applicationNo,
    failureReason: message,
    failureDetail: "",
    details: {},
  };
}

type SnackbarState = {
  message: string;
  severity: "success" | "error";
};

type TpaDrsReadyPanelProps = {
  record: MedicalTpaDrsRecord;
  taskId?: string;
  instanceId?: string;
  submitting: boolean;
  showApiFailureReason: boolean;
  onSubmit: (payload: MedicalTpaSubmitPayload) => void | Promise<void>;
};

function TpaDrsReadyPanel({
  record,
  taskId,
  instanceId,
  submitting,
  showApiFailureReason,
  onSubmit,
}: Readonly<TpaDrsReadyPanelProps>) {
  const serviceProviderOptions = getMasterList("misc", TPA_MISC_MASTER_TYPE.SERVICE_PROVIDER_NAME)
    .filter((entry) => entry.isActive === "Y")
    .map((entry) => ({ label: entry.description, value: entry.code }));
  const reasonOptions = getMasterList("misc", TPA_MISC_MASTER_TYPE.REALIGN_REASON)
    .filter((entry) => entry.isActive === "Y")
    .map((entry) => ({ label: entry.description, value: entry.code }));

  return (
    <CustomBox
      sx={{
        flex: 1,
        minHeight: 0,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <MedicalTpaDrsPanel
        record={record}
        serviceProviderOptions={serviceProviderOptions}
        reasonOptions={reasonOptions}
        taskId={taskId}
        instanceId={instanceId}
        submitting={submitting}
        showApiFailureReason={showApiFailureReason}
        onSubmit={onSubmit}
      />
    </CustomBox>
  );
}

type TpaDrsPageProps = {
  /** Shown for the TPA_MEDICAL_ERROR_TASK inbox pool. Hidden on TPA Medical Details search. */
  showApiFailureReason?: boolean;
  /** Inbox `MMT_TASK` → TPA: realign then complete task. TPA Medical Details search: realign only. */
  completeTaskOnSubmit?: boolean;
};

/** Medical TPA. Inbox `TPA_MEDICAL_ERROR_TASK` keeps the failure reason; application search hides it. */
export function TpaDrsPage({
  showApiFailureReason = true,
  completeTaskOnSubmit = true,
}: TpaDrsPageProps = {}) {
  const navigate = useNavigate();
  const { applicationNo: applicationNoParam } = useParams();
  const applicationNo = applicationNoParam?.trim() ?? "";
  const { taskId, instanceId } = getDrsTaskIds();
  const [state, setState] = useState<PageState>(
    applicationNo ? { kind: "loading" } : { kind: "missing-id" },
  );
  const [submitting, setSubmitting] = useState(false);
  const [completeGroupTask, completeGroupTaskState] = useCompleteGroupTaskMutation();
  const [snackbar, setSnackbar] = useState<SnackbarState | null>(null);
  const redirectToInboxAfterSnackbar = useRef(false);

  useEffect(() => {
    if (!applicationNo) {
      setState({ kind: "missing-id" });
      return;
    }

    let active = true;
    setState({ kind: "loading" });
    fetchMedicalTpaDrs(applicationNo)
      .then((record) => {
        if (!active) return;
        if (record) {
          setState({ kind: "ready", record, fetchFailed: false });
          return;
        }
        setState({
          kind: "ready",
          fetchFailed: true,
          record: recordAfterFailedFetch(
            applicationNo,
            `No Medical TPA record was found for application ${applicationNo}.`,
          ),
        });
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setState({
          kind: "ready",
          fetchFailed: true,
          record: recordAfterFailedFetch(applicationNo, readFetchFailureMessage(reason)),
        });
      });

    return () => {
      active = false;
    };
  }, [applicationNo]);

  const handleSubmit = async (payload: MedicalTpaSubmitPayload) => {
    if (submitting || completeGroupTaskState.isLoading) return;
    setSubmitting(true);
    redirectToInboxAfterSnackbar.current = false;
    try {
      const result = await submitMedicalTpaServiceProvider(payload);
      if (!completeTaskOnSubmit) {
        redirectToInboxAfterSnackbar.current = result.redirectToInbox;
        setSnackbar({ message: result.message, severity: "success" });
        return;
      }
      const closeTaskDecision = resolveMmtCloseTaskDecisionCode();
      if (typeof closeTaskDecision !== "string") {
        setSnackbar({ message: closeTaskDecision.error, severity: "error" });
        return;
      }
      const completeInput = {
        appNo: applicationNo,
        decision: closeTaskDecision,
        remarks: payload.remarks.trim(),
      };
      const resolved = resolveCompleteTaskContext(completeInput);
      if ("error" in resolved) {
        redirectToInboxAfterSnackbar.current = result.redirectToInbox;
        setSnackbar({ message: result.message, severity: "success" });
        return;
      }
      try {
        const completeResult = await completeGroupTask(completeInput).unwrap();
        clearDrsTaskIds();
        redirectToInboxAfterSnackbar.current = true;
        setSnackbar({
          message: completeResult.message || result.message,
          severity: "success",
        });
      } catch (reason: unknown) {
        setSnackbar({
          message: readApiErrorMessage(reason, "Unable to complete the task."),
          severity: "error",
        });
      }
    } catch (reason: unknown) {
      setSnackbar({
        message:
          reason instanceof Error
            ? reason.message
            : "Unable to submit service provider details.",
        severity: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSnackbarClose = () => {
    setSnackbar(null);
    if (redirectToInboxAfterSnackbar.current) {
      redirectToInboxAfterSnackbar.current = false;
      void navigate("/inbox");
    }
  };

  return (
    <CustomBox
      component="main"
      data-testid="group-medical-tpa-drs-main"
      sx={{
        height: "100%",
        minHeight: 0,
        display: "flex",
        flexDirection: "column",
        overflow: { xs: "auto", md: "hidden" },
        bgcolor: "#fff8f3",
        boxSizing: "border-box",
        p: { md: 1.25 },
      }}
    >
      {state.kind === "loading" ? (
        <CustomLoader message="Loading Medical TPA details" />
      ) : null}
      {state.kind === "ready" ? (
        <TpaDrsReadyPanel
          record={state.record}
          taskId={completeTaskOnSubmit ? taskId || undefined : undefined}
          instanceId={completeTaskOnSubmit ? instanceId || undefined : undefined}
          submitting={submitting || completeGroupTaskState.isLoading}
          showApiFailureReason={showApiFailureReason || state.fetchFailed}
          onSubmit={handleSubmit}
        />
      ) : null}
      {state.kind === "missing-id" ? (
        <CustomBox role="alert" sx={{ p: 2, color: "#302a27", fontSize: "12px" }}>
          Application number is missing.
        </CustomBox>
      ) : null}
      <CustomSnackbar
        open={Boolean(snackbar)}
        message={snackbar?.message ?? ""}
        severity={snackbar?.severity ?? "success"}
        onClose={handleSnackbarClose}
      />
    </CustomBox>
  );
}

export default TpaDrsPage;
