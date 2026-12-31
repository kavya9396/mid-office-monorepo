import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { retailPaths } from "@insurance-poc/routes";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "../../test/renderUi";
import CuwUser from "./CuwUser";

const mocks = vi.hoisted(() => ({
  fetchCuwDrs: vi.fn(),
  claimAudit: vi.fn(),
  saveRequirements: vi.fn(),
  retrigger: vi.fn(),
  retriggerState: { isLoading: false },
  financialQuery: vi.fn(),
  saveFinancial: vi.fn(),
  medicalQuery: vi.fn(),
  saveMedical: vi.fn(),
  canRetrigger: vi.fn(),
  setCount: vi.fn(),
  clearCount: vi.fn(),
  session: { applicationNo: "", memberId: "", roleType: "CUW_TASK", roleLabel: "", memberCount: 1 },
}));

vi.mock("../../services/drsService", async () => {
  const actual = await vi.importActual<typeof import("../../services/drsService")>("../../services/drsService");
  return {
    ...actual,
    fetchCuwDrs: mocks.fetchCuwDrs,
    loadCuwSubmittedDecision: () => null,
    mapClaimAuditListPayload: () => ({ rows: [{ id: "ca-1" }] }),
  };
});
vi.mock("../../services/drsApi", () => ({
  useGetCuwUwDecisionHistoryQuery: () => ({ data: undefined }),
  useGetCuwMemberUwDecisionQuery: () => ({ data: undefined }),
  useLazyGetCuwClaimAuditListQuery: () => [mocks.claimAudit],
  useSaveRetailDrsRequirementsMutation: () => [mocks.saveRequirements],
}));
vi.mock("../../services/breRetriggerApi", () => ({
  useRetriggerRetailBreMutation: () => [mocks.retrigger, mocks.retriggerState],
}));
vi.mock("../../services/financialApi", () => ({
  useGetRetailFinancialDetailsQuery: mocks.financialQuery,
  useSaveRetailFinancialMutation: () => [mocks.saveFinancial],
}));
vi.mock("../../services/medicalApi", () => ({
  useGetRetailMedicalDetailsQuery: mocks.medicalQuery,
  useSaveRetailMedicalMutation: () => [mocks.saveMedical],
}));
vi.mock("@insurance-poc/utils", async () => {
  const actual = await vi.importActual<typeof import("@insurance-poc/utils")>("@insurance-poc/utils");
  return {
    ...actual,
    getDrsApplicationNo: () => mocks.session.applicationNo,
    getDrsMemberId: () => mocks.session.memberId,
    getDrsMemberCount: () => mocks.session.memberCount,
    getDrsRoleLabel: () => mocks.session.roleLabel,
    getDrsRoleType: () => mocks.session.roleType,
    canInvokeBreRetrigger: mocks.canRetrigger,
    setBreRetriggerCount: mocks.setCount,
    clearBreRetriggerCount: mocks.clearCount,
  };
});
vi.mock("@insurance-poc/common/applicant-banner", () => ({
  ApplicantBanner: ({ name, applicationNo }: { name: string; applicationNo: string }) => (
    <div data-testid="banner">
      {name} | {applicationNo}
    </div>
  ),
}));
vi.mock("@insurance-poc/common/applicant-profile", () => ({
  ApplicantProfile: ({ open }: { open: boolean }) => <div data-testid="applicant-profile">{open ? "open" : "closed"}</div>,
}));
vi.mock("@insurance-poc/common/financial", () => ({
  Financial: ({ onBack, applicationNumber }: { onBack: () => void; applicationNumber: string }) => (
    <div data-testid="financial">
      <span>Financial for {applicationNumber}</span>
      <button onClick={onBack}>Back from financial</button>
    </div>
  ),
}));
vi.mock("@insurance-poc/common/medical", () => ({
  Medical: ({ onBack }: { onBack: () => void }) => (
    <div data-testid="medical">
      <button onClick={onBack}>Back from medical</button>
    </div>
  ),
}));
vi.mock("@insurance-poc/common/risk-cards", () => ({
  RiskCards: ({ onView }: { onView: (card: { id: string }) => void }) => (
    <div data-testid="risk-cards">
      <button onClick={() => onView({ id: "MEDICAL" })}>View MEDICAL</button>
      <button onClick={() => onView({ id: "FINANCIAL" })}>View FINANCIAL</button>
    </div>
  ),
}));
vi.mock("@insurance-poc/common/bre-card", () => ({
  BreCard: ({
    decision,
    onRefresh,
    onViewDetail,
    onStatusClick,
  }: {
    decision: string;
    onRefresh: () => void;
    onViewDetail: () => void;
    onStatusClick: (chip: { label: string }) => void;
  }) => (
    <div data-testid="bre-card">
      <span data-testid="bre-decision">{decision}</span>
      <button onClick={onRefresh}>Retrigger BRE</button>
      <button onClick={onViewDetail}>View BRE detail</button>
      <button onClick={() => onStatusClick({ label: "Pending" })}>Pending chip</button>
    </div>
  ),
}));
vi.mock("@insurance-poc/common/decision-bar", () => ({
  DecisionComparisonTable: ({ rows }: { rows: { label: string; final: string }[] }) => (
    <div data-testid="bre-detail">{rows.map((row) => `${row.label}=${row.final}`).join(";")}</div>
  ),
}));
vi.mock("@insurance-poc/common/quick-links", () => ({
  QuickLinksModule: ({
    onDialogItemClick,
    roleType,
  }: {
    onDialogItemClick: (item: { id: string }) => void;
    roleType: string;
  }) => (
    <div data-testid="quick-links">
      <span data-testid="quick-links-role">{roleType}</span>
      <button onClick={() => onDialogItemClick({ id: "applicant-profile" })}>Open applicant profile</button>
      <button onClick={() => onDialogItemClick({ id: "raise-grievance" })}>Open raise grievance</button>
    </div>
  ),
}));
vi.mock("@insurance-poc/common/requirement-mgmt", async () => {
  const actual = await vi.importActual<typeof import("@insurance-poc/common/requirement-mgmt")>(
    "@insurance-poc/common/requirement-mgmt",
  );
  return {
    ...actual,
    RequirementMgmt: ({
      requirements,
      initialStatus,
      onSave,
    }: {
      requirements: unknown[];
      initialStatus?: string;
      onSave: (rows: unknown[]) => void;
    }) => (
      <div data-testid="requirements">
        <span data-testid="req-status">{initialStatus ?? "All"}</span>
        <span>{requirements.length} requirements</span>
        <button onClick={() => onSave(requirements)}>Save requirements</button>
      </div>
    ),
  };
});
vi.mock("../cuw/CuwSdtRow", () => ({
  CuwSdtRow: ({
    onClaimAudit,
    onGrievanceHistory,
    onUwGuidelines,
    onSpecialRemarks,
  }: {
    onClaimAudit: () => void;
    onGrievanceHistory: () => void;
    onUwGuidelines: () => void;
    onSpecialRemarks: () => void;
  }) => (
    <div data-testid="sdt-row">
      <button onClick={onClaimAudit}>Claim Audit</button>
      <button onClick={onGrievanceHistory}>Grievance History</button>
      <button onClick={onUwGuidelines}>UW Guidelines</button>
      <button onClick={onSpecialRemarks}>Special Remarks</button>
    </div>
  ),
}));
vi.mock("../cuw/CuwSectionDialogs", () => ({
  CuwSectionDialogs: ({ open }: { open: string | null }) => <div data-testid="section-dialog">{open ?? "none"}</div>,
}));
vi.mock("../cuw/CuwRaiseGrievanceDialog", () => ({
  CuwRaiseGrievanceDialog: ({ open }: { open: boolean }) => <div data-testid="raise-grievance">{open ? "open" : "closed"}</div>,
}));
vi.mock("../cuw/CuwUwPanel", () => ({
  CuwUwPanel: ({ redirectUrl, breOverallDecision }: { redirectUrl: string; breOverallDecision?: string }) => (
    <div data-testid="uw-panel">
      <span data-testid="uw-redirect">{redirectUrl}</span>
      <span data-testid="uw-bre">{breOverallDecision}</span>
    </div>
  ),
}));

