import { useEffect, useRef, useState } from "react";
import { CustomBox, CustomButton, CustomDialog, CustomSelect, CustomTextField, CustomTypography } from "@insurance-poc/ui";
import { readApiErrorMessage } from "@insurance-poc/utils";

import { MEDICAL_MESSAGES, type MedicalSection } from "../../modules/Medical/medical.config";
import type { MedicalFetchResult } from "../../modules/Medical/medical.mapper";
import type { MedicalSaveRequest, MedicalSaveResponse } from "../../modules/Medical/medical.save";
import { CMO_DECISION_MASTER_EMPTY_MESSAGE, getCmoDecisionOptions } from "./cmoDecisionOptions";
import { SpecialMedicalField, specialMedicalFieldErrors } from "./SpecialMedicalField";
import { labelValuesFromSection, submitSpecialMedicalSave } from "./specialMedicalForm";
import { SPECIAL_MEDICAL_FIELDS_MISSING_MESSAGE, SPECIAL_MEDICAL_MASTER_EMPTY_MESSAGE, specialMedicalSectionForTestCode } from "./specialMedicalOptions";

const REFER_TO_SECOND_OPINION = "refer to 2nd opinion";
const MEDICAL_LOAD_FAILED = "Unable to load the medical details.";
const MEDICAL_NOT_FOUND = "No medical details found for this applicant.";

export type CmoDecisionDraft = {
  remarks: string;
  decision: string;
  assignTo: string;
};

export type FetchMedicalDetails = (request: {
  applicationNumber: string;
  partyId: string;
}) => Promise<MedicalFetchResult | null>;

type EditSpecialMedicalDialogProps = Readonly<{
  open: boolean;
  testCode: string;
  applicationNumber?: string;
  partyId?: string;
  /** Current table values for CMO Remarks, CMO Decision, and Assign To. */
  decision?: CmoDecisionDraft;
  assignToOptions?: readonly { label: string; value: string }[];
  assignToLoading?: boolean;
  assignToMessage?: string;
  /** Fired while the dialog is open so Vendor can load Assign To users. */
  onDecisionChange?: (decision: string) => void;
  /** Latest remarks, decision, and assign-to, written to the same row as the table. */
  onDraftChange?: (decision: CmoDecisionDraft) => void;
  /** Medical fetch for this applicant. The form is filled from the test that matches `testCode`. */
  onFetchMedical?: FetchMedicalDetails;
  /** Updates the fetched test through medical-data/save. */
  onSaveMedical?: (request: MedicalSaveRequest) => Promise<MedicalSaveResponse>;
  /** Runs after the medical save succeeds. The parent stores the CMO fields and refetches medical. */
  onConfirmed?: (decision: CmoDecisionDraft, message: string) => void | Promise<void>;
  onClose: () => void;
}>;

function isReferToSecondOpinion(value: string): boolean {
  return value.trim().toLowerCase().replace(/\s+/g, " ") === REFER_TO_SECOND_OPINION;
}

