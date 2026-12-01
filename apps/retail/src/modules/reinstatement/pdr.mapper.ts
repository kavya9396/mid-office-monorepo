import type {
  PdrAnswers,
  PdrAnswerOption,
  PdrDetails,
  PdrHabitRow,
  PdrHabitSection,
  PdrOtherProposalSection,
  PdrQuestion,
  PdrSaveRequest,
} from "./pdr.types";

type JsonRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const recordList = (value: unknown): JsonRecord[] =>
  Array.isArray(value) ? value.filter(isRecord) : [];

const str = (value: unknown): string =>
  typeof value === "string" ? value : typeof value === "number" ? String(value) : "";

const strOrNull = (value: unknown): string | null => {
  const text = str(value);
  return text.length > 0 ? text : null;
};

const orNull = (value: string): string | null => {
  const text = value.trim();
  return text.length > 0 ? text : null;
};

const QUESTION_TYPES = ["TEXT", "NUMBER", "SINGLESELECT"] as const;

function mapOption(raw: JsonRecord): PdrAnswerOption {
  return {
    key: str(raw.key),
    label: str(raw.label),
    subQuestionIds: Array.isArray(raw.subQuestionIds) ? raw.subQuestionIds.map(str) : [],
    remarkMandatory: raw.remarkMandatory === true,
  };
}

function mapQuestion(raw: JsonRecord): PdrQuestion {
  const type = QUESTION_TYPES.find((candidate) => candidate === raw.questionType) ?? null;
  return {
    id: str(raw.id),
    parentId: strOrNull(raw.parentId),
    parentOption: strOrNull(raw.parentOption),
    questionDesc: str(raw.questionDesc),
    questionDetails: strOrNull(raw.questionDetails),
    questionGroup: typeof raw.questionGroup === "number" ? raw.questionGroup : 0,
    mandatory: raw.mandatory === true,
    questionType: type,
    answerType: recordList(raw.answerType).map(mapOption),
    section: str(raw.section),
    remarksHint: strOrNull(raw.remarksHint),
    response: str(raw.response),
    remarks: str(raw.remarks),
    responseId: typeof raw.responseId === "number" ? raw.responseId : null,
  };
}

function mapHabits(raw: unknown): PdrHabitSection | null {
  if (!isRecord(raw)) return null;
  const rows: PdrHabitRow[] = recordList(raw.value).map((row) => ({
    habit: str(row.habit),
    habitId: typeof row.habitId === "number" ? row.habitId : null,
    indicator: str(row.indicator),
    consumedAs: str(row.consumedAs),
    consumedAsHint: str(row.consumedAsHint),
    quantity: str(row.quantity),
    year: str(row.year),
  }));
  return {
    id: str(raw.id),
    questionDesc: str(raw.questionDesc),
    columns: recordList(raw.columns).map((column) => str(column.label)),
    rows,
  };
}

function mapOtherProposals(raw: unknown): PdrOtherProposalSection | null {
  if (!isRecord(raw)) return null;
  const columns = recordList(raw.columns).map((column) => ({
    key: str(column.key),
    label: str(column.label),
  }));
  return {
    id: str(raw.id),
    questionDesc: str(raw.questionDesc),
    note: str(raw.note),
    columns,
    rows: recordList(raw.rows).map((row) =>
      Object.fromEntries(columns.map((column) => [column.key, str(row[column.key])])),
    ),
  };
}

/** Maps the `pdrDetails` entry of `membersDetails[].subSections[]`; `undefined` when the member has none. */
export function mapPdrDetails(subSections: unknown): PdrDetails | undefined {
  const entry = recordList(subSections).find((section) => section.name === "pdrDetails");
  const value = entry?.value;
  if (!isRecord(value)) return undefined;
  const declaration = isRecord(value.declaration) ? value.declaration : {};
  const table = isRecord(value.question_table) ? value.question_table : {};
  return {
    title: str(value.title),
    subtitle: str(value.subtitle),
    meta: recordList(value.meta).map((item) => ({ label: str(item.label), value: str(item.value) })),
    declarationTitle: str(declaration.title),
    declarationHint: str(declaration.hint),
    questions: recordList(table.questions).map(mapQuestion),
    habits: mapHabits(value.habit_and_addictions),
    otherProposals: mapOtherProposals(value.other_proposals),
  };
}

/** Initial answers: the stored response / remarks of every question. */
export function initialPdrAnswers(questions: readonly PdrQuestion[]): PdrAnswers {
  return Object.fromEntries(
    questions.map((question) => [question.id, { response: question.response, remarks: question.remarks }]),
  );
}

