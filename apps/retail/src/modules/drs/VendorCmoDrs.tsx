import { useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { ApplicantBanner, type RowDetailsOptions } from "@insurance-poc/common/applicant-banner";
import { ApplicantProfile } from "@insurance-poc/common/applicant-profile";
import { DecisionHistory, type DecisionHistoryRow } from "@insurance-poc/common/cmo";
import { QuickLinksModule } from "@insurance-poc/common/quick-links";
import { RiskCards, type RiskCardData } from "@insurance-poc/common/risk-cards";
import { drsRoutePath } from "@insurance-poc/routes";
import { CustomBox, CustomButton, CustomLoader, CustomSnackbar } from "@insurance-poc/ui";
import { getDrsApplicationNo, getDrsMemberId, getDrsPoolName, getDrsRoleLabel, getDrsRoleType, getSessionUser, readApiErrorMessage } from "@insurance-poc/utils";
import { getRetailDrsTaskConfig } from "../../config/drsTaskConfig";
import { CuwRaiseGrievanceDialog } from "../cuw/CuwRaiseGrievanceDialog";
import { RETAIL_QUICK_LINKS_CONFIG } from "../config/quickLinks.config";
import { CmoViewMedical } from "./CmoViewMedical";
import { buildCmoDecisionSaveBody, readCmoDecisionSection } from "./cmoDecisionSection";
import { buildQuickLinkItems } from "./cuwQuickLinks";
import { useGetCmoDecisionQuery, useSaveCmoDecisionMutation, type CmoVendorTest } from "../../services/cmoDecisionApi";
import { useGetCmoDrsQuery, useGetUsersByRoleQuery } from "../../services/drsApi";
import { useLazyGetRetailMedicalDetailsQuery, useSaveRetailMedicalMutation } from "../../services/medicalApi";

const ASSIGN_TO_ROLE = "CMO";

/** Inbox pool `VENDOR_CMO_ECG_TASK` / `VENDOR_CMO_TMT_TASK` picks the fetch mock. */
function vendorDecisionTest(poolName: string): CmoVendorTest | undefined {
  const pool = poolName.toUpperCase();
  if (pool.includes("TMT")) return "TMT";
  if (pool.includes("ECG")) return "ECG";
  return undefined;
}

const PROFILE_IMAGE_URL = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#302a27"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.2 3.6-7 8-7s8 2.8 8 7z"/></svg>',
)}`;

const BANNER_OPTIONS: RowDetailsOptions = {
  emphasisRowIds: [1],
  valueOnlyRowIds: [0],
  skipFieldNames: ["Name", "App No.", "App No"],
  rowLabels: { 2: "Riders", 3: "Sum at Risk" },
};

const CARD_IDS = ["MEDICAL", "RISK_PARAMETERS"] as const;
const quickLinksConfig = RETAIL_QUICK_LINKS_CONFIG.cmo;

/** Vendor CMO DRS. ECG and TMT both open this screen. */
export function VendorCmoDrs() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { applicationNo: applicationNoParam } = useParams();
  const applicationNo = applicationNoParam?.trim() || getDrsApplicationNo();
  const isMedicalRoute = pathname.toLowerCase().includes("/drs/medical");
  const drsBasePath = applicationNo ? drsRoutePath(applicationNo) : "";
  const medicalPath = applicationNo ? drsRoutePath(applicationNo, "medical") : "";
  const memberId = getDrsMemberId();
  const roleType = getDrsRoleType();
  const taskConfig = getRetailDrsTaskConfig(roleType);
  const drs = useGetCmoDrsQuery(
    {
      applicationNo,
      roleType: taskConfig.roleType,
      screenType: taskConfig.screenType,
      businessType: taskConfig.businessType,
      memberId: memberId || undefined,
    },
    { skip: applicationNo.length === 0 },
  );
  const record = drs.data;
  const pageKind =
    applicationNo.length === 0
      ? "missing-id"
      : drs.isLoading || drs.isUninitialized
        ? "loading"
        : drs.isError || !record
          ? "not-found"
          : "ready";
  const decisionRequest = {
    applicationNumber: record?.applicationNo?.trim() ?? "",
    partyId: record?.partyId?.trim() ?? "",
    vendorTest: vendorDecisionTest(getDrsPoolName()),
  };
  const decision = useGetCmoDecisionQuery(decisionRequest, {
    skip:
      pageKind !== "ready" ||
      decisionRequest.applicationNumber.length === 0 ||
      decisionRequest.partyId.length === 0,
  });
  const [referToSecondOpinion, setReferToSecondOpinion] = useState(false);
  const assignees = useGetUsersByRoleQuery(ASSIGN_TO_ROLE, { skip: !referToSecondOpinion });
  const [decisionRows, setDecisionRows] = useState<DecisionHistoryRow[]>([]);
  const [saveDecision, saveState] = useSaveCmoDecisionMutation();
  const [saveMedical] = useSaveRetailMedicalMutation();
  const [fetchMedical] = useLazyGetRetailMedicalDetailsQuery();
  const [applicantProfileOpen, setApplicantProfileOpen] = useState(false);
  const [raiseGrievanceOpen, setRaiseGrievanceOpen] = useState(false);
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState("");
  const [snackbarSeverity, setSnackbarSeverity] = useState<"success" | "error" | "info">("info");
  const notify = (message: string, severity: "success" | "error" | "info" = "info") => {
    setSnackbarMessage(message);
    setSnackbarSeverity(severity);
    setSnackbarOpen(true);
  };
  const submitDecision = async () => {
    if (!record) return;
    try {
      const result = await saveDecision(buildCmoDecisionSaveBody({
        applicationNumber: record.applicationNo,
        partyId: record.partyId,
        createdBy: getSessionUser()?.username ?? "",
        poolName: record.screenType,
        rows: decisionRows,
        clearAssignTo: false,
      })).unwrap();
      if (result.message.length > 0) notify(result.message, "success");
      await decision.refetch();
    } catch (error: unknown) {
      notify(readApiErrorMessage(error), "error");
    }
  };

  const decisionSection = readCmoDecisionSection(record?.drsData.membersDetails);
  const riskCards: RiskCardData[] =
    pageKind === "ready" && record
      ? CARD_IDS.flatMap((id) => record.riskCards.filter((card) => card.id === id))
      : [];

  const openMedical = (card: RiskCardData) => {
    if (card.id === "MEDICAL" && medicalPath) {
      navigate({ pathname: medicalPath, search });
    }
  };

  return (
    <CustomBox component="main" sx={{ minHeight: "100%", background: "#fff8f3" }}>
      {pageKind === "loading" ? <CustomLoader message="Loading application" /> : null}

      {pageKind === "ready" && record ? (
        <>
          <ApplicantBanner
            name={record.applicantName}
            photoUrl={PROFILE_IMAGE_URL}
            applicationNo={record.applicationNo}
            rowDetails={record.rowDetails}
            rowDetailsOptions={BANNER_OPTIONS}
          />
          {isMedicalRoute ? (
            <CmoViewMedical
              applicationNumber={record.applicationNo}
              partyId={record.partyId}
              applicantKey={memberId || record.applicantName}
              applicantLabel={memberId || record.applicantName}
              onBack={() => navigate({ pathname: drsBasePath, search })}
            />
          ) : (
            <CustomBox sx={{ p: "6px 4px 20px", display: "flex", flexDirection: "column", gap: 1.5 }}>
              <RiskCards cards={riskCards} onView={openMedical} viewCardIds={["MEDICAL"]} />
              <DecisionHistory
                title={decisionSection.title}
                columns={decisionSection.columns}
                rows={decision.data}
                loading={decision.isLoading}
                statusMessage={decision.isError ? readApiErrorMessage(decision.error) : ""}
                assignToOptions={(assignees.data ?? []).flatMap((user) => {
                  const value = user.ntid.trim() || user.value.trim();
                  return value.length > 0 ? [{ label: user.label, value }] : [];
                })}
                assignToLoading={assignees.isLoading}
                assignToMessage={assignees.isError ? readApiErrorMessage(assignees.error) : ""}
                onReferToSecondOpinionChange={setReferToSecondOpinion}
                onRowsChange={setDecisionRows}
                applicationNumber={record.applicationNo}
                partyId={record.partyId}
                onSaveSpecialMedical={async (request) => {
                  const result = await saveMedical(request).unwrap();
                  if (!result.error && result.response_code === 200) await decision.refetch();
                  return result;
                }}
                onFetchMedical={(request) => fetchMedical(request).unwrap()}
                onSaveEditedMedical={(request) => saveMedical(request).unwrap()}
                onRefetchMedical={() =>
                  fetchMedical({
                    applicationNumber: record.applicationNo,
                    partyId: record.partyId,
                  }).unwrap()
                }
                onNotify={notify}
                showActionColumn
              />
              <CustomBox
                sx={{
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                  width: "100%",
                  mt: 1.5,
                  mb: 2.5,
                }}
              >
                <CustomButton
                  variant="contained"
                  disabled={saveState.isLoading}
                  sx={{ borderRadius: "50px" }}
                  onClick={() => {
                    void submitDecision();
                  }}
                >
                  Submit
                </CustomButton>
              </CustomBox>
              <QuickLinksModule
                items={buildQuickLinkItems(quickLinksConfig.items, notify, [
                  "applicant-profile",
                  "raise-grievance",
                ])}
                title="Quick Links"
                applicationNo={applicationNo}
                roleType={getDrsRoleLabel() || quickLinksConfig.defaultRoleType}
                onNavigate={(path) => navigate(path)}
                onNotify={notify}
                dialogItemIds={["applicant-profile", "raise-grievance"]}
                onDialogItemClick={(item) => {
                  if (item.id === "raise-grievance") setRaiseGrievanceOpen(true);
                  else setApplicantProfileOpen(true);
                }}
              />
            </CustomBox>
          )}
        </>
      ) : null}

      {pageKind === "missing-id" ? (
        <CustomBox role="alert" sx={{ p: 2, color: "#302a27", fontSize: "12px" }}>
          Application number is missing.
        </CustomBox>
      ) : null}

      {pageKind === "not-found" ? (
        <CustomBox role="alert" sx={{ p: 2, color: "#302a27", fontSize: "12px" }}>
          No application header was found for {applicationNo}.
        </CustomBox>
      ) : null}

      {pageKind === "ready" && record ? (
        <>
          <CuwRaiseGrievanceDialog
            open={raiseGrievanceOpen}
            onClose={() => setRaiseGrievanceOpen(false)}
            data={record.quickLinks.raiseGrievance}
            context={{
              applicationNo: record.applicationNo || applicationNo,
              partyId: record.partyId || undefined,
              lifeNumber: record.lifeNumber || undefined,
              transactionId: record.transactionId || null,
            }}
            notify={notify}
          />
          <ApplicantProfile
            applicants={record.quickLinks.applicantProfile ?? []}
            memberTabs
            variant="guw"
            open={applicantProfileOpen}
            onClose={() => setApplicantProfileOpen(false)}
          />
        </>
      ) : null}

      <CustomSnackbar
        open={snackbarOpen}
        message={snackbarMessage}
        severity={snackbarSeverity}
        onClose={() => setSnackbarOpen(false)}
        autoHideDuration={2000}
      />
    </CustomBox>
  );
}

export default VendorCmoDrs;
