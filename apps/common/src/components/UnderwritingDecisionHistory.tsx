import {
  CustomAccordion,
  CustomBox,
  CustomTable,
  type Column,
} from "@insurance-poc/ui";
import type { SxProps, Theme } from "@mui/material/styles";

export const UNDERWRITING_DECISION_HISTORY_TITLE = "Underwriting Decision History";

/** Row shape for parallel-decision / uw-decision history (GUW, CUW, HOD, Sr UW). */
export type UnderwritingDecisionHistoryRow = {
  userName: string;
  userRole: string;
  decision?: string;
  firstUwDecision?: string;
  remarks?: string;
  firstUwRemarks?: string;
  date: string;
  financialDecision: string;
  medicalDecision: string;
  smokerStatus: string;
  referralReason: string;
  referralRemarks: string;
};

const DECISION_HISTORY_COLUMNS: Column<UnderwritingDecisionHistoryRow>[] = [
  { key: "userName", header: "User Name", width: "12%" },
  { key: "userRole", header: "User Role", width: "10%" },
  {
    key: "decision",
    header: "UW Decision",
    width: "12%",
    render: (_value, row) => row.decision || row.firstUwDecision || "",
  },
  {
    key: "remarks",
    header: "UW Remarks",
    width: "19%",
    render: (_value, row) => row.remarks || row.firstUwRemarks || "",
  },
  { key: "date", header: "Date", width: "11%" },
  { key: "financialDecision", header: "Financial Decision", width: "12%" },
  { key: "medicalDecision", header: "Medical Decision", width: "12%" },
  { key: "smokerStatus", header: "Smoker Status", width: "12%" },
  { key: "referralReason", header: "Referral Reason", width: "14%" },
  { key: "referralRemarks", header: "Referral Remarks", width: "18%" },
];

export type UnderwritingDecisionHistoryProps = {
  rows: UnderwritingDecisionHistoryRow[];
  /** Wrapper spacing; callers keep their existing layout offsets. */
  sx?: SxProps<Theme>;
};

/** Collapsible decision history table (accordion + CustomTable), same pattern as Pre Issuance Requests. */
export function UnderwritingDecisionHistory({
  rows,
  sx,
}: Readonly<UnderwritingDecisionHistoryProps>) {
  return (
    <CustomBox data-testid="underwriting-decision-history" sx={sx}>
      <CustomAccordion
        title={UNDERWRITING_DECISION_HISTORY_TITLE}
        defaultExpanded
        titleFontSize={13}
        detailPadding={0}
      >
        <CustomBox
          sx={{
            overflow: "auto",
            "& .MuiPaper-root": {
              borderRadius: 0,
              border: "none",
              boxShadow: "none",
            },
          }}
        >
          <CustomTable<UnderwritingDecisionHistoryRow>
            columns={DECISION_HISTORY_COLUMNS}
            data={rows}
          />
        </CustomBox>
      </CustomAccordion>
    </CustomBox>
  );
}

export default UnderwritingDecisionHistory;