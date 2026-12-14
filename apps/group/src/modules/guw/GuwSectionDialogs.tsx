import { useState, useEffect, type ReactNode } from "react";
import Typography from "@mui/material/Typography";
import { ClaimAudit } from "@insurance-poc/common/claim-audit";
import { GrievanceHistory } from "@insurance-poc/common/grievance-history";
import { SpecialRemarks } from "@insurance-poc/common/special-remarks";
import { CustomBox, CustomButton, CustomDialog } from "@insurance-poc/ui";
import type { GuwDialogSections, GuwSavedValidationRow } from "../../services/drsService";
import {
  loadGuwSubmittedDecision,
  loadValidatedRowIds,
  markRowValidated,
  saveGuwSubmittedDecision,
} from "../../services/drsService";
import { GuwGuidelinesTable } from "./GuwGuidelinesTable";
import { areJustificationsComplete, justificationIncompleteMessage } from "./GuwUwPanel";
import { useLazyGetMmtGrievancesQuery } from "../../services/mmtGrievanceApi";
import type { MmtGrievanceMemberContext } from "../../services/mmtGrievanceService";

export type GuwSectionDialogKey =
  | "grievanceHistory"
  | "claimAudit"
  | "uwGuidelines"
  | "specialRemarks";

export interface GuwSectionDialogsProps {
  /** `GuwDrsRecord.sections`; every table, header and choice list comes from here. */
  sections: GuwDialogSections;
  /** Dialog currently shown, or null when all are closed. */
  open: GuwSectionDialogKey | null;
  onClose: () => void;
  /** Shows a message (snackbar) owned by the page. */
  notify: (message: string) => void;
  /** Claim Audit / Special Remarks / UW Guidelines can be validated or edited. Default true. */
  editable?: boolean;
  /**
   * Key (application / member) under which Claim Audit and Special Remarks "Validate" clicks are kept for the
   * logged-in user. Must match the key the UW panel checks on Submit.
   */
  validationKey?: string;
  /** Context sent to `VITE_MMT_GRIEVANCE_FETCH_API` when fetching grievance history. */
  grievanceContext?: MmtGrievanceMemberContext;
}

/** Dialog title styled like the other GUW dialogs (Raise Grievance, BRE Decision). */
const dialogTitle = (text: ReactNode) => (
  <Typography component="span" sx={{ fontSize: 12, fontWeight: 800 }}>
    {text}
  </Typography>
);

/**
 * Grievance History, Claim Audit, UW Guidelines and Special Remarks dialogs shared by every GUW-family
 * DRS page (GUW, GUW member, HOD, Sr UW). Pages only pass the mapped `sections`.
 */
