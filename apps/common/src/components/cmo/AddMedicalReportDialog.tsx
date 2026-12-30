import { useEffect, useMemo, useRef, useState } from "react";
import { CustomBox, CustomButton, CustomDialog, CustomSelect, CustomTypography } from "@insurance-poc/ui";
import { MEDICAL_MESSAGES } from "../../modules/Medical/medical.config";
import {
  type MedicalSaveRequest,
  type MedicalSaveResponse,
} from "../../modules/Medical/medical.save";

import { CmoDecisionFields } from "./CmoDecisionFields";
import type { CmoDecisionDraft } from "./EditSpecialMedicalDialog";
import { SpecialMedicalField, specialMedicalFieldErrors } from "./SpecialMedicalField";
import { draftFromSpecialMedical, findSpecialMedicalSection, submitSpecialMedicalSave } from "./specialMedicalForm";
import { isReferToSecondOpinion } from "./cmoDecisionOptions";
import type { DecisionHistoryRow } from "./types";
import type { CmoMemberProfile } from "./cmoMemberProfiles";
import {
  filterSpecialMedicalOptions,
  getSpecialMedicalOptions,
  occupiedSpecialMedicalSlots,
  SPECIAL_MEDICAL_FIELDS_MISSING_MESSAGE,
  SPECIAL_MEDICAL_MASTER_EMPTY_MESSAGE,
  SPECIAL_MEDICAL_NONE_REMAINING_MESSAGE,
} from "./specialMedicalOptions";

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
  /** Hide special tests already in the decision table. Defaults to on unless CMO decision fields are shown (Vendor). */
  hideAddedTests?: boolean;
  assignToOptions?: readonly { label: string; value: string }[];
  assignToLoading?: boolean;
  assignToMessage?: string;
  /** Fired while a Vendor decision is selected so Assign To users can load. */
  onCmoDecisionChange?: (decision: string) => void;
  /** Current draft for the selected medical test, so the dialog matches the table and edit dialog. */
  readCmoDraft?: (medicalTest: string, sectionKey: string) => CmoDecisionDraft | undefined;
  /** Changes whenever a row's remarks, decision, or assign-to changes. */
  draftRevision?: string;
  /** HO / Ref CMO: current decision rows (from cmo-decision fetch) used to hide duplicate special tests in Add. */
  decisionTableRows?: readonly DecisionHistoryRow[];
  /** DRS members for Add; when length > 1 shows Select Profile and scopes the special-test filter. */
  memberProfiles?: readonly CmoMemberProfile[];
}>;

