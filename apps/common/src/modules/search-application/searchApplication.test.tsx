import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { renderUi } from "../../test/renderUi";
import { SearchApplicationDialog } from "../../components/SearchApplication/SearchApplicationDialog";
import * as searchApplicationService from "./searchApplicationService";
import {
  fetchSearchApplicationDrs,
  mapSearchApplicationDrs,
  searchApplicationApi,
} from "./searchApplicationService";
import { mapPreIssuanceRequestsSection } from "./mapPreIssuanceRequests";
import { SearchApplicationDrsPage } from "./SearchApplicationDrsPage";
import searchApplicationMock from "../../../../../mock/drs/search-application.json";

describe("SearchApplicationDialog", () => {
  it("renders the dialog when open is true", () => {
    renderUi(
      <SearchApplicationDialog open={true} onClose={vi.fn()} onSubmit={vi.fn()} />,
    );

    expect(screen.getByText("Search an application")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Enter application number")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Search" })).toBeInTheDocument();
  });

  it("shows an error message when submitting an invalid application number", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderUi(
      <SearchApplicationDialog open={true} onClose={vi.fn()} onSubmit={onSubmit} />,
    );

    const input = screen.getByPlaceholderText("Enter application number");
    await user.type(input, "123");
    await user.click(screen.getByRole("button", { name: "Search" }));

    expect(
      screen.getByText("Enter exactly 10 letters or numbers, without spaces or special characters."),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits the application number when entering exactly 10 alphanumeric characters", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderUi(
      <SearchApplicationDialog open={true} onClose={vi.fn()} onSubmit={onSubmit} />,
    );

    const input = screen.getByPlaceholderText("Enter application number");
    await user.type(input, "OB90390582");
    await user.click(screen.getByRole("button", { name: "Search" }));

    expect(onSubmit).toHaveBeenCalledWith("OB90390582");
  });
});

