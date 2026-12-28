import Box from "@mui/material/Box";
import { CustomSelect, CustomTextField, CustomTooltip, InfoIcon } from "@insurance-poc/ui";
import type { CuwSavedValidationRow } from "../../services/drsService";
import {
  GUIDELINE_CELL,
  GUIDELINE_CELL_LAST,
  GuidelineGroup,
  OTHER_REASON_CODE,
  groupRowsByValidationType,
  isJustificationRow,
} from "./CuwUwPanel";

/**
 * UW Guidelines table of the decision-validation API response, laid out like the UW Guidelines step of the
 * decision popup: Validation ID, Reason, Remark, System Action, Justification/Checklist, Justification Remarks.
 */
export interface CuwGuidelinesTableProps {
  rows: CuwSavedValidationRow[];
  /** Read-only text instead of the dropdown / remark inputs. */
  readOnly?: boolean;
  onChange?: (
    index: number,
    patch: Partial<Pick<CuwSavedValidationRow, "selectedReasonCode" | "justificationRemark">>,
  ) => void;
}

const HEAD_CELL = { ...GUIDELINE_CELL, textAlign: "left" } as const;

export function CuwGuidelinesTable({ rows, readOnly = false, onChange }: Readonly<CuwGuidelinesTableProps>) {
  return (
    <>
      {groupRowsByValidationType(rows).map((group) => (
    <GuidelineGroup key={group[0].validationType ?? "other"} type={group[0].validationType}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px" }}>
        <thead>
          <tr style={{ background: "#ffead7", color: "#5b261c", fontWeight: 800 }}>
            <th style={{ ...HEAD_CELL, whiteSpace: "nowrap" }}>Validation ID</th>
            <th style={HEAD_CELL}>Reason</th>
            <th style={HEAD_CELL}>Remark</th>
            <th style={HEAD_CELL}>System Action</th>
            <th style={{ ...HEAD_CELL, width: "220px" }}>
              <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                Justification/Checklist
                <CustomTooltip title="Select a reason for each justification and checklist item. A remark is mandatory for justification items of type J, and when the justification reason is Other Reason.">
                  <span role="img" aria-label="Justification instructions" style={{ display: "inline-flex", cursor: "help" }}>
                    <Box
                      component="span"
                      sx={{ display: "inline-flex", color: "#9a2529", "& svg": { width: "14px", height: "14px" } }}
                    >
                      <InfoIcon />
                    </Box>
                  </span>
                </CustomTooltip>
              </Box>
            </th>
            <th style={{ ...GUIDELINE_CELL_LAST, textAlign: "left", width: "240px" }}>Justification Remarks</th>
          </tr>
        </thead>
        <tbody>
          {group.map((row) => {
            const rowIndex = rows.indexOf(row);
            const isEditable = !readOnly && isJustificationRow(row);
            // validationType "V": display only, no dropdown and no remark box
            const isDisplayOnly = row.validationType === "V";
            // validationType "J": the remark is mandatory and can be typed straight away
            const isJType = row.validationType === "J";
            const remarkEnabled = isEditable && (isJType || row.selectedReasonCode !== "");

            let remarkPlaceholder = "Not applicable";
            if (isEditable) {
              if (!remarkEnabled) remarkPlaceholder = "Select a reason first";
              else if (isJType || row.selectedReasonCode === OTHER_REASON_CODE) remarkPlaceholder = "Add remarks (required)";
              else remarkPlaceholder = "Add remarks (optional)";
            }
            const savedReason = row.justificationOptions.find((o) => o.code === row.selectedReasonCode)?.text;

            let reasonCell;
            let remarkCell;
            if (isDisplayOnly) {
              reasonCell = "—";
              remarkCell = "—";
            } else if (readOnly) {
              reasonCell = savedReason || "—";
              remarkCell = row.justificationRemark || "—";
            } else {
              reasonCell = (
                <CustomSelect
                  value={row.selectedReasonCode}
                  onChange={(val) =>
                    onChange?.(rowIndex, {
                      selectedReasonCode: val,
                      justificationRemark: isJType ? row.justificationRemark : "",
                    })
                  }
                  options={row.justificationOptions.map((o) => ({ value: o.code, label: o.text }))}
                  placeholder={isEditable ? "Select reason" : "Not applicable"}
                  disabled={!isEditable}
                  fullWidth
                />
              );
              remarkCell = (
                <CustomTextField
                  value={row.justificationRemark}
                  onChange={(e) => onChange?.(rowIndex, { justificationRemark: e.target.value })}
                  placeholder={remarkPlaceholder}
                  disabled={!remarkEnabled}
                  fullWidth
                  size="small"
                />
              );
            }

            return (
              <tr key={`${row.category}-${row.validationId}-${rowIndex}`} data-testid={`cuw-guideline-${row.validationId}`}>
                <td style={{ ...GUIDELINE_CELL, whiteSpace: "nowrap" }}>{row.validationId || "—"}</td>
                <td style={GUIDELINE_CELL}>{row.reason}</td>
                <td style={GUIDELINE_CELL}>{row.remark}</td>
                <td style={GUIDELINE_CELL}>{row.systemAction || "—"}</td>
                <td style={GUIDELINE_CELL}>{reasonCell}</td>
                <td style={GUIDELINE_CELL_LAST}>{remarkCell}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </GuidelineGroup>
      ))}
    </>
  );
}
