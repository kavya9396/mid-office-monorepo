import React, { useState } from 'react';
import { Box, Collapse, Paper, Typography } from '@mui/material';
import {
  Badge,
  BriefcaseIcon,
  CustomButton,
  CustomCheckbox,
  CustomDialog,
  CustomRadioGroup,
  CustomSelect,
  CustomSnackbar,
  CustomTable,
  CustomTextField,
  DeleteIcon,
  KeyDownArrowIcon,
  KeyUpArrowIcon,
  SearchIcon,
  TimeIcon,
  UserProfileIcon,
  colors,
  type BadgeVariant,
  type Column,
} from '@insurance-poc/ui';

import rawRoles from './dummyRoles.json';
import rawAuthorityGroups from './dummyAuthorityGroups.json';
import DualListBox from './DualListBox';

/* ─────────────────────── Brand (tokens from @insurance-poc/ui theme) ───── */
const BRAND = {
  maroon: colors.brandRed,
  orange: colors.primary,
  page: colors.background,
};

/* ─────────────────────── Types ───────────────────────────────────────── */
interface UserForm {
  ntid: string;
  name: string;
  emailId: string;
  employeeCode: string;
  officeAddress: string;
  department: string;
  title: string;
  accountExpiry: string;
  location: string;
  ticketId: string;
  lastLogin: string;
  active: boolean;
}

type TextFieldName = Exclude<keyof UserForm, 'active'>;

type UserType = 'LDAP' | 'NON_LDAP_CREATE' | 'NON_LDAP_MODIFY';
type AppType = 'RETAIL' | 'GROUP';

const APP_OPTIONS: { label: string; value: AppType }[] = [
  { label: 'Retail', value: 'RETAIL' },
  { label: 'Group', value: 'GROUP' },
];

interface ChildRole { id: string; label: string }
interface ParentRole { id: string; label: string; childRoles: ChildRole[] }

interface AuditEntry {
  date: string;
  performedBy: string;
  action: string;
  parentRole: string;
  childRoles: string;
  remarks: string;
}

interface RawRole {
  processApp: string;
  parentKey: string;
  parentValue: string;
  childKey: string;
  childValue: string;
}

const EMPTY_FORM: UserForm = {
  ntid: '', name: '', emailId: '', employeeCode: '',
  officeAddress: '', department: '', title: '',
  accountExpiry: '', location: '', ticketId: '',
  lastLogin: '', active: false,
};

/* ─────────────────────── Static / Master data from DB (via JSON) ─────── */
const buildParentRoles = (app: AppType): ParentRole[] => {
  const parentMap: Record<string, ParentRole> = {};

  (rawRoles as RawRole[]).filter((item) => item.processApp === app).forEach((item) => {
    // Filter out NA roles per requirement
    if (item.parentKey === 'NA' || item.parentValue === 'NA') return;

    if (!parentMap[item.parentKey]) {
      parentMap[item.parentKey] = { id: item.parentKey, label: item.parentValue, childRoles: [] };
    }

    // Avoid duplicate child roles within the same parent
    if (!parentMap[item.parentKey].childRoles.some((c) => c.id === item.childKey)) {
      parentMap[item.parentKey].childRoles.push({ id: item.childKey, label: item.childValue });
    }
  });

  return Object.values(parentMap);
};

const PARENT_ROLES_BY_APP: Record<AppType, ParentRole[]> = {
  RETAIL: buildParentRoles('RETAIL'),
  GROUP: buildParentRoles('GROUP'),
};

/* Authority groups & allocation groups (via JSON) */
interface RawKeyValue { key: string; value: string }
const toItems = (list: RawKeyValue[]): ChildRole[] => list.map((i) => ({ id: i.key, label: i.value }));
const MEDICAL_AUTHORITY_GROUPS = toItems(rawAuthorityGroups.medicalAuthorityGroups);
const NON_MEDICAL_AUTHORITY_GROUPS = toItems(rawAuthorityGroups.nonMedicalAuthorityGroups);
interface AllocationGroupRow {
  id: string;
  groupName: string;
  minTsa: number;
  maxTsa: number;
  nonMedical: string;
  medical: string;
  risk: string;
  taskPriority: string;
  medicalDecision: string;
  financialDecision: string;
  breOverallDecision: string;
}
const ALLOCATION_GROUPS: AllocationGroupRow[] = rawAuthorityGroups.allocationGroups.map(({ key, value, ...rest }) => ({
  id: key,
  groupName: value,
  ...rest,
}));
const formatAmount = (n: number): string => n.toLocaleString('en-IN');

