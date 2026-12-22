import type { UserProvisionRequest, UserProvisionResult } from "../userProvisionApi";

/** Mock for POST `VITE_USER_PROVISION_API` (/v1/users/ldap/provision). */
export function mockUserProvision(request: UserProvisionRequest): UserProvisionResult {
  const medId = Number(request.medicalAuthorityGroup?.key) || 19;
  const nonMedId = Number(request.nonMedicalAuthorityGroup?.key) || 21;
  const allocIds = (request.allocationGroups ?? []).map((g) => Number(g.key) || 16);

  return {
    ntid: request.ntid,
    ldapUser: "Y",
    groupIds: [medId, nonMedId, ...allocIds],
    groupNames: [
      request.medicalAuthorityGroup?.value || "UW authority group 0",
      request.nonMedicalAuthorityGroup?.value || "UW authority group 2",
      ...(request.allocationGroups ?? []).map((g) => g.value || "CUW assignment group 1"),
    ],
    medicalAuthorityGroupId: medId,
    medicalAuthorityGroupName: request.medicalAuthorityGroup?.value || "UW authority group 0",
    nonMedicalAuthorityGroupId: nonMedId,
    nonMedicalAuthorityGroupName: request.nonMedicalAuthorityGroup?.value || "UW authority group 2",
    allocationGroupIds: allocIds.length > 0 ? allocIds : [16],
    allocationGroupNames:
      request.allocationGroups && request.allocationGroups.length > 0
        ? request.allocationGroups.map((g) => g.value)
        : ["CUW assignment group 1"],
    groups: [
      ...(request.allocationGroups && request.allocationGroups.length > 0
        ? request.allocationGroups
        : [{ key: "16", value: "CUW assignment group 1" }]),
      request.medicalAuthorityGroup?.key
        ? request.medicalAuthorityGroup
        : { key: "19", value: "UW authority group 0" },
      request.nonMedicalAuthorityGroup?.key
        ? request.nonMedicalAuthorityGroup
        : { key: "21", value: "UW authority group 2" },
    ],
    allocationGroups:
      request.allocationGroups && request.allocationGroups.length > 0
        ? request.allocationGroups
        : [{ key: "16", value: "CUW assignment group 1" }],
    availableAllocationGroups: [
      { key: "17", value: "CUW assignment group 2" },
      { key: "18", value: "CUW assignment group 3" },
      { key: "71", value: "TG5" },
      { key: "51", value: "TG5TEST" },
      { key: "52", value: "TG6TEST" },
    ],
    bpmRolesAdded: request.roles && request.roles.length > 0 ? request.roles : ["GROUP_MMT_USER"],
  };
}
