import { fireEvent, render, screen, waitFor /* , within */ } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "@mui/material/styles";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { appTheme } from "@insurance-poc/ui";
import preIssuanceDvtDrsMock from "./mock/preIssuanceDvtDrs.json";
import { mapPreIssuanceDvtDrsPayload } from "../../services/preIssuanceDvtService";
import PreIssuanceDvtUser from "./PreIssuanceDvtUser";

const api = vi.hoisted(() => ({
  drsQuery: vi.fn(),
  saveDecision: vi.fn(),
  completeTask: vi.fn(),
  replaceUrl: vi.fn(),
  clearDrsTaskIds: vi.fn(),
  setDrsOpenContext: vi.fn(),
}));

vi.mock("../../services/preIssuanceDvtApi", () => ({
  useGetPreIssuanceDvtDrsQuery: api.drsQuery,
  useSavePreIssuanceDvtDecisionMutation: () => [api.saveDecision, { isLoading: false }],
}));

vi.mock("../../services/completeTaskApi", () => ({
  useCompleteGroupTaskMutation: () => [api.completeTask, { isLoading: false }],
}));

vi.mock("@insurance-poc/routes", async () => {
  const actual = await vi.importActual<typeof import("@insurance-poc/routes")>("@insurance-poc/routes");
  return { ...actual, replaceUrl: api.replaceUrl };
});

vi.mock("@insurance-poc/utils", async () => {
  const actual = await vi.importActual<typeof import("@insurance-poc/utils")>("@insurance-poc/utils");
  return {
    ...actual,
    clearDrsTaskIds: api.clearDrsTaskIds,
    setDrsOpenContext: api.setDrsOpenContext,
    getDrsRoleLabel: () => "Pre Issuance DVT User",
    getSessionUser: () => ({ username: "UW002" }),
  };
});

const drsData = mapPreIssuanceDvtDrsPayload(preIssuanceDvtDrsMock);

type QueryState = { data?: unknown; isLoading?: boolean; isError?: boolean; error?: unknown };

function mockQuery(state: QueryState) {
  api.drsQuery.mockReturnValue({ data: undefined, isLoading: false, isError: false, ...state });
}

function mockMutation(fn: ReturnType<typeof vi.fn>, result: "ok" | "fail", reason: unknown = new Error("boom")) {
  fn.mockReturnValue({
    unwrap: () => (result === "ok" ? Promise.resolve({ message: "ok" }) : Promise.reject(reason)),
  });
}

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>;
}

function renderScreen(path = "/app/OB90322247/drs?callId=44776655") {
  return render(
    <ThemeProvider theme={appTheme}>
      <MemoryRouter initialEntries={[path]}>
        <LocationProbe />
        <Routes>
          <Route path="/app/:applicationNo/drs" element={<PreIssuanceDvtUser />} />
        </Routes>
      </MemoryRouter>
    </ThemeProvider>,
  );
}

