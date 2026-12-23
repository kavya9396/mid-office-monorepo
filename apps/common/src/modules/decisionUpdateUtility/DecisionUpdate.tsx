import React, { useRef, useState } from 'react';
import {
  Alert, Box, Paper, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Typography,
} from '@mui/material';
import {
  Badge,
  CustomButton,
  CustomSnackbar,
  DeleteIcon,
  KeyDownArrowIcon,
  KeyUpArrowIcon,
  NoteIcon,
  TextAlignLeftIcon,
  colors,
} from '@insurance-poc/ui';
import { getSessionBusinessType, getSessionUser } from '@insurance-poc/utils';
import * as XLSX from 'xlsx';
import { useSaveDecisionUpdateMutation } from '../../services/decisionUpdateApi';

/* ─────────────────────── Brand (tokens from @insurance-poc/ui theme) ───── */
const BRAND = {
  maroon: colors.brandRed,
  orange: colors.primary,
  page: colors.background,
};

/* ─────────────────────── Template definition ───────────────────────────── */
const TEMPLATE_HEADERS = [
  'APPLICATION_NUMBER',
  'USER_ID',
  'COMMENTS',
  'UW_DECISION',
  'DECISION_TYPE',
  'REASON_REMARKS',
] as const;

type TemplateHeader = (typeof TEMPLATE_HEADERS)[number];

const MAX_ENTRIES = Number(import.meta.env.VITE_UTILITY_MAX_UPLOAD) || 5000;

interface DecisionRow {
  APPLICATION_NUMBER: string;
  USER_ID: string;
  COMMENTS: string;
  UW_DECISION: string;
  DECISION_TYPE: string;
  REASON_REMARKS: string;
}

const normalizeHeader = (h: string): string =>
  h.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '');

interface ParseResult {
  rows: DecisionRow[];
  invalid: string[]; // human readable description of rows with missing mandatory values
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

const paperSx = (accent: string) => ({
  bgcolor: colors.white,
  borderColor: colors.borderAccent,
  borderLeft: `5px solid ${accent}`,
  borderRadius: '18px',
  overflow: 'hidden',
});

const DecisionUpdate: React.FC = () => {
  const [saveDecisionUpdate, { isLoading: isSubmitting }] = useSaveDecisionUpdateMutation();
  const [rows, setRows]         = useState<DecisionRow[]>([]);
  const [invalid, setInvalid]   = useState<string[]>([]);
  const [fileName, setFileName] = useState<string>('');
  const [error, setError]       = useState<string>('');
  const [toast, setToast]       = useState<string>('');
  const [stats, setStats]       = useState<SubmitStats | null>(null);
  const fileInputRef            = useRef<HTMLInputElement>(null);

  const clearParsed = (): void => {
    setRows([]);
    setInvalid([]);
  };

  const handleReset = (): void => {
    clearParsed();
    setFileName('');
    setError('');
    setStats(null);
  };

  const handleDownloadTemplate = (): void => {
    const worksheet = XLSX.utils.aoa_to_sheet([[...TEMPLATE_HEADERS]]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Template');
    XLSX.writeFile(workbook, 'Decision_Update_Template.xlsx');
  };

  const parseSheet = (raw: Record<string, unknown>[]): ParseResult => {
    const rowsOut: DecisionRow[] = [];
    const invalidOut: string[] = [];

    raw.forEach((rawRow, idx) => {
      const row = {} as Record<TemplateHeader, string>;
      Object.entries(rawRow).forEach(([k, v]) => {
        row[normalizeHeader(k) as TemplateHeader] = v === undefined || v === null ? '' : String(v).trim();
      });

      const missing = TEMPLATE_HEADERS.filter((h) => !row[h]);
      const excelRow = idx + 2; // header is row 1

      if (missing.length > 0) {
        invalidOut.push(`Row ${excelRow}: missing ${missing.join(', ')}`);
        return;
      }

      rowsOut.push({
        APPLICATION_NUMBER: row.APPLICATION_NUMBER,
        USER_ID: row.USER_ID,
        COMMENTS: row.COMMENTS,
        UW_DECISION: row.UW_DECISION,
        DECISION_TYPE: row.DECISION_TYPE,
        REASON_REMARKS: row.REASON_REMARKS,
      });
    });

    return { rows: rowsOut, invalid: invalidOut };
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    // allow re-selecting the same file
    e.target.value = '';
    if (!file) return;

    const isExcel = file.name.endsWith('.xlsx') || file.name.endsWith('.xls');
    if (!isExcel) {
      setError('Please upload only .xls or .xlsx files.');
      setFileName('');
      clearParsed();
      setStats(null);
      return;
    }

    setError('');
    setFileName(file.name);
    setStats(null);
    clearParsed();

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const worksheet = workbook.Sheets[workbook.SheetNames[0]];
        const jsonData = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, { defval: '' });

        if (jsonData.length === 0) {
          setError('The uploaded file has no data rows.');
          return;
        }

        if (jsonData.length > MAX_ENTRIES) {
          setError(`Upload Failed, Your file exceeds the maximum limit of ${MAX_ENTRIES.toLocaleString('en-IN')} entries.`);
          return;
        }

        const presentHeaders = Object.keys(jsonData[0]).map(normalizeHeader);
        const missingHeaders = TEMPLATE_HEADERS.filter((h) => !presentHeaders.includes(h));
        if (missingHeaders.length > 0) {
          setError(`Missing column(s) in uploaded file: ${missingHeaders.join(', ')}. Please use the downloaded template.`);
          return;
        }

        const result = parseSheet(jsonData);
        setRows(result.rows);
        setInvalid(result.invalid);

        if (result.rows.length === 0 && result.invalid.length === 0) {
          setError('No valid entries found in the uploaded file.');
        }
      } catch (err) {
        setError('Error reading Excel file. Please ensure it is not corrupted.');
        clearParsed();
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleSubmit = async (): Promise<void> => {
    if (rows.length === 0) {
      setError('Please upload a valid template with entries.');
      return;
    }

    // Excel extract -> MS request
    const request = {
      lob: getSessionBusinessType() === 'GROUP' ? 'G' : 'R',
      userName: getSessionUser()?.username ?? '',
      data: rows.map((r) => ({
        applicationNumber: r.APPLICATION_NUMBER,
        userId: r.USER_ID,
        comments: r.COMMENTS,
        uwDecision: r.UW_DECISION,
        decisionType: r.DECISION_TYPE,
        reasonRemarks: r.REASON_REMARKS,
      })),
    };

    try {
      const result = await saveDecisionUpdate(request).unwrap();

      const label = (r: DecisionRow): string => `${r.APPLICATION_NUMBER} / ${r.UW_DECISION}`;
      const positional = result.results.length === rows.length;
      const successful: string[] = [];
      const failed: string[] = [];
      result.results.forEach((res, idx) => {
        const text = positional ? label(rows[idx]) : res.applicationNumber;
        (res.status === 'SUCCESS' ? successful : failed).push(text);
      });

      setStats({ total: rows.length, successful, failed });
      setToast(result.message || `Decision update submitted for ${rows.length} entr${rows.length === 1 ? 'y' : 'ies'}!`);
      clearParsed();
      setFileName('');
      setError('');
    } catch (err) {
      const apiErr = err as { error?: string; data?: { response?: { message?: string } } };
      setError(apiErr.error ?? apiErr.data?.response?.message ?? 'Unable to submit decision update. Please try again.');
    }
  };

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: BRAND.page, position: 'relative' }}>

