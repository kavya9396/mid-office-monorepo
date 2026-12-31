import { describe, expect, it } from "vitest";
import { mapGuwDrsPayload } from "../../services/drsService";
import { mapRiskCards } from "./riskCardsData";
import masDrsMock from "./mock/mas-drs.json";
import { mapMembersPreviousPolicy } from "./previousPolicyData";
import { mapMembersQuickLinks, mapRaiseGrievance } from "./quickLinksData";

describe("DRS - risk cards", () => {
  const summary = [
    {
      riskAnalytics: [
        {
          financialRisk: { isFinancial: true, breFinancialDecision: "Approve", derivedIncome: 1200000 },
          medicalRisk: { isMedical: false, brePhysicalMedicalDecision: "Standard" },
          otherRisk: { drcResponse: true, tobacco: false },
        },
      ],
    },
  ];

  it("returns no cards when there is no summary", () => {
    expect(mapRiskCards(undefined)).toEqual([]);
    expect(mapRiskCards([])).toEqual([]);
  });

  it("builds a Financial and a Risk Parameters card and skips a block whose flag is false", () => {
    expect(mapRiskCards(summary).map((card) => card.id)).toEqual(["financial", "other"]);
  });

  it("shows booleans as Yes / No and numbers as text", () => {
    const [financial, other] = mapRiskCards(summary);
    expect(financial.fields.find((f) => f.name === "Derived Income")?.value).toBe("1200000");
    expect(other.fields.find((f) => f.name === "DRC Response")?.value).toBe("Yes");
    expect(other.details?.fields.find((f) => f.name === "Tobacco")?.value).toBe("No");
  });

  it("shows a blank for a value the API did not send", () => {
    const [financial] = mapRiskCards(summary);
    expect(financial.fields.find((f) => f.name === "Verified Income")?.value).toBe("");
  });

  it("gives each card its view label and details title", () => {
    const [financial] = mapRiskCards(summary);
    expect(financial.viewLabel).toBe("View Financial");
    expect(financial.details?.title).toBe("Financial Details");
  });
});

describe("DRS - previous policy", () => {
  const member = (previousPolicies: unknown) => ({ subSections: [{ name: "previousPolicies", value: previousPolicies }] });

  it("returns undefined when no member has previous policies", () => {
    expect(mapMembersPreviousPolicy([{}])).toBeUndefined();
    expect(mapMembersPreviousPolicy(null)).toBeUndefined();
  });

  it("builds one accordion per member and keeps only text and number cells", () => {
    const data = mapMembersPreviousPolicy([
      member({
        members: [{ memberKey: "la1", label: "Life Assured 1", dedupePosidex: [{ a: "x", b: { nested: 1 }, c: 2 }] }],
        familyPolicies: [{ policyNumber: "FP1" }],
      }),
    ]);
    expect(data?.members).toHaveLength(1);
    expect(data?.members[0].label).toBe("Life Assured 1");
    expect(data?.members[0].dedupePosidex[0]).toEqual({ a: "x", c: 2 });
    expect(data?.familyPolicies).toEqual([{ policyNumber: "FP1" }]);
  });

  it("accepts a single members object and names the member when no key is sent", () => {
    const data = mapMembersPreviousPolicy([member({ members: { dedupePosidex: [] } })]);
    expect(data?.members[0].key).toBe("member1");
    expect(data?.members[0].label).toBe("member1");
  });

  it("renames the API keys used by the IPRU and IIB columns", () => {
    const data = mapMembersPreviousPolicy([
      member({
        members: [
          {
            ipru: [{ policyNumber: "P1", clientRole: "LA", sumAssured: 100, riderDetails: [{ riderName: "WOP" }] }],
            iibNonIpru: [{ questCompanyName: "ABC" }],
          },
        ],
      }),
    ]);
    const [ipru] = data?.members[0].ipru ?? [];
    expect(ipru.row.appliedSumAssured).toBe(100);
    expect(ipru.riders[0]).toMatchObject({ riderName: "WOP", policyNumber: "P1", clientRole: "LA" });
    expect(data?.members[0].iibNonIpru[0]).toEqual({ questCompanyNumber: "ABC" });
  });
});

