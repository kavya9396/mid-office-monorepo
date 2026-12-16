import { CustomBox, CustomSelect, CustomTextField } from "@insurance-poc/ui";

import {
  CMO_DECISION_MASTER_EMPTY_MESSAGE,
  getCmoDecisionOptions,
  isReferToSecondOpinion,
} from "./cmoDecisionOptions";

type CmoDecisionFieldsProps = Readonly<{
  remarks: string;
  decision: string;
  assignTo: string;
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
  let assignToPlaceholder = "—";
  if (referToSecondOpinion) {
    assignToPlaceholder = assignToLoading ? "Loading" : "Select";
  }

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
        onChange={(value) => {
          onDecisionSelect(value);
          if (!isReferToSecondOpinion(value)) onAssignToSelect("");
        }}
      />
      <CustomSelect
        label="Assign To"
        fullWidth
        placeholder={assignToPlaceholder}
        disabled={!referToSecondOpinion || assignToLoading}
        error={referToSecondOpinion && assignToMessage.length > 0}
        helperText={referToSecondOpinion ? assignToMessage || undefined : undefined}
        value={referToSecondOpinion ? assignTo : ""}
        options={referToSecondOpinion ? [...assignToOptions] : []}
        onChange={onAssignToSelect}
      />
    </CustomBox>
  );
}
