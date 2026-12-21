import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CustomButton, CustomDialog, CustomLoader, CustomTypography } from "@insurance-poc/ui";
import {
  DecisionBar,
  DecisionComparisonTable,
  type ComparisonRow,
} from "@insurance-poc/common/decision-bar";
import {
  canInvokeBreRetrigger,
  clearBreRetriggerCount,
  readApiErrorMessage,
  setBreRetriggerCount,
} from "@insurance-poc/utils";
import { useRetriggerRetailBreMutation } from "../../services/breRetriggerApi";
import type { BreDecision } from "../../services/drsService";
import { formatBreTimestamp } from "./breFormat";

/** Which BRE rows highlight differences between Initial and Final (as on the CVT DRS). */
const BRE_DIFF_BY_ROW_ID: Record<string, ComparisonRow["diff"]> = {
  decision: "value",
  discrepancy: "tokens",
};

type BreRetriggerFinalOverrides = Partial<
  Record<"status" | "decision" | "remarks" | "discrepancy" | "timestamp", string>
>;

type RetailDrsBreDecisionSectionProps = {
  applicationNo: string;
  breDecision: BreDecision;
  onNotify: (message: string) => void;
};

/** BRE Decision / Discrepancy bars, retrigger, and comparison dialog (same behavior as `CvtUser`). */
export function RetailDrsBreDecisionSection({
  applicationNo,
  breDecision,
  onNotify,
}: Readonly<RetailDrsBreDecisionSectionProps>) {
  const navigate = useNavigate();
  const [retriggerRetailBre, retriggerRetailBreState] = useRetriggerRetailBreMutation();
  const [breDetailOpen, setBreDetailOpen] = useState(false);
  const [breRetriggerFinals, setBreRetriggerFinals] = useState<BreRetriggerFinalOverrides>({});
  const [breRetriggerBarDecision, setBreRetriggerBarDecision] = useState<string | null>(null);
  const [breRetriggerLimitDialogOpen, setBreRetriggerLimitDialogOpen] = useState(false);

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
      onNotify("Application number is missing.");
      return;
    }
    if (retriggerRetailBreState.isLoading) return;

    if (!canInvokeBreRetrigger()) {
      setBreRetriggerLimitDialogOpen(true);
      return;
    }

    try {
      const mapped = await retriggerRetailBre({ applicationNumber: applicationNo }).unwrap();
      setBreRetriggerCount(mapped.reTriggerCount);
      setBreRetriggerBarDecision(mapped.barDecision);
      setBreRetriggerFinals(mapped.rows);
    } catch (reason: unknown) {
      setBreRetriggerFinals((previous) => ({ ...previous, status: "" }));
      const message = readApiErrorMessage(reason);
      onNotify(message.length > 0 ? message : "Unable to retrigger BRE.");
    }
  };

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
    <>
      {retriggerRetailBreState.isLoading && <CustomLoader message="Retriggering BRE" fullScreen />}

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

      <CustomDialog
        open={breDetailOpen}
        onClose={() => setBreDetailOpen(false)}
        title={
          <CustomTypography component="span" sx={{ fontSize: 16, fontWeight: 700 }}>
            BRE Decision
          </CustomTypography>
        }
        maxWidth="lg"
      >
        <DecisionComparisonTable headers={breDecision.headers} rows={breRows} />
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
    </>
  );
}