import { getMasDecisionOptions } from "./masDecisionOptions";
import type {
  MasDecisionField,
  MasDecisionFieldOption,
  MasDecisionFieldType,
  MasDecisionFormValues,
  MasDecisionSection,
} from "./types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  if (typeof value === "string") return value;
  if (value == null) return "";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "";
}

function fieldType(value: unknown): MasDecisionFieldType {
  const raw = text(value).toLowerCase();
  if (raw === "date") return "date";
  if (raw === "select") return "select";
  return "text";
}

function mapOptions(value: unknown): MasDecisionFieldOption[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const options = value.flatMap((entry) => {
    if (!isRecord(entry)) return [];
    const label = text(entry.label);
    const optionValue = text(entry.value ?? entry.code);
    if (label.length === 0 && optionValue.length === 0) return [];
    return [{ label: label || optionValue, value: optionValue }];
  });
  return options.length > 0 ? options : undefined;
}

function mapField(entry: unknown): MasDecisionField | undefined {
  if (!isRecord(entry)) return undefined;
  const key = text(entry.key);
  const label = text(entry.label);
  if (key.length === 0 || label.length === 0) return undefined;
  return {
    key,
    label,
    value: text(entry.value),
    type: fieldType(entry.type),
    options: mapOptions(entry.options),
  };
}

function sectionFromMember(member: unknown): MasDecisionSection | undefined {
  if (!isRecord(member) || !Array.isArray(member.sections)) return undefined;
  for (const section of member.sections) {
    if (!isRecord(section) || text(section.name) !== "masDecision") continue;
    const title = text(section.label).trim() || "MAS Decision";
    const value = isRecord(section.value) ? section.value : {};
    const masIdRaw = value.masId;
    const masId =
      typeof masIdRaw === "number" && Number.isFinite(masIdRaw)
        ? masIdRaw
        : Number(text(masIdRaw)) || undefined;
    const fields = Array.isArray(value.fields)
      ? value.fields.flatMap((field) => {
          const mapped = mapField(field);
          return mapped ? [mapped] : [];
        })
      : [];
    return { title, masId, fields };
  }
  return undefined;
}

/** Reads the MAS decision form from `data.membersDetails[].sections` (`masDecision`). */
export function readMasDecisionSection(membersDetails: unknown): MasDecisionSection | undefined {
  if (!Array.isArray(membersDetails)) return undefined;
  for (const member of membersDetails) {
    const found = sectionFromMember(member);
    if (found) return found;
  }
  return undefined;
}

export function hasMasDecisionSection(membersDetails: unknown): boolean {
  return readMasDecisionSection(membersDetails) !== undefined;
}

/** Label sent on save (`masDecision` field matches the DRS/API key). */
export function masDecisionValuesFromFields(
  fields: readonly MasDecisionField[],
): MasDecisionFormValues {
  return Object.fromEntries(fields.map((field) => [field.key, field.value]));
}

export type MasDecisionSaveMemberContext = {
  memberType: string;
  partyId?: string;
  lifeNumber?: string;
};

/** Member row that carries `masDecision` (for DRS PUT `membersDetails`). */
export function readMasMemberSaveContext(membersDetails: unknown): MasDecisionSaveMemberContext | undefined {
  if (!Array.isArray(membersDetails)) return undefined;
  for (const [index, member] of membersDetails.entries()) {
    if (!isRecord(member) || !sectionFromMember(member)) continue;
    const memberType = text(member.memberType).trim() || `lifeassured${index + 1}`;
    const partyId = text(member.partyId).trim();
    const lifeNumber = text(member.lifeNumber).trim();
    return {
      memberType,
      ...(partyId.length > 0 ? { partyId } : {}),
      ...(lifeNumber.length > 0 ? { lifeNumber } : {}),
    };
  }
  return undefined;
}

export type BuildMasDecisionSavePayloadArg = {
  applicationNo: string;
  userId: string;
  roleType: string;
  screenType: string;
  businessType: string;
  section: MasDecisionSection;
  values: MasDecisionFormValues;
  memberType?: string;
  partyId?: string;
  lifeNumber?: string;
};

function saveFieldPayload(field: MasDecisionField, values: MasDecisionFormValues) {
  const options =
    field.key === "masDecision"
      ? getMasDecisionOptions().map((option) => ({ label: option.label, value: option.value }))
      : (field.options?.map((option) => ({ label: option.label, value: option.value })) ?? []);
  return {
    key: field.key,
    label: field.label,
    value: values[field.key] ?? "",
    type: field.type,
    options,
  };
}

/** DRS data PUT body for `masDecision` (same envelope as applicant / requirements save). */
export function buildMasDecisionSavePayload(arg: BuildMasDecisionSavePayloadArg) {
  const member: Record<string, unknown> = {
    ...(arg.memberType ? { memberType: arg.memberType } : {}),
    ...(arg.partyId ? { partyId: arg.partyId } : {}),
    ...(arg.lifeNumber ? { lifeNumber: arg.lifeNumber } : {}),
    sections: [
      {
        name: "masDecision",
        label: arg.section.title.trim() || "MAS Decision",
        value: {
          ...(arg.section.masId !== undefined ? { masId: arg.section.masId } : {}),
          fields: arg.section.fields.map((field) => saveFieldPayload(field, arg.values)),
        },
      },
    ],
  };

  return {
    applicationNo: arg.applicationNo,
    userId: arg.userId,
    roleType: arg.roleType,
    screenType: arg.screenType,
    businessType: arg.businessType,
    data: {
      membersDetails: [member],
    },
  };
}