import { useState, type ReactNode } from "react";
import { CustomBox, CustomButton, CustomDialog, CustomTextField, CustomTypography } from "@insurance-poc/ui";
import type { ReferralSheetForm, ReferralSheetPartyForm, ReferralSheetPolicyRow } from "./referralSheet";

/* ------------------------------------------------------------------ */
/* ReferralSheetDialog - the Reinsurer Referral Sheet as a compact,     */
/* sectioned form (laid out to fit one screen), every field editable.   */
/* "Save" validates the mandatory fields (Reason for referral, Our      */
/* recommendation) and then hands the whole form to `onSave`; the       */
/* dialog stays open when `onSave` resolves to false.                   */
/* ------------------------------------------------------------------ */

export type ReferralSheetDialogProps = {
  open: boolean;
  onClose: () => void;
  initialForm: ReferralSheetForm;
  /** Not used when `readOnly`. */
  onSave?: (form: ReferralSheetForm) => Promise<boolean>;
  /** Shows the same sheet with every field read-only, no Save and no mandatory markers; the footer has only Close. */
  readOnly?: boolean;
};

type TextFieldKey =
  | "product"
  | "reinsuranceRefNo"
  | "currentApplicationSa"
  | "currentPremium"
  | "totalSumAssured"
  | "reasonForReferral"
  | "natureOfDuty"
  | "applicationType"
  | "profile"
  | "socialCheck"
  | "financials"
  | "medical"
  | "caseFacts"
  | "ourRecommendation";

type MandatoryKey = "reasonForReferral" | "ourRecommendation";

/** A row of the "LA details" table: one per Life Assured (DRS member), plus the proposer. */
type PartyRef = { kind: "lifeAssured"; index: number } | { kind: "proposer" };

const MANDATORY_MESSAGES: Record<MandatoryKey, string> = {
  reasonForReferral: "Reason for referral is required",
  ourRecommendation: "Our recommendation is required",
};

const BORDER = "1px solid #e4dedb";

// Spreading these over CustomTextField's base styles replaces same-named keys, so the font size is restated here
const compactInputSx = {
  "& .MuiOutlinedInput-root": {
    height: "28px",
    minHeight: "28px",
    borderRadius: "6px",
    "& .MuiInputBase-inputMultiline": { fontSize: "11px", padding: 0, lineHeight: 1.35 },
  },
  "& .MuiOutlinedInput-root.MuiInputBase-multiline": { height: "auto", minHeight: "28px", padding: "4px 8px" },
  "& .MuiInputBase-input": { fontSize: "11px", padding: "3px 8px", textOverflow: "ellipsis" },
  "& .MuiFormHelperText-root": { marginLeft: 0, marginTop: "2px", fontSize: "10px" },
} as const;

// Read-only fields: plain grey value boxes - no hover / focus highlight, no text cursor, no caret
const READ_ONLY_BORDER = "#e4dedb";

const readOnlyInputSx = {
  ...compactInputSx,
  "& .MuiOutlinedInput-root": {
    ...compactInputSx["& .MuiOutlinedInput-root"],
    backgroundColor: "#f7f5f3",
    cursor: "default",
    "& fieldset": { borderColor: READ_ONLY_BORDER },
    "&:hover fieldset": { borderColor: READ_ONLY_BORDER },
    "&.Mui-focused fieldset": { borderColor: READ_ONLY_BORDER, borderWidth: "1px" },
  },
  "& .MuiInputBase-input": {
    ...compactInputSx["& .MuiInputBase-input"],
    cursor: "default",
    caretColor: "transparent",
  },
  "& .MuiInputBase-inputMultiline": { cursor: "default", caretColor: "transparent" },
} as const;


const POLICY_COLUMNS: { key: keyof ReferralSheetPolicyRow; label: string }[] = [
  { key: "policyOrApplicationId", label: "Application No." },
  { key: "contractNo", label: "Contract No" },
  { key: "proposalStatus", label: "Policy Status" },
  { key: "policyDecision", label: "Policy Decision" },
  { key: "product", label: "Product Code" },
  { key: "fundValue", label: "Fund value" },
  { key: "premium", label: "Premium" },
  { key: "sumAssured", label: "Sum Assured" },
  { key: "paidToDate", label: "Paid To Date" },
  { key: "rcd", label: "RCD" },
];

