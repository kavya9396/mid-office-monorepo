import { CustomBox, CustomTypography } from "@insurance-poc/ui";
import type { CuwSdtRow } from "../../services/drsService";

/* ------------------------------------------------------------------
 * ReinstatementSdtRow: BRE Overall Decision / Remarks (read-only) + action buttons.
 *
 * Prototype: Retail/SUW/Reinstatement `.sdt-row`, 3-column strip below the risk / BRE cards.
 * Spec: docs/spec/screens/retail-suw-reinstatement.md, section `sdt-row`.
 * ------------------------------------------------------------------ */

type ReinstatementSdtRowProps = {
  /** Only the counts are read: `claimAuditCount`, `uwGuidelinesCount`, `specialRemarksCount`. */
  data: CuwSdtRow;
  breOverallDecision?: string;
  breOverallRemarks?: string;
  /** Count source for Request History is not defined yet (`sdt-1`); the caller passes it when known. */
  requestHistoryCount?: number;
  onRequestHistory?: () => void;
  onClaimAudit?: () => void;
  onUwGuidelines?: () => void;
  onSpecialRemarks?: () => void;
};

const EMPTY_VALUE = "\u2014";

// Cells after the first: left border on wide screens, top border under 900px (prototype `.sdt-row>div+div`).
const CELL_DIVIDER_SX = {
  borderLeft: { xs: "none", md: "1px solid #e8e1de" },
  borderTop: { xs: "1px solid #e8e1de", md: "none" },
} as const;

function InfoCell({
  label,
  value,
  divider,
}: Readonly<{ label: string; value?: string; divider?: boolean }>) {
  const display = value && value.trim().length > 0 ? value : EMPTY_VALUE;
  return (
    <CustomBox sx={{ p: "8px 12px", minWidth: 0, ...(divider ? CELL_DIVIDER_SX : {}) }}>
      <CustomTypography
        component="span"
        sx={{
          display: "block",
          mb: "3px",
          color: "#8b807b",
          fontSize: "9px",
          fontWeight: 700,
          letterSpacing: ".45px",
        }}
      >
        {label}
      </CustomTypography>
      <CustomTypography
        component="strong"
        sx={{ color: "#302a27", fontSize: "11px", fontWeight: 800 }}
      >
        {display}
      </CustomTypography>
    </CustomBox>
  );
}

function ActionButton({ label, onClick }: Readonly<{ label: string; onClick?: () => void }>) {
  return (
    <CustomBox
      component="button"
      onClick={onClick}
      sx={{
        minHeight: "28px",
        padding: "4px 14px",
        border: 0,
        borderRadius: "6px",
        background: "#e45f14",
        color: "#fff",
        fontSize: "11px",
        fontWeight: 700,
        cursor: "pointer",
        whiteSpace: "nowrap",
        "&:hover": { background: "#c94f0d" },
      }}
    >
      {label}
    </CustomBox>
  );
}

export function ReinstatementSdtRow({
  data,
  breOverallDecision,
  breOverallRemarks,
  requestHistoryCount = 0,
  onRequestHistory,
  onClaimAudit,
  onUwGuidelines,
  onSpecialRemarks,
}: Readonly<ReinstatementSdtRowProps>) {
  return (
    <CustomBox
      sx={{
        display: "grid",
        gridTemplateColumns: { xs: "1fr", md: "minmax(130px, .65fr) minmax(0, 2fr) auto" },
        mt: "7px",
        background: "#fcfaf9",
        border: "1px solid #e4dedb",
        borderLeft: "4px solid #e45f14",
        borderRadius: "8px",
        boxShadow: "0 2px 7px rgba(60,42,35,.04)",
        overflow: "hidden",
      }}
    >
      <InfoCell label="BRE Overall Decision" value={breOverallDecision} />
      <InfoCell label="BRE Overall Remarks" value={breOverallRemarks} divider />

      <CustomBox
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "flex-end",
          gap: "8px",
          p: "8px 12px",
          ...CELL_DIVIDER_SX,
        }}
      >
        <ActionButton label={`Request History (${requestHistoryCount})`} onClick={onRequestHistory} />
        <ActionButton label={`Claim Audit (${data.claimAuditCount})`} onClick={onClaimAudit} />
        <ActionButton label={`UW Guidelines (${data.uwGuidelinesCount})`} onClick={onUwGuidelines} />
        <ActionButton label={`Special Remarks (${data.specialRemarksCount})`} onClick={onSpecialRemarks} />
      </CustomBox>
    </CustomBox>
  );
}

export default ReinstatementSdtRow;
