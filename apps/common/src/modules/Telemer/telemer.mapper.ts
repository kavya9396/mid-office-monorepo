import {
  MEDICAL_APPLICATION_FORM_LIFESTYLE_SECTION,
  MEDICAL_TELE_DISPOSITION_SECTION,
  MEDICAL_TELE_FAMILY_HISTORY_SECTION,
  MEDICAL_TELE_HABIT_ADDICTION_SECTION,
  MEDICAL_TELE_MEASUREMENT_SECTION,
  MEDICAL_TELE_MER_SECTION,
  MEDICAL_TELE_QUESTION_TABLE_SECTION,
  type MedicalQuestion,
  type MedicalSection,
} from "../Medical/medical.config";
import { extractSectionValues, HABITS, type MedicalFetchResult } from "../Medical/medical.mapper";
import { buildMedicalSaveRequest, type MedicalSaveRequest } from "../Medical/medical.save";
import type {
  TelemerApplicantState,
  TelemerFamilyRow,
  TelemerHabitRow,
} from "./TelemerScreen";

/**
 * Maps the medical fetch response (`sections.application_form_medical` and `sections.tele_mer.*`,
 * already mapped by `mapMedicalFetchPayload`) onto the Telemer screen state, section by section:
 *   1 Application Form Medical & Lifestyle -> application_form_medical
 *   2 Tele/Video MER                       -> tele_mer
 *   3 Measurements                         -> tele_measurements
 *   4 Family History                       -> tele_family_history
 *   5 Habit and Addiction                  -> tele_habit_addiction
 *   6 Question Table                       -> tele_question_table
 *   7 Disposition Details                  -> tele_disposition
 * History (`history[]` of each section) is mapped with the same code, one attempt per index.
 */

type SectionValues = Readonly<Record<string, string>>;
type SectionValuesOf = (sectionKey: string) => SectionValues | undefined;

type TelemerTextKey = {
  [K in keyof TelemerApplicantState]: TelemerApplicantState[K] extends string ? K : never;
}[keyof TelemerApplicantState];

type TextKeys = Readonly<Record<string, TelemerTextKey | undefined>>;

/** One past Tele/Video MER record: sections 2-7 as they were then; section 1 is the current one. */
export interface TelemerHistoryAttempt {
  readonly id: string;
  readonly attemptNumber: number;
  /** "Report Received: <date>" when the API sent a date, otherwise empty. */
  readonly label: string;
  readonly data: Partial<TelemerApplicantState>;
}

/** UI field label of each section -> `TelemerApplicantState` key. */
const OVERVIEW_KEYS = {
  Height: "appHeight",
  Weight: "appWeight",
  BMI: "appBmi",
  "Family History As Per Application Form ?": "appFamilyHistory",
  Smoking: "appSmoking",
  Diving: "appDiving",
  Tobacco: "appTobacco",
  Alcohol: "appAlcohol",
  Narcotics: "appNarcotics",
  Adverse: "appAdverse",
  "Hazardous Occupation": "appHazardous",
  "Illness Impairment": "appIllness",
} as const satisfies Record<string, TelemerTextKey>;

const TELE_DETAIL_KEYS = {
  "Application No.": "teleAppNo",
  "First Name": "teleFirstName",
  "Last Name": "teleLastName",
  Gender: "teleGender",
  "Date of Birth": "teleDob",
  "Telephonic MER": "telephonicMer",
  "Time of Tele call": "teleCallTime",
  Education: "teleEducation",
  Occupation: "teleOccupation",
  Disclosure: "teleDisclosure",
  Adversity: "teleAdversity",
  "Annual Income": "teleAnnualIncome",
  "Examiner Name": "teleExaminerName",
  "Registration ID": "teleRegistrationId",
  "MER Detail": "teleMerDetail",
  "Previous Insurance Declined": "telePrevInsDeclined",
  "Medical Treatment": "teleMedicalTreatment",
  "Address Including City and State": "teleAddress",
  "Tele Findings": "teleFindings",
  "Tele MER Final Remark": "teleFinalRemark",
  "Tele Type": "teleType",
} as const satisfies Record<string, TelemerTextKey>;

