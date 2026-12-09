import { useState } from "react";
import Box from "@mui/material/Box";
import { CustomTable, type Column } from "@insurance-poc/ui";
import { QuickLinksModule } from "@insurance-poc/common/quick-links";
import { filterQuickLinks } from "@insurance-poc/common/quick-link-items";
import { ApplicantProfile } from "@insurance-poc/common/applicant-profile";
import { GROUP_QUICK_LINKS_CONFIG } from "../config/quickLinks.config";
import { buildQuickLinkItems, withProposalFormLink } from "./guwQuickLinks";
import { GuwUwPanel } from "../guw/GuwUwPanel";
import { GuwRaiseGrievanceDialog } from "../guw/GuwRaiseGrievanceDialog";
import {
  loadGuwSubmittedDecision,
  type GuwClaimAuditSection,
  type GuwDrsRecord,
  type ReferralDecisionHistoryRow,
} from "../../services/drsService";
import type { MmtGrievanceMemberContext } from "../../services/mmtGrievanceService";

// Underwriting Decision History columns (same as the HOD / Sr UW referral page).
const DECISION_HISTORY_COLUMNS: Column<ReferralDecisionHistoryRow>[] = [
  { key: "userName", header: "User Name", width: "12%" },
  { key: "userRole", header: "User Role", width: "10%" },
  { key: "firstUwDecision", header: "UW Decision", width: "12%" },
  { key: "firstUwRemarks", header: "UW Remarks", width: "19%" },
  { key: "date", header: "Date", width: "11%" },
  { key: "financialDecision", header: "Financial Decision", width: "12%" },
  { key: "medicalDecision", header: "Medical Decision", width: "12%" },
  { key: "smokerStatus", header: "Smoker Status", width: "12%" },
  { key: "referralReason", header: "Referral Reason", width: "14%" },
  { key: "referralRemarks", header: "Referral Remarks", width: "18%" },
];

const quickLinksConfig = GROUP_QUICK_LINKS_CONFIG.guw;

const DIALOG_ITEM_IDS = ["applicant-profile", "raise-grievance"];

/** The member the grievance dialogs act on; empty ids become `undefined` / `null` as the API expects. */
const toGrievanceContext = (record: GuwDrsRecord, applicationNo: string): MmtGrievanceMemberContext => ({
  applicationNo: record.applicationNo || applicationNo,
  partyId: record.partyId || undefined,
  lifeNumber: record.lifeNumber || undefined,
  transactionId: record.transactionId || null,
});

/** The decision the UW panel starts from: the stored one for a multi-life member, else the DRS one. */
const readInitialSubmittedDecision = (record: GuwDrsRecord, storageKey: string | undefined) => {
  if (storageKey) return loadGuwSubmittedDecision(storageKey) ?? undefined;
  return record.uwData?.submittedDecision;
};

type GuwDecisionSectionProps = {
  record: GuwDrsRecord;
  applicationNo: string;
  memberStorageKey: string | undefined;
  postSubmitUrl: string;
  roleLabel: string;
  historyRows: ReferralDecisionHistoryRow[];
  claimAuditOverride: GuwClaimAuditSection | null;
  notify: (message: string) => void;
  onNavigate: (path: string) => void;
};

/** Decision history, UW panel, Quick Links and the dialogs those links open. */
export const GuwDecisionSection = ({
  record,
  applicationNo,
  memberStorageKey,
  postSubmitUrl,
  roleLabel,
  historyRows,
  claimAuditOverride,
  notify,
  onNavigate,
}: Readonly<GuwDecisionSectionProps>) => {
  const [applicantProfileOpen, setApplicantProfileOpen] = useState(false);
  const [raiseGrievanceOpen, setRaiseGrievanceOpen] = useState(false);
  // Incremented each time a grievance is raised from Quick Links; GuwUwPanel watches this to open Raise Referral
  const [externalGrievanceRaised, setExternalGrievanceRaised] = useState(0);

  const grievanceContext = toGrievanceContext(record, applicationNo);
  const claimAuditSection = claimAuditOverride ?? record.sections.claimAudit;

  return (
    <>
      {/* Underwriting Decision History */}
      <Box sx={{ p: "4px 12px 0" }}>
        <CustomTable<ReferralDecisionHistoryRow>
          title="Underwriting Decision History"
          columns={DECISION_HISTORY_COLUMNS}
          data={historyRows}
        />
      </Box>

      {/* UW panel: BRE overall decision + case UW decision */}
      <GuwUwPanel
        requirements={record.requirements}
        externalGrievanceRaised={externalGrievanceRaised}
        grievance={{
          context: grievanceContext,
          data: record.quickLinks.raiseGrievance,
          requirements: record.requirements,
        }}
        products={record.products}
        applicationNo={applicationNo}
        drsApplicationNo={record.applicationNo}
        caseType={record.caseType}
        partyId={record.partyId}
        storageKey={memberStorageKey}
        requiredValidations={{
          claimAuditRowIds: claimAuditSection.rows.map((row) => row.id),
          specialRemarksRowIds: record.sections.specialRemarks.rows.map((row) => row.id),
        }}
        redirectUrl={postSubmitUrl}
        breOverallDecision={record.uwData?.breOverallDecision}
        breOverallRemarks={record.uwData?.breOverallRemarks}
        initialSubmittedDecision={readInitialSubmittedDecision(record, memberStorageKey)}
        referralSheet={record.referralSheet}
        onDecisionSubmit={(_decision: string, _remarks: string) => {
          // Submit API handler to be wired
        }}
      />

      {/* Quick Links */}
      <QuickLinksModule
        items={buildQuickLinkItems(
          withProposalFormLink(filterQuickLinks(record.quickLinks.items, DIALOG_ITEM_IDS), record.quickLinks.proposalFormLink),
          notify,
          DIALOG_ITEM_IDS,
        )}
        title="Quick Links"
        applicationNo={applicationNo}
        roleType={roleLabel || quickLinksConfig.defaultRoleType}
        onNavigate={onNavigate}
        onNotify={notify}
        dialogItemIds={DIALOG_ITEM_IDS}
        onDialogItemClick={(item) => {
          if (item.id === "raise-grievance") setRaiseGrievanceOpen(true);
          else setApplicantProfileOpen(true);
        }}
      />

      <GuwRaiseGrievanceDialog
        open={raiseGrievanceOpen}
        onClose={() => setRaiseGrievanceOpen(false)}
        data={record.quickLinks.raiseGrievance}
        context={grievanceContext}
        requirements={record.requirements}
        notify={notify}
        onRaised={(count) => setExternalGrievanceRaised((prev) => prev + count)}
      />

      <ApplicantProfile
        applicants={record.quickLinks.applicantProfile ?? []}
        memberTabs
        variant="guw"
        open={applicantProfileOpen}
        onClose={() => setApplicantProfileOpen(false)}
      />
    </>
  );
};
