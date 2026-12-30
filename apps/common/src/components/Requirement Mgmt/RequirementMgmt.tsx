import { useEffect, useState } from "react";
import { Box } from "@mui/material";
import { colors, CustomTable } from "@insurance-poc/ui";
import { getDrsRoleType, getMasterList, getSessionBusinessType } from "@insurance-poc/utils";
import { buildTableColumns } from "./buildTableColumns";
import { DROPDOWN_FIELDS } from "./RequirementCells";
import {
  DEFAULT_LABELS,
  NO_STATUS_ORDER,
  resolveFilterConfig,
  resolveVisibility,
  defaultRequirementColumns,
} from "./defaults";
import {
  RequirementEmptyState,
  RequirementFilterBar,
  RequirementFilterDialog,
  RequirementFooter,
  RequirementHeader,
  RequirementValueDialog,
} from "./RequirementParts";
import { useRequirementFilters } from "./useRequirementFilters";
import { isNewRequirement, useRequirementRows } from "./useRequirementRows";
import { ensureRequirementMstApplicationKey, removeRequirementMstRowSession } from "./requirementMstSession";
import { useRequirementMstCascade } from "./useRequirementMstCascade";

export { clearRequirementMstContext } from "./requirementMstSession";

const CASCADE_FIELD_KEYS = new Set([
  "team",
  "category",
  "subCategory",
  "document",
  "reason",
  "fupCode",
]);
import type {
  RequirementColumnKey,
  RequirementItem,
  RequirementLabels,
  RequirementMgmtProps,
  RequirementStatusOption,
} from "./types";

export * from "./types";
export { defaultRequirementColumns, defaultRequirementFilterFields } from "./defaults";
export {
  isLockedRequirementStatus,
  LOCKED_REQUIREMENT_STATUSES,
  normalizeRequirementStatus,
  requirementStatusOrder,
  requirementStatusVariants,
} from "./requirementStatusData";
export { createEmptyRequirement, isNewRequirement, useRequirementRows } from "./useRequirementRows";
import { isLockedRequirementStatus, normalizeRequirementStatus } from "./requirementStatusData";

/** Statuses selectable when the business type is Group. */
const GROUP_STATUS_LABELS = new Set(["Accept", "Waived", "Reject"]);

import { requirementStatusVariants } from "./requirementStatusData";

/** Data-entry (non-medical-report) tasks never see medical requirements. */
const MEDICAL_HIDDEN_ROLE_TYPES = new Set(["CPT_DATA_ENTRY_NMR_TASK", "GROUP_DATA_ENTRY_NMR_TASK","CVT_TASK"]);
/** Data-entry (medical-report) tasks see only medical requirements. */
const MEDICAL_ONLY_ROLE_TYPES = new Set(["CPT_DATA_ENTRY_MR_TASK", "GROUP_DATA_ENTRY_MR_TASK"]);
const MEDICAL_CATEGORIES = new Set(["medical", "medicals"]);
/** Roles whose new requirements default to the GOPS team (DVT and Group data entry screens). */
const GOPS_DEFAULT_ROLE_TYPES = new Set([
  "DVT_TASK",
  "PRE_ISSUANCE_DVT_TASK",
  "DVT_INFORMAL",
  "DVT_FORMAL",
  "DVT_POOL",
  "GOPS_DVT",
  "DVT USER",
  "DVT",
  "GROUP_DATA_ENTRY_NMR_TASK",
  "GROUP_DATA_ENTRY_MR_TASK",
  "GRP_DE_NMR",
  "GRP_DE_MR",
]);

/** Roles whose new requirements default to the COPS team (CVT and CPT data entry screens). */
const COPS_DEFAULT_ROLE_TYPES = new Set([
  "CVT_TASK",
  "PRE_ISSUANCE_CVT_TASK",
  "CPT_DATA_ENTRY_MR_TASK",
  "CPT_DATA_ENTRY_NMR_TASK",
  "CPT_DE_MR",
  "CPT_DE_NMR",
]);

