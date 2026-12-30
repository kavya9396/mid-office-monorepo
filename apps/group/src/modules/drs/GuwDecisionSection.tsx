import { useState } from "react";
import { QuickLinksModule } from "@insurance-poc/common/quick-links";
import { pickQuickLinks } from "@insurance-poc/common/quick-link-items";
import { ApplicantProfile } from "@insurance-poc/common/applicant-profile";
import { GROUP_QUICK_LINKS_CONFIG } from "../config/quickLinks.config";
import { buildQuickLinkItems, withProposalFormLink } from "./guwQuickLinks";
import { GuwUwPanel } from "../guw/GuwUwPanel";
import { GuwRaiseGrievanceDialog } from "../guw/GuwRaiseGrievanceDialog";
import {
  loadGuwSubmittedDecision,
  type GuwClaimAuditSection,
  type GuwDrsRecord,
} from "../../services/drsService";
import type { MmtGrievanceMemberContext } from "../../services/mmtGrievanceService";

const quickLinksConfig = GROUP_QUICK_LINKS_CONFIG.guw;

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
  /** Requirement Management has unsaved edits: Submit is blocked until they are saved. */
  requirementsDirty: boolean;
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
  requirementsDirty,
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
      {/* UW panel: BRE overall decision + case UW decision */}
      <GuwUwPanel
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
