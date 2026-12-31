import { useMemo, useState } from "react";
import {
  Badge,
  CustomBox,
  CustomButton,
  CustomDialog,
  CustomSelect,
  CustomTable,
  CustomTextField,
  CustomTypography,
  type Column,
} from "@insurance-poc/ui";
import { getMasterList } from "@insurance-poc/utils";
import type { BannerRowDetail } from "./Header/ApplicantBanner";
import type { ReferralSheetForm } from "./ReferralSheet/referralSheet";

/* ------------------------------------------------------------------ */
/* ReinsurerPanel — prototype: reinsurer-screen-prototype.html          */
/* Reinsurer Details table, Assign Documents (read-only), Remarks and   */
/* the Referral Sheet / Back TO CUW / Save & close actions.             */
/* ------------------------------------------------------------------ */

export type ReinsurerOption = { label: string; value: string };

/** One product row of the Reinsurer Details table; the optional fields prefill the reinsurer's inputs. */
export type ReinsurerDetailRow = {
  id: string;
  productCode: string;
  reinsurerNameSystem: string;
  reinsurerNameUw: string;
  remarks?: string;
  decision?: string;
  decisionId?: string;
  decisionMatch?: string;
};

/** One row of Assign Documents; `assignedReinsurers` holds the `reinsurerNameSystem` values it is assigned to. */
export type ReinsurerDocumentRow = {
  id: string;
  documentName: string;
  assignedReinsurers?: string[];
};

/** What the reinsurer enters for one product row. */
export type ReinsurerDecisionValues = {
  productCode: string;
  remarks: string;
  decision: string;
  decisionId: string;
  decisionMatch: string;
};

export type BackToCuwValues = { reason: string; remark: string };

/** Domain record of the Reinsurer DRS (mapper output). */
export type ReinsurerDrsRecord = {
  applicationNo: string;
  applicantName: string;
  /** Banner `rowDetails` of the drs-data response. */
  rowDetails: BannerRowDetail[];
  reinsurerRows: ReinsurerDetailRow[];
  documents: ReinsurerDocumentRow[];
  remarks: string;
  /** Referral Sheet of the fetch response; `null` when the response carries no application. */
  referralSheet: ReferralSheetForm | null;
};

/** `misc` master `type` of the Reinsurer Decision dropdown. */
export const REINSURER_DECISION_MISC_TYPE = "REINSU_DEC";

/** `misc` master `type` of the Reinsurer-UW Decision Match dropdown (Yes / No). */
export const REINSURER_MATCH_MISC_TYPE = "YESNO";

const readMiscOptions = (type: string): ReinsurerOption[] =>
  getMasterList("misc", type)
    .filter((entry) => entry.isActive === "Y")
    .map((entry) => ({ label: entry.description, value: entry.code }));

export const BACK_TO_UW_REASON_OPTIONS: ReinsurerOption[] = [
  { label: "Additional review required", value: "Additional review required" },
  { label: "Clarification required", value: "Clarification required" },
  { label: "Additional documents required", value: "Additional documents required" },
  { label: "Other", value: "Other" },
];

type DecisionFields = Omit<ReinsurerDecisionValues, "productCode">;

type DetailTableRow = ReinsurerDetailRow & DecisionFields;

export type ReinsurerPanelProps = {
  rows: ReinsurerDetailRow[];
  documents: ReinsurerDocumentRow[];
  /** Read-only remarks text. */
  remarks?: string;
  /** Label of the "back to underwriter" action and dialog (e.g. "Back TO CUW"). */
  backToLabel?: string;
  decisionOptions?: ReinsurerOption[];
  matchOptions?: ReinsurerOption[];
  backReasonOptions?: ReinsurerOption[];
  submitting?: boolean;
  onReferralSheet?: () => void;
  /** Resolve `true` when the back-to-underwriter request succeeded; the dialog then closes. */
  onBackToUw: (values: BackToCuwValues) => Promise<boolean>;
  onSaveClose: (values: ReinsurerDecisionValues[]) => void | Promise<void>;
};

const EMPTY_DECISION: DecisionFields = { remarks: "", decision: "", decisionId: "", decisionMatch: "" };

// Read-only cards (Assigned Documents, Remarks): orange title strip, white body, no form controls
const readOnlyCardSx = {
  border: "1px solid #D8D8D8",
  borderRadius: "14px",
  overflow: "hidden",
  background: "#ffffff",
} as const;

const readOnlyCardHeaderSx = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  px: 3,
  py: 1.2,
  backgroundColor: "#E45F14",
  color: "#FFFFFF",
} as const;

const emptyStateSx = { px: "16px", py: "14px", color: "#7b716c", fontSize: "12px", fontStyle: "italic" } as const;

const FIELD_ERROR_DECISION = "Please select a decision.";
const FIELD_ERROR_REASON = "Please select a reason.";
const FIELD_ERROR_REMARK = "Please enter a remark.";

