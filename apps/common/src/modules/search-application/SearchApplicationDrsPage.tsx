import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import {
  CustomButton,
  CustomDialog,
  CustomLoader,
  CustomSnackbar,
  CustomTabs,
} from "@insurance-poc/ui";
import { searchApplicationRoutePath } from "@insurance-poc/routes";
import { ApplicantBanner } from "../../components/Header/ApplicantBanner";
import { RiskCards, type RiskCardData } from "../../components/RiskCards";
import { BreCard } from "../../components/BreCard";
import { DecisionComparisonTable } from "../../components/DecisionBar";
import { PreIssuanceRequests } from "../../components/PreIssuanceRequests";
import { PendingStatus } from "../../components/PendingStatus";
import { SdtDecisionRow } from "../../components/SdtDecisionRow";
import {
  SearchApplicationSectionDialogs,
  type SearchApplicationSectionDialogKey,
} from "./SearchApplicationSectionDialogs";
import {
  RequirementMgmt,
  requirementStatusOrder,
  requirementStatusVariants,
} from "../../components/Requirement Mgmt/RequirementMgmt";
import { QuickLinksModule } from "../quick-links/QuickLinksModule";
import { filterQuickLinks } from "../quick-links/quickLinkItems";
import { ApplicantProfile } from "../../components/Quick Links/ApplicantProfile";
import Medical from "../Medical/Medical";
import type { MedicalFetchResult } from "../Medical/medical.mapper";
import { Financial } from "../Financial/Financial";
import type { FinancialSection } from "../Financial/financial.config";
import {
  fetchSearchApplicationDrs,
  type SearchApplicationRecord,
} from "./searchApplicationService";
import {
  fetchSearchApplicationFinancial,
  fetchSearchApplicationMedical,
} from "./searchApplicationSubPageService";
import {
  SEARCH_APPLICATION_DIALOG_LINK_IDS,
  SEARCH_APPLICATION_ROLE_LABEL,
  withProposalFormLink,
  withSearchApplicationSource,
} from "./searchApplicationQuickLinks";

type PageState =
  | { kind: "loading" }
  | { kind: "missing-id" }
  | { kind: "not-found" }
  | { kind: "ready"; record: SearchApplicationRecord };

type SubPageFetchState<T> =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; data: T };

type DialogKey =
  | "breDetail"
  | "requirements"
  | "applicantProfile"
  | null;

