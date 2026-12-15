import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  getDrsApplicationNo,
  getDrsMemberId,
  getDrsRoleType,
  getSessionUser,
  readApiErrorMessage,
  RegexPatterns,
} from "@insurance-poc/utils";
import Box from "@mui/material/Box";
import {
  CustomBox,
  CustomButton,
  CustomCheckbox,
  CustomLoader,
  CustomSnackbar,
  CustomTypography,
} from "@insurance-poc/ui";
import { fetchCuwDrs, type CuwDrsRecord } from "../../services/drsService";
import { useSaveRetailPdrMutation } from "../../services/drsApi";
import {
  buildPdrSaveRequest,
  getVisiblePdrQuestions,
  initialPdrAnswers,
  isRemarkMandatory,
  validatePdr,
} from "./pdr.mapper";
import type {
  PdrAnswers,
  PdrDetails,
  PdrHabitRow,
  PdrHabitSection,
  PdrOtherProposalSection,
  PdrQuestion,
} from "./pdr.types";

const REQUIRED_MESSAGE = "Please fill the mandatory fields.";

type PageState =
  | { kind: "loading" }
  | { kind: "missing-id" }
  | { kind: "not-found" }
  | { kind: "ready"; record: CuwDrsRecord; pdr: PdrDetails };

/* ------------------------------------------------------------------ */
/* Styles copied from `pdr-section.html` (brand orange -> primary.main)  */
/* ------------------------------------------------------------------ */

const FOCUS_SX = {
  "&:focus": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: "1px" },
} as const;

const FIELD_SX = {
  width: "100%",
  minHeight: 32,
  border: "1px solid #dfd5d0",
  borderRadius: "5px",
  p: "7px 8px",
  color: "#302a27",
  background: "#fffcfa",
  fontSize: "11px",
  fontFamily: "inherit",
  boxSizing: "border-box",
  "&::placeholder": { color: "#8b817c" },
  ...FOCUS_SX,
} as const;

const CHOICE_LABEL_SX = {
  display: "inline-flex",
  alignItems: "center",
  border: "1px solid #d8cbc4",
  borderRadius: "5px",
  p: "5px 7px",
  color: "#594d48",
  cursor: "pointer",
  background: "#fff",
  fontSize: 12,
} as const;

const RADIO_SX = {
  accentColor: (theme: { palette: { primary: { main: string } } }) => theme.palette.primary.main,
  verticalAlign: "-2px",
  m: "0 3px 0 0",
} as const;

const ERROR_SX = { color: "#9a2529", fontSize: 11, mt: "3px" } as const;

const TABLE_SX = {
  width: "100%",
  borderCollapse: "collapse",
  mt: "8px",
  fontSize: "11px",
  "& th": { background: "#fbefe7", color: "#783d26", fontWeight: 800 },
  "& th, & td": { border: "1px solid #eaded8", p: "7px", textAlign: "left" },
  "& td": { height: 30 },
  "& input[type='text']": {
    width: "100%",
    minWidth: "72px",
    border: 0,
    background: "transparent",
    p: "2px",
    font: "inherit",
    color: "#302a27",
    "&:focus": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: "-1px" },
  },
} as const;

const WIDE_TABLE_SX = {
  ...TABLE_SX,
  fontSize: "10px",
  tableLayout: "fixed",
  "& th, & td": { border: "1px solid #eaded8", p: "5px 4px", textAlign: "left", verticalAlign: "top" },
  "& th": { ...TABLE_SX["& th"], lineHeight: 1.25 },
  "& input[type='text']": { ...TABLE_SX["& input[type='text']"], minWidth: 0, fontSize: "10px" },
} as const;

/* ------------------------------------------------------------------ */
/* Question tree helpers                                                 */
/* ------------------------------------------------------------------ */

