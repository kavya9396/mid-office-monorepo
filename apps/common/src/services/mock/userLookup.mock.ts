import userLookupResponse from "./userLookup.json";

/** Mock `data` of GET `VITE_USER_DETAILS_API`/{ntid}; mapped by `fetchUserByNtid` like the real response. */
export function mockUserLookupData(ntid: string): Record<string, unknown> {
  return { ...userLookupResponse.data, ntid: ntid.trim().toUpperCase() };
}
