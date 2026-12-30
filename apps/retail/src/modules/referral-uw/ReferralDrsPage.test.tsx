import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { retailPaths } from "@insurance-poc/routes";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "../../test/renderUi";
import { HOD_CONFIG, SR_UW_CONFIG } from "../../services/drsService";
import ReferralDrsPage from "./ReferralDrsPage";

const mocks = vi.hoisted(() => ({
  fetchCuwDrs: vi.fn(),
  history: vi.fn(),
  claimAudit: vi.fn(),
  saveRequirements: vi.fn(),
  retrigger: vi.fn(),
  retriggerState: { isLoading: false },
  completeTask: vi.fn(),
  completeState: { isLoading: false },
  canRetrigger: vi.fn(),
  setCount: vi.fn(),
  clearCount: vi.fn(),
  clearTaskIds: vi.fn(),
  replaceUrl: vi.fn(),
  session: { applicationNo: "", memberId: "", roleType: "" },
}));

vi.mock("../../services/drsService", async () => {
  const actual = await vi.importActual<typeof import("../../services/drsService")>("../../services/drsService");
  return {
    ...actual,
    fetchCuwDrs: mocks.fetchCuwDrs,
    mapClaimAuditListPayload: () => ({ rows: [{ id: "ca-1" }] }),
  };
});
vi.mock("../../services/drsApi", () => ({
  useGetCuwUwDecisionHistoryQuery: mocks.history,
  useGetCuwMemberUwDecisionQuery: () => ({ data: undefined }),
  useLazyGetCuwClaimAuditListQuery: () => [mocks.claimAudit],
  useSaveRetailDrsRequirementsMutation: () => [mocks.saveRequirements],
}));
vi.mock("../../services/breRetriggerApi", () => ({
  useRetriggerRetailBreMutation: () => [mocks.retrigger, mocks.retriggerState],
}));
vi.mock("../../services/completeTaskApi", () => ({
  useCompleteRetailTaskMutation: () => [mocks.completeTask, mocks.completeState],
}));
vi.mock("@insurance-poc/utils", async () => {
  const actual = await vi.importActual<typeof import("@insurance-poc/utils")>("@insurance-poc/utils");
  return {
    ...actual,
    getDrsApplicationNo: () => mocks.session.applicationNo,
    getDrsMemberId: () => mocks.session.memberId,
    getDrsRoleType: () => mocks.session.roleType,
    canInvokeBreRetrigger: mocks.canRetrigger,
    setBreRetriggerCount: mocks.setCount,
    clearBreRetriggerCount: mocks.clearCount,
    clearDrsTaskIds: mocks.clearTaskIds,
  };
});
vi.mock("@insurance-poc/routes", async () => {
  const actual = await vi.importActual<typeof import("@insurance-poc/routes")>("@insurance-poc/routes");
  return { ...actual, replaceUrl: mocks.replaceUrl };
});
vi.mock("@insurance-poc/common/applicant-banner", () => ({
  ApplicantBanner: ({ name, applicationNo }: { name: string; applicationNo: string }) => (
    <div data-testid="banner">
      {name} | {applicationNo}
    </div>
  ),
}));
vi.mock("@insurance-poc/common/risk-cards", () => ({ RiskCards: () => <div data-testid="risk-cards" /> }));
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
  QuickLinksModule: () => <div data-testid="quick-links" />,
}));
vi.mock("@insurance-poc/common/applicant-profile", () => ({
  ApplicantProfile: () => <div data-testid="applicant-profile" />,
}));
vi.mock("../cuw/CuwRaiseGrievanceDialog", () => ({
  CuwRaiseGrievanceDialog: () => <div data-testid="raise-grievance" />,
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
  }: {
    onClaimAudit: () => void;
    onGrievanceHistory: () => void;
  }) => (
    <div data-testid="sdt-row">
      <button onClick={onClaimAudit}>Claim Audit</button>
      <button onClick={onGrievanceHistory}>Grievance History</button>
    </div>
  ),
}));
vi.mock("../cuw/CuwSectionDialogs", () => ({
  CuwSectionDialogs: ({ open }: { open: string | null }) => <div data-testid="section-dialog">{open ?? "none"}</div>,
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
  memberTypes: ["lifeAssured1"],
  requirements: [{ id: 1 }, { id: 2 }],
  sections: { claimAudit: { rows: [] } },
  quickLinks: { applicantProfile: [] },
  sdtRow: {},
  uwData: { breOverallDecision: "Accept", breOverallRemarks: "Within limits" },
  breData: {
    breCode: "BRE-OK",
    initialDiscrepancy: [],
    finalDiscrepancy: [],
    statusChips: [{ label: "All", count: 2 }, { label: "Pending", count: 1 }],
    detailHeaders: ["Item", "Initial", "Final"],
    detailRows: [{ label: "BRE Decision", initial: "A", final: "B" }],
  },
};

const roles = [
  { name: "HOD", config: HOD_CONFIG, roleType: "HOD_TASK" },
  { name: "Sr UW", config: SR_UW_CONFIG, roleType: "SR_UW_TASK" },
];

describe.each(roles)("$name DRS screen (retail)", ({ config, roleType, name }) => {
  function renderAt(path: string) {
    return renderUi(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/app/:applicationNo/drs" element={<ReferralDrsPage config={config} />} />
          <Route path="/noapp" element={<ReferralDrsPage config={config} />} />
          <Route path={retailPaths.inbox} element={<Where />} />
        </Routes>
      </MemoryRouter>,
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.session = { applicationNo: "", memberId: "M-1", roleType };
    mocks.retriggerState.isLoading = false;
    mocks.completeState.isLoading = false;
    mocks.fetchCuwDrs.mockResolvedValue(record);
    mocks.history.mockReturnValue({
      data: [
        {
          userName: "Ravi",
          userRole: "UW",
          decision: "Refer",
          firstUwDecision: "Refer",
          remarks: "Needs review",
          firstUwRemarks: "Needs review",
          date: "01/01/2025",
          financialDecision: "",
          medicalDecision: "",
          smokerStatus: "",
          referralReason: "",
          referralRemarks: "",
        },
      ],
    });
    mocks.canRetrigger.mockReturnValue(true);
    mocks.claimAudit.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    mocks.saveRequirements.mockReturnValue({ unwrap: () => Promise.resolve([{ id: 9 }]) });
    mocks.retrigger.mockReturnValue({
      unwrap: () =>
        Promise.resolve({ reTriggerCount: 1, barDecision: "BRE-NEW", rows: { decision: "Retriggered decision" } }),
    });
    mocks.completeTask.mockReturnValue({ unwrap: () => Promise.resolve({}) });
  });

  it("shows a message when the application number is missing", async () => {
    renderAt("/noapp");
    expect(await screen.findByRole("alert")).toHaveTextContent("Application number is missing.");
    expect(mocks.fetchCuwDrs).not.toHaveBeenCalled();
  });

  it("loads the DRS for the application, member and role", async () => {
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    expect(mocks.fetchCuwDrs).toHaveBeenCalledWith("APP-1", "M-1", roleType);
  });

  it("shows a not-found message with the role label when no record is returned", async () => {
    mocks.fetchCuwDrs.mockResolvedValue(null);
    renderAt("/app/APP-1/drs");
    expect(await screen.findByRole("alert")).toHaveTextContent(`No ${name} record was found for application APP-1.`);
  });

  it("shows the applicant banner, risk cards, BRE card and quick links", async () => {
    renderAt("/app/APP-1/drs");
    expect(await screen.findByTestId("banner")).toHaveTextContent("Asha Rao | APP-1");
    expect(screen.getByTestId("risk-cards")).toBeInTheDocument();
    expect(screen.getByTestId("bre-card")).toBeInTheDocument();
    expect(screen.getByTestId("quick-links")).toBeInTheDocument();
    expect(screen.getByTestId("bre-decision")).toHaveTextContent("BRE-OK");
  });

  it("shows the BRE overall decision and remarks", async () => {
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    expect(screen.getByText("BRE Overall Decision")).toBeInTheDocument();
    expect(screen.getByText("Accept")).toBeInTheDocument();
    expect(screen.getByText("BRE Overall Remarks")).toBeInTheDocument();
    expect(screen.getByText("Within limits")).toBeInTheDocument();
  });

  it("fetches the underwriting decision history for the application and shows it", async () => {
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    expect(mocks.history).toHaveBeenCalledWith(
      expect.objectContaining({ appNo: "APP-1" }),
      { skip: false },
    );
    expect(screen.getByText("Underwriting Decision History")).toBeInTheDocument();
    expect(screen.getByText("Needs review")).toBeInTheDocument();
  });

  it("labels the decision card with the role", async () => {
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    expect(screen.getByLabelText(`${name} Remarks`)).toBeInTheDocument();
    expect(screen.getByLabelText("Outliers")).toBeInTheDocument();
  });

  it("asks for confirmation before submitting and does nothing when cancelled", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    await user.click(screen.getByRole("button", { name: "Submit" }));
    expect(await screen.findByText("Do you want to submit the case?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(mocks.completeTask).not.toHaveBeenCalled();
  });

  it("completes the task with the remarks and clears the task ids when confirmed", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    await user.type(screen.getByLabelText(`${name} Remarks`), "Looks fine");
    await user.click(screen.getByRole("button", { name: "Submit" }));
    const confirm = await screen.findByText("Do you want to submit the case?");
    const dialog = confirm.closest("[role=dialog]") as HTMLElement;
    const buttons = dialog.querySelectorAll("button");
    await user.click(buttons[buttons.length - 1]);
    await waitFor(() => expect(mocks.completeTask).toHaveBeenCalled());
    expect(mocks.completeTask).toHaveBeenCalledWith(
      expect.objectContaining({ appNo: "APP-1", remarks: "Looks fine" }),
    );
    await waitFor(() => expect(mocks.replaceUrl).toHaveBeenCalledWith(retailPaths.inbox));
    expect(mocks.clearTaskIds).toHaveBeenCalled();
    expect(mocks.clearCount).toHaveBeenCalled();
  });

  it("stays on the screen and shows the reason when completing the task fails", async () => {
    mocks.completeTask.mockReturnValue({ unwrap: () => Promise.reject({ data: { message: "Cannot complete" } }) });
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    await user.click(screen.getByRole("button", { name: "Submit" }));
    const confirm = await screen.findByText("Do you want to submit the case?");
    const dialog = confirm.closest("[role=dialog]") as HTMLElement;
    const buttons = dialog.querySelectorAll("button");
    await user.click(buttons[buttons.length - 1]);
    expect(await screen.findByText("Cannot complete")).toBeInTheDocument();
    expect(mocks.replaceUrl).not.toHaveBeenCalled();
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
    expect(mocks.setCount).toHaveBeenCalledWith(1);
    await userEvent.setup().click(screen.getByRole("button", { name: "View BRE detail" }));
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

  it("returns to the inbox from the limit dialog", async () => {
    mocks.canRetrigger.mockReturnValue(false);
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    await user.click(screen.getByRole("button", { name: "Retrigger BRE" }));
    await user.click(await screen.findByRole("button", { name: "Ok" }));
    expect(await screen.findByTestId("where")).toHaveTextContent(retailPaths.inbox);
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

  it("opens the Grievance History dialog", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await screen.findByTestId("banner");
    await user.click(screen.getByRole("button", { name: "Grievance History" }));
    expect(screen.getByTestId("section-dialog")).toHaveTextContent("grievanceHistory");
  });
});
