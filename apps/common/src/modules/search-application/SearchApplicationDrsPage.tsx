import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import {
  CustomButton,
  CustomDialog,
  CustomLoader,
  CustomSnackbar,
} from "@insurance-poc/ui";
import { ApplicantBanner, type RowDetailsOptions } from "../../components/Header/ApplicantBanner";
import { RiskCards, type RiskCardData } from "../../components/RiskCards";
import { BreCard } from "../../components/BreCard";
import { RequirementMgmt } from "../../components/Requirement Mgmt/RequirementMgmt";
import { ClaimAudit } from "../../components/ClaimAudit";
import { SpecialRemarks } from "../../components/SpecialRemarks";
import { UwGuidelines } from "../../components/UwGuidelines";
import { GrievanceHistory } from "../../components/GrievanceHistory";
import { QuickLinksModule, type QuickLinkItem } from "../quick-links/QuickLinksModule";
import { ApplicantProfile } from "../../components/Quick Links/ApplicantProfile";
import { PreviousPolicy } from "../../components/Quick Links/PreviousPolicy";
import { RiskDetails } from "../../components/Quick Links/RiskDetails";
import { OpenTasks } from "../../components/Quick Links/OpenTasks";
import { AuditTrail } from "../../components/Quick Links/AuditTrail";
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
  | "claimAudit"
  | "uwGuidelines"
  | "specialRemarks"
  | "grievanceHistory"
  | "applicantProfile"
  | "previousPolicy"
  | "riskDetails"
  | "openTasks"
  | "auditTrail"
  | null;