describe("DRS - quick links", () => {
  const withSection = (name: string, value: unknown) => ({ subSections: [{ name, value }] });

  it("returns undefined sections when members have none", () => {
    const links = mapMembersQuickLinks([{}]);
    expect(links.openTasks).toBeUndefined();
    expect(links.auditTrail).toBeUndefined();
    expect(links.riskDetails).toBeUndefined();
    expect(links.proposalFormLink).toBeUndefined();
  });

  it("maps open tasks and numbers them", () => {
    const links = mapMembersQuickLinks([
      withSection("openOtherTasks", { rows: [{ callId: "C1", ct: "Call", userPoll: "Pool" }] }),
    ]);
    expect(links.openTasks).toEqual([
      expect.objectContaining({ id: "open-task-1", serviceCallId: "C1", ct: "Call", userPool: "Pool" }),
    ]);
  });

  it("maps the audit trail using the first member that has rows", () => {
    const links = mapMembersQuickLinks([
      withSection("auditTrail", []),
      withSection("auditTrail", [{ userId: "U1", Decision: "STD", updatedDate: "d" }]),
    ]);
    expect(links.auditTrail).toEqual([
      expect.objectContaining({ id: "audit-1", userId: "U1", decision: "STD", dateUpdatedOn: "d" }),
    ]);
  });

  it("accepts only an http(s) proposal form link", () => {
    expect(mapMembersQuickLinks([withSection("proposalFormAndDocuments", { link: "https://x.test/p" })]).proposalFormLink).toBe(
      "https://x.test/p",
    );
    expect(mapMembersQuickLinks([withSection("proposalFormAndDocuments", { link: "javascript:alert(1)" })]).proposalFormLink).toBeUndefined();
  });

  it("names risk members and falls back to a numbered name", () => {
    const links = mapMembersQuickLinks([
      withSection("riskDetails", [{ member: "Life Assured 1", risk_details: { riskDecision: { riskCode: "R1", riskRemark: "ok" } } }, {}]),
    ]);
    expect(links.riskDetails?.map((m) => m.name)).toEqual(["Life Assured 1", "Member 2"]);
    expect(links.riskDetails?.[0]).toMatchObject({ decision: "R1", remark: "ok" });
  });

  it("sorts applicant profiles with Life Assured first and Proposer after", () => {
    const links = mapMembersQuickLinks([
      {
        rowDetails: [{ fields: [{ name: "Member", value: "Proposer" }] }],
        subSections: [{ name: "applicantProfile", value: { memberType: "proposer", personal_details: {} } }],
      },
      {
        rowDetails: [{ fields: [{ name: "Member", value: "Life Assured 1" }] }],
        subSections: [{ name: "applicantProfile", value: { memberType: "lifeassured1", personal_details: {} } }],
      },
    ]);
    expect(links.applicantProfile?.map((a) => a.label)).toEqual(["Life Assured 1", "Proposer"]);
  });
});

describe("DRS - raise grievance", () => {
  it("returns undefined when the member has no raiseGrievance section", () => {
    expect(mapRaiseGrievance([])).toBeUndefined();
  });

  it("uses default titles and drops rows with neither FUP code nor profile", () => {
    const data = mapRaiseGrievance([
      { name: "raiseGrievance", value: { rows: [{ fupCode: " F1 ", profile: "Medical" }, { fupCode: "", profile: "" }] } },
    ]);
    expect(data?.title).toBe("Raise Grievance");
    expect(data?.section).toBe("Medical Requirements");
    expect(data?.fupCodeHeader).toBe("FUP Code");
    expect(data?.rows).toEqual([{ id: "grievance-1", fupCode: "F1", profile: "Medical", remarks: "" }]);
  });

  it("uses the column labels sent by the API", () => {
    const data = mapRaiseGrievance([
      { name: "raiseGrievance", value: { columns: [{ label: "Code" }, { label: "Prof" }, { label: "Rem" }], rows: [] } },
    ]);
    expect([data?.fupCodeHeader, data?.profileHeader, data?.remarksHeader]).toEqual(["Code", "Prof", "Rem"]);
  });
});

describe("DRS - MAS quick links (mas-drs.json)", () => {
  const membersDetails = (masDrsMock as { data: { membersDetails: unknown[] } }).data.membersDetails;

  it("maps only sections present in the payload", () => {
    const links = mapMembersQuickLinks(membersDetails);
    expect(links.proposalFormLink).toBe("https://uds.example.com/view/OB90318170");
    expect(links.auditTrail?.length).toBeGreaterThan(0);
    expect(links.auditTrail?.[0]).toEqual(
      expect.objectContaining({ userId: "SYSTEM", poolName: "Payment & ATS" }),
    );
    expect(links.openTasks).toBeUndefined();
    expect(links.previousPolicy).toBeUndefined();
  });

  it("maps raise grievance headers from member subSections via mapGuwDrsPayload", () => {
    const record = mapGuwDrsPayload(masDrsMock);
    expect(record.quickLinks.raiseGrievance?.section).toBe("Medical Requirements");
    expect(record.quickLinks.raiseGrievance?.rows).toEqual([]);
  });
});
