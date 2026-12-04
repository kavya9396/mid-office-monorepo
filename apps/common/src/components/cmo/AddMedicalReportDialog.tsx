import { useEffect, useMemo, useRef, useState } from "react";
import {
  CustomBox,
  CustomButton,
  CustomDialog,
  CustomSelect,
  CustomTextField,
  CustomTypography,
} from "@insurance-poc/ui";
import { MEDICAL_MESSAGES } from "../../modules/Medical/medical.config";
import {
  type MedicalSaveRequest,
  type MedicalSaveResponse,
} from "../../modules/Medical/medical.save";

import { CMO_DECISION_MASTER_EMPTY_MESSAGE, getCmoDecisionOptions } from "./cmoDecisionOptions";
import type { CmoDecisionDraft } from "./EditSpecialMedicalDialog";
import { SpecialMedicalField, specialMedicalFieldErrors } from "./SpecialMedicalField";
import { draftFromSpecialMedical, findSpecialMedicalSection, submitSpecialMedicalSave } from "./specialMedicalForm";
import { getSpecialMedicalOptions, SPECIAL_MEDICAL_FIELDS_MISSING_MESSAGE, SPECIAL_MEDICAL_MASTER_EMPTY_MESSAGE } from "./specialMedicalOptions";

const REFER_TO_SECOND_OPINION = "refer to 2nd opinion";

function isReferToSecondOpinion(value: string): boolean {
  return value.trim().toLowerCase().replace(/\s+/g, " ") === REFER_TO_SECOND_OPINION;
}

export type AddedCmoDecision = CmoDecisionDraft & {
  medicalTest: string;
  sectionKey: string;
};

type MedicalReportDraft = {
  medicalTest: string;
  testDate: string;
  findings: string;
  examineeName: string;
  examineeAge: string;
  diagnosticCentreName: string;
  doctorName: string;
  doctorRegistrationNo: string;
  remarks: string;
  /** Every field from the matched Special Medical section, keyed by its label. */
  values?: Readonly<Record<string, string>>;
};

type AddMedicalReportDialogProps = Readonly<{
  open: boolean;
  onClose: () => void;
  onSave: (draft: MedicalReportDraft) => void;
  applicationNumber?: string;
  partyId?: string;
  /** Saves the selected special-medical form through medical-data/save. */
  onSaveSpecialMedical?: (request: MedicalSaveRequest) => Promise<MedicalSaveResponse>;
  onSpecialMedicalSaved?: (message: string, decision?: AddedCmoDecision) => void;
  /** Vendor CMO only. Shows CMO Remarks, CMO Decision, and Assign To with the test form. */
  showCmoDecisionFields?: boolean;
  assignToOptions?: readonly { label: string; value: string }[];
  assignToLoading?: boolean;
  assignToMessage?: string;
  /** Fired while a Vendor decision is selected so Assign To users can load. */
  onCmoDecisionChange?: (decision: string) => void;
  /** Writes the three CMO fields onto the one row this medical test belongs to. */
  onCmoDraftChange?: (decision: AddedCmoDecision) => void;
  /** Current draft for the selected medical test, so the dialog matches the table and edit dialog. */
  readCmoDraft?: (medicalTest: string, sectionKey: string) => CmoDecisionDraft | undefined;
  /** Changes whenever a row's remarks, decision, or assign-to changes. */
  draftRevision?: string;
}>;

const dialogTitle = (specialMedical: string) => {
  if (specialMedical) return `Add Special Medical Test - ${specialMedical}`;
  return "Add Medical Report";
};

