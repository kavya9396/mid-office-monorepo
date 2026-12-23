import { useMemo, useState } from "react";
import { usePagination } from "./usePagination";
import { isNewRequirement } from "./useRequirementRows";
import { normalizeRequirementStatus } from "./requirementStatusData";
import type {
  Filters,
  RequirementColumnKey,
  RequirementFilterField,
  RequirementItem,
} from "./types";

type Options = {
  rows: RequirementItem[];
  filterFields: RequirementFilterField[];
  statusOrder: string[];
  pageSize: number;
  initialStatus?: string;
};

const statusRank = (order: string[], status: string) => {
  if (!status) return -1;
  const normalized = normalizeRequirementStatus(status) || status;
  const index = order.findIndex((item) => item.toUpperCase() === normalized.toUpperCase());
  return index === -1 ? order.length : index;
};

const matchesFilters = (row: RequirementItem, filters: Filters) => {
  if (isNewRequirement(row)) return true;
  return (Object.keys(filters) as RequirementColumnKey[]).every((field) => {
    const selected = filters[field] ?? [];
    if (selected.length === 0) return true;
    const current = (row[field] ?? "").trim().toUpperCase();
    return selected.some((value) => value.toUpperCase() === current);
  });
};

const countStatuses = (rows: RequirementItem[], order: string[]) => {
  const counts = new Map<string, number>();

  rows.forEach((row) => {
    const raw = (row.status ?? "").trim();
    if (!raw) return;
    const normalized = normalizeRequirementStatus(raw) || raw;
    const matchedKey = Array.from(counts.keys()).find(
      (k) => k.toUpperCase() === normalized.toUpperCase() || k.toUpperCase() === raw.toUpperCase(),
    );
    const key = matchedKey ?? normalized;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });

  return Array.from(counts.entries())
    .filter(([, count]) => count > 0)
    .sort(
      ([a], [b]) => statusRank(order, a) - statusRank(order, b) || a.localeCompare(b),
    );
};

const collectFilterValues = (rows: RequirementItem[], fields: RequirementFilterField[]) => {
  const values: Filters = {};
  fields.forEach(({ field }) => {
    values[field] = Array.from(new Set(rows.map((row) => row[field].trim()).filter(Boolean))).sort(
      (a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }),
    );
  });
  return values;
};

const toggleValue = (selected: string[], value: string) =>
  selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value];

/** Filtering, status counts and paging of the requirement rows. */
export function useRequirementFilters({
  rows,
  filterFields,
  statusOrder,
  pageSize,
  initialStatus,
}: Options) {
  const [filters, setFilters] = useState<Filters>(() =>
    initialStatus ? { status: [initialStatus] } : {},
  );
  const [draftFilters, setDraftFilters] = useState<Filters>({});
  const [filterOpen, setFilterOpen] = useState(false);
  const [activeField, setActiveField] = useState<RequirementColumnKey | undefined>(
    filterFields[0]?.field,
  );

  const statusCounts = useMemo(() => countStatuses(rows, statusOrder), [rows, statusOrder]);

  const filteredRows = useMemo(
    () =>
      rows
        .map((row, index) => ({ row, index }))
        .filter(({ row }) => matchesFilters(row, filters))
        .sort((a, b) => {
          const aNew = isNewRequirement(a.row) ? 0 : 1;
          const bNew = isNewRequirement(b.row) ? 0 : 1;
          if (aNew !== bNew) return aNew - bNew;
          return (
            statusRank(statusOrder, a.row.status) - statusRank(statusOrder, b.row.status) ||
            a.index - b.index
          );
        })
        .map(({ row }) => row),
    [rows, filters, statusOrder],
  );

  const pagination = usePagination(filteredRows, pageSize);

  const filterValues = useMemo(() => collectFilterValues(rows, filterFields), [rows, filterFields]);

  const applyFilters = (next: Filters) => {
    setFilters(next);
    pagination.resetPage();
  };

  const toggleStatusFilter = (status: string) => {
    if (status.trim().toUpperCase() === "ALL") {
      applyFilters({ ...filters, status: [] });
      return;
    }
    const isSelected = (filters.status ?? []).some(
      (s) => s.toUpperCase() === status.toUpperCase(),
    );
    applyFilters({ ...filters, status: isSelected ? [] : [status] });
  };

  const openFilterDialog = () => {
    setDraftFilters({ ...filters });
    setFilterOpen(true);
  };

  const toggleDraftValue = (field: RequirementColumnKey, value: string) =>
    setDraftFilters((current) => ({ ...current, [field]: toggleValue(current[field] ?? [], value) }));

  const applyDraftFilters = () => {
    applyFilters({ ...draftFilters });
    setFilterOpen(false);
  };

  return {
    filters,
    draftFilters,
    filterOpen,
    activeField,
    statusCounts,
    filterValues,
    pagination,
    selectedStatuses: filters.status ?? [],
    hasActiveFilters: Object.values(filters).some((values) => (values?.length ?? 0) > 0),
    setActiveField,
    toggleStatusFilter,
    toggleDraftValue,
    openFilterDialog,
    closeFilterDialog: () => setFilterOpen(false),
    clearFilters: () => applyFilters({}),
    clearDraftFilters: () => setDraftFilters({}),
    applyDraftFilters,
  };
}
