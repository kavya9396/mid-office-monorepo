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

/** `answer` of a Yes / No question ("yes", "Y", "No" ...) as the option key `YES` / `NO`; anything else stays as is. */
const choiceOf = (value: unknown): string => {
  const text = str(value).trim().toUpperCase();
  if (text === "Y") return "YES";
  if (text === "N") return "NO";
  return text;
};

/** Remarks of a question: `details`, else the `remark` / `remarks` / `details` entry of its `extra`. */
const remarksOf = (question: JsonRecord): string => {
  const extra = isRecord(question.extra) ? question.extra : {};
  return str(question.details) || str(extra.remark) || str(extra.remarks) || str(extra.details);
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

function mapQuestionsFromGroups(groups: JsonRecord): PdrQuestion[] {
  const result: PdrQuestion[] = [];
  const groupKeys = ["medical", "other", "finance"];

  let hasQ3Parent = false;
  let hasQ5Parent = false;

  for (const groupKey of groupKeys) {
    const group = isRecord(groups[groupKey]) ? (groups[groupKey] as JsonRecord) : null;
    if (!group) continue;
    const questions = recordList(group.questions);

    for (const q of questions) {
      const code = str(q.code);
      const answerShape = str(q.answerShape);
      if (answerShape === "SUBSTANCE_ROW" || answerShape === "PROPOSAL_GRID" || code.startsWith("q7") || code === "q9") {
        continue;
      }

      const extra = isRecord(q.extra) ? (q.extra as JsonRecord) : {};

      // 1. MEASURE (e.g. q1 Height and weight)
      if (answerShape === "MEASURE" || code === "q1" || code === "1") {
        result.push({
          id: code,
          parentId: null,
          parentOption: null,
          questionDesc: str(q.label) || "Height and weight of the Life Assured",
          questionDetails: null,
          questionGroup: 0,
          mandatory: q.mandatory === true,
          questionType: null,
          answerType: [],
          section: "PDR",
          remarksHint: null,
          response: "",
          remarks: "",
          responseId: null,
        });

        const heightVal = str(extra.heightCm || extra.height || q.answer);
        const weightVal = str(extra.weightKg || extra.weight || q.details);

        result.push({
          id: `${code}_height`,
          parentId: code,
          parentOption: null,
          questionDesc: "Height (cms)",
          questionDetails: null,
          questionGroup: 0,
          mandatory: q.mandatory === true,
          questionType: "TEXT",
          answerType: [],
          section: "PDR",
          remarksHint: null,
          response: heightVal,
          remarks: "",
          responseId: null,
        });

        result.push({
          id: `${code}_weight`,
          parentId: code,
          parentOption: null,
          questionDesc: "Weight (kgs)",
          questionDetails: null,
          questionGroup: 0,
          mandatory: q.mandatory === true,
          questionType: "TEXT",
          answerType: [],
          section: "PDR",
          remarksHint: null,
          response: weightVal,
          remarks: "",
          responseId: null,
        });
        continue;
      }

      // 2. DETAIL_FIELDS (e.g. q6 Details for Yes answers)
      if (answerShape === "DETAIL_FIELDS" || code === "q6" || code === "6") {
        result.push({
          id: code,
          parentId: null,
          parentOption: null,
          questionDesc: str(q.label) || "Details for Yes answers to Questions 3 and 5",
          questionDetails: null,
          questionGroup: 0,
          mandatory: q.mandatory === true,
          questionType: null,
          answerType: [],
          section: "PDR",
          remarksHint: null,
          response: "",
          remarks: "",
          responseId: null,
        });

        const detailFieldDefs = [
          { key: "natureOfAilmentOrTest", label: "Nature of ailment / test" },
          { key: "dateOfDiagnosisOrTest", label: "Date of diagnosis / test" },
          { key: "treatmentOrFindings", label: "Treatment / findings" },
          { key: "doctorOrHospital", label: "Doctor / hospital" },
          { key: "leavePeriodAndDates", label: "Leave period & dates" },
          { key: "reasonForLeave", label: "Reason for leave" },
        ];

        for (const def of detailFieldDefs) {
          result.push({
            id: `${code}_${def.key}`,
            parentId: code,
            parentOption: null,
            questionDesc: def.label,
            questionDetails: null,
            questionGroup: 0,
            mandatory: false,
            questionType: "TEXT",
            answerType: [],
            section: "PDR",
            remarksHint: null,
            response: str(extra[def.key]),
            remarks: "",
            responseId: null,
          });
        }
        continue;
      }

      // 3. Question 3 items (3a..3g)
      if (code.startsWith("3")) {
        if (!hasQ3Parent) {
          hasQ3Parent = true;
          result.push({
            id: "3",
            parentId: null,
            parentOption: null,
            questionDesc: "Health Questions",
            questionDetails: null,
            questionGroup: 0,
            mandatory: false,
            questionType: null,
            answerType: [],
            section: "PDR",
            remarksHint: null,
            response: "",
            remarks: "",
            responseId: null,
          });
        }

        const isNestedParent = answerShape === "NESTED_PARENT";
        result.push({
          id: code,
          parentId: "3",
          parentOption: null,
          questionDesc: str(q.label),
          questionDetails: null,
          questionGroup: 0,
          mandatory: q.mandatory === true,
          questionType: isNestedParent ? null : "SINGLESELECT",
          answerType: isNestedParent
            ? []
            : [
                { key: "YES", label: "Yes", subQuestionIds: [], remarkMandatory: false },
                { key: "NO", label: "No", subQuestionIds: [], remarkMandatory: false },
              ],
          section: "PDR",
          remarksHint: null,
          response: choiceOf(q.answer),
          remarks: remarksOf(q),
          responseId: null,
        });

        if (isNestedParent && Array.isArray(q.children)) {
          for (const child of recordList(q.children)) {
            const childCode = str(child.code);
            result.push({
              id: childCode,
              parentId: code,
              parentOption: null,
              questionDesc: str(child.label),
              questionDetails: null,
              questionGroup: 0,
              mandatory: child.mandatory === true,
              questionType: "SINGLESELECT",
              answerType: [
                { key: "YES", label: "Yes", subQuestionIds: [], remarkMandatory: false },
                { key: "NO", label: "No", subQuestionIds: [], remarkMandatory: false },
              ],
              section: "PDR",
              remarksHint: null,
              response: choiceOf(child.answer),
              remarks: remarksOf(child),
              responseId: null,
            });
          }
        }
        continue;
      }

      // 4. Question 5 items (5a, 5b_i, 5b_ii, 5c)
      if (code.startsWith("5")) {
        if (!hasQ5Parent) {
          hasQ5Parent = true;
          result.push({
            id: "5",
            parentId: null,
            parentOption: null,
            questionDesc: "Following Questions need to be answered if the Life Assured (“you”) is a Female:",
            questionDetails: null,
            questionGroup: 0,
            mandatory: false,
            questionType: null,
            answerType: [],
            section: "PDR",
            remarksHint: null,
            response: "",
            remarks: "",
            responseId: null,
          });
        }

        if (code === "5b_i") {
          result.push({
            id: "5b1",
            parentId: "5",
            parentOption: null,
            questionDesc: "i) Are you pregnant at present? If Yes, duration in weeks",
            questionDetails: null,
            questionGroup: 0,
            mandatory: q.mandatory === true,
            questionType: "SINGLESELECT",
            answerType: [
              { key: "YES", label: "Yes", subQuestionIds: [], remarkMandatory: false },
              { key: "NO", label: "No", subQuestionIds: [], remarkMandatory: false },
            ],
            section: "PDR",
            remarksHint: null,
            response: choiceOf(q.answer),
            remarks: remarksOf(q),
            responseId: null,
          });

          result.push({
            id: "5b1_weeks",
            parentId: "5b1",
            parentOption: null,
            questionDesc: "Weeks",
            questionDetails: null,
            questionGroup: 0,
            mandatory: false,
            questionType: "TEXT",
            answerType: [],
            section: "PDR",
            remarksHint: null,
            response: str(extra.pregnancyWeeks),
            remarks: "",
            responseId: null,
          });
          continue;
        }

        if (code === "5b_ii") {
          result.push({
            id: "5b2",
            parentId: "5",
            parentOption: null,
            questionDesc: "ii) Any complications, miscarriage, medical Termination of Pregnancy or Caesarian, if applicable",
            questionDetails: null,
            questionGroup: 0,
            mandatory: q.mandatory === true,
            questionType: "SINGLESELECT",
            answerType: [
              { key: "YES", label: "Yes", subQuestionIds: [], remarkMandatory: false },
              { key: "NO", label: "No", subQuestionIds: [], remarkMandatory: false },
            ],
            section: "PDR",
            remarksHint: null,
            response: choiceOf(q.answer),
            remarks: remarksOf(q),
            responseId: null,
          });
          continue;
        }

        const isNestedParent = answerShape === "NESTED_PARENT";
        result.push({
          id: code,
          parentId: "5",
          parentOption: null,
          questionDesc: str(q.label),
          questionDetails: null,
          questionGroup: 0,
          mandatory: q.mandatory === true,
          questionType: isNestedParent ? null : "SINGLESELECT",
          answerType: isNestedParent
            ? []
            : [
                { key: "YES", label: "Yes", subQuestionIds: [], remarkMandatory: false },
                { key: "NO", label: "No", subQuestionIds: [], remarkMandatory: false },
              ],
          section: "PDR",
          remarksHint: null,
          response: choiceOf(q.answer),
          remarks: remarksOf(q),
          responseId: null,
        });

        if (isNestedParent && Array.isArray(q.children)) {
          for (const child of recordList(q.children)) {
            const childCode = str(child.code);
            result.push({
              id: childCode,
              parentId: code,
              parentOption: null,
              questionDesc: str(child.label),
              questionDetails: null,
              questionGroup: 0,
              mandatory: child.mandatory === true,
              questionType: "SINGLESELECT",
              answerType: [
                { key: "YES", label: "Yes", subQuestionIds: [], remarkMandatory: false },
                { key: "NO", label: "No", subQuestionIds: [], remarkMandatory: false },
              ],
              section: "PDR",
              remarksHint: null,
              response: choiceOf(child.answer),
              remarks: remarksOf(child),
              responseId: null,
            });
          }
        }
        continue;
      }

      // Default question (e.g. q2, q4, q8)
      let defaultRemarksHint: string | null = null;
      let defaultDetails: string | null = null;
      if (code === "q2" || code === "2") {
        defaultDetails = defaultDetails || "If No, provide details.";
        defaultRemarksHint = defaultRemarksHint || "Health details / remarks";
      } else if (code === "q4" || code === "4") {
        defaultRemarksHint = defaultRemarksHint || "Details, if Yes";
      } else if (code === "q8" || code === "8") {
        defaultDetails = defaultDetails || "Include any occupation or avocation associated with a specific hazard or risk.";
        defaultRemarksHint = defaultRemarksHint || "Change and hazard / risk details";
      }

      result.push({
        id: code,
        parentId: null,
        parentOption: null,
        questionDesc: str(q.label),
        questionDetails: defaultDetails,
        questionGroup: 0,
        mandatory: q.mandatory === true,
        questionType: "SINGLESELECT",
        answerType: [
          { key: "YES", label: "Yes", subQuestionIds: [], remarkMandatory: false },
          { key: "NO", label: "No", subQuestionIds: [], remarkMandatory: false },
        ],
        section: "PDR",
        remarksHint: defaultRemarksHint,
        response: choiceOf(q.answer),
        remarks: remarksOf(q),
        responseId: null,
      });
    }
  }

  return result;
}

function mapHabitsFromGroups(groups: JsonRecord): PdrHabitSection | null {
  const medical = isRecord(groups.medical) ? (groups.medical as JsonRecord) : null;
  if (!medical) return null;
  const questions = recordList(medical.questions).filter(
    (q) => str(q.answerShape) === "SUBSTANCE_ROW" || str(q.code).startsWith("q7"),
  );
  if (questions.length === 0) return null;

  return {
    id: "7",
    questionDesc: "Does the Life Assured consume / has consumed any of the following?",
    columns: ["Substance Consumed", "YES", "NO", "Consumed as", "Quantity / Day", "For No. of Years"],
    rows: questions.map((q) => {
      const extra = isRecord(q.extra) ? (q.extra as JsonRecord) : {};
      const habitName = str(extra.substance) || str(q.label);
      const isTobacco = habitName.toLowerCase().includes("tobacco");
      const isAlcohol = habitName.toLowerCase().includes("alcohol");
      const hint = isTobacco ? "Cigar/Cigarette/Beedi/Gutkha" : isAlcohol ? "Beer/Wine/Hard Liquor" : "";

      return {
        habit: habitName,
        habitId: null,
        indicator: str(extra.consumed) || (choiceOf(q.answer) === "YES" ? "Y" : choiceOf(q.answer) === "NO" ? "N" : ""),
        consumedAs: str(extra.consumedAs),
        consumedAsHint: str(extra.consumedAsHint) || hint,
        quantity: str(extra.quantityPerDay),
        year: str(extra.years),
      };
    }),
  };
}

function mapOtherProposalsFromGroups(groups: JsonRecord): PdrOtherProposalSection | null {
  const finance = isRecord(groups.finance) ? (groups.finance as JsonRecord) : null;
  if (!finance) return null;
  const q9 = recordList(finance.questions).find(
    (q) => str(q.code) === "q9" || str(q.answerShape) === "PROPOSAL_GRID",
  );
  if (!q9 || !isRecord(q9.extra)) return null;

  const rawRows = Array.isArray(q9.extra.rows) ? recordList(q9.extra.rows) : [];
  const columns = [
    { key: "policyOrProposalNo", label: "Policy or Proposal No." },
    { key: "companyName", label: "Company Name" },
    { key: "yearOfIssueOrApplication", label: "Year of Issue/ application" },
    { key: "medicalPolicy", label: "Medical Policy (Yes/No)" },
    { key: "annualPremium", label: "Annual Premium (₹)" },
    { key: "basicSumAssured", label: "Basic Sum Assured (₹)" },
    { key: "basicPlanDecision", label: "Basic Plan - decision" },
    { key: "ridersAndDecision", label: "Riders and decision" },
    { key: "inForceOrLapsed", label: "In Force/ Lapsed" },
  ];

  return {
    id: "9",
    questionDesc: str(q9.label),
    note: "* Please attach a separate sheet in case the space is inadequate",
    columns,
    rows: rawRows.map((row) =>
      Object.fromEntries(columns.map((column) => [column.key, str(row[column.key])])),
    ),
  };
}

/** Maps the `pdrDetails` or `pdrSection` entry of `membersDetails[].subSections[]`; `undefined` when the member has none. */
export function mapPdrDetails(subSections: unknown): PdrDetails | undefined {
  const entry = recordList(subSections).find(
    (section) => section.name === "pdrDetails" || section.name === "pdrSection",
  );
  const value = entry?.value;
  if (!isRecord(value)) return undefined;

  const declaration = isRecord(value.declaration) ? value.declaration : {};
  const table = isRecord(value.question_table) ? value.question_table : {};
  const hasTableQuestions = Array.isArray(table.questions) && table.questions.length > 0;
  const groups = isRecord(value.groups) ? value.groups : null;

  const meta = Array.isArray(value.meta)
    ? recordList(value.meta).map((item) => ({ label: str(item.label), value: str(item.value) }))
    : [
        { label: "Application No.", value: str(value.applicationNo) },
        { label: "Policy No.", value: str(value.policyNo) },
        { label: "Life Assured", value: str(value.lifeAssuredName) },
        { label: "Declaration Date", value: str(value.declarationDate) },
      ].filter((item) => item.label.length > 0);

  const questions = hasTableQuestions
    ? recordList(table.questions).map(mapQuestion)
    : groups
      ? mapQuestionsFromGroups(groups)
      : [];

  const habits = value.habit_and_addictions
    ? mapHabits(value.habit_and_addictions)
    : groups
      ? mapHabitsFromGroups(groups)
      : null;

  const otherProposals = value.other_proposals
    ? mapOtherProposals(value.other_proposals)
    : groups
      ? mapOtherProposalsFromGroups(groups)
      : null;

  return {
    title: str(value.title) || "PDR Section",
    subtitle: str(value.subtitle) || "Personal Health Declaration - Please provide the following information",
    meta,
    declarationTitle: str(declaration.title) || "Personal Health Declaration",
    declarationHint:
      str(declaration.hint) ||
      "Answer all questions for the Life Assured. Provide details wherever the response is Yes.",
    questions,
    habits,
    otherProposals,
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
