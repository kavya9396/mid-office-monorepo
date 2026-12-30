/**
 * Raise Referral rows that depend on Requirement Management. A row is offered only when at least one requirement
 * has one of its FUP codes. Rows that are not listed here are always offered.
 * Shared by Retail (CUW) and Group (GUW); keys are the referral kinds of both panels.
 */
export const REFERRAL_REQUIRED_FUP_CODES: Readonly<Record<string, readonly string[]>> = {
  // TELE_MER: ["TME", "TUW"],
  // VMER: ["VMR"],
  // CMO: ["ECG", "TMT"],
  // RISK: ["RSK","LNM"],
  // ACCUITY: ["ACY"],
};

/** Upper-cased, trimmed, non-empty FUP codes of the requirement rows. */
export function readFupCodes(requirements: readonly { fupCode: string }[] | undefined): Set<string> {
  return new Set((requirements ?? []).map((r) => r.fupCode.trim().toUpperCase()).filter((code) => code !== ""));
}

/** Whether the referral kind can be offered given the FUP codes present in Requirement Management. */
export function isReferralAvailableForFupCodes(kind: string | undefined, fupCodes: ReadonlySet<string>): boolean {
  const required = kind ? REFERRAL_REQUIRED_FUP_CODES[kind] : undefined;
  return !required || required.some((code) => fupCodes.has(code));
}
