import { CustomAccordion, CustomBox, CustomTable, type Column } from "@insurance-poc/ui";
import type { SxProps, Theme } from "@mui/material/styles";

export type DecisionHistoryRow = {
  date: string;
  userName: string;
  userRole: string;
  remarks: string;
};

export type DecisionHistoryProps = {
  rows: DecisionHistoryRow[];
  /** Table title. */
  title?: string;
  /** `accordion` wraps the table in `CustomAccordion` (CUW / Pre Issuance pattern). */
  layout?: "default" | "accordion";
  /** Wrapper spacing when `layout` is `accordion`. */
  sx?: SxProps<Theme>;
};

const COLUMNS: Column<DecisionHistoryRow>[] = [
  { key: "date", header: "Date", width: "18%" },
  { key: "userName", header: "User Name", width: "22%" },
  { key: "userRole", header: "User Role", width: "20%" },
  { key: "remarks", header: "Remarks", width: "40%" },
];

/** "Decision History" table of the Retail CVT DRS: who decided what, and when. */
export function DecisionHistory({
  rows,
  title = "Decision History",
  layout = "default",
  sx,
}: Readonly<DecisionHistoryProps>) {
  const table = (
    <CustomTable<DecisionHistoryRow>
      title={layout === "accordion" ? undefined : title}
      columns={COLUMNS}
      data={rows}
    />
  );

  if (layout !== "accordion") {
    return table;
  }

  return (
    <CustomBox data-testid="decision-history" sx={sx}>
      <CustomAccordion title={title} defaultExpanded titleFontSize={13} detailPadding={0}>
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
          {table}
        </CustomBox>
      </CustomAccordion>
    </CustomBox>
  );
}

export default DecisionHistory;
