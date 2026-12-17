import { describe, expect, it } from "vitest";
import { FINANCIAL_SECTIONS, type FinancialSection } from "./financial.config";
import {
  buildFinancialSaveRequest,
  type AppointmentLetterSavePayload,
  type BankStatementSavePayload,
  type CreditCardSavePayload,
  type FixedDepositReceiptSavePayload,
  type Form16SavePayload,
  type GovtBondsSavePayload,
  type ItrIndividualSavePayload,
  type MutualFundSavePayload,
  type SalarySlipsSavePayload,
} from "./financialSavePayload";

const getSection = (key: string): FinancialSection => {
  const found = FINANCIAL_SECTIONS.find((s) => s.key === key);
  if (!found) throw new Error(`Section ${key} not found`);
  return { ...found, fields: found.fields.map(([l, v, r]) => [l, v, r]) };
};

describe("financialSavePayload - null handling for cleared optional fields and unselected dropdowns", () => {
  it("sends null for cleared optional fields and unselected dropdowns in Appointment Letter (update flow)", () => {
    const base = getSection("appointment_letter");
    const section: FinancialSection = {
      ...base,
      rawDocument: { apptDtlId: 101 },
      fields: [
        ["Name of the company", "TCS", false],
        ["Name of the employee", "John Doe", false],
        ["Joining Date", "15/01/2020", true],
        ["CTC", "1200000", true],
      ],
    };

    const values: Record<string, string> = {
      "appointment_letter-0": "",
      "appointment_letter-1": "",
      "appointment_letter-2": "",
      "appointment_letter-3": "",
    };

    const req = buildFinancialSaveRequest({
      applicationNumber: "APP123",
      partyId: "PARTY1",
      section,
      values,
    });

    const doc = req.documents.appointment_letter as AppointmentLetterSavePayload;
    expect(doc).toBeDefined();
    expect(doc.apptDtlId).toBe(101);
    expect(doc.companyName).toBeNull();
    expect(doc.partyName).toBeNull();
    expect(doc.joiningDt).toBeNull();
    expect(doc.grossSalaryPa).toBeNull();
  });

  it("sends null for unselected dropdowns and cleared numeric fields in Fixed Deposit Receipt", () => {
    const base = getSection("fixed_deposit_receipt");
    const section: FinancialSection = {
      ...base,
      rawDocument: { fdDtlId: 202 },
      fields: [
        ["Is Fixed Deposit Receipt in the name of LA", "Yes", false],
        ["Is Fixed Deposit Receipts matured", "No", false],
        ["Amount Invested", "500000", false],
        ["Income Earned", "35000", false],
        ["Derived Income", "35000", false],
        ["Average Income", "35000", false],
      ],
    };

    const values: Record<string, string> = {
      "fixed_deposit_receipt-0": "", // Reset to Select
      "fixed_deposit_receipt-1": "", // Reset to Select
      "fixed_deposit_receipt-2": "", // Cleared Amount Invested
      "fixed_deposit_receipt-3": "", // Cleared Income Earned
    };

    const req = buildFinancialSaveRequest({
      applicationNumber: "APP123",
      partyId: "PARTY1",
      section,
      values,
    });

    const doc = req.documents.fixed_deposit_receipt as FixedDepositReceiptSavePayload;
    expect(doc).toBeDefined();
    expect(doc.fdDtlId).toBe(202);
    expect(doc.nameMatchInd).toBeNull();
    expect(doc.isMatured).toBeNull();
    expect(doc.amountInvested).toBeNull();
    expect(doc.incomeEarned).toBeNull();
  });

  it("sends null for unselected dropdowns and cleared fields in Credit Card", () => {
    const base = getSection("credit_card");
    const section: FinancialSection = {
      ...base,
      rawDocument: { ccDtlId: 303 },
      fields: [
        ["Is Credit card statement in the name of LA", "Yes", false],
        ["Is LA Defaulter in the Payment", "No", false],
        ["Type of Card", "Platinum", false],
        ["Credit Limit", "300000", false],
        ["Income Earned", "50000", false],
        ["Points Earned", "1200", false],
        ["Derived Income", "50000", false],
        ["Average Income", "50000", false],
      ],
    };

    const values: Record<string, string> = {
      "credit_card-0": "",
      "credit_card-1": "",
      "credit_card-2": "",
      "credit_card-3": "",
      "credit_card-4": "",
      "credit_card-5": "",
    };

    const req = buildFinancialSaveRequest({
      applicationNumber: "APP123",
      partyId: "PARTY1",
      section,
      values,
    });

    const doc = req.documents.credit_card as CreditCardSavePayload;
    expect(doc).toBeDefined();
    expect(doc.ccDtlId).toBe(303);
    expect(doc.nameMatchInd).toBeNull();
    expect(doc.isDefaulter).toBeNull();
    expect(doc.cardType).toBeNull();
    expect(doc.creditLimit).toBeNull();
    expect(doc.incomeEarned).toBeNull();
    expect(doc.pointsEarned).toBeNull();
  });

  it("sends null for cleared month dropdowns and values in Salary Slips", () => {
    const base = getSection("salary_slips");
    const section: FinancialSection = {
      ...base,
      rawDocument: {
        months: [{ salarySlipDtlId: 401, periodMonth: 1 }],
      },
      fields: [
        ["Company Name", "Infosys", false],
        ["Life Assured Name", "Jane Doe", false],
        ["PF / UAN No", "100200300", false],
        ["Is Life Assured Name Same?", "Yes", false],
        ["Annual Bonus/Incentive/Reimbursement", "50000", false],
        ["Gross Salary Pm1", "80000", false],
      ],
    };

    const values: Record<string, string> = {
      "salary_slips-0": "",
      "salary_slips-1": "Jane Doe",
      "salary_slips-2": "",
      "salary_slips-3": "", // unselected dropdown
      "salary_slips-4": "", // cleared bonus
      "salary_slips-5": "", // cleared gross salary
      "salary_slips-5-month": "", // unselected month dropdown
    };

    const req = buildFinancialSaveRequest({
      applicationNumber: "APP123",
      partyId: "PARTY1",
      section,
      values,
    });

    const doc = req.documents.salary_slips as SalarySlipsSavePayload;
    expect(doc).toBeDefined();
    expect(doc.companyName).toBeNull();
    expect(doc.partyName).toBe("Jane Doe");
    expect(doc.pfUan).toBeNull();
    expect(doc.nameMatchInd).toBeNull();
    expect(doc.annualBonus).toBeNull();
    expect(doc.months[0]?.salarySlipDtlId).toBe(401);
    expect(doc.months[0]?.month).toBeNull();
    expect(doc.months[0]?.monthlyGrossSalary).toBeNull();
  });

  it("sends null for cleared date of filing ITR in ITR Individual without falling back to raw data", () => {
    const base = getSection("itr_individual");
    const section: FinancialSection = {
      ...base,
      rawDocument: {
        itrDtlId: 501,
        years: [{ metricIds: { itrFilingDt: 136 }, itrFilingDt: "2023-07-31" }],
      },
      fields: [
        ["Name of Organisation/Firm", "ABC Corp", false],
        ["Permanent Account Number", "ABCDE1234F", false],
        ["Is Life Assured Name Same?", "Yes", false],
        ["Date of Filling ITR", "31/07/2023", false],
      ],
    };

    const values: Record<string, string> = {
      "itr_individual-0": "ABC Corp",
      "itr_individual-1": "ABCDE1234F",
      "itr_individual-2": "Yes",
      "itr_individual-3": "", // cleared date
    };

    const req = buildFinancialSaveRequest({
      applicationNumber: "APP123",
      partyId: "PARTY1",
      section,
      values,
    });

    const doc = req.documents.itr_individual as ItrIndividualSavePayload;
    expect(doc).toBeDefined();
    expect(doc.itrDtlId).toBe(501);
    expect(doc.years).toHaveLength(1);
    expect(doc.years[0]?.itrFilingDt).toBeNull();
  });

  it("handles Form 16 update where fields are cleared on an existing year entry", () => {
    const base = getSection("form16");
    const section: FinancialSection = {
      ...base,
      rawDocument: {
        years: [{ form16DtlId: 601, assessmentYear: "AY 23-24" }],
      },
      fields: [
        ["Is Life Assured Name Same With Doc Name?", "Yes", false],
        ["Gross Salary PA", "900000", false],
        ["Company Name", "Tech Corp", false],
        ["Life Assured PAN No", "PAN12345", false],
        ["Life Assured Name", "Alice", false],
      ],
    };

    const values: Record<string, string> = {
      "form16-0": "",
      "form16-1": "",
      "form16-2": "",
      "form16-3": "",
      "form16-4": "Alice",
    };

    const req = buildFinancialSaveRequest({
      applicationNumber: "APP123",
      partyId: "PARTY1",
      section,
      values,
    });

    const doc = req.documents.form16 as Form16SavePayload;
    expect(doc).toBeDefined();
    expect(doc.nameMatchInd).toBeNull();
    expect(doc.years).toHaveLength(1);
    expect(doc.years[0]?.form16DtlId).toBe(601);
    expect(doc.years[0]?.grossSalaryPa).toBeNull();
    expect(doc.years[0]?.companyName).toBeNull();
    expect(doc.years[0]?.panNumber).toBeNull();
    expect(doc.years[0]?.partyName).toBe("Alice");
  });

  it("handles Bank Statement with cleared optional indicators and opening balance", () => {
    const base = getSection("bank_statement");
    const section: FinancialSection = {
      ...base,
      rawDocument: {
        months: [{ bankStmtDtlId: 701, periodMonth: 1 }],
      },
      fields: [
        ["Life Assured Name", "Bob", false],
        ["Is LA Name Match with Doc Name?", "Yes", false],
        ["Statement Period", "6 Months", false],
        ["Opening Balance", "25000", false],
        ["Life Insurance Premium Deduction Entry", "No", false],
        ["Wine Beer_Entries", "No", false],
        ["Med Entry", "No", false],
        ["Latest 6 months statements given", "Yes", false],
        ["Any Overdraft(Negative/Debit) Balances", "No", false],
        ["Monthly Closing Bal 1", "30000", false],
      ],
    };

    const values: Record<string, string> = {
      "bank_statement-0": "Bob",
      "bank_statement-1": "", // unselected
      "bank_statement-2": "", // cleared
      "bank_statement-3": "", // cleared opening balance
      "bank_statement-4": "", // unselected
      "bank_statement-5": "", // unselected
      "bank_statement-6": "", // unselected
      "bank_statement-7": "", // unselected
      "bank_statement-8": "", // unselected
      "bank_statement-9": "", // cleared monthly closing balance
    };

    const req = buildFinancialSaveRequest({
      applicationNumber: "APP123",
      partyId: "PARTY1",
      section,
      values,
    });

    const doc = req.documents.bank_statement as BankStatementSavePayload;
    expect(doc).toBeDefined();
    expect(doc.nameMatchInd).toBeNull();
    expect(doc.statementPeriod).toBeNull();
    expect(doc.openingBalance).toBeNull();
    expect(doc.liPremiumDeductionInd).toBeNull();
    expect(doc.wineBeerEntriesInd).toBeNull();
    expect(doc.medEntryInd).toBeNull();
    expect(doc.latest6MonthsInd).toBeNull();
    expect(doc.overdraftInd).toBeNull();
    expect(doc.months[0]?.closingBalance).toBeNull();
  });

  it("handles Govt Bonds and Mutual Funds with unselected/cleared fields", () => {
    const bondsBase = getSection("govt_bonds");
    const bondsSection: FinancialSection = {
      ...bondsBase,
      rawDocument: { govtBondDtlId: 801 },
      fields: [
        ["Is Bond Certification in the name of LA", "Yes", false],
        ["Is Bond Certificate matured", "No", false],
        ["Amount Invested or Maturity Value, whichever higher", "100000", false],
        ["Income Earned", "8000", false],
      ],
    };

    const bondsReq = buildFinancialSaveRequest({
      applicationNumber: "APP123",
      partyId: "PARTY1",
      section: bondsSection,
      values: {
        "govt_bonds-0": "",
        "govt_bonds-1": "",
        "govt_bonds-2": "",
        "govt_bonds-3": "",
      },
    });

    const bondsDoc = bondsReq.documents.govt_bonds as GovtBondsSavePayload;
    expect(bondsDoc.govtBondDtlId).toBe(801);
    expect(bondsDoc.nameMatchInd).toBeNull();
    expect(bondsDoc.isMatured).toBeNull();
    expect(bondsDoc.amountInvested).toBeNull();
    expect(bondsDoc.incomeEarned).toBeNull();

    const mfBase = getSection("mutual_fund");
    const mfSection: FinancialSection = {
      ...mfBase,
      rawDocument: { mfDtlId: 901 },
      fields: [
        ["Is Mutual Fund Statement in the name of LA", "Yes", false],
        ["Latest Market Value (as per NAV) in Statement", "200000", false],
        ["Income Earned", "15000", false],
      ],
    };

    const mfReq = buildFinancialSaveRequest({
      applicationNumber: "APP123",
      partyId: "PARTY1",
      section: mfSection,
      values: {
        "mutual_fund-0": "",
        "mutual_fund-1": "",
        "mutual_fund-2": "",
      },
    });

    const mfDoc = mfReq.documents.mutual_fund as MutualFundSavePayload;
    expect(mfDoc.mfDtlId).toBe(901);
    expect(mfDoc.nameMatchInd).toBeNull();
    expect(mfDoc.latestMarketValue).toBeNull();
    expect(mfDoc.incomeEarned).toBeNull();
  });
});
