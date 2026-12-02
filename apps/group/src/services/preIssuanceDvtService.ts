import type { BannerField, BannerRow } from "@insurance-poc/common/applicant-banner";
import { formatDateTime, formatIndianCurrency } from "@insurance-poc/utils";
import { mapMembersQuickLinks, type QuickLinksSubSections } from "../modules/drs/quickLinksData";

export const PRE_ISSUANCE_SERVICING_TITLE = "Pre Issuance Servicing Details";
export const PRE_ISSUANCE_HISTORY_TITLE = "Pre Issuance Servicing History";

export type ServicingChangeField = {
  name: string;
  oldValue: string;
  newValue: string;
};

export type ServicingChangeGroup = {
  changeType: string;
  fields: ServicingChangeField[];
};

/** `oldRiders[]` / `newRiders[]` entry of the response. */
export type ServicingRider = {
  code: string;
  sumAssured: string;
  policyTerm: string;
  status: string;
};

export type ServicingDetails = {
  title: string;
  serviceId: string;
  ct: string;
  st: string;
  receivedDate: string;
  /** `servicingOverview.profileTitle` — heading of the change table. */
  memberLabel: string;
  groups: ServicingChangeGroup[];
  oldRiders: ServicingRider[];
  newRiders: ServicingRider[];
};

export type ServicingHistoryRow = {
  id: string;
  callDate: string;
  serviceId: string;
  ct: string;
  st: string;
  callDetails: string;
  source: string;
  changes: ServicingChangeField[];
};

/** Decision sent to the save (`/ui/decision`) and complete-task APIs. */
export type PreIssuanceDvtDecision = "ACCEPT" | "REJECT";

/** Body of the Pre Issuance DVT decision (save) API. */
export type PreIssuanceDvtDecisionRequest = {
  callId: string;
  applicationNo: string;
  decision: PreIssuanceDvtDecision;
  userId: string;
  rejectionRemarks: string;
};

export type PreIssuanceDvtDecisionResult = {
  message: string;
};

export type PreIssuanceDvtDrsData = {
  applicationNo: string;
  /** `servicingOverview.callId`; used for the decision API when the URL has no `callId`. */
  callId: string;
  bannerRows: BannerRow[];
  servicing: ServicingDetails;
  historyTitle: string;
  history: ServicingHistoryRow[];
  quickLinks: QuickLinksSubSections;
};

/** Query params of the fetch API (`callId` only). */
export type PreIssuanceDvtDrsQueryArg = {
  callId: string;
};

type JsonRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const recordList = (value: unknown): JsonRecord[] =>
  Array.isArray(value) ? value.filter(isRecord) : [];

const text = (value: unknown): string => {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  return "";
};

export const SERVICING_VALIDATION_FAILED = "SERVICING_VALIDATION_FAILED";

const parseJsonText = (value: unknown): unknown => {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
};

/**
 * Texts to show in the popup when the save API answers `code: "SERVICING_VALIDATION_FAILED"`:
 * every `errors[].errorMessage`, else the body `message`. Returns [] for any other error.
 * Accepts the raw body or an RTK Query error (`{ status, data }`, where `data` may be JSON text).
 */
export function readServicingValidationMessages(reason: unknown): string[] {
  const body = parseJsonText(isRecord(reason) && "data" in reason ? reason.data : reason);
  if (!isRecord(body) || body.code !== SERVICING_VALIDATION_FAILED) return [];
  const messages = recordList(body.errors)
    .map((item) => text(item.errorMessage))
    .filter((message) => message.length > 0);
  if (messages.length > 0) return messages;
  const message = text(body.message);
  return message.length > 0 ? [message] : [];
}

const dateText = (value: unknown): string => {
  const raw = text(value);
  return raw.length > 0 ? formatDateTime(raw) : "";
};

const currency = (value: unknown): string =>
  typeof value === "number" ? formatIndianCurrency(value) : text(value);

/** "₹ 15,00,000" -> "15,00,000" (the banner shows riders as "WOP - SA 15,00,000"). */
const amountOnly = (value: unknown): string =>
  typeof value === "number" ? formatIndianCurrency(value).replace(/^₹\s*/, "") : text(value);

type BannerEntry = { label: string; value: string; labelSeparator?: string };

/** Fields with an empty value are left out, so the banner never shows "Label: —". */
function bannerFields(rowId: string, entries: readonly BannerEntry[]): BannerField[] {
  return entries
    .filter((entry) => entry.value.length > 0)
    .map((entry, index) => ({
      id: `${rowId}-${index}`,
      label: entry.label,
      labelSeparator: entry.labelSeparator,
      value: entry.value,
    }));
}

/** `productName` plus `productCode`, as in the prototype ("ICICI Pru GIFT Pro - E36"). */
function productLabel(banner: JsonRecord): string {
  const name = text(banner.productName);
  const code = text(banner.productCode);
  if (name.length > 0 && code.length > 0 && !name.includes(code)) return `${name} - ${code}`;
  return name || code;
}