export function ReinsurerPanel({
  rows,
  documents,
  remarks = "",
  backToLabel = "Back TO CUW",
  decisionOptions: decisionOptionsProp,
  matchOptions: matchOptionsProp,
  backReasonOptions = BACK_TO_UW_REASON_OPTIONS,
  submitting = false,
  onReferralSheet,
  onBackToUw,
  onSaveClose,
}: Readonly<ReinsurerPanelProps>) {
  const decisionOptions = useMemo(
    () => decisionOptionsProp ?? readMiscOptions(REINSURER_DECISION_MISC_TYPE),
    [decisionOptionsProp],
  );
  const matchOptions = useMemo(
    () => matchOptionsProp ?? readMiscOptions(REINSURER_MATCH_MISC_TYPE),
    [matchOptionsProp],
  );
  const [valuesById, setValuesById] = useState<Record<string, DecisionFields>>({});
  const [saveAttempted, setSaveAttempted] = useState(false);
  const [backOpen, setBackOpen] = useState(false);
  const [backReason, setBackReason] = useState("");
  const [backRemark, setBackRemark] = useState("");
  const [backAttempted, setBackAttempted] = useState(false);
  const [backSubmitting, setBackSubmitting] = useState(false);

  const updateRow = (id: string, patch: Partial<DecisionFields>) =>
    setValuesById((previous) => ({
      ...previous,
      [id]: { ...EMPTY_DECISION, ...previous[id], ...patch },
    }));

  const initialDecision = (row: ReinsurerDetailRow): DecisionFields => ({
    remarks: row.remarks ?? "",
    decision: row.decision ?? "",
    decisionId: row.decisionId ?? "",
    decisionMatch: row.decisionMatch ?? "",
  });

  const tableRows: DetailTableRow[] = rows.map((row) => ({
    ...row,
    ...initialDecision(row),
    ...valuesById[row.id],
  }));

  const detailColumns: Column<DetailTableRow>[] = [
    {
      key: "productCode",
      header: "Product Code",
      width: "8%",
      render: (_value, row) => <strong>{row.productCode}</strong>,
    },
    {
      key: "reinsurerNameSystem",
      header: "Reinsurer Name - System",
      width: "13%",
      render: (_value, row) => row.reinsurerNameSystem || "—",
    },
    {
      key: "reinsurerNameUw",
      header: "Reinsurer Name - UW",
      width: "13%",
      render: (_value, row) => row.reinsurerNameUw || "—",
    },
    {
      key: "remarks",
      header: "Reinsurer Remarks",
      width: "24%",
      render: (_value, row) => (
        <CustomTextField
          fullWidth
          placeholder="Enter remarks"
          value={row.remarks}
          htmlInputProps={{ "aria-label": `Reinsurer Remarks for ${row.productCode}` }}
          onChange={(event) => updateRow(row.id, { remarks: event.target.value })}
        />
      ),
    },
    {
      key: "decision",
      header: "Reinsurer Decision",
      width: "13%",
      render: (_value, row) => (
        <CustomSelect
          options={decisionOptions}
          value={row.decision}
          error={saveAttempted && row.decision.trim() === ""}
          helperText={saveAttempted && row.decision.trim() === "" ? FIELD_ERROR_DECISION : undefined}
          onChange={(value) => updateRow(row.id, { decision: value })}
        />
      ),
    },
    {
      key: "decisionId",
      header: "Reinsurer Decision ID",
      width: "13%",
      render: (_value, row) => (
        <CustomTextField
          fullWidth
          placeholder="Enter decision ID"
          value={row.decisionId}
          htmlInputProps={{ "aria-label": `Reinsurer Decision ID for ${row.productCode}` }}
          onChange={(event) => updateRow(row.id, { decisionId: event.target.value })}
        />
      ),
    },
    {
      key: "decisionMatch",
      header: "Reinsurer-UW Decision Match",
      width: "16%",
      render: (_value, row) => (
        <CustomSelect
          options={matchOptions}
          value={row.decisionMatch}
          onChange={(value) => updateRow(row.id, { decisionMatch: value })}
        />
      ),
    },
  ];

  // Assigned Documents: documents assigned to this referral.
  const assignedDocuments = documents.filter((doc) => !doc.assignedReinsurers || doc.assignedReinsurers.length > 0);

  const openBackDialog = () => {
    setBackReason("");
    setBackRemark("");
    setBackAttempted(false);
    setBackOpen(true);
  };

  const reasonError = backAttempted && backReason === "" ? FIELD_ERROR_REASON : "";
  const remarkError = backAttempted && backRemark.trim() === "" ? FIELD_ERROR_REMARK : "";

  const handleBackSubmit = async () => {
    setBackAttempted(true);
    if (backReason === "" || backRemark.trim() === "" || backSubmitting) return;
    setBackSubmitting(true);
    try {
      const done = await onBackToUw({ reason: backReason, remark: backRemark.trim() });
      if (done) setBackOpen(false);
    } finally {
      setBackSubmitting(false);
    }
  };

  const handleSaveClose = () => {
    setSaveAttempted(true);
    const values = rows.map((row) => ({
      productCode: row.productCode,
      ...initialDecision(row),
      ...valuesById[row.id],
    }));
    if (values.some((value) => value.decision.trim() === "")) return;
    void onSaveClose(values);
  };

  return (
    <CustomBox sx={{ display: "flex", flexDirection: "column", gap: "14px" }} data-testid="reinsurer-panel">
      <CustomTable<DetailTableRow>
        title="Reinsurer Details"
        columns={detailColumns}
        data={tableRows}
        getRowId={(row) => row.id}
      />

      <CustomBox component="section" aria-label="Assigned Documents" sx={readOnlyCardSx}>
        <CustomBox sx={readOnlyCardHeaderSx}>
          <CustomTypography sx={{ fontSize: "12px", fontWeight: 700 }}>Assigned Documents</CustomTypography>
          <Badge
            label={`${assignedDocuments.length} ${assignedDocuments.length === 1 ? "document" : "documents"}`}
            sx={{ backgroundColor: "#ffffff", color: "#9a2529", fontWeight: 800 }}
          />
        </CustomBox>
        {assignedDocuments.length === 0 ? (
          <CustomTypography sx={emptyStateSx}>No documents assigned</CustomTypography>
        ) : (
          <CustomBox component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
            {assignedDocuments.map((doc, index) => (
              <CustomBox
                key={doc.id}
                component="li"
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                  px: "16px",
                  py: "10px",
                  borderTop: index === 0 ? "none" : "1px solid #f1ebe7",
                }}
              >
                <CustomBox
                  component="span"
                  aria-hidden="true"
                  sx={{
                    flex: "0 0 auto",
                    width: "22px",
                    height: "22px",
                    borderRadius: "50%",
                    background: "#ffead7",
                    color: "#9a2529",
                    fontSize: "10px",
                    fontWeight: 800,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {index + 1}
                </CustomBox>
                <CustomTypography
                  title={doc.documentName}
                  sx={{
                    flex: "1 1 auto",
                    minWidth: 0,
                    color: "#302a27",
                    fontSize: "12px",
                    fontWeight: 700,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {doc.documentName}
                </CustomTypography>
              </CustomBox>
            ))}
          </CustomBox>
        )}
      </CustomBox>

      <CustomBox component="section" aria-label="Remarks" sx={readOnlyCardSx}>
        <CustomBox sx={readOnlyCardHeaderSx}>
          <CustomTypography sx={{ fontSize: "12px", fontWeight: 700 }}>Remarks</CustomTypography>
        </CustomBox>
        {remarks.trim() === "" ? (
          <CustomTypography sx={emptyStateSx}>No remarks provided</CustomTypography>
        ) : (
          <CustomBox sx={{ m: "12px 16px", p: "10px 14px", background: "#fff8f3", borderLeft: "3px solid #9a2529", borderRadius: "4px" }}>
            <CustomTypography
              sx={{ color: "#302a27", fontSize: "12px", lineHeight: 1.6, whiteSpace: "pre-wrap", wordBreak: "break-word" }}
            >
              {remarks}
            </CustomTypography>
          </CustomBox>
        )}
      </CustomBox>

      <CustomBox
        aria-label="Reinsurer actions"
        sx={{ display: "flex", justifyContent: "center", alignItems: "center", flexWrap: "wrap", gap: "12px", mt: "2px" }}
      >
        <CustomButton variant="outlined" onClick={onReferralSheet}>
          Referral Sheet
        </CustomButton>
        <CustomButton variant="outlined" onClick={openBackDialog}>
          {backToLabel}
        </CustomButton>
        <CustomButton disabled={submitting} onClick={handleSaveClose}>
          Save &amp; close
        </CustomButton>
      </CustomBox>

      <CustomDialog
        open={backOpen}
        onClose={() => setBackOpen(false)}
        title={backToLabel}
        maxWidth="xs"
        actionsSx={{ justifyContent: "center" }}
        actions={
          <CustomButton disabled={backSubmitting} onClick={() => void handleBackSubmit()}>
            Submit
          </CustomButton>
        }
      >
        <CustomBox sx={{ display: "flex", flexDirection: "column", gap: 1.5, pt: 1 }}>
          <CustomBox>
            <CustomTypography sx={{ mb: "6px", fontSize: "12px", fontWeight: 800 }}>
              Reason <CustomBox component="span" sx={{ color: "#b3262e" }}>*</CustomBox>
            </CustomTypography>
            <CustomSelect
              placeholder="Select reason"
              options={backReasonOptions}
              value={backReason}
              error={reasonError !== ""}
              helperText={reasonError || undefined}
              onChange={setBackReason}
            />
          </CustomBox>
          <CustomTextField
            fullWidth
            labelText="Remark"
            mandatory
            placeholder="Enter remark"
            value={backRemark}
            error={remarkError !== ""}
            helperText={remarkError || undefined}
            onChange={(event) => setBackRemark(event.target.value)}
          />
        </CustomBox>
      </CustomDialog>
    </CustomBox>
  );
}

export default ReinsurerPanel;