/* Fields that must be filled when a Non-LDAP user is created manually.
   Excluded: Active, Account Expiry, Last Login (not captured on creation) and role selection. */
const MANUAL_MANDATORY_FIELDS: TextFieldName[] = [
  'name', 'emailId', 'employeeCode', 'officeAddress',
  'department', 'title', 'location', 'ticketId',
];

/* Stub for the user lookup API. LDAP lookups always resolve (existing behaviour);
   Non-LDAP lookups resolve only for users already present in the system. */
const KNOWN_NON_LDAP_NTIDS = ['IPRU74573'];
const findUser = (ntid: string, userType: UserType): Partial<UserForm> | null => {
  if (userType === 'NON_LDAP_MODIFY' && !KNOWN_NON_LDAP_NTIDS.includes(ntid.trim().toUpperCase())) return null;
  return {
    name: 'Rudra Prakash Sangha',
    emailId: 'rudra.sangha@icicilife.com',
    employeeCode: 'EMP-098231',
    officeAddress: 'Mumbai - 400064',
    department: 'Claims & Underwriting',
    title: 'Senior Analyst',
    accountExpiry: '31 Dec 2026',
    location: 'Maharashtra',
    lastLogin: '01 Jul 2025, 09:14 am',
    active: true,
  };
};

/* Stub for the NTID generation API (new Non-LDAP users). Replace with the real service call. */
const generateNtid = (): string => `NL${Date.now().toString().slice(-8)}`;

const AUDIT_TRAIL: AuditEntry[] = [
  { date: '12 Jun 2025, 10:22:34 am', performedBy: 'ipru74572', action: 'Role Added',    parentRole: 'Retail', childRoles: 'RETAIL GRIEVANCE USER, RETAIL BRANCH USER', remarks: 'Initial access grant' },
  { date: '18 Jun 2025, 03:15:10 pm', performedBy: 'ipru74573', action: 'Role Modified', parentRole: 'Group',  childRoles: 'GROUP DVT USER, GROUP MMT ADMIN',            remarks: 'Access updated per manager request' },
  { date: '25 Jun 2025, 11:05:50 am', performedBy: 'ipru74574', action: 'Role Removed',  parentRole: 'Retail', childRoles: 'RETAIL IT USER',                             remarks: 'Access revoked — team transfer' },
];

const auditVariant = (action: string): BadgeVariant =>
  action === 'Role Added' ? 'Accept' : action === 'Role Removed' ? 'Reject' : 'Pending';