export function SearchApplicationDrsPage() {
  const navigate = useNavigate();
  const { applicationNo: applicationNoParam } = useParams();
  const [searchParams] = useSearchParams();

  const applicationNo =
    applicationNoParam?.trim() || searchParams.get("applicationNo")?.trim() || "OB90390582";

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

  const handleOpenCard = (card: RiskCardData) => {
    const cardId = card.id.toUpperCase();
    if (cardId === "FINANCIAL" || cardId === "MEDICAL" || cardId === "TELEMER" || cardId === "MUNICHRE") {
      setActiveDialog("riskDetails");
    } else {
      setActiveDialog("riskDetails");
    }
  };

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
      {/* Sticky Applicant Banner */}
      <ApplicantBanner
        name={record.applicantName}
        photoUrl={PROFILE_IMAGE_URL}
        applicationNo={record.applicationNo}
        rowDetails={record.rowDetails}
        rowDetailsOptions={BANNER_OPTIONS}
      />

      {/* Main Summary Section (ditto to GUW in read-only format) */}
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
              onView={handleOpenCard}
              viewCardIds={["FINANCIAL", "MEDICAL"]}
            />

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

          {/* SDT Row / Action strip */}
          <Box
            sx={{
              mt: 1,
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              bgcolor: "#fff",
              border: "1px solid #e8e1de",
              borderRadius: "6px",
              p: "4px 8px",
              gap: 1,
            }}
          >
            <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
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

            <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
              <CustomButton
                variant="contained"
                size="small"
                onClick={() => setActiveDialog("claimAudit")}
                sx={{
                  minHeight: "26px",
                  px: 1.5,
                  fontSize: "11px",
                  fontWeight: 700,
                  borderRadius: "6px",
                  bgcolor: "#e45f14",
                  "&:hover": { bgcolor: "#c94f0d" },
                }}
              >
                Claim Audit ({record.sdtRow.claimAuditCount})
              </CustomButton>
              <CustomButton
                variant="contained"
                size="small"
                onClick={() => setActiveDialog("uwGuidelines")}
                sx={{
                  minHeight: "26px",
                  px: 1.5,
                  fontSize: "11px",
                  fontWeight: 700,
                  borderRadius: "6px",
                  bgcolor: "#e45f14",
                  "&:hover": { bgcolor: "#c94f0d" },
                }}
              >
                UW Guidelines ({record.sdtRow.uwGuidelinesCount})
              </CustomButton>
              <CustomButton
                variant="contained"
                size="small"
                onClick={() => setActiveDialog("specialRemarks")}
                sx={{
                  minHeight: "26px",
                  px: 1.5,
                  fontSize: "11px",
                  fontWeight: 700,
                  borderRadius: "6px",
                  bgcolor: "#e45f14",
                  "&:hover": { bgcolor: "#c94f0d" },
                }}
              >
                Special Remarks
              </CustomButton>
              {record.sdtRow.grievanceHistoryCount > 0 && (
                <CustomButton
                  variant="contained"
                  size="small"
                  onClick={() => setActiveDialog("grievanceHistory")}
                  sx={{
                    minHeight: "26px",
                    px: 1.5,
                    fontSize: "11px",
                    fontWeight: 700,
                    borderRadius: "6px",
                    bgcolor: "#e45f14",
                    "&:hover": { bgcolor: "#c94f0d" },
                  }}
                >
                  Grievance History ({record.sdtRow.grievanceHistoryCount})
                </CustomButton>
              )}
            </Box>
          </Box>
        </Box>

        {/* Case UW Decision Read-Only Summary Section (Matching cuw-drs-read-only.html) */}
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

      {/* Claim Audit Dialog */}
      <CustomDialog
        open={activeDialog === "claimAudit"}
        onClose={() => setActiveDialog(null)}
        title={record.sections.claimAudit.title}
        maxWidth="lg"
        fullWidth
      >
        <Box sx={{ p: 1 }}>
          <ClaimAudit
            variant="readonly"
            rows={record.sections.claimAudit.rows.map((r) => ({
              id: r.id,
              policyNo: String(r.policyNumber ?? ""),
              productCode: String(r.productCode ?? ""),
              claimKey: String(r.claimKey ?? ""),
              canonicalId: String(r.canonicalId ?? ""),
              patientName: String(r.patientName ?? ""),
              ailment: String(r.ailmentForCommunication ?? ""),
              claimType: String(r.claimType ?? ""),
              subType: String(r.subtype ?? ""),
              intimationDate: String(r.intimationDate ?? ""),
              doa: String(r.doa ?? ""),
              dod: String(r.dod ?? ""),
              status: String(r.decisionStatus ?? ""),
            }))}
            paginationDisabled
          />
        </Box>
      </CustomDialog>

      {/* UW Guidelines Dialog */}
      <CustomDialog
        open={activeDialog === "uwGuidelines"}
        onClose={() => setActiveDialog(null)}
        title={record.sections.uwGuidelines.title}
        maxWidth="lg"
        fullWidth
      >
        <Box sx={{ p: 1 }}>
          <UwGuidelines
            variant="readonly"
            rows={record.sections.uwGuidelines.rows.map((r) => ({
              reason: r.reason,
              remark: r.remark,
              systemAction: r.systemAction,
              justificationReason: r.justificationReason || "Standard acceptance",
              justificationRemark: r.justificationRemark || "Approved under guidelines",
            }))}
            onClose={() => setActiveDialog(null)}
          />
        </Box>
      </CustomDialog>

      {/* Special Remarks Dialog */}
      <CustomDialog
        open={activeDialog === "specialRemarks"}
        onClose={() => setActiveDialog(null)}
        title={record.sections.specialRemarks.title}
        maxWidth="md"
        fullWidth
      >
        <Box sx={{ p: 1 }}>
          <SpecialRemarks
            variant="readonly"
            rows={record.sections.specialRemarks.rows}
            paginationDisabled
          />
        </Box>
      </CustomDialog>

      {/* Grievance History Dialog */}
      <CustomDialog
        open={activeDialog === "grievanceHistory"}
        onClose={() => setActiveDialog(null)}
        title={record.sections.grievanceHistory.title}
        maxWidth="xl"
        fullWidth
      >
        <Box sx={{ p: 1 }}>
          <GrievanceHistory
            rows={record.sections.grievanceHistory.rows.map((r) => ({
              userName: String(r.userName ?? r.user ?? ""),
              fupCode: String(r.fupCode ?? ""),
              profile: String(r.profile ?? ""),
              grievanceRemarks: String(r.grievanceRemarks ?? r.grievanceRaisedRemark ?? ""),
              tpaRemark: String(r.tpaRemarks ?? r.tpaRemark ?? ""),
              raisedDate: String(r.raisedDate ?? r.grievanceRaisedDate ?? ""),
              updatedDate: String(r.updatedDate ?? ""),
              raisedBy: String(r.raisedBy ?? ""),
              updatedBy: String(r.updatedBy ?? ""),
            }))}
            paginationDisabled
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
    </Box>
  );
}

export default SearchApplicationDrsPage;
