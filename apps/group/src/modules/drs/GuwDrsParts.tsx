import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { DecisionComparisonTable } from "@insurance-poc/common/decision-bar";
import { BreCard } from "@insurance-poc/common/bre-card";
import { PreIssuanceRequests } from "@insurance-poc/common/pre-issuance-requests";
import { UnderwritingDecisionHistory } from "@insurance-poc/common/underwriting-decision-history";
import {
  RequirementMgmt,
  isNewRequirement,
  type RequirementItem,
} from "@insurance-poc/common/requirement-mgmt";
import { RiskCards, type RiskCardData } from "@insurance-poc/common/risk-cards";
import { CustomDialog, CustomLoader, DeleteIcon } from "@insurance-poc/ui";
import type { GuwDrsRecord, ReferralDecisionHistoryRow } from "../../services/drsService";
import { GuwSdtRow } from "../guw/GuwSdtRow";
import type { GuwSectionDialogKey } from "../guw/GuwSectionDialogs";
import { requirementStatusOrder, requirementStatusVariants } from "../drs/requirementData";
import { formatBreTimestamp, splitDiscrepancies } from "./breFormat";

export type BreRetriggerFinalOverrides = Partial<
  Record<"status" | "decision" | "remarks" | "discrepancy" | "timestamp", string>
>;

type ProfileOption = { label: string; value: string };

/** Profile dropdown options: the DRS profile options, else one per member type, else none. */
const readProfileOptions = (
  profileOptions: ProfileOption[] | undefined,
  memberTypes: string[],
): ProfileOption[] | undefined => {
  if (profileOptions && profileOptions.length > 0) return profileOptions;
  if (memberTypes.length > 0) return memberTypes.map((type) => ({ label: type, value: type }));
  return undefined;
};

/** Final value of a BRE row: the retriggered value for the matching row, else the DRS value. */
export const readBreRowFinal = (
  finals: BreRetriggerFinalOverrides,
  rowLabel: string,
  defaultFinal: string,
): string => {
  const labelLower = rowLabel.toLowerCase();
  const match: Array<[string, string | undefined]> = [
    ["status", finals.status],
    ["decision", finals.decision],
    ["remark", finals.remarks],
    ["discrepancy", finals.discrepancy],
    ["timestamp", finals.timestamp === undefined ? undefined : formatBreTimestamp(finals.timestamp)],
  ];
  const found = match.find(([keyword, value]) => labelLower.includes(keyword) && value !== undefined);
  return found?.[1] ?? defaultFinal;
};

/** Final discrepancies shown on the BRE card: the retriggered ones when present, else the DRS ones. */
const readFinalDiscrepancies = (record: GuwDrsRecord, finals: BreRetriggerFinalOverrides) =>
  finals.discrepancy === undefined
    ? record.breData.finalDiscrepancy
    : splitDiscrepancies(finals.discrepancy);

/** The "All" chip clears the requirement status filter. */
const toRequirementStatus = (chipLabel: string): string => (chipLabel === "All" ? "" : chipLabel);

const alertSx = { p: 2, color: "#302a27", fontSize: "12px" } as const;

type GuwPageStatusProps = {
  kind: "loading" | "missing-id" | "not-found" | "ready";
  applicationNo: string;
};

/** Loader or message shown instead of the DRS while loading, or when there is no application number or no GUW record. */
export const GuwPageStatus = ({ kind, applicationNo }: Readonly<GuwPageStatusProps>) => {
  if (kind === "loading") {
    return <CustomLoader message="Loading application" />;
  }
  if (kind === "missing-id") {
    return (
      <Box role="alert" sx={alertSx}>
        Application number is missing.
      </Box>
    );
  }
  if (kind === "not-found") {
    return (
      <Box role="alert" sx={alertSx}>
        No GUW record was found for application {applicationNo}.
      </Box>
    );
  }
  return null;
};

type GuwDrsSummaryProps = {
  record: GuwDrsRecord;
  breRetriggerFinals: BreRetriggerFinalOverrides;
  breRetriggerBarDecision: string | null;
  onViewCard: (card: RiskCardData) => void;
  onOpenRequirements: (status: string) => void;
  onViewBreDetail: () => void;
  onRefreshBre: () => void | Promise<void>;
  onValidatePreIssuance: (serviceCallId: string) => void;
  onOpenSection: (section: GuwSectionDialogKey) => void;
  onClaimAudit: () => void;
  historyRows: ReferralDecisionHistoryRow[];
};

