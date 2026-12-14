import { useState } from "react";
import {
  CustomAccordion,
  CustomBox,
  CustomButton,
  CustomDialog,
  CustomTable,
  CustomTypography,
  EyeIcon,
  type Column,
} from "@insurance-poc/ui";

/* ------------------------------------------------------------------ */
/* PreIssuanceRequests - collapsible "Pre Issuance Requests" table of   */
/* the Pre Issuance DRS screens (prototype: .pre-issuance-accordion).   */
/*  - the eye button of a row opens its Change Details dialog.          */
/* ------------------------------------------------------------------ */

export type PreIssuanceChangeDetail = {
  fieldName: string;
  oldValue: string;
  newValue: string;
};

export type PreIssuanceRequestRow = {
  id: string;
  callLogDate: string;
  serviceCallId: string;
  ct: string;
  st: string;
  callDetails: string;
  userPool: string;
  source: string;
  changeDetails: PreIssuanceChangeDetail[];
};

export type PreIssuanceRequestsProps = {
  rows: PreIssuanceRequestRow[];
  /** Accordion title; defaults to the prototype text. */
  title?: string;
  /** Overrides the header text of individual columns, keyed by row field. */
  columnHeaders?: Partial<Record<keyof PreIssuanceRequestRow, string>>;
  /** Called when the Validate button of a row is clicked. */
  onValidate?: (row: PreIssuanceRequestRow) => void;
};

const defaultColumns: Column<PreIssuanceRequestRow>[] = [
  { key: "callLogDate", header: "Call Log Date" },
  { key: "serviceCallId", header: "Service Call ID" },
  { key: "ct", header: "CT" },
  { key: "st", header: "ST" },
  { key: "callDetails", header: "Call Details" },
  { key: "userPool", header: "User Pool" },
  { key: "source", header: "Source" },
];

const changeDetailColumns: Column<PreIssuanceChangeDetail>[] = [
  { key: "fieldName", header: "Field Name" },
  { key: "oldValue", header: "Old Value" },
  { key: "newValue", header: "New Value" },
];

export function PreIssuanceRequests({
  rows,
  title = "Pre Issuance Requests",
  columnHeaders,
  onValidate,
}: Readonly<PreIssuanceRequestsProps>) {
  const [changeRow, setChangeRow] = useState<PreIssuanceRequestRow | null>(null);

  const columns: Column<PreIssuanceRequestRow>[] = [
    ...defaultColumns.map((column) => ({
      ...column,
      header: columnHeaders?.[column.key] ?? column.header,
    })),
    {
      key: "changeDetails",
      header: columnHeaders?.changeDetails ?? "View Change Details",
      width: "130px",
      render: (_value, row) => (
        <CustomButton
          variant="outlined"
          aria-label="View change details"
          title="View change details"
          onClick={() => setChangeRow(row)}
          sx={{
            width: 28,
            minWidth: 28,
            minHeight: 28,
            height: 28,
            p: 0,
            borderRadius: "50%",
            borderColor: "#e45f14",
            background: "#fff",
            color: "#c94f0d",
            "& svg": { width: 16, height: 16 },
            "&:hover": { background: "#fff0e5", borderColor: "#e45f14" },
          }}
        >
          <EyeIcon />
        </CustomButton>
      ),
    },
    ...(onValidate
      ? [
          {
            key: "id" as const,
            header: "",
            width: "90px",
            render: (_value: unknown, row: PreIssuanceRequestRow) => (
              <CustomButton
                onClick={() => onValidate(row)}
                sx={{
                  minHeight: "26px",
                  padding: "4px 12px",
                  borderRadius: "6px",
                  fontSize: "10px",
                  fontWeight: 800,
                  whiteSpace: "nowrap",
                }}
              >
                Validate
              </CustomButton>
            ),
          },
        ]
      : []),
  ];

  return (
    <CustomBox data-testid="pre-issuance-requests" sx={{ mt: "8px" }}>
      <CustomAccordion title={title} defaultExpanded titleFontSize={13} detailPadding={0}>
        <CustomBox
          sx={{
            overflow: "auto",
            /* CustomTable Paper uses 14px radius; flush with accordion body to avoid corner gaps. */
            "& .MuiPaper-root": {
              borderRadius: 0,
              border: "none",
              boxShadow: "none",
            },
          }}
        >
          <CustomTable<PreIssuanceRequestRow>
            columns={columns}
            data={rows}
            getRowId={(row) => row.id}
          />
        </CustomBox>
      </CustomAccordion>

      <CustomDialog
        open={changeRow !== null}
        onClose={() => setChangeRow(null)}
        title={
          <CustomTypography component="span" sx={{ fontSize: 12, fontWeight: 800 }}>
            Change Details
          </CustomTypography>
        }
        maxWidth="md"
        fullWidth
      >
        <CustomBox sx={{ p: 1 }}>
          <CustomTable<PreIssuanceChangeDetail>
            columns={changeDetailColumns}
            data={changeRow?.changeDetails ?? []}
          />
        </CustomBox>
      </CustomDialog>
    </CustomBox>
  );
}

export default PreIssuanceRequests;
