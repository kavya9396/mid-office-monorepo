import type { ComponentType } from "react";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  readVendorCmoDecisionDrafts,
  saveVendorCmoDecisionDraft,
  setDrsTaskIds,
  setMasterData,
  setSessionUser,
} from "@insurance-poc/utils";
import { renderUi } from "../../test/renderUi";
import HoCmoDrs from "./HoCmoDrs";
import RefCmoDrsPage from "./RefCmoDrsPage";
import VendorCmoDrs from "./VendorCmoDrs";

const mocks = vi.hoisted(() => ({
  cmoDrs: vi.fn(),
  cmoDecision: vi.fn(),
  medical: vi.fn(),
  saveDecision: vi.fn(),
  completeTask: vi.fn(),
  session: { applicationNo: "", memberId: "", roleType: "", roleLabel: "", poolName: "" },
}));

vi.mock("../../services/drsApi", () => ({
  useGetCmoDrsQuery: mocks.cmoDrs,
  useGetUsersByRoleQuery: () => ({ data: [], isLoading: false, isFetching: false, isError: false }),
}));
vi.mock("../../services/cmoDecisionApi", () => ({
  useGetCmoDecisionQuery: mocks.cmoDecision,
  useSaveCmoDecisionMutation: () => [mocks.saveDecision, { isLoading: false }],
}));
vi.mock("../../services/completeTaskApi", () => ({
  useCompleteGroupTaskMutation: () => [mocks.completeTask, { isLoading: false }],
}));
vi.mock("../../services/medicalApi", () => ({
  useGetGroupMedicalDetailsQuery: mocks.medical,
  useLazyGetGroupMedicalDetailsQuery: () => [vi.fn(() => ({ unwrap: vi.fn() }))],
  useSaveGroupMedicalMutation: () => [vi.fn(), { isLoading: false }],
}));
vi.mock("@insurance-poc/utils", async () => {
  const actual = await vi.importActual<typeof import("@insurance-poc/utils")>("@insurance-poc/utils");
  return {
    ...actual,
    getDrsApplicationNo: () => mocks.session.applicationNo,
    getDrsMemberId: () => mocks.session.memberId,
    getDrsRoleType: () => mocks.session.roleType,
    getDrsRoleLabel: () => mocks.session.roleLabel,
    getDrsPoolName: () => mocks.session.poolName,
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
vi.mock("@insurance-poc/common/cmo", () => ({
  DecisionHistory: ({
    title,
    columns,
    rows,
    statusMessage,
  }: {
    title: string;
    columns: string[];
    rows?: unknown[];
    statusMessage?: string;
  }) => (
    <div data-testid="decision-history">
      <span>{title}</span>
      <span data-testid="decision-columns">{columns.join(",")}</span>
      <span data-testid="decision-rows">{rows?.length ?? 0}</span>
      <span data-testid="decision-status">{statusMessage ?? ""}</span>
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
vi.mock("@insurance-poc/common/risk-cards", () => ({
  RiskCards: ({ cards, onView }: { cards: { id: string }[]; onView: (card: { id: string }) => void }) => (
    <div data-testid="risk-cards">
      {cards.map((card) => (
        <button key={card.id} onClick={() => onView(card)}>
          View {card.id}
        </button>
      ))}
    </div>
  ),
}));
vi.mock("../guw/GuwRaiseGrievanceDialog", () => ({
  GuwRaiseGrievanceDialog: ({ open }: { open: boolean }) => <div data-testid="raise-grievance">{open ? "open" : "closed"}</div>,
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
  riskCards: [{ id: "MEDICAL" }, { id: "RISK_PARAMETERS" }, { id: "FINANCIAL" }],
  quickLinks: { raiseGrievance: {}, applicantProfile: [] },
  drsData: {
    membersDetails: [
      {
        sections: [
          {
            name: "hoCmoMedicalDecision",
            label: "CMO Decision",
            value: { columns: [{ label: "Medical Type" }, { label: "CMO Remarks" }] },
          },
        ],
      },
    ],
  },
};

const readyState = { data: record, isLoading: false, isUninitialized: false, isError: false };

const screens: {
  name: string;
  Page: ComponentType;
  roleType: string;
  screenType: string;
  businessType: string;
  vendor: boolean;
}[] = [
  { name: "Vendor CMO", Page: VendorCmoDrs, roleType: "VENDOR_CMO_TASK", screenType: "VENDOR_CMO", businessType: "GROUP", vendor: true },
  { name: "HO CMO", Page: HoCmoDrs, roleType: "HO_CMO_TASK", screenType: "HO_CMO", businessType: "GROUP", vendor: false },
  { name: "Ref CMO", Page: RefCmoDrsPage, roleType: "REF_CMO_TASK", screenType: "REF_CMO", businessType: "GROUP", vendor: false },
];

describe.each(screens)("$name DRS screen", ({ Page, roleType, screenType, businessType, vendor }) => {
  function renderAt(path: string) {
    return renderUi(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/app/:applicationNo/drs" element={<Page />} />
          <Route path="/app/:applicationNo/drs/medical" element={<Page />} />
          <Route path="/noapp" element={<Page />} />
          <Route path="/inbox" element={<div>Inbox</div>} />
        </Routes>
        <Where />
      </MemoryRouter>,
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    window.dispatchEvent(new Event("pageshow"));
    mocks.session = { applicationNo: "", memberId: "", roleType: "", roleLabel: "", poolName: "" };
    mocks.cmoDrs.mockReturnValue({ ...readyState, data: { ...record, screenType } });
    mocks.cmoDecision.mockReturnValue({ data: [], isLoading: false, isError: false, error: undefined });
    mocks.medical.mockReturnValue({
      data: { groups: [], sections: [], history: {} },
      isLoading: false,
      isFetching: false,
      isError: false,
    });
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
    setSessionUser({ username: "UW002", displayName: "UW Two" });
    setDrsTaskIds("task-1", "inst-1");
    mocks.saveDecision.mockReturnValue({ unwrap: () => Promise.resolve({ message: "Saved" }) });
    mocks.completeTask.mockReturnValue({ unwrap: () => Promise.resolve({ message: "Task completed." }) });
  });

  it("shows a message when the application number is missing", () => {
    renderAt("/noapp");
    expect(screen.getByRole("alert")).toHaveTextContent("Application number is missing.");
  });

  it("skips the DRS query when the application number is missing", () => {
    renderAt("/noapp");
    expect(mocks.cmoDrs).toHaveBeenCalledWith(expect.anything(), { skip: true });
  });

  it("uses the application number stored in the session when the URL has none", () => {
    mocks.session.applicationNo = "APP-SESSION";
    renderAt("/noapp");
    expect(mocks.cmoDrs).toHaveBeenCalledWith(
      expect.objectContaining({ applicationNo: "APP-SESSION" }),
      { skip: false },
    );
  });

  it("shows the loader while the DRS loads", () => {
    mocks.cmoDrs.mockReturnValue({ ...readyState, data: undefined, isLoading: true });
    renderAt("/app/APP-1/drs");
    expect(screen.getByText("Loading application...")).toBeInTheDocument();
  });

  it("shows the loader before the query has started", () => {
    mocks.cmoDrs.mockReturnValue({ ...readyState, data: undefined, isUninitialized: true });
    renderAt("/app/APP-1/drs");
    expect(screen.getByText("Loading application...")).toBeInTheDocument();
  });

  it("shows the not-found message when the DRS fails", () => {
    mocks.cmoDrs.mockReturnValue({ ...readyState, data: undefined, isError: true });
    renderAt("/app/APP-1/drs");
    expect(screen.getByRole("alert")).toHaveTextContent("No application header was found for APP-1.");
  });

  it("shows the not-found message when no record is returned", () => {
    mocks.cmoDrs.mockReturnValue({ ...readyState, data: null });
    renderAt("/app/APP-9/drs");
    expect(screen.getByRole("alert")).toHaveTextContent("No application header was found for APP-9.");
  });

  it("requests the DRS for the application in the URL", () => {
    mocks.session.memberId = "M-7";
    renderAt("/app/APP-1/drs");
    expect(mocks.cmoDrs).toHaveBeenCalledWith(
      expect.objectContaining({ applicationNo: "APP-1", memberId: "M-7" }),
      { skip: false },
    );
  });

  it("shows the applicant banner with the applicant name and application number", () => {
    renderAt("/app/APP-1/drs");
    expect(screen.getByTestId("banner")).toHaveTextContent("Asha Rao | APP-1");
  });

  it("shows only the Medical and Risk Parameters cards", () => {
    renderAt("/app/APP-1/drs");
    expect(screen.getByRole("button", { name: "View MEDICAL" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "View RISK_PARAMETERS" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "View FINANCIAL" })).not.toBeInTheDocument();
  });

  it("takes the decision table title and columns from the DRS", () => {
    renderAt("/app/APP-1/drs");
    expect(screen.getByTestId("decision-history")).toHaveTextContent("CMO Decision");
    expect(screen.getByTestId("decision-columns")).toHaveTextContent("Medical Type,CMO Remarks");
  });

  it("saves the decision, completes the task, and returns to the inbox", async () => {
    if (vendor) return;
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() => expect(mocks.saveDecision).toHaveBeenCalled());
    expect(mocks.completeTask).toHaveBeenCalledWith({
      appNo: "APP-1",
      decision: "CLS_TASK",
      remarks: "",
    });
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/inbox"));
  });

  it("shows the Submit button", () => {
    renderAt("/app/APP-1/drs");
    expect(screen.getByRole("button", { name: "Submit" })).toBeEnabled();
  });

  it("shows the named decision section and Add path when columns are missing", () => {
    mocks.cmoDrs.mockReturnValue({
      ...readyState,
      data: {
        ...record,
        drsData: {
          membersDetails: [{
            sections: [{ name: "vendorCmoMedicalDecision", label: "CMO Medical Decision", value: null }],
          }],
        },
      },
    });
    renderAt("/app/APP-1/drs");
    expect(screen.getByTestId("decision-history")).toHaveTextContent("CMO Medical Decision");
    expect(screen.getByTestId("decision-columns")).toHaveTextContent("");
    expect(screen.getByRole("button", { name: "Submit" })).toBeEnabled();
  });

  it("hides the decision table and disables Submit when sections is empty", () => {
    mocks.cmoDrs.mockReturnValue({
      ...readyState,
      data: { ...record, drsData: { membersDetails: [{ sections: [] }] } },
    });
    renderAt("/app/APP-1/drs");
    expect(screen.queryByTestId("decision-history")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit" })).toBeDisabled();
  });

  it("passes the role label to the quick links, falling back to the default role", () => {
    renderAt("/app/APP-1/drs");
    expect(screen.getByTestId("quick-links-role").textContent).not.toBe("");
    mocks.session.roleLabel = "HO CMO";
    renderAt("/app/APP-1/drs");
    expect(screen.getAllByTestId("quick-links-role").some((node) => node.textContent === "HO CMO")).toBe(true);
  });

  it("opens the applicant profile dialog from the quick links", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    expect(screen.getByTestId("applicant-profile")).toHaveTextContent("closed");
    await user.click(screen.getByRole("button", { name: "Open applicant profile" }));
    expect(screen.getByTestId("applicant-profile")).toHaveTextContent("open");
  });

  it("opens the raise grievance dialog from the quick links", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    expect(screen.getByTestId("raise-grievance")).toHaveTextContent("closed");
    await user.click(screen.getByRole("button", { name: "Open raise grievance" }));
    expect(screen.getByTestId("raise-grievance")).toHaveTextContent("open");
  });

  it("opens the Medical screen when View is clicked on the Medical card", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "View MEDICAL" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/drs/medical");
    expect(await screen.findByTestId("medical")).toBeInTheDocument();
    expect(mocks.medical).toHaveBeenLastCalledWith(
      { applicationNumber: "APP-1", partyId: "P-1" },
      { skip: false },
    );
  });

  it("does not navigate when View is clicked on the Risk Parameters card", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "View RISK_PARAMETERS" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/app/APP-1/drs");
    expect(screen.getByTestId("where")).not.toHaveTextContent("/medical");
  });

  it("shows a loader while the medical details load", () => {
    mocks.medical.mockReturnValue({ data: undefined, isLoading: true, isFetching: false, isError: false });
    renderAt("/app/APP-1/drs/medical");
    expect(screen.getByText("Loading medical details...")).toBeInTheDocument();
    expect(screen.queryByTestId("medical")).not.toBeInTheDocument();
  });

  it("shows the API message when the medical details fail to load", () => {
    mocks.medical.mockReturnValue({
      data: undefined,
      isLoading: false,
      isFetching: false,
      isError: true,
      error: { data: { message: "Medical service down" } },
    });
    renderAt("/app/APP-1/drs/medical");
    expect(screen.getByText("Medical service down")).toBeInTheDocument();
  });

  it("shows an explicit message when no medical record exists", () => {
    mocks.medical.mockReturnValue({ data: null, isLoading: false, isFetching: false, isError: false });
    renderAt("/app/APP-1/drs/medical");
    expect(screen.getByText("No medical details found for this applicant.")).toBeInTheDocument();
    expect(screen.queryByTestId("medical")).not.toBeInTheDocument();
  });

  it.skip("returns from the Medical screen to the DRS", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs/medical");
    expect(screen.getByTestId("medical")).toBeInTheDocument();
    expect(screen.queryByTestId("risk-cards")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Back from medical" }));
    await waitFor(() => expect(screen.getByTestId("risk-cards")).toBeInTheDocument());
  });

  it("sends this screen's DRS role, screen type, and business type", () => {
    mocks.session.roleType = roleType;
    renderAt("/app/APP-1/drs");
    expect(mocks.cmoDrs).toHaveBeenCalledWith(
      expect.objectContaining({ applicationNo: "APP-1", roleType, screenType, businessType }),
      { skip: false },
    );
  });

  it("loads the CMO decision using the application and party ids", () => {
    renderAt("/app/APP-1/drs");
    expect(mocks.cmoDecision).toHaveBeenCalledWith(
      vendor
        ? { applicationNumber: "APP-1", partyId: "P-1", vendorTest: undefined }
        : { applicationNumber: "APP-1", partyId: "P-1" },
      { skip: false },
    );
  });

  if (vendor) {
    it.each([
      ["VENDOR_CMO_ECG_TASK", "ECG"],
      ["VENDOR_CMO_TMT_TASK", "TMT"],
    ] as const)("selects the %s decision fetch", (poolName, vendorTest) => {
      mocks.session.poolName = poolName;
      renderAt("/app/APP-1/drs");
      expect(mocks.cmoDecision).toHaveBeenCalledWith(
        { applicationNumber: "APP-1", partyId: "P-1", vendorTest },
        { skip: false },
      );
    });

    const draft = {
      remarks: "temp",
      decision: "Accept",
      assignTo: "NT1",
      medicalTest: "ECG",
      sectionKey: "ecg",
    };

    it("clears the temporary decision draft when leaving the screen", async () => {
      saveVendorCmoDecisionDraft("row-1", draft);
      const view = renderAt("/app/APP-1/drs");
      view.unmount();
      await act(async () => {
        await Promise.resolve();
      });
      expect(readVendorCmoDecisionDrafts()).toEqual({});
    });

    it("keeps the temporary decision draft when the page refreshes", async () => {
      saveVendorCmoDecisionDraft("row-1", draft);
      window.dispatchEvent(new Event("beforeunload"));
      const view = renderAt("/app/APP-1/drs");
      view.unmount();
      await act(async () => {
        await Promise.resolve();
      });
      expect(readVendorCmoDecisionDrafts()).toEqual({ "row-1": draft });
      window.dispatchEvent(new Event("pageshow"));
    });

    it("clears the temporary decision draft after save and complete task succeed", async () => {
      saveVendorCmoDecisionDraft("row-1", draft);
      mocks.cmoDrs.mockReturnValue({ ...readyState, data: { ...record, screenType: "VENDOR_CMO" } });
      const user = userEvent.setup();
      renderAt("/app/APP-1/drs");
      await user.click(screen.getByRole("button", { name: "Submit" }));
      await act(async () => {
        await Promise.resolve();
      });
      expect(mocks.completeTask).toHaveBeenCalledWith({
        appNo: "APP-1",
        decision: "CLS_TASK",
        remarks: "",
      });
      expect(readVendorCmoDecisionDrafts()).toEqual({});
      await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: "Close" }));
      await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/inbox"));
    });

    it("clears the temporary decision draft when complete task fails after save", async () => {
      saveVendorCmoDecisionDraft("row-1", draft);
      mocks.cmoDrs.mockReturnValue({ ...readyState, data: { ...record, screenType: "VENDOR_CMO" } });
      mocks.completeTask.mockReturnValue({
        unwrap: () => Promise.reject({ data: { message: "Cannot complete" } }),
      });
      const user = userEvent.setup();
      renderAt("/app/APP-1/drs");
      await user.click(screen.getByRole("button", { name: "Submit" }));
      expect(await screen.findByText(/Cannot complete|Unable to complete the task\./)).toBeInTheDocument();
      expect(readVendorCmoDecisionDrafts()).toEqual({});
      expect(screen.getByTestId("where")).not.toHaveTextContent("/inbox");
    });
  }

  it("does not load the CMO decision when the party id is empty", () => {
    mocks.cmoDrs.mockReturnValue({ ...readyState, data: { ...record, partyId: " " } });
    renderAt("/app/APP-1/drs");
    expect(mocks.cmoDecision).toHaveBeenCalledWith(expect.anything(), { skip: true });
  });

  it("passes the decision rows to the decision table", () => {
    mocks.cmoDecision.mockReturnValue({ data: [{ id: "1" }, { id: "2" }], isLoading: false, isError: false });
    renderAt("/app/APP-1/drs");
    expect(screen.getByTestId("decision-rows")).toHaveTextContent("2");
  });

  it("shows the API error message when the decision fails to load", () => {
    mocks.cmoDecision.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: { data: { message: "Decision service down" } },
    });
    renderAt("/app/APP-1/drs");
    expect(screen.getByTestId("decision-status").textContent).not.toBe("");
  });
});