type PartyFieldKey = Exclude<keyof ReferralSheetPartyForm, "partyId">;

const PARTY_FIELDS: { key: PartyFieldKey; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "dateOfBirth", label: "Date of Birth" },
  { key: "gender", label: "Gender" },
  { key: "education", label: "Education" },
  { key: "occupation", label: "Occupation" },
  { key: "natureOfDuty", label: "Nature of duty" },
  { key: "annualIncome", label: "Annual Income" },
  { key: "companyName", label: "Company Name" },
];

const headCellSx = {
  padding: "4px 6px",
  borderBottom: BORDER,
  fontWeight: 700,
  fontSize: "10px",
  color: "#5b261c",
  background: "#ffead7",
  textAlign: "center",
  whiteSpace: "nowrap",
} as const;

function SectionCard({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <CustomBox
      component="section"
      sx={{ background: "#ffffff", border: BORDER, borderRadius: "8px", overflow: "hidden", minWidth: 0 }}
    >
      <CustomBox
        sx={{
          padding: "4px 10px",
          background: "#ffead7",
          borderBottom: BORDER,
          borderLeft: "3px solid #9a2529",
        }}
      >
        <CustomTypography sx={{ fontSize: "12px", fontWeight: 800, color: "#5b261c" }}>{title}</CustomTypography>
      </CustomBox>
      <CustomBox sx={{ padding: "8px 10px" }}>{children}</CustomBox>
    </CustomBox>
  );
}

