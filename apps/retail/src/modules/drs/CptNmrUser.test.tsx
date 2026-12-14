import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "../../test/renderUi";
import CptNmrUser from "./CptNmrUser";

const mocks = vi.hoisted(() => ({
  drs: vi.fn(),
  saveRequirements: vi.fn(),
  completeTask: vi.fn(),
  completeState: { isLoading: false },
  clearDrsTaskIds: vi.fn(),
}));

vi.mock("../../services/drsApi", () => ({
  useGetRetailDrsQuery: mocks.drs,
  useSaveRetailDrsRequirementsMutation: () => [mocks.saveRequirements],
}));
vi.mock("../../services/financialApi", () => ({
  useGetRetailFinancialDetailsQuery: () => ({ data: undefined }),
  useSaveRetailFinancialMutation: () => [vi.fn()],
}));
vi.mock("@insurance-poc/common/financial", () => ({ Financial: () => <div data-testid="financial" /> }));
vi.mock("../../services/completeTaskApi", () => ({
  useCompleteRetailTaskMutation: () => [mocks.completeTask, mocks.completeState],
}));
vi.mock("@insurance-poc/utils", async () => {
  const actual = await vi.importActual<typeof import("@insurance-poc/utils")>("@insurance-poc/utils");
  return { ...actual, clearDrsTaskIds: mocks.clearDrsTaskIds, getDrsRoleLabel: () => "" };
});
vi.mock("@insurance-poc/common/applicant-banner", () => ({
  ApplicantBanner: ({ applicationNo }: { applicationNo: string }) => <div data-testid="banner">{applicationNo}</div>,
}));
vi.mock("@insurance-poc/common/applicant-profile", () => ({
  ApplicantProfile: ({ open }: { open: boolean }) => (open ? <div data-testid="profile-dialog" /> : null),
}));
vi.mock("@insurance-poc/common/quick-links", () => ({
  QuickLinksModule: ({ items, onDialogItemClick }: { items: { id: string; label: string }[]; onDialogItemClick: () => void }) => (
    <div data-testid="quick-links">
      {items.map((item) => (
        <button key={item.id} onClick={onDialogItemClick}>
          {item.label}
        </button>
      ))}
    </div>
  ),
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

function Where() {
  const { pathname } = useLocation();
  return <div data-testid="where">{pathname}</div>;
}

function renderScreen() {
  return renderUi(
    <MemoryRouter initialEntries={["/app/APP-1/drs"]}>
      <Routes>
        <Route path="/app/:applicationNo/drs" element={<CptNmrUser />} />
        <Route path="/inbox" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

const loaded = {
  data: { rowDetails: [], quickLinkItems: [{ id: "applicant-profile", label: "Applicant Profile" }], applicants: [], requirements: [{ id: 1 }, { id: 2 }], profileOptions: [] },
  isLoading: false,
  isError: false,
  error: undefined,
};

describe("CPT Data Entry NMR screen", () => {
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
    expect(screen.getByText("Unable to load the Retail DRS.")).toBeInTheDocument();
  });

  it("loads the DRS for the CPT MR task of the application in the URL", () => {
    renderScreen();
    expect(mocks.drs).toHaveBeenCalledWith(
      expect.objectContaining({ applicationNo: "APP-1", roleType: "CPT_DATA_ENTRY_NMR_TASK", screenType: "CPT_DE_NMR" }),
      expect.objectContaining({ refetchOnMountOrArgChange: true }),
    );
  });

  it("shows the banner, Applicant Profile quick link and requirements", () => {
    renderScreen();
    expect(screen.getByTestId("banner")).toHaveTextContent("APP-1");
    expect(screen.getByRole("button", { name: "Applicant Profile" })).toBeInTheDocument();
    expect(screen.getByText("2 requirements")).toBeInTheDocument();
  });

  it("opens the Applicant Profile dialog from the quick link", async () => {
    const user = userEvent.setup();
    mocks.drs.mockReturnValue({ ...loaded, data: { ...loaded.data, applicants: [{ id: "lifeassured1" }] } });
    renderScreen();
    expect(screen.queryByTestId("profile-dialog")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Applicant Profile" }));
    expect(screen.getByTestId("profile-dialog")).toBeInTheDocument();
  });

  it("keeps the Applicant Profile quick link when the DRS has no such sub-section", () => {
    mocks.drs.mockReturnValue({ ...loaded, data: { ...loaded.data, quickLinkItems: [] } });
    renderScreen();
    expect(screen.getByRole("button", { name: "Applicant Profile" })).toBeInTheDocument();
  });

  it("shows a no data message instead of the dialog when there is no applicant profile", async () => {
    const user = userEvent.setup();
    mocks.drs.mockReturnValue({ ...loaded, data: { ...loaded.data, quickLinkItems: [], applicants: [] } });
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

  it("submits with the CLS_TASK decision, clears the task ids and returns to the inbox", async () => {
    const user = userEvent.setup();
    renderScreen();
    await user.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/inbox"));
    expect(mocks.completeTask).toHaveBeenCalledWith({ appNo: "APP-1", decision: "CLS_TASK", remarks: "" });
    expect(mocks.clearDrsTaskIds).toHaveBeenCalled();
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

  it("saves the requirements with the Retail line of business and confirms", async () => {
    const user = userEvent.setup();
    renderScreen();
    await user.click(screen.getByRole("button", { name: "Save requirements" }));
    expect(await screen.findByText("Requirements saved successfully.")).toBeInTheDocument();
    expect(mocks.saveRequirements).toHaveBeenCalledWith(
      expect.objectContaining({ applicationNo: "APP-1", lob: "R", roleType: "CPT_DATA_ENTRY_NMR_TASK" }),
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