/** Splits a leading "a)" / "(i)" label off the text or derives it from the question ID. */
function splitLabel(desc: string, depth: number, id?: string): { label: string; text: string } {
  const match = (depth >= 2 ? RegexPatterns.romanLabel : RegexPatterns.letterLabel).exec(desc);
  if (match) return { label: match[1], text: desc.slice(match[0].length) };

  if (id) {
    if (id.includes("_")) {
      const roman = id.split("_")[1];
      if (roman) {
        return { label: depth >= 2 ? `(${roman})` : `${roman})`, text: desc };
      }
    }
    const letterMatch = RegexPatterns.questionIdLetter.exec(id);
    if (letterMatch) {
      return { label: `${letterMatch[1].toLowerCase()})`, text: desc };
    }
  }

  return { label: "", text: desc };
}

const parseOrder = (id: string): number => {
  const match = /\d+/.exec(id);
  return match ? Number.parseInt(match[0], 10) : 0;
};

const isInputType = (question: PdrQuestion) =>
  question.questionType === "TEXT" || question.questionType === "NUMBER";

interface QuestionContext {
  childrenOf: (id: string) => PdrQuestion[];
  answers: PdrAnswers;
  errors: Record<string, string>;
  setResponse: (id: string, value: string) => void;
  setRemarks: (id: string, value: string) => void;
}

/* ------------------------------------------------------------------ */
/* Controls                                                              */
/* ------------------------------------------------------------------ */

function Choice({ question, ctx }: Readonly<{ question: PdrQuestion; ctx: QuestionContext }>) {
  const response = ctx.answers[question.id]?.response ?? "";
  return (
    <Box
      role="radiogroup"
      aria-label={question.questionDesc}
      sx={{ display: "flex", gap: "7px", justifyContent: "flex-end", pt: "1px" }}
    >
      {question.answerType.map((option) => (
        <Box key={option.key} component="label" sx={CHOICE_LABEL_SX}>
          <Box
            component="input"
            type="radio"
            name={`pdr-${question.id}`}
            data-testid={`pdr-${question.id}-${option.key}`}
            checked={response === option.key}
            onChange={() => ctx.setResponse(question.id, option.key)}
            sx={RADIO_SX}
          />
          {option.label}
        </Box>
      ))}
    </Box>
  );
}

function InputField({
  question,
  ctx,
  sx,
}: Readonly<{ question: PdrQuestion; ctx: QuestionContext; sx?: Record<string, unknown> }>) {
  return (
    <Box>
      <Box
        component="input"
        type="text"
        inputMode={question.questionType === "NUMBER" ? "decimal" : undefined}
        placeholder={question.questionDesc}
        aria-label={question.questionDesc}
        data-testid={`pdr-${question.id}`}
        value={ctx.answers[question.id]?.response ?? ""}
        onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
          ctx.setResponse(question.id, event.target.value)
        }
        sx={{ ...FIELD_SX, ...sx }}
      />
      {ctx.errors[question.id] && <CustomTypography sx={ERROR_SX}>{ctx.errors[question.id]}</CustomTypography>}
    </Box>
  );
}

function RemarksField({
  question,
  ctx,
  wide = false,
}: Readonly<{ question: PdrQuestion; ctx: QuestionContext; wide?: boolean }>) {
  const errorKey = `${question.id}:remarks`;
  return (
    <Box sx={wide ? { gridColumn: { xs: "1", sm: "2 / 4" }, mt: "2px" } : { mt: "4px" }}>
      <Box
        component="textarea"
        placeholder={question.remarksHint ?? "Remarks"}
        aria-label={question.remarksHint ?? `Remarks for ${question.questionDesc}`}
        data-testid={`pdr-${question.id}-remarks`}
        value={ctx.answers[question.id]?.remarks ?? ""}
        onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) =>
          ctx.setRemarks(question.id, event.target.value)
        }
        sx={{ ...FIELD_SX, display: "block", minHeight: 52, resize: "vertical" }}
      />
      {ctx.errors[errorKey] && <CustomTypography sx={ERROR_SX}>{ctx.errors[errorKey]}</CustomTypography>}
    </Box>
  );
}

const MandatoryMark = ({ show }: Readonly<{ show: boolean }>) =>
  show ? (
    <Box component="span" sx={{ color: "#9a2529", ml: 0.25 }}>
      *
    </Box>
  ) : null;