      {/* ═══ Page body ═══ */}
      <Box sx={{ px: '6px', pt: '8px' }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '10px', pb: '32px' }}>

          {/* ── Decision Update Card ── */}
          <Paper variant="outlined" sx={paperSx(BRAND.orange)}>
            <CardHeader
              title="Decision Update"
              icon={<NoteIcon width={18} height={18} />}
            />
            <Box sx={{ px: '18px', pt: '16px', pb: '20px' }}>
              <Box sx={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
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
                * Allowed extensions are xls and xlsx only.
              </Typography>
              <Typography sx={{ mt: '4px', fontSize: 14, color: BRAND.maroon, fontWeight: 700 }}>
                * Columns: {TEMPLATE_HEADERS.join(', ')} — all are mandatory.
              </Typography>
              <Typography sx={{ mt: '4px', fontSize: 14, color: BRAND.maroon, fontWeight: 700 }}>
                * Maximum {MAX_ENTRIES.toLocaleString('en-IN')} entries are allowed per upload.
              </Typography>

              {fileName && (
                <Typography sx={{ mt: '12px', fontSize: 14, color: colors.textBody, fontWeight: 600 }}>
                  Uploaded File: {fileName}
                </Typography>
              )}
            </Box>
          </Paper>

          {/* ── Parsed entries & Submit ── */}
          {(rows.length > 0 || invalid.length > 0) && (
            <Paper variant="outlined" sx={paperSx(BRAND.maroon)}>
              <CardHeader
                title="Extracted Entries"
                icon={<TextAlignLeftIcon width={18} height={18} />}
                right={<Badge variant="Pending" label={`${rows.length} Entr${rows.length === 1 ? 'y' : 'ies'}`} />}
              />
              <Box sx={{ px: '18px', py: '16px' }}>
                {rows.length > 0 && (
                  <TableContainer
                    sx={{
                      maxHeight: 350,
                      border: `1px solid ${colors.borderAccent}`,
                      borderRadius: '8px',
                      bgcolor: colors.surfaceTint,
                    }}
                  >
                    <Table size="small" stickyHeader>
                      <TableHead>
                        <TableRow>
                          {TEMPLATE_HEADERS.map((h) => (
                            <TableCell key={h} sx={{ fontWeight: 700, color: BRAND.maroon }}>{h}</TableCell>
                          ))}
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {rows.map((r, idx) => (
                          <TableRow key={`${r.APPLICATION_NUMBER}-${r.USER_ID}-${idx}`}>
                            <TableCell>{r.APPLICATION_NUMBER}</TableCell>
                            <TableCell>{r.USER_ID}</TableCell>
                            <TableCell>{r.COMMENTS}</TableCell>
                            <TableCell>{r.UW_DECISION}</TableCell>
                            <TableCell>{r.DECISION_TYPE}</TableCell>
                            <TableCell>{r.REASON_REMARKS}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )}

                {invalid.length > 0 && (
                  <Alert severity="warning" sx={{ mt: '12px', maxWidth: 600, mx: 'auto' }}>
                    {invalid.length} row(s) skipped — all fields are mandatory:
                    <Box component="ul" sx={{ m: 0, pl: '18px', maxHeight: 120, overflowY: 'auto' }}>
                      {invalid.map((msg) => <li key={msg}>{msg}</li>)}
                    </Box>
                  </Alert>
                )}

                {error && <Alert severity="error" sx={{ mt: '12px', maxWidth: 600, mx: 'auto' }}>{error}</Alert>}

                {rows.length > 0 && (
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
                )}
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

          {error && rows.length === 0 && invalid.length === 0 && (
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

export default DecisionUpdate;