/** `headerBanner` -> the three banner lines of the prototype (product, policy / agent, riders). */
function mapBannerRows(headerBanner: JsonRecord): BannerRow[] {
  const rows: BannerRow[] = [
    {
      id: "product",
      fields: bannerFields("product", [
        { label: "Product", value: productLabel(headerBanner) },
        { label: "Channel", value: text(headerBanner.channel) },
        { label: "SA", value: currency(headerBanner.sumAssured), labelSeparator: " - " },
        { label: "Face Value", value: currency(headerBanner.faceValue), labelSeparator: " - " },
      ]),
    },
    {
      id: "agent",
      fields: bannerFields("agent", [
        { label: "Policy Type", value: text(headerBanner.policyType) },
        { label: "Agent Name", value: text(headerBanner.agentName) },
        { label: "Agent Code", value: text(headerBanner.agentCode) },
        { label: "Customer Type", value: text(headerBanner.customerType) },
      ]),
    },
    {
      id: "riders",
      label: "Riders",
      separator: " / ",
      fields: bannerFields(
        "riders",
        recordList(headerBanner.riders).map((rider) => ({
          label: text(rider.riderCode),
          labelSeparator: " - ",
          value: `SA ${amountOnly(rider.sumAssured)}`,
        })),
      ),
    },
  ];
  return rows.filter((row) => row.fields.length > 0);
}

/** Rows whose `jsonFieldPath` mentions "document" are not shown. */
const isDocumentChange = (change: JsonRecord): boolean =>
  text(change.jsonFieldPath).toLowerCase().includes("document");

const changeRecords = (value: unknown): JsonRecord[] =>
  recordList(value).filter((change) => !isDocumentChange(change));

const mapChange = (change: JsonRecord): ServicingChangeField & { changeType: string } => ({
  changeType: text(change.changeType),
  name: text(change.fieldName),
  oldValue: text(change.oldValue),
  newValue: text(change.newValue),
});

const mapChangeFields = (value: unknown): ServicingChangeField[] =>
  changeRecords(value)
    .map(mapChange)
    .map(({ name, oldValue, newValue }) => ({ name, oldValue, newValue }));

/** The API returns one flat `changes[]`; rows sharing a `changeType` are grouped (first-appearance order). */
function groupChanges(value: unknown): ServicingChangeGroup[] {
  const groups = new Map<string, ServicingChangeField[]>();
  for (const { changeType, ...field } of changeRecords(value).map(mapChange)) {
    const fields = groups.get(changeType) ?? [];
    fields.push(field);
    groups.set(changeType, fields);
  }
  return Array.from(groups, ([changeType, fields]) => ({ changeType, fields }));
}

const mapRiders = (value: unknown): ServicingRider[] =>
  recordList(value).map((rider) => ({
    code: text(rider.riderCode),
    sumAssured: currency(rider.sumAssured),
    policyTerm: text(rider.policyTerm),
    status: text(rider.status),
  }));

function mapHistoryRow(row: JsonRecord, index: number): ServicingHistoryRow {
  return {
    id: `history-${index + 1}`,
    callDate: dateText(row.callDate),
    serviceId: text(row.serviceId) || text(row.callId),
    ct: text(row.ct),
    st: text(row.st),
    callDetails: text(row.details),
    source: text(row.source),
    changes: mapChangeFields(row.changes),
  };
}

/**
 * Maps the Pre Issuance servicing task response (`headerBanner`, `servicingOverview`, `changes`,
 * `oldRiders`, `newRiders`, `history`). Used for the API response and the mock alike.
 * Returns `null` when there is no `servicingOverview` (the screen renders a "not found" state) and
 * throws the API `message` when `success` is false.
 * Quick-link data is still read from `membersDetails[].subSections` (unchanged).
 */
export function mapPreIssuanceDvtDrsPayload(payload: unknown): PreIssuanceDvtDrsData | null {
  const root = isRecord(payload) ? payload : {};
  if (root.success === false) {
    throw new Error(text(root.message) || "Unable to load the Pre Issuance DVT DRS.");
  }

  const overview = root.servicingOverview;
  if (!isRecord(overview)) return null;

  const headerBanner = isRecord(root.headerBanner) ? root.headerBanner : {};

  return {
    applicationNo: text(headerBanner.applicationNo),
    callId: text(overview.callId),
    bannerRows: mapBannerRows(headerBanner),
    servicing: {
      title: PRE_ISSUANCE_SERVICING_TITLE,
      serviceId: text(overview.serviceId),
      ct: text(overview.callType),
      st: text(overview.subType),
      receivedDate: dateText(overview.receivedDate),
      memberLabel: text(overview.profileTitle),
      groups: groupChanges(root.changes),
      oldRiders: mapRiders(root.oldRiders),
      newRiders: mapRiders(root.newRiders),
    },
    historyTitle: PRE_ISSUANCE_HISTORY_TITLE,
    history: recordList(root.history).map(mapHistoryRow),
    quickLinks: mapMembersQuickLinks(root.membersDetails),
  };
}