/* ─────────────────────── Card header ───────────────────────────── */
interface CHProps {
  title: string;
  icon: React.ReactNode;
  right?: React.ReactNode;
  onClick?: () => void;
  divider?: boolean;
}
const CardHeader: React.FC<CHProps> = ({ title, icon, right, onClick, divider = true }) => (
  <Box
    onClick={onClick}
    sx={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      px: '18px', py: '11px',
      borderBottom: divider ? `2px solid ${BRAND.orange}` : '2px solid transparent',
      ...(onClick ? { cursor: 'pointer', userSelect: 'none' } : {}),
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

const groupBoxSx = {
  border: `1px solid ${colors.borderAccent}`,
  borderRadius: '10px',
  bgcolor: colors.surfaceTint,
  overflow: 'hidden',
};

/* ═══════════════════════ Main component ════════════════════════════════ */
const UserManagement: React.FC = () => {
  const [form, setForm]               = useState<UserForm>(EMPTY_FORM);
  const [accessOpen, setAccessOpen]   = useState<boolean>(true);
  const [auditOpen, setAuditOpen]     = useState<boolean>(false);
  const [toast, setToast]             = useState<string>('');

  /* user type popup (LDAP / Non-LDAP) */
  const [userType, setUserType]       = useState<UserType | null>(null);
  const [typeDraft, setTypeDraft]     = useState<UserType>('LDAP');
  const [typeDialogOpen, setTypeDialogOpen] = useState<boolean>(true);
  /* Non-LDAP user creation -> all fields editable (NTID generated & frozen) */
  const [manualEntry, setManualEntry] = useState<boolean>(false);
  /* set once Save is attempted, to show required-field errors */
  const [submitted, setSubmitted]     = useState<boolean>(false);
  /* new Non-LDAP user: details saved -> fields locked, role sections enabled */
  const [detailsSaved, setDetailsSaved] = useState<boolean>(false);

  /* Retail / Group selection drives which roles are shown */
  const [app, setApp]                 = useState<AppType>('RETAIL');
  const parentRoles                   = PARENT_ROLES_BY_APP[app];

  /* parent role single-select */
  const [selParent, setSelParent]     = useState<string>('');
  /* child roles: one shared selection, kept when the parent role changes */
  const [selChildren, setSelChildren] = useState<Set<string>>(new Set());
  /* authority groups (medical / non medical) and allocation groups */
  const [selMedical, setSelMedical]       = useState<string>('');
  const [selNonMedical, setSelNonMedical] = useState<string>('');
  const [selAllocation, setSelAllocation] = useState<Set<string>>(new Set());

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>): void => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSearch = (): void => {
    if (!form.ntid.trim() || !userType) return;
    const found = findUser(form.ntid, userType);
    setSubmitted(false);
    if (found) {
      setForm((prev) => ({ ...prev, ...found }));
    } else {
      setForm((prev) => ({ ...EMPTY_FORM, ntid: prev.ntid }));
      setToast('User not found.');
    }
  };

  const handleUserTypeConfirm = (): void => {
    setUserType(typeDraft);
    setTypeDialogOpen(false);
    if (typeDraft === 'NON_LDAP_CREATE') {
      // New Non-LDAP user: NTID is system generated (frozen); user keys in the other fields
      setManualEntry(true);
      setForm({ ...EMPTY_FORM, ntid: generateNtid() });
    }
  };

  const handleAppChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    setApp(e.target.value as AppType);
    setSelParent('');
    setSelChildren(new Set());
  };

  /* Child picker works on the current parent's children only; selections made
     under other parents are preserved. */
  const handleChildChange = (next: Set<string>): void => {
    const visible = new Set(availableChildren.map((c) => c.id));
    setSelChildren((prev) => new Set([...[...prev].filter((id) => !visible.has(id)), ...next]));
  };

  const removeChild = (cid: string): void => {
    setSelChildren((prev) => {
      const next = new Set(prev);
      next.delete(cid);
      return next;
    });
  };

  const handleReset = (): void => {
    setForm(EMPTY_FORM);
    setSelParent('');
    setSelChildren(new Set());
    setSelMedical('');
    setSelNonMedical('');
    setSelAllocation(new Set());
    setManualEntry(false);
    setSubmitted(false);
    setDetailsSaved(false);
    setUserType(null);
    setTypeDraft('LDAP');
    setTypeDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    if (manualEntry && !detailsSaved && MANUAL_MANDATORY_FIELDS.some((f) => !form[f].trim())) {
      setSubmitted(true);
      setToast('Please fill all mandatory fields.');
      return;
    }
    if (isNewNonLdap) {
      // Step 1 for a new Non-LDAP user: save details, lock them and open the role sections
      console.log('UserManagement save user details', { ...form, userType });
      setDetailsSaved(true);
      setToast('User details saved. You can now assign roles.');
      return;
    }
    console.log('UserManagement submit', {
      ...form,
      userType,
      processApp: app,
      roles: Object.fromEntries(
        parentRoles
          .map((p) => [p.id, p.childRoles.filter((c) => selChildren.has(c.id)).map((c) => c.id)] as const)
          .filter(([, ids]) => ids.length > 0),
      ),
      medicalAuthorityGroup: selMedical,
      nonMedicalAuthorityGroup: selNonMedical,
      allocationGroups: [...selAllocation],
    });
    setToast('User access saved successfully.');
  };

  const activeParent = parentRoles.find((p) => p.id === selParent);

  /* Child roles of the selected parent, shown in the picker */
  const availableChildren: ChildRole[] = activeParent?.childRoles ?? [];

  /* Every selected child role across all parents of the current application */
  const allSelectedChildren: ChildRole[] = Array.from(
    new Map(parentRoles.flatMap((p) => p.childRoles).filter((c) => selChildren.has(c.id)).map((c) => [c.id, c])).values(),
  );

  /* New Non-LDAP user (not in existing list) whose details are not saved yet:
     only user details + Save are shown */
  const isNewNonLdap = userType === 'NON_LDAP_CREATE' && !detailsSaved;

  const isMandatory = (name: TextFieldName): boolean =>
    manualEntry && MANUAL_MANDATORY_FIELDS.includes(name);
  const hasError = (name: TextFieldName): boolean =>
    submitted && isMandatory(name) && !form[name].trim();

  const renderField = (
    name: TextFieldName,
    label: string,
    readOnly = true,
  ): React.ReactNode => (
    <CustomTextField
      labelText={label}
      fullWidth
      name={name}
      value={form[name]}
      onChange={handleChange}
      mandatory={isMandatory(name)}
      error={hasError(name)}
      helperText={hasError(name) ? `${label} is required` : undefined}
      disabled={name === 'lastLogin' || (readOnly && !manualEntry) || detailsSaved}
      sx={{ '& .MuiInputBase-input.Mui-disabled': { WebkitTextFillColor: colors.textBody } }}
    />
  );

  /* Allocation group grid (multi-select) */
  const allAllocChecked  = ALLOCATION_GROUPS.every((g) => selAllocation.has(g.id));
  const someAllocChecked = ALLOCATION_GROUPS.some((g) => selAllocation.has(g.id));

  const toggleAllocation = (id: string): void => {
    setSelAllocation((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleAllAllocation = (): void => {
    setSelAllocation(allAllocChecked ? new Set() : new Set(ALLOCATION_GROUPS.map((g) => g.id)));
  };

  const allocationColumns: Column<AllocationGroupRow>[] = [
    {
      key: 'id',
      width: '48px',
      headerRender: () => (
        <CustomCheckbox
          checked={allAllocChecked}
          indeterminate={someAllocChecked && !allAllocChecked}
          onChange={toggleAllAllocation}
          inputProps={{ 'aria-label': 'Select all allocation groups' }}
        />
      ),
      render: (_v, row) => (
        <CustomCheckbox
          checked={selAllocation.has(row.id)}
          onChange={() => toggleAllocation(row.id)}
          inputProps={{ 'aria-label': `Select ${row.groupName}` }}
        />
      ),
    },
    { key: 'groupName', header: 'Group Name' },
    { key: 'minTsa', header: 'Min TSA', render: (v) => formatAmount(Number(v)) },
    { key: 'maxTsa', header: 'Max TSA', render: (v) => formatAmount(Number(v)) },
    { key: 'nonMedical', header: 'Non Medical' },
    { key: 'medical', header: 'Medical' },
    { key: 'risk', header: 'Risk' },
    { key: 'taskPriority', header: 'Task Priority' },
    { key: 'medicalDecision', header: 'Medical Decision' },
    { key: 'financialDecision', header: 'Financial Decision' },
    { key: 'breOverallDecision', header: 'BRE Overall Case Decision' },
  ];

  const auditColumns: Column<AuditEntry>[] = [
    { key: 'date', header: 'Date & Time', width: '160px' },
    { key: 'performedBy', header: 'Performed By', width: '110px' },
    {
      key: 'action',
      header: 'Action',
      width: '120px',
      render: (_v, row) => <Badge variant={auditVariant(row.action)} label={row.action} />,
    },
    { key: 'parentRole', header: 'Parent Role', width: '100px' },
    { key: 'childRoles', header: 'Child Roles' },
    { key: 'remarks', header: 'Remarks' },
  ];

  /* ── render ── */
  return (
    <Box sx={{ minHeight: '100vh', bgcolor: BRAND.page, position: 'relative' }}>


      {/* ═══ Page body ═══ */}
      <Box sx={{ px: '6px', pt: '8px' }}>
        <Box
          component="form"
          onSubmit={handleSubmit}
          noValidate
          sx={{ display: 'flex', flexDirection: 'column', gap: '10px', pb: '32px' }}
        >

          {/* ── User Details Card ── */}
          <Paper variant="outlined" sx={paperSx(BRAND.orange)}>
            <CardHeader
              title="User Management"
              icon={<UserProfileIcon width={18} height={18} />}
            />
            <Box sx={{ px: '18px', pt: '16px', pb: '20px' }}>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', md: 'repeat(3,1fr)' },
                  columnGap: '24px',
                  rowGap: '16px',
                }}
              >
                {/* NTID + search button */}
                <CustomTextField
                  labelText="NTID"
                  fullWidth
                  name="ntid"
                  value={form.ntid}
                  onChange={handleChange}
                  disabled={userType === 'NON_LDAP_CREATE'}
                  sx={{ '& .MuiInputBase-input.Mui-disabled': { WebkitTextFillColor: colors.textBody } }}
                  slotProps={{
                    input: {
                      endAdornment: userType === 'NON_LDAP_CREATE' ? undefined : (
                        <Box
                          component="button"
                          type="button"
                          aria-label="Search user"
                          onClick={handleSearch}
                          sx={{ display: 'flex', p: 0, m: '0 -8px 0 0', border: 0, bgcolor: 'transparent', cursor: 'pointer' }}
                        >
                          <SearchIcon width={42} height={30} />
                        </Box>
                      ),
                    },
                  }}
                />
                {renderField('name', 'Name')}
                {renderField('emailId', 'Email Id')}
                {renderField('employeeCode', 'Employee Code')}
                {renderField('officeAddress', 'Office Address')}
                {renderField('department', 'Department')}
                {renderField('title', 'Title')}
                {userType !== 'NON_LDAP_CREATE' && renderField('accountExpiry', 'Account Expiry')}
                {renderField('location', 'Location')}
                {renderField('ticketId', 'Ticket Id', false)}
                {userType !== 'NON_LDAP_CREATE' && renderField('lastLogin', 'Last Login')}

                {userType !== 'NON_LDAP_CREATE' && (
                  <Box sx={{ display: 'flex', alignItems: 'flex-end', pb: '10px' }}>
                    <CustomCheckbox
                      name="active"
                      disabled={detailsSaved}
                      label="Active"
                      checked={form.active}
                      onChange={(e) => setForm((prev) => ({ ...prev, active: e.target.checked }))}
                    />
                  </Box>
                )}
              </Box>
            </Box>
          </Paper>

          {/* ── Access Section ── */}
          {!isNewNonLdap && (
          <Paper variant="outlined" sx={paperSx(BRAND.orange)}>
            <CardHeader
              title="Access"
              icon={<BriefcaseIcon width={18} height={18} />}
              divider={accessOpen}
              onClick={() => setAccessOpen((v) => !v)}
              right={accessOpen ? <KeyUpArrowIcon /> : <KeyDownArrowIcon />}
            />
            <Collapse in={accessOpen}>
              <Box sx={{ px: '18px', pt: '16px', pb: '20px' }}>

                {/* Step 0: Retail / Group */}
                <Typography sx={{ mb: '4px', fontWeight: 700, fontSize: 13, color: BRAND.maroon }}>
                  Select Application
                </Typography>
                <Box sx={{ mb: '16px' }}>
                  <CustomRadioGroup
                    row
                    options={APP_OPTIONS}
                    value={app}
                    onChange={handleAppChange}
                  />
                </Box>

                {/* Step 1: parent role single-select */}
                <Typography sx={{ mb: '10px', fontWeight: 700, fontSize: 13, color: BRAND.maroon }}>
                  Select Parent Role
                </Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {parentRoles.map((p) => {
                    const active = selParent === p.id;
                    return (
                      <Badge
                        key={p.id}
                        label={p.label}
                        variant={active ? 'Pending' : 'All'}
                        selected={active}
                        onClick={() => setSelParent(p.id)}
                      />
                    );
                  })}
                </Box>

                {/* Step 2: child roles of the selected parent */}
                <Typography sx={{ mt: '20px', mb: '10px', fontWeight: 700, fontSize: 13, color: BRAND.maroon }}>
                  Select Child Role(s)
                </Typography>
                {!activeParent ? (
                  <Box
                    sx={{
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      py: '30px', border: `1.5px dashed ${colors.borderPhoto}`, borderRadius: '10px', color: colors.textEmpty,
                    }}
                  >
                    <Typography sx={{ fontSize: 13 }}>Select a parent role above to configure access</Typography>
                  </Box>
                ) : (
                  <Box sx={{ ...groupBoxSx, p: '12px 14px' }}>
                    <DualListBox
                      items={availableChildren}
                      selectedIds={selChildren}
                      onChange={handleChildChange}
                    />
                  </Box>
                )}

                {/* Selected roles summary */}
                {allSelectedChildren.length > 0 && (
                  <>
                    <Typography sx={{ mt: '20px', mb: '10px', fontWeight: 700, fontSize: 13, color: BRAND.maroon }}>
                      Selected Roles
                    </Typography>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {allSelectedChildren
                        .map((c) => (
                          <Badge
                            key={c.id}
                            variant="Pending"
                            label={c.label}
                            onDelete={() => removeChild(c.id)}
                          />
                        ))}
                    </Box>
                  </>
                )}

                {/* Medical & Non Medical Authority Groups side by side */}
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' },
                    columnGap: '16px',
                  }}
                >
                  <Box>
                    <Typography sx={{ mt: '20px', mb: '10px', fontWeight: 700, fontSize: 13, color: BRAND.maroon }}>
                      Select Medical Authority Group(s)
                    </Typography>
                    <CustomSelect
                      placeholder="Select medical authority group"
                      options={MEDICAL_AUTHORITY_GROUPS.map((g) => ({ label: g.label, value: g.id }))}
                      value={selMedical}
                      onChange={setSelMedical}
                    />
                  </Box>

                  <Box>
                    <Typography sx={{ mt: '20px', mb: '10px', fontWeight: 700, fontSize: 13, color: BRAND.maroon }}>
                      Select Non Medical Authority Group(s)
                    </Typography>
                    <CustomSelect
                      placeholder="Select non medical authority group"
                      options={NON_MEDICAL_AUTHORITY_GROUPS.map((g) => ({ label: g.label, value: g.id }))}
                      value={selNonMedical}
                      onChange={setSelNonMedical}
                    />
                  </Box>
                </Box>

                {/* Allocation Group */}
                <Typography sx={{ mt: '20px', mb: '10px', fontWeight: 700, fontSize: 13, color: BRAND.maroon }}>
                  Select Allocation Group(s)
                </Typography>
                <CustomTable<AllocationGroupRow>
                  columns={allocationColumns}
                  data={ALLOCATION_GROUPS}
                  getRowId={(row) => row.id}
                />
              </Box>
            </Collapse>
          </Paper>
          )}

          {/* ── User Roles Audit Trail ── */}
          {!isNewNonLdap && (
          <Paper variant="outlined" sx={paperSx(BRAND.maroon)}>
            <CardHeader
              title="User Roles Audit Trail"
              icon={<TimeIcon width={18} height={18} />}
              divider={auditOpen}
              onClick={() => setAuditOpen((v) => !v)}
              right={auditOpen ? <KeyUpArrowIcon /> : <KeyDownArrowIcon />}
            />
            <Collapse in={auditOpen}>
              <Box sx={{ px: '18px', py: '14px', overflowX: 'auto' }}>
                <CustomTable<AuditEntry>
                  columns={auditColumns}
                  data={AUDIT_TRAIL}
                  getRowId={(_row, i) => i}
                />
              </Box>
            </Collapse>
          </Paper>
          )}

          {/* ── Action buttons ── */}
          <Box sx={{ display: 'flex', justifyContent: 'center', gap: '12px', mt: '4px' }}>
            <CustomButton type="submit" variant="contained" sx={{ px: 4, py: 1 }}>
              {isNewNonLdap ? 'Create' : 'Save'}
            </CustomButton>
            {!isNewNonLdap && (
              <CustomButton
                variant="outlined"
                onClick={handleReset}
                startIcon={<DeleteIcon />}
                sx={{ px: 3, py: 1 }}
              >
                Reset
              </CustomButton>
            )}
          </Box>
        </Box>
      </Box>

      {/* ═══ User type popup ═══ */}
      <CustomDialog
        open={typeDialogOpen}
        onClose={() => undefined}
        showCloseIcon={false}
        disableEscapeKeyDown
        maxWidth="xs"
        title="Select User Type"
        actions={
          <CustomButton variant="contained" onClick={handleUserTypeConfirm} sx={{ px: 4, py: 1 }}>
            Continue
          </CustomButton>
        }
      >
        <CustomRadioGroup
          options={[
            { label: 'LDAP User', value: 'LDAP' },
            { label: 'Non-LDAP User Creation', value: 'NON_LDAP_CREATE' },
            { label: 'Non-LDAP User Modification', value: 'NON_LDAP_MODIFY' },
          ]}
          value={typeDraft}
          onChange={(e) => setTypeDraft(e.target.value as UserType)}
        />
      </CustomDialog>

      <CustomSnackbar
        open={toast !== ''}
        message={toast}
        onClose={() => setToast('')}
      />
    </Box>
  );
};

export default UserManagement;
