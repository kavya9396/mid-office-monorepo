import { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import {
  CustomButton,
  CustomDialog,
  CustomLoader,
  CustomSnackbar,
} from "@insurance-poc/ui";
import { searchApplicationRoutePath } from "@insurance-poc/routes";
import { ApplicantBanner, type RowDetailsOptions } from "../../components/Header/ApplicantBanner";
import { RiskCards, type RiskCardData } from "../../components/RiskCards";
import { BreCard } from "../../components/BreCard";
import { RequirementMgmt } from "../../components/Requirement Mgmt/RequirementMgmt";
import { QuickLinksModule, type QuickLinkItem } from "../quick-links/QuickLinksModule";
import { ApplicantProfile } from "../../components/Quick Links/ApplicantProfile";
import { PreviousPolicy } from "../../components/Quick Links/PreviousPolicy";
import { RiskDetails } from "../../components/Quick Links/RiskDetails";
import { OpenTasks } from "../../components/Quick Links/OpenTasks";
import { AuditTrail } from "../../components/Quick Links/AuditTrail";
import Medical from "../Medical/Medical";
import { Financial } from "../Financial/Financial";
import {
  fetchSearchApplicationDrs,
  type SearchApplicationRecord,
} from "./searchApplicationService";

const PROFILE_IMAGE_URL = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#302a27"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.2 3.6-7 8-7s8 2.8 8 7z"/></svg>',
)}`;

const BANNER_OPTIONS: RowDetailsOptions = {
  emphasisRowIds: [1],
  valueOnlyRowIds: [0],
  skipFieldNames: ["Name", "App No.", "App No"],
  rowLabels: { 2: "Riders", 3: "Sum at Risk" },
};

type PageState =
  | { kind: "loading" }
  | { kind: "missing-id" }
  | { kind: "not-found" }
  | { kind: "ready"; record: SearchApplicationRecord };

type DialogKey =
  | "breDetail"
  | "requirements"
  | "applicantProfile"
  | "previousPolicy"
  | "riskDetails"
  | "openTasks"
  | "auditTrail"
  | null;

export function SearchApplicationDrsPage() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { applicationNo: applicationNoParam } = useParams();
  const [searchParams] = useSearchParams();

  const applicationNo =
    applicationNoParam?.trim() || searchParams.get("applicationNo")?.trim() || "OB90390582";

  const isFinancialRoute = pathname.toLowerCase().includes("/search-application/financial");
  const isMedicalRoute = pathname.toLowerCase().includes("/search-application/medical");

  const financialPath = applicationNo ? searchApplicationRoutePath(applicationNo, "financial") : "";
  const medicalPath = applicationNo ? searchApplicationRoutePath(applicationNo, "medical") : "";

  const [page, setPage] = useState<PageState>({ kind: "loading" });
  const [activeDialog, setActiveDialog] = useState<DialogKey>(null);
  const [requirementStatus, setRequirementStatus] = useState("");
  const [notice, setNotice] = useState("");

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

  const handleBackToInbox = () => {
    navigate(-1);
  };

  const openCardPage = (card: RiskCardData) =>
    navigate({
      pathname: card.id === "MEDICAL" ? medicalPath : financialPath,
      search,
    });

  const closeSubPage = () => navigate(-1);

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

  const { record } = page;

  const quickLinkItems: QuickLinkItem[] = [
    {
      id: "applicant-profile",
      label: "Applicant Profile",
      onClick: () => setActiveDialog("applicantProfile"),
    },
    {
      id: "previous-policy",
      label: "Previous Policy Details",
      onClick: () => setActiveDialog("previousPolicy"),
    },
    {
      id: "risk-details",
      label: "Risk Details",
      onClick: () => setActiveDialog("riskDetails"),
    },
    {
      id: "open-tasks",
      label: "Open Tasks",
      onClick: () => setActiveDialog("openTasks"),
    },
    {
      id: "audit-trail",
      label: "Audit Trail",
      onClick: () => setActiveDialog("auditTrail"),
    },
    ...(record.quickLinks.proposalFormLink
      ? [
          {
            id: "proposal-form",
            label: "Proposal Form",
            href: record.quickLinks.proposalFormLink,
            target: "_blank",
          },
        ]
      : []),
  ];

  return (
    <Box
      data-testid="search-application-drs"
      sx={{ minHeight: "100vh", bgcolor: "#fff8f3", pb: 8 }}
    >
      {/* Sticky Applicant Banner — always visible on all sub-routes */}
      <ApplicantBanner
        name={record.applicantName}
        photoUrl={PROFILE_IMAGE_URL}
        applicationNo={record.applicationNo}
        rowDetails={record.rowDetails}
        rowDetailsOptions={BANNER_OPTIONS}
      />

      {/* View Medical sub-page */}
      {isMedicalRoute ? (
        <Medical
          key={record.applicationNo}
          applicationNumber={record.applicationNo}
          partyId={record.partyId || undefined}
          actions={{ defaultMode: "readOnly" }}
          showBreButton={false}
          onBack={closeSubPage}
        />
      ) : isFinancialRoute ? (
        /* View Financial sub-page */
        <Financial
          applicationNumber={record.applicationNo}
          partyId={record.partyId || undefined}
          actions={{ defaultMode: "readOnly" }}
          showBreButton={false}
          onBack={closeSubPage}
        />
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

              {/* SDT Row — decisions only, no action buttons */}
              <Box
                sx={{
                  mt: 1,
                  display: "flex",
                  alignItems: "center",
                  gap: 2,
                  bgcolor: "#fff",
                  border: "1px solid #e8e1de",
                  borderRadius: "6px",
                  p: "4px 8px",
                }}
              >
                <Box>
                  <Typography sx={{ fontSize: "9px", fontWeight: 700, color: "#8b807b", textTransform: "uppercase" }}>
                    Financial Decision
                  </Typography>
                  <Typography sx={{ fontSize: "11px", fontWeight: 800, color: "#302a27" }}>
                    {record.sdtRow.financialDecision || "Non-FSTP"}
                  </Typography>
                </Box>
                <Box sx={{ borderLeft: "1px solid #e8e1de", pl: 2 }}>
                  <Typography sx={{ fontSize: "9px", fontWeight: 700, color: "#8b807b", textTransform: "uppercase" }}>
                    Medical Decision
                  </Typography>
                  <Typography sx={{ fontSize: "11px", fontWeight: 800, color: "#302a27" }}>
                    {record.sdtRow.medicalDecision || "STP"}
                  </Typography>
                </Box>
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
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 1.5,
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
                  <Typography component="span" sx={{ fontSize: "11px", fontWeight: 700, color: "#88776c" }}>
                    Read Only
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
            onNotify={setNotice}
          />

          {/* BRE Detail Dialog */}
          <CustomDialog
            open={activeDialog === "breDetail"}
            onClose={() => setActiveDialog(null)}
            title="BRE Decision Details"
            maxWidth="md"
            fullWidth
          >
            <Box sx={{ p: 2 }}>
              <Box
                component="table"
                sx={{
                  width: "100%",
                  borderCollapse: "collapse",
                  "& th, & td": {
                    p: 1.25,
                    borderBottom: "1px solid #e8e1de",
                    textAlign: "left",
                    fontSize: "12px",
                  },
                  "& th": { bgcolor: "#fbf6f2", fontWeight: 700, color: "#4a3025" },
                }}
              >
                <thead>
                  <tr>
                    <th>BRE</th>
                    <th>Initial BRE</th>
                    <th>Final BRE</th>
                  </tr>
                </thead>
                <tbody>
                  {record.breData.rows?.map((row) => (
                    <tr key={row.id}>
                      <td><b>{row.label}</b></td>
                      <td>{row.initial}</td>
                      <td>{row.final}</td>
                    </tr>
                  ))}
                </tbody>
              </Box>
            </Box>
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
                requirements={record.requirements}
                readOnly
                initialStatus={requirementStatus}
                onSave={() => Promise.resolve()}
              />
            </Box>
          </CustomDialog>

          {/* Quick Links Dialogs */}
          <ApplicantProfile
            open={activeDialog === "applicantProfile"}
            onClose={() => setActiveDialog(null)}
            applicants={[
              {
                id: "1",
                label: record.applicantName,
                imageRecords: [],
                personalFields: [],
                kycFields: [],
                communicationAddress: [],
                permanentAddress: [],
                contactDetails: [],
                productFields: [],
                nominees: [],
                appointees: [],
                lifestyleFields: [],
              },
            ]}
          />

          <CustomDialog
            open={activeDialog === "previousPolicy"}
            onClose={() => setActiveDialog(null)}
            title="Previous Policy Details"
            maxWidth="lg"
            fullWidth
          >
            <Box sx={{ p: 2 }}>
              <PreviousPolicy />
            </Box>
          </CustomDialog>

          <CustomDialog
            open={activeDialog === "riskDetails"}
            onClose={() => setActiveDialog(null)}
            title="Risk Details"
            maxWidth="lg"
            fullWidth
          >
            <Box sx={{ p: 2 }}>
              <RiskDetails showEdit={false} />
            </Box>
          </CustomDialog>

          <CustomDialog
            open={activeDialog === "openTasks"}
            onClose={() => setActiveDialog(null)}
            title="Open Tasks"
            maxWidth="lg"
            fullWidth
          >
            <Box sx={{ p: 2 }}>
              <OpenTasks />
            </Box>
          </CustomDialog>

          <CustomDialog
            open={activeDialog === "auditTrail"}
            onClose={() => setActiveDialog(null)}
            title="Audit Trail"
            maxWidth="lg"
            fullWidth
          >
            <Box sx={{ p: 2 }}>
              <AuditTrail />
            </Box>
          </CustomDialog>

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
