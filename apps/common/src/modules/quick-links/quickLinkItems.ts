import type { QuickLinkItem } from "./QuickLinksModule";

/**
 * DRS `subSections[].name` -> Quick Link id, in the order the links are shown. The optional third entry is
 * the label used only when the DRS sends the sub-section without a `label`.
 */
const SUB_SECTION_QUICK_LINK_IDS: ReadonlyArray<
  readonly [name: string, id: string, fallbackLabel?: string]
> = [
  ["applicantProfile", "applicant-profile", "Applicant Profile"],
  ["proposalFormAndDocuments", "proposal-documents", "Proposal Form and Document"],
  ["previousPolicies", "previous-policies", "Previous Policies"],
  ["pdrSection", "pdr-section", "PDR Section"],
  ["pdrDetails", "pdr-section", "PDR Section"],
  ["openOtherTasks", "open-tasks", "Open Tasks"],
  ["riskDetails", "risk-details"],
  ["auditTrail", "audit-trail", "Audit Trail"],
  ["raiseGrievance", "raise-grievance"],
];

type JsonRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const recordList = (value: unknown): JsonRecord[] =>
  Array.isArray(value) ? value.filter(isRecord) : [];

/**
 * Quick links read from the DRS `membersDetails[].subSections[]`: one link per known sub-section
 * (`name` -> link id), labelled with the sub-section's own `label`. A link is present when any member
 * carries that sub-section.
 */
export function mapSubSectionsToQuickLinks(membersDetails: unknown): QuickLinkItem[] {
  const labels = new Map<string, string>();
  const collect = (section: JsonRecord) => {
    const name = typeof section.name === "string" ? section.name : "";
    if (name === "") return;
    const label = typeof section.label === "string" ? section.label.trim() : "";
    // A later member's non-empty label replaces an earlier empty one.
    if (!labels.has(name) || (labels.get(name) === "" && label !== "")) labels.set(name, label);
  };

  if (isRecord(membersDetails)) {
    if (Array.isArray(membersDetails.subSections)) {
      for (const section of recordList(membersDetails.subSections)) collect(section);
    }
    if (Array.isArray(membersDetails.membersDetails)) {
      for (const member of recordList(membersDetails.membersDetails)) {
        for (const section of recordList(member.subSections)) collect(section);
      }
    }
  } else if (Array.isArray(membersDetails)) {
    for (const item of recordList(membersDetails)) {
      if (Array.isArray(item.subSections)) {
        for (const section of recordList(item.subSections)) collect(section);
      } else if (typeof item.name === "string") {
        collect(item);
      }
    }
  }

  const seenIds = new Set<string>();
  const result: QuickLinkItem[] = [];
  for (const [name, id, fallbackLabel] of SUB_SECTION_QUICK_LINK_IDS) {
    const label = labels.get(name);
    if (label !== undefined && !seenIds.has(id)) {
      seenIds.add(id);
      result.push({ id, label: label || fallbackLabel || name });
    }
  }
  return result;
}

/**
 * What a task shows in its Quick Links panel. The DRS `subSections` decide which links exist and their
 * labels; this decides which of them the task displays.
 */
export interface TaskQuickLinksConfig {
  /** Link ids shown for the task (the DRS order is kept). */
  linkIds: ReadonlyArray<string>;
  /** Subset of `linkIds` that open a dialog on the screen instead of a page. */
  dialogLinkIds: ReadonlyArray<string>;
}

/**
 * Links that open their own page (or, for Proposal Form & Documents, the DRS link in a new tab).
 * `pdr-section` is intentionally absent: it is only for the SUW / Reinstatement task, which lists it in its own config.
 */
export const PAGE_QUICK_LINK_IDS: ReadonlyArray<string> = [
  "proposal-documents",
  "previous-policies",
  "open-tasks",
  "risk-details",
  "audit-trail",
];

/**
 * Keeps the DRS-driven links the screen can open: every page link plus the dialog links
 * (`dialogLinkIds`) the screen handles itself. Presence and label still come from the DRS `subSections`.
 */
export function filterQuickLinks(
  items: ReadonlyArray<QuickLinkItem> | undefined,
  dialogLinkIds: ReadonlyArray<string> = [],
): QuickLinkItem[] {
  return (items ?? []).filter(
    (item) =>
      item.id !== undefined &&
      (PAGE_QUICK_LINK_IDS.includes(item.id) || dialogLinkIds.includes(item.id)),
  );
}

/** Keeps only the DRS-driven links whose id is in `linkIds` (for screens that open a fixed set of links). */
export function pickQuickLinks(
  items: ReadonlyArray<QuickLinkItem> | undefined,
  linkIds: ReadonlyArray<string>,
): QuickLinkItem[] {
  return (items ?? []).filter((item) => item.id !== undefined && linkIds.includes(item.id));
}
