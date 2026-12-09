import { useMemo, useState } from "react";
import dayjs from "dayjs";
import {
  Calendar,
  CustomBox,
  CustomButton,
  CustomDialog,
  CustomSelect,
  CustomSnackbar,
  CustomTextField,
  CustomTypography,
  CustomTable,
  type Column,
} from "@insurance-poc/ui";
import { getMasterList, RegexPatterns } from "@insurance-poc/utils";
import {
  buildNsdlNotice,
  formatMessage,
  PAN_API_FAILED_MESSAGE,
  PAN_NOT_VALIDATED_MESSAGE,
  PAN_VALIDATION_FAILED_MESSAGE,
  requiredMessage,
  type PanValidationInput,
  type PanValidationResult,
} from "@insurance-poc/common/life-assured";

export type CvtEditApplicantValues = {
  dob: string;
  gender: string;
  residentialStatus: string;
  panNumber: string;
  panFlag: string;
  pranNumber: string;
  identityProof: string;
  ageProof: string;
  addressProof: string;
  communicationPincode: string;
  permanentPincode: string;
};

export type CvtSelectOption = { label: string; value: string };

/** Dropdown sources from session masterData: `gender`, `resident_status`, `misc` (IDENTITY / AGE / ADDRESS). */
export type CvtEditApplicantOptions = {
  gender: CvtSelectOption[];
  residentStatus: CvtSelectOption[];
  identityProof: CvtSelectOption[];
  ageProof: CvtSelectOption[];
  addressProof: CvtSelectOption[];
};

export type CvtEditApplicantDialogProps = {
  onClose: () => void;
  initialValues: CvtEditApplicantValues;
  onSave: (values: CvtEditApplicantValues) => void;
  /** NSDL PAN validation call behind the Revalidate PAN button. */
  onValidatePan?: (input: PanValidationInput) => Promise<PanValidationResult>;
  /** When true, disables editing of DOB and Gender fields (e.g. for restricted product codes). */
  isDobGenderDisabled?: boolean;
};

const MISC_PROOF_TYPE = {
  IDENTITY: "IDENTITY",
  AGE: "AGE",
  ADDRESS: "ADDRESS",
} as const;

const toActiveOptions = (masterType: string, type?: string): CvtSelectOption[] =>
  getMasterList(masterType, type)
    .filter((entry) => entry.isActive === "Y")
    .map((entry) => ({ label: entry.description, value: entry.code }));

type FieldKey = keyof CvtEditApplicantValues;
type FieldErrors = Partial<Record<FieldKey, string>>;

type FieldDef = {
  key: FieldKey;
  label: string;
  select?: keyof CvtEditApplicantOptions;
  type?: "date";
  maxLength?: number;
  numeric?: boolean;
  disabled?: boolean;
};
  
const PERSONAL_KYC_FIELDS: FieldDef[] = [
  { key: "dob", label: "DOB", type: "date" },
  { key: "gender", label: "Gender", select: "gender" },
  { key: "residentialStatus", label: "Residential Status", select: "residentStatus" },
  { key: "panNumber", label: "PAN Number", maxLength: 10 },
  { key: "panFlag", label: "PAN Flag", disabled: true },
  { key: "pranNumber", label: "PRAN Number", maxLength: 12, numeric: true },
  { key: "identityProof", label: "Identity Proof", select: "identityProof" },
  { key: "ageProof", label: "Age Proof", select: "ageProof" },
];

const CONTACT_ADDRESS_FIELDS: FieldDef[] = [
  { key: "addressProof", label: "Address Proof", select: "addressProof" },
  { key: "communicationPincode", label: "Comm. Pincode", maxLength: 6, numeric: true },
  { key: "permanentPincode", label: "Perm. Pincode", maxLength: 6, numeric: true },
];

const LABELS: Record<FieldKey, string> = {
  dob: "DOB",
  gender: "Gender",
  residentialStatus: "Residential Status",
  panNumber: "PAN Number",
  panFlag: "PAN Flag",
  pranNumber: "PRAN Number",
  identityProof: "Identity Proof",
  ageProof: "Age Proof",
  addressProof: "Address Proof",
  communicationPincode: "Comm. Pincode",
  permanentPincode: "Perm. Pincode",
};

const REQUIRED_KEYS: FieldKey[] = [
  "dob",
  "gender",
  "residentialStatus",
  "panNumber",
  "identityProof",
  "ageProof",
  "addressProof",
  "communicationPincode",
  "permanentPincode",
];

