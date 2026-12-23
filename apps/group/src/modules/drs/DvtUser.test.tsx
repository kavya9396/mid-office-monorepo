import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "../../test/renderUi";
import DvtUser from "./DvtUser";

const mocks = vi.hoisted(() => ({
  drs: vi.fn(),
  financialQuery: vi.fn(),
  saveFinancial: vi.fn(),
  medicalQuery: vi.fn(),
  saveMedical: vi.fn(),
  saveRequirements: vi.fn(),
  saveApplicant: vi.fn(),
  validateNsdl: vi.fn(),
  completeTask: vi.fn(),
  completeState: { isLoading: false },
  dvtValidation: vi.fn(),
  dvtValidationState: { isLoading: false },
  retrigger: vi.fn(),
  retriggerState: { isLoading: false },
  canRetrigger: vi.fn(),
  setCount: vi.fn(),
  clearCount: vi.fn(),
  clearTaskIds: vi.fn(),
  masterList: vi.fn(),
  roleType: "DVT_TASK",
  roleLabel: "",
}));

vi.mock("../../services/drsApi", () => ({
  useGetGroupDrsQuery: mocks.drs,
  useSaveGroupDrsApplicantMutation: () => [mocks.saveApplicant],
  useSaveGroupDrsRequirementsMutation: () => [mocks.saveRequirements],
}));
vi.mock("../../services/financialApi", () => ({
  useGetGroupFinancialDetailsQuery: mocks.financialQuery,
  useSaveGroupFinancialMutation: () => [mocks.saveFinancial],
}));
vi.mock("../../services/medicalApi", () => ({
  useGetGroupMedicalDetailsQuery: mocks.medicalQuery,
  useSaveGroupMedicalMutation: () => [mocks.saveMedical],
}));
vi.mock("../../services/nsdlApi", () => ({ useValidateNsdlPanMutation: () => [mocks.validateNsdl] }));
vi.mock("../../services/completeTaskApi", () => ({
  useCompleteGroupTaskMutation: () => [mocks.completeTask, mocks.completeState],
}));
vi.mock("../../services/dvtValidationApi", () => ({
  useFetchDvtValidationMutation: () => [mocks.dvtValidation, mocks.dvtValidationState],
}));
vi.mock("../../services/breRetriggerApi", () => ({
  useRetriggerGroupBreMutation: () => [mocks.retrigger, mocks.retriggerState],
}));
vi.mock("@insurance-poc/utils", async () => {
  const actual = await vi.importActual<typeof import("@insurance-poc/utils")>("@insurance-poc/utils");
  return {
    ...actual,
    getDrsRoleLabel: () => mocks.roleLabel,
    getDrsRoleType: () => mocks.roleType,
    getMasterList: mocks.masterList,
    getSessionUser: () => ({ username: "UW002" }),
    canInvokeBreRetrigger: mocks.canRetrigger,
    setBreRetriggerCount: mocks.setCount,
    clearBreRetriggerCount: mocks.clearCount,
    clearDrsTaskIds: mocks.clearTaskIds,
  };
});
vi.mock("@insurance-poc/common/detail-card", () => ({
  DetailCard: ({ title }: { title: string }) => <div data-testid="detail-card">{title}</div>,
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
  Medical: ({ onBack, partyId }: { onBack: () => void; partyId: string }) => (
    <div data-testid="medical">
      <span>Medical for {partyId}</span>
      <button onClick={onBack}>Back from medical</button>
    </div>
  ),
}));
vi.mock("@insurance-poc/common/quick-links", () => ({
  QuickLinksModule: ({
    roleType,
    onDialogItemClick,
  }: {
    roleType: string;
    onDialogItemClick: (item: { id: string }) => void;
  }) => (
    <div data-testid="quick-links">
      <span data-testid="quick-links-role">{roleType}</span>
      <button onClick={() => onDialogItemClick({ id: "applicant-profile" })}>Open applicant profile</button>
    </div>
  ),
}));
vi.mock("@insurance-poc/common/decision-bar", () => ({
  DecisionBar: ({
    items,
    onRefresh,
    onViewDetail,
  }: {
    items: { label: string; value: string }[];
    onRefresh?: () => void;
    onViewDetail?: () => void;
  }) => (
    <div data-testid="bre-bar">
      <span>{items.map((item) => `${item.label}:${item.value}`).join("|")}</span>
      {onRefresh ? <button onClick={onRefresh}>BRE Retrigger</button> : null}
      {onViewDetail ? <button onClick={onViewDetail}>View BRE detail</button> : null}
    </div>
  ),
  DecisionComparisonTable: ({ rows }: { rows: { label: string; final: string }[] }) => (
    <div data-testid="bre-detail">{rows.map((row) => `${row.label}=${row.final}`).join(";")}</div>
  ),
}));
vi.mock("@insurance-poc/common/decision-section", () => ({
  DecisionSection: ({
    decisionOptions,
    isSubmitting,
    onSubmit,
    onSubmitAttempt,
  }: {
    decisionOptions?: { label: string }[];
    isSubmitting: boolean;
    onSubmit: (payload: { decision: string; remarks: string }) => void;
    onSubmitAttempt: () => void;
  }) => (
    <div data-testid="decision-section">
      <span data-testid="decision-options">{decisionOptions?.map((option) => option.label).join(",") ?? "default"}</span>
      <button
        disabled={isSubmitting}
        onClick={() => {
          onSubmitAttempt();
          onSubmit({ decision: "ACCEPT", remarks: "Case remarks" });
        }}
      >
        Submit case
      </button>
    </div>
  ),
}));
vi.mock("@insurance-poc/common/validation-list", () => ({
  ValidationList: ({ rows }: { rows: { reason: string }[] }) => (
    <div data-testid="validation-list">{rows.map((row) => row.reason).join(",")}</div>
  ),
}));
vi.mock("@insurance-poc/common/life-assured", async () => {
  const actual = await vi.importActual<typeof import("@insurance-poc/common/life-assured")>(
    "@insurance-poc/common/life-assured",
  );
  return {
    ...actual,
    LifeAssured: ({
      applicants,
      showDecisionErrors,
      onViewMedical,
      onViewFinancial,
      onMemberDecisionChange,
      onValidatePan,
      onPanStatusChange,
    }: {
      applicants: { id: string }[];
      showDecisionErrors: boolean;
      onViewMedical: (id: string) => void;
      onViewFinancial: (id: string) => void;
      onMemberDecisionChange: (id: string, value: { remarks: string; decision: string }) => void;
      onValidatePan: (id: string, input: { panNumber: string; dob: string }) => Promise<{ panValid?: boolean }>;
      onPanStatusChange: (id: string, status: { panNumber: string; dob: string }) => void;
    }) => (
      <div data-testid="life-assured">
        <span>{applicants.length} applicants</span>
        <span data-testid="decision-errors">{showDecisionErrors ? "errors" : "no-errors"}</span>
        <button onClick={() => onViewMedical("la2")}>View Medical</button>
        <button onClick={() => onViewFinancial("la2")}>View Financial</button>
        <button
          onClick={() => {
            for (const applicant of applicants) {
              onMemberDecisionChange(applicant.id, { remarks: "Member remark", decision: "ACCEPT" });
            }
          }}
        >
          Fill member decisions
        </button>
        <button onClick={() => onMemberDecisionChange("la1", { remarks: "Member remark", decision: "ACCEPT" })}>
          Fill first member only
        </button>
        <button onClick={() => void onValidatePan("la1", { panNumber: "ABCDE1234F", dob: "01/01/1990" })}>
          Validate PAN
        </button>
        <button onClick={() => onPanStatusChange("la1", { panNumber: "ZZZZZ9999Z", dob: "02/02/1991" })}>
          Change PAN
        </button>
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
    RequirementMgmt: ({
      requirements,
      onSave,
      onDirtyChange,
    }: {
      requirements: unknown[];
      onSave: (rows: unknown[]) => void;
      onDirtyChange: (dirty: boolean) => void;
    }) => (
      <div data-testid="requirements">
        <span>{requirements.length} requirements</span>
        <button onClick={() => onDirtyChange(true)}>Edit requirement</button>
        <button onClick={() => onSave(requirements)}>Save requirements</button>
      </div>
    ),
  };
});

function Where() {
  const { pathname } = useLocation();
  return <div data-testid="where">{pathname}</div>;
}

const drsData = {
  applicationNo: "APP-1",
  applicants: [
    { id: "la1", label: "Life Assured 1", partyId: "P-1", memberType: "lifeAssured1", personalFields: [] },
    { id: "la2", label: "Life Assured 2", partyId: "P-2", memberType: "lifeAssured2", personalFields: [] },
  ],
  partyProducts: {
    "P-1": [
      {
        productLineId: 1,
        partyId: "P-1",
        applicationNumber: "APP-1",
        productCode: "GL1",
        productName: "Group Life",
        lineType: "BASE",
        deciType: "Standard",
        bstdCode: null,
        sa: "5000000",
        changedSa: null,
        pt: "20",
        changedPt: null,
        ppt: null,
        changedPpt: null,
        loadingClass: null,
        loadingReason: null,
      },
    ],
  },
  memberTypes: ["lifeAssured1", "lifeAssured2"],
  profileOptions: undefined,
  cardDetails: [
    { type: "APPLICATION", attributes: [], expandedAttributes: [], tables: [] },
    { type: "SOURCE", attributes: [], expandedAttributes: [], tables: [] },
    { type: "GROUP", attributes: [], expandedAttributes: [], tables: [] },
    { type: "RISK", attributes: [], expandedAttributes: [], tables: [] },
  ],
  breDecision: {
    initialDecision: "Refer",
    decision: "Accept",
    headers: ["Item", "Initial", "Final"],
    rows: [
      { id: "decision", label: "BRE Decision", initial: "Refer", final: "Accept" },
      { id: "discrepancy", label: "Discrepancy", initial: "x", final: "No mismatch" },
    ],
  },
  dvtDecision: { decisionOptions: [], decisionCode: "" },
  requirements: [{ id: 1 }, { id: 2 }],
  quickLinks: { proposalFormLink: "", applicantProfile: [] },
};
const drsReady = { data: drsData, isLoading: false, isError: false, error: undefined };

function renderAt(path: string) {
  return renderUi(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/app/:applicationNo/drs" element={<DvtUser />} />
        <Route path="/app/:applicationNo/drs/medical" element={<DvtUser />} />
        <Route path="/app/:applicationNo/drs/financial" element={<DvtUser />} />
        <Route path="/inbox" element={<Where />} />
        <Route path="/noapp" element={<DvtUser />} />
      </Routes>
    </MemoryRouter>,
  );
}

async function submitCase(user: ReturnType<typeof userEvent.setup>, fillMembers = true) {
  if (fillMembers) await user.click(screen.getByRole("button", { name: "Fill member decisions" }));
  await user.click(screen.getByRole("button", { name: "Submit case" }));
}

describe("DVT DRS screen (group)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.roleType = "DVT_TASK";
    mocks.roleLabel = "";
    mocks.retriggerState.isLoading = false;
    mocks.completeState.isLoading = false;
    mocks.dvtValidationState.isLoading = false;
    mocks.drs.mockReturnValue(drsReady);
    mocks.financialQuery.mockReturnValue({ data: undefined });
    mocks.medicalQuery.mockReturnValue({ data: { groups: [], sections: [], history: [] }, isLoading: false, isFetching: false, isError: false });
    mocks.masterList.mockReturnValue([
      { code: "ACCEPT", description: "Accept", isActive: "Y" },
      { code: "REJECT", description: "Reject", isActive: "Y" },
      { code: "OLD", description: "Retired option", isActive: "N" },
    ]);
    mocks.canRetrigger.mockReturnValue(true);
    mocks.saveRequirements.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    mocks.dvtValidation.mockReturnValue({ unwrap: () => Promise.resolve({ partyValidations: [] }) });
    mocks.completeTask.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    mocks.validateNsdl.mockResolvedValue({
      data: {
        apiSuccess: true,
        panValid: false,
        message: "PAN invalid",
        matches: { nameMatching: false, dobMatching: false, aadharSeeding: false },
      },
    });
    mocks.retrigger.mockReturnValue({
      unwrap: () => Promise.resolve({ reTriggerCount: 1, barDecision: "Reject", rows: { discrepancy: "Fresh mismatch" } }),
    });
  });

  it("skips the DRS query when the application number is missing", () => {
    renderAt("/noapp");
    expect(mocks.drs).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ skip: true }));
  });

  it("requests the DRS for the application and always refetches on mount", () => {
    renderAt("/app/APP-1/drs");
    expect(mocks.drs).toHaveBeenCalledWith(
      expect.objectContaining({ applicationNo: "APP-1" }),
      { skip: false, refetchOnMountOrArgChange: true },
    );
  });

  it("shows the loader while the DRS loads", () => {
    mocks.drs.mockReturnValue({ ...drsReady, data: undefined, isLoading: true });
    renderAt("/app/APP-1/drs");
    expect(screen.getByText("Loading application...")).toBeInTheDocument();
  });

  it("shows the query error message when the DRS fails", () => {
    mocks.drs.mockReturnValue({ data: undefined, isLoading: false, isError: true, error: { message: "Server exploded" } });
    renderAt("/app/APP-1/drs");
    expect(screen.getByText("Server exploded")).toBeInTheDocument();
  });

  it("shows a default message when the DRS fails without text", () => {
    mocks.drs.mockReturnValue({ data: undefined, isLoading: false, isError: true, error: {} });
    renderAt("/app/APP-1/drs");
    expect(screen.getByText("Unable to load the Group DRS.")).toBeInTheDocument();
  });

  it("shows the four detail cards with their titles", () => {
    renderAt("/app/APP-1/drs");
    expect(screen.getAllByTestId("detail-card").map((card) => card.textContent)).toEqual([
      "Application Detail",
      "Source Detail",
      "Group Detail",
      "Risk Detail",
    ]);
  });

  it("shows quick links, BRE bar, requirements, life assured and the decision section", () => {
    renderAt("/app/APP-1/drs");
    expect(screen.getByTestId("quick-links")).toBeInTheDocument();
    expect(screen.getByTestId("bre-bar")).toHaveTextContent("Initial:Refer|Final:Accept");
    expect(screen.getByText("2 requirements")).toBeInTheDocument();
    expect(screen.getByText("2 applicants")).toBeInTheDocument();
    expect(screen.getByTestId("decision-section")).toBeInTheDocument();
  });

  it("shows the role label from the session in quick links", () => {
    mocks.roleLabel = "DVT Officer";
    renderAt("/app/APP-1/drs");
    expect(screen.getByTestId("quick-links-role")).toHaveTextContent("DVT Officer");
  });

  it("offers only the active DVT decision options from the master data", () => {
    renderAt("/app/APP-1/drs");
    expect(screen.getByTestId("decision-options")).toHaveTextContent("Accept,Reject");
    expect(screen.getByTestId("decision-options")).not.toHaveTextContent("Retired option");
  });

  it("falls back to the DRS decision options when the master data has none", () => {
    mocks.masterList.mockReturnValue([]);
    mocks.drs.mockReturnValue({
      ...drsReady,
      data: { ...drsData, dvtDecision: { decisionOptions: [{ label: "From DRS", value: "X" }], decisionCode: "" } },
    });
    renderAt("/app/APP-1/drs");
    expect(screen.getByTestId("decision-options")).toHaveTextContent("From DRS");
  });

  it("opens the applicant profile dialog from the quick links", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    expect(screen.getByTestId("applicant-profile")).toHaveTextContent("closed");
    await user.click(screen.getByRole("button", { name: "Open applicant profile" }));
    expect(screen.getByTestId("applicant-profile")).toHaveTextContent("open");
  });

  it("opens the Financial page for the selected applicant, loads its details and returns", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "View Financial" }));
    expect(await screen.findByTestId("financial")).toHaveTextContent("Financial for APP-1");
    expect(mocks.financialQuery).toHaveBeenLastCalledWith(
      { applicationNumber: "APP-1", partyId: "P-2" },
      { skip: false },
    );
    await user.click(screen.getByRole("button", { name: "Back from financial" }));
    expect(await screen.findByTestId("life-assured")).toBeInTheDocument();
  });

  it("opens the Medical page for the selected applicant and returns", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "View Medical" }));
    expect(await screen.findByTestId("medical")).toHaveTextContent("Medical for P-2");
    expect(mocks.medicalQuery).toHaveBeenLastCalledWith(
      { applicationNumber: "APP-1", partyId: "P-2" },
      { skip: false },
    );
    await user.click(screen.getByRole("button", { name: "Back from medical" }));
    expect(await screen.findByTestId("life-assured")).toBeInTheDocument();
  });

  it("does not load financial or medical details on the main DRS route", () => {
    renderAt("/app/APP-1/drs");
    expect(mocks.financialQuery).toHaveBeenLastCalledWith(expect.anything(), { skip: true });
    expect(mocks.medicalQuery).toHaveBeenLastCalledWith(expect.anything(), { skip: true });
  });

  it("shows a loader while the medical details load", () => {
    mocks.medicalQuery.mockReturnValue({ data: undefined, isLoading: true, isFetching: false, isError: false });
    renderAt("/app/APP-1/drs/medical");
    expect(screen.getByText("Loading medical details...")).toBeInTheDocument();
  });

  it("shows the API message when the medical details fail to load", () => {
    mocks.medicalQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      isFetching: false,
      isError: true,
      error: { data: { message: "Medical service down" } },
    });
    renderAt("/app/APP-1/drs/medical");
    expect(screen.getByText("Medical service down")).toBeInTheDocument();
  });

  it("shows a default message when the medical details fail without text", () => {
    mocks.medicalQuery.mockReturnValue({ data: undefined, isLoading: false, isFetching: false, isError: true, error: {} });
    renderAt("/app/APP-1/drs/medical");
    expect(screen.getByText("Unable to load the medical details.")).toBeInTheDocument();
  });

  it("shows an explicit message when no medical record exists, instead of another record", () => {
    mocks.medicalQuery.mockReturnValue({ data: null, isLoading: false, isFetching: false, isError: false });
    renderAt("/app/APP-1/drs/medical");
    expect(screen.getByText("No medical details found for this applicant.")).toBeInTheDocument();
    expect(screen.queryByTestId("medical")).not.toBeInTheDocument();
  });

  it("opens the BRE detail dialog with the comparison rows", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "View BRE detail" }));
    expect(await screen.findByTestId("bre-detail")).toHaveTextContent("BRE Decision=Accept;Discrepancy=No mismatch");
  });

  it("retriggers the BRE and shows the new decision and the new discrepancy in the BRE detail", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "BRE Retrigger" }));
    await waitFor(() => expect(screen.getByTestId("bre-bar")).toHaveTextContent("Final:Reject"));
    expect(mocks.retrigger).toHaveBeenCalledWith({ applicationNumber: "APP-1" });
    expect(mocks.setCount).toHaveBeenCalledWith(1);
    await user.click(screen.getByRole("button", { name: "View BRE detail" }));
    expect(await screen.findByTestId("bre-detail")).toHaveTextContent("Discrepancy=Fresh mismatch");
  });

  it("shows the limit dialog instead of retriggering when the limit is reached", async () => {
    mocks.canRetrigger.mockReturnValue(false);
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "BRE Retrigger" }));
    expect(await screen.findByText("Kindly raise ticket with IT team")).toBeInTheDocument();
    expect(mocks.retrigger).not.toHaveBeenCalled();
  });

  it("returns to the inbox from the limit dialog", async () => {
    mocks.canRetrigger.mockReturnValue(false);
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "BRE Retrigger" }));
    await user.click(await screen.findByRole("button", { name: "Ok" }));
    expect(await screen.findByTestId("where")).toHaveTextContent("/inbox");
    expect(mocks.clearCount).toHaveBeenCalled();
  });

  it("shows the reason when the BRE retrigger fails", async () => {
    mocks.retrigger.mockReturnValue({ unwrap: () => Promise.reject({ data: { message: "BRE down" } }) });
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "BRE Retrigger" }));
    expect(await screen.findByText("BRE down")).toBeInTheDocument();
  });

  it("saves the requirements for the Group line of business and confirms", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "Save requirements" }));
    expect(await screen.findByText("Requirements saved successfully.")).toBeInTheDocument();
    expect(mocks.saveRequirements).toHaveBeenCalledWith(
      expect.objectContaining({ applicationNo: "APP-1", lob: "G" }),
    );
  });

  it("shows a message when saving the requirements fails", async () => {
    mocks.saveRequirements.mockReturnValue({ unwrap: () => Promise.reject(new Error("Save blew up")) });
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "Save requirements" }));
    expect(await screen.findByText("Save blew up")).toBeInTheDocument();
  });

  it("highlights the missing member decisions and does not validate when a member decision is missing", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    expect(screen.getByTestId("decision-errors")).toHaveTextContent("no-errors");
    await user.click(screen.getByRole("button", { name: "Fill first member only" }));
    await submitCase(user, false);
    expect(screen.getByTestId("decision-errors")).toHaveTextContent("errors");
    expect(mocks.dvtValidation).not.toHaveBeenCalled();
    expect(mocks.completeTask).not.toHaveBeenCalled();
  });

  it("blocks the case submit while requirement edits are unsaved", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "Edit requirement" }));
    await submitCase(user);
    expect(await screen.findByText("Please save the requirements before submitting.")).toBeInTheDocument();
    expect(mocks.dvtValidation).not.toHaveBeenCalled();
  });

  it("blocks the case submit when a PAN was found invalid", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "Validate PAN" }));
    await waitFor(() => expect(mocks.validateNsdl).toHaveBeenCalled());
    await submitCase(user);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(mocks.dvtValidation).not.toHaveBeenCalled();
    expect(mocks.completeTask).not.toHaveBeenCalled();
  });

  it("lets the case submit again after the invalid PAN is changed", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "Validate PAN" }));
    await waitFor(() => expect(mocks.validateNsdl).toHaveBeenCalled());
    await user.click(screen.getByRole("button", { name: "Change PAN" }));
    await submitCase(user);
    await waitFor(() => expect(mocks.completeTask).toHaveBeenCalled());
  });

  it("validates each member's own decision before completing the task", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await submitCase(user);
    await waitFor(() => expect(mocks.completeTask).toHaveBeenCalled());
    expect(mocks.dvtValidation).toHaveBeenCalledWith({
      userId: "UW002",
      role: "DVT",
      applicationNo: "APP-1",
      partyDecision: [
        { partyId: "P-1", decision: "ACCEPT", referTo: [], products: drsData.partyProducts["P-1"] },
        { partyId: "P-2", decision: "ACCEPT", referTo: [], products: [] },
      ],
    });
  });

  it("completes the task, clears the task ids and returns to the inbox", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await submitCase(user);
    expect(await screen.findByTestId("where")).toHaveTextContent("/inbox");
    expect(mocks.completeTask).toHaveBeenCalledWith({ appNo: "APP-1", decision: "ACCEPT", remarks: "Case remarks" });
    expect(mocks.clearTaskIds).toHaveBeenCalled();
    expect(mocks.clearCount).toHaveBeenCalled();
  });

  it("shows the validations and does not complete the task when validation returns issues", async () => {
    mocks.dvtValidation.mockReturnValue({
      unwrap: () =>
        Promise.resolve({
          partyValidations: [
            { memberType: "Life Assured 1", validations: [{ reason: "Nominee missing", remarks: "Add nominee" }] },
          ],
        }),
    });
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await submitCase(user);
    expect(await screen.findByTestId("validation-list")).toHaveTextContent("Nominee missing");
    expect(screen.getByText("Validations")).toBeInTheDocument();
    expect(mocks.completeTask).not.toHaveBeenCalled();
  });

  it("shows the API message when the validation call fails", async () => {
    mocks.dvtValidation.mockReturnValue({ unwrap: () => Promise.reject({ data: { message: "Validation service down" } }) });
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await submitCase(user);
    expect(await screen.findByText("Validation service down")).toBeInTheDocument();
    expect(mocks.completeTask).not.toHaveBeenCalled();
  });

  it("shows a default message when the validation call fails without text", async () => {
    mocks.dvtValidation.mockReturnValue({ unwrap: () => Promise.reject({}) });
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await submitCase(user);
    expect(await screen.findByText("Unable to validate the DVT decision.")).toBeInTheDocument();
  });

  it("stays on the screen and shows the reason when completing the task fails", async () => {
    mocks.completeTask.mockReturnValue({ unwrap: () => Promise.reject({ data: { message: "Cannot complete" } }) });
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await submitCase(user);
    expect(await screen.findByText("Cannot complete")).toBeInTheDocument();
    expect(screen.queryByTestId("where")).not.toBeInTheDocument();
    expect(mocks.clearTaskIds).not.toHaveBeenCalled();
  });

  it("disables the case submit while a validation or save is in progress", () => {
    mocks.dvtValidationState.isLoading = true;
    renderAt("/app/APP-1/drs");
    expect(screen.getByRole("button", { name: "Submit case" })).toBeDisabled();
  });
});
