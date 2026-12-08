import { CustomBox, CustomSelect, CustomTextField } from "@insurance-poc/ui";

import { CMO_DECISION_MASTER_EMPTY_MESSAGE, getCmoDecisionOptions } from "./cmoDecisionOptions";

const REFER_TO_SECOND_OPINION = "refer to 2nd opinion";

function isReferToSecondOpinion(value: string): boolean {
  return value.trim().toLowerCase().replaceAll(/\s+/g, " ") === REFER_TO_SECOND_OPINION;
}

type CmoDecisionFieldsProps = Readonly<{
  remarks: string;
  decision: string;
  assignTo: string;
  assignToLabel: string;
  assignToOptions: readonly { label: string; value: string }[];
  assignToLoading: boolean;
  assignToMessage: string;
  onRemarksChange: (value: string) => void;
  onDecisionSelect: (value: string) => void;
  onAssignToSelect: (value: string) => void;
}>;

export function CmoDecisionFields({
  remarks,
  decision,
  assignTo,
  assignToLabel,
  assignToOptions,
  assignToLoading,
  assignToMessage,
  onRemarksChange,
  onDecisionSelect,
  onAssignToSelect,
}: Readonly<CmoDecisionFieldsProps>) {
  const cmoDecisionOptions = getCmoDecisionOptions();
  const missingCmoDecisions = cmoDecisionOptions.length === 0;
  const referToSecondOpinion = isReferToSecondOpinion(decision);

  return (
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
        onChange={(event) => onRemarksChange(event.target.value)}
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
        onChange={onDecisionSelect}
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
          onChange={onAssignToSelect}
        />
      ) : (
        <CustomTextField labelText="Assign To" fullWidth value={assignToLabel} disabled />
      )}
    </CustomBox>
  );
}
