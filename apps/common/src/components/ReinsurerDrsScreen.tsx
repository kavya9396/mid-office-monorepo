import { useEffect, useState } from "react";
import { CustomBox, CustomLoader, CustomSnackbar } from "@insurance-poc/ui";
import { getSessionUser } from "@insurance-poc/utils";
import { ApplicantBanner } from "./Header/ApplicantBanner";
import { ReferralSheetDialog } from "./ReferralSheet/ReferralSheetDialog";
import {
  ReinsurerPanel,
  type BackToCuwValues,
  type ReinsurerDecisionValues,
  type ReinsurerDrsRecord,
} from "./ReinsurerPanel";

type ScreenState =
  | { kind: "loading" }
  | { kind: "missing-id" }
  | { kind: "not-found" }
  | { kind: "error"; message: string }
  | { kind: "ready"; record: ReinsurerDrsRecord };

type SnackbarState = { message: string; severity: "success" | "error" };

export type ReinsurerDrsScreenProps = {
  applicationNo: string;
  /** Resolves `null` when the application has no reinsurer record. */
  fetchRecord: (applicationNo: string) => Promise<ReinsurerDrsRecord | null>;
  /** Returns the success message; the screen then calls `onExit`. */
  submitBackToUw: (applicationNo: string, values: BackToCuwValues) => Promise<string>;
  /** Returns the success message; the screen then calls `onExit`. */
  submitSaveClose: (applicationNo: string, values: ReinsurerDecisionValues[]) => Promise<string>;
  /** "Back TO CUW" (Retail) / "Back TO GUW" (Group). */
  backToLabel: string;
  /** Called after Back TO CUW/GUW or Save & close succeeded and its message was dismissed. */
  onExit: () => void;
};

/** Row 0 is the member line (Name / App No. are shown in the banner header); row 1 is the product line (bold). */
const readMessage = (reason: unknown, fallback: string): string =>
  reason instanceof Error && reason.message.length > 0 ? reason.message : fallback;

export function ReinsurerDrsScreen({
  applicationNo,
  fetchRecord,
  submitBackToUw,
  submitSaveClose,
  backToLabel,
  onExit,
}: Readonly<ReinsurerDrsScreenProps>) {
  const [state, setState] = useState<ScreenState>(
    applicationNo ? { kind: "loading" } : { kind: "missing-id" },
  );
  const [submitting, setSubmitting] = useState(false);
  const [snackbar, setSnackbar] = useState<SnackbarState | null>(null);
  const [exitAfterSnackbar, setExitAfterSnackbar] = useState(false);
  const [referralSheetOpen, setReferralSheetOpen] = useState(false);

  useEffect(() => {
    if (!applicationNo) {
      setState({ kind: "missing-id" });
      return;
    }
    let active = true;
    setState({ kind: "loading" });
    fetchRecord(applicationNo)
      .then((record) => {
        if (active) setState(record ? { kind: "ready", record } : { kind: "not-found" });
      })
      .catch((reason: unknown) => {
        if (active) setState({ kind: "error", message: readMessage(reason, "Unable to load reinsurer details.") });
      });
    return () => {
      active = false;
    };
  }, [applicationNo, fetchRecord]);

  const handleBackToUw = async (values: BackToCuwValues): Promise<boolean> => {
    try {
      const message = await submitBackToUw(applicationNo, values);
      setExitAfterSnackbar(true);
      setSnackbar({ message, severity: "success" });
      return true;
    } catch (reason: unknown) {
      setSnackbar({ message: readMessage(reason, `Unable to submit ${backToLabel} details.`), severity: "error" });
      return false;
    }
  };

  const handleSaveClose = async (values: ReinsurerDecisionValues[]) => {
    setSubmitting(true);
    try {
      const message = await submitSaveClose(applicationNo, values);
      setExitAfterSnackbar(true);
      setSnackbar({ message, severity: "success" });
    } catch (reason: unknown) {
      setSnackbar({ message: readMessage(reason, "Unable to save reinsurer details."), severity: "error" });
    } finally {
      setSubmitting(false);
    }
  };

  /** Referral Sheet button: the Raise Referral sheet of the fetch response, read-only. */
  const handleReferralSheet = () => {
    if (state.kind !== "ready") return;
    if (!state.record.referralSheet) {
      setSnackbar({ message: "Referral sheet details are not available.", severity: "error" });
      return;
    }
    setReferralSheetOpen(true);
  };

  const handleSnackbarClose = () => {
    setSnackbar(null);
    if (exitAfterSnackbar) {
      setExitAfterSnackbar(false);
      onExit();
    }
  };

  const alertSx = { p: 2, color: "#302a27", fontSize: "12px" };

  return (
    <CustomBox
      component="main"
      data-testid="reinsurer-drs-main"
      sx={{
        position: "relative",
        minHeight: "100%",
        bgcolor: "#fff8f3",
        boxSizing: "border-box",
      }}
    >
      {state.kind === "loading" ? <CustomLoader message="Loading reinsurer details" /> : null}
      {state.kind === "missing-id" ? (
        <CustomBox role="alert" sx={alertSx}>
          Application number is missing.
        </CustomBox>
      ) : null}
      {state.kind === "not-found" ? (
        <CustomBox role="alert" sx={alertSx}>
          No reinsurer record was found for application {applicationNo}.
        </CustomBox>
      ) : null}
      {state.kind === "error" ? (
        <CustomBox role="alert" sx={alertSx}>
          {state.message}
        </CustomBox>
      ) : null}
      {state.kind === "ready" ? (
        <>
          <ApplicantBanner
            applicationNo={state.record.applicationNo}
            name={state.record.applicantName}
            rowDetails={state.record.rowDetails}
            showAvatar
          />
          <CustomBox sx={{ p: "6px 4px 20px" }}>
            <ReinsurerPanel
              rows={state.record.reinsurerRows}
              documents={state.record.documents}
              remarks={state.record.remarks}
              backToLabel={backToLabel}
              submitting={submitting}
              onReferralSheet={handleReferralSheet}
              onBackToUw={handleBackToUw}
              onSaveClose={handleSaveClose}
            />
          </CustomBox>
        </>
      ) : null}
      {referralSheetOpen && state.kind === "ready" && state.record.referralSheet ? (
        <ReferralSheetDialog
          open
          readOnly
          onClose={() => setReferralSheetOpen(false)}
          initialForm={{
            ...state.record.referralSheet,
            uwName: state.record.referralSheet.uwName || getSessionUser()?.displayName || "",
          }}
        />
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

export default ReinsurerDrsScreen;
