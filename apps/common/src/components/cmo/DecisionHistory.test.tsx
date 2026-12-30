import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import {
  clearMasterData,
  clearToken,
  clearVendorCmoDecisionDrafts,
  readVendorCmoDecisionDrafts,
  setMasterData,
} from "@insurance-poc/utils";

import { MEDICAL_ECG_SECTION } from "../../modules/Medical/medical.config";
import { renderUi } from "../../test/renderUi";
import DecisionHistory from "./DecisionHistory";
import type { DecisionHistoryRow } from "./types";

const entry = (code: string, description: string, type: string) => ({
  code,
  description,
  value: null,
  isActive: "Y",
  type,
});

const rows = (): DecisionHistoryRow[] => [
  {
    id: "row-1",
    fields: {
      medicalType: "ECG",
      testCode: "ECG",
      section: "ecg",
      cmoRemarks: "",
      cmoDecision: "",
      assignTo: "",
      assignedTo: "",
    },
    remarksHistory: [],
  },
  {
    id: "row-2",
    fields: {
      medicalType: "TMT",
      testCode: "TMT",
      section: "tmt",
      cmoRemarks: "keep tmt",
      cmoDecision: "",
      assignTo: "",
      assignedTo: "",
    },
    remarksHistory: [],
  },
];

function renderDecision(props: { showActionColumn?: boolean; draftResetKey?: number } = {}) {
  return renderUi(
    <DecisionHistory
      title="CMO Medical Decision"
      columns={["Medical Type", "CMO Remarks"]}
      rows={rows()}
      showActionColumn={props.showActionColumn ?? true}
      draftResetKey={props.draftResetKey ?? 0}
      assignToOptions={[{ label: "Dr Shah", value: "NT1" }]}
      onFetchMedical={async () => ({ sections: [MEDICAL_ECG_SECTION], groups: [] })}
    />,
  );
}

afterEach(() => {
  clearVendorCmoDecisionDrafts();
  clearMasterData();
});

