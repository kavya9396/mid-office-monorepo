import { useState } from "react";
import { QuickLinksModule } from "@insurance-poc/common/quick-links";
import { pickQuickLinks } from "@insurance-poc/common/quick-link-items";
import { ApplicantProfile } from "@insurance-poc/common/applicant-profile";
import { RETAIL_QUICK_LINKS_CONFIG } from "../config/quickLinks.config";
import { buildQuickLinkItems, withProposalFormLink } from "./cuwQuickLinks";
import { CuwUwPanel } from "../cuw/CuwUwPanel";
import { CuwRaiseGrievanceDialog } from "../cuw/CuwRaiseGrievanceDialog";
import {
  loadCuwSubmittedDecision,
  type CuwClaimAuditSection,
  type CuwDrsRecord,
} from "../../services/drsService";
import type { MmtGrievanceMemberContext } from "../../services/mmtGrievanceService";

const quickLinksConfig = RETAIL_QUICK_LINKS_CONFIG.cuw;

/** The member the grievance dialogs act on; empty ids become `undefined` / `null` as the API expects. */
const toGrievanceContext = (record: CuwDrsRecord, applicationNo: string): MmtGrievanceMemberContext => ({
  applicationNo: record.applicationNo || applicationNo,
  partyId: record.partyId || undefined,
  lifeNumber: record.lifeNumber || undefined,
  transactionId: record.transactionId || null,
});

/** The decision the UW panel starts from: the stored one for a multi-life member, else the DRS one. */
const readInitialSubmittedDecision = (record: CuwDrsRecord, storageKey: string | undefined) => {
  if (storageKey) return loadCuwSubmittedDecision(storageKey) ?? undefined;
  return record.uwData?.submittedDecision;
};

type CuwDecisionSectionProps = {
  record: CuwDrsRecord;
  applicationNo: string;
  memberStorageKey: string | undefined;
  postSubmitUrl: string;
  roleLabel: string;
  /** Requirement Management has unsaved edits: Submit is blocked until they are saved. */
  requirementsDirty: boolean;
  claimAuditOverride: CuwClaimAuditSection | null;
  notify: (message: string) => void;
  onNavigate: (path: string) => void;
};

/** UW panel, Quick Links and the dialogs those links open. */
export const CuwDecisionSection = ({
  record,
  applicationNo,
  memberStorageKey,
  postSubmitUrl,
  roleLabel,
  requirementsDirty,
  claimAuditOverride,
  notify,
  onNavigate,
}: Readonly<CuwDecisionSectionProps>) => {
  const [applicantProfileOpen, setApplicantProfileOpen] = useState(false);
  const [raiseGrievanceOpen, setRaiseGrievanceOpen] = useState(false);
  // Incremented each time a grievance is raised from Quick Links; CuwUwPanel watches this to open Raise Referral
  const [externalGrievanceRaised, setExternalGrievanceRaised] = useState(0);

  const grievanceContext = toGrievanceContext(record, applicationNo);
  const claimAuditSection = claimAuditOverride ?? record.sections.claimAudit;

  return (
    <>
      {/* UW panel: BRE overall decision + case UW decision */}
      <CuwUwPanel
        requirements={record.requirements}
        externalGrievanceRaised={externalGrievanceRaised}
        requirementsDirty={requirementsDirty}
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
          withProposalFormLink(pickQuickLinks(record.quickLinks.items, quickLinksConfig.linkIds), record.quickLinks.proposalFormLink),
          notify,
          quickLinksConfig.dialogLinkIds,
        )}
        title="Quick Links"
        applicationNo={applicationNo}
        roleType={roleLabel || quickLinksConfig.defaultRoleType}
        onNavigate={onNavigate}
        onNotify={notify}
        dialogItemIds={[...quickLinksConfig.dialogLinkIds]}
        onDialogItemClick={(item) => {
          if (item.id === "raise-grievance") setRaiseGrievanceOpen(true);
          else setApplicantProfileOpen(true);
        }}
      />

      <CuwRaiseGrievanceDialog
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