const MEASUREMENT_KEYS = {
  "Height (cms)": "heightCms",
  "Height (ft)": "heightFt",
  Inches: "heightIn",
  "Weight (kgs)": "weightKgs",
  BMI: "bmi",
} as const satisfies Record<string, TelemerTextKey>;

const DISPOSITION_KEYS = {
  "TUW Status": "tuwStatus",
  Remark: "dispositionRemark",
  Note: "dispositionNote",
  Remarks2: "dispositionRemarks2",
} as const satisfies Record<string, TelemerTextKey>;

/** Sections that carry a `history[]` in the Tele/Video MER group. */
const TELE_HISTORY_SECTION_KEYS: readonly string[] = [
  MEDICAL_TELE_MER_SECTION.key,
  MEDICAL_TELE_MEASUREMENT_SECTION.key,
  MEDICAL_TELE_FAMILY_HISTORY_SECTION.key,
  MEDICAL_TELE_HABIT_ADDICTION_SECTION.key,
  MEDICAL_TELE_QUESTION_TABLE_SECTION.key,
  MEDICAL_TELE_DISPOSITION_SECTION.key,
];

/** Copies the values of a field section onto the state keys; a field the API left empty is skipped. */
function readTextFields(
  template: MedicalSection,
  values: SectionValues | undefined,
  keys: TextKeys,
  out: Partial<Record<TelemerTextKey, string>>,
): void {
  if (!values) return;
  template.fields.forEach(([label], index) => {
    const stateKey = keys[label];
    const value = values[`${template.key}-${index}`];
    if (stateKey !== undefined && value) out[stateKey] = value;
  });
}

function readFamilyRows(values: SectionValues | undefined): TelemerFamilyRow[] | undefined {
  const rowNumbers = values?.[`${MEDICAL_TELE_FAMILY_HISTORY_SECTION.key}-rows`];
  if (!values || rowNumbers === undefined) return undefined;
  return rowNumbers
    .split(",")
    .filter(Boolean)
    .map((rowNumber) => {
      const prefix = `${MEDICAL_TELE_FAMILY_HISTORY_SECTION.key}-row-${rowNumber}`;
      return {
        id: `fam-${rowNumber}`,
        relation: values[`${prefix}-relation`] ?? "",
        age: values[`${prefix}-age`] ?? "",
        deadOrAlive: values[`${prefix}-alive`] ?? "",
        healthStatus: values[`${prefix}-health`] ?? "",
      };
    });
}

function readHabitRows(values: SectionValues | undefined): TelemerHabitRow[] | undefined {
  if (!values) return undefined;
  const fields = MEDICAL_TELE_HABIT_ADDICTION_SECTION.fields;
  const valueOf = (label: string): string => {
    const index = fields.findIndex(([fieldLabel]) => fieldLabel === label);
    return index < 0 ? "" : (values[`${MEDICAL_TELE_HABIT_ADDICTION_SECTION.key}-${index}`] ?? "");
  };
  return HABITS.map(({ habit, tele }, index) => ({
    id: `habit-${index + 1}`,
    habit,
    indicator: valueOf(`${tele} - Indicator`),
    quantity: valueOf(`${tele} - Quantity`),
    years: valueOf(`${tele} - No. of Year`),
  }));
}

/** The question list with the stored responses / remarks of `values` (live data or one history record). */
function readQuestions(
  template: readonly MedicalQuestion[],
  values: SectionValues | undefined,
): readonly MedicalQuestion[] | undefined {
  if (!values) return undefined;
  const prefix = MEDICAL_TELE_QUESTION_TABLE_SECTION.key;
  return template.map((question) => ({
    ...question,
    response: values[`${prefix}-q-${question.id}-response`] || null,
    remarks: values[`${prefix}-q-${question.id}-remarks`] || null,
  }));
}