/** Summary wrap: risk cards + BRE card, Pre Issuance Requests and the SDT row. */
export const GuwDrsSummary = ({
  record,
  breRetriggerFinals,
  breRetriggerBarDecision,
  onViewCard,
  onOpenRequirements,
  onViewBreDetail,
  onRefreshBre,
  onValidatePreIssuance,
  onOpenSection,
  onClaimAudit,
  historyRows,
}: Readonly<GuwDrsSummaryProps>) => (
  <Box sx={{ p: "6px 4px 0" }}>
    <Box
      sx={{
        p: "6px",
        border: "1px solid #f1d8c8",
        borderRadius: "6px",
        background: "#fff8f3",
      }}
    >
      {/* top-row: risk panel (3fr) + BRE card (1fr) */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "1fr",
            md: "minmax(0, 3fr) minmax(245px, 1fr)",
          },
          gap: "6px",
          alignItems: "stretch",
        }}
      >
        {/* risk panel — common RiskCards (panel + details dialog) */}
        <RiskCards cards={record.riskCards} onView={onViewCard} viewCardIds={["FINANCIAL", "MEDICAL"]} />

        {/* BRE card — chips are clickable and open the Requirement Management dialog */}
        <BreCard
          decision={breRetriggerBarDecision ?? record.breData.breCode}
          initialDiscrepancies={record.breData.initialDiscrepancy}
          finalDiscrepancies={readFinalDiscrepancies(record, breRetriggerFinals)}
          statusChips={record.breData.statusChips.map((c) => ({
            key: c.label,
            label: c.label,
            count: c.count,
          }))}
          onStatusClick={(chip) => onOpenRequirements(toRequirementStatus(chip.label))}
          onViewDetail={onViewBreDetail}
          onRefresh={onRefreshBre}
        />
      </Box>

      {/* Pre Issuance Requests (only when the DRS carries the section) */}
      {record.preIssuanceRequests ? (
        <PreIssuanceRequests
          title={record.preIssuanceRequests.title}
          rows={record.preIssuanceRequests.rows}
          columnHeaders={record.preIssuanceRequests.columnHeaders}
          onValidate={(row) => onValidatePreIssuance(row.serviceCallId)}
        />
      ) : null}

      <UnderwritingDecisionHistory rows={historyRows} sx={{ mt: "8px" }} />

      {/* SDT row: financial/medical decision + action buttons */}
      <Box sx={{ mt: "7px" }}>
        <GuwSdtRow
          data={record.sdtRow}
          onGrievanceHistory={() => onOpenSection("grievanceHistory")}
          onClaimAudit={onClaimAudit}
          onUwGuidelines={() => onOpenSection("uwGuidelines")}
          onSpecialRemarks={() => onOpenSection("specialRemarks")}
        />
      </Box>
    </Box>
  </Box>
);

type GuwRequirementDialogProps = {
  record: GuwDrsRecord;
  applicationNo: string;
  open: boolean;
  /** Status of the BRE card chip that opened the dialog ("" = All). */
  status: string;
  /** Changing it remounts the table (applies `status`); unchanged while edits are unsaved so they are kept. */
  tableKey: number;
  onClose: () => void;
  onSave: (requirements: RequirementItem[]) => Promise<void>;
  /** Fires when the table has unsaved changes (true) or matches the saved requirements again (false). */
  onDirtyChange: (dirty: boolean) => void;
};

/** Requirement Management dialog — opens on a BRE card chip click. Stays mounted so unsaved edits survive closing. */
export const GuwRequirementDialog = ({
  record,
  applicationNo,
  open,
  status,
  tableKey,
  onClose,
  onSave,
  onDirtyChange,
}: Readonly<GuwRequirementDialogProps>) => (
  <CustomDialog
    open={open}
    onClose={onClose}
    title="Requirement Management"
    maxWidth="xl"
    fullWidth
    keepMounted
  >
    <Box sx={{ p: 1 }}>
      <RequirementMgmt
        key={tableKey}
        applicationKey={applicationNo}
        requirements={record.requirements}
        statusVariants={requirementStatusVariants}
        statusOrder={requirementStatusOrder}
        initialStatus={status || undefined}
        fieldOptions={{
          profile: readProfileOptions(record.profileOptions, record.memberTypes),
        }}
        addButton={{
          label: "+ Add Requirement",
          onClick: () => console.log("Add Requirement clicked"),
        }}
        rowActions={[
          {
            key: "delete",
            label: "Remove requirement",
            icon: <DeleteIcon width={16} height={16} />,
            tone: "danger",
            hidden: (row) => !isNewRequirement(row),
            onClick: (row, { removeRow }) => {
              console.log("Delete requirement", row.id);
              removeRow();
            },
          },
        ]}
        onSave={onSave}
        onDirtyChange={onDirtyChange}
      />
    </Box>
  </CustomDialog>
);

type GuwBreDetailDialogProps = {
  /** `null` until the DRS has loaded; the dialog then has no content. */
  record: GuwDrsRecord | null;
  open: boolean;
  breRetriggerFinals: BreRetriggerFinalOverrides;
  onClose: () => void;
};

/** BRE Detail dialog: Initial vs Final comparison, with retriggered values applied to Final. */
export const GuwBreDetailDialog = ({
  record,
  open,
  breRetriggerFinals,
  onClose,
}: Readonly<GuwBreDetailDialogProps>) => (
  <CustomDialog
    open={open}
    onClose={onClose}
    title={
      <Typography component="span" sx={{ fontSize: 12, fontWeight: 800 }}>
        BRE Decision
      </Typography>
    }
    maxWidth="lg"
    contentSx={{ p: { xs: 1, sm: 1.5 } }}
  >
    {record ? (
      <DecisionComparisonTable
        headers={record.breData.detailHeaders}
        rows={record.breData.detailRows.map((row) => ({
          ...row,
          final: readBreRowFinal(breRetriggerFinals, row.label, row.final),
        }))}
      />
    ) : null}
  </CustomDialog>
);