/**
 * Questions to show. A child is shown when its parent is shown and either `parentOption` is the parent's
 * response, or (no `parentOption`) the parent's response is Yes, the selected option lists the child in its
 * `subQuestionIds`, or the parent has no options (a heading row or a text / number question).
 */
export function getVisiblePdrQuestions(
  questions: readonly PdrQuestion[],
  responseOf: (questionId: string) => string,
): PdrQuestion[] {
  const byId = new Map(questions.map((question) => [question.id, question]));
  const cache = new Map<string, boolean>();

  const isVisible = (question: PdrQuestion): boolean => {
    const cached = cache.get(question.id);
    if (cached !== undefined) return cached;
    let result = true;
    if (question.parentId !== null) {
      const parent = byId.get(question.parentId);
      if (!parent || !isVisible(parent)) {
        result = false;
      } else if (question.parentOption !== null) {
        result = responseOf(parent.id) === question.parentOption;
      } else if (parent.answerType.length === 0) {
        result = true;
      } else {
        const response = responseOf(parent.id);
        result =
          ["Y", "YES"].includes(response.toUpperCase()) ||
          parent.answerType.some(
            (option) => option.key === response && option.subQuestionIds.includes(question.id),
          );
      }
    }
    cache.set(question.id, result);
    return result;
  };

  return questions.filter(isVisible);
}

/** Remarks are mandatory when the selected option has `remarkMandatory`. */
export function isRemarkMandatory(question: PdrQuestion, response: string): boolean {
  return question.answerType.some((option) => option.key === response && option.remarkMandatory);
}

/** Errors keyed by question id (`<id>` for the answer, `<id>:remarks` for the remarks); mandatory comes from the API. */
export function validatePdr(
  questions: readonly PdrQuestion[],
  answers: PdrAnswers,
): Record<string, string> {
  const responseOf = (id: string) => answers[id]?.response ?? "";
  const errors: Record<string, string> = {};
  getVisiblePdrQuestions(questions, responseOf).forEach((question) => {
    if (question.questionType === null) return;
    const answer = answers[question.id] ?? { response: "", remarks: "" };
    if (question.mandatory && answer.response.trim().length === 0) {
      errors[question.id] = "This field is required";
      return;
    }
    if (isRemarkMandatory(question, answer.response) && answer.remarks.trim().length === 0) {
      errors[`${question.id}:remarks`] = "Remarks are required";
    }
  });
  return errors;
}

/** Year (number of years) is sent as a number, as in the Medical habits. */
const toNumberOrNull = (value: string): number | null => {
  const parsed = Number(value.trim());
  return value.trim().length > 0 && Number.isFinite(parsed) ? parsed : null;
};

export interface BuildPdrSaveRequestArg {
  applicationNumber: string;
  partyId?: string;
  createdBy: string;
  roleType: string;
  questions: readonly PdrQuestion[];
  answers: PdrAnswers;
  habits: readonly PdrHabitRow[];
  otherProposals: readonly Record<string, string>[];
}

export function buildPdrSaveRequest(arg: BuildPdrSaveRequestArg): PdrSaveRequest {
  const responseOf = (id: string) => arg.answers[id]?.response ?? "";
  const visibleIds = new Set(getVisiblePdrQuestions(arg.questions, responseOf).map((question) => question.id));
  return {
    applicationNumber: arg.applicationNumber,
    ...(arg.partyId ? { partyId: arg.partyId } : {}),
    createdBy: arg.createdBy,
    roleType: arg.roleType,
    sections: {
      pdr: {
        question_table: {
          questions: arg.questions.map((question) => {
            // An answer to a question that is no longer shown (its parent answer changed) is cleared.
            const visible = visibleIds.has(question.id);
            const answer = arg.answers[question.id];
            return {
              id: question.id,
              parentId: question.parentId,
              section: question.section,
              responseId: question.responseId,
              response: visible && answer ? orNull(answer.response) : null,
              remarks: visible && answer ? orNull(answer.remarks) : null,
            };
          }),
        },
        habit_and_addictions: {
          value: arg.habits.map((row) => ({
            habit: row.habit,
            ...(row.habitId !== null ? { habitId: row.habitId } : { habitId: null }),
            indicator: orNull(row.indicator),
            consumedAs: orNull(row.consumedAs),
            quantity: orNull(row.quantity),
            year: toNumberOrNull(row.year),
          })),
        },
        other_proposals: {
          rows: arg.otherProposals.map((row) =>
            Object.fromEntries(Object.entries(row).map(([key, value]) => [key, orNull(value)])),
          ),
        },
      },
    },
  };
}
