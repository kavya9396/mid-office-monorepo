import { useEffect, useRef, useState } from "react";
import { CustomBox, CustomButton, CustomDialog, CustomTypography } from "@insurance-poc/ui";
import { readApiErrorMessage } from "@insurance-poc/utils";

import { MEDICAL_MESSAGES, type MedicalSection } from "../../modules/Medical/medical.config";
import type { MedicalFetchResult } from "../../modules/Medical/medical.mapper";
import type { MedicalSaveRequest, MedicalSaveResponse } from "../../modules/Medical/medical.save";
import { CmoDecisionFields } from "./CmoDecisionFields";
import { SpecialMedicalField, specialMedicalFieldErrors } from "./SpecialMedicalField";
import { labelValuesFromSection, submitSpecialMedicalSave } from "./specialMedicalForm";
import { resolveSpecialMedicalEditSectionForRow } from "./specialMedicalOptions";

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
  /** cmo-decision row fields; used to map section keys such as `personal_report` (not only `testCode`). */
  rowFields?: Readonly<Record<string, string>>;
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

type SectionLoadResult = { section?: MedicalSection; message?: string };

async function loadSpecialMedicalSection(
  fetchMedical: FetchMedicalDetails,
  applicationNumber: string,
  partyId: string,
  testCode: string,
): Promise<SectionLoadResult> {
  const result = await fetchMedical({
    applicationNumber: applicationNumber.trim(),
    partyId: partyId.trim(),
  });
  if (!result) return { message: MEDICAL_NOT_FOUND };
  const match = specialMedicalSectionForTestCode(testCode);
  if (!match.section) {
    return {
      message:
        match.description.length === 0
          ? SPECIAL_MEDICAL_MASTER_EMPTY_MESSAGE
          : SPECIAL_MEDICAL_FIELDS_MISSING_MESSAGE,
    };
  }
  const matchedKey = match.section.key;
  const fetched = result.sections.find((item) => item.key === matchedKey);
  if (!fetched) return { message: MEDICAL_MESSAGES.sectionNotFound };
  return { section: fetched };
}

const EditSpecialMedicalDialog = ({
  open,
  testCode,
  rowFields,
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
        const loaded = await loadSpecialMedicalSection(fetchMedical, applicationNumber, partyId, testCode);
        if (cancelled) return;
        if (!loaded.section) {
          setLoadMessage(loaded.message ?? MEDICAL_LOAD_FAILED);
          return;
        }
        const resolved = resolveSpecialMedicalEditSectionForRow(result, rowFields ?? { testCode });
        if (!resolved.section) {
          setLoadMessage(resolved.errorMessage ?? MEDICAL_MESSAGES.sectionNotFound);
          return;
        }
        setSection(resolved.section);
        setFieldValues(labelValuesFromSection(resolved.section));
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
  }, [open, testCode, rowFields, applicationNumber, partyId]);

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
        <CmoDecisionFields
          remarks={remarks}
          decision={decision}
          assignTo={assignTo}
          assignToLabel={assignToLabel}
          assignToOptions={assignToOptions}
          assignToLoading={assignToLoading}
          assignToMessage={assignToMessage}
          onRemarksChange={(next) => {
            setRemarks(next);
            onDraftChange?.({ remarks: next, decision, assignTo });
          }}
          onDecisionSelect={(value) => {
            setDecision(value);
            onDraftChange?.({ remarks, decision: value, assignTo });
          }}
          onAssignToSelect={(value) => {
            setAssignTo(value);
            onDraftChange?.({ remarks, decision, assignTo: value });
          }}
        />
      ) : null}
      {saveMessage.length > 0 ? (
        <CustomTypography sx={{ mt: 2, fontSize: "12px", color: "#9a2529" }}>{saveMessage}</CustomTypography>
      ) : null}
    </CustomDialog>
  );
};

export default EditSpecialMedicalDialog;