const resolveDefaultTeam = (roleType: string): "GOPS" | "COPS" | "UW" => {
  const role = roleType.trim().toUpperCase();
  if (
    GOPS_DEFAULT_ROLE_TYPES.has(role) ||
    role.includes("DVT") ||
    role.includes("GROUP_DATA_ENTRY") ||
    role.includes("GRP_DE")
  ) {
    return "GOPS";
  }
  if (
    COPS_DEFAULT_ROLE_TYPES.has(role) ||
    role.includes("CVT") ||
    role.includes("CPT_DATA_ENTRY") ||
    role.includes("CPT_DE")
  ) {
    return "COPS";
  }
  return "UW";
};

const isMedicalRow = (row: RequirementItem): boolean =>
  MEDICAL_CATEGORIES.has(row.category.trim().toLowerCase());

/** Status options from the post-login master data (`misc` list, type `REQT_ST`). */
const readMasterStatusOptions = (): RequirementStatusOption[] =>
  getMasterList("misc", "REQT_ST")
    .filter((entry) => entry.isActive === "Y")
    .map((entry) => ({ label: entry.description, value: entry.code }));

/** Team options from the post-login master data (`requirement_mst`). */
const readMasterTeamOptions = (): RequirementStatusOption[] => {
  const list = getMasterList("requirement_mst", "team");
  const fallbackList = list.length > 0 ? list : getMasterList("requirement_mst");
  return fallbackList
    .filter((entry) => entry.isActive.toUpperCase() !== "N")
    .map((entry) => ({
      label: entry.description || entry.code,
      value: entry.code || entry.description,
    }));
};

const restrictStatusOptionsForGroup = (options: RequirementStatusOption[]): RequirementStatusOption[] =>
  getSessionBusinessType() === "GROUP"
    ? options.filter(
        (option) =>
          GROUP_STATUS_LABELS.has(normalizeRequirementStatus(option.value)) ||
          GROUP_STATUS_LABELS.has(normalizeRequirementStatus(option.label)),
      )
    : options;

/** MMT tasks cannot set a requirement to Reject or Cancelled. */
const MMT_EXCLUDED_STATUS_LABELS = new Set(["Reject", "Cancelled"]);

const restrictStatusOptionsForRole = (
  options: RequirementStatusOption[],
  roleType: string,
): RequirementStatusOption[] =>
  roleType === "MMT_TASK"
    ? options.filter(
        (option) =>
          !MMT_EXCLUDED_STATUS_LABELS.has(normalizeRequirementStatus(option.value)) &&
          !MMT_EXCLUDED_STATUS_LABELS.has(normalizeRequirementStatus(option.label)),
      )
    : options;

const uniqueStatusOptions = (rows: RequirementItem[]): RequirementStatusOption[] =>
  Array.from(new Set(rows.map((row) => row.status).filter(Boolean))).map((value) => ({
    label: value,
    value,
  }));

