import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  IconButton,
  InputAdornment,
  Paper,
  TablePagination,
  Typography,
} from '@mui/material';
import {
  Badge,
  CustomButton,
  CustomCheckbox,
  CustomSnackbar,
  CustomTable,
  CustomTextField,
  DeleteIcon,
  SearchIcon,
  TextAlignLeftIcon,
  WalletIcon,
  colors,
  type BadgeVariant,
  type Column,
} from '@insurance-poc/ui';
import { getSessionBusinessType, getSessionUser } from '@insurance-poc/utils';
import {
  useGetPaymentPendingMutation,
  useSaveCaseMovementMutation,
  type PaymentCellValue as CellValue,
  type PaymentColumnType as ColumnType,
  type PaymentPendingResponse as PaymentsResponse,
  type PaymentRow,
} from '../../services/caseMovementApi';

/* ─────────────────────── Brand (tokens from @insurance-poc/ui theme) ───── */
const BRAND = {
  maroon: colors.brandRed,
  orange: colors.primary,
  peach: colors.highlight,
  page: colors.background,
};

/* ─────────────────────── Types / data ─────────────────────────────────── */
/* The grid is fully described by the API response: columns, id/status fields and rows. */

/* Table row = payment row + a synthetic key for the checkbox column */
type TableRowData = PaymentRow & { select: string };

const EMPTY_RESPONSE: PaymentsResponse = {
  message: '', idField: '', statusField: '', pendingStatus: '', doneStatus: '', columns: [], data: [],
};

const getLob = (): string => (getSessionBusinessType() === 'GROUP' ? 'G' : 'R');

const formatAmount = (n: number): string => `₹ ${n.toLocaleString('en-IN')}`;

/* ─────────────────────── Card header (static) ─────────────────────────── */
interface CHProps { title: string; icon: React.ReactNode; right?: React.ReactNode }
const CardHeader: React.FC<CHProps> = ({ title, icon, right }) => (
  <Box
    sx={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      px: '18px', py: '11px', borderBottom: `2px solid ${BRAND.orange}`,
    }}
  >
    <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
      <Box component="span" sx={{ display: 'flex', color: BRAND.maroon }}>{icon}</Box>
      <Typography sx={{ fontWeight: 700, fontSize: 15, color: BRAND.maroon }}>{title}</Typography>
    </Box>
    {right}
  </Box>
);

const paperSx = (accent: string) => ({
  bgcolor: colors.white,
  borderColor: colors.borderAccent,
  borderLeft: `5px solid ${accent}`,
  borderRadius: '18px',
  overflow: 'hidden',
});

/* ═══════════════════════ Main component ════════════════════════════════ */
/* Only letters and digits are allowed in the Application Number search */
const sanitizeAppNos = (value: string): string => value.replace(/[^A-Za-z0-9]/g, '');

/* The service filters by application number; only pending cases are actionable here */
const onlyPending = (source: PaymentRow[], cfg: PaymentsResponse): PaymentRow[] =>
  source.filter((c) => c[cfg.statusField] === cfg.pendingStatus);