function buildTelemerData(
  valuesOf: SectionValuesOf,
  questionTemplate: readonly MedicalQuestion[],
): Partial<TelemerApplicantState> {
  const text: Partial<Record<TelemerTextKey, string>> = {};
  readTextFields(
    MEDICAL_APPLICATION_FORM_LIFESTYLE_SECTION,
    valuesOf(MEDICAL_APPLICATION_FORM_LIFESTYLE_SECTION.key),
    OVERVIEW_KEYS,
    text,
  );
  readTextFields(MEDICAL_TELE_MER_SECTION, valuesOf(MEDICAL_TELE_MER_SECTION.key), TELE_DETAIL_KEYS, text);
  readTextFields(
    MEDICAL_TELE_MEASUREMENT_SECTION,
    valuesOf(MEDICAL_TELE_MEASUREMENT_SECTION.key),
    MEASUREMENT_KEYS,
    text,
  );
  readTextFields(
    MEDICAL_TELE_DISPOSITION_SECTION,
    valuesOf(MEDICAL_TELE_DISPOSITION_SECTION.key),
    DISPOSITION_KEYS,
    text,
  );

  const data: Partial<TelemerApplicantState> = { ...text };
  const familyHistory = readFamilyRows(valuesOf(MEDICAL_TELE_FAMILY_HISTORY_SECTION.key));
  if (familyHistory) data.familyHistory = familyHistory;
  const habits = readHabitRows(valuesOf(MEDICAL_TELE_HABIT_ADDICTION_SECTION.key));
  if (habits) data.habits = habits;
  const questions = readQuestions(questionTemplate, valuesOf(MEDICAL_TELE_QUESTION_TABLE_SECTION.key));
  if (questions) data.questions = questions;
  return data;
}

function liveValuesOf(result: MedicalFetchResult): SectionValuesOf {
  return (sectionKey) => {
    const section = result.sections.find((item) => item.key === sectionKey);
    return section ? extractSectionValues(section) : undefined;
  };
}

function liveQuestions(result: MedicalFetchResult): readonly MedicalQuestion[] {
  return (
    result.sections.find((item) => item.key === MEDICAL_TELE_QUESTION_TABLE_SECTION.key)?.questionnaire ?? []
  );
}

/**
 * Sections 1-7 of the screen from the medical fetch result. A section the API did not send is left out,
 * so it keeps its current value.
 */
export function mapTelemerFetch(result: MedicalFetchResult): Partial<TelemerApplicantState> {
  return buildTelemerData(liveValuesOf(result), liveQuestions(result));
}

/** Past Tele/Video MER records: attempt N takes the N-th `history[]` entry of every section. */
export function mapTelemerHistory(
  result: MedicalFetchResult | undefined,
): readonly TelemerHistoryAttempt[] {
  const history = result?.history;
  if (!result || !history) return [];
  const live = liveValuesOf(result);
  const questionTemplate = liveQuestions(result);
  const count = Math.max(0, ...TELE_HISTORY_SECTION_KEYS.map((key) => history[key]?.length ?? 0));

  return Array.from({ length: count }, (_, index) => {
    // Section 1 has no history of its own, so every attempt shows the current one.
    const valuesOf: SectionValuesOf = (sectionKey) =>
      sectionKey === MEDICAL_APPLICATION_FORM_LIFESTYLE_SECTION.key
        ? live(sectionKey)
        : history[sectionKey]?.[index]?.values;
    const label =
      TELE_HISTORY_SECTION_KEYS.map((key) => history[key]?.[index]?.label).find(Boolean) ?? "";
    return {
      id: `hist-tele-${index + 1}`,
      attemptNumber: index + 1,
      label: label.startsWith("Attempt") ? "" : label,
      data: buildTelemerData(valuesOf, questionTemplate),
    };
  });
}

export interface BuildTelemerSaveRequestOptions {
  applicationNumber: string;
  partyId: string;
  /** Logged-in user id (`getSessionUser().username`). */
  createdBy: string;
  /** Medical fetch result of this member: gives the stored ids (`testDtlId`, `habitIds`, `responseId`, `memberId`). */
  fetched?: MedicalFetchResult;
  /** The member's screen state. */
  data: TelemerApplicantState;
}

/** Writes the state values of a field section onto `values`, the key the save builder reads (`<section>-<index>`). */
function writeTextFields(
  template: MedicalSection,
  keys: TextKeys,
  data: TelemerApplicantState,
  values: Record<string, string>,
): void {
  template.fields.forEach(([label], index) => {
    const stateKey = keys[label];
    if (stateKey !== undefined) values[`${template.key}-${index}`] = data[stateKey];
  });
}

