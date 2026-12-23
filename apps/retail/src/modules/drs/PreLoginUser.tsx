import { useMemo, useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  CustomBox,
  CustomButton,
  CustomDialog,
  CustomLoader,
  CustomSelect,
  CustomSnackbar,
  CustomTabs,
  CustomTextField,
  CustomTypography,
  DeleteIcon,
  type TabItem,
} from "@insurance-poc/ui";
import {
  clearDrsTaskIds,
  getDrsRoleLabel,
  getDrsTaskIds,
  getMasterList,
  getSessionUser,
  readApiErrorMessage,
} from "@insurance-poc/utils";
import {
  ApplicantBanner,
  type BannerRowDetail,
} from "@insurance-poc/common/applicant-banner";
import { QuickLinksModule, type QuickLinkItem } from "@insurance-poc/common/quick-links";
import { pickQuickLinks } from "@insurance-poc/common/quick-link-items";
import {
  RequirementMgmt,
  isNewRequirement,
  type RequirementItem,
} from "@insurance-poc/common/requirement-mgmt";
import { FieldCard } from "@insurance-poc/common/field-card";
import { getRetailDrsTaskConfig } from "../../config/drsTaskConfig";
import { useCompleteRetailTaskMutation } from "../../services/completeTaskApi";
import {
  useGetPreLoginDrsQuery,
  useSavePreLoginRequirementsMutation,
  useSavePreLoginUwDecisionMutation,
} from "../../services/drsApi";
import { CUW_LOB, type PreLoginDecision, type PreLoginUwDecisionRequest } from "../../services/drsService";
import { RETAIL_QUICK_LINKS_CONFIG } from "../config/quickLinks.config";
import { withProposalFormLink } from "./cuwQuickLinks";
import { requirementStatusOrder, requirementStatusVariants } from "./requirementData";

// Requirement rows are saved through `useSavePreLoginRequirementsMutation` (PUT `drs-data`, per customer).

// Row 0 is the member line (Name / App No. are shown in the banner header); row 1 is the product line (bold); row 2 is Riders.
const quickLinksConfig = RETAIL_QUICK_LINKS_CONFIG.preLogin;

/**
 * Quick links shown on the PreLogin DRS. Requirement Management opens a dialog; Proposal Form & Documents opens the DRS link
 * in a new tab. Previous Policies comes from the DRS `subSections` (same id and page as the other DRS screens).
 */
const PRELOGIN_QUICK_LINKS: QuickLinkItem[] = [
  { id: "proposal-documents", label: "View Documents" },
  { id: "requirement-mgmt", label: "Requirement Management" },
];

/** `rowDetails` field holding the Pre Login ID (shown in the banner label). */
const PRELOGIN_ID_FIELD = "Pre Login ID";

function findRowDetailValue(rowDetails: BannerRowDetail[] | undefined, fieldName: string): string {
  for (const row of rowDetails ?? []) {
    const field = row.fields.find((item) => item.name === fieldName);
    if (field) return String(field.value ?? "").trim();
  }
  return "";
}

function readQueryError(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    if ("error" in error && typeof error.error === "string" && error.error.length > 0) {
      return error.error;
    }
    if ("message" in error && typeof error.message === "string" && error.message.length > 0) {
      return error.message;
    }
  }
  return "Unable to load the Retail DRS.";
}

type PreLoginTab = "personal" | "medical";

const PRELOGIN_TABS: TabItem<PreLoginTab>[] = [
  { key: "personal", label: "Personal" },
  { key: "medical", label: "Medical" },
];

/** Decision sent to the complete-task API once the PreLogin decision is saved. */
const PRELOGIN_SUBMIT_DECISION = "CLS_TASK";

/** `misc` master `type` holding the PreLogin decision options. */
const PRELOGIN_DECISION_MISC_TYPE = "PRELOGIN_TERM_DESC";

type DecisionErrorKey = "financialDecision" | "medicalDecision" | "uwRemarks";

const DECISION_REQUIRED_MESSAGES: Record<DecisionErrorKey, string> = {
  financialDecision: "Financial Decision is required.",
  medicalDecision: "Medical Decision is required.",
  uwRemarks: "UW Remarks is required.",
};