export function SearchApplicationDrsPage() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { applicationNo: applicationNoParam } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const memberParam = searchParams.get("member");
  const selectMember = (id: string) => {
    const next = new URLSearchParams(searchParams);
    next.set("member", id);
    setSearchParams(next, { replace: true });
  };

  const applicationNo =
    applicationNoParam?.trim() || searchParams.get("applicationNo")?.trim() || "";

  const isFinancialRoute = pathname.toLowerCase().includes("/search-application/financial");
  const isMedicalRoute = pathname.toLowerCase().includes("/search-application/medical");

  const financialPath = applicationNo ? searchApplicationRoutePath(applicationNo, "financial") : "";
  const medicalPath = applicationNo ? searchApplicationRoutePath(applicationNo, "medical") : "";

  const [page, setPage] = useState<PageState>({ kind: "loading" });
  const [activeDialog, setActiveDialog] = useState<DialogKey>(null);
  const [sectionDialog, setSectionDialog] = useState<SearchApplicationSectionDialogKey | null>(null);
  const [requirementStatus, setRequirementStatus] = useState("");
  const [notice, setNotice] = useState("");
  const [financialFetch, setFinancialFetch] = useState<SubPageFetchState<FinancialSection[]>>({ kind: "idle" });
  const [medicalFetch, setMedicalFetch] = useState<SubPageFetchState<MedicalFetchResult | null>>({ kind: "idle" });

  const partyId = page.kind === "ready" ? page.record.partyId : "";

  // The applicant banner is sticky, so sub-pages need its height to keep their own sticky
  // navigation and scroll targets from sliding underneath it.
  const rootRef = useRef<HTMLDivElement>(null);
  const [bannerHeight, setBannerHeight] = useState(0);
  useEffect(() => {
    const banner = rootRef.current?.querySelector<HTMLElement>('[data-testid="applicant-banner"]');
    if (!banner) return;
    const update = () => setBannerHeight(banner.offsetHeight);
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(banner);
    return () => observer.disconnect();
  }, [page.kind]);

  useEffect(() => {
    if (!applicationNo) {
      setPage({ kind: "missing-id" });
      return;
    }
    let active = true;
    setPage({ kind: "loading" });
    void fetchSearchApplicationDrs(applicationNo).then((record) => {
      if (!active) return;
      setPage(record ? { kind: "ready", record } : { kind: "not-found" });
    });
    return () => {
      active = false;
    };
  }, [applicationNo]);

  // View Financial: call the Financial fetch API when the Financial sub-page opens.
  useEffect(() => {
    if (!isFinancialRoute || !applicationNo || !partyId) {
      setFinancialFetch({ kind: "idle" });
      return;
    }
    let active = true;
    setFinancialFetch({ kind: "loading" });
    fetchSearchApplicationFinancial({ applicationNumber: applicationNo, partyId })
      .then((data) => {
        if (active) setFinancialFetch({ kind: "ready", data });
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setFinancialFetch({
          kind: "error",
          message: reason instanceof Error ? reason.message : "Unable to load the financial details.",
        });
      });
    return () => {
      active = false;
    };
  }, [isFinancialRoute, applicationNo, partyId]);

  // View Medical: call the Medical fetch API when the Medical sub-page opens.
  useEffect(() => {
    if (!isMedicalRoute || !applicationNo || !partyId) {
      setMedicalFetch({ kind: "idle" });
      return;
    }
    let active = true;
    setMedicalFetch({ kind: "loading" });
    fetchSearchApplicationMedical({ applicationNumber: applicationNo, partyId })
      .then((data) => {
        if (active) setMedicalFetch({ kind: "ready", data });
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setMedicalFetch({
          kind: "error",
          message: reason instanceof Error ? reason.message : "Unable to load the medical details.",
        });
      });
    return () => {
      active = false;
    };
  }, [isMedicalRoute, applicationNo, partyId]);

  const handleBackToInbox = () => {
    void navigate(-1);
  };

  const openCardPage = (card: RiskCardData) =>
    navigate({
      pathname: card.id === "MEDICAL" ? medicalPath : financialPath,
      search,
    });

  if (page.kind === "loading") {
    return <CustomLoader message="Loading application details..." height="100%" />;
  }

  if (page.kind === "missing-id" || page.kind === "not-found") {
    return (
      <Box sx={{ p: 4, textAlign: "center", bgcolor: "#fff8f3", minHeight: "100vh" }}>
        <Typography variant="h6" sx={{ mb: 2, color: "#9A2529" }}>
          Application Not Found
        </Typography>
        <Typography sx={{ mb: 3, color: "#666" }}>
          Unable to find details for application number: {applicationNo}
        </Typography>
        <CustomButton variant="contained" onClick={handleBackToInbox}>
          Back to Inbox
        </CustomButton>
      </Box>
    );
  }

  // Several members: the main screen opens on the first member, with member tabs under the banner.
  const memberRecords = page.record.memberRecords ?? [];
  const selectedMember =
    memberRecords.find((member) => member.id === memberParam) ?? memberRecords[0];

  const record = selectedMember?.record ?? page.record;

  const { quickLinks } = record;
  const quickLinkItems = withProposalFormLink(
    filterQuickLinks(quickLinks.items, SEARCH_APPLICATION_DIALOG_LINK_IDS),
    quickLinks.proposalFormLink,
  );

  const isSubPage = isMedicalRoute || isFinancialRoute;
  const subPageMessage = (text: string) => (
    <Box sx={{ p: 2 }}>
      <Typography>{text}</Typography>
    </Box>
  );

  // View Medical sub-page, otherwise View Financial sub-page
  const renderSubPage = () => {
    if (!record.partyId) {
      return subPageMessage(
        `No party id found for this application, so the ${isMedicalRoute ? "medical" : "financial"} details cannot be loaded.`,
      );
    }
    if (isMedicalRoute) {
      if (medicalFetch.kind === "idle" || medicalFetch.kind === "loading") {
        return <CustomLoader message="Loading medical details" />;
      }
      if (medicalFetch.kind === "error") return subPageMessage(medicalFetch.message);
      if (medicalFetch.data === null) return subPageMessage("No medical details found for this applicant.");
      return (
        <Medical
          key={record.partyId}
          applicationNumber={record.applicationNo}
          partyId={record.partyId}
          groups={medicalFetch.data.groups}
          sections={medicalFetch.data.sections}
          history={medicalFetch.data.history}
          actions={{ defaultMode: "readOnly" }}
          showBreButton={false}
        />
      );
    }
    if (financialFetch.kind === "idle" || financialFetch.kind === "loading") {
      return <CustomLoader message="Loading financial details" />;
    }
    if (financialFetch.kind === "error") return subPageMessage(financialFetch.message);
    return (
      <Financial
        key={record.partyId}
        applicationNumber={record.applicationNo}
        partyId={record.partyId}
        sections={financialFetch.data}
        actions={{ defaultMode: "readOnly" }}
        showBreButton={false}
      />
    );
  };

  return (
    <Box
      ref={rootRef}
      data-testid="search-application-drs"
      sx={{
        minHeight: "100vh",
        bgcolor: "#fff8f3",
        pb: 8,
        "--financial-sticky-offset": `${bannerHeight}px`,
      }}
    >
      {/* Sticky Applicant Banner — always visible on all sub-routes */}
      <ApplicantBanner
        name={record.applicantName}
        photoUrl={record.photoUrl ?? undefined}
        photoPreview={Boolean(record.photoUrl)}
        showAvatar
        applicationNo={record.applicationNo}
        rowDetails={record.rowDetails}
      />

      {!isSubPage && memberRecords.length > 1 && (
        <Box sx={{ display: "flex", justifyContent: "center", pt: 1 }}>
          <CustomTabs
            tabs={memberRecords.map((member) => ({ key: member.id, label: member.label }))}
            value={selectedMember?.id ?? memberRecords[0].id}
            onChange={selectMember}
          />
        </Box>
      )}

      {isSubPage ? (
        renderSubPage()
      ) : (
        /* Main summary (read-only) */
        <>
          <Box sx={{ p: "6px 4px 0" }}>
            <Box
              sx={{
                p: "6px",
                border: "1px solid #f1d8c8",
                borderRadius: "6px",
                bgcolor: "#fff8f3",
              }}
            >
              <PendingStatus title={record.pendingStatus.title} items={record.pendingStatus.items} />

              {/* Top row: Risk Cards + BRE Card */}
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: {
                    xs: "1fr",
                    md: "minmax(0, 3fr) minmax(245px, 1fr)",
                  },
                  gap: "6px",
                  alignItems: "stretch",
                }}
              >
                <RiskCards
                  cards={record.riskCards}
                  onView={openCardPage}
                  viewCardIds={["FINANCIAL", "MEDICAL"]}
                />

                {/* BRE Card — read-only: no onRefresh button, chips open requirements dialog */}
                <BreCard
                  decision={record.breData.breCode}
                  initialDiscrepancies={record.breData.initialDiscrepancy}
                  finalDiscrepancies={record.breData.finalDiscrepancy}
                  statusChips={record.breData.statusChips.map((c) => ({
                    key: c.label,
                    label: c.label,
                    count: c.count,
                  }))}
                  onStatusClick={(chip) => {
                    setRequirementStatus(chip.label === "All" ? "" : chip.label);
                    setActiveDialog("requirements");
                  }}
                  onViewDetail={() => setActiveDialog("breDetail")}
                />
              </Box>

              {record.preIssuanceRequests && record.preIssuanceRequests.rows.length > 0 ? (
                <PreIssuanceRequests
                  title={record.preIssuanceRequests.title}
                  rows={record.preIssuanceRequests.rows}
                  columnHeaders={record.preIssuanceRequests.columnHeaders}
                />
              ) : null}

              <Box sx={{ mt: "7px" }}>
                <SdtDecisionRow
                  data={record.sdtRow}
                  onGrievanceHistory={() => setSectionDialog("grievanceHistory")}
                  onClaimAudit={() => setSectionDialog("claimAudit")}
                  onUwGuidelines={() => setSectionDialog("uwGuidelines")}
                  onSpecialRemarks={() => setSectionDialog("specialRemarks")}
                />
              </Box>
            </Box>

            {/* Case UW Decision — read-only */}
            <Box sx={{ mt: 1.5 }}>
              <Box
                component="section"
                aria-labelledby="uw-decision-heading"
                sx={{
                  overflow: "hidden",
                  border: "1px solid #e5ded9",
                  borderRadius: "12px",
                  bgcolor: "#ffffff",
                  boxShadow: "0 1px 3px rgba(66, 42, 28, .06)",
                }}
              >
                <Box
                  sx={{
                    p: "11px 16px",
                    bgcolor: "#fff7f0",
                    borderBottom: "1px solid #eee2d8",
                  }}
                >
                  <Typography
                    id="uw-decision-heading"
                    component="h2"
                    sx={{ m: 0, color: "#4a3025", fontSize: "13px", fontWeight: 700, lineHeight: 1.5 }}
                  >
                    Case UW Decision –{" "}
                    <Typography component="span" sx={{ color: "#a44712", fontWeight: 700 }}>
                      {record.uwData.decisionLabel}
                    </Typography>
                  </Typography>
                </Box>

                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns: { xs: "1fr", sm: "repeat(3, minmax(0, 1fr))", md: "minmax(0, 2.5fr) repeat(3, minmax(0, 1fr))" },
                    p: "14px 16px",
                    gap: 2,
                  }}
                >
                  <Box>
                    <Typography sx={{ mb: 0.5, color: "#938883", fontSize: "11px", fontWeight: 600 }}>
                      UW Remarks
                    </Typography>
                    <Typography sx={{ color: "#37312e", fontSize: "12px", fontWeight: 400, lineHeight: 1.6, overflowWrap: "anywhere" }}>
                      {record.uwData.remarks}
                    </Typography>
                  </Box>
                  <Box sx={{ borderLeft: { md: "1px solid #eee8e3" }, pl: { md: 2 } }}>
                    <Typography sx={{ mb: 0.5, color: "#938883", fontSize: "11px", fontWeight: 600 }}>
                      Outlier
                    </Typography>
                    <Typography sx={{ color: "#37312e", fontSize: "12px", fontWeight: 600, lineHeight: 1.6 }}>
                      {record.uwData.outlier}
                    </Typography>
                  </Box>
                  <Box sx={{ borderLeft: { md: "1px solid #eee8e3" }, pl: { md: 2 } }}>
                    <Typography sx={{ mb: 0.5, color: "#938883", fontSize: "11px", fontWeight: 600 }}>
                      Decision Code
                    </Typography>
                    <Typography sx={{ color: "#37312e", fontSize: "12px", fontWeight: 600, lineHeight: 1.6 }}>
                      {record.uwData.decisionCode}
                    </Typography>
                  </Box>
                  <Box sx={{ borderLeft: { md: "1px solid #eee8e3" }, pl: { md: 2 } }}>
                    <Typography sx={{ mb: 0.5, color: "#938883", fontSize: "11px", fontWeight: 600 }}>
                      Smoker Status
                    </Typography>
                    <Typography sx={{ color: "#37312e", fontSize: "12px", fontWeight: 600, lineHeight: 1.6 }}>
                      {record.uwData.smokerStatus}
                    </Typography>
                  </Box>
                </Box>
              </Box>
            </Box>
          </Box>

          {/* Floating Quick Links */}
          <QuickLinksModule
            items={quickLinkItems}
            title="Quick Links"
            applicationNo={record.applicationNo}
            roleType={SEARCH_APPLICATION_ROLE_LABEL}
            onNavigate={(path) => navigate(withSearchApplicationSource(path, selectedMember?.id))}
            onNotify={setNotice}
            dialogItemIds={SEARCH_APPLICATION_DIALOG_LINK_IDS}
            onDialogItemClick={() => setActiveDialog("applicantProfile")}
          />

          {/* BRE Detail Dialog — same shell + table as CUW / GUW DRS */}
          <CustomDialog
            open={activeDialog === "breDetail"}
            onClose={() => setActiveDialog(null)}
            title={
              <Typography component="span" sx={{ fontSize: 12, fontWeight: 800 }}>
                BRE Decision
              </Typography>
            }
            maxWidth="lg"
            contentSx={{ p: { xs: 1, sm: 1.5 } }}
          >
            <DecisionComparisonTable
              headers={record.breData.detailHeaders}
              rows={record.breData.detailRows}
            />
          </CustomDialog>

          {/* Requirement Management Dialog */}
          <CustomDialog
            open={activeDialog === "requirements"}
            onClose={() => setActiveDialog(null)}
            title="Requirement Management"
            maxWidth="xl"
            fullWidth
          >
            <Box sx={{ p: 1 }}>
              <RequirementMgmt
                applicationKey={applicationNo}
                requirements={record.requirements}
                readOnly
                filter={{ enabled: true }}
                statusVariants={requirementStatusVariants}
                statusOrder={requirementStatusOrder}
                initialStatus={requirementStatus || undefined}
              />
            </Box>
          </CustomDialog>

          {/* Quick Links Dialogs */}
          <ApplicantProfile
            applicants={quickLinks.applicantProfile ?? []}
            memberTabs
            variant="guw"
            open={activeDialog === "applicantProfile"}
            onClose={() => setActiveDialog(null)}
          />

          <SearchApplicationSectionDialogs
            sections={record.sections}
            open={sectionDialog}
            onClose={() => setSectionDialog(null)}
          />

          <CustomSnackbar
            open={notice.length > 0}
            message={notice}
            severity="info"
            onClose={() => setNotice("")}
          />
        </>
      )}
    </Box>
  );
}

export default SearchApplicationDrsPage;
