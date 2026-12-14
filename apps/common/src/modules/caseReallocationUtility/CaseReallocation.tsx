import React, { useMemo, useRef, useState } from 'react';
import { Alert, Box, Paper, Typography } from '@mui/material';
import {
  Badge,
  CustomButton,
  CustomSelect,
  CustomSnackbar,
  CustomTextField,
  DeleteIcon,
  KeyDownArrowIcon,
  KeyUpArrowIcon,
  TextAlignLeftIcon,
  WalletIcon,
  colors,
} from '@insurance-poc/ui';
import { Header } from '../../components/layout/Header';
import * as XLSX from 'xlsx';
import { getSessionBusinessType, getSessionUser } from '@insurance-poc/utils';
import { useGetMasterDataQuery } from '../../services/masterApi';
import {
  useSaveCaseReallocationMutation,
  type CaseReallocationRecord,
} from '../../services/caseReallocationApi';

/* ─────────────────────── Brand (tokens from @insurance-poc/ui theme) ───── */
const BRAND = {
  maroon: colors.brandRed,
  orange: colors.primary,
  page: colors.background,
};

const ROLE_MASTER_TYPE = 'BULK_REALLOCATION';
const MAX_ENTRIES = Number(import.meta.env.VITE_UTILITY_MAX_UPLOAD);
const TEMPLATE_HEADERS = ['APPLICATION_NUMBER', 'USER_ID'] as const;

interface SubmitStats {
  total: number;
  successful: string[];
  failed: string[];
}

/* ─────────────────────── Card header ───────────────────────────── */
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

const cellText = (v: unknown): string => (v === undefined || v === null ? '' : String(v).trim());

/* Only letters and digits are allowed in the manually entered fields */
const sanitizeAlnum = (value: string): string => value.replace(/[^A-Za-z0-9]/g, '');

