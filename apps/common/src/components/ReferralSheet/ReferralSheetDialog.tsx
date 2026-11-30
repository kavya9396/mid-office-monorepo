import { useState, type CSSProperties, type ReactNode } from "react";
import { CustomBox, CustomButton, CustomDialog, CustomTextField, CustomTypography } from "@insurance-poc/ui";
import type { ReferralSheetForm, ReferralSheetPartyForm, ReferralSheetPolicyRow } from "./referralSheet";

/* ------------------------------------------------------------------ */
/* ReferralSheetDialog - the Reinsurer Referral Sheet laid out like the */
/* printed sheet (bordered label / value rows), every field editable.   */
/* "Save" hands the whole form to `onSave`; the dialog stays open when  */
/* `onSave` resolves to false.                                          */
/* ------------------------------------------------------------------ */

export type ReferralSheetDialogProps = {
  open: boolean;
  onClose: () => void;
  initialForm: ReferralSheetForm;
  onSave: (form: ReferralSheetForm) => Promise<boolean>;
};

type TextFieldKey =
  | "uwName"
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

type PartyKey = "lifeAssured" | "proposer";

const BORDER = "1px solid #e4dedb";
const labelStyle: CSSProperties = {
  padding: "6px 8px",
  border: BORDER,
  fontWeight: 700,
  fontSize: "12px",
  color: "#302a27",
  verticalAlign: "middle",
  background: "#fff8f3",
  width: "20%",
};
const valueStyle: CSSProperties = { padding: "4px 6px", border: BORDER, verticalAlign: "top" };
const headStyle: CSSProperties = {
  padding: "6px 8px",
  border: BORDER,
  fontWeight: 700,
  fontSize: "11px",
  color: "#5b261c",
  background: "#ffead7",
  textAlign: "center",
  whiteSpace: "nowrap",
};
const subHeadStyle: CSSProperties = {
  padding: "6px 8px",
  border: BORDER,
  fontWeight: 800,
  fontSize: "12px",
  color: "#5b261c",
  background: "#ffead7",
  textAlign: "left",
};

const compactInputSx = {
  "& .MuiOutlinedInput-root": { height: "32px", minHeight: "32px", borderRadius: "4px" },
  "& .MuiOutlinedInput-root.MuiInputBase-multiline": { height: "auto", minHeight: "32px", padding: "6px 8px" },
} as const;

