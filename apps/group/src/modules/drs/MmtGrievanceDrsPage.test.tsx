import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { groupPaths } from "@insurance-poc/routes";
import { setMasterData } from "@insurance-poc/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "../../test/renderUi";
import MmtGrievanceDrsPage from "./MmtGrievanceDrsPage";

const mocks = vi.hoisted(() => ({
  drs: vi.fn(),
  grievances: vi.fn(),
  save: vi.fn(),
  saveState: { isLoading: false },
  completeTask: vi.fn(),
  completeState: { isLoading: false },
  clearDrsTaskIds: vi.fn(),
  roleType: "GRIEVANCE_TASK",
}));

vi.mock("../../services/drsApi", () => ({ useGetGroupDrsQuery: mocks.drs }));
vi.mock("../../services/mmtGrievanceApi", () => ({
  useGetMmtGrievancesQuery: mocks.grievances,
  useSaveMmtGrievancesMutation: () => [mocks.save, mocks.saveState],
}));
vi.mock("../../services/completeTaskApi", () => ({
  useCompleteGroupTaskMutation: () => [mocks.completeTask, mocks.completeState],
}));
vi.mock("@insurance-poc/utils", async () => {
  const actual = await vi.importActual<typeof import("@insurance-poc/utils")>("@insurance-poc/utils");
  return {
    ...actual,
    getDrsRoleType: () => mocks.roleType,
    clearDrsTaskIds: mocks.clearDrsTaskIds,
  };
});
vi.mock("@insurance-poc/common/complete-task", async () => {
  const actual = await vi.importActual<typeof import("@insurance-poc/common/complete-task")>(
    "@insurance-poc/common/complete-task",
  );
  return {
    ...actual,
    resolveCompleteTaskContext: (input: { appNo: string; decision: string; remarks: string }) => ({
      appNo: input.appNo,
      userId: "UW002",
      taskId: "task-1",
      instanceId: "inst-1",
      decision: input.decision,
      remarks: input.remarks,
    }),
  };
});
vi.mock("@insurance-poc/common/applicant-banner", () => ({
  ApplicantBanner: ({ name, applicationNo }: { name: string; applicationNo: string }) => (
    <div data-testid="banner">
      {name} | {applicationNo}
    </div>
  ),
}));
vi.mock("@insurance-poc/common/grievance-history", () => ({
  GrievanceHistory: ({ title, rows }: { title: string; rows: unknown[] }) => (
    <div data-testid="grievance-history">
      {title} ({rows.length})
    </div>
  ),
}));
vi.mock("@insurance-poc/common/mmt-grievance-decision", () => ({
  MmtGrievanceDecision: ({
    title,
    rows,
    submitting,
    onSubmit,
  }: {
    title: string;
    rows: unknown[];
    submitting: boolean;
    onSubmit: (rows: unknown[]) => void;
  }) => (
    <div data-testid="grievance-decision">
      <span>
        {title} ({rows.length})
      </span>
      <button disabled={submitting} onClick={() => onSubmit(rows)}>
        Submit grievances
      </button>
    </div>
  ),
}));

function Where() {
  const { pathname } = useLocation();
  return <div data-testid="where">{pathname}</div>;
}

