import rawRoles from "../../modules/userManagementUtility/dummyRoles.json";
import rawAuthorityGroups from "../../modules/userManagementUtility/dummyAuthorityGroups.json";
import type { UserLookup } from "../userLookupApi";

/** Mock for GET `VITE_USER_DETAILS_API`/{ntid}. Built from the dummy role / authority-group JSON. */
export function mockUserLookup(ntid: string): UserLookup {
  return {
    ntid: ntid.trim().toUpperCase(),
    fullName: "Rudra Prakash Sangha",
    emailId: "rudra.sangha@icicilife.com",
    empCode: "EMP-098231",
    department: "Claims & Underwriting",
    title: "Senior Analyst",
    location: "Maharashtra",
    officeAddress: "Mumbai - 400064",
    accountExpiry: "31 Dec 2026",
    ticketId: "",
    lastLogin: "01 Jul 2025, 09:14 am",
    active: true,
    mobileNumber: "9515919368",
    availableRoles: rawRoles,
    selectedRoles: [],
    medicalAuthorityGroups: rawAuthorityGroups.medicalAuthorityGroups,
    nonMedicalAuthorityGroups: rawAuthorityGroups.nonMedicalAuthorityGroups,
    selectedMedicalAuth: "",
    selectedNonMedicalAuth: "",
    allocationGroups: rawAuthorityGroups.allocationGroups.map((g) => ({
      id: g.key,
      groupCode: g.value,
      groupName: g.value,
      minTsa: g.minTsa,
      maxTsa: g.maxTsa,
      nonMedical: g.nonMedical,
      medical: g.medical,
      risk: g.risk,
      taskPriority: g.taskPriority,
      medicalDecision: g.medicalDecision,
      financialDecision: g.financialDecision,
      breOverallDecision: g.breOverallDecision,
      isAccess: false,
    })),
  };
}