const AddMedicalReportDialog = ({
  open,
  onClose,
  onSave,
  applicationNumber = "",
  partyId = "",
  onSaveSpecialMedical,
  onSpecialMedicalSaved,
  showCmoDecisionFields = false,
  assignToOptions = [],
  assignToLoading = false,
  assignToMessage = "",
  onCmoDecisionChange,
  onCmoDraftChange,
  readCmoDraft,
  draftRevision = "",
}: AddMedicalReportDialogProps) => {
  const [specialMedical, setSpecialMedical] = useState("");
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [remarks, setRemarks] = useState("");
  const [decision, setDecision] = useState("");
  const [assignTo, setAssignTo] = useState("");
  const cmoDecisionOptions = getCmoDecisionOptions();
  const missingCmoDecisions = cmoDecisionOptions.length === 0;
  const referToSecondOpinion = isReferToSecondOpinion(decision);
  const assignToLabel = assignToOptions.find((option) => option.value === assignTo)?.label ?? assignTo;
  const readCmoDraftRef = useRef(readCmoDraft);
  readCmoDraftRef.current = readCmoDraft;
  const specialMedicalOptions = useMemo(() => (open ? getSpecialMedicalOptions() : []), [open]);
  const specialSection = useMemo(
    () => findSpecialMedicalSection(specialMedical),
    [specialMedical],
  );

  const missingMasterData = open && specialMedicalOptions.length === 0;
  const missingMedicalFields = specialMedical.length > 0 && !specialSection;
  const specialMedicalMessage = missingMasterData
    ? SPECIAL_MEDICAL_MASTER_EMPTY_MESSAGE
    : missingMedicalFields
      ? SPECIAL_MEDICAL_FIELDS_MISSING_MESSAGE
      : undefined;

  const reset = () => {
    setSpecialMedical("");
    setFieldValues({});
    setFieldErrors({});
    setSaving(false);
    setSaveMessage("");
    setRemarks("");
    setDecision("");
    setAssignTo("");
  };

  useEffect(() => {
    if (!open || !showCmoDecisionFields || !specialSection) return;
    onCmoDecisionChange?.(decision);
  }, [open, showCmoDecisionFields, specialSection, decision, onCmoDecisionChange]);

  useEffect(() => {
    if (!open || !showCmoDecisionFields || !specialSection) return;
    const linked = readCmoDraftRef.current?.(specialMedical, specialSection.key);
    if (!linked) return;
    setRemarks(linked.remarks);
    setDecision(linked.decision);
    setAssignTo(linked.assignTo);
  }, [open, showCmoDecisionFields, specialSection, specialMedical, draftRevision]);

  const publishDraft = (next: CmoDecisionDraft) => {
    if (!showCmoDecisionFields || !specialSection) return;
    onCmoDraftChange?.({
      medicalTest: specialMedical,
      sectionKey: specialSection.key,
      ...next,
    });
  };

  const saveSpecialMedical = async () => {
    if (!specialSection) return;
    const errors = specialMedicalFieldErrors(specialSection, fieldValues);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setSaveMessage(MEDICAL_MESSAGES.validationFailed);
      return;
    }
    if (!onSaveSpecialMedical) {
      onSave(draftFromSpecialMedical(specialMedical, fieldValues));
      reset();
      return;
    }
    setSaving(true);
    setSaveMessage("");
    const result = await submitSpecialMedicalSave({
      section: specialSection,
      fieldValues,
      applicationNumber,
      partyId,
      save: onSaveSpecialMedical,
    });
    setSaving(false);
    if (!result.ok) {
      setSaveMessage(result.message);
      return;
    }
    const savedMessage = result.message;
    const savedDecision: AddedCmoDecision | undefined = showCmoDecisionFields
      ? {
          medicalTest: specialMedical,
          sectionKey: specialSection.key,
          remarks,
          decision,
          assignTo,
        }
      : undefined;
    reset();
    onSpecialMedicalSaved?.(savedMessage, savedDecision);
  };

  const close = () => {
    reset();
    onClose();
  };

  return (
    <CustomDialog
      open={open}
      onClose={close}
      title={dialogTitle(specialMedical)}
      maxWidth="md"
      actions={
        specialSection ? (
          <CustomButton
            variant="contained"
            disabled={saving}
            sx={{ minWidth: 82, borderRadius: "18px" }}
            onClick={() => {
              void saveSpecialMedical();
            }}
          >
            Save
          </CustomButton>
        ) : null
      }
    >
      <CustomBox>
        <CustomSelect
          label="Special Medical (Optional)"
          placeholder={missingMasterData ? SPECIAL_MEDICAL_MASTER_EMPTY_MESSAGE : "Select"}
          fullWidth
          disabled={missingMasterData}
          error={Boolean(specialMedicalMessage)}
          helperText={specialMedicalMessage}
          value={specialMedical}
          options={specialMedicalOptions}
          onChange={(value) => {
            setSpecialMedical(value);
            setFieldValues({});
            setFieldErrors({});
            setSaveMessage("");
            const section = findSpecialMedicalSection(value);
            const linked = section ? readCmoDraft?.(value, section.key) : undefined;
            setRemarks(linked?.remarks ?? "");
            setDecision(linked?.decision ?? "");
            setAssignTo(linked?.assignTo ?? "");
          }}
        />
      </CustomBox>

      {specialSection ? (
        <CustomBox
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", sm: `repeat(${specialSection.cols}, minmax(0, 1fr))` },
            gap: 2,
            mt: 2,
          }}
        >
          {specialSection.fields.map(([label, , required]) => (
            <SpecialMedicalField
              key={`${specialSection.key}-${label}`}
              section={specialSection}
              label={label}
              configRequired={Boolean(required)}
              value={fieldValues[label] ?? ""}
              error={fieldErrors[label]}
              onChange={(next) => {
                setFieldValues((current) => ({ ...current, [label]: next }));
                setFieldErrors((current) => {
                  if (!current[label]) return current;
                  const next = { ...current };
                  delete next[label];
                  return next;
                });
              }}
            />
          ))}
        </CustomBox>
      ) : null}

      {showCmoDecisionFields && specialSection ? (
        <CustomBox
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", sm: "repeat(3, minmax(0, 1fr))" },
            gap: 2,
            mt: 2,
          }}
        >
          <CustomTextField
            labelText="CMO Remarks"
            fullWidth
            placeholder="Enter CMO remarks"
            value={remarks}
            onChange={(event) => {
              const next = event.target.value;
              setRemarks(next);
              publishDraft({ remarks: next, decision, assignTo });
            }}
          />
          <CustomSelect
            label="CMO Decision"
            fullWidth
            placeholder={missingCmoDecisions ? CMO_DECISION_MASTER_EMPTY_MESSAGE : "Select decision"}
            disabled={missingCmoDecisions}
            error={missingCmoDecisions}
            helperText={missingCmoDecisions ? CMO_DECISION_MASTER_EMPTY_MESSAGE : undefined}
            value={decision}
            options={cmoDecisionOptions}
            onChange={(value) => {
              setDecision(value);
              publishDraft({ remarks, decision: value, assignTo });
            }}
          />
          {referToSecondOpinion ? (
            <CustomSelect
              label="Assign To"
              fullWidth
              placeholder={assignToLoading ? "Loading" : "Select"}
              disabled={assignToLoading}
              error={assignToMessage.length > 0}
              helperText={assignToMessage || undefined}
              value={assignTo}
              options={[...assignToOptions]}
              onChange={(value) => {
                setAssignTo(value);
                publishDraft({ remarks, decision, assignTo: value });
              }}
            />
          ) : (
            <CustomTextField labelText="Assign To" fullWidth value={assignToLabel} disabled />
          )}
        </CustomBox>
      ) : null}

      {saveMessage.length > 0 ? (
        <CustomTypography sx={{ mt: 2, fontSize: "12px", color: "#9a2529" }}>
          {saveMessage}
        </CustomTypography>
      ) : null}
    </CustomDialog>
  );
};

export default AddMedicalReportDialog;
export type { MedicalReportDraft };