const AdminCaseMovementUtility: React.FC = () => {
  const [saveCaseMovement, { isLoading: isSubmitting }] = useSaveCaseMovementMutation();
  const [fetchPaymentPending, { isLoading: isSearching }] = useGetPaymentPendingMutation();
  const [config, setConfig]       = useState<PaymentsResponse>(EMPTY_RESPONSE);
  const [applicationNo, setAppNo] = useState<string>('');
  const [remarks, setRemarks]     = useState<string>('');
  const [results, setResults]     = useState<PaymentRow[] | null>(null);
  const [selected, setSelected]   = useState<Set<string>>(new Set());
  const [page, setPage]           = useState<number>(0);
  const [rowsPerPage, setRows]    = useState<number>(5);
  const [error, setError]         = useState<string>('');
  const [toast, setToast]         = useState<string>('');

  /* Empty application number → service returns all available records */
  const loadPayments = async (appNo: string): Promise<void> => {
    try {
      const res = await fetchPaymentPending({ lob: getLob(), applicationNumber: appNo.trim() }).unwrap();
      setConfig(res);
      setResults(onlyPending(res.data, res));
      setSelected(new Set());
      setPage(0);
      setError('');
    } catch (err) {
      const apiErr = err as { error?: string; data?: { response?: { message?: string } } };
      setError(apiErr.error ?? apiErr.data?.response?.message ?? 'Unable to load payment cases.');
    }
  };

  useEffect(() => {
    void loadPayments('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { idField, statusField, pendingStatus, doneStatus } = config;

  const handleSearch = (): void => {
    void loadPayments(applicationNo);
  };

  const handleReset = (): void => {
    setAppNo('');
    setRemarks('');
    setResults(null);
    setSelected(new Set());
    setPage(0);
    setError('');
  };

  const pageRows = useMemo<PaymentRow[]>(
    () => (results ?? []).slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage),
    [results, page, rowsPerPage],
  );

  /* "Select all" applies to the rows on the current page */
  const selectable = pageRows.filter((r) => r[statusField] === pendingStatus);
  const allChecked  = selectable.length > 0 && selectable.every((r) => selected.has(String(r[idField])));
  const someChecked = selectable.some((r) => selected.has(String(r[idField])));

  const toggleRow = (id: string): void => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleAll = (): void => {
    setSelected((prev) => {
      const next = new Set(prev);
      selectable.forEach((r) => {
        const id = String(r[idField]);
        if (allChecked) next.delete(id); else next.add(id);
      });
      return next;
    });
  };

  const handleUpdate = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    if (selected.size === 0) { setError('Select at least one case to update.'); return; }
    if (!remarks.trim()) { setError('Remarks are mandatory.'); return; }

    try {
      const result = await saveCaseMovement({
        applicationNumber: Array.from(selected),
        lob: getLob(),
        remarks: remarks.trim(),
        userName: getSessionUser()?.username ?? '',
      }).unwrap();

      const succeeded = new Set(result.results.filter((r) => r.status === 'SUCCESS').map((r) => r.applicationNumber));
      const failed = result.results.filter((r) => r.status !== 'SUCCESS').map((r) => r.applicationNumber);

      // Only cases the service confirmed are marked Done; failed ones stay pending and selected
      const markDone = (c: PaymentRow): PaymentRow =>
        succeeded.has(String(c[idField])) ? { ...c, [statusField]: doneStatus } : c;

      setResults((results ?? []).map(markDone));
      setSelected(new Set(failed));
      if (failed.length === 0) {
        setRemarks('');
        setError('');
        setToast(result.message || `Payment marked as Done for ${succeeded.size} case(s).`);
      } else {
        setError(`Update failed for ${failed.length} case(s): ${failed.join(', ')}.`);
        if (succeeded.size > 0) setToast(`Payment marked as Done for ${succeeded.size} case(s).`);
      }
    } catch (err) {
      const apiErr = err as { error?: string; data?: { response?: { message?: string } } };
      setError(apiErr.error ?? apiErr.data?.response?.message ?? 'Unable to submit case movement. Please try again.');
    }
  };


  const tableRows = useMemo<TableRowData[]>(
    () => pageRows.map((r) => ({ ...r, select: String(r[idField]) })),
    [pageRows, idField],
  );

  const renderCell = (type: ColumnType | undefined, v: CellValue): React.ReactNode => {
    if (type === 'currency') return formatAmount(Number(v));
    if (type === 'status') {
      const variant: BadgeVariant = v === doneStatus ? 'Accept' : 'Pending';
      return <Badge variant={variant} label={String(v)} />;
    }
    return v;
  };

  const columns: Column<TableRowData>[] = [
    {
      key: 'select',
      width: '48px',
      headerRender: () => (
        <CustomCheckbox
          checked={allChecked}
          indeterminate={someChecked && !allChecked}
          disabled={selectable.length === 0}
          onChange={toggleAll}
          inputProps={{ 'aria-label': 'Select all cases' }}
        />
      ),
      render: (_v, row) => (
        <CustomCheckbox
          checked={selected.has(row.select)}
          disabled={row[statusField] !== pendingStatus}
          onChange={() => toggleRow(row.select)}
          inputProps={{ 'aria-label': `Select case ${row.select}` }}
        />
      ),
    },
    ...config.columns.map((col): Column<TableRowData> => ({
      key: col.key,
      header: col.header,
      width: col.width,
      render: (v) => renderCell(col.type, v as CellValue),
    })),
  ];

  /* ── render ── */
  return (
    <Box sx={{ minHeight: '100vh', bgcolor: BRAND.page, position: 'relative' }}>

      {/* ═══ Header ═══ */}
      {/* <Header onBack={() => window.history.back()} /> */}

      {/* ═══ Page body ═══ */}
      <Box sx={{ px: '6px', pt: '8px' }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '10px', pb: '32px' }}>

          {/* ── Search Panel ── */}
          <Paper variant="outlined" sx={paperSx(BRAND.orange)}>
            <CardHeader
              title="Admin Case Movement Utility — Search"
              icon={<TextAlignLeftIcon width={18} height={18} />}
            />
            <Box sx={{ px: '16px', pt: '12px', pb: '14px' }}>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3,1fr)' }, columnGap: '15px', rowGap: '12px', alignItems: 'end' }}>
                <CustomTextField
                  labelText="Application Number"
                  value={applicationNo}
                  onChange={(e) => setAppNo(sanitizeAppNos(e.target.value))}
                  placeholder="e.g. APP7781001"
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleSearch(); } }}
                  fullWidth
                  slotProps={{
                    input: {
                      endAdornment: (
                        <InputAdornment position="end">
                          <IconButton aria-label="Search" onClick={handleSearch} edge="end" size="small">
                            <SearchIcon width={28} height={20} />
                          </IconButton>
                        </InputAdornment>
                      ),
                    },
                  }}
                />

                <Box sx={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <CustomButton variant="contained" onClick={handleSearch} disabled={isSearching} sx={{ px: 3, py: 0.75 }}>
                    Search
                  </CustomButton>
                  <CustomButton
                    variant="outlined"
                    onClick={handleReset}
                    startIcon={<DeleteIcon />}
                    sx={{ px: 3, py: 0.75 }}
                  >
                    Clear
                  </CustomButton>
                </Box>
              </Box>
            </Box>
          </Paper>

          {/* ── Result Grid + Update action ── */}
          <Paper component="form" onSubmit={handleUpdate} variant="outlined" sx={paperSx(BRAND.maroon)}>
            <CardHeader
              title="Payment Status"
              icon={<WalletIcon width={18} height={18} />}
              right={
                <Badge
                  variant="Pending"
                  label={`${selected.size} selected`}
                  sx={{ bgcolor: BRAND.peach, color: BRAND.maroon, border: `1px solid ${BRAND.orange}` }}
                />
              }
            />
            <Box sx={{ px: '18px', py: '14px', overflowX: 'auto' }}>
              {results === null ? (
                <Box
                  sx={{
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    py: '30px', border: `1.5px dashed ${colors.borderPhoto}`, borderRadius: '10px', color: colors.textEmpty,
                  }}
                >
                  <Typography sx={{ fontSize: 13 }}>Click Search to view pending payment cases</Typography>
                </Box>
              ) : results.length === 0 ? (
                <Box
                  sx={{
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    py: '30px', border: `1.5px dashed ${colors.borderPhoto}`, borderRadius: '10px', color: colors.textEmpty,
                  }}
                >
                  <Typography sx={{ fontSize: 13 }}>No pending payment cases found</Typography>
                </Box>
              ) : (
                <>
                  <CustomTable<TableRowData>
                    columns={columns}
                    data={tableRows}
                    getRowId={(row) => row.select}
                  />
                  <TablePagination
                    component="div"
                    count={results.length}
                    page={page}
                    onPageChange={(_e, p) => setPage(p)}
                    rowsPerPage={rowsPerPage}
                    onRowsPerPageChange={(e) => { setRows(parseInt(e.target.value, 10)); setPage(0); }}
                    rowsPerPageOptions={[5, 10, 25, 50]}
                    labelRowsPerPage="Rows per page"
                    sx={{ '& .MuiTablePagination-toolbar': { color: colors.textNeutral } }}
                  />
                </>
              )}
            </Box>

            {/* Remarks and Action Button separated from scrollable grid for perfect alignment */}
            <Box sx={{ px: '18px', pb: '24px' }}>
              <Box sx={{ mt: '24px', maxWidth: 600, mx: 'auto', textAlign: 'left' }}>
                <CustomTextField
                  labelText="Remarks"
                  mandatory
                  fullWidth
                  required
                  multiline
                  rows={3}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Enter remarks here"
                  sx={{
                    '& .MuiOutlinedInput-root.MuiInputBase-multiline': {
                      height: 'auto',
                      minHeight: 80,
                      p: '12px 14px',
                    },
                  }}
                />
              </Box>

              {error && <Alert severity="error" sx={{ mt: '12px', maxWidth: 600, mx: 'auto' }}>{error}</Alert>}

              <Box sx={{ textAlign: 'center', mt: '20px' }}>
                <CustomButton type="submit" variant="contained" disabled={selected.size === 0 || isSubmitting} sx={{ px: 4, py: 1 }}>
                  {isSubmitting ? 'Submitting...' : 'Submit'}
                </CustomButton>
              </Box>
            </Box>
          </Paper>
        </Box>
      </Box>

      <CustomSnackbar
        open={toast !== ''}
        message={toast}
        onClose={() => setToast('')}
      />
    </Box>
  );
};

export default AdminCaseMovementUtility;