const SELECT_KEYS: FieldKey[] = ["gender", "residentialStatus", "identityProof", "ageProof", "addressProof"];

const labelSx = { fontSize: "14px", fontWeight: 400, color: "#444", mb: 1 };
const sectionTitleSx = { color: "#444", fontSize: "14px", fontWeight: 700, mb: 1 };
const errorSx = { color: "#d32f2f", fontSize: "12px", mt: 0.5 };
const gridSx = (gap: number) => ({
  display: "grid",
  gridTemplateColumns: { xs: "1fr", md: "repeat(3, 1fr)" },
  gap,
});

const DATE_VALUE_FORMAT = "YYYY-MM-DD";

const sanitize = (key: FieldKey, value: string): string => {
  if (key === "panNumber") return value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
  if (key === "pranNumber") return value.replace(/\D/g, "").slice(0, 12);
  if (key === "communicationPincode" || key === "permanentPincode") return value.replace(/\D/g, "").slice(0, 6);
  return value;
};

const validate = (values: CvtEditApplicantValues): FieldErrors => {
  const errors: FieldErrors = {};

  REQUIRED_KEYS.forEach((key) => {
    if (!values[key].trim()) errors[key] = requiredMessage(LABELS[key]);
  });
  SELECT_KEYS.forEach((key) => {
    if (!values[key].trim()) errors[key] = `Please select ${LABELS[key]}`;
  });

  if (values.dob) {
    const dob = new Date(values.dob);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (Number.isNaN(dob.getTime())) errors.dob = "Enter a valid DOB";
    else if (dob > today) errors.dob = "DOB cannot be in the future";
  }

  const pan = values.panNumber.trim().toUpperCase();
  if (pan && !RegexPatterns.pan.test(pan)) errors.panNumber = formatMessage(LABELS.panNumber, "pan");

  const pran = values.pranNumber.trim();
  if (pran && !/^\d{12}$/.test(pran)) errors.pranNumber = "PRAN Number must be exactly 12 digits";

  const commPincode = values.communicationPincode.trim();
  if (commPincode && !/^\d{6}$/.test(commPincode)) errors.communicationPincode = "Comm. Pincode must be exactly 6 digits";

  const permPincode = values.permanentPincode.trim();
  if (permPincode && !/^\d{6}$/.test(permPincode)) errors.permanentPincode = "Perm. Pincode must be exactly 6 digits";

  return errors;
};

type Notice = { message: string; severity: "success" | "error" | "warning" | "info" };

const isPanFlagNo = (flag: string): boolean => ["no", "n"].includes(flag.trim().toLowerCase());

const isPanFlagValidated = (flag: string): boolean => ["yes", "y", "verified"].includes(flag.trim().toLowerCase());

/** One edited field shown in the Save confirmation popup. */
type ChangeRow = { field: string; oldValue: string; newValue: string };

type PendingSave = { values: CvtEditApplicantValues; rows: ChangeRow[] };

const CHANGE_COLUMNS: Column<ChangeRow>[] = [
  { key: "field", header: "Field Name", width: "34%" },
  { key: "oldValue", header: "Old Value" },
  { key: "newValue", header: "New Value" },
];

/**
 * Edit dialog of the Retail CVT DRS (fields from `cvt-drs-prototype.html`): Personal & KYC and
 * Contact & Address. Plugged into `LifeAssured` through `renderEditDialog`. UI only: Save hands the
 * values to `onSave`; the API call is integrated later.
 */