function Where() {
  const { pathname } = useLocation();
  return <div data-testid="where">{pathname}</div>;
}

const record = {
  applicantName: "Asha Rao",
  applicationNo: "APP-1",
  partyId: "P-1",
  lifeNumber: "L-1",
  transactionId: "T-1",
  rowDetails: [],
  riskCards: [],
  caseType: "NEW",
  drsData: {},
  products: [],
  memberTypes: ["lifeAssured1"],
  requirements: [{ id: 1 }, { id: 2 }],
  referralSheet: undefined,
  quickLinks: { raiseGrievance: {}, applicantProfile: [], proposalFormLink: "" },
  sections: { claimAudit: { rows: [] }, specialRemarks: { rows: [] } },
  sdtRow: {},
  uwData: { breOverallDecision: "Accept", breOverallRemarks: "OK", submittedDecision: undefined },
  breData: {
    breCode: "BRE-OK",
    initialDiscrepancy: [],
    finalDiscrepancy: [],
    statusChips: [{ label: "All", count: 2 }, { label: "Pending", count: 1 }],
    detailHeaders: ["Item", "Initial", "Final"],
    detailRows: [{ label: "BRE Decision", initial: "A", final: "B" }],
  },
};

function renderAt(path: string) {
  return renderUi(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/drs" element={<CuwUser />} />
        <Route path="/drs/medical" element={<CuwUser />} />
        <Route path="/drs/financial" element={<CuwUser />} />
        <Route path="/app/:applicationNo/drs" element={<CuwUser />} />
        <Route path="/app/:applicationNo/drs/medical" element={<CuwUser />} />
        <Route path="/app/:applicationNo/drs/financial" element={<CuwUser />} />
        <Route path="/noapp" element={<CuwUser />} />
        <Route path={retailPaths.inbox} element={<Where />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  );
}

describe("CUW DRS screen (retail)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.session = { applicationNo: "APP-1", memberId: "M-1", roleType: "CUW_TASK", roleLabel: "", memberCount: 1 };
    mocks.retriggerState.isLoading = false;
    mocks.fetchCuwDrs.mockResolvedValue(record);
    mocks.financialQuery.mockReturnValue({ data: undefined });
    mocks.medicalQuery.mockReturnValue({ data: undefined });
    mocks.canRetrigger.mockReturnValue(true);
    mocks.claimAudit.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    mocks.saveRequirements.mockReturnValue({ unwrap: () => Promise.resolve([{ id: 9 }]) });
    mocks.retrigger.mockReturnValue({
      unwrap: () =>
        Promise.resolve({ reTriggerCount: 2, barDecision: "BRE-NEW", rows: { decision: "Retriggered decision" } }),
    });
  });

  it("shows a message when the application number is missing", async () => {
    mocks.session.applicationNo = "";
    renderAt("/noapp");
    expect(await screen.findByRole("alert")).toHaveTextContent("Application number is missing.");
    expect(mocks.fetchCuwDrs).not.toHaveBeenCalled();
  });

  it("uses the application number from the session when the URL has none", async () => {
    mocks.session.applicationNo = "APP-SESSION";
    renderAt("/noapp");
    await screen.findByTestId("banner");
    expect(mocks.fetchCuwDrs).toHaveBeenCalledWith("APP-SESSION", "M-1", "CUW_TASK");
  });

  it("loads the DRS for the application, member and role", async () => {
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    expect(mocks.fetchCuwDrs).toHaveBeenCalledWith("APP-1", "M-1", "CUW_TASK");
  });

  it("shows a not-found message when no CUW record is returned", async () => {
    mocks.fetchCuwDrs.mockResolvedValue(null);
    renderAt("/app/APP-1/drs");
    expect(await screen.findByRole("alert")).toHaveTextContent("No CUW record was found for application APP-1.");
  });

  it("shows the banner, risk cards, BRE card, SDT row, UW panel and quick links", async () => {
    renderAt("/app/APP-1/drs");
    expect(await screen.findByTestId("banner")).toHaveTextContent("Asha Rao | APP-1");
    for (const id of ["risk-cards", "bre-card", "sdt-row", "uw-panel", "quick-links"]) {
      expect(screen.getByTestId(id)).toBeInTheDocument();
    }
    expect(screen.getByTestId("bre-decision")).toHaveTextContent("BRE-OK");
    expect(screen.getByTestId("uw-bre")).toHaveTextContent("Accept");
  });

  it("redirects to the inbox after the decision for a single-life case", async () => {
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    expect(screen.getByTestId("uw-redirect")).toHaveTextContent(retailPaths.inbox);
  });

  it("redirects to member selection after the decision for a multi-life case", async () => {
    mocks.session.memberCount = 2;
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    expect(screen.getByTestId("uw-redirect")).toHaveTextContent(retailPaths.cuwMemberSelection);
  });

  it("shows the role label from the session in the quick links", async () => {
    mocks.session.roleLabel = "CUW Underwriter";
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    expect(screen.getByTestId("quick-links-role")).toHaveTextContent("CUW Underwriter");
  });

  it("opens the Medical page from the Medical risk card and returns", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    await user.click(screen.getByRole("button", { name: "View MEDICAL" }));
    expect(await screen.findByTestId("medical")).toBeInTheDocument();
    expect(screen.getByTestId("banner")).toBeInTheDocument();
    expect(screen.queryByTestId("uw-panel")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Back from medical" }));
    expect(await screen.findByTestId("uw-panel")).toBeInTheDocument();
  });

  it("opens the Financial page from the Financial risk card and returns", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    await user.click(screen.getByRole("button", { name: "View FINANCIAL" }));
    expect(await screen.findByTestId("financial")).toHaveTextContent("Financial for APP-1");
    await user.click(screen.getByRole("button", { name: "Back from financial" }));
    expect(await screen.findByTestId("uw-panel")).toBeInTheDocument();
  });

  it("loads the financial details only on the Financial route", async () => {
    renderAt("/app/APP-1/drs/financial");
    await screen.findByTestId("financial");
    expect(mocks.financialQuery).toHaveBeenLastCalledWith(
      { applicationNumber: "APP-1", partyId: "P-1" },
      { skip: false },
    );
  });

  it("does not load the financial details on the main DRS route", async () => {
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    expect(mocks.financialQuery).not.toHaveBeenCalled();
  });

  it("opens the Requirement Management dialog filtered by the clicked BRE status", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    await user.click(screen.getByRole("button", { name: "Pending chip" }));
    expect(await screen.findByText("Requirement Management")).toBeInTheDocument();
    expect(screen.getByTestId("req-status")).toHaveTextContent("Pending");
    expect(screen.getByText("2 requirements")).toBeInTheDocument();
  });

  it("saves the requirements with the Retail line of business and confirms", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    await user.click(screen.getByRole("button", { name: "Pending chip" }));
    await user.click(await screen.findByRole("button", { name: "Save requirements" }));
    expect(await screen.findByText("Requirements saved successfully.")).toBeInTheDocument();
    expect(mocks.saveRequirements).toHaveBeenCalledWith(
      expect.objectContaining({ applicationNo: "APP-1", lob: "R" }),
    );
  });

  it("shows a message when saving the requirements fails", async () => {
    mocks.saveRequirements.mockReturnValue({ unwrap: () => Promise.reject(new Error("Save blew up")) });
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    await user.click(screen.getByRole("button", { name: "Pending chip" }));
    await user.click(await screen.findByRole("button", { name: "Save requirements" }));
    expect(await screen.findByText("Save blew up")).toBeInTheDocument();
  });

  it("opens the BRE detail dialog", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    await user.click(screen.getByRole("button", { name: "View BRE detail" }));
    expect(await screen.findByTestId("bre-detail")).toHaveTextContent("BRE Decision=B");
  });

  it("retriggers the BRE and shows the new decision and count", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    await user.click(screen.getByRole("button", { name: "Retrigger BRE" }));
    await waitFor(() => expect(screen.getByTestId("bre-decision")).toHaveTextContent("BRE-NEW"));
    expect(mocks.retrigger).toHaveBeenCalledWith({ applicationNumber: "APP-1" });
    expect(mocks.setCount).toHaveBeenCalledWith(2);
    await user.click(screen.getByRole("button", { name: "View BRE detail" }));
    expect(await screen.findByTestId("bre-detail")).toHaveTextContent("BRE Decision=Retriggered decision");
  });

  it("shows the limit dialog instead of retriggering when the retrigger limit is reached", async () => {
    mocks.canRetrigger.mockReturnValue(false);
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    await user.click(screen.getByRole("button", { name: "Retrigger BRE" }));
    expect(await screen.findByText("Kindly raise ticket with IT team")).toBeInTheDocument();
    expect(mocks.retrigger).not.toHaveBeenCalled();
  });

  it("returns to the inbox from the limit dialog and resets the retrigger count", async () => {
    mocks.canRetrigger.mockReturnValue(false);
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    await user.click(screen.getByRole("button", { name: "Retrigger BRE" }));
    await user.click(await screen.findByRole("button", { name: "Ok" }));
    await waitFor(() => expect(screen.getAllByTestId("where")[0]).toHaveTextContent(retailPaths.inbox));
    expect(mocks.clearCount).toHaveBeenCalled();
  });

  it("shows the reason when the BRE retrigger fails", async () => {
    mocks.retrigger.mockReturnValue({ unwrap: () => Promise.reject({ data: { message: "BRE down" } }) });
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    await user.click(screen.getByRole("button", { name: "Retrigger BRE" }));
    expect(await screen.findByText("BRE down")).toBeInTheDocument();
  });

  it("shows a default message when the BRE retrigger fails without text", async () => {
    mocks.retrigger.mockReturnValue({ unwrap: () => Promise.reject({}) });
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    await user.click(screen.getByRole("button", { name: "Retrigger BRE" }));
    expect(await screen.findByText("Unable to retrigger BRE.")).toBeInTheDocument();
  });

  it("opens the Claim Audit dialog after the claim audit list loads", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    await user.click(screen.getByRole("button", { name: "Claim Audit" }));
    await waitFor(() => expect(screen.getByTestId("section-dialog")).toHaveTextContent("claimAudit"));
    expect(mocks.claimAudit).toHaveBeenCalledWith({ applicationNumber: "APP-1", partyId: "P-1" });
  });

  it("shows a message when the Claim Audit list fails to load", async () => {
    mocks.claimAudit.mockReturnValue({ unwrap: () => Promise.reject({}) });
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    await user.click(screen.getByRole("button", { name: "Claim Audit" }));
    expect(await screen.findByText("Unable to load Claim Audit.")).toBeInTheDocument();
    expect(screen.getByTestId("section-dialog")).toHaveTextContent("none");
  });

  it.each([
    ["Grievance History", "grievanceHistory"],
    ["UW Guidelines", "uwGuidelines"],
    ["Special Remarks", "specialRemarks"],
  ])("opens the %s dialog", async (button, key) => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    await user.click(screen.getByRole("button", { name: button }));
    expect(screen.getByTestId("section-dialog")).toHaveTextContent(key);
  });

  it("opens the applicant profile dialog from the quick links", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    expect(screen.getByTestId("applicant-profile")).toHaveTextContent("closed");
    await user.click(screen.getByRole("button", { name: "Open applicant profile" }));
    expect(screen.getByTestId("applicant-profile")).toHaveTextContent("open");
  });

  it("opens the raise grievance dialog from the quick links", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    expect(screen.getByTestId("raise-grievance")).toHaveTextContent("closed");
    await user.click(screen.getByRole("button", { name: "Open raise grievance" }));
    expect(screen.getByTestId("raise-grievance")).toHaveTextContent("open");
  });
});