export function RequirementMgmt({
  requirements,
  showHeader = true,
  title = "Requirement Management",
  headerActions,
  addButton,
  columns: columnConfigs = defaultRequirementColumns,
  rowActions = [],
  actionsColumn: actionsColumnConfig,
  readOnly = false,
  pageSize = 5,
  showPagination = true,
  statusOptions,
  fieldOptions,
  statusOrder = NO_STATUS_ORDER,
  statusVariants = requirementStatusVariants,
  filter,
  initialStatus,
  labels: labelOverrides,
  onSave,
  onDirtyChange,
  applicationKey,
}: Readonly<RequirementMgmtProps>) {
  const labels: RequirementLabels = { ...DEFAULT_LABELS, ...labelOverrides };
  const masterStatusOptions = readMasterStatusOptions();
  const masterTeamOptions = readMasterTeamOptions();
  const filterConfig = resolveFilterConfig(filter, readOnly);

  const {
    rows,
    savedRequirements,
    saving,
    isDirty,
    hasEmptyNewRow,
    addRow,
    updateRow,
    patchRow,
    removeRow,
    save,
  } = useRequirementRows(requirements, onSave);
  const cascade = useRequirementMstCascade(patchRow);
  const [dialogValue, setDialogValue] = useState<{ title: string; value: string } | null>(null);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    if (applicationKey && applicationKey.trim().length > 0) {
      ensureRequirementMstApplicationKey(applicationKey);
    }
  }, [applicationKey]);

  const drsRoleType = getDrsRoleType().trim().toUpperCase();
  const hideMedical = MEDICAL_HIDDEN_ROLE_TYPES.has(drsRoleType);
  const onlyMedical = MEDICAL_ONLY_ROLE_TYPES.has(drsRoleType);
  let visibleRows = rows;
  if (hideMedical) {
    visibleRows = rows.filter((row) => !isMedicalRow(row));
  } else if (onlyMedical) {
    // Unsaved new rows have no category yet, so keep them visible while they are being filled in.
    visibleRows = rows.filter((row) => isNewRequirement(row) || isMedicalRow(row));
  }

  /** Same medical rule as the table rows, applied to the category dropdown of a new requirement. */
  const resolveRowFieldOptions = (row: RequirementItem, key: RequirementColumnKey) => {
    const options = cascade.resolveRowFieldOptions(row, key);
    if (key !== "category" || !options || (!hideMedical && !onlyMedical)) return options;
    return options.filter((option) => MEDICAL_CATEGORIES.has(option.value.trim().toLowerCase()) === onlyMedical);
  };

  const filtering = useRequirementFilters({
    rows: visibleRows,
    filterFields: filterConfig.fields,
    statusOrder,
    pageSize,
    initialStatus,
  });
  const { pagination } = filtering;

  const visibility = resolveVisibility({
    readOnly,
    addButton,
    rowActions,
    hasSave: Boolean(onSave),
    showPagination,
    hasMultiplePages: pagination.hasMultiplePages,
  });

  /** A new row is complete only when every visible dropdown column has a value. */
  const requiredDropdownKeys = columnConfigs
    .map((column) => column.key)
    .filter((key) => DROPDOWN_FIELDS.has(key));
  const hasIncompleteNewRow = rows.some(
    (row) =>
      isNewRequirement(row) &&
      requiredDropdownKeys.some((key) => String(row[key] ?? "").trim() === ""),
  );

  const handleAddRequirement = () => {
    // Profile is prefilled when the member details offer exactly one option.
    const profileOptions = fieldOptions?.profile;
    const singleProfile = profileOptions?.length === 1 ? profileOptions[0].value : undefined;
    // Show the existing blank row instead of adding another one.
    const added = addRow(singleProfile ? { profile: singleProfile } : undefined);
    filtering.clearFilters();
    pagination.resetPage();
    if (!added) return;
    addButton?.onClick?.();

    // Default team by role: GOPS for DVT / Group data entry; COPS for CVT / CPT data entry; UW for GUW / CUW / others.
    const defaultTeam = resolveDefaultTeam(drsRoleType);
    const teamValue =
      masterTeamOptions.find((option) => option.value.toUpperCase() === defaultTeam)?.value ?? defaultTeam;
    void cascade.onCascadeFieldChange(added, "team", teamValue);
  };

  const handleRemoveRow = (id: RequirementItem["id"]) => {
    removeRequirementMstRowSession(String(id));
    removeRow(id);
  };

  const handleValueChange = (row: RequirementItem, key: RequirementColumnKey, value: string) => {
    if (isNewRequirement(row) && CASCADE_FIELD_KEYS.has(key)) {
      void cascade.onCascadeFieldChange(row, key, value);
    } else {
      updateRow(row, key, value);
    }
    if (key === "status") pagination.resetPage();
  };

  const tableColumns = buildTableColumns({
    columnConfigs,
    visibleActions: visibility.rowActions,
    actionsColumnConfig,
    readOnly,
    onRemoveRow: handleRemoveRow,
    cellContext: {
      statusOptions: restrictStatusOptionsForRole(
        restrictStatusOptionsForGroup(
          statusOptions ?? (masterStatusOptions.length > 0 ? masterStatusOptions : uniqueStatusOptions(rows)),
        ),
        drsRoleType,
      ),
      fieldOptions: {
        team: fieldOptions?.team ?? (masterTeamOptions.length > 0 ? masterTeamOptions : undefined),
        ...fieldOptions,
      },
      resolveRowFieldOptions,
      isRowFieldDisabled: (row, key) => {
        if (key === "status") {
          const savedRow = savedRequirements.find((r) => String(r.id) === String(row.id));
          if (!savedRow) return false;
          return isLockedRequirementStatus(savedRow.status);
        }
        return cascade.isRowFieldDisabled(row, key);
      },
      rows,
      labels,
      onValueChange: handleValueChange,
      onOpenDialog: (dialogTitle, value) => setDialogValue({ title: dialogTitle, value }),
    },
  });

  return (
    <Box
      component="section"
      aria-label={typeof title === "string" ? title : undefined}
      sx={{
        border: `1px solid ${colors.borderBrand}`,
        borderRadius: 1.5,
        overflow: "hidden",
        bgcolor: colors.white,
      }}
    >
      {showHeader && (
        <RequirementHeader
          title={title}
          headerActions={headerActions}
          addButton={
            visibility.addButton
              ? {
                  ...visibility.addButton,
                  onClick: handleAddRequirement,
                }
              : undefined
          }
        />
      )}

      <Box sx={{ p: 1, minWidth: 0 }}>
        {filterConfig.showBar && (
          <RequirementFilterBar
            labels={labels}
            showStatusPills={filterConfig.showStatusPills}
            showFilterButton={filterConfig.showFilterButton}
            statusCounts={filtering.statusCounts}
            statusVariants={statusVariants}
            selectedStatuses={filtering.selectedStatuses}
            totalCount={visibleRows.length}
            hasActiveFilters={filtering.hasActiveFilters}
            onToggleStatus={filtering.toggleStatusFilter}
            onClear={filtering.clearFilters}
            onOpenFilter={filtering.openFilterDialog}
          />
        )}

        {pagination.pageItems.length > 0 ? (
          <CustomTable
            columns={tableColumns}
            data={pagination.pageItems}
            getRowId={(row) => row.id}
          />
        ) : (
          <RequirementEmptyState message={labels.emptyMessage} />
        )}

        {visibility.showFooter && (
          <RequirementFooter
            labels={labels}
            showPager={visibility.showPager}
            page={pagination.page}
            pageCount={pagination.pageCount}
            onPageChange={pagination.setPage}
            showSave={visibility.showSave}
            saveDisabled={rows.length === 0 || saving || !isDirty || hasEmptyNewRow || hasIncompleteNewRow}
            saving={saving}
            onSave={save}
          />
        )}
      </Box>

      <RequirementValueDialog value={dialogValue} onClose={() => setDialogValue(null)} />

      {filterConfig.showFilterButton && (
        <RequirementFilterDialog
          open={filtering.filterOpen}
          labels={labels}
          fields={filterConfig.fields}
          activeField={filtering.activeField}
          draftFilters={filtering.draftFilters}
          filterValues={filtering.filterValues}
          onClose={filtering.closeFilterDialog}
          onSelectField={filtering.setActiveField}
          onToggleValue={filtering.toggleDraftValue}
          onClearAll={filtering.clearDraftFilters}
          onApply={filtering.applyDraftFilters}
        />
      )}
    </Box>
  );
}

export default RequirementMgmt;