/**
 * Family rows as the save builder reads them. A row that came from the fetch keeps its fetch number
 * (`fam-N`, so its `memberId` is found); a row added on the screen gets the next free number, so it is
 * saved as a new member, and a fetched row that is no longer in the list is sent as removed.
 */
function writeFamilyRows(
  fetchedRowCount: number,
  rows: readonly TelemerFamilyRow[],
  values: Record<string, string>,
): void {
  const key = MEDICAL_TELE_FAMILY_HISTORY_SECTION.key;
  let nextNumber = fetchedRowCount;
  const numbers = rows.map((row) => {
    const match = /^fam-(\d+)$/.exec(row.id);
    const fetchedNumber = match ? Number(match[1]) : 0;
    if (fetchedNumber >= 1 && fetchedNumber <= fetchedRowCount) return fetchedNumber;
    nextNumber += 1;
    return nextNumber;
  });
  values[`${key}-rows`] = numbers.join(",");
  rows.forEach((row, index) => {
    const prefix = `${key}-row-${numbers[index]}`;
    values[`${prefix}-relation`] = row.relation;
    values[`${prefix}-age`] = row.age;
    values[`${prefix}-alive`] = row.deadOrAlive;
    values[`${prefix}-health`] = row.healthStatus;
  });
}

function writeHabitRows(rows: readonly TelemerHabitRow[], values: Record<string, string>): void {
  const section = MEDICAL_TELE_HABIT_ADDICTION_SECTION;
  const set = (label: string, value: string): void => {
    const index = section.fields.findIndex(([fieldLabel]) => fieldLabel === label);
    if (index >= 0) values[`${section.key}-${index}`] = value;
  };
  HABITS.forEach(({ habit, tele }) => {
    const row = rows.find((item) => item.habit === habit);
    if (!row) return;
    set(`${tele} - Indicator`, row.indicator);
    set(`${tele} - Quantity`, row.quantity);
    set(`${tele} - No. of Year`, row.years);
  });
}

/**
 * Save request of one member: sections 2-7 (Tele/Video MER, Measurements, Family History, Habit and
 * Addiction, Question Table, Disposition Details) of the screen state. Section 1 is read-only, so it is
 * not sent. Built with the same builder as the Medical screen.
 */
export function buildTelemerSaveRequest({
  applicationNumber,
  partyId,
  createdBy,
  fetched,
  data,
}: BuildTelemerSaveRequestOptions): MedicalSaveRequest {
  const fetchedSection = (template: MedicalSection): MedicalSection =>
    fetched?.sections.find((item) => item.key === template.key) ?? template;
  const values: Record<string, string> = {};

  writeTextFields(MEDICAL_TELE_MER_SECTION, TELE_DETAIL_KEYS, data, values);
  writeTextFields(MEDICAL_TELE_MEASUREMENT_SECTION, MEASUREMENT_KEYS, data, values);
  writeTextFields(MEDICAL_TELE_DISPOSITION_SECTION, DISPOSITION_KEYS, data, values);
  writeHabitRows(data.habits, values);

  const family = fetchedSection(MEDICAL_TELE_FAMILY_HISTORY_SECTION);
  writeFamilyRows(family.familyRows?.length ?? 0, data.familyHistory, values);

  const questionTable: MedicalSection = {
    ...fetchedSection(MEDICAL_TELE_QUESTION_TABLE_SECTION),
    questionnaire: data.questions,
  };
  data.questions.forEach((question) => {
    const prefix = `${questionTable.key}-q-${question.id}`;
    values[`${prefix}-response`] = question.response ?? "";
    values[`${prefix}-remarks`] = question.remarks ?? "";
  });

  return buildMedicalSaveRequest({
    applicationNumber,
    partyId,
    createdBy,
    sections: [
      fetchedSection(MEDICAL_TELE_MER_SECTION),
      fetchedSection(MEDICAL_TELE_MEASUREMENT_SECTION),
      family,
      fetchedSection(MEDICAL_TELE_HABIT_ADDICTION_SECTION),
      questionTable,
      fetchedSection(MEDICAL_TELE_DISPOSITION_SECTION),
    ],
    values,
  });
}
