/** One answer option of a PDR question (`question_table.questions[].answerType[]`). */
export interface PdrAnswerOption {
  key: string;
  label: string;
  /** Child question ids this option reveals. */
  subQuestionIds: string[];
  /** True makes the remarks mandatory when this option is selected. */
  remarkMandatory: boolean;
}

/** One row of `pdrDetails.value.question_table.questions[]` (same shape as the Tele-MER question table). */
export interface PdrQuestion {
  id: string;
  parentId: string | null;
  parentOption: string | null;
  questionDesc: string;
  questionDetails: string | null;
  questionGroup: number;
  /** From the API question master; the page hard-codes no mandatory rule. */
  mandatory: boolean;
  /** `null` = a heading row that only groups its children. */
  questionType: "TEXT" | "NUMBER" | "SINGLESELECT" | null;
  answerType: PdrAnswerOption[];
  section: string;
  /** Placeholder of the remarks box shown under a Yes / No question. */
  remarksHint: string | null;
  response: string;
  remarks: string;
  responseId: number | null;
}

/** One row of `habit_and_addictions.value[]` (Question 7). */
export interface PdrHabitRow {
  habit: string;
  habitId: number | null;
  /** "Y" | "N" | "" */
  indicator: string;
  consumedAs: string;
  consumedAsHint: string;
  quantity: string;
  year: string;
}

export interface PdrHabitSection {
  id: string;
  questionDesc: string;
  columns: string[];
  rows: PdrHabitRow[];
}

export interface PdrOtherProposalColumn {
  key: string;
  label: string;
}

/** Question 9: every cell is a string keyed by the column `key`. */
export interface PdrOtherProposalSection {
  id: string;
  questionDesc: string;
  note: string;
  columns: PdrOtherProposalColumn[];
  rows: Record<string, string>[];
}

/** `membersDetails[].subSections[name=pdrDetails].value`, mapped. */
export interface PdrDetails {
  title: string;
  subtitle: string;
  meta: { label: string; value: string }[];
  declarationTitle: string;
  declarationHint: string;
  questions: PdrQuestion[];
  habits: PdrHabitSection | null;
  otherProposals: PdrOtherProposalSection | null;
}

export interface PdrAnswer {
  response: string;
  remarks: string;
}

/** Answers keyed by question id. */
export type PdrAnswers = Record<string, PdrAnswer>;

/** Request of the PDR save API (placeholder shape, modelled on the Medical save; the real contract is not given yet). */
export interface PdrSaveRequest {
  applicationNumber: string;
  partyId?: string;
  createdBy: string;
  roleType: string;
  sections: {
    pdr: {
      question_table: {
        questions: {
          id: string;
          parentId: string | null;
          section: string;
          responseId: number | null;
          response: string | null;
          remarks: string | null;
        }[];
      };
      habit_and_addictions: {
        value: {
          habit: string;
          habitId: number | null;
          indicator: string | null;
          consumedAs: string | null;
          quantity: string | null;
          year: number | null;
        }[];
      };
      other_proposals: { rows: Record<string, string | null>[] };
    };
  };
}

export interface PdrSaveResult {
  message: string;
}