export function CvtEditApplicantDialog({
  onClose,
  initialValues,
  onSave,
  onValidatePan,
  isDobGenderDisabled = false,
}: Readonly<CvtEditApplicantDialogProps>) {
  const options = useMemo<CvtEditApplicantOptions>(
    () => ({
      gender: toActiveOptions("gender"),
      residentStatus: toActiveOptions("resident_status"),
      identityProof: toActiveOptions("misc", MISC_PROOF_TYPE.IDENTITY),
      ageProof: toActiveOptions("misc", MISC_PROOF_TYPE.AGE),
      addressProof: toActiveOptions("misc", MISC_PROOF_TYPE.ADDRESS),
    }),
    [],
  );
  const [values, setValues] = useState<CvtEditApplicantValues>(initialValues);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pendingSave, setPendingSave] = useState<PendingSave | null>(null);
  const [validatingPan, setValidatingPan] = useState(false);
  // The last NSDL call failed: Save is allowed without a validated PAN until the next Revalidate result.
  const [panApiFailed, setPanApiFailed] = useState(false);

  const clearError = (key: FieldKey) =>
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });

  const changeValue = (key: FieldKey, rawValue: string) => {
    if (key === "panFlag") return;
    const value = sanitize(key, rawValue);
    setValues((current) => {
      const next = { ...current, [key]: value };
      // Editing PAN Number or DOB after a validation sends the flag back to "No" so the PAN is validated again
      if ((key === "panNumber" || key === "dob") && isPanFlagValidated(current.panFlag)) {
        const changed =
          next.panNumber.trim().toUpperCase() !== current.panNumber.trim().toUpperCase() || next.dob !== current.dob;
        if (changed) next.panFlag = "No";
      }
      return next;
    });
    clearError(key);
  };

  const panUnchangedAndVerified =
    values.panFlag === "Verified" &&
    values.panNumber.trim().toUpperCase() === initialValues.panNumber.trim().toUpperCase() &&
    values.dob === initialValues.dob;

  /** Applies an NSDL result: the PAN flag follows `panValid`, the notice shows the API message. */
  const applyPanResult = (result: PanValidationResult) => {
    setPanApiFailed(Boolean(result.apiFailed));
    if (result.apiFailed) {
      setValues((current) => ({ ...current, panFlag: "No" }));
      setNotice({ message: PAN_API_FAILED_MESSAGE, severity: "info" });
      return;
    }
    if (result.panValid !== undefined) {
      const flag = result.panValid ? "Yes" : "No";
      setValues((current) => ({ ...current, panFlag: flag }));
    }
    const apiMessage = result.message.trim() || (result.panValid === true ? "" : PAN_VALIDATION_FAILED_MESSAGE);
    const text = buildNsdlNotice(apiMessage, result.raisePendcode);
    if (text) setNotice({ message: text, severity: result.panValid === true ? "success" : "error" });
  };

  const handleRevalidatePan = async () => {
    const pan = values.panNumber.trim().toUpperCase();
    if (!pan) {
      setErrors((current) => ({ ...current, panNumber: requiredMessage(LABELS.panNumber) }));
      return;
    }
    if (!RegexPatterns.pan.test(pan)) {
      setErrors((current) => ({ ...current, panNumber: formatMessage(LABELS.panNumber, "pan") }));
      return;
    }
    if (!values.dob) {
      setErrors((current) => ({ ...current, dob: requiredMessage(LABELS.dob) }));
      return;
    }
    clearError("panNumber");
    if (!onValidatePan) return;

    setValidatingPan(true);
    try {
      applyPanResult(await onValidatePan({ panNumber: pan, dob: values.dob }));
    } finally {
      setValidatingPan(false);
    }
  };

  /** Selects show the option label instead of the stored master code; empty values show "-". */
  const toDisplayValue = (field: FieldDef, value: string): string => {
    const text = value.trim();
    if (!text) return "-";
    if (!field.select) return text;
    return options[field.select].find((option) => option.value === text)?.label ?? text;
  };

  const handleSave = () => {
    // Inline field validation first; the PAN-not-validated notice only shows once the fields are valid.
    const nextErrors = validate(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    // PAN flag "No" means the PAN is not validated: revalidate it before saving.
    // An API failure on the last Revalidate never blocks Save.
    if (onValidatePan && isPanFlagNo(values.panFlag) && !panApiFailed) {
      setNotice({ message: PAN_NOT_VALIDATED_MESSAGE, severity: "error" });
      return;
    }

    const nextValues = { ...values, panNumber: values.panNumber.trim().toUpperCase() };
    const rows = [...PERSONAL_KYC_FIELDS, ...CONTACT_ADDRESS_FIELDS]
      .filter((field) => nextValues[field.key].trim() !== initialValues[field.key].trim())
      .map((field) => ({
        field: field.label,
        oldValue: toDisplayValue(field, initialValues[field.key]),
        newValue: toDisplayValue(field, nextValues[field.key]),
      }));
    if (rows.length === 0) {
      setNotice({ message: "No changes to save", severity: "info" });
      return;
    }
    setPendingSave({ values: nextValues, rows });
  };

  const handleConfirmSave = () => {
    if (!pendingSave) return;
    onSave(pendingSave.values);
  };

  const personalKycFields = useMemo<FieldDef[]>(
    () =>
      PERSONAL_KYC_FIELDS.map((field) => {
        if (isDobGenderDisabled && (field.key === "dob" || field.key === "gender")) {
          return { ...field, disabled: true };
        }
        return field;
      }),
    [isDobGenderDisabled],
  );

  const renderField = (field: FieldDef) => {
    const error = errors[field.key];

    if (field.type === "date") {
      return (
        <CustomBox key={field.key}>
          <CustomTypography sx={labelSx}>{field.label}</CustomTypography>
          <Calendar
            value={values[field.key] ? dayjs(values[field.key]) : null}
            onChange={(date) => changeValue(field.key, date?.isValid() ? date.format(DATE_VALUE_FORMAT) : "")}
            disableTodayAndFuture={false}
            maxDate={dayjs()}
            disabled={field.disabled}
            error={Boolean(error)}
          />
          {error && <CustomTypography sx={errorSx}>{error}</CustomTypography>}
        </CustomBox>
      );
    }

    return (
      <CustomBox key={field.key}>
        <CustomTypography sx={labelSx}>{field.label}</CustomTypography>
        {field.select ? (
          <CustomSelect
            value={values[field.key]}
            onChange={(value) => changeValue(field.key, value)}
            options={options[field.select]}
            disabled={field.disabled}
            error={Boolean(error)}
          />
        ) : (
          <CustomTextField
            value={values[field.key]}
            onChange={(event) => changeValue(field.key, event.target.value)}
            disabled={field.disabled}
            error={Boolean(error)}
            htmlInputProps={{
              ...(field.maxLength ? { maxLength: field.maxLength } : {}),
              ...(field.numeric ? { inputMode: "numeric" as const } : {}),
            }}
            fullWidth
          />
        )}
        {error && <CustomTypography sx={errorSx}>{error}</CustomTypography>}
      </CustomBox>
    );
  };

  return (
    <>
      <CustomDialog
        open
        onClose={onClose}
        maxWidth="md"
        title={
          <CustomTypography component="span" sx={{ fontSize: 14, fontWeight: 700 }}>
            EDIT APPLICANT PROFILE
          </CustomTypography>
        }
        actionsSx={{ justifyContent: "center", pb: 2 }}
        actions={
          <>
            <CustomButton
              type="button"
              variant="outlined"
              onClick={() => void handleRevalidatePan()}
              disabled={panUnchangedAndVerified || validatingPan}
              sx={{ px: 4, borderRadius: "50px" }}
            >
              Revalidate PAN
            </CustomButton>
            <CustomButton onClick={handleSave} sx={{ px: 4, borderRadius: "50px" }}>
              Save
            </CustomButton>
          </>
        }
      >
        <CustomBox sx={{ backgroundColor: "#F6F6F6", borderRadius: 2, p: 2 }}>
          <CustomBox>
            <CustomTypography sx={sectionTitleSx}>Personal & KYC</CustomTypography>
            <CustomBox sx={gridSx(1)}>{personalKycFields.map(renderField)}</CustomBox>
          </CustomBox>

          <CustomBox sx={{ my: 2, borderTop: "1px solid rgba(0, 0, 0, 0.12)" }} />

          <CustomBox>
            <CustomTypography sx={sectionTitleSx}>Contact & Address</CustomTypography>
            <CustomBox sx={gridSx(1)}>{CONTACT_ADDRESS_FIELDS.map(renderField)}</CustomBox>
          </CustomBox>
        </CustomBox>
      </CustomDialog>

      <CustomDialog
        open={pendingSave !== null}
        onClose={() => setPendingSave(null)}
        maxWidth="sm"
        fullWidth
        title={
          <CustomTypography component="span" sx={{ fontSize: 14, fontWeight: 700 }}>
            CONFIRM CHANGES
          </CustomTypography>
        }
        actionsSx={{ justifyContent: "center", pb: 2 }}
        actions={
          <>
            <CustomButton
              type="button"
              variant="outlined"
              onClick={() => setPendingSave(null)}
              sx={{ px: 4, borderRadius: "50px" }}
            >
              Cancel
            </CustomButton>
            <CustomButton onClick={handleConfirmSave} sx={{ px: 4, borderRadius: "50px" }}>
              Confirm
            </CustomButton>
          </>
        }
      >
        <CustomTable<ChangeRow>
          columns={CHANGE_COLUMNS}
          data={pendingSave?.rows ?? []}
          getRowId={(row) => row.field}
        />
      </CustomDialog>

      <CustomSnackbar
        open={Boolean(notice)}
        message={notice?.message ?? ""}
        severity={notice?.severity ?? "info"}
        onClose={() => setNotice(null)}
      />
    </>
  );
}

export default CvtEditApplicantDialog;
