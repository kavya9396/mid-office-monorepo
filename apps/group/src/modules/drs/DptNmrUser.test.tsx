import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "../../test/renderUi";
import DptNmrUser from "./DptNmrUser";

const mocks = vi.hoisted(() => ({
  drs: vi.fn(),
  saveRequirements: vi.fn(),
  completeTask: vi.fn(),
  completeState: { isLoading: false },
  clearDrsTaskIds: vi.fn(),
}));

vi.mock("../../services/drsApi", () => ({
  useGetGroupDrsQuery: mocks.drs,
  useSaveGroupDrsRequirementsMutation: () => [mocks.saveRequirements],
}));
vi.mock("../../services/completeTaskApi", () => ({
  useCompleteGroupTaskMutation: () => [mocks.completeTask, mocks.completeState],
}));
vi.mock("../../services/financialApi", () => ({
  useGetGroupFinancialDetailsQuery: () => ({ data: undefined }),
  useSaveGroupFinancialMutation: () => [vi.fn()],
}));
vi.mock("@insurance-poc/common/financial", () => ({ Financial: () => <div data-testid="financial" /> }));
vi.mock("@insurance-poc/utils", async () => {
  const actual = await vi.importActual<typeof import("@insurance-poc/utils")>("@insurance-poc/utils");
  return { ...actual, clearDrsTaskIds: mocks.clearDrsTaskIds, getMasterList: (_group: string, type?: string) => type === "DVT_TERM_DESC" ? [{ code: "ACCEPT", description: "Accept", isActive: "Y" }, { code: "OLD", description: "Old", isActive: "N" }] : [], getDrsRoleLabel: () => "" };
});
vi.mock("@insurance-poc/common/detail-card", () => ({
  DetailCard: ({ title }: { title: string }) => <div data-testid="detail-card">{title}</div>,
}));
vi.mock("@insurance-poc/common/quick-links", () => ({
  QuickLinksModule: ({
    items,
    onDialogItemClick,
  }: {
    items: { id: string; label: string }[];
    onDialogItemClick: () => void;
  }) => (
    <div data-testid="quick-links">
      {items.map((item) => (
        <button key={item.id} onClick={onDialogItemClick}>
          {item.label}
        </button>
      ))}
    </div>
  ),
}));
vi.mock("@insurance-poc/common/applicant-profile", () => ({
  ApplicantProfile: ({ open }: { open: boolean }) => (open ? <div data-testid="profile-dialog" /> : null),
}));
vi.mock("@insurance-poc/common/requirement-mgmt", async () => {
  const actual = await vi.importActual<typeof import("@insurance-poc/common/requirement-mgmt")>(
    "@insurance-poc/common/requirement-mgmt",
  );
  return {
    ...actual,
    RequirementMgmt: ({ requirements, onSave }: { requirements: unknown[]; onSave: (rows: unknown[]) => void }) => (
      <div data-testid="requirements">
        <span>{requirements.length} requirements</span>
        <button onClick={() => onSave(requirements)}>Save requirements</button>
      </div>
    ),
  };
});

vi.mock("@insurance-poc/common/decision-section", () => ({
  DecisionSection: ({
    decisionOptions,
    isSubmitting,
    onSubmit,
  }: {
    decisionOptions?: { label: string }[];
    isSubmitting: boolean;
    onSubmit: (payload: { decision: string; remarks: string; decisionCode: string }) => void;
  }) => (
    <div data-testid="decision-section">
      <span data-testid="decision-options">{decisionOptions?.map((option) => option.label).join(",")}</span>
      <button
        disabled={isSubmitting}
        onClick={() => onSubmit({ decision: "ACCEPT", remarks: "Case remarks", decisionCode: "" })}
      >
        Submit
      </button>
    </div>
  ),
}));

function Where() {
  const { pathname } = useLocation();
  return <div data-testid="where">{pathname}</div>;
}

