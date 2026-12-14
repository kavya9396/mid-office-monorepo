import { configureStore } from "@reduxjs/toolkit";
import { describe, expect, it } from "vitest";
import { buildCmoDecisionSaveBody } from "../modules/drs/cmoDecisionSection";
import { retailCmoDecisionApi, type CmoDecisionFetchRequest } from "./cmoDecisionApi";

function store() {
  return configureStore({
    reducer: { [retailCmoDecisionApi.reducerPath]: retailCmoDecisionApi.reducer },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(retailCmoDecisionApi.middleware),
  });
}

async function fetchDecision(request: CmoDecisionFetchRequest) {
  const app = store();
  const query = app.dispatch(retailCmoDecisionApi.endpoints.getCmoDecision.initiate(request));
  const result = await query;
  query.unsubscribe();
  return result;
}

describe("Retail CMO decision API", () => {
  const request = { applicationNumber: "OS90377743" };
  const partyId = "067a1194-7c5a-4f4d-881c-259e655b3200";

  it("maps the shared fetch for HO CMO and Ref CMO", async () => {
    const result = await fetchDecision(request);
    expect(result.data).toHaveLength(2);
    expect(result.data?.[0].fields).toMatchObject({
      section: "2decho",
      partyId,
      medicalType: "2DECHO",
      testCode: "2DECHO",
      cmoDecision: "Accepted",
      cmoRemarks: "Echo report reviewed.",
      assignTo: "IPRU84213",
      assignedTo: "Alpana",
    });
    expect(result.data?.[0].remarksHistory[0].assignTo).toBe("Alpana");
  });

  it("maps the ECG fetch for Vendor CMO", async () => {
    const result = await fetchDecision({ ...request, vendorTest: "ECG" });
    expect(result.data?.[0].fields).toMatchObject({
      section: "ecg",
      partyId,
      medicalType: "ECG",
      testCode: "ECG",
      cmoRemarks: "ECG report reviewed.",
    });
  });

  it("maps the TMT fetch for Vendor CMO", async () => {
    const result = await fetchDecision({ ...request, vendorTest: "TMT" });
    expect(result.data?.[0].fields).toMatchObject({
      section: "tmt",
      partyId,
      medicalType: "TMT",
      testCode: "TMT",
      cmoRemarks: "TMT report reviewed.",
    });
  });

  it("saves with the mock success message", async () => {
    const fetched = await fetchDecision(request);
    const body = buildCmoDecisionSaveBody({
      applicationNumber: request.applicationNumber,
      createdBy: "UW001",
      poolName: "REF_CMO",
      rows: fetched.data ?? [],
      clearAssignTo: true,
    });
    expect(body).toMatchObject({
      applicationNumber: request.applicationNumber,
      createdBy: "UW001",
      poolName: "REF_CMO",
    });
    expect(body.specialTests[0].assignTo).toBeNull();
    expect(body.specialTests[0].partyId).toBe(partyId);

    const app = store();
    const saved = await app.dispatch(retailCmoDecisionApi.endpoints.saveCmoDecision.initiate(body));
    expect(saved.data).toEqual({ message: "CMO decision saved" });
  });

  it("keeps Assign To on a Vendor CMO save", async () => {
    const fetched = await fetchDecision({ ...request, vendorTest: "TMT" });
    const body = buildCmoDecisionSaveBody({
      applicationNumber: request.applicationNumber,
      createdBy: "UW001",
      poolName: "VENDOR_CMO",
      rows: fetched.data ?? [],
      clearAssignTo: false,
    });
    expect(body.poolName).toBe("VENDOR_CMO");
    expect(body.specialTests[0]).toMatchObject({
      section: "tmt",
      assignTo: "IPRU84213",
      partyId,
    });
  });
});