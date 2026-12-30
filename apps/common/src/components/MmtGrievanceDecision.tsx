import { useEffect, useMemo, useState } from "react";
import {
  CustomBox,
  CustomButton,
  CustomPagination,
  CustomSelect,
  CustomTable,
  CustomTextField,
  type Column,
} from "@insurance-poc/ui";
import { getMasterList } from "@insurance-poc/utils";
import { usePagination } from "./Requirement Mgmt/usePagination";
import { grievanceColumns, type GrievanceHistoryRow } from "./GrievanceHistory";

/* TPA Grievance Details grid — mmt-grievance-prototype.html `F8` / `X8` / `Uq`. */

const PAGE_SIZE = 5;

/** Valid / Invalid options from the post-login master data (`misc` list, type `GREV_TAG`). */
const readGrievanceTagOptions = (): { label: string; value: string }[] =>
  getMasterList("misc", "GREV_TAG")
    .filter((entry) => entry.isActive === "Y")
    .map((entry) => ({ label: entry.description || entry.code, value: entry.code }));

export type MmtGrievanceDecisionProps = {
  rows: GrievanceHistoryRow[];
  title?: string;
  columns?: Column<GrievanceHistoryRow>[];
  submitting?: boolean;
  onSubmit: (rows: GrievanceHistoryRow[]) => void;
};

export function MmtGrievanceDecision({
  rows,
  title = "TPA Grievance Details",
  columns: columnsProp,
  submitting = false,
  onSubmit,
}: Readonly<MmtGrievanceDecisionProps>) {
  const [remarks, setRemarks] = useState<string[]>(() => rows.map((row) => row.tpaRemark));
  const [tags, setTags] = useState<string[]>(() => rows.map((row) => row.grievanceTag ?? ""));
  const [submitted, setSubmitted] = useState(false);
  const tagOptions = readGrievanceTagOptions();

  useEffect(() => {
    setRemarks(rows.map((row) => row.tpaRemark));
    setTags(rows.map((row) => row.grievanceTag ?? ""));
    setSubmitted(false);
  }, [rows]);

  const rowsWithRemarks = rows.map((row, index) => ({
    ...row,
    tpaRemark: remarks[index] ?? "",
    grievanceTag: tags[index] ?? "",
  }));
  const { page, setPage, pageCount, pageItems } = usePagination(
    rowsWithRemarks,
    PAGE_SIZE,
  );

  const allRemarksFilled = useMemo(
    () =>
      rows.length > 0 &&
      remarks.every((remark) => remark.trim().length > 0) &&
      tags.every((tag) => tag.trim().length > 0),
    [remarks, tags, rows.length],
  );

  function updateRemark(index: number, value: string): void {
    setRemarks((current) =>
      current.map((remark, i) => (i === index ? value : remark)),
    );
  }

  function updateTag(index: number, value: string): void {
    setTags((current) => current.map((tag, i) => (i === index ? value : tag)));
  }

  function handleSubmit(): void {
    setSubmitted(true);
    if (!allRemarksFilled) return;
    onSubmit(rowsWithRemarks);
  }

  const baseColumns = columnsProp ?? grievanceColumns;
  const tagColumn: Column<GrievanceHistoryRow> = {
    key: "grievanceTag",
    header: "Valid / Invalid",
    width: "10%",
    render: (_value, _row, rowIndex) => {
      const index = (page - 1) * PAGE_SIZE + rowIndex;
      const value = tags[index] ?? "";
      return (
        <CustomSelect
          fullWidth
          placeholder="Select *"
          options={tagOptions}
          value={value}
          error={submitted && !value.trim()}
          onChange={(next) => updateTag(index, next)}
        />
      );
    },
  };
  const columns: Column<GrievanceHistoryRow>[] = baseColumns.flatMap(
    (column): Column<GrievanceHistoryRow>[] => {
      if (column.key === "tpaRemark") {
        return [
          {
            ...column,
            width: "12%",
            render: (_value, _row, rowIndex) => {
              const index = (page - 1) * PAGE_SIZE + rowIndex;
              const value = remarks[index] ?? "";
              return (
                <CustomTextField
                  fullWidth
                  required
                  placeholder="Enter TPA remark *"
                  value={value}
                  error={submitted && !value.trim()}
                  onChange={(event) => updateRemark(index, event.target.value)}
                />
              );
            },
          },
          tagColumn,
        ];
      }
      return [column.key === "grievanceRemarks" ? { ...column, width: "12%" } : column];
    },
  );

  return (
    <CustomBox data-testid="grievance-decision">
      <CustomTable<GrievanceHistoryRow>
        title={title}
        columns={columns}
        data={pageItems}
      />
      <CustomBox sx={{ display: "flex", justifyContent: "center", mt: 1 }}>
        <CustomPagination
          count={pageCount}
          page={page}
          onChange={setPage}
          disabled
        />
      </CustomBox>
      <CustomBox sx={{ display: "flex", justifyContent: "center", mt: 1.25 }}>
        <CustomButton
          type="button"
          variant="contained"
          disabled={!allRemarksFilled || submitting}
          onClick={handleSubmit}
        >
          Submit
        </CustomButton>
      </CustomBox>
    </CustomBox>
  );
}

export default MmtGrievanceDecision;
