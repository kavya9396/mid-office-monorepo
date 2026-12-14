import { useEffect, useMemo, useState } from "react";
import { CustomBox, CustomButton, CustomDialog, CustomSelect, CustomTextField } from "@insurance-poc/ui";

import { CMO_HOLD_MASTER_EMPTY_MESSAGE, getCmoHoldReasonOptions } from "./cmoHoldOptions";

type CmoHoldDialogProps = Readonly<{
  open: boolean;
  onClose: () => void;
}>;

const CmoHoldDialog = ({ open, onClose }: CmoHoldDialogProps) => {
  const [holdReason, setHoldReason] = useState("");
  const [cmoRemarks, setCmoRemarks] = useState("");

  const holdReasonOptions = useMemo(() => (open ? getCmoHoldReasonOptions() : []), [open]);
  const missingHoldReasons = open && holdReasonOptions.length === 0;

  useEffect(() => {
    if (!open) return;
    setHoldReason("");
    setCmoRemarks("");
  }, [open]);

  const close = () => {
    onClose();
  };

  return (
    <CustomDialog
      open={open}
      onClose={close}
      title="Hold"
      maxWidth="sm"
      actions={
        <CustomButton variant="contained" sx={{ minWidth: 82, borderRadius: "18px" }}>
          Save
        </CustomButton>
      }
    >
      <CustomBox sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <CustomSelect
          label="Hold Reasons"
          placeholder={missingHoldReasons ? CMO_HOLD_MASTER_EMPTY_MESSAGE : "Select"}
          fullWidth
          disabled={missingHoldReasons}
          error={missingHoldReasons}
          helperText={missingHoldReasons ? CMO_HOLD_MASTER_EMPTY_MESSAGE : undefined}
          value={holdReason}
          options={holdReasonOptions}
          onChange={setHoldReason}
        />
        <CustomTextField
          labelText="CMO Remarks"
          fullWidth
          placeholder="Enter CMO remarks"
          value={cmoRemarks}
          onChange={(event) => setCmoRemarks(event.target.value)}
        />
      </CustomBox>
    </CustomDialog>
  );
};

export default CmoHoldDialog;