export function ReferralSheetDialog({
  open,
  onClose,
  initialForm,
  onSave,
  readOnly = false,
}: Readonly<ReferralSheetDialogProps>) {
  const readOnlySlotProps = readOnly ? ({ input: { readOnly: true } } as const) : undefined;
  const fieldSx = readOnly ? readOnlyInputSx : compactInputSx;

  const [form, setForm] = useState<ReferralSheetForm>(initialForm);
  const [saving, setSaving] = useState<boolean>(false);
  const [errors, setErrors] = useState<Partial<Record<MandatoryKey, string>>>({});

  const setField = (key: TextFieldKey, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if ((key === "reasonForReferral" || key === "ourRecommendation") && value.trim()) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const textInput = (key: TextFieldKey, labelText: string, rows?: number) => {
    const mandatoryKey: MandatoryKey | null = key === "reasonForReferral" || key === "ourRecommendation" ? key : null;
    const error = mandatoryKey ? errors[mandatoryKey] : undefined;
    return (
      <CustomTextField
        labelText={labelText}
        mandatory={mandatoryKey !== null && !readOnly}
        value={form[key]}
        onChange={(e) => setField(key, e.target.value)}
        multiline={rows !== undefined}
        minRows={rows}
        maxRows={rows !== undefined ? rows + 2 : undefined}
        fullWidth
        error={Boolean(error)}
        helperText={error}
        sx={fieldSx}
        slotProps={readOnlySlotProps}
        data-testid={`referral-sheet-${key}`}
      />
    );
  };

  // One row per Life Assured (a DRS member), then the proposer
  const partyRows: { ref: PartyRef; rowKey: string; label: string }[] = [
    ...form.lifeAssureds.map((party, index) => ({
      ref: { kind: "lifeAssured", index } as const,
      rowKey: `lifeAssured-${index}`,
      label: party.memberLabel || "Life Assured",
    })),
    { ref: { kind: "proposer" }, rowKey: "proposer", label: "Proposer" },
  ];

  const setPartyField = (ref: PartyRef, key: PartyFieldKey, value: string) =>
    setForm((prev) =>
      ref.kind === "proposer"
        ? { ...prev, proposer: { ...prev.proposer, [key]: value } }
        : {
            ...prev,
            lifeAssureds: prev.lifeAssureds.map((party, idx) => (idx === ref.index ? { ...party, [key]: value } : party)),
          },
    );

  // The first Life Assured's nature of duty is the sheet-level `natureOfDuty`; the others and the proposer have their own
  const isSheetNatureOfDuty = (ref: PartyRef, key: PartyFieldKey): boolean =>
    ref.kind === "lifeAssured" && ref.index === 0 && key === "natureOfDuty";

  const partyValue = (ref: PartyRef, key: PartyFieldKey): string => {
    if (isSheetNatureOfDuty(ref, key)) return form.natureOfDuty;
    const party = ref.kind === "proposer" ? form.proposer : form.lifeAssureds[ref.index];
    return party?.[key] ?? "";
  };

  const onPartyChange = (ref: PartyRef, key: PartyFieldKey, value: string) => {
    if (isSheetNatureOfDuty(ref, key)) {
      setField("natureOfDuty", value);
      return;
    }
    setPartyField(ref, key, value);
  };

  const setPolicyField = (rowIndex: number, key: keyof ReferralSheetPolicyRow, value: string) =>
    setForm((prev) => ({
      ...prev,
      previousPolicies: prev.previousPolicies.map((row, idx) => (idx === rowIndex ? { ...row, [key]: value } : row)),
    }));

  const handleSave = async () => {
    if (readOnly || !onSave) return;
    const nextErrors: Partial<Record<MandatoryKey, string>> = {};
    (Object.keys(MANDATORY_MESSAGES) as MandatoryKey[]).forEach((key) => {
      if (!form[key].trim()) nextErrors[key] = MANDATORY_MESSAGES[key];
    });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      await onSave(form);
    } finally {
      setSaving(false);
    }
  };

  return (
    <CustomDialog
      open={open}
      onClose={onClose}
      title="Referral Sheet"
      maxWidth="xl"
      fullWidth
      paperSx={{ maxHeight: "calc(100dvh - 24px)", m: "12px" }}
      actionsSx={{ m: 1 }}
      contentSx={{ m: 1 }}
      actions={
        readOnly ? (
          <CustomButton variant="outlined" onClick={onClose}>
            Close
          </CustomButton>
        ) : (
          <>
            <CustomButton variant="outlined" onClick={onClose} disabled={saving}>
              Cancel
            </CustomButton>
            <CustomButton variant="contained" onClick={() => void handleSave()} disabled={saving}>
              {saving ? "Saving..." : "Save"}
            </CustomButton>
          </>
        )
      }
    >
      <CustomBox
        data-testid="referral-sheet"
        sx={{ display: "flex", flexDirection: "column", gap: "8px", background: "#fff8f3", padding: "8px" }}
      >
        {/* Logged-in underwriter, on top of the sheet */}
        <CustomBox
          sx={{
            display: "flex",
            alignItems: "baseline",
            gap: "8px",
            padding: "6px 10px",
            borderRadius: "8px",
            border: BORDER,
            background: "#ffffff",
          }}
        >
          <CustomTypography sx={{ fontSize: "11px", color: "#7b716c" }}>UW name</CustomTypography>
          <CustomTypography sx={{ fontSize: "13px", fontWeight: 800, color: "#302a27" }} data-testid="referral-sheet-uwName">
            {form.uwName || "—"}
          </CustomTypography>
        </CustomBox>

        {/* Application No + case summary on one strip */}
        <CustomBox
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "minmax(150px, 1fr) repeat(5, minmax(0, 1.2fr))" },
            gap: "8px 12px",
            alignItems: "end",
            padding: "8px 10px",
            borderRadius: "8px",
            border: BORDER,
            background: "#ffffff",
          }}
        >
          <CustomBox
            sx={{
              padding: "4px 10px",
              borderRadius: "6px",
              background: "linear-gradient(to bottom, #f58220 0%, #e65318 42%, #c92e27 72%, #98252b 100%)",
              color: "#ffffff",
            }}
          >
            <CustomTypography sx={{ fontSize: "10px", opacity: 0.9, lineHeight: 1.2 }}>Application No</CustomTypography>
            <CustomTypography
              sx={{ fontSize: "14px", fontWeight: 800, lineHeight: 1.3 }}
              data-testid="referral-sheet-applicationNumber"
            >
              {form.applicationNumber}
            </CustomTypography>
          </CustomBox>
          {textInput("product", "Product Code")}
          {textInput("reinsuranceRefNo", "Reinsurance ref No")}
          {textInput("currentApplicationSa", "Current Application SA")}
          {textInput("currentPremium", "Current Premium")}
          {textInput("totalSumAssured", "Total Sum Assured")}
        </CustomBox>

        {/* Mandatory text areas side by side */}
        <CustomBox sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, gap: "8px" }}>
          <SectionCard title="Reason for referral">{textInput("reasonForReferral", "Reason for referral", 2)}</SectionCard>
          <SectionCard title="Our recommendation">{textInput("ourRecommendation", "Our recommendation", 2)}</SectionCard>
        </CustomBox>

        <SectionCard title="Existing policy details">
          <CustomBox sx={{ overflow: "auto", maxHeight: "110px", border: BORDER, borderRadius: "6px" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
              <thead>
                <tr>
                  {POLICY_COLUMNS.map((column) => (
                    <th key={column.key} style={{ ...headCellSx, position: "sticky", top: 0, zIndex: 2 }}>
                      {column.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {form.previousPolicies.length === 0 && (
                  <tr>
                    <td colSpan={POLICY_COLUMNS.length} style={{ padding: "8px", color: "#7b716c" }}>
                      No existing policies.
                    </td>
                  </tr>
                )}
                {form.previousPolicies.map((row, rowIndex) => (
                  <tr key={`${row.policyOrApplicationId}-${rowIndex}`}>
                    {POLICY_COLUMNS.map((column) => (
                      <td key={column.key} style={{ padding: "3px 4px", minWidth: "100px", borderTop: BORDER }}>
                        <CustomTextField
                          value={row[column.key]}
                          onChange={(e) => setPolicyField(rowIndex, column.key, e.target.value)}
                          fullWidth
                          sx={fieldSx}
                          slotProps={readOnlySlotProps}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </CustomBox>
        </SectionCard>

        <SectionCard title="LA details">
          <CustomBox sx={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
              <thead>
                <tr>
                  <th style={{ ...headCellSx, textAlign: "left" }} />
                  {PARTY_FIELDS.map((field) => (
                    <th key={field.key} style={headCellSx}>
                      {field.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {partyRows.map(({ ref, rowKey, label }) => (
                  <tr key={rowKey}>
                    <td
                      style={{
                        padding: "3px 6px",
                        borderTop: BORDER,
                        fontWeight: 700,
                        fontSize: "11px",
                        color: "#5b261c",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {label}
                    </td>
                    {PARTY_FIELDS.map((field) => (
                      <td key={field.key} style={{ padding: "3px 4px", minWidth: "110px", borderTop: BORDER }}>
                        <CustomTextField
                          value={partyValue(ref, field.key)}
                          onChange={(e) => onPartyChange(ref, field.key, e.target.value)}
                          fullWidth
                          sx={fieldSx}
                          slotProps={readOnlySlotProps}
                          data-testid={`referral-sheet-${rowKey}-${field.key}`}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </CustomBox>
          <CustomBox
            sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 2fr" }, gap: "8px 12px", mt: "8px" }}
          >
            {textInput("applicationType", "Application type")}
            {textInput("profile", "Profile")}
          </CustomBox>
        </SectionCard>

        <SectionCard title="Social check, Financial and Medical">
          <CustomBox
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", lg: "repeat(4, 1fr)" },
              gap: "8px 12px",
            }}
          >
            {textInput("socialCheck", "Social check", 3)}
            {textInput("financials", "Financials", 3)}
            {textInput("medical", "Medical", 3)}
            {textInput("caseFacts", "Case Facts", 3)}
          </CustomBox>
        </SectionCard>
      </CustomBox>
    </CustomDialog>
  );
}
