import { useState } from "react";
import { CustomBox, CustomButton } from "@insurance-poc/ui";

import CmoHoldDialog from "./CmoHoldDialog";

type CmoDecisionActionsProps = Readonly<{
  saveDisabled: boolean;
  onSubmit: () => void;
}>;

/** Hold + Submit controls shared by HO / Ref / Vendor CMO screens. */
export function CmoDecisionActions({ saveDisabled, onSubmit }: CmoDecisionActionsProps) {
  const [holdOpen, setHoldOpen] = useState(false);

  return (
    <>
      <CustomBox
        sx={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 1.5,
          width: "100%",
          mt: 1.5,
          mb: 2.5,
        }}
      >
        <CustomButton
          variant="outlined"
          onClick={() => setHoldOpen(true)}
          sx={{
            borderRadius: "50px",
            minWidth: 88,
            borderColor: "#e45f14",
            color: "#e45f14",
            fontWeight: "bold",
            "&:hover": { borderColor: "#c94f0d", background: "rgba(228, 95, 20, 0.06)" },
          }}
        >
          Hold
        </CustomButton>
        <CustomButton variant="contained" disabled={saveDisabled} sx={{ borderRadius: "50px" }} onClick={onSubmit}>
          Submit
        </CustomButton>
      </CustomBox>
      <CmoHoldDialog open={holdOpen} onClose={() => setHoldOpen(false)} />
    </>
  );
}