import type { ReactNode } from "react";
import Typography from "@mui/material/Typography";
import { ClaimAudit } from "@insurance-poc/common/claim-audit";
import { GrievanceHistory } from "@insurance-poc/common/grievance-history";
import { SpecialRemarks } from "@insurance-poc/common/special-remarks";
import { UwGuidelines } from "@insurance-poc/common/uw-guidelines";
import { CustomBox, CustomDialog } from "@insurance-poc/ui";
import type { SearchApplicationDialogSections } from "./mapDialogSections";

export type SearchApplicationSectionDialogKey =
  | "grievanceHistory"
  | "claimAudit"
  | "uwGuidelines"
  | "specialRemarks";

const dialogTitle = (text: ReactNode) => (
  <Typography component="span" sx={{ fontSize: 12, fontWeight: 800 }}>
    {text}
  </Typography>
);

type Props = {
  sections: SearchApplicationDialogSections;
  open: SearchApplicationSectionDialogKey | null;
  onClose: () => void;
};

/** Read-only section dialogs for Search Application (no Validate / Save actions). */
export function SearchApplicationSectionDialogs({ sections, open, onClose }: Readonly<Props>) {
  const { grievanceHistory, claimAudit, specialRemarks, uwGuidelines } = sections;

  return (
    <>
      <CustomDialog
        open={open === "grievanceHistory"}
        onClose={onClose}
        title={dialogTitle(grievanceHistory.title)}
        maxWidth="xl"
        fullWidth
      >
        <CustomBox sx={{ p: 1 }}>
          <GrievanceHistory
            title=""
            columns={grievanceHistory.columns}
            rows={grievanceHistory.rows}
            paginationDisabled
          />
        </CustomBox>
      </CustomDialog>

      <CustomDialog
        open={open === "claimAudit"}
        onClose={onClose}
        title={dialogTitle(claimAudit.title)}
        maxWidth="lg"
        fullWidth
      >
        <CustomBox sx={{ p: 1 }}>
          <ClaimAudit
            variant="readonly"
            rows={claimAudit.rows}
            columnHeaders={claimAudit.columnHeaders}
          />
        </CustomBox>
      </CustomDialog>

      <CustomDialog
        open={open === "specialRemarks"}
        onClose={onClose}
        title={dialogTitle(specialRemarks.title)}
        maxWidth="md"
        fullWidth
      >
        <CustomBox sx={{ p: 1 }}>
          <SpecialRemarks
            variant="readonly"
            rows={specialRemarks.rows}
            columnHeaders={specialRemarks.columnHeaders}
          />
        </CustomBox>
      </CustomDialog>

      <CustomDialog
        open={open === "uwGuidelines"}
        onClose={onClose}
        title={dialogTitle(uwGuidelines.title)}
        maxWidth="lg"
        fullWidth
      >
        <CustomBox sx={{ p: 1 }}>
          {uwGuidelines.rows.length === 0 ? (
            <Typography
              component="p"
              data-testid="uw-guidelines-empty"
              sx={{ color: "#7b716c", fontSize: "12px", textAlign: "center", py: 3 }}
            >
              No data available
            </Typography>
          ) : (
            <UwGuidelines
              variant="readonly"
              rows={uwGuidelines.rows}
              onClose={onClose}
              showFooterActions={false}
            />
          )}
        </CustomBox>
      </CustomDialog>
    </>
  );
}