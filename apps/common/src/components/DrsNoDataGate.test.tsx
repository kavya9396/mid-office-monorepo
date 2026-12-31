import { render, screen } from "@testing-library/react";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";
import { describe, expect, it } from "vitest";
import { DRS_NO_DATA_ERROR, hasEmptyMembersDetails, isDrsNoDataError } from "../services/drsNoData";
import { DrsNoDataGate } from "./DrsNoDataGate";

const noDataError = { status: "CUSTOM_ERROR", error: DRS_NO_DATA_ERROR };

function renderGate(queries: Record<string, unknown>) {
  const store = configureStore({ reducer: { drsApi: () => ({ queries }) } });
  return render(
    <Provider store={store}>
      <DrsNoDataGate apiReducerPath="drsApi">
        <p>DRS screen</p>
      </DrsNoDataGate>
    </Provider>,
  );
}

describe("hasEmptyMembersDetails", () => {
  it("is true only for an empty membersDetails array", () => {
    expect(hasEmptyMembersDetails({ data: { membersDetails: [] } })).toBe(true);
    expect(hasEmptyMembersDetails({ membersDetails: [] })).toBe(true);
    expect(hasEmptyMembersDetails({ data: { membersDetails: [{}] } })).toBe(false);
    expect(hasEmptyMembersDetails({ data: {} })).toBe(false);
    expect(hasEmptyMembersDetails(null)).toBe(false);
  });

  it("recognises the no-data query error", () => {
    expect(isDrsNoDataError(noDataError)).toBe(true);
    expect(isDrsNoDataError({ status: "CUSTOM_ERROR", error: "other" })).toBe(false);
  });
});

describe("DrsNoDataGate", () => {
  it("renders the screen when no DRS query failed with no data", () => {
    renderGate({ a: { status: "fulfilled", startedTimeStamp: Date.now() + 1000 } });
    expect(screen.getByText("DRS screen")).toBeInTheDocument();
  });

  it("shows the No data found page when a DRS query was rejected with no data", () => {
    renderGate({
      a: { status: "rejected", error: noDataError, startedTimeStamp: Date.now() + 1000 },
    });
    expect(screen.getByText("No data found")).toBeInTheDocument();
    expect(screen.getByText("200")).toBeInTheDocument();
    expect(screen.queryByText("DRS screen")).not.toBeInTheDocument();
  });

  it("ignores no-data errors from before the page opened", () => {
    renderGate({ a: { status: "rejected", error: noDataError, startedTimeStamp: 1 } });
    expect(screen.getByText("DRS screen")).toBeInTheDocument();
  });
});