/* ------------------------------------------------------------------ */
/* Health list (rows under a numbered question)                          */
/* ------------------------------------------------------------------ */

function HealthRow({
  question,
  depth,
  ctx,
}: Readonly<{ question: PdrQuestion; depth: number; ctx: QuestionContext }>) {
  const kids = ctx.childrenOf(question.id);
  const inlineKids = kids.filter(isInputType);
  const groupKids = kids.filter((kid) => !isInputType(kid));
  const { label, text } = splitLabel(question.questionDesc, depth, question.id);
  const response = ctx.answers[question.id]?.response ?? "";
  const hasChoice = question.questionType === "SINGLESELECT";
  return (
    <>
      <Box
        data-testid={`pdr-row-${question.id}`}
        sx={{
          display: "grid",
          gridTemplateColumns: `${depth >= 2 ? "38px" : "28px"} minmax(0, 1fr) 110px`,
          gap: "7px",
          alignItems: "start",
          py: "3px",
          fontSize: 12,
          lineHeight: 1.3,
        }}
      >
        <Box sx={{ fontWeight: 800 }}>{label}</Box>
        <Box>
          {text}
          <MandatoryMark show={question.mandatory} />
          {inlineKids.map((kid) => (
            <Box key={kid.id} component="span" sx={{ display: "inline-block", ml: 1, width: 110 }}>
              <InputField question={kid} ctx={ctx} sx={{ minHeight: 26 }} />
            </Box>
          ))}
          {ctx.errors[question.id] && <CustomTypography sx={ERROR_SX}>{ctx.errors[question.id]}</CustomTypography>}
          {isRemarkMandatory(question, response) && <RemarksField question={question} ctx={ctx} />}
        </Box>
        {hasChoice ? <Choice question={question} ctx={ctx} /> : <Box />}
      </Box>
      {groupKids.length > 0 && (
        <Box sx={{ pl: "20px" }}>
          {groupKids.map((kid) => (
            <HealthRow key={kid.id} question={kid} depth={depth + 1} ctx={ctx} />
          ))}
        </Box>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* One numbered question                                                 */
/* ------------------------------------------------------------------ */

const QUESTION_ROW_SX = {
  display: "grid",
  gridTemplateColumns: { xs: "25px 1fr", sm: "28px minmax(0, 1fr) 110px" },
  gap: "10px",
  alignItems: "start",
  p: "11px 3px",
  borderBottom: "1px solid #f0e8e2",
  "&:last-of-type": { borderBottom: 0 },
} as const;

const NUM_SX = { color: "#9a2529", fontWeight: 800, fontSize: 14, pt: "2px" } as const;
const TITLE_SX = { fontWeight: 700, lineHeight: 1.38 } as const;
const NOTE_SX = { color: "#756d69", fontSize: 12, lineHeight: 1.35, mt: "3px" } as const;

function NumberedQuestion({ question, ctx }: Readonly<{ question: PdrQuestion; ctx: QuestionContext }>) {
  const kids = ctx.childrenOf(question.id);
  const title = (
    <Box>
      <Box sx={TITLE_SX}>
        {question.questionDesc}
        <MandatoryMark show={question.mandatory} />
      </Box>
      {question.questionDetails && <Box sx={NOTE_SX}>{question.questionDetails}</Box>}
      {ctx.errors[question.id] && <CustomTypography sx={ERROR_SX}>{ctx.errors[question.id]}</CustomTypography>}
    </Box>
  );
  const orderNum = parseOrder(question.id);
  const num = <Box sx={NUM_SX}>{orderNum > 0 ? `${orderNum}.` : `${question.id}.`}</Box>;

  if (question.questionType === "SINGLESELECT") {
    return (
      <Box data-testid={`pdr-question-${question.id}`} sx={QUESTION_ROW_SX}>
        {num}
        {title}
        <Box sx={{ gridColumn: { xs: "2", sm: "auto" } }}>
          <Choice question={question} ctx={ctx} />
        </Box>
        <RemarksField question={question} ctx={ctx} wide />
      </Box>
    );
  }

  if (kids.length > 0 && kids.every(isInputType)) {
    const isQ1 = question.id === "q1" || question.id === "1";
    return (
      <Box data-testid={`pdr-question-${question.id}`} sx={QUESTION_ROW_SX}>
        {num}
        {title}
        <Box
          sx={{
            gridColumn: { xs: "2", sm: "2 / 4" },
            display: "grid",
            gridTemplateColumns: isQ1
              ? { xs: "1fr", sm: "repeat(2, minmax(0, 320px))" }
              : { xs: "1fr", sm: "repeat(3, minmax(0, 1fr))" },
            gap: "8px",
            mt: "2px",
          }}
        >
          {kids.map((kid) => (
            <InputField key={kid.id} question={kid} ctx={ctx} />
          ))}
        </Box>
      </Box>
    );
  }

  return (
    <Box data-testid={`pdr-question-${question.id}`} sx={QUESTION_ROW_SX}>
      {num}
      <Box sx={{ gridColumn: { xs: "2", sm: "2 / 4" }, minWidth: 0 }}>
        {title}
        <Box sx={{ mt: "7px" }}>
          {kids.map((kid) => (
            <HealthRow key={kid.id} question={kid} depth={1} ctx={ctx} />
          ))}
        </Box>
      </Box>
    </Box>
  );
}

/* ------------------------------------------------------------------ */
/* Question 7 (habits) and 9 (other proposals) tables                    */
/* ------------------------------------------------------------------ */

function HabitsQuestion({
  section,
  rows,
  onChange,
}: Readonly<{
  section: PdrHabitSection;
  rows: PdrHabitRow[];
  onChange: (index: number, patch: Partial<PdrHabitRow>) => void;
}>) {
  const textCell = (index: number, field: "consumedAs" | "quantity" | "year", label: string, placeholder?: string) => (
    <Box
      component="input"
      type="text"
      aria-label={label}
      placeholder={placeholder}
      value={rows[index][field]}
      onChange={(event: React.ChangeEvent<HTMLInputElement>) => onChange(index, { [field]: event.target.value })}
    />
  );
  return (
    <Box data-testid="pdr-question-habits" sx={QUESTION_ROW_SX}>
      <Box sx={NUM_SX}>{section.id}.</Box>
      <Box sx={{ gridColumn: { xs: "2", sm: "2 / 4" }, minWidth: 0 }}>
        <Box sx={TITLE_SX}>{section.questionDesc}</Box>
        <Box component="table" sx={TABLE_SX}>
          <thead>
            <tr>
              {section.columns.map((column) => (
                <th key={column}>{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.habit}>
                <td>{row.habit}</td>
                <td>
                  <CustomCheckbox
                    slotProps={{ input: { "aria-label": `${row.habit} Yes` } }}
                    checked={row.indicator === "Y"}
                    onChange={() => onChange(index, { indicator: row.indicator === "Y" ? "" : "Y" })}
                  />
                </td>
                <td>
                  <CustomCheckbox
                    slotProps={{ input: { "aria-label": `${row.habit} No` } }}
                    checked={row.indicator === "N"}
                    onChange={() => onChange(index, { indicator: row.indicator === "N" ? "" : "N" })}
                  />
                </td>
                <td>{textCell(index, "consumedAs", `${row.habit} Consumed as`, row.consumedAsHint || undefined)}</td>
                <td>{textCell(index, "quantity", `${row.habit} Quantity`)}</td>
                <td>{textCell(index, "year", `${row.habit} Years`)}</td>
              </tr>
            ))}
          </tbody>
        </Box>
      </Box>
    </Box>
  );
}

const YES_NO = [
  { key: "YES", label: "Yes" },
  { key: "NO", label: "No" },
] as const;

let otherProposalRowKeySeed = 0;
const nextOtherProposalRowKey = () => `other-proposal-${++otherProposalRowKeySeed}`;

function OtherProposalsQuestion({
  section,
  rows,
  onChange,
}: Readonly<{
  section: PdrOtherProposalSection;
  rows: Record<string, string>[];
  onChange: (index: number, key: string, value: string) => void;
}>) {
  // The rows carry no id and are only edited in place, so each row gets a generated key that stays the same while it is edited.
  const rowCount = rows.length;
  const rowKeys = useMemo(
    () => Array.from({ length: rowCount }, () => nextOtherProposalRowKey()),
    [rowCount],
  );
  return (
    <Box data-testid="pdr-question-other-proposals" sx={QUESTION_ROW_SX}>
      <Box sx={NUM_SX}>{section.id}.</Box>
      <Box sx={{ gridColumn: { xs: "2", sm: "2 / 4" }, minWidth: 0, overflowX: "auto" }}>
        <Box sx={TITLE_SX}>{section.questionDesc}</Box>
        <Box component="table" sx={WIDE_TABLE_SX}>
          <thead>
            <tr>
              {section.columns.map((column) => {
                if (column.key === "medicalPolicy") {
                  return (
                    <th key={column.key}>
                      Medical Policy<br /><Box component="small" sx={{ fontWeight: 400, fontSize: "9px" }}>Yes / No</Box>
                    </th>
                  );
                }
                if (column.key === "inForceOrLapsed") {
                  return (
                    <th key={column.key}>
                      In Force/ Lapsed<br />(Mention year of Lapse/ Revival Applied For)
                    </th>
                  );
                }
                return <th key={column.key}>{column.label}</th>;
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={rowKeys[index]}>
                {section.columns.map((column) =>
                  column.key === "medicalPolicy" ? (
                    <td key={column.key}>
                      <Box sx={{ display: "flex", gap: "3px" }}>
                        {YES_NO.map((option) => {
                          const val = (row[column.key] ?? "").toUpperCase();
                          const isChecked = val === option.key || (option.key === "YES" && val === "Y") || (option.key === "NO" && val === "N");
                          return (
                            <Box
                              key={option.key}
                              component="label"
                              sx={{ display: "flex", gap: "2px", alignItems: "center", whiteSpace: "nowrap", fontSize: 10, cursor: "pointer" }}
                            >
                              <Box
                                component="input"
                                type="radio"
                                name={`pdr-other-medical-${index}`}
                                checked={isChecked}
                                onChange={() => onChange(index, column.key, option.key)}
                                sx={RADIO_SX}
                              />
                              {option.label}
                            </Box>
                          );
                        })}
                      </Box>
                    </td>
                  ) : (
                    <td key={column.key}>
                      <Box
                        component="input"
                        type="text"
                        aria-label={`${column.label} ${index + 1}`}
                        value={row[column.key] ?? ""}
                        onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                          onChange(index, column.key, event.target.value)
                        }
                      />
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </Box>
        {section.note && <Box sx={NOTE_SX}>{section.note}</Box>}
      </Box>
    </Box>
  );
}

/* ------------------------------------------------------------------ */
/* Form                                                                  */
/* ------------------------------------------------------------------ */

type TopItem =
  | { kind: "question"; order: number; question: PdrQuestion }
  | { kind: "habits"; order: number }
  | { kind: "other"; order: number };

function PdrForm({ record, pdr }: Readonly<{ record: CuwDrsRecord; pdr: PdrDetails }>) {
  const navigate = useNavigate();
  const [savePdr, savePdrState] = useSaveRetailPdrMutation();
  const [answers, setAnswers] = useState<PdrAnswers>(() => initialPdrAnswers(pdr.questions));
  const [habits, setHabits] = useState<PdrHabitRow[]>(() => pdr.habits?.rows ?? []);
  const [otherProposals, setOtherProposals] = useState<Record<string, string>[]>(
    () => pdr.otherProposals?.rows ?? [],
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: "success" | "error" }>({
    open: false,
    message: "",
    severity: "success",
  });

  const notify = (message: string, severity: "success" | "error") =>
    setSnackbar({ open: true, message, severity });

  const responseOf = (id: string) => answers[id]?.response ?? "";
  const visible = getVisiblePdrQuestions(pdr.questions, responseOf);
  const ctx: QuestionContext = {
    childrenOf: (id) => visible.filter((question) => question.parentId === id),
    answers,
    errors,
    setResponse: (id, value) => {
      setAnswers((prev) => ({ ...prev, [id]: { response: value, remarks: prev[id]?.remarks ?? "" } }));
      setErrors((prev) => {
        if (!(id in prev)) return prev;
        const { [id]: _removed, ...rest } = prev;
        return rest;
      });
    },
    setRemarks: (id, value) => {
      setAnswers((prev) => ({ ...prev, [id]: { response: prev[id]?.response ?? "", remarks: value } }));
      setErrors((prev) => {
        const key = `${id}:remarks`;
        if (!(key in prev)) return prev;
        const { [key]: _removed, ...rest } = prev;
        return rest;
      });
    },
  };

  const items: TopItem[] = [
    ...visible
      .filter((question) => question.parentId === null)
      .map((question): TopItem => ({ kind: "question", order: parseOrder(question.id), question })),
    ...(pdr.habits ? [{ kind: "habits", order: parseOrder(pdr.habits.id) } as const] : []),
    ...(pdr.otherProposals ? [{ kind: "other", order: parseOrder(pdr.otherProposals.id) } as const] : []),
  ].sort((a, b) => a.order - b.order);

  const handleSave = async () => {
    const found = validatePdr(pdr.questions, answers);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      notify(REQUIRED_MESSAGE, "error");
      return;
    }
    try {
      const result = await savePdr(
        buildPdrSaveRequest({
          applicationNumber: record.applicationNo,
          partyId: record.partyId || undefined,
          createdBy: getSessionUser()?.username ?? "",
          roleType: getDrsRoleType(),
          questions: pdr.questions,
          answers,
          habits,
          otherProposals,
        }),
      ).unwrap();
      notify(result.message, "success");
    } catch (reason: unknown) {
      notify(readApiErrorMessage(reason) || "Unable to save the PDR.", "error");
    }
  };

  return (
    <CustomBox
      data-testid="reinstatement-pdr-main"
      sx={{ maxWidth: 1360, mx: "auto", mt: "22px", mb: "40px", px: "20px", color: "#302a27", fontSize: 13 }}
    >
      {savePdrState.isLoading && <CustomLoader message="Saving PDR" fullScreen />}

      <CustomBox sx={{ mb: "14px" }}>
        <CustomTypography component="h1" sx={{ m: 0, color: "#8d232a", fontSize: 21, fontWeight: 700 }}>
          {pdr.title}
        </CustomTypography>
        <CustomBox sx={{ color: "#756d69", mt: "4px" }}>{pdr.subtitle}</CustomBox>
      </CustomBox>

      <CustomBox
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "repeat(2, 1fr)", md: "repeat(4, minmax(160px, 1fr))" },
          gap: "10px",
          p: "13px 15px",
          border: "1px solid #ead8ce",
          borderRadius: "8px",
          background: "#fff",
          mb: "14px",
        }}
      >
        {pdr.meta.map((item) => (
          <CustomBox key={item.label} sx={{ color: "#756d69", fontSize: 11 }}>
            {item.label}
            <CustomBox component="b" sx={{ display: "block", color: "#302a27", mt: "3px", fontSize: 13 }}>
              {item.value}
            </CustomBox>
          </CustomBox>
        ))}
      </CustomBox>

      <CustomBox
        component="section"
        sx={{
          border: "1px solid #ead8ce",
          borderRadius: "9px",
          overflow: "hidden",
          background: "#fff",
          boxShadow: "0 2px 7px rgba(104,58,37,.07)",
        }}
      >
        <CustomBox
          sx={{ p: "12px 16px", color: "#fff", bgcolor: "primary.main", fontSize: 15, fontWeight: 800 }}
        >
          {pdr.declarationTitle}
        </CustomBox>
        <CustomBox
          sx={{
            p: "9px 16px",
            background: "#fff4e9",
            color: "#7b4e31",
            borderBottom: "1px solid #f0d9c5",
            fontSize: 12,
          }}
        >
          {pdr.declarationHint}
        </CustomBox>
        <CustomBox sx={{ p: "7px 14px 14px" }}>
          {items.map((item) => {
            if (item.kind === "habits" && pdr.habits) {
              return (
                <HabitsQuestion
                  key="habits"
                  section={pdr.habits}
                  rows={habits}
                  onChange={(index, patch) =>
                    setHabits((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)))
                  }
                />
              );
            }
            if (item.kind === "other" && pdr.otherProposals) {
              return (
                <OtherProposalsQuestion
                  key="other"
                  section={pdr.otherProposals}
                  rows={otherProposals}
                  onChange={(index, key, value) =>
                    setOtherProposals((prev) =>
                      prev.map((row, i) => (i === index ? { ...row, [key]: value } : row)),
                    )
                  }
                />
              );
            }
            return item.kind === "question" ? (
              <NumberedQuestion key={item.question.id} question={item.question} ctx={ctx} />
            ) : null;
          })}
        </CustomBox>
      </CustomBox>

      <CustomBox sx={{ display: "flex", justifyContent: "flex-end", gap: "9px", mt: "14px" }}>
        <CustomButton
          variant="outlined"
          data-testid="pdr-cancel"
          onClick={() => navigate(-1)}
          sx={{
            border: "1px solid #9e7e6e",
            color: "#7d5140",
            background: "#fff",
            borderRadius: "6px",
            p: "8px 16px",
            fontWeight: 700,
            "&:hover": { color: "#7d5140", background: "#fff" },
          }}
        >
          Cancel
        </CustomButton>
        <CustomButton
          data-testid="pdr-save"
          disabled={savePdrState.isLoading}
          onClick={() => void handleSave()}
          sx={{ border: "1px solid #c94312", borderRadius: "6px", p: "8px 16px", fontWeight: 700 }}
        >
          Save PDR
        </CustomButton>
      </CustomBox>

      <CustomSnackbar
        open={snackbar.open}
        message={snackbar.message}
        severity={snackbar.severity}
        onClose={() => setSnackbar((prev) => ({ ...prev, open: false }))}
        autoHideDuration={2000}
      />
    </CustomBox>
  );
}

/**
 * Retail SUW Reinstatement PDR (Personal Health Declaration) page, opened from the PDR Section quick link.
 * The questionnaire comes from the DRS `pdrDetails` sub-section (Tele-MER `question_table` shape); which
 * questions are mandatory comes from each question's `mandatory` / `remarkMandatory`, not from this page.
 */
export function ReinstatementPdrPage() {
  const [searchParams] = useSearchParams();
  const applicationNo = searchParams.get("applicationNo")?.trim() || getDrsApplicationNo() || "";
  const memberId = getDrsMemberId();
  const roleType = getDrsRoleType();
  const [page, setPage] = useState<PageState>(
    applicationNo ? { kind: "loading" } : { kind: "missing-id" },
  );

  useEffect(() => {
    if (!applicationNo) {
      setPage({ kind: "missing-id" });
      return;
    }
    let active = true;
    setPage({ kind: "loading" });
    void fetchCuwDrs(applicationNo, memberId, roleType).then((record) => {
      if (!active) return;
      setPage(record?.pdr ? { kind: "ready", record, pdr: record.pdr } : { kind: "not-found" });
    });
    return () => {
      active = false;
    };
  }, [applicationNo, memberId, roleType]);

  if (page.kind === "ready") return <PdrForm record={page.record} pdr={page.pdr} />;
  if (page.kind === "loading") return <CustomLoader message="Loading PDR" />;
  return (
    <CustomBox sx={{ p: 3 }}>
      <CustomTypography sx={{ fontSize: 14, color: "#302a27" }}>
        {page.kind === "missing-id" ? "Application number is missing." : "PDR details not found."}
      </CustomTypography>
    </CustomBox>
  );
}

export default ReinstatementPdrPage;