function renderScreen() {
  return renderUi(
    <MemoryRouter initialEntries={["/app/APP-1/drs"]}>
      <Routes>
        <Route path="/app/:applicationNo/drs" element={<DptNmrUser />} />
        <Route path="/inbox" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

const loaded = {
  data: {
    cardDetails: [
      { type: "APPLICATION", attributes: [], tables: [] },
      { type: "SOURCE", attributes: [], tables: [] },
      { type: "GROUP", attributes: [], tables: [] },
      { type: "RISK", attributes: [], tables: [] },
    ],
    applicants: [],
    requirements: [{ id: 1 }, { id: 2 }, { id: 3 }],
    quickLinks: {},
    memberTypes: ["lifeAssured1"],
  },
  isLoading: false,
  isError: false,
  error: undefined,
};

describe("Group Data Entry NMR screen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.completeState.isLoading = false;
    mocks.drs.mockReturnValue(loaded);
    mocks.saveRequirements.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    mocks.completeTask.mockReturnValue({ unwrap: () => Promise.resolve({}) });
  });

  it("shows the loader while the DRS loads", () => {
    mocks.drs.mockReturnValue({ ...loaded, data: undefined, isLoading: true });
    renderScreen();
    expect(screen.getByText("Loading application...")).toBeInTheDocument();
  });

  it("shows the API error when the DRS fails", () => {
    mocks.drs.mockReturnValue({ ...loaded, data: undefined, isError: true, error: { error: "Server down" } });
    renderScreen();
    expect(screen.getByText("Server down")).toBeInTheDocument();
  });

  it("shows a default error when the DRS fails without a message", () => {
    mocks.drs.mockReturnValue({ ...loaded, data: undefined, isError: true, error: undefined });
    renderScreen();
    expect(screen.getByText("Unable to load the Group DRS.")).toBeInTheDocument();
  });

  it("loads the DRS for the GROUP_DATA_ENTRY_NMR_TASK task of the application in the URL", () => {
    renderScreen();
    expect(mocks.drs).toHaveBeenCalledWith(
      expect.objectContaining({ applicationNo: "APP-1", roleType: "GROUP_DATA_ENTRY_NMR_TASK", screenType: "GRP_DE_NMR" }),
      expect.objectContaining({ refetchOnMountOrArgChange: true }),
    );
  });

  it("shows the four detail cards with their titles", () => {
    renderScreen();
    expect(screen.getAllByTestId("detail-card").map((card) => card.textContent)).toEqual([
      "Application Detail",
      "Source Detail",
      "Group Detail",
      "Risk Detail",
    ]);
  });

  it("shows quick links and the requirements", () => {
    renderScreen();
    expect(screen.getByTestId("quick-links")).toBeInTheDocument();
    expect(screen.getByText("3 requirements")).toBeInTheDocument();
  });

  it("keeps the Applicant Profile quick link when the DRS has no such sub-section", () => {
    renderScreen();
    expect(screen.getByRole("button", { name: "Applicant Profile" })).toBeInTheDocument();
  });

  it("opens the Applicant Profile dialog when the DRS has applicant profile data", async () => {
    const user = userEvent.setup();
    mocks.drs.mockReturnValue({
      ...loaded,
      data: { ...loaded.data, quickLinks: { items: [], applicantProfile: [{ id: "lifeassured1" }] } },
    });
    renderScreen();
    expect(screen.queryByTestId("profile-dialog")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Applicant Profile" }));
    expect(screen.getByTestId("profile-dialog")).toBeInTheDocument();
  });

  it("shows a no data message instead of the dialog when there is no applicant profile", async () => {
    const user = userEvent.setup();
    renderScreen();
    await user.click(screen.getByRole("button", { name: "Applicant Profile" }));
    expect(screen.queryByTestId("profile-dialog")).not.toBeInTheDocument();
    expect(await screen.findByText("No data available for Applicant Profile.")).toBeInTheDocument();
  });

  it("has View Financial and Submit buttons", () => {
    renderScreen();
    expect(screen.getByRole("button", { name: "View Financial" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit" })).toBeEnabled();
  });

  it("submits the selected decision and remarks, clears the task ids and returns to the inbox", async () => {
    const user = userEvent.setup();
    renderScreen();
    await user.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/inbox"));
    expect(mocks.completeTask).toHaveBeenCalledWith({ appNo: "APP-1", decision: "ACCEPT", remarks: "Case remarks" });
    expect(mocks.clearDrsTaskIds).toHaveBeenCalled();
  });

  it("lists the active DVT_TERM_DESC master entries as decision options", () => {
    renderScreen();
    expect(screen.getByTestId("decision-options")).toHaveTextContent("Accept");
    expect(screen.getByTestId("decision-options")).not.toHaveTextContent("Old");
  });

  it("shows the error and stays on the screen when submit fails", async () => {
    mocks.completeTask.mockReturnValue({ unwrap: () => Promise.reject({ data: { message: "Cannot complete" } }) });
    const user = userEvent.setup();
    renderScreen();
    await user.click(screen.getByRole("button", { name: "Submit" }));
    expect(await screen.findByText(/Cannot complete|Unable to complete the task\./)).toBeInTheDocument();
    expect(screen.queryByTestId("where")).not.toBeInTheDocument();
    expect(mocks.clearDrsTaskIds).not.toHaveBeenCalled();
  });

  it("disables Submit while the task is being completed", () => {
    mocks.completeState.isLoading = true;
    renderScreen();
    expect(screen.getByRole("button", { name: "Submit" })).toBeDisabled();
  });

  it("saves the requirements with the Group line of business and confirms", async () => {
    const user = userEvent.setup();
    renderScreen();
    await user.click(screen.getByRole("button", { name: "Save requirements" }));
    expect(await screen.findByText("Requirements saved successfully.")).toBeInTheDocument();
    expect(mocks.saveRequirements).toHaveBeenCalledWith(
      expect.objectContaining({ applicationNo: "APP-1", lob: "G", roleType: "GROUP_DATA_ENTRY_NMR_TASK" }),
    );
  });

  it("shows a message when saving the requirements fails", async () => {
    mocks.saveRequirements.mockReturnValue({ unwrap: () => Promise.reject(new Error("x")) });
    const user = userEvent.setup();
    renderScreen();
    await user.click(screen.getByRole("button", { name: "Save requirements" }));
    expect(await screen.findByText(/Failed to save requirements\.|x/)).toBeInTheDocument();
  });
});