const dialogTitle = (specialMedical: string) => {
  if (specialMedical) return `Add Special Medical Test - ${specialMedical.replaceAll("_", " ")}`;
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
  hideAddedTests = !showCmoDecisionFields,
  assignToOptions = [],
  assignToLoading = false,
  assignToMessage = "",
  onCmoDecisionChange,
  readCmoDraft,
  draftRevision = "",
  decisionTableRows = [],
  memberProfiles = [],
}: Readonly<AddMedicalReportDialogProps>) => {
  const [specialMedical, setSpecialMedical] = useState("");
  const [selectedProfilePartyId, setSelectedProfilePartyId] = useState("");
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [remarks, setRemarks] = useState("");
  const [decision, setDecision] = useState("");
  const [assignTo, setAssignTo] = useState("");
  const readCmoDraftRef = useRef(readCmoDraft);
  readCmoDraftRef.current = readCmoDraft;
  const showProfileSelect = memberProfiles.length > 1;
  const savePartyId = useMemo(() => {
    if (memberProfiles.length === 1) return memberProfiles[0]?.partyId ?? "";
    if (showProfileSelect) return selectedProfilePartyId.trim();
    return partyId.trim();
  }, [memberProfiles, showProfileSelect, selectedProfilePartyId, partyId]);

  useEffect(() => {
    if (!open) return;
    if (memberProfiles.length === 1) {
      setSelectedProfilePartyId(memberProfiles[0]?.partyId ?? "");
      return;
    }
    if (memberProfiles.length > 1) {
      setSelectedProfilePartyId((current) => {
        if (current && memberProfiles.some((profile) => profile.partyId === current)) return current;
        return memberProfiles[0]?.partyId ?? "";
      });
      return;
    }
    setSelectedProfilePartyId(partyId.trim());
  }, [open, memberProfiles, partyId]);

  const profileOptions = useMemo(
    () => memberProfiles.map((profile) => ({ label: profile.memberType, value: profile.partyId })),
    [memberProfiles],
  );

  const masterSpecialMedicalOptions = useMemo(() => (open ? getSpecialMedicalOptions() : []), [open]);
  const specialMedicalOptions = useMemo(() => {
    if (!open) return [];
    if (!hideAddedTests) return masterSpecialMedicalOptions;
    return filterSpecialMedicalOptions(
      masterSpecialMedicalOptions,
      occupiedSpecialMedicalSlots(decisionTableRows),
      savePartyId,
    );
  }, [open, hideAddedTests, masterSpecialMedicalOptions, decisionTableRows, savePartyId]);
  const specialSection = useMemo(
    () => findSpecialMedicalSection(specialMedical),
    [specialMedical],
  );

  const missingMasterData = open && masterSpecialMedicalOptions.length === 0;
  const noSpecialMedicalRemaining =
    open && hideAddedTests && masterSpecialMedicalOptions.length > 0 && specialMedicalOptions.length === 0;
  const missingMedicalFields = specialMedical.length > 0 && !specialSection;
  let specialMedicalPlaceholder = "Select";
  if (missingMasterData) {
    specialMedicalPlaceholder = SPECIAL_MEDICAL_MASTER_EMPTY_MESSAGE;
  } else if (noSpecialMedicalRemaining) {
    specialMedicalPlaceholder = SPECIAL_MEDICAL_NONE_REMAINING_MESSAGE;
  }
  let specialMedicalMessage: string | undefined;
  if (missingMasterData) {
    specialMedicalMessage = SPECIAL_MEDICAL_MASTER_EMPTY_MESSAGE;
  } else if (noSpecialMedicalRemaining) {
    specialMedicalMessage = SPECIAL_MEDICAL_NONE_REMAINING_MESSAGE;
  } else if (missingMedicalFields) {
    specialMedicalMessage = SPECIAL_MEDICAL_FIELDS_MISSING_MESSAGE;
  }

  useEffect(() => {
    if (!open || specialMedical.length === 0) return;
    if (specialMedicalOptions.some((option) => option.value === specialMedical)) return;
    setSpecialMedical("");
    setFieldValues({});
    setFieldErrors({});
    setSaveMessage("");
    setRemarks("");
    setDecision("");
    setAssignTo("");
  }, [open, specialMedical, specialMedicalOptions]);

  useEffect(() => {
    if (!open || !showProfileSelect) return;
    if (specialMedical.length === 0) return;
    if (specialMedicalOptions.some((option) => option.value === specialMedical)) return;
    setSpecialMedical("");
    setFieldValues({});
    setFieldErrors({});
    setSaveMessage("");
    setRemarks("");
    setDecision("");
    setAssignTo("");
  }, [open, showProfileSelect, specialMedical, specialMedicalOptions, selectedProfilePartyId]);

  const reset = () => {
    setSpecialMedical("");
    setSelectedProfilePartyId("");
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

  const saveSpecialMedical = async () => {
    if (!specialSection) return;
    const errors = specialMedicalFieldErrors(specialSection, fieldValues);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setSaveMessage(MEDICAL_MESSAGES.validationFailed);
      return;
    }
    if (savePartyId.length === 0) {
      setSaveMessage("Select a profile before saving.");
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
      partyId: savePartyId,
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
          assignTo: isReferToSecondOpinion(decision) ? assignTo : "",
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
      <CustomBox
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", sm: showProfileSelect ? "1fr 1fr" : "1fr" },
          gap: 2,
        }}
      >
        <CustomSelect
          label="Special Medical (Optional)"
          placeholder={specialMedicalPlaceholder}
          fullWidth
          disabled={missingMasterData || noSpecialMedicalRemaining}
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
        {showProfileSelect ? (
          <CustomSelect
            label="Select Profile"
            placeholder="Select"
            fullWidth
            value={selectedProfilePartyId}
            options={profileOptions}
            onChange={(value) => {
              setSelectedProfilePartyId(value);
              setSaveMessage("");
            }}
          />
        ) : null}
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
        <CmoDecisionFields
          remarks={remarks}
          decision={decision}
          assignTo={assignTo}
          assignToOptions={assignToOptions}
          assignToLoading={assignToLoading}
          assignToMessage={assignToMessage}
          onRemarksChange={setRemarks}
          onDecisionSelect={setDecision}
          onAssignToSelect={setAssignTo}
        />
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