describe("searchApplicationService", () => {
  it("maps mock DRS payload into domain record matching GUW structure in read-only format", () => {
    const record = mapSearchApplicationDrs(searchApplicationMock, "OB90390582");
    expect(record.applicationNo).toBe("OB90390582");
    expect(record.applicantName).toBeDefined();
    expect(record.riskCards).toHaveLength(3);
    expect(record.breData.breCode).toBe("RM");
    expect(record.breData.initialDiscrepancy).toContain("GCD");
    expect(record.breData.initialDiscrepancy).toContain("MCF");
    expect(record.breData.finalDiscrepancy).toContain("GCD");
    expect(record.breData.finalDiscrepancy).toContain("MCF");
    expect(record.sdtRow.financialDecision).toBeDefined();
    expect(record.sdtRow.medicalDecision).toBeDefined();
    expect(record.sdtRow.lumiqDecision).toBe("STP");
    expect(record.sdtRow.claimAuditCount).toBe(0);
    expect(record.sdtRow.specialRemarksCount).toBe(0);
    expect(record.sdtRow.uwGuidelinesCount).toBe(0);
    expect(record.sdtRow.grievanceHistoryCount).toBe(0);
    expect(record.sections.claimAudit.title).toBe("Claim Audit");
    expect(record.sections.grievanceHistory.title).toBe("Grievance History");
    expect(record.uwData.decisionLabel).toBeDefined();
    expect(record.uwData.decisionCode).toBe("STD");
  });

  it("maps preIssuanceRequests from membersDetails.sections (GUW/CUW API shape, not hardcoded)", () => {
    const record = mapSearchApplicationDrs(searchApplicationMock, "OB90390582");
    expect(record.preIssuanceRequests?.title).toBe("Pre Issuance Requests");
    expect(record.preIssuanceRequests?.rows).toHaveLength(1);
    expect(record.preIssuanceRequests?.rows[0]?.serviceCallId).toBe("SC-PI-10245");
    expect(record.preIssuanceRequests?.rows[0]?.changeDetails).toHaveLength(2);
    expect(record.preIssuanceRequests?.columnHeaders?.callLogDate).toBe("Call Log Date");
  });

  it("omits preIssuanceRequests when the API section has no rows", () => {
    expect(mapPreIssuanceRequestsSection({ title: "Pre Issuance Requests", columns: [], rows: [] })).toBeUndefined();
    expect(mapPreIssuanceRequestsSection(undefined)).toBeUndefined();
  });

  it("omits preIssuanceRequests on the DRS record when the section is missing or rows are empty", () => {
    const withoutSection = JSON.parse(JSON.stringify(searchApplicationMock)) as typeof searchApplicationMock;
    withoutSection.data.membersDetails[0].sections =
      withoutSection.data.membersDetails[0].sections.filter(
        (section) => section.name !== "preIssuanceRequests",
      );
    expect(mapSearchApplicationDrs(withoutSection, "OB90390582").preIssuanceRequests).toBeUndefined();

    const emptyRows = JSON.parse(JSON.stringify(searchApplicationMock)) as typeof searchApplicationMock;
    const preIssuance = emptyRows.data.membersDetails[0].sections.find(
      (section) => section.name === "preIssuanceRequests",
    );
    if (preIssuance && "value" in preIssuance && preIssuance.value && typeof preIssuance.value === "object") {
      (preIssuance.value as { rows: unknown[] }).rows = [];
    }
    expect(mapSearchApplicationDrs(emptyRows, "OB90390582").preIssuanceRequests).toBeUndefined();
  });

  it("maps member subSections into the shared Quick Link data", () => {
    const { quickLinks } = mapSearchApplicationDrs(searchApplicationMock, "OB90390582");
    expect(quickLinks.applicantProfile).toHaveLength(1);
    expect(quickLinks.applicantProfile?.[0].personalFields[0]).toEqual({
      label: "Applicant Name",
      value: "NAVYA KUMARI",
    });
    expect(quickLinks.previousPolicy?.members[0].label).toBe("Life Assured 1");
    expect(quickLinks.previousPolicy?.members[0].ipru.length).toBeGreaterThan(0);
    expect(quickLinks.auditTrail?.length).toBeGreaterThan(0);
    expect(quickLinks.auditTrail?.[0].poolName).toBe("ATS");
    expect(quickLinks.riskDetails?.[0].name).toBe("Lifeassured1");
    // the payload carries only an empty placeholder row for open tasks
    expect(quickLinks.openTasks).toEqual([]);
  });

  it("fetches DRS record via searchApplicationApi and fetchSearchApplicationDrs", async () => {
    const apiRes = await searchApplicationApi("OB90390582");
    expect(apiRes.success).toBe(true);
    expect(apiRes.data.applicationNo).toBe("OB90390582");

    const record = await fetchSearchApplicationDrs("OB90390582");
    expect(record).not.toBeNull();
    expect(record?.applicationNo).toBe("OB90390582");
  });
});

describe("SearchApplicationDrsPage", () => {
  it("renders read-only DRS screen with applicant details, risk cards, BRE decision and Case UW decision", async () => {
    renderUi(
      <MemoryRouter initialEntries={["/app/OB90390582/search-application"]}>
        <Routes>
          <Route path="/app/:applicationNo/search-application" element={<SearchApplicationDrsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("Loading application details...")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId("search-application-drs")).toBeInTheDocument();
    });

    expect(screen.getByText(/Case UW Decision/i)).toBeInTheDocument();
    expect(screen.getByText("Financial Decision")).toBeInTheDocument();
    expect(screen.getByText("Medical Decision")).toBeInTheDocument();
    expect(screen.getByTestId("pre-issuance-requests")).toBeInTheDocument();
  });

  it("does not render Pre Issuance accordion when the mapped record has no requests", async () => {
    const record = mapSearchApplicationDrs(searchApplicationMock, "OB90390582");
    const { preIssuanceRequests: _removed, ...recordWithoutPreIssuance } = record;

    vi.spyOn(searchApplicationService, "fetchSearchApplicationDrs").mockResolvedValue(
      recordWithoutPreIssuance,
    );

    renderUi(
      <MemoryRouter initialEntries={["/app/OB90390582/search-application"]}>
        <Routes>
          <Route path="/app/:applicationNo/search-application" element={<SearchApplicationDrsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("search-application-drs")).toBeInTheDocument();
    });

    expect(screen.queryByTestId("pre-issuance-requests")).not.toBeInTheDocument();
  });
});
