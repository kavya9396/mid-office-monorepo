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
  useSaveRetailDrsApplicantMutation: () => [vi.fn()],
}));
vi.mock("../../services/nsdlApi", () => ({
  useValidateNsdlPanMutation: () => [vi.fn()],
}));
vi.mock("./CvtEditApplicantDialog", () => ({ CvtEditApplicantDialog: () => null }));
vi.mock("./CvtUser", () => ({ isDobGenderEditDisabled: () => false }));
vi.mock("../../services/breRetriggerApi", () => ({
  useRetriggerRetailBreMutation: () => [vi.fn(), { isLoading: false }],
}));
vi.mock("./RetailDrsBreDecisionSection", () => ({
  RetailDrsBreDecisionSection: () => <div data-testid="bre-section" />,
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
  return { ...actual, clearDrsTaskIds: mocks.clearDrsTaskIds, getMasterList: (_group: string, type?: string) => type === "CVT_TERM_DESC" ? [{ code: "ACCEPT", description: "Accept", isActive: "Y" }, { code: "OLD", description: "Old", isActive: "N" }] : [] };
});
vi.mock("@insurance-poc/common/applicant-banner", () => ({
  ApplicantBanner: ({ applicationNo }: { applicationNo: string }) => <div data-testid="banner">{applicationNo}</div>,
}));
vi.mock("@insurance-poc/common/life-assured", async () => {
  const actual = await vi.importActual<typeof import("@insurance-poc/common/life-assured")>(
    "@insurance-poc/common/life-assured",
  );
  return {
    ...actual,
    LifeAssured: ({
      applicants,
      onViewFinancial,
    }: {
      applicants: unknown[];
      onViewFinancial?: (id: string) => void;
    }) => (
      <div data-testid="life-assured">
        <span>{applicants.length} applicants</span>
        {onViewFinancial && (
          <button type="button" onClick={() => onViewFinancial("la1")}>
            View Financial
          </button>
        )}
      </div>
    ),
  };
});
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
        <Route path="/app/:applicationNo/drs" element={<CptNmrUser />} />
        <Route path="/inbox" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

const loaded = {
  data: {
    rowDetails: [],
    quickLinkItems: [{ id: "applicant-profile", label: "Applicant Profile" }],
    applicants: [],
    requirements: [{ id: 1 }, { id: 2 }],
    profileOptions: [],
    editValues: {},
    breDecision: {
      headers: { label: "BRE", initial: "Initial BRE", final: "Final BRE" },
      rows: [],
      initialDecision: "",
      decision: "",
    },
  },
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

  it("shows the banner, BRE section, requirements and applicant profile section", () => {
    renderScreen();
    expect(screen.getByTestId("banner")).toHaveTextContent("APP-1");
    expect(screen.getByTestId("bre-section")).toBeInTheDocument();
    expect(screen.getByText("2 requirements")).toBeInTheDocument();
    expect(screen.getByTestId("life-assured")).toHaveTextContent("0 applicants");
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

  it("lists the active CVT_TERM_DESC master entries as decision options", () => {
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