describe("Vendor CMO decision draft", () => {
  it("places Assign To after CMO Decision and Remarks History last", () => {
    renderUi(
      <DecisionHistory
        title="CMO Medical Decision"
        columns={["FUP Code", "CMO Remarks", "CMO Decision", "Remarks History", "Assigned To"]}
        rows={[{ id: "row-1", fields: {}, remarksHistory: [] }]}
        showActionColumn
      />,
    );

    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      "Action",
      "FUP Code",
      "Repeat Test Counter",
      "CMO Remarks",
      "CMO Decision",
      "Assigned To",
      "Remarks History",
    ]);
  });

  it("shows repeatTestCounter once, including when DRS already sends the column", () => {
    const row = {
      id: "row-1",
      fields: { receivedDate: "2026-09-18", repeatTestCounter: "2", cmoRemarks: "ok" },
      remarksHistory: [],
    };
    const { rerender } = renderUi(
      <DecisionHistory
        title="CMO Medical Decision"
        columns={["Received Date", "CMO Remarks"]}
        rows={[row]}
      />,
    );
    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      "Received Date",
      "Repeat Test Counter",
      "CMO Remarks",
    ]);
    expect(screen.getByText("2")).toBeInTheDocument();

    rerender(
      <DecisionHistory
        title="CMO Medical Decision"
        columns={["Received Date", "Repeat Test Counter", "CMO Remarks"]}
        rows={[row]}
      />,
    );
    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      "Received Date",
      "Repeat Test Counter",
      "CMO Remarks",
    ]);
  });

  it("shows assignToName in the Assigned To column and the history dialog", async () => {
    const user = userEvent.setup();
    renderUi(
      <DecisionHistory
        title="CMO Medical Decision"
        columns={["CMO Decision", "Assigned To", "Remarks History"]}
        showActionColumn
        assignToOptions={[{ label: "Dr Shah", value: "NT1" }]}
        rows={[{
          id: "row-1",
          fields: { cmoDecision: "Accepted", assignTo: "IPRU84213", assignedTo: "Alpana", assignToName: "Alpana" },
          remarksHistory: [{
            role: "Vendor CMO",
            name: "Dr A",
            ntid: "N1",
            date: "2026-09-20",
            decision: "Accepted",
            remarks: "ok",
            assignTo: "Alpana",
          }],
        }]}
      />,
    );

    expect(screen.getByText("Alpana")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remarks History" }));
    expect(within(await screen.findByRole("dialog")).getByText("Alpana")).toBeInTheDocument();
  });

  it("keeps a row edit in the session and leaves the other row unchanged", async () => {
    const user = userEvent.setup();
    renderDecision();
    const [ecg, tmt] = screen.getAllByPlaceholderText("Enter CMO remarks");
    await user.type(ecg, "test remarks");

    expect(ecg).toHaveValue("test remarks");
    expect(tmt).toHaveValue("keep tmt");
    expect(readVendorCmoDecisionDrafts()["row-1"]).toMatchObject({ remarks: "test remarks" });
    expect(readVendorCmoDecisionDrafts()["row-2"]).toBeUndefined();
  });

  it("restores the session draft after the table is opened again", async () => {
    const user = userEvent.setup();
    const view = renderDecision();
    await user.type(screen.getAllByPlaceholderText("Enter CMO remarks")[0], "kept");
    view.unmount();

    renderDecision();
    expect(screen.getAllByPlaceholderText("Enter CMO remarks")[0]).toHaveValue("kept");
    expect(screen.getAllByPlaceholderText("Enter CMO remarks")[1]).toHaveValue("keep tmt");
  });

  it("drops the session draft after save and fetch reset the table", async () => {
    const user = userEvent.setup();
    const view = renderDecision();
    await user.type(screen.getAllByPlaceholderText("Enter CMO remarks")[0], "kept");
    clearVendorCmoDecisionDrafts();
    view.rerender(
      <DecisionHistory
        title="CMO Medical Decision"
        columns={["Medical Type", "CMO Remarks"]}
        rows={rows()}
        showActionColumn
        draftResetKey={1}
        assignToOptions={[{ label: "Dr Shah", value: "NT1" }]}
      />,
    );

    expect(screen.getAllByPlaceholderText("Enter CMO remarks")[0]).toHaveValue("");
    expect(readVendorCmoDecisionDrafts()).toEqual({});
  });

  it("shows the same remarks in the edit dialog, the table, and the session", async () => {
    setMasterData({
      data: {
        misc: [
          entry("ECG", "ECG", "CMO_SPEC_MED"),
          entry("ACCEPT", "Accept", "CMO_DEC"),
        ],
      },
      unknownTypes: [],
    });
    const user = userEvent.setup();
    renderDecision();
    await user.type(screen.getAllByPlaceholderText("Enter CMO remarks")[0], "test remarks");
    await user.click(screen.getAllByRole("button", { name: "Edit" })[0]);

    const dialog = await screen.findByRole("dialog");
    const dialogRemarks = await within(dialog).findByPlaceholderText("Enter CMO remarks");
    expect(dialogRemarks).toHaveValue("test remarks");

    await user.click(dialogRemarks);
    await user.keyboard("{Control>}a{/Control}updated remarks");
    expect(screen.getAllByPlaceholderText("Enter CMO remarks").find((field) => !dialog.contains(field))).toHaveValue("updated remarks");
    expect(readVendorCmoDecisionDrafts()["row-1"]?.remarks).toBe("updated remarks");
    expect(readVendorCmoDecisionDrafts()["row-2"]).toBeUndefined();

    await user.keyboard("{Escape}");
    const tableRemarks = screen.getAllByPlaceholderText("Enter CMO remarks")[0];
    await user.clear(tableRemarks);
    await user.type(tableRemarks, "from the row");
    await user.click(screen.getAllByRole("button", { name: "Edit" })[0]);
    const reopened = await screen.findByRole("dialog");
    expect(await within(reopened).findByPlaceholderText("Enter CMO remarks")).toHaveValue("from the row");
    expect(readVendorCmoDecisionDrafts()["row-1"]?.remarks).toBe("from the row");
  });

  it("shows remarks typed in the add dialog on that row's edit dialog", async () => {
    setMasterData({
      data: {
        misc: [
          entry("ECG", "ECG", "CMO_SPEC_MED"),
          entry("ACCEPT", "Accept", "CMO_DEC"),
        ],
      },
      unknownTypes: [],
    });
    const user = userEvent.setup();
    renderDecision();
    await user.click(screen.getByRole("button", { name: "Add" }));
    const addDialog = await screen.findByRole("dialog");
    await user.click(within(addDialog).getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: "ECG" }));
    const addRemarks = await within(addDialog).findByPlaceholderText("Enter CMO remarks");
    await user.type(addRemarks, "from add");
    expect(screen.getAllByPlaceholderText("Enter CMO remarks").find((field) => !addDialog.contains(field))).toHaveValue("from add");
    expect(readVendorCmoDecisionDrafts()["row-2"]).toBeUndefined();

    await user.click(within(addDialog).getByRole("button", { name: "Close dialog" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await user.click(screen.getAllByRole("button", { name: "Edit" })[0]);
    const editDialog = await screen.findByRole("dialog");
    expect(await within(editDialog).findByPlaceholderText("Enter CMO remarks")).toHaveValue("from add");
  });

  it("HO CMO: Add asks for CMO decision fields, rows get Edit, and fetched rows cannot be deleted", async () => {
    setMasterData({
      data: {
        misc: [
          entry("MAMMOGRAM", "MAMMOGRAM", "CMO_SPEC_MED"),
          entry("ACCEPT", "Accept", "CMO_DEC"),
        ],
      },
      unknownTypes: [],
    });
    const user = userEvent.setup();
    renderUi(
      <DecisionHistory
        title="CMO Medical Decision"
        columns={["Medical Type", "CMO Remarks"]}
        rows={rows()}
        showEditDelete
        assignToOptions={[{ label: "Dr Shah", value: "NT1" }]}
        onFetchMedical={async () => ({ sections: [MEDICAL_ECG_SECTION], groups: [] })}
      />,
    );
    expect(screen.getAllByRole("button", { name: "Edit" })).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add" }));
    const addDialog = await screen.findByRole("dialog");
    await user.click(within(addDialog).getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: "MAMMOGRAM" }));
    expect(await within(addDialog).findByText("CMO Remarks")).toBeInTheDocument();
    expect(within(addDialog).getByText("CMO Decision")).toBeInTheDocument();
    expect(within(addDialog).getByText("Assign To")).toBeInTheDocument();
  });

  it("does not store HO or Ref CMO edits in the vendor session", async () => {
    const user = userEvent.setup();
    renderDecision({ showActionColumn: false });
    await user.type(screen.getAllByPlaceholderText("Enter CMO remarks")[0], "ho only");
    expect(readVendorCmoDecisionDrafts()).toEqual({});
  });

  it("clears the vendor decision draft on logout", () => {
    sessionStorage.setItem(
      "vendorCmoDecisionDraft",
      JSON.stringify({
        "row-1": { remarks: "temp", decision: "", assignTo: "", medicalTest: "ECG", sectionKey: "ecg" },
      }),
    );
    clearToken();
    expect(readVendorCmoDecisionDrafts()).toEqual({});
  });
});