const centeredInputSx = {
  ...compactInputSx,
  "& .MuiInputBase-input": { textAlign: "center", fontWeight: 600 },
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

function SheetRow({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <tr>
      <td style={labelStyle}>{label}</td>
      <td style={valueStyle}>{children}</td>
    </tr>
  );
}

export function ReferralSheetDialog({ open, onClose, initialForm, onSave }: Readonly<ReferralSheetDialogProps>) {
  const [form, setForm] = useState<ReferralSheetForm>(initialForm);
  const [saving, setSaving] = useState<boolean>(false);

  const setField = (key: TextFieldKey, value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  const textInput = (key: TextFieldKey, multiline = false, centered = false) => (
    <CustomTextField
      value={form[key]}
      onChange={(e) => setField(key, e.target.value)}
      multiline={multiline}
      minRows={multiline ? 3 : undefined}
      fullWidth
      sx={centered ? centeredInputSx : compactInputSx}
      data-testid={`referral-sheet-${key}`}
    />
  );

  const setPartyField = (party: PartyKey, key: PartyFieldKey, value: string) =>
    setForm((prev) => ({ ...prev, [party]: { ...prev[party], [key]: value } }));

  // The Life Assured's nature of duty is the sheet-level `natureOfDuty`; the proposer has its own
  const partyValue = (party: PartyKey, key: PartyFieldKey): string =>
    party === "lifeAssured" && key === "natureOfDuty" ? form.natureOfDuty : form[party][key];

  const onPartyChange = (party: PartyKey, key: PartyFieldKey, value: string) => {
    if (party === "lifeAssured" && key === "natureOfDuty") {
      setField("natureOfDuty", value);
      return;
    }
    setPartyField(party, key, value);
  };

  const partyBlock = (party: PartyKey, title: string) => (
    <>
      <tr>
        <td colSpan={2} style={subHeadStyle}>
          {title}
        </td>
      </tr>
      <tr>
        <td colSpan={2} style={valueStyle}>
          <CustomBox sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: "8px" }}>
            {PARTY_FIELDS.map((field) => (
              <CustomTextField
                key={field.key}
                labelText={field.key === "name" ? (party === "lifeAssured" ? "Name of LA" : "Name of Proposer") : field.label}
                value={partyValue(party, field.key)}
                onChange={(e) => onPartyChange(party, field.key, e.target.value)}
                fullWidth
                sx={compactInputSx}
                data-testid={`referral-sheet-${party}-${field.key}`}
              />
            ))}
          </CustomBox>
        </td>
      </tr>
    </>
  );

  const setPolicyField = (rowIndex: number, key: keyof ReferralSheetPolicyRow, value: string) =>
    setForm((prev) => ({
      ...prev,
      previousPolicies: prev.previousPolicies.map((row, idx) => (idx === rowIndex ? { ...row, [key]: value } : row)),
    }));

  const handleSave = async () => {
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
      maxWidth="lg"
      fullWidth
      actions={
        <>
          <CustomButton variant="outlined" onClick={onClose} disabled={saving}>
            Cancel
          </CustomButton>
          <CustomButton variant="contained" onClick={() => void handleSave()} disabled={saving}>
            {saving ? "Saving..." : "Save"}
          </CustomButton>
        </>
      }
    >
      <CustomBox data-testid="referral-sheet" sx={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
          <tbody>
            <tr>
              <td
                colSpan={2}
                style={{
                  padding: "6px 8px",
                  border: BORDER,
                  background: "linear-gradient(to bottom, #f58220 0%, #e65318 42%, #c92e27 72%, #98252b 100%)",
                  textAlign: "center",
                }}
              >
                <CustomTextField
                  value={form.uwName}
                  onChange={(e) => setField("uwName", e.target.value)}
                  fullWidth
                  placeholder="UW name"
                  sx={{
                    ...compactInputSx,
                    "& .MuiOutlinedInput-root": { ...compactInputSx["& .MuiOutlinedInput-root"], background: "#fff" },
                    "& .MuiInputBase-input": { textAlign: "center", fontWeight: 700, fontSize: "13px" },
                  }}
                  data-testid="referral-sheet-uwName"
                />
              </td>
            </tr>
            <SheetRow label="Application No">
              <CustomTypography sx={{ fontSize: "12px", fontWeight: 600, py: "6px", textAlign: "center" }}>
                {form.applicationNumber}
              </CustomTypography>
            </SheetRow>
            <SheetRow label="Product Code">{textInput("product", false, true)}</SheetRow>
            <SheetRow label="Reinsurance ref No ( If any)">{textInput("reinsuranceRefNo", false, true)}</SheetRow>
            <SheetRow label="Current Application SA">{textInput("currentApplicationSa", false, true)}</SheetRow>
            <SheetRow label="Current Premium amount">{textInput("currentPremium", false, true)}</SheetRow>
            <SheetRow label="Total Sum Assured">{textInput("totalSumAssured", false, true)}</SheetRow>

            <tr>
              <td style={labelStyle}>Existing policy details</td>
              <td style={{ ...valueStyle, padding: 0 }}>
                <CustomBox sx={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr>
                        {POLICY_COLUMNS.map((column) => (
                          <th key={column.key} style={headStyle}>
                            {column.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {form.previousPolicies.length === 0 && (
                        <tr>
                          <td colSpan={POLICY_COLUMNS.length} style={{ ...valueStyle, color: "#7b716c" }}>
                            No existing policies.
                          </td>
                        </tr>
                      )}
                      {form.previousPolicies.map((row, rowIndex) => (
                        <tr key={`${row.policyOrApplicationId}-${rowIndex}`}>
                          {POLICY_COLUMNS.map((column) => (
                            <td key={column.key} style={{ ...valueStyle, minWidth: "110px" }}>
                              <CustomTextField
                                value={row[column.key]}
                                onChange={(e) => setPolicyField(rowIndex, column.key, e.target.value)}
                                fullWidth
                                sx={compactInputSx}
                              />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CustomBox>
              </td>
            </tr>

            <SheetRow label="Reason for referral">{textInput("reasonForReferral", false, true)}</SheetRow>

            <tr>
              <td style={labelStyle}>LA details</td>
              <td style={{ ...valueStyle, padding: 0 }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <tbody>
                    {partyBlock("lifeAssured", "Life Assured Details :")}
                    {partyBlock("proposer", "Proposer Details :")}
                    <tr>
                      <td style={{ ...valueStyle, borderLeft: "none", borderRight: "none" }}>
                        <CustomTextField
                          labelText="Application type"
                          value={form.applicationType}
                          onChange={(e) => setField("applicationType", e.target.value)}
                          fullWidth
                          sx={compactInputSx}
                          data-testid="referral-sheet-applicationType"
                        />
                      </td>
                    </tr>
                    <tr>
                      <td style={{ ...valueStyle, borderLeft: "none", borderRight: "none" }}>
                        <CustomTextField
                          labelText="Profile"
                          value={form.profile}
                          onChange={(e) => setField("profile", e.target.value)}
                          fullWidth
                          sx={compactInputSx}
                          data-testid="referral-sheet-profile"
                        />
                      </td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>

            <SheetRow label="Social check">{textInput("socialCheck", true)}</SheetRow>
            <tr>
              <td style={labelStyle}>Financial and Medical</td>
              <td style={{ ...valueStyle, padding: 0 }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <tbody>
                    <tr>
                      <td style={subHeadStyle}>Financials :</td>
                    </tr>
                    <tr>
                      <td style={valueStyle}>{textInput("financials", true)}</td>
                    </tr>
                    <tr>
                      <td style={subHeadStyle}>Medical</td>
                    </tr>
                    <tr>
                      <td style={valueStyle}>{textInput("medical", true)}</td>
                    </tr>
                    <tr>
                      <td style={subHeadStyle}>Case Facts:</td>
                    </tr>
                    <tr>
                      <td style={valueStyle}>{textInput("caseFacts", true)}</td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
            <SheetRow label="Our recommendation">{textInput("ourRecommendation", true)}</SheetRow>
          </tbody>
        </table>
      </CustomBox>
    </CustomDialog>
  );
}