const CaseReallocation: React.FC = () => {
  const { data: roleItems = [], isError: isMasterError } = useGetMasterDataQuery({
    type: ROLE_MASTER_TYPE,
    lob: getSessionBusinessType() ?? 'RETAIL',
  });
  const roleOptions = useMemo(
    () => roleItems.map((r) => ({ label: r.name, value: r.value })),
    [roleItems],
  );
  const [saveCaseReallocation, { isLoading: isSubmitting }] = useSaveCaseReallocationMutation();
  const [role, setRole]         = useState<string>('');
  const [applicationNo, setAppNo] = useState<string>('');
  const [userId, setUserId]     = useState<string>('');
  const [records, setRecords]   = useState<CaseReallocationRecord[]>([]);
  const [fileName, setFileName] = useState<string>('');
  const [error, setError]       = useState<string>('');
  const [toast, setToast]       = useState<string>('');
  const [stats, setStats]       = useState<SubmitStats | null>(null);
  const fileInputRef            = useRef<HTMLInputElement>(null);

  const handleReset = (): void => {
    setRole('');
    setAppNo('');
    setUserId('');
    setRecords([]);
    setFileName('');
    setError('');
    setStats(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  /* Manually entered application number + user id are added to the list to be submitted */
  const handleAdd = (): void => {
    if (!applicationNo.trim() || !userId.trim()) {
      setError('Application Number and User Id are mandatory.');
      return;
    }
    if (records.length + 1 > MAX_ENTRIES) {
      setError(`Maximum limit of ${MAX_ENTRIES} records reached.`);
      return;
    }
    setRecords((prev) => [...prev, { applicationNumber: applicationNo.trim(), userId: userId.trim() }]);
    setAppNo('');
    setUserId('');
    setStats(null);
    setError('');
  };

  const handleDownloadTemplate = (): void => {
    const worksheet = XLSX.utils.aoa_to_sheet([[...TEMPLATE_HEADERS]]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Template');
    XLSX.writeFile(workbook, 'Case_Reallocation_Template.xlsx');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isExcel = file.name.endsWith('.xlsx') || file.name.endsWith('.xls');
    if (!isExcel) {
      setError('Please upload only .xls or .xlsx files.');
      setFileName('');
      setRecords([]);
      setStats(null);
      return;
    }

    setError('');
    setFileName(file.name);
    setStats(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const worksheet = workbook.Sheets[workbook.SheetNames[0]];
        const jsonData = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet);

        const extracted: CaseReallocationRecord[] = jsonData.map((row) => ({
          applicationNumber: cellText(row.APPLICATION_NUMBER),
          userId: cellText(row.USER_ID),
        }));

        // Excel row number = index + 2 (row 1 is the header)
        const invalidRows = extracted
          .map((r, idx) => (Object.values(r).some((v) => !v) ? idx + 2 : 0))
          .filter(Boolean);

        if (extracted.length === 0) {
          setError(`No records found in the uploaded file. Please make sure the headers are ${TEMPLATE_HEADERS.join(', ')}.`);
          setRecords([]);
        } else if (extracted.length > MAX_ENTRIES) {
          setError(`Upload Failed, Your file exceeds the maximum limit of ${MAX_ENTRIES} records.`);
          setRecords([]);
        } else if (invalidRows.length > 0) {
          const shown = invalidRows.slice(0, 10).join(', ');
          const more = invalidRows.length > 10 ? ` and ${invalidRows.length - 10} more` : '';
          setError(`All fields are mandatory. Missing value(s) in row(s): ${shown}${more}.`);
          setRecords([]);
        } else {
          setRecords(extracted);
        }
      } catch {
        setError('Error reading Excel file. Please ensure it is not corrupted.');
        setRecords([]);
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const handleSubmit = async (): Promise<void> => {
    // if (!role) {
    //   setError('Role is mandatory.');
    //   return;
    // }
    if (records.length === 0) {
      setError('Please upload a valid template with records.');
      return;
    }

    const item = roleItems.find((r) => r.value === role);

    try {
      const result = await saveCaseReallocation({
        lob: getSessionBusinessType() === 'GROUP' ? 'G' : 'R',
        userName: getSessionUser()?.userId ?? '',
        applicationNumber: records.map((r) => ({
          name: r.applicationNumber,
          value: r.userId,
          description: '',
        })),
        role: {
          name: item?.name ?? '',
          value: item?.value ?? '',
          description: item?.description ?? '',
        },
      }).unwrap();
      const successful = result.results.filter((r) => r.status === 'SUCCESS').map((r) => r.applicationNumber);
      const failed = result.results.filter((r) => r.status !== 'SUCCESS').map((r) => r.applicationNumber);

      setStats({ total: records.length, successful, failed });
      setToast(result.message || `Case reallocation submitted for ${records.length} application(s)!`);
      setRole('');
      setRecords([]);
      setFileName('');
      setError('');
    } catch (err) {
      const e = err as { error?: string; data?: { response?: { message?: string } } };
      setError(e.error ?? e.data?.response?.message ?? 'Unable to submit case reallocation. Please try again.');
    }
  };

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: BRAND.page, position: 'relative' }}>

      {/* ═══ Header ═══ */}
      <Header onBack={() => window.history.back()} />

      {/* ═══ Page body ═══ */}
      <Box sx={{ px: '6px', pt: '8px' }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '10px', pb: '32px' }}>

          {/* ── Upload Card ── */}
          <Paper variant="outlined" sx={paperSx(BRAND.orange)}>
            <CardHeader
              title="Case Reallocation"
              icon={<WalletIcon width={18} height={18} />}
            />
            <Box sx={{ px: '18px', pt: '16px', pb: '20px' }}>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', md: 'repeat(3,1fr)' },
                  columnGap: '24px',
                  rowGap: '20px',
                  alignItems: 'end',
                }}
              >
                <CustomSelect
                  label="* Role"
                  placeholder="Select role"
                  options={roleOptions}
                  error={isMasterError}
                  helperText={isMasterError ? 'Unable to load roles.' : undefined}
                  value={role}
                  onChange={setRole}
                />

                <CustomTextField
                  labelText="Application Number"
                  mandatory
                  fullWidth
                  value={applicationNo}
                  onChange={(e) => setAppNo(sanitizeAlnum(e.target.value))}
                  placeholder="Enter application number"
                />

                <CustomTextField
                  labelText="User Id"
                  mandatory
                  fullWidth
                  value={userId}
                  onChange={(e) => setUserId(sanitizeAlnum(e.target.value))}
                  placeholder="Enter user id"
                />
              </Box>

              <Box sx={{ display: 'flex', gap: '12px', flexWrap: 'wrap', mt: '20px' }}>
                <CustomButton
                  variant="contained"
                  onClick={handleAdd}
                  sx={{ px: 2.5, py: 1 }}
                >
                  Add
                </CustomButton>

                <CustomButton
                  variant="outlined"
                  onClick={handleDownloadTemplate}
                  startIcon={<KeyDownArrowIcon />}
                  sx={{ px: 2.5, py: 1 }}
                >
                  Download Excel Template
                </CustomButton>

                <CustomButton
                  variant="contained"
                  onClick={() => fileInputRef.current?.click()}
                  startIcon={<KeyUpArrowIcon />}
                  sx={{ px: 2.5, py: 1 }}
                >
                  Upload File
                </CustomButton>
                <input
                  ref={fileInputRef}
                  type="file"
                  hidden
                  accept=".xlsx,.xls"
                  onChange={handleFileUpload}
                />

                <CustomButton
                  variant="outlined"
                  onClick={handleReset}
                  startIcon={<DeleteIcon />}
                  sx={{ px: 2.5, py: 1 }}
                >
                  Clear
                </CustomButton>
              </Box>

              <Typography sx={{ mt: '14px', fontSize: 14, color: BRAND.maroon, fontWeight: 700 }}>
                * Allowed extensions are xls and xlsx only. Maximum {MAX_ENTRIES} records.
              </Typography>
              <Typography sx={{ mt: '14px', fontSize: 14, color: BRAND.maroon, fontWeight: 700 }}>
                * Columns: {TEMPLATE_HEADERS.join(', ')} - All are mandatory.
              </Typography>

              {fileName && (
                <Typography sx={{ mt: '12px', fontSize: 14, color: colors.textBody, fontWeight: 600 }}>
                  Uploaded File: {fileName}
                </Typography>
              )}
            </Box>
          </Paper>

          {/* ── Extracted Records & Submit ── */}
          {records.length > 0 && (
            <Paper variant="outlined" sx={paperSx(BRAND.maroon)}>
              <CardHeader
                title="Extracted Applications"
                icon={<TextAlignLeftIcon width={18} height={18} />}
                right={<Badge variant="Pending" label={`${records.length} Application(s)`} />}
              />
              <Box sx={{ px: '18px', py: '16px' }}>
                <Box
                  sx={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '8px',
                    maxHeight: 250,
                    overflowY: 'auto',
                    p: '12px',
                    border: `1px solid ${colors.borderAccent}`,
                    borderRadius: '8px',
                    bgcolor: colors.surfaceTint,
                  }}
                >
                  {records.map((r, idx) => (
                    <Badge
                      key={`${r.applicationNumber}-${idx}`}
                      variant="Pending"
                      label={`${r.applicationNumber} → ${r.userId}`}
                    />
                  ))}
                </Box>

                {error && <Alert severity="error" sx={{ mt: '12px', maxWidth: 600, mx: 'auto' }}>{error}</Alert>}

                <Box sx={{ textAlign: 'center', mt: '24px' }}>
                  <CustomButton
                    type="submit"
                    variant="contained"
                    onClick={handleSubmit}
                    disabled={isSubmitting}
                    sx={{ px: 4, py: 1 }}
                  >
                    {isSubmitting ? 'Submitting...' : 'Submit'}
                  </CustomButton>
                </Box>
              </Box>
            </Paper>
          )}

          {stats && (
            <Paper variant="outlined" sx={paperSx(BRAND.maroon)}>
              <CardHeader
                title="Submission Summary"
                icon={<TextAlignLeftIcon width={18} height={18} />}
              />
              <Box sx={{ px: '18px', py: '16px' }}>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: '20px' }}>
                  <Box sx={{ p: '14px', border: `1px solid ${colors.chipSuccessBorder}`, borderRadius: '8px', bgcolor: colors.chipSuccessBg }}>
                    <Typography sx={{ fontWeight: 700, fontSize: 18, color: colors.chipSuccessText, mb: '10px' }}>
                      Total Successful: {stats.successful.length}
                    </Typography>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '6px', maxHeight: 150, overflowY: 'auto' }}>
                      {stats.successful.length === 0 ? (
                        <Typography sx={{ fontSize: 13, color: colors.textEmpty, fontStyle: 'italic' }}>None</Typography>
                      ) : (
                        stats.successful.map((no, idx) => (
                          <Badge key={`succ-${no}-${idx}`} variant="Accept" label={no} />
                        ))
                      )}
                    </Box>
                  </Box>

                  <Box sx={{ p: '14px', border: `1px solid ${colors.borderAccent}`, borderRadius: '8px', bgcolor: colors.dangerSurface }}>
                    <Typography sx={{ fontWeight: 700, fontSize: 18, color: colors.danger, mb: '10px' }}>
                      Total Failed: {stats.failed.length}
                    </Typography>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '6px', maxHeight: 150, overflowY: 'auto' }}>
                      {stats.failed.length === 0 ? (
                        <Typography sx={{ fontSize: 13, color: colors.textEmpty, fontStyle: 'italic' }}>None</Typography>
                      ) : (
                        stats.failed.map((no, idx) => (
                          <Badge key={`fail-${no}-${idx}`} variant="Reject" label={no} />
                        ))
                      )}
                    </Box>
                  </Box>
                </Box>
              </Box>
            </Paper>
          )}

          {error && !records.length && (
            <Alert severity="error" sx={{ mt: '12px', maxWidth: 600, mx: 'auto' }}>{error}</Alert>
          )}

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

export default CaseReallocation;