describe("PreIssuanceDvtUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockQuery({ data: drsData });
    mockMutation(api.saveDecision, "ok");
    mockMutation(api.completeTask, "ok");
  });

  it("shows the loader while the DRS is loading", () => {
    mockQuery({ isLoading: true });
    renderScreen();
    expect(screen.getByText("Loading application...")).toBeInTheDocument();
  });

  it("shows a fixed message when the DRS fails to load", () => {
    mockQuery({ isError: true, error: { status: 500, data: "internal stack trace" } });
    renderScreen();
    expect(screen.getByText("Unable to load the Pre Issuance DVT DRS. Please try again.")).toBeInTheDocument();
    expect(screen.queryByText(/internal stack trace/)).not.toBeInTheDocument();
  });

  it("shows a not-found state when the API returns no record", () => {
    mockQuery({ data: null });
    renderScreen();
    expect(
      screen.getByText("No Pre Issuance servicing record was found for application OB90322247."),
    ).toBeInTheDocument();
  });

  it("asks for the application number when the route has none", () => {
    render(
      <ThemeProvider theme={appTheme}>
        <MemoryRouter initialEntries={["/drs"]}>
          <Routes>
            <Route path="/drs" element={<PreIssuanceDvtUser />} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>,
    );
    expect(screen.getByText("Application number is missing.")).toBeInTheDocument();
  });

  it("fetches with the callId from the URL only", () => {
    renderScreen();
    expect(api.drsQuery).toHaveBeenCalledWith(
      { callId: "44776655" },
      expect.objectContaining({ skip: false, refetchOnMountOrArgChange: true }),
    );
  });

  it("falls back to the application number when the URL has no callId", () => {
    renderScreen("/app/OB90322247/drs");
    expect(api.drsQuery).toHaveBeenCalledWith({ callId: "OB90322247" }, expect.anything());
  });

  it("renders the servicing details, change table and riders", () => {
    renderScreen();
    expect(screen.getByText("Pre Issuance Servicing Details")).toBeInTheDocument();
    expect(screen.getByText("SC-PI-10245")).toBeInTheDocument();
    expect(screen.getByText("LA1 - Rajesh Kumar")).toBeInTheDocument();
    expect(screen.getByText("Address / Pin Code")).toBeInTheDocument();
    expect(screen.getByText("Flat 24, Orchid Residency")).toBeInTheDocument();
    expect(screen.getByText("Old Value — Before Change")).toBeInTheDocument();
    expect(screen.getByText("New Value — After Change")).toBeInTheDocument();
  });

  it("shows the history count on the History button", () => {
    renderScreen();
    expect(screen.getByTestId("servicing-history")).toHaveTextContent("History (3)");
  });

  it("opens the history dialog and then the change details of a row", async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.click(screen.getByTestId("servicing-history"));
    expect(await screen.findByText("Pre Issuance Servicing History")).toBeInTheDocument();
    expect(screen.getByText("SC-PI-10185")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "View change details for SC-PI-10185" }));
    expect(await screen.findByText("ICIC0005678")).toBeInTheDocument();
    expect(screen.getByText("Bank Name")).toBeInTheDocument();
  });

  it("opens the Accept dialog with the member label", async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.click(screen.getByTestId("servicing-accept"));
    expect(await screen.findByText("Accept Servicing Request")).toBeInTheDocument();
    expect(screen.getByText(/Do you want to accept all displayed changes for/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Rejection Remarks")).not.toBeInTheDocument();
  });

  it("closes the decision dialog on Cancel without calling the APIs", async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.click(screen.getByTestId("servicing-accept"));
    await user.click(await screen.findByTestId("service-decision-cancel"));

    await waitFor(() => expect(screen.queryByText("Accept Servicing Request")).not.toBeInTheDocument());
    expect(api.saveDecision).not.toHaveBeenCalled();
    expect(api.completeTask).not.toHaveBeenCalled();
  });

  it("requires rejection remarks before a Reject can be confirmed", async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.click(screen.getByTestId("servicing-reject"));
    await user.click(await screen.findByTestId("service-decision-confirm"));

    expect(await screen.findByText("Rejection remarks are required.")).toBeInTheDocument();
    expect(api.saveDecision).not.toHaveBeenCalled();
  });

  it("saves ACCEPT with the callId, then completes the task and clears the task ids", async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.click(screen.getByTestId("servicing-accept"));
    await user.click(await screen.findByTestId("service-decision-confirm"));

    await waitFor(() => expect(api.saveDecision).toHaveBeenCalledTimes(1));
    expect(api.saveDecision).toHaveBeenCalledWith({
      callId: "44776655",
      applicationNo: "OB90322247",
      decision: "ACCEPT",
      userId: "UW002",
      rejectionRemarks: "",
    });
    await waitFor(() =>
      expect(api.completeTask).toHaveBeenCalledWith({
        appNo: "OB90322247",
        decision: "ACCEPT",
        remarks: "",
      }),
    );
    await waitFor(() => expect(api.clearDrsTaskIds).toHaveBeenCalled());
    expect(await screen.findByText("Decision submitted successfully")).toBeInTheDocument();
    // Let the 700 ms redirect timer fire here so it cannot leak into the next test.
    await waitFor(() => expect(api.replaceUrl).toHaveBeenCalledTimes(1), { timeout: 3000 });
  });

  it("saves REJECT with the trimmed remarks", async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.click(screen.getByTestId("servicing-reject"));
    const remarks = await screen.findByLabelText("Rejection Remarks");
    fireEvent.change(remarks, { target: { value: "  Wrong address  " } });
    await user.click(screen.getByTestId("service-decision-confirm"));

    await waitFor(() => expect(api.saveDecision).toHaveBeenCalled());
    expect(api.saveDecision).toHaveBeenCalledWith(
      expect.objectContaining({ decision: "REJECT", rejectionRemarks: "Wrong address" }),
    );
    await waitFor(() =>
      expect(api.completeTask).toHaveBeenCalledWith({
        appNo: "OB90322247",
        decision: "REJECT",
        remarks: "Wrong address",
      }),
    );
    await waitFor(() => expect(api.replaceUrl).toHaveBeenCalledTimes(1), { timeout: 3000 });
  });

  it("replaces the URL application number with the DRS one, keeping callId, and stores it in the session", async () => {
    renderScreen("/app/44776655/drs?callId=44776655");

    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent("/app/OB90322247/drs?callId=44776655"),
    );
    expect(api.setDrsOpenContext).toHaveBeenCalledWith({ applicationNo: "OB90322247" });
    // The fetch key is unchanged by the redirect.
    expect(api.drsQuery).toHaveBeenLastCalledWith({ callId: "44776655" }, expect.anything());
  });

  it("does not redirect when the URL already has the DRS application number", async () => {
    renderScreen();

    expect(await screen.findByText("Pre Issuance Servicing Details")).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent("/app/OB90322247/drs?callId=44776655");
    expect(api.setDrsOpenContext).not.toHaveBeenCalled();
  });

  it("takes the application number from the DRS data, not the URL, for the decision calls", async () => {
    const user = userEvent.setup();
    renderScreen("/app/URL-APP-NO/drs?callId=44776655");

    await user.click(screen.getByTestId("servicing-accept"));
    await user.click(await screen.findByTestId("service-decision-confirm"));

    await waitFor(() =>
      expect(api.saveDecision).toHaveBeenCalledWith(
        expect.objectContaining({ callId: "44776655", applicationNo: "OB90322247" }),
      ),
    );
    await waitFor(() =>
      expect(api.completeTask).toHaveBeenCalledWith(expect.objectContaining({ appNo: "OB90322247" })),
    );
    await waitFor(() => expect(api.replaceUrl).toHaveBeenCalledTimes(1), { timeout: 3000 });
  });

  it("saves with the application number as callId when the URL has no callId", async () => {
    const user = userEvent.setup();
    renderScreen("/app/OB90322247/drs");

    await user.click(screen.getByTestId("servicing-accept"));
    await user.click(await screen.findByTestId("service-decision-confirm"));

    await waitFor(() => expect(api.saveDecision).toHaveBeenCalled());
    expect(api.saveDecision).toHaveBeenCalledWith(expect.objectContaining({ callId: "OB90322247" }));
    await waitFor(() => expect(api.replaceUrl).toHaveBeenCalledTimes(1), { timeout: 3000 });
  });

  it("does not complete the task when the save fails and shows the fixed error text", async () => {
    const user = userEvent.setup();
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mockMutation(api.saveDecision, "fail");
    renderScreen();

    await user.click(screen.getByTestId("servicing-accept"));
    await user.click(await screen.findByTestId("service-decision-confirm"));

    expect(await screen.findByText("Unable to submit the decision. Please try again.")).toBeInTheDocument();
    expect(api.completeTask).not.toHaveBeenCalled();
    expect(api.clearDrsTaskIds).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("shows the fixed error text when completing the task fails", async () => {
    const user = userEvent.setup();
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mockMutation(api.completeTask, "fail");
    renderScreen();

    await user.click(screen.getByTestId("servicing-accept"));
    await user.click(await screen.findByTestId("service-decision-confirm"));

    expect(await screen.findByText("Unable to submit the decision. Please try again.")).toBeInTheDocument();
    expect(api.clearDrsTaskIds).not.toHaveBeenCalled();
    expect(api.replaceUrl).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("lists the API messages in a popup when the save answers SERVICING_VALIDATION_FAILED", async () => {
    const user = userEvent.setup();
    mockMutation(api.saveDecision, "fail", {
      status: 400,
      data: {
        code: "SERVICING_VALIDATION_FAILED",
        errors: [{ errorMessage: "PAN is missing" }, { errorMessage: "Address is incomplete" }],
      },
    });
    renderScreen();

    await user.click(screen.getByTestId("servicing-accept"));
    await user.click(await screen.findByTestId("service-decision-confirm"));

    expect(await screen.findByText("Servicing Validation Failed")).toBeInTheDocument();
    expect(screen.getByText("PAN is missing")).toBeInTheDocument();
    expect(screen.getByText("Address is incomplete")).toBeInTheDocument();
    expect(screen.queryByText("Accept Servicing Request")).not.toBeInTheDocument();
    expect(api.completeTask).not.toHaveBeenCalled();
    expect(api.replaceUrl).not.toHaveBeenCalled();
  });

  it("closes the validation popup with OK", async () => {
    const user = userEvent.setup();
    mockMutation(api.saveDecision, "fail", {
      status: 400,
      data: { code: "SERVICING_VALIDATION_FAILED", errors: [{ errorMessage: "PAN is missing" }] },
    });
    renderScreen();

    await user.click(screen.getByTestId("servicing-accept"));
    await user.click(await screen.findByTestId("service-decision-confirm"));
    await user.click(await screen.findByTestId("servicing-validation-ok"));

    await waitFor(() => expect(screen.queryByText("Servicing Validation Failed")).not.toBeInTheDocument());
  });

  it("returns to the Group inbox after a successful decision", async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.click(screen.getByTestId("servicing-accept"));
    await user.click(await screen.findByTestId("service-decision-confirm"));

    // The screen waits 700 ms after showing the success notice, then replaces the page.
    expect(api.replaceUrl).not.toHaveBeenCalled();
    await waitFor(() => expect(api.replaceUrl).toHaveBeenCalledTimes(1), { timeout: 3000 });
    expect(api.replaceUrl).toHaveBeenCalledWith("/group/inbox");
    expect(api.clearDrsTaskIds).toHaveBeenCalled();
  });

  // Quick links are disabled for Pre Issuance DVT.
  // it("offers the Proposal Form & Documents quick link", async () => {
  //   const user = userEvent.setup();
  //   renderScreen();
  //
  //   await user.click(screen.getByTestId("quick-links-fab"));
  //   const panel = await screen.findByTestId("quick-links-panel");
  //   expect(within(panel).getByText("Proposal Form & Documents")).toBeInTheDocument();
  //   expect(within(panel).getAllByRole("button")).toHaveLength(1);
  // });
  //
  // it("opens the Proposal Form & Documents link from the DRS in a new tab", async () => {
  //   const user = userEvent.setup();
  //   const open = vi.spyOn(window, "open").mockImplementation(() => null);
  //   mockQuery({
  //     data: mapPreIssuanceDvtDrsPayload({
  //       ...preIssuanceDvtDrsMock,
  //       membersDetails: [
  //         {
  //           subSections: [
  //             { name: "proposalFormAndDocuments", value: { link: "https://example.com/proposal.pdf" } },
  //           ],
  //         },
  //       ],
  //     }),
  //   });
  //   renderScreen();
  //
  //   await user.click(screen.getByTestId("quick-links-fab"));
  //   const panel = await screen.findByTestId("quick-links-panel");
  //   await user.click(within(panel).getByText("Proposal Form & Documents"));
  //
  //   expect(open).toHaveBeenCalledWith("https://example.com/proposal.pdf", "_blank", "noopener,noreferrer");
  //   open.mockRestore();
  // });
});
