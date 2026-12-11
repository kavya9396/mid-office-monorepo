export type CmoMemberProfile = {
  memberType: string;
  partyId: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  if (typeof value === "string") return value;
  if (value == null) return "";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "";
}

function profileFromApplicantSubSection(member: Record<string, unknown>): CmoMemberProfile | undefined {
  const subSections = member.subSections;
  if (!Array.isArray(subSections)) return undefined;
  for (const sub of subSections) {
    if (!isRecord(sub) || sub.name !== "applicantProfile") continue;
    const value = isRecord(sub.value) ? sub.value : undefined;
    if (!value) continue;
    const partyId = text(value.partyId).trim();
    if (partyId.length === 0) continue;
    const memberType = text(value.memberType).trim();
    return { memberType: memberType.length > 0 ? memberType : "Member", partyId };
  }
  return undefined;
}

/** DRS `membersDetails[]` profiles for Add Special Medical (`memberType` + `partyId` from applicantProfile). */
export function readCmoMemberProfiles(membersDetails: unknown): CmoMemberProfile[] {
  if (!Array.isArray(membersDetails)) return [];
  const profiles: CmoMemberProfile[] = [];
  for (const [index, member] of membersDetails.entries()) {
    if (!isRecord(member)) continue;
    const fromSub = profileFromApplicantSubSection(member);
    if (fromSub) {
      profiles.push(fromSub);
      continue;
    }
    const partyId = text(member.partyId).trim();
    if (partyId.length === 0) continue;
    const memberType = text(member.memberType).trim() || `lifeassured${index + 1}`;
    profiles.push({ memberType, partyId });
  }
  return profiles;
}