export function GuwSectionDialogs({
  sections,
  open,
  onClose,
  notify,
  editable = true,
  validationKey = "",
  grievanceContext,
}: Readonly<GuwSectionDialogsProps>) {
  const [fetchGrievances, fetchGrievanceState] = useLazyGetMmtGrievancesQuery();
  const [validatedClaimIds, setValidatedClaimIds] = useState<string[]>(() =>
    loadValidatedRowIds(validationKey, "claimAudit"),
  );
  const [validatedRemarkIds, setValidatedRemarkIds] = useState<string[]>(() =>
    loadValidatedRowIds(validationKey, "specialRemarks"),
  );
  const { grievanceHistory, claimAudit, specialRemarks, uwGuidelines } = sections;

  useEffect(() => {
    if (open === "grievanceHistory" && grievanceContext?.applicationNo) {
      void fetchGrievances(grievanceContext);
    }
  }, [open, grievanceContext, fetchGrievances]);

  // Rows of the decision-validation API response, held with the decision; empty = "No data available"
  const [guidelineRows, setGuidelineRows] = useState<GuwSavedValidationRow[]>([]);

  useEffect(() => {
    if (open === "uwGuidelines") {
      const held = validationKey ? loadGuwSubmittedDecision(validationKey) : null;
      setGuidelineRows((held?.validationRows ?? []).map((row) => ({ ...row })));
    }
  }, [open, validationKey]);

  const variant = editable ? "editable" : "readonly";

  return (
    <>
      <CustomDialog
        open={open === "grievanceHistory"}
        onClose={onClose}
        title={dialogTitle(grievanceHistory.title)}
        maxWidth="xl"
        fullWidth
      >
        <CustomBox sx={{ p: 1 }}>
          <GrievanceHistory
            title=""
            columns={grievanceHistory.columns}
            rows={fetchGrievanceState.data?.grievanceHistory ?? grievanceHistory.rows}
            paginationDisabled
          />
        </CustomBox>
      </CustomDialog>

      <CustomDialog
        open={open === "claimAudit"}
        onClose={onClose}
        title={dialogTitle(claimAudit.title)}
        maxWidth="lg"
        fullWidth
      >
        <CustomBox sx={{ p: 1 }}>
          <ClaimAudit
            variant={variant}
            rows={claimAudit.rows}
            columnHeaders={claimAudit.columnHeaders}
            validatedIds={validatedClaimIds}
            onValidate={(row) => {
              setValidatedClaimIds(markRowValidated(validationKey, "claimAudit", row.id));
              notify(`Claim ${row.policyNo} validated successfully`);
            }}
          />
        </CustomBox>
      </CustomDialog>

      <CustomDialog
        open={open === "specialRemarks"}
        onClose={onClose}
        title={dialogTitle(specialRemarks.title)}
        maxWidth="md"
        fullWidth
      >
        <CustomBox sx={{ p: 1 }}>
          <SpecialRemarks
            variant={variant}
            rows={specialRemarks.rows}
            columnHeaders={specialRemarks.columnHeaders}
            validatedIds={validatedRemarkIds}
            onValidate={(row) => {
              setValidatedRemarkIds(markRowValidated(validationKey, "specialRemarks", row.id));
              notify("Special remark validated successfully");
            }}
          />
        </CustomBox>
      </CustomDialog>

      <CustomDialog
        open={open === "uwGuidelines"}
        onClose={onClose}
        title={dialogTitle(uwGuidelines.title)}
        maxWidth="lg"
        fullWidth
      >
        <CustomBox sx={{ p: 1 }}>
          {guidelineRows.length === 0 ? (
            <Typography
              component="p"
              data-testid="uw-guidelines-empty"
              sx={{ color: "#7b716c", fontSize: "12px", textAlign: "center", py: 3 }}
            >
              No data available
            </Typography>
          ) : (
            <GuwGuidelinesTable
              rows={guidelineRows}
              readOnly={!editable}
              onChange={(index, patch) =>
                setGuidelineRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)))
              }
            />
          )}
          <CustomBox sx={{ display: "flex", justifyContent: "flex-end", gap: 2, mt: 2 }}>
            <CustomButton
              variant="outlined"
              onClick={onClose}
              sx={{ borderColor: "#eadfd9", color: "#7b716c", fontWeight: "bold", px: 4 }}
            >
              {editable && guidelineRows.length > 0 ? "Back" : "Close"}
            </CustomButton>
            {editable && guidelineRows.length > 0 && (
              <CustomButton
                variant="contained"
                sx={{ fontWeight: "bold", px: 4 }}
                onClick={() => {
                  if (!areJustificationsComplete(guidelineRows)) {
                    notify(justificationIncompleteMessage(guidelineRows));
                    return;
                  }
                  const held = loadGuwSubmittedDecision(validationKey);
                  if (held) saveGuwSubmittedDecision(validationKey, { ...held, validationRows: guidelineRows });
                  onClose();
                  notify("Guidelines updated successfully");
                }}
              >
                Save
              </CustomButton>
            )}
          </CustomBox>
        </CustomBox>
      </CustomDialog>
    </>
  );
}