const EditSpecialMedicalDialog = ({
  open,
  testCode,
  applicationNumber = "",
  partyId = "",
  decision: initialDecision,
  assignToOptions = [],
  assignToLoading = false,
  assignToMessage = "",
  onDecisionChange,
  onDraftChange,
  onFetchMedical,
  onSaveMedical,
  onConfirmed,
  onClose,
}: EditSpecialMedicalDialogProps) => {
  const storedDecision = JSON.stringify(initialDecision ?? { remarks: "", decision: "", assignTo: "" });
  const fetchMedicalRef = useRef(onFetchMedical);
  fetchMedicalRef.current = onFetchMedical;
  const [section, setSection] = useState<MedicalSection | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadMessage, setLoadMessage] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [remarks, setRemarks] = useState("");
  const [decision, setDecision] = useState("");
  const [assignTo, setAssignTo] = useState("");
  const cmoDecisionOptions = getCmoDecisionOptions();
  const missingCmoDecisions = cmoDecisionOptions.length === 0;
  const referToSecondOpinion = isReferToSecondOpinion(decision);
  const assignToLabel = assignToOptions.find((option) => option.value === assignTo)?.label ?? assignTo;

  useEffect(() => {
    if (!open) return;
    const nextDecision = JSON.parse(storedDecision) as CmoDecisionDraft;
    setRemarks(nextDecision.remarks);
    setDecision(nextDecision.decision);
    setAssignTo(nextDecision.assignTo);
    setFieldErrors({});
    setSaveMessage("");
    setLoadMessage("");
    setSection(undefined);
    setFieldValues({});

    const fetchMedical = fetchMedicalRef.current;
    if (!fetchMedical) {
      setLoadMessage(MEDICAL_LOAD_FAILED);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void (async () => {
      try {
        const result = await fetchMedical({
          applicationNumber: applicationNumber.trim(),
          partyId: partyId.trim(),
        });
        if (cancelled) return;
        if (!result) {
          setLoadMessage(MEDICAL_NOT_FOUND);
          return;
        }
        const match = specialMedicalSectionForTestCode(testCode);
        if (!match.section) {
          setLoadMessage(
            match.description.length === 0
              ? SPECIAL_MEDICAL_MASTER_EMPTY_MESSAGE
              : SPECIAL_MEDICAL_FIELDS_MISSING_MESSAGE,
          );
          return;
        }
        const fetched = result.sections.find((item) => item.key === match.section?.key);
        if (!fetched) {
          setLoadMessage(MEDICAL_MESSAGES.sectionNotFound);
          return;
        }
        setSection(fetched);
        setFieldValues(labelValuesFromSection(fetched));
      } catch (reason: unknown) {
        if (!cancelled) setLoadMessage(readApiErrorMessage(reason) || MEDICAL_LOAD_FAILED);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Seed the CMO fields once per open. Confirm writes them back onto the row before close,
    // and that write must not start another fetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, testCode, applicationNumber, partyId]);

  useEffect(() => {
    if (!open) return;
    const nextDecision = JSON.parse(storedDecision) as CmoDecisionDraft;
    setRemarks(nextDecision.remarks);
    setDecision(nextDecision.decision);
    setAssignTo(nextDecision.assignTo);
  }, [open, storedDecision]);

  useEffect(() => {
    if (!open) return;
    onDecisionChange?.(decision);
  }, [open, decision, onDecisionChange]);

  const confirm = async () => {
    if (!section || !onSaveMedical || saving) return;
    const errors = specialMedicalFieldErrors(section, fieldValues);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setSaveMessage(MEDICAL_MESSAGES.validationFailed);
      return;
    }
    setSaving(true);
    setSaveMessage("");
    const result = await submitSpecialMedicalSave({
      section,
      fieldValues,
      applicationNumber,
      partyId,
      save: onSaveMedical,
    });
    if (!result.ok) {
      setSaveMessage(result.message);
      setSaving(false);
      return;
    }
    try {
      await onConfirmed?.({ remarks, decision, assignTo }, result.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <CustomDialog
      open={open}
      onClose={saving ? () => undefined : onClose}
      title={testCode.trim().length > 0 ? `Edit ${testCode.trim()}` : "Edit"}
      maxWidth="md"
      actions={
        <CustomButton
          variant="contained"
          disabled={loading || saving || !section}
          sx={{ minWidth: 82, borderRadius: "18px" }}
          onClick={() => {
            void confirm();
          }}
        >
          Confirm
        </CustomButton>
      }
    >
      {loading ? (
        <CustomTypography sx={{ fontSize: "12px", color: "#302a27" }}>Loading medical details</CustomTypography>
      ) : null}
      {loadMessage.length > 0 ? (
        <CustomTypography sx={{ fontSize: "12px", color: "#A92129" }}>{loadMessage}</CustomTypography>
      ) : null}
      {section ? (
        <CustomBox
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", sm: `repeat(${section.cols}, minmax(0, 1fr))` },
            gap: 2,
          }}
        >
          {section.fields.map(([label, , required]) => (
            <SpecialMedicalField
              key={`${section.key}-${label}`}
              section={section}
              label={label}
              configRequired={Boolean(required)}
              value={fieldValues[label] ?? ""}
              error={fieldErrors[label]}
              onChange={(next) => {
                setFieldValues((current) => ({ ...current, [label]: next }));
                setFieldErrors((current) => {
                  if (!current[label]) return current;
                  const rest = { ...current };
                  delete rest[label];
                  return rest;
                });
              }}
            />
          ))}
        </CustomBox>
      ) : null}
      {section ? (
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
              onDraftChange?.({ remarks: next, decision, assignTo });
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
              onDraftChange?.({ remarks, decision: value, assignTo });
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
                onDraftChange?.({ remarks, decision, assignTo: value });
              }}
            />
          ) : (
            <CustomTextField labelText="Assign To" fullWidth value={assignToLabel} disabled />
          )}
        </CustomBox>
      ) : null}
      {saveMessage.length > 0 ? (
        <CustomTypography sx={{ mt: 2, fontSize: "12px", color: "#9a2529" }}>{saveMessage}</CustomTypography>
      ) : null}
    </CustomDialog>
  );
};

export default EditSpecialMedicalDialog;