function renderAt(path: string) {
  return renderUi(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/app/:applicationNo/drs" element={<MmtGrievanceDrsPage />} />
        <Route path="/noapp" element={<MmtGrievanceDrsPage />} />
        <Route path={groupPaths.inbox} element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

const memberContext = { applicationNo: "APP-1", partyId: "P-1" };
const drsData = {
  applicantName: "Asha Rao",
  applicationNo: "APP-1",
  rowDetails: [],
  memberContext,
  grievanceHistoryTitle: "Grievance History",
  grievanceHistoryColumns: [],
  tpaGrievanceTitle: "TPA Grievance",
  tpaGrievanceColumns: [],
};
const drsReady = { data: drsData, isLoading: false, isSuccess: true, isError: false, error: undefined };
const grievancesReady = {
  data: { grievanceHistory: [{ id: "h1" }, { id: "h2" }], openGrievances: [{ id: "o1" }] },
  isLoading: false,
  isError: false,
  error: undefined,
};

describe("Group MMT Grievance DRS screen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setMasterData({
      data: {
        misc: [
          {
            code: "CLS_TASK",
            description: "Close Task",
            value: "Close Task",
            isActive: "Y",
            type: "CLOSE_TASK",
          },
        ],
      },
      unknownTypes: [],
    });
    mocks.roleType = "GRIEVANCE_TASK";
    mocks.saveState.isLoading = false;
    mocks.completeState.isLoading = false;
    mocks.drs.mockReturnValue(drsReady);
    mocks.grievances.mockReturnValue(grievancesReady);
    mocks.save.mockReturnValue({ unwrap: () => Promise.resolve({ message: "Grievances saved." }) });
    mocks.completeTask.mockReturnValue({ unwrap: () => Promise.resolve({ message: "Task completed." }) });
  });

  it("shows a message when the application number is missing", () => {
    renderAt("/noapp");
    expect(screen.getAllByRole("alert")[0]).toHaveTextContent("Application number is missing.");
  });

  it("skips the DRS query when the application number is missing", () => {
    renderAt("/noapp");
    expect(mocks.drs).toHaveBeenCalledWith(expect.anything(), { skip: true });
  });

  it("requests the DRS with the MMT screen type and the session role", () => {
    renderAt("/app/APP-1/drs");
    expect(mocks.drs).toHaveBeenCalledWith(
      expect.objectContaining({ applicationNo: "APP-1", roleType: "GRIEVANCE_TASK", screenType: "MMT" }),
      { skip: false },
    );
  });

  it("shows the loader while the DRS loads", () => {
    mocks.drs.mockReturnValue({ ...drsReady, data: undefined, isLoading: true, isSuccess: false });
    renderAt("/app/APP-1/drs");
    expect(screen.getByText("Loading grievance details...")).toBeInTheDocument();
  });

  it("shows the loader while the grievances load", () => {
    mocks.grievances.mockReturnValue({ ...grievancesReady, data: undefined, isLoading: true });
    renderAt("/app/APP-1/drs");
    expect(screen.getByText("Loading grievance details...")).toBeInTheDocument();
    expect(screen.queryByTestId("banner")).not.toBeInTheDocument();
  });

  it("shows the applicant banner, grievance history and open grievances", () => {
    renderAt("/app/APP-1/drs");
    expect(screen.getByTestId("banner")).toHaveTextContent("Asha Rao | APP-1");
    expect(screen.getByTestId("grievance-history")).toHaveTextContent("Grievance History (2)");
    expect(screen.getByTestId("grievance-decision")).toHaveTextContent("TPA Grievance (1)");
  });

  it("does not fetch grievances until the member context is known", () => {
    mocks.drs.mockReturnValue({ ...drsReady, data: undefined, isSuccess: false });
    renderAt("/app/APP-1/drs");
    expect(mocks.grievances).toHaveBeenCalledWith(undefined, { skip: true });
  });

  it("fetches the grievances using the member context from the DRS", () => {
    renderAt("/app/APP-1/drs");
    expect(mocks.grievances).toHaveBeenCalledWith(memberContext, { skip: false });
  });

  it("shows a not-found message when the DRS returns no record", () => {
    mocks.drs.mockReturnValue({ ...drsReady, data: null });
    renderAt("/app/APP-1/drs");
    expect(screen.getByRole("alert")).toHaveTextContent("No MMT grievance record was found for application APP-1.");
  });

  it("shows the API message when the DRS fails", () => {
    mocks.drs.mockReturnValue({
      data: undefined,
      isLoading: false,
      isSuccess: false,
      isError: true,
      error: { data: { message: "DRS unavailable" } },
    });
    renderAt("/app/APP-1/drs");
    expect(screen.getByRole("alert")).toHaveTextContent("DRS unavailable");
  });

  it("shows a default message when the DRS fails without text", () => {
    mocks.drs.mockReturnValue({ data: undefined, isLoading: false, isSuccess: false, isError: true, error: {} });
    renderAt("/app/APP-1/drs");
    expect(screen.getByRole("alert")).toHaveTextContent("Unable to load MMT DRS details.");
  });

  it("shows a default message when the grievances fail to load", () => {
    mocks.grievances.mockReturnValue({ data: undefined, isLoading: false, isError: true, error: {} });
    renderAt("/app/APP-1/drs");
    expect(screen.getByRole("alert")).toHaveTextContent("Unable to load grievances.");
  });

  it("saves the open grievances, completes the task, and returns to the inbox", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "Submit grievances" }));
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent(groupPaths.inbox));
    expect(mocks.save).toHaveBeenCalledWith({ context: memberContext, rows: [{ id: "o1" }] });
    expect(mocks.completeTask).toHaveBeenCalledWith({
      appNo: "APP-1",
      decision: "CLS_TASK",
      remarks: "",
    });
    expect(mocks.clearDrsTaskIds).toHaveBeenCalled();
  });

  it("does not complete the task or navigate when save succeeds but complete fails", async () => {
    mocks.completeTask.mockReturnValue({
      unwrap: () => Promise.reject({ data: { message: "Cannot complete" } }),
    });
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "Submit grievances" }));
    expect(await screen.findByText(/Cannot complete|Unable to complete the task\./)).toBeInTheDocument();
    expect(screen.queryByTestId("where")).not.toBeInTheDocument();
    expect(mocks.clearDrsTaskIds).not.toHaveBeenCalled();
  });

  it("shows the API error and stays on the screen when saving fails", async () => {
    mocks.save.mockReturnValue({ unwrap: () => Promise.reject({ data: { message: "Save failed on server" } }) });
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "Submit grievances" }));
    expect(await screen.findByText("Save failed on server")).toBeInTheDocument();
    expect(screen.queryByTestId("where")).not.toBeInTheDocument();
  });

  it("shows a default message when saving fails without text", async () => {
    mocks.save.mockReturnValue({ unwrap: () => Promise.reject({}) });
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "Submit grievances" }));
    expect(await screen.findByText("Unable to save grievances.")).toBeInTheDocument();
  });

  it("disables the submit action while saving", () => {
    mocks.saveState.isLoading = true;
    renderAt("/app/APP-1/drs");
    expect(screen.getByRole("button", { name: "Submit grievances" })).toBeDisabled();
  });
});
