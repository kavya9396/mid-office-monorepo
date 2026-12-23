import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "../../test/renderUi";
import CvtUser from "./CvtUser";

const mocks = vi.hoisted(() => ({
  drs: vi.fn(),
  history: vi.fn(),
  pivvQuery: vi.fn(),
  financialQuery: vi.fn(),
  medicalQuery: vi.fn(),
  saveFinancial: vi.fn(),
  saveMedical: vi.fn(),
  saveRequirements: vi.fn(),
  saveApplicant: vi.fn(),
  validateNsdl: vi.fn(),
  completeTask: vi.fn(),
  completeState: { isLoading: false },
  cvtValidation: vi.fn(),
  cvtValidationState: { isLoading: false },
  retrigger: vi.fn(),
  retriggerState: { isLoading: false },
  canRetrigger: vi.fn(),
  setCount: vi.fn(),
  clearCount: vi.fn(),
  clearTaskIds: vi.fn(),
  masterList: vi.fn(),
  roleType: "CVT_TASK",
  roleLabel: "",
}));

vi.mock("../../services/drsApi", () => ({
  useGetRetailDrsQuery: mocks.drs,
  useGetRetailPivvDetailsQuery: mocks.pivvQuery,
  useGetRetailUwDecisionHistoryQuery: mocks.history,
  useSaveRetailDrsApplicantMutation: () => [mocks.saveApplicant],
  useSaveRetailDrsRequirementsMutation: () => [mocks.saveRequirements],
}));
vi.mock("../../services/financialApi", () => ({
  useGetRetailFinancialDetailsQuery: mocks.financialQuery,
  useSaveRetailFinancialMutation: () => [mocks.saveFinancial],
}));
vi.mock("../../services/medicalApi", () => ({
  useGetRetailMedicalDetailsQuery: mocks.medicalQuery,
  useSaveRetailMedicalMutation: () => [mocks.saveMedical],
}));
vi.mock("../../services/nsdlApi", () => ({ useValidateNsdlPanMutation: () => [mocks.validateNsdl] }));
vi.mock("../../services/completeTaskApi", () => ({
  useCompleteRetailTaskMutation: () => [mocks.completeTask, mocks.completeState],
}));
vi.mock("../../services/cvtValidationApi", () => ({
  useFetchCvtValidationMutation: () => [mocks.cvtValidation, mocks.cvtValidationState],
}));
vi.mock("../../services/breRetriggerApi", () => ({
  useRetriggerRetailBreMutation: () => [mocks.retrigger, mocks.retriggerState],
}));
vi.mock("@insurance-poc/utils", async () => {
  const actual = await vi.importActual<typeof import("@insurance-poc/utils")>("@insurance-poc/utils");
  return {
    ...actual,
    getDrsRoleLabel: () => mocks.roleLabel || "CVT User",
    getDrsRoleType: () => mocks.roleType,
    getMasterList: mocks.masterList,
    getSessionUser: () => ({ username: "UW001" }),
    canInvokeBreRetrigger: mocks.canRetrigger,
    setBreRetriggerCount: mocks.setCount,
    clearBreRetriggerCount: mocks.clearCount,
    clearDrsTaskIds: mocks.clearTaskIds,
  };
});
vi.mock("@insurance-poc/common/applicant-banner", () => ({
  ApplicantBanner: ({ applicationNo }: { applicationNo: string }) => <div data-testid="banner">Banner {applicationNo}</div>,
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
vi.mock("@insurance-poc/common/quick-links", () => ({
  QuickLinksModule: ({ roleType, items }: { roleType: string; items: { label: string }[] }) => (
    <div data-testid="quick-links">
      <span data-testid="quick-links-role">{roleType}</span>
      <span data-testid="quick-links-items">{items.map((item) => item.label).join(",")}</span>
    </div>
  ),
}));
vi.mock("@insurance-poc/common/decision-history", () => ({
  DecisionHistory: ({ rows }: { rows: unknown[] }) => <div data-testid="decision-history">{rows.length} history rows</div>,
}));
vi.mock("@insurance-poc/common/pivv-details", () => ({
  PivvDetails: ({ rows }: { rows: unknown[] }) => <div data-testid="pivv">{rows.length} pivv rows</div>,
}));
vi.mock("@insurance-poc/common/decision-bar", () => ({
  DecisionBar: ({
    title,
    items,
    onRefresh,
    onViewDetail,
  }: {
    title: string;
    items: { label: string; value: string }[];
    onRefresh?: () => void;
    onViewDetail?: () => void;
  }) => (
    <div data-testid={`bar-${title}`}>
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
  }: {
    decisionOptions: { label: string }[];
    isSubmitting: boolean;
    onSubmit: (payload: { decision: string; remarks: string }) => void;
  }) => (
    <div data-testid="decision-section">
      <span data-testid="decision-options">{decisionOptions.map((option) => option.label).join(",")}</span>
      <button disabled={isSubmitting} onClick={() => onSubmit({ decision: "APPROVE", remarks: "All good" })}>
        Submit decision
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
      onViewMedical,
      onViewFinancial,
      renderEditDialog,
    }: {
      applicants: { id: string }[];
      onViewMedical: (id: string) => void;
      onViewFinancial: (id: string) => void;
      renderEditDialog?: (applicant: { id: string }, onClose: () => void) => React.ReactNode;
    }) => (
      <div data-testid="life-assured">
        <span>{applicants.length} applicants</span>
        <button onClick={() => onViewMedical("la2")}>View Medical</button>
        <button onClick={() => onViewFinancial("la2")}>View Financial</button>
        {renderEditDialog && applicants[0] && renderEditDialog(applicants[0], () => {})}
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
vi.mock("./CvtEditApplicantDialog", () => ({
  CvtEditApplicantDialog: ({ isDobGenderDisabled }: { isDobGenderDisabled?: boolean }) => (
    <div data-testid="edit-dialog" data-dob-gender-disabled={String(isDobGenderDisabled)} />
  ),
}));

function Where() {
  const { pathname } = useLocation();
  return <div data-testid="where">{pathname}</div>;
}

const drsData = {
  rowDetails: [],
  quickLinkItems: [
    { id: "proposal-documents", label: "Proposal Form & Documents" },
    { id: "open-tasks", label: "Open Tasks" },
    { id: "audit-trail", label: "Audit Trail" },
  ],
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
  breDecision: {
    initialDecision: "Refer",
    decision: "Accept",
    headers: ["Item", "Initial", "Final"],
    rows: [
      { id: "decision", label: "BRE Decision", initial: "Refer", final: "Accept" },
      { id: "discrepancy", label: "Discrepancy", initial: "x", final: "No mismatch" },
      {
        id: "timestamp",
        label: "BRE Timestamp",
        initial: "12/11/2026, 1248hrs",
        final: "18/11/2026, 1643hrs",
      },
    ],
  },
  requirements: [{ id: 1 }, { id: 2 }],
  pivvDetails: [{ id: "p1" }],
  editValues: {},
  profileOptions: [],
};
const drsReady = { data: drsData, isLoading: false, isError: false, error: undefined };

function renderAt(path: string) {
  return renderUi(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/app/:applicationNo/drs" element={<CvtUser />} />
        <Route path="/app/:applicationNo/drs/medical" element={<CvtUser />} />
        <Route path="/app/:applicationNo/drs/financial" element={<CvtUser />} />
        <Route path="/inbox" element={<Where />} />
        <Route path="/noapp" element={<CvtUser />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("CVT DRS screen (retail)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.roleType = "CVT_TASK";
    mocks.roleLabel = "";
    mocks.retriggerState.isLoading = false;
    mocks.completeState.isLoading = false;
    mocks.cvtValidationState.isLoading = false;
    mocks.drs.mockReturnValue(drsReady);
    mocks.history.mockReturnValue({ data: [{ id: "h1" }, { id: "h2" }] });
    mocks.pivvQuery.mockReturnValue({ data: [{ id: "p1" }] });
    mocks.financialQuery.mockReturnValue({ data: undefined });
    mocks.medicalQuery.mockReturnValue({ data: undefined });
    mocks.masterList.mockReturnValue([
      { code: "APPROVE", description: "Approve", isActive: "Y" },
      { code: "REJECT", description: "Reject", isActive: "Y" },
      { code: "OLD", description: "Retired option", isActive: "N" },
    ]);
    mocks.canRetrigger.mockReturnValue(true);
    mocks.saveRequirements.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    mocks.cvtValidation.mockReturnValue({ unwrap: () => Promise.resolve({ partyValidations: [] }) });
    mocks.completeTask.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    mocks.retrigger.mockReturnValue({
      unwrap: () =>
        Promise.resolve({ reTriggerCount: 1, barDecision: "Reject", rows: { discrepancy: "Fresh mismatch" } }),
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
    expect(screen.getByText("Unable to load the Retail DRS.")).toBeInTheDocument();
  });

  it("shows a default message when no DRS data is returned", () => {
    mocks.drs.mockReturnValue({ data: undefined, isLoading: false, isError: false, error: undefined });
    renderAt("/app/APP-1/drs");
    expect(screen.getByText("Unable to load the Retail DRS.")).toBeInTheDocument();
  });

  it("shows the banner, quick links, BRE bars, requirements, life assured, PIVV and history", () => {
    renderAt("/app/APP-1/drs");
    expect(screen.getByTestId("banner")).toHaveTextContent("APP-1");
    expect(screen.getByTestId("quick-links-items")).toHaveTextContent("Proposal Form & Documents,Open Tasks,Audit Trail");
    expect(screen.getByTestId("bar-BRE Decision")).toHaveTextContent("Initial:Refer|Final:Accept");
    expect(screen.getByTestId("bar-BRE Discrepancy")).toHaveTextContent("Final:No mismatch");
    expect(screen.getByText("2 requirements")).toBeInTheDocument();
    expect(screen.getByText("2 applicants")).toBeInTheDocument();
    expect(screen.getByTestId("pivv")).toHaveTextContent("1 pivv rows");
    expect(screen.getByTestId("decision-history")).toHaveTextContent("2 history rows");
  });

  it("shows the CVT User role in quick links when the session has no role label", () => {
    renderAt("/app/APP-1/drs");
    expect(screen.getByTestId("quick-links-role")).toHaveTextContent("CVT User");
  });

  it("shows the role label from the session in quick links", () => {
    mocks.roleLabel = "CVT Underwriter";
    renderAt("/app/APP-1/drs");
    expect(screen.getByTestId("quick-links-role")).toHaveTextContent("CVT Underwriter");
  });

  it("offers only the active CVT decision options", () => {
    renderAt("/app/APP-1/drs");
    expect(screen.getByTestId("decision-options")).toHaveTextContent("Approve,Reject");
    expect(screen.getByTestId("decision-options")).not.toHaveTextContent("Retired option");
  });

  it("fetches the underwriting decision history for the application", () => {
    renderAt("/app/APP-1/drs");
    expect(mocks.history).toHaveBeenCalledWith({ applicationNumber: "APP-1" }, { skip: false });
  });

  it("opens the Medical page for the selected applicant and returns to the DRS", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "View Medical" }));
    expect(await screen.findByTestId("medical")).toBeInTheDocument();
    expect(screen.queryByTestId("life-assured")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Back from medical" }));
    expect(await screen.findByTestId("life-assured")).toBeInTheDocument();
  });

  it("opens the Financial page for the selected applicant and loads its details", async () => {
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

  it("does not load the financial details on the main DRS route", () => {
    renderAt("/app/APP-1/drs");
    expect(mocks.financialQuery).toHaveBeenLastCalledWith(expect.anything(), { skip: true });
  });

  it("opens the BRE detail dialog with the comparison rows", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "View BRE detail" }));
    expect(await screen.findByTestId("bre-detail")).toHaveTextContent(
      "BRE Decision=Accept;Discrepancy=No mismatch;BRE Timestamp=18 Nov 2026, 04:43:00 pm",
    );
  });

  it("retriggers the BRE and shows the new decision and the new discrepancy in the BRE detail", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "BRE Retrigger" }));
    await waitFor(() => expect(screen.getByTestId("bar-BRE Decision")).toHaveTextContent("Final:Reject"));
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

  it("saves the requirements for the Retail line of business and confirms", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "Save requirements" }));
    expect(await screen.findByText("Requirements saved successfully.")).toBeInTheDocument();
    expect(mocks.saveRequirements).toHaveBeenCalledWith(
      expect.objectContaining({ applicationNo: "APP-1", lob: "R" }),
    );
  });

  it("shows a message when saving the requirements fails", async () => {
    mocks.saveRequirements.mockReturnValue({ unwrap: () => Promise.reject(new Error("Save blew up")) });
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "Save requirements" }));
    expect(await screen.findByText("Save blew up")).toBeInTheDocument();
  });

  it("blocks the decision submit while requirement edits are unsaved", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "Edit requirement" }));
    await user.click(screen.getByRole("button", { name: "Submit decision" }));
    expect(await screen.findByText("Please save the requirements before submitting.")).toBeInTheDocument();
    expect(mocks.cvtValidation).not.toHaveBeenCalled();
    expect(mocks.completeTask).not.toHaveBeenCalled();
  });

  it("validates the decision for every applicant before completing the task", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "Submit decision" }));
    await waitFor(() => expect(mocks.completeTask).toHaveBeenCalled());
    expect(mocks.cvtValidation).toHaveBeenCalledWith({
      userId: "UW001",
      role: "CVT",
      applicationNo: "APP-1",
      partyDecision: [
        { partyId: "P-1", decision: "APPROVE", referTo: [], products: drsData.partyProducts["P-1"] },
        { partyId: "P-2", decision: "APPROVE", referTo: [], products: [] },
      ],
    });
  });

  it("completes the task, clears the task ids and returns to the inbox", async () => {
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "Submit decision" }));
    expect(await screen.findByTestId("where")).toHaveTextContent("/inbox");
    expect(mocks.completeTask).toHaveBeenCalledWith({ appNo: "APP-1", decision: "APPROVE", remarks: "All good" });
    expect(mocks.clearTaskIds).toHaveBeenCalled();
    expect(mocks.clearCount).toHaveBeenCalled();
  });

  it("shows the validations and does not complete the task when validation returns issues", async () => {
    mocks.cvtValidation.mockReturnValue({
      unwrap: () =>
        Promise.resolve({
          partyValidations: [
            { memberType: "Life Assured 1", validations: [{ reason: "PAN not verified", remarks: "Verify PAN" }] },
          ],
        }),
    });
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "Submit decision" }));
    expect(await screen.findByTestId("validation-list")).toHaveTextContent("PAN not verified");
    expect(screen.getByText("Validations")).toBeInTheDocument();
    expect(mocks.completeTask).not.toHaveBeenCalled();
  });

  it("shows the API message when the validation call fails", async () => {
    mocks.cvtValidation.mockReturnValue({ unwrap: () => Promise.reject({ data: { message: "Validation service down" } }) });
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "Submit decision" }));
    expect(await screen.findByText("Validation service down")).toBeInTheDocument();
    expect(mocks.completeTask).not.toHaveBeenCalled();
  });

  it("shows a default message when the validation call fails without text", async () => {
    mocks.cvtValidation.mockReturnValue({ unwrap: () => Promise.reject({}) });
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "Submit decision" }));
    expect(await screen.findByText("Unable to validate the CVT decision.")).toBeInTheDocument();
  });

  it("stays on the screen and shows the reason when completing the task fails", async () => {
    mocks.completeTask.mockReturnValue({ unwrap: () => Promise.reject({ data: { message: "Cannot complete" } }) });
    const user = userEvent.setup();
    renderAt("/app/APP-1/drs");
    await user.click(screen.getByRole("button", { name: "Submit decision" }));
    expect(await screen.findByText("Cannot complete")).toBeInTheDocument();
    expect(screen.queryByTestId("where")).not.toBeInTheDocument();
    expect(mocks.clearTaskIds).not.toHaveBeenCalled();
  });

  it("disables the decision submit while a validation or save is in progress", () => {
    mocks.cvtValidationState.isLoading = true;
    renderAt("/app/APP-1/drs");
    expect(screen.getByRole("button", { name: "Submit decision" })).toBeDisabled();
  });

  it("disables DOB and gender fields in edit dialog when product code is in DO_GEN_NOT_ALLOWED (e.g. E38 / E39)", () => {
    mocks.masterList.mockImplementation((masterType: string, type?: string) => {
      if (masterType === "misc" && type === "DO_GEN_NOT_ALLOWED") {
        return [
          { code: "E38", description: "Accept", isActive: "Y" },
          { code: "E39", description: "Accept", isActive: "Y" },
        ];
      }
      return [
        { code: "APPROVE", description: "Approve", isActive: "Y" },
        { code: "REJECT", description: "Reject", isActive: "Y" },
      ];
    });

    mocks.drs.mockReturnValue({
      ...drsReady,
      data: {
        ...drsData,
        editValues: { la1: { dob: "1990-01-01", gender: "M" } },
        rowDetails: [
          {
            id: 1,
            fields: [{ name: "Product Name - Product Code", value: "ICICI Pru GIFT Pro - E39" }],
          },
        ],
      },
    });

    renderAt("/app/APP-1/drs");
    expect(screen.getByTestId("edit-dialog")).toHaveAttribute("data-dob-gender-disabled", "true");
  });

  it("enables DOB and gender fields in edit dialog when product code is not restricted", () => {
    mocks.masterList.mockImplementation((masterType: string, type?: string) => {
      if (masterType === "misc" && type === "DO_GEN_NOT_ALLOWED") {
        return [
          { code: "E38", description: "Accept", isActive: "Y" },
          { code: "E39", description: "Accept", isActive: "Y" },
        ];
      }
      return [
        { code: "APPROVE", description: "Approve", isActive: "Y" },
        { code: "REJECT", description: "Reject", isActive: "Y" },
      ];
    });

    mocks.drs.mockReturnValue({
      ...drsReady,
      data: {
        ...drsData,
        editValues: { la1: { dob: "1990-01-01", gender: "M" } },
        rowDetails: [
          {
            id: 1,
            fields: [{ name: "Product Name - Product Code", value: "ICICI Pru iProtect Smart - T18" }],
          },
        ],
      },
    });

    renderAt("/app/APP-1/drs");
    expect(screen.getByTestId("edit-dialog")).toHaveAttribute("data-dob-gender-disabled", "false");
  });
});
