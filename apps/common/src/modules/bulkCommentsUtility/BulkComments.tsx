import React, { useMemo, useRef, useState } from 'react';
import { Alert, Box, Paper, Typography } from '@mui/material';
import {
  Badge,
  CustomButton,
  CustomSelect,
  CustomSnackbar,
  DeleteIcon,
  KeyDownArrowIcon,
  KeyUpArrowIcon,
  NoteIcon,
  TextAlignLeftIcon,
  colors,
} from '@insurance-poc/ui';
import * as XLSX from 'xlsx';
import { getSessionBusinessType, getSessionUser } from '@insurance-poc/utils';
import { useGetMasterDataQuery } from '../../services/masterApi';
import { useSaveBulkCommentsMutation } from '../../services/bulkCommentsApi';
/* ─────────────────────── Brand (tokens from @insurance-poc/ui theme) ───── */
const BRAND = {
  maroon: colors.brandRed,
  orange: colors.primary,
  page: colors.background,
};
const COMMENT_MASTER_TYPE = 'SP_COMMENT';
const TEMPLATE_HEADERS = [
  'APPLICATION_NUMBER',
  'ROLE'
] as const;

interface AppEntry {
  applicationNumber: string;
  role: string;
}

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
const MAX_ENTRIES = import.meta.env.VITE_UTILITY_MAX_UPLOAD;
const paperSx = (accent: string) => ({
  bgcolor: colors.white,
  borderColor: colors.borderAccent,
  borderLeft: `5px solid ${accent}`,
  borderRadius: '18px',
  overflow: 'hidden',
});
const BulkComments: React.FC = () => {
  const { data: commentTypes = [], isError: isMasterError } = useGetMasterDataQuery({
    type: COMMENT_MASTER_TYPE,
    lob: getSessionBusinessType() ?? 'RETAIL',
  });
  const commentOptions = useMemo(
    () => commentTypes.map((t) => ({ label: t.name, value: t.value })),
    [commentTypes],
  );
  const [saveBulkComments, { isLoading: isSubmitting }] = useSaveBulkCommentsMutation();
  const [commentType, setCommentType] = useState<string>('');
  const [appNumbers, setAppNumbers]   = useState<AppEntry[]>([]);
  const [fileName, setFileName]       = useState<string>('');
  const [error, setError]             = useState<string>('');
  const [toast, setToast]             = useState<string>('');
  const [stats, setStats]             = useState<SubmitStats | null>(null);
  const fileInputRef                  = useRef<HTMLInputElement>(null);

  const handleReset = (): void => {
    setCommentType('');
    setAppNumbers([]);
    setFileName('');
    setError('');
    setStats(null);
  };
//Added temp code start


//Added temp code end
  const handleDownloadTemplate = (): void => {
    const worksheet = XLSX.utils.aoa_to_sheet([[...TEMPLATE_HEADERS]]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Template');
    XLSX.writeFile(workbook, 'Bulk_Comments_Template.xlsx');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    const isExcel = file.name.endsWith('.xlsx') || file.name.endsWith('.xls');
    if (!isExcel) {
      setError('Please upload only .xls or .xlsx files.');
      setFileName('');
      setAppNumbers([]);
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
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const jsonData = XLSX.utils.sheet_to_json<any>(worksheet);

        const extracted: AppEntry[] = jsonData.map((row) => {
          const val = row.APPLICATION_NUMBER || row.APPLICATION_NO || row.applicationNumber || row.ApplicationNo;
          const role = row.Role || row.role || row.ROLE;
          return {
            applicationNumber: val ? String(val).trim() : '',
            role: role ? String(role).trim() : '',
          };
        });

        // Excel row number = index + 2 (row 1 is the header)
        const invalidRows = extracted
          .map((entry, idx) => (!entry.applicationNumber || !entry.role ? idx + 2 : 0))
          .filter(Boolean);

        if (extracted.length === 0) {
          setError('No application numbers found in the uploaded file. Please make sure the headers are "APPLICATION_NUMBER" and "ROLE".');
          setAppNumbers([]);
        } else if (invalidRows.length > 0) {
          const shown = invalidRows.slice(0, 10).join(', ');
          const more = invalidRows.length > 10 ? ` and ${invalidRows.length - 10} more` : '';
          setError(`Application Number and Role are mandatory. Missing value(s) in row(s): ${shown}${more}.`);
          setAppNumbers([]);
        } else if(extracted.length > MAX_ENTRIES ){
          setError('Upload Failed, Your file exceeds the maximum limit of ${MAX_ENTRIES}.');
          setAppNumbers([]);
        }
          else {
          setAppNumbers(extracted);
        }
      } catch (err) {
        setError('Error reading Excel file. Please ensure it is not corrupted.');
        setAppNumbers([]);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleSubmit = async (): Promise<void> => {
    if (!commentType) {
      setError('Comment Type is mandatory.');
      return;
    }
    if (appNumbers.length === 0) {
      setError('Please upload a valid template with application numbers.');
      return;
    }

    const selectedComment = commentTypes.find((c) => c.value === commentType);

    // Excel extract -> MS request: name = application number, value = role
    const request = {
      applicationNumber: appNumbers.map((e) => ({
        name: e.applicationNumber,
        value: e.role,
        description: '',
      })),
      lob: getSessionBusinessType() === 'GROUP' ? 'G' : 'R',
      userName: getSessionUser()?.username ?? '',
      comments: {
        name: selectedComment?.name ?? '',
        value: selectedComment?.description ?? '',
        description: '',
      },
    };

    try {
      const result = await saveBulkComments(request).unwrap();
      const successful = result.results.filter((r) => r.status === 'SUCCESS').map((r) => r.applicationNumber);
      const failed = result.results.filter((r) => r.status !== 'SUCCESS').map((r) => r.applicationNumber);

      setStats({ total: appNumbers.length, successful, failed });
      setToast(result.message || `Bulk comments submitted for ${appNumbers.length} application(s)!`);
      setCommentType('');
      setAppNumbers([]);
      setFileName('');
      setError('');
    } catch (err) {
      const e = err as { error?: string; data?: { response?: { message?: string } } };
      setError(e.error ?? e.data?.response?.message ?? 'Unable to submit bulk comments. Please try again.');
    }
  };


  return (
    <Box sx={{ minHeight: '100vh', bgcolor: BRAND.page, position: 'relative' }}>

   

      {/* ═══ Page body ═══ */}
      <Box sx={{ px: '6px', pt: '8px' }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '10px', pb: '32px' }}>

          {/* ── Bulk Comments Configuration Card ── */}
          <Paper variant="outlined" sx={paperSx(BRAND.orange)}>
            <CardHeader
              title="Bulk Comments Utility"
              icon={<NoteIcon width={18} height={18} />}
            />
            <Box sx={{ px: '18px', pt: '16px', pb: '20px' }}>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', md: 'minmax(260px, 360px) 1fr' },
                  columnGap: '24px',
                  rowGap: '20px',
                  alignItems: 'end',
                }}
              >
                <CustomSelect
                  label="* Comment Type"
                  placeholder="Select comment type"
                  options={commentOptions}
                  error={isMasterError}
                  helperText={isMasterError ? 'Unable to load comment types.' : undefined}
                  value={commentType}
                  onChange={setCommentType}
                />

                {/* Actions Area for Download & Upload */}
                <Box sx={{ display: 'flex', gap: '12px', flexWrap: { xs: 'wrap', md: 'nowrap' }, '& .MuiButton-root': { whiteSpace: 'nowrap', flexShrink: 0 } }}>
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
              </Box>

              <Typography sx={{ mt: '14px', fontSize: 14, color: BRAND.maroon, fontWeight: 700 }}>
                * Allowed extensions are xls and xlsx only. Maximum {MAX_ENTRIES} records
               
              </Typography>
              <Typography sx={{ mt: '14px', fontSize: 14, color: BRAND.maroon, fontWeight: 700 }}>
                
                * Columns: {TEMPLATE_HEADERS.join(', ')} — Both are mandatory.
              </Typography>

              {fileName && (
                <Typography sx={{ mt: '12px', fontSize: 14, color: colors.textBody, fontWeight: 600 }}>
                  Uploaded File: {fileName}
                </Typography>
              )}
            </Box>
          </Paper>

          {/* ── Extracted Application Numbers & Submit ── */}
          {appNumbers.length > 0 && (
            <Paper variant="outlined" sx={paperSx(BRAND.maroon)}>
              <CardHeader
                title="Extracted Applications"
                icon={<TextAlignLeftIcon width={18} height={18} />}
                right={<Badge variant="Pending" label={`${appNumbers.length} Application(s)`} />}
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
                  {appNumbers.map((entry, idx) => (
                    <Badge
                      key={`${entry.applicationNumber}-${idx}`}
                      variant="Pending"
                      label={entry.role ? `${entry.applicationNumber} (${entry.role})` : entry.applicationNumber}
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
                  {/* Successful Section */}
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

                  {/* Failed Section */}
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

          {error && !appNumbers.length && (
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

export default BulkComments;