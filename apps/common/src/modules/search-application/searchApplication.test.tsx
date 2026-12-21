import { screen, waitFor, within } from "@testing-library/react";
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
      screen.getByText("Enter exactly 10 or 15 letters or numbers, without spaces or special characters."),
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

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith("OB90390582"));
  });
});

describe("searchApplicationService", () => {
  it("maps mock DRS payload into domain record matching GUW structure in read-only format", () => {
    const record = mapSearchApplicationDrs(searchApplicationMock, "OB90390582");
    expect(record.applicationNo).toBe("OB90390582");
    expect(record.applicantName).toBeDefined();
    expect(record.riskCards).toHaveLength(3);
    const mockBre = searchApplicationMock.data.commonSection.find((s) => s.name === "latestBreDecision");
    const mockRows = mockBre?.value?.rows ?? [];
    const mockDecisionRow = mockRows.find((r) => r.id === "decision");
    const mockDiscrepancyRow = mockRows.find((r) => r.id === "discrepancy");
    expect(record.breData.breCode).toBe(mockDecisionRow?.final);
    expect(record.breData.initialDiscrepancy).toEqual(mockDiscrepancyRow?.initial.split("#"));
    expect(record.breData.finalDiscrepancy).toEqual(mockDiscrepancyRow?.final.split("#"));
    expect(record.sdtRow.financialDecision).toBeDefined();
    expect(record.sdtRow.medicalDecision).toBeDefined();
    expect(record.sdtRow.lumiqDecision).toBe("");
    expect(record.sdtRow.claimAuditCount).toBe(0);
    expect(record.sdtRow.specialRemarksCount).toBe(0);
    expect(record.sdtRow.uwGuidelinesCount).toBe(0);
    expect(record.sdtRow.grievanceHistoryCount).toBe(0);
    expect(record.sections.claimAudit.title).toBe("Claim Audit");
    expect(record.sections.grievanceHistory.title).toBe("Grievance History");
    expect(record.uwData.decisionLabel).toBeDefined();
    // no field in the payload => nothing is invented
    expect(record.uwData.decisionCode).toBe("");
  });

  it("maps preIssuanceRequests from membersDetails.sections (GUW/CUW API shape, not hardcoded)", () => {
    const payload = JSON.parse(JSON.stringify(searchApplicationMock)) as typeof searchApplicationMock;
    const injected = {
      name: "preIssuanceRequests",
      label: "Pre Issuance Requests",
      value: {
        columns: [{ label: "Call Log Date" }, { label: "Service Call ID" }],
        rows: [
          {
            callLogDate: "2026-11-01",
            serviceCallId: "SC-PI-10245",
            changeDetails: [
              { fieldName: "Name", oldValue: "A", newValue: "B" },
              { fieldName: "DOB", oldValue: "C", newValue: "D" },
            ],
          },
        ],
      },
    };
    (payload.data.membersDetails[0].sections as unknown[]).push(injected);
    const record = mapSearchApplicationDrs(payload, "OB90390582");
    expect(record.preIssuanceRequests?.title).toBe(injected.label);
    expect(record.preIssuanceRequests?.rows).toHaveLength(1);
    expect(record.preIssuanceRequests?.rows[0]?.serviceCallId).toBe("SC-PI-10245");
    expect(record.preIssuanceRequests?.rows[0]?.changeDetails).toHaveLength(2);
    expect(record.preIssuanceRequests?.columnHeaders?.callLogDate).toBe("Call Log Date");
  });

  it("maps pendingStatus from the payload without inventing entries", () => {
    const record = mapSearchApplicationDrs(searchApplicationMock, "OB90390582");
    const mockPending = searchApplicationMock.data.membersDetails[0].subSections.find(
      (s) => s.name === "pendingStatus",
    );
    expect(record.pendingStatus.title).toBe(mockPending?.label);
    expect(record.pendingStatus.items).toEqual(mockPending?.value);

    const withoutPending = JSON.parse(JSON.stringify(searchApplicationMock)) as typeof searchApplicationMock;
    withoutPending.data.membersDetails[0].subSections =
      withoutPending.data.membersDetails[0].subSections.filter((s) => s.name !== "pendingStatus");
    expect(mapSearchApplicationDrs(withoutPending, "OB90390582").pendingStatus.items).toEqual([]);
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

  it("maps one record per member when the application has multiple lives", () => {
    const record = mapSearchApplicationDrs(searchApplicationMock, "OB90390582");
    expect(record.memberRecords?.map((m) => m.label)).toEqual(["Life Assured 1", "Proposer"]);
    expect(record.memberRecords?.map((m) => m.id)).toEqual(["0", "1"]);
    expect(record.memberRecords?.[1].record.rowDetails[0].fields.find((f) => f.name === "Member")?.value).toBe(
      "Proposer",
    );
  });

  it("omits memberRecords for a single member", () => {
    const single = structuredClone(searchApplicationMock);
    single.data.membersDetails = single.data.membersDetails.slice(0, 1);
    expect(mapSearchApplicationDrs(single, "OB90390582").memberRecords).toBeUndefined();
  });

  it("maps member subSections into the shared Quick Link data", () => {
    const { quickLinks } = mapSearchApplicationDrs(searchApplicationMock, "OB90390582");
    expect(quickLinks.applicantProfile).toHaveLength(1);
    const mockProfile = searchApplicationMock.data.membersDetails[0].subSections.find(
      (s) => s.name === "applicantProfile",
    );
    const mockProfileValue = mockProfile?.value as
      | { personal_kyc?: { groups?: { label: string; value: string }[][] } }
      | undefined;
    const mockFirstField = mockProfileValue?.personal_kyc?.groups?.[0]?.[0];
    expect(quickLinks.applicantProfile?.[0].personalFields[0]).toEqual({
      label: mockFirstField?.label,
      value: mockFirstField?.value,
    });
    expect(quickLinks.previousPolicy?.members[0].label).toBe("Life Assured 1");
    expect(quickLinks.previousPolicy?.members[0].ipru.length).toBeGreaterThan(0);
    expect(quickLinks.auditTrail?.length).toBeGreaterThan(0);
    const mockAuditRows = (
      searchApplicationMock.data.membersDetails[0].subSections.find((s) => s.name === "auditTrail")
        ?.value as { rows?: { poolName: string }[] } | undefined
    )?.rows;
    expect(quickLinks.auditTrail?.[0].poolName).toBe(mockAuditRows?.[0]?.poolName);
    const mockRisk = searchApplicationMock.data.membersDetails[0].subSections.find(
      (s) => s.name === "riskDetails",
    )?.value as { member: string }[] | undefined;
    expect(quickLinks.riskDetails?.[0].name).toBe(mockRisk?.[0]?.member);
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
  it("opens the main screen directly with member tabs when there are multiple members", async () => {
    renderUi(
      <MemoryRouter initialEntries={["/app/OB90390582/search-application"]}>
        <Routes>
          <Route path="/app/:applicationNo/search-application" element={<SearchApplicationDrsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText(/Loading application details/)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId("search-application-drs")).toBeInTheDocument();
    });
    expect(screen.queryByText("Select Member")).not.toBeInTheDocument();
    // opens on the first member
    expect(within(screen.getByTestId("applicant-banner")).getByText("Life Assured 1")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Proposer" }));

    await waitFor(() => {
      expect(within(screen.getByTestId("applicant-banner")).getByText("Proposer")).toBeInTheDocument();
    });
  });

  it("renders read-only DRS screen with applicant details, risk cards, BRE decision and Case UW decision", async () => {
    renderUi(
      <MemoryRouter initialEntries={["/app/OB90390582/search-application?member=0"]}>
        <Routes>
          <Route path="/app/:applicationNo/search-application" element={<SearchApplicationDrsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("search-application-drs")).toBeInTheDocument();
    });

    expect(screen.getByText(/Case UW Decision/i)).toBeInTheDocument();
    expect(screen.getByText("Financial Decision")).toBeInTheDocument();
    expect(screen.getByText("Medical Decision")).toBeInTheDocument();
    expect(screen.queryByTestId("pre-issuance-requests")).not.toBeInTheDocument();
  });

  it("does not render Pre Issuance accordion when the mapped record has no requests", async () => {
    const record = mapSearchApplicationDrs(searchApplicationMock, "OB90390582");
    const { preIssuanceRequests: _removed, ...recordWithoutPreIssuance } = record;

    vi.spyOn(searchApplicationService, "fetchSearchApplicationDrs").mockResolvedValue(
      recordWithoutPreIssuance,
    );

    renderUi(
      <MemoryRouter initialEntries={["/app/OB90390582/search-application?member=0"]}>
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