/** Financial Decision, Medical Decision and UW Remarks are mandatory on Submit. */
function validateDecision(decision: PreLoginDecision): Partial<Record<DecisionErrorKey, string>> {
  const errors: Partial<Record<DecisionErrorKey, string>> = {};
  for (const key of Object.keys(DECISION_REQUIRED_MESSAGES) as DecisionErrorKey[]) {
    if (decision[key].trim().length === 0) errors[key] = DECISION_REQUIRED_MESSAGES[key];
  }
  return errors;
}

function DecisionField({
  label,
  required = false,
  children,
}: Readonly<{ label: string; required?: boolean; children: ReactNode }>) {
  return (
    <CustomBox sx={{ px: 2, py: 1.5, borderRight: "1px solid #e4dedb", minWidth: 0 }}>
      <CustomTypography sx={{ mb: 0.75, fontSize: "12px", fontWeight: 700, color: "#7b716c" }}>
        {label}
        {required && (
          <CustomBox component="span" sx={{ color: "#9A2529", ml: 0.25 }}>
            *
          </CustomBox>
        )}
      </CustomTypography>
      {children}
    </CustomBox>
  );
}

// Placeholder profile image (inline SVG).

/** Retail DRS for `roleType` `PRE_LOGIN_CUW_TASK`. */
const PreLoginUser = () => {
  const { applicationNo: applicationNoParam } = useParams();
  const applicationNo = applicationNoParam?.trim() ?? "";
  const navigate = useNavigate();
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);
  const [requirementOpen, setRequirementOpen] = useState(false);

  const decisionOptions = useMemo(
    () =>
      getMasterList("misc", PRELOGIN_DECISION_MISC_TYPE)
        .filter((entry) => entry.isActive === "Y")
        .map((entry) => ({
          label: entry.description,
          value: entry.code,
        })),
    [],
  );
  const [activeTab, setActiveTab] = useState<PreLoginTab>("personal");
  const [activeMemberId, setActiveMemberId] = useState("");
  // User edits of the decision fields, per member (`customerDetailId`); untouched fields show the fetched values.
  const [decisionEdits, setDecisionEdits] = useState<Record<string, Partial<PreLoginDecision>>>({});
  // Inline errors of the decision fields of the member being shown (set on Submit).
  const [decisionErrors, setDecisionErrors] = useState<Partial<Record<DecisionErrorKey, string>>>({});

  // The `:applicationNo` route param carries the PreLogin ID for this screen.
  const drs = useGetPreLoginDrsQuery({ preloginId: applicationNo }, {
    skip: applicationNo.length === 0,
    // Always hit the DRS API when the screen mounts instead of serving the cached result.
    refetchOnMountOrArgChange: true,
  });
  const preLoginId = findRowDetailValue(drs.data?.rowDetails, PRELOGIN_ID_FIELD);
  const [savePreLoginRequirements] = useSavePreLoginRequirementsMutation();
  const [savePreLoginUwDecision, { isLoading: isSavingDecision }] = useSavePreLoginUwDecisionMutation();
  const [completeRetailTask, completeRetailTaskState] = useCompleteRetailTaskMutation();

  const handleSaveRequirements = async (updatedRequirements: RequirementItem[]) => {
    if (!activeMember) return;
    try {
      await savePreLoginRequirements({
        preloginId: applicationNo,
        customerDetailId: activeMember.customerDetailId,
        requirements: updatedRequirements,
        initialRequirements: activeMember.requirements,
      }).unwrap();
      setSnackbarMessage("Requirements saved successfully.");
    } catch (reason: unknown) {
      setSnackbarMessage(readApiErrorMessage(reason) || "Failed to save requirements.");
    }
  };

  if (drs.isLoading) {
    return <CustomLoader message="Loading application" />;
  }

  if (drs.isError || !drs.data) {
    return (
      <CustomBox sx={{ p: 2 }}>
        <CustomTypography>{readQueryError(drs.error)}</CustomTypography>
      </CustomBox>
    );
  }

  const memberTabs: TabItem<string>[] = drs.data.members.map((member) => ({
    key: member.customerDetailId,
    label: member.tabLabel,
  }));
  const activeMember = drs.data.members.find((member) => member.customerDetailId === activeMemberId) ?? drs.data.members[0];
  if (!activeMember) {
    return (
      <CustomBox sx={{ p: 2 }}>
        <CustomTypography>No members found for this Pre Login ID.</CustomTypography>
      </CustomBox>
    );
  }
  const decision: PreLoginDecision = { ...activeMember.decision, ...decisionEdits[activeMember.customerDetailId] };
  const updateDecision = (patch: Partial<PreLoginDecision>) => {
    setDecisionEdits((current) => ({
      ...current,
      [activeMember.customerDetailId]: { ...current[activeMember.customerDetailId], ...patch },
    }));
    // An edited field drops its own error.
    setDecisionErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch) as DecisionErrorKey[]) delete next[key];
      return next;
    });
  };

  const handleMemberChange = (memberId: string) => {
    setActiveMemberId(memberId);
    setDecisionErrors({});
  };

  const handleSubmitDecision = async () => {
    if (isSavingDecision || completeRetailTaskState.isLoading) return;
    const errors = validateDecision(decision);
    setDecisionErrors(errors);
    if (Object.keys(errors).length > 0) return;
    // uw-decision first; the complete-task API is called only when it succeeds.
    const taskConfig = getRetailDrsTaskConfig("PRE_LOGIN_CUW_TASK");
    const { taskId, instanceId } = getDrsTaskIds();
    const uwDecisionPayload: PreLoginUwDecisionRequest = {
      applicationNo: drs.data.applicationNo,
      lob: CUW_LOB,
      level: "member",
      partyId: activeMember.partyId,
      roleType: taskConfig.roleType,
      screenType: taskConfig.screenType ?? "PRELOGIN",
      decision: "",
      financialDecision: decision.financialDecision,
      medicalDecision: decision.medicalDecision,
      uwRemarks: decision.uwRemarks.trim(),
      userId: getSessionUser()?.username ?? "",
      ...(taskId ? { taskId } : {}),
      ...(instanceId ? { instanceId } : {}),
    };
    console.log("[PreLoginUser] Submit - uw-decision request:", uwDecisionPayload);
    try {
      const uwDecision = await savePreLoginUwDecision(uwDecisionPayload).unwrap();
      console.log("[PreLoginUser] Submit - uw-decision response:", uwDecision);
    } catch (reason: unknown) {
      setSnackbarMessage(readApiErrorMessage(reason) || "Failed to submit decision.");
      return;
    }

    // The decision is saved; now close the task (the Pre Login ID is the `appNo`) and go back to the inbox.
    try {
      await completeRetailTask({
        appNo: applicationNo,
        decision: PRELOGIN_SUBMIT_DECISION,
        remarks: decision.uwRemarks.trim(),
      }).unwrap();
      clearDrsTaskIds();
      void navigate("/inbox", { replace: true });
    } catch (reason: unknown) {
      setSnackbarMessage(readApiErrorMessage(reason) || "Unable to complete the task.");
    }
  };

  return (
    <CustomBox
      sx={{
        position: "relative",
        minHeight: "100%",
        p: 2,
        display: "flex",
        gap: 2,
        flexDirection: "column",
      }}
    >
      <ApplicantBanner
        name={drs.data.applicantName}
        photoUrl={drs.data.photoUrl ?? undefined}
        photoPreview={Boolean(drs.data.photoUrl)}
        showAvatar
        applicationNo={drs.data.applicationNo}
        applicationLabel={`Pre Login ID - ${preLoginId || "-"}`}
        rowDetails={drs.data.rowDetails}
      />

      <QuickLinksModule
        items={withProposalFormLink(
          [...PRELOGIN_QUICK_LINKS, ...pickQuickLinks(drs.data.quickLinkItems, quickLinksConfig.linkIds)],
          drs.data.proposalFormLink,
        ).map((item) =>
          item.id === "proposal-documents" && !item.href
            ? { ...item, onClick: () => setSnackbarMessage("No documents available") }
            : item,
        )}
        applicationNo={applicationNo}
        roleType={getDrsRoleLabel()}
        onNavigate={(path) => {
          void navigate(path);
        }}
        onNotify={(message) => setSnackbarMessage(message)}
        title="Quick Links"
        dialogItemIds={["requirement-mgmt"]}
        onDialogItemClick={() => setRequirementOpen(true)}
      />

      <CustomDialog
        open={requirementOpen}
        onClose={() => setRequirementOpen(false)}
        title="Requirement Management"
        maxWidth="xl"
        fullWidth
      >
        <CustomBox sx={{ p: 1 }}>
          <RequirementMgmt
            applicationKey={`${applicationNo}:${activeMember.customerDetailId}`}
            requirements={activeMember.requirements}
            statusOrder={requirementStatusOrder}
            statusVariants={requirementStatusVariants}
            fieldOptions={{
              profile: drs.data.profileOptions,
            }}
            addButton={{
              label: "+ Add Requirement",
              onClick: () => console.log("Add Requirement clicked"),
            }}
            rowActions={[
              {
                key: "delete",
                label: "Remove requirement",
                icon: <DeleteIcon width={16} height={16} />,
                tone: "danger",
                hidden: (row) => !isNewRequirement(row),
                onClick: (row, { removeRow }) => {
                  console.log("Delete requirement", row.id);
                  removeRow();
                },
              },
            ]}
            onSave={handleSaveRequirements}
          />
        </CustomBox>
      </CustomDialog>

      {memberTabs.length > 1 && (
        <CustomTabs tabs={memberTabs} value={activeMember.customerDetailId} onChange={handleMemberChange} sx={{ alignSelf: "center" }} />
      )}

      <CustomTabs tabs={PRELOGIN_TABS} value={activeTab} onChange={setActiveTab} sx={{ alignSelf: "center" }} />

      {activeTab === "personal" && (
        <CustomBox sx={{ borderRadius: "8px", "&& > *": { backgroundColor: "#ffffff" } }}>
          <FieldCard title="Personal" fields={activeMember.personalFields} columns={5} />
        </CustomBox>
      )}

      {activeTab === "medical" && (
        <CustomBox sx={{ borderRadius: "8px", "&& > *": { backgroundColor: "#ffffff" } }}>
          <FieldCard title="Medical" fields={activeMember.medicalFields} columns={3} />
        </CustomBox>
      )}

      <CustomBox
        component="section"
        aria-label="PreLogin Decision"
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "1fr 1fr 1fr 2fr auto" },
          alignItems: "stretch",
          border: "1px solid #e4dedb",
          borderLeft: (theme) => `4px solid ${theme.palette.primary.main}`,
          borderRadius: "10px",
          backgroundColor: "#ffffff",
          overflow: "hidden",
        }}
      >
        <DecisionField label="Approval Required">
          <CustomTextField
            fullWidth
            value={decision.approvalRequired || "-"}
            disabled={true}
            sx={{
              "& .MuiOutlinedInput-root.Mui-disabled": { backgroundColor: "#f5f2ef" },
            }}
          />
        </DecisionField>

        <DecisionField label="Financial Decision" required>
          <CustomSelect
            placeholder="Select Decision"
            options={decisionOptions}
            value={decision.financialDecision}
            onChange={(value) => updateDecision({ financialDecision: value })}
            error={Boolean(decisionErrors.financialDecision)}
            helperText={decisionErrors.financialDecision}
          />
        </DecisionField>

        <DecisionField label="Medical Decision" required>
          <CustomSelect
            placeholder="Select Decision"
            options={decisionOptions}
            value={decision.medicalDecision}
            onChange={(value) => updateDecision({ medicalDecision: value })}
            error={Boolean(decisionErrors.medicalDecision)}
            helperText={decisionErrors.medicalDecision}
          />
        </DecisionField>

        <DecisionField label="UW Remarks" required>
          <CustomTextField
            fullWidth
            multiline
            // minRows={2}
            placeholder="Enter remarks"
            value={decision.uwRemarks}
            onChange={(event) => updateDecision({ uwRemarks: event.target.value })}
            error={Boolean(decisionErrors.uwRemarks)}
            helperText={decisionErrors.uwRemarks}
          />
        </DecisionField>

        <CustomBox sx={{ px: 2, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <CustomButton
            disabled={isSavingDecision || completeRetailTaskState.isLoading}
            onClick={() => void handleSubmitDecision()}
          >
            Submit
          </CustomButton>
        </CustomBox>
      </CustomBox>

      <CustomSnackbar
        open={Boolean(snackbarMessage)}
        message={snackbarMessage ?? ""}
        onClose={() => setSnackbarMessage(null)}
      />
    </CustomBox>
  );
};

export default PreLoginUser;
