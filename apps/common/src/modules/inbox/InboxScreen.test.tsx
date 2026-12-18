import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "../../test/renderUi";
import { InboxScreen } from "./InboxScreen";
import type { InboxData } from "./inboxApi";
import { landingCases } from "./landingCases";

const navigate = vi.fn();

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return {
    ...actual,
    useNavigate: () => navigate,
  };
});

const drsTask = vi.hoisted(() => ({
  setDrsOpenContext: vi.fn(),
  clearDrsTaskIds: vi.fn(),
}));

vi.mock("@insurance-poc/utils", async () => {
  const actual = await vi.importActual<typeof import("@insurance-poc/utils")>("@insurance-poc/utils");
  return {
    ...actual,
    getLastLoginAt: () => "2026-10-06T14:10:20",
    setDrsOpenContext: drsTask.setDrsOpenContext,
    clearDrsTaskIds: drsTask.clearDrsTaskIds,
  };
});

function landingData(): InboxData {
  const [cvt, guw, formal] = landingCases();
  return {
    username: "UW001",
    poolData: {
      CVT_POOL: cvt ? [cvt] : [],
      GUW: guw ? [guw] : [],
      DVT_FORMAL: formal ? [formal] : [],
    },
  };
}

describe("InboxScreen", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("shows the loading state", () => {
    renderUi(
      <InboxScreen businessType="RETAIL" data={null} loading error="" onRetry={vi.fn()} />,
    );
    expect(screen.getByText("Loading inbox...")).toBeInTheDocument();
  });

  it("shows inbox when loading is false even if a stale navigation flag remains", () => {
    sessionStorage.setItem("inboxNavigationLoading", "true");
    renderUi(
      <InboxScreen
        businessType="GROUP"
        data={landingData()}
        loading={false}
        error=""
        onRetry={vi.fn()}
      />,
    );

    expect(screen.queryByText("Switching application...")).not.toBeInTheDocument();
    expect(screen.queryByText("Loading inbox...")).not.toBeInTheDocument();
    expect(screen.getByText("ALL CASES Details")).toBeInTheDocument();
    sessionStorage.removeItem("inboxNavigationLoading");
  });

  it("shows an error and retries", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    renderUi(
      <InboxScreen
        businessType="RETAIL"
        data={null}
        loading={false}
        error="Unable to load the Retail inbox."
        onRetry={onRetry}
      />,
    );

    expect(screen.getByText("Unable to load the Retail inbox.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalled();
  });

  it("switches sidebar tabs and updates the table title and rows", async () => {
    const user = userEvent.setup();
    const onLoadColumns = vi.fn(async () => []);
    const onSaveColumns = vi.fn(async (_poolKey: string, selected: string[]) => selected);
    renderUi(
      <InboxScreen
        businessType="RETAIL"
        data={landingData()}
        loading={false}
        error=""
        onRetry={vi.fn()}
        onLoadColumns={onLoadColumns}
        onSaveColumns={onSaveColumns}
      />,
    );

    expect(screen.getByText("ALL CASES Details")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "RET-CVT-001" })).toBeInTheDocument();
    expect(screen.queryByText("CUW")).not.toBeInTheDocument();

    await user.click(screen.getByText("GUW"));
    expect(await screen.findByText("GUW Details")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "RET-GUW-001" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "RET-CVT-001" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Configure columns")).toBeInTheDocument();
  });

  it("opens a case through the table", async () => {
    const user = userEvent.setup();
    navigate.mockReset();
    renderUi(
      <InboxScreen
        businessType="RETAIL"
        data={landingData()}
        loading={false}
        error=""
        onRetry={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "RET-CVT-001" }));
    expect(drsTask.setDrsOpenContext).toHaveBeenCalledWith({
      taskId: "RT-1001",
      instanceId: "RI-1001",
      roleType: "CVT_POOL",
      role: "",
      roleLabel: "CVT Pool",
      applicationNo: "RET-CVT-001",
      poolName: "CVT_POOL",
    });
    expect(navigate).toHaveBeenCalledWith("/app/RET-CVT-001/drs");
  });

  it("claims task and redirects to DRS when errorCode is 200", async () => {
    const user = userEvent.setup();
    navigate.mockReset();
    const onClaimTask = vi.fn(async () => ({
      id: "2078.569",
      state: "claim",
      message: "Task claim success",
      success: true,
      errorCode: "200",
    }));

    const data: InboxData = {
      username: "UW001",
      poolData: {
        CVT_POOL: [
          {
            rowId: "CVT-1",
            poolName: "CVT_POOL",
            applicationNo: "RET-CVT-001",
            fields: {
              applicationNo: "RET-CVT-001",
              taskId: "510",
            },
          },
        ],
      },
    };

    renderUi(
      <InboxScreen
        businessType="RETAIL"
        data={data}
        loading={false}
        error=""
        onRetry={vi.fn()}
        onClaimTask={onClaimTask}
      />,
    );

    await user.click(screen.getByRole("button", { name: "RET-CVT-001" }));
    expect(onClaimTask).toHaveBeenCalledWith("510");
    expect(navigate).toHaveBeenCalledWith("/app/RET-CVT-001/drs");
  });

  it("shows error snackbar and stays on inbox page when errorCode is 400", async () => {
    const user = userEvent.setup();
    navigate.mockReset();
    const onClaimTask = vi.fn(async () => ({
      id: "569",
      state: "claim",
      message: "Task already claimed by other user",
      success: false,
      errorCode: "400",
    }));

    const data: InboxData = {
      username: "UW001",
      poolData: {
        CVT_POOL: [
          {
            rowId: "CVT-1",
            poolName: "CVT_POOL",
            applicationNo: "RET-CVT-001",
            fields: {
              applicationNo: "RET-CVT-001",
              taskId: "510",
            },
          },
        ],
      },
    };

    renderUi(
      <InboxScreen
        businessType="RETAIL"
        data={data}
        loading={false}
        error=""
        onRetry={vi.fn()}
        onClaimTask={onClaimTask}
      />,
    );

    await user.click(screen.getByRole("button", { name: "RET-CVT-001" }));
    expect(onClaimTask).toHaveBeenCalledWith("510");
    expect(navigate).not.toHaveBeenCalled();
    expect(await screen.findByText("Task already claimed by other user")).toBeInTheDocument();
  });

  it("restores the last selected bucket from session when returning to inbox", () => {
    sessionStorage.setItem("inboxSelectedTask", "GUW");
    renderUi(
      <InboxScreen
        businessType="RETAIL"
        data={landingData()}
        loading={false}
        error=""
        onRetry={vi.fn()}
      />,
    );

    expect(screen.getByText("GUW Details")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "RET-GUW-001" })).toBeInTheDocument();
    sessionStorage.removeItem("inboxSelectedTask");
  });
});
