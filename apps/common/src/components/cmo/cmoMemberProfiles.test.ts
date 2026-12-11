import { describe, expect, it } from "vitest";
import { readCmoMemberProfiles } from "./cmoMemberProfiles";

describe("readCmoMemberProfiles", () => {
  it("reads memberType and partyId from applicantProfile subSections", () => {
    const profiles = readCmoMemberProfiles([
      {
        subSections: [
          {
            name: "applicantProfile",
            value: { memberType: "lifeassured1", partyId: "party-a" },
          },
        ],
      },
      {
        subSections: [
          {
            name: "applicantProfile",
            value: { memberType: "lifeassured2", partyId: "party-b" },
          },
        ],
      },
    ]);
    expect(profiles).toEqual([
      { memberType: "lifeassured1", partyId: "party-a" },
      { memberType: "lifeassured2", partyId: "party-b" },
    ]);
  });

  it("falls back to top-level partyId on the member row", () => {
    expect(readCmoMemberProfiles([{ memberType: "lifeassured1", partyId: "only-party" }])).toEqual([
      { memberType: "lifeassured1", partyId: "only-party" },
    ]);
  });
});