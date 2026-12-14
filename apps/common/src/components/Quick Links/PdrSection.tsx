import { useState, type ChangeEvent } from "react";
import { Box, Typography } from "@mui/material";
import {
  colors,
  CustomButton,
  CustomDialog,
  CustomSnackbar,
} from "@insurance-poc/ui";

/* -------------------------------------------------------------------------- */
/* Types & Interfaces                                                         */
/* -------------------------------------------------------------------------- */

export interface PdrMetaItem {
  label: string;
  value: string;
}

export interface PdrQuestionItem {
  code: string;
  label: string;
  note?: string;
  type?: string;
  answerShape?: string;
  femaleOnly?: boolean;
  answer?: string;
  details?: string;
  children?: PdrQuestionItem[];
}

export interface PdrHabitItem {
  substance: string;
  consumed: string;
  consumedAs: string;
  quantityPerDay: string;
  years: string;
}

export interface PdrOtherProposalItem {
  policyOrProposalNo: string;
  companyName: string;
  yearOfIssueOrApplication: string;
  medicalPolicy: string;
  annualPremium: string;
  basicSumAssured: string;
  basicPlanDecision: string;
  ridersAndDecision: string;
  inForceOrLapsed: string;
}

export interface PdrSectionData {
  title?: string;
  subtitle?: string;
  applicationNo?: string;
  policyNo?: string;
  lifeAssuredName?: string;
  declarationDate?: string;
  meta?: PdrMetaItem[];
  declarationTitle?: string;
  declarationHint?: string;
  questions?: PdrQuestionItem[];
  habits?: PdrHabitItem[];
  otherProposals?: PdrOtherProposalItem[];
  q1Height?: string;
  q1Weight?: string;
  groups?: unknown;
}

function extractPdrInitialValues(data: PdrSectionData) {
  let height = "";
  let weight = "";
  let q2Ans = "";
  let q2Det = "";
  const q3Ans: Record<string, string> = {};
  let q4Ans = "";
  let q4Det = "";
  const q5Ans: Record<string, string> = {};
  let q5Weeks = "";
  let q6 = {
    ailment: "",
    diagnosisDate: "",
    treatment: "",
    hospital: "",
    leavePeriod: "",
    leaveReason: "",
  };
  let habitList: PdrHabitItem[] = [];
  let q8Ans = "";
  let q8Det = "";
  let proposalList: PdrOtherProposalItem[] = [];

  const groups = data.groups as Record<string, unknown> | undefined;
  if (groups && typeof groups === "object") {
    const medical = groups.medical as Record<string, unknown> | undefined;
    const other = groups.other as Record<string, unknown> | undefined;
    const finance = groups.finance as Record<string, unknown> | undefined;

    const medicalQuestions: unknown[] = Array.isArray(medical?.questions) ? medical.questions : [];
    const otherQuestions: unknown[] = Array.isArray(other?.questions) ? other.questions : [];
    const financeQuestions: unknown[] = Array.isArray(finance?.questions) ? finance.questions : [];
    const allGroupQuestions = [...medicalQuestions, ...otherQuestions, ...financeQuestions];

    for (const item of allGroupQuestions) {
      if (!item || typeof item !== "object") continue;
      const q = item as Record<string, unknown>;
      const code = String(q.code || "");
      const answer = String(q.answer || "");
      const details = String(q.details || "");
      const extra = (q.extra && typeof q.extra === "object" ? q.extra : {}) as Record<string, unknown>;

      if (code === "q1" || code === "1") {
        height = String(extra.heightCm || extra.height || answer || "");
        weight = String(extra.weightKg || extra.weight || details || "");
      } else if (code === "q2" || code === "2") {
        q2Ans = answer;
        q2Det = details;
      } else if (code.startsWith("3")) {
        if (code === "3f" && Array.isArray(q.children)) {
          for (const childItem of q.children) {
            if (!childItem || typeof childItem !== "object") continue;
            const child = childItem as Record<string, unknown>;
            const childCode = String(child.code || "");
            const childKey = childCode.replace("3f_", "").replace("3f", "");
            q3Ans[`3f${childKey}`] = String(child.answer || "");
          }
        } else {
          q3Ans[code] = answer;
        }
      } else if (code === "q4" || code === "4") {
        q4Ans = answer;
        q4Det = details;
      } else if (code.startsWith("5")) {
        if (code === "5b_i") {
          q5Ans["5b1"] = answer;
          q5Weeks = String(extra.pregnancyWeeks || "");
        } else if (code === "5b_ii") {
          q5Ans["5b2"] = answer;
        } else if (code === "5c" && Array.isArray(q.children)) {
          for (const childItem of q.children) {
            if (!childItem || typeof childItem !== "object") continue;
            const child = childItem as Record<string, unknown>;
            const childCode = String(child.code || "");
            const childKey = childCode.replace("5c_", "").replace("5c", "");
            q5Ans[`5c${childKey}`] = String(child.answer || "");
          }
        } else {
          q5Ans[code] = answer;
        }
      } else if (code === "q6" || code === "6") {
        q6 = {
          ailment: String(extra.natureOfAilmentOrTest || ""),
          diagnosisDate: String(extra.dateOfDiagnosisOrTest || ""),
          treatment: String(extra.treatmentOrFindings || ""),
          hospital: String(extra.doctorOrHospital || ""),
          leavePeriod: String(extra.leavePeriodAndDates || ""),
          leaveReason: String(extra.reasonForLeave || ""),
        };
      } else if (code.startsWith("q7") || q.answerShape === "SUBSTANCE_ROW") {
        habitList.push({
          substance: String(extra.substance || q.label || ""),
          consumed: String(extra.consumed || answer || ""),
          consumedAs: String(extra.consumedAs || ""),
          quantityPerDay: String(extra.quantityPerDay || ""),
          years: String(extra.years || ""),
        });
      } else if (code === "q8" || code === "8") {
        q8Ans = answer;
        q8Det = details;
      } else if (code === "q9" || q.answerShape === "PROPOSAL_GRID") {
        const rows: unknown[] = Array.isArray(extra.rows) ? extra.rows : [];
        proposalList = rows.map((rItem) => {
          const r = (rItem && typeof rItem === "object" ? rItem : {}) as Record<string, unknown>;
          return {
            policyOrProposalNo: String(r.policyOrProposalNo || ""),
            companyName: String(r.companyName || ""),
            yearOfIssueOrApplication: String(r.yearOfIssueOrApplication || ""),
            medicalPolicy: String(r.medicalPolicy || ""),
            annualPremium: String(r.annualPremium || ""),
            basicSumAssured: String(r.basicSumAssured || ""),
            basicPlanDecision: String(r.basicPlanDecision || ""),
            ridersAndDecision: String(r.ridersAndDecision || ""),
            inForceOrLapsed: String(r.inForceOrLapsed || ""),
          };
        });
      }
    }
  }

  return {
    height: height || data.q1Height || "",
    weight: weight || data.q1Weight || "",
    q2Answer: q2Ans,
    q2Details: q2Det,
    q3Answers: q3Ans,
    q4Answer: q4Ans,
    q4Details: q4Det,
    q5Answers: q5Ans,
    q5bWeeks: q5Weeks,
    q6Details: q6,
    habits: habitList.length > 0 ? habitList : (data.habits ?? DEFAULT_PDR_SECTION_DATA.habits ?? []),
    q8Answer: q8Ans,
    q8Details: q8Det,
    proposals: proposalList.length > 0 ? proposalList : (data.otherProposals ?? DEFAULT_PDR_SECTION_DATA.otherProposals ?? []),
  };
}

export interface PdrSectionProps {
  /** PDR data from DRS subSections `pdrSection` or `pdrDetails`. Defaults to sample prototype data. */
  data?: PdrSectionData;
  applicationNo?: string;
  policyNo?: string;
  lifeAssuredName?: string;
  declarationDate?: string;
  readOnly?: boolean;
  hideHeader?: boolean;
  hideActions?: boolean;
  onCancel?: () => void;
  onSave?: (answers: Record<string, unknown>) => void;
  isSubmitting?: boolean;
}

export interface PdrSectionDialogProps extends PdrSectionProps {
  open: boolean;
  onClose: () => void;
}

/* -------------------------------------------------------------------------- */
/* Static Default Data (from pdr-section.html & suw-reinstatement-drs.json)    */
/* -------------------------------------------------------------------------- */

export const DEFAULT_PDR_SECTION_DATA: PdrSectionData = {
  title: "PDR Section",
  subtitle: "Personal Health Declaration - Please provide the following information",
  applicationNo: "APP-2026-000184",
  policyNo: "PL-89562431",
  lifeAssuredName: "Rohan Mehta",
  declarationDate: "25 Sep 2026",
  meta: [
    { label: "Application No.", value: "APP-2026-000184" },
    { label: "Policy No.", value: "PL-89562431" },
    { label: "Life Assured", value: "Rohan Mehta" },
    { label: "Declaration Date", value: "25 Sep 2026" },
  ],
  declarationTitle: "Personal Health Declaration",
  declarationHint:
    "Answer all questions for the Life Assured. Provide details wherever the response is Yes.",
  habits: [
    { substance: "Tobacco", consumed: "", consumedAs: "", quantityPerDay: "", years: "" },
    { substance: "Alcohol", consumed: "", consumedAs: "", quantityPerDay: "", years: "" },
    { substance: "Any Narcotic", consumed: "", consumedAs: "", quantityPerDay: "", years: "" },
  ],
  otherProposals: [
    {
      policyOrProposalNo: "",
      companyName: "",
      yearOfIssueOrApplication: "",
      medicalPolicy: "",
      annualPremium: "",
      basicSumAssured: "",
      basicPlanDecision: "",
      ridersAndDecision: "",
      inForceOrLapsed: "",
    },
    {
      policyOrProposalNo: "",
      companyName: "",
      yearOfIssueOrApplication: "",
      medicalPolicy: "",
      annualPremium: "",
      basicSumAssured: "",
      basicPlanDecision: "",
      ridersAndDecision: "",
      inForceOrLapsed: "",
    },
    {
      policyOrProposalNo: "",
      companyName: "",
      yearOfIssueOrApplication: "",
      medicalPolicy: "",
      annualPremium: "",
      basicSumAssured: "",
      basicPlanDecision: "",
      ridersAndDecision: "",
      inForceOrLapsed: "",
    },
  ],
};

/* -------------------------------------------------------------------------- */
/* Component Styling Tokens                                                   */
/* -------------------------------------------------------------------------- */

const FOCUS_OUTLINE = {
  "&:focus": { outline: `2px solid ${colors.primary}`, outlineOffset: "1px" },
};

const FIELD_SX = {
  width: "100%",
  minHeight: "32px",
  border: "1px solid #dfd5d0",
  borderRadius: "5px",
  p: "7px 8px",
  color: "#302a27",
  backgroundColor: "#fffcfa",
  fontSize: "11px",
  fontFamily: "inherit",
  boxSizing: "border-box" as const,
  "&::placeholder": { color: "#8b817c" },
  ...FOCUS_OUTLINE,
};

const CHOICE_LABEL_SX = {
  display: "inline-flex",
  alignItems: "center",
  border: "1px solid #d8cbc4",
  borderRadius: "5px",
  px: "7px",
  py: "5px",
  color: "#594d48",
  cursor: "pointer",
  backgroundColor: "#fff",
  fontSize: "12px",
  userSelect: "none" as const,
};

const RADIO_INPUT_SX = {
  accentColor: colors.primary,
  verticalAlign: "-2px",
  mr: "4px",
  cursor: "pointer",
};

const TABLE_CELL_SX = {
  border: "1px solid #eaded8",
  p: "7px",
  textAlign: "left" as const,
  fontSize: "11px",
};

const TABLE_HEADER_SX = {
  ...TABLE_CELL_SX,
  backgroundColor: "#fbefe7",
  color: "#783d26",
  fontWeight: 800,
};

/* -------------------------------------------------------------------------- */
/* Helper Radio Button Component                                              */
/* -------------------------------------------------------------------------- */

function YesNoRadio({
  name,
  value,
  disabled,
  onChange,
}: Readonly<{
  name: string;
  value: string;
  disabled?: boolean;
  onChange: (val: string) => void;
}>) {
  return (
    <Box sx={{ display: "flex", gap: "7px", justifyContent: "flex-end" }}>
      <Box
        component="label"
        sx={{
          ...CHOICE_LABEL_SX,
          ...(value === "YES" ? { borderColor: colors.primary, color: colors.primary } : {}),
        }}
      >
        <input
          type="radio"
          name={name}
          checked={value === "YES"}
          disabled={disabled}
          onChange={() => onChange("YES")}
          style={RADIO_INPUT_SX}
        />
        Yes
      </Box>
      <Box
        component="label"
        sx={{
          ...CHOICE_LABEL_SX,
          ...(value === "NO" ? { borderColor: colors.primary, color: colors.primary } : {}),
        }}
      >
        <input
          type="radio"
          name={name}
          checked={value === "NO"}
          disabled={disabled}
          onChange={() => onChange("NO")}
          style={RADIO_INPUT_SX}
        />
        No
      </Box>
    </Box>
  );
}

/* -------------------------------------------------------------------------- */
/* Main PdrSection Component                                                  */
/* -------------------------------------------------------------------------- */

export function PdrSection({
  data,
  applicationNo,
  policyNo,
  lifeAssuredName,
  declarationDate,
  readOnly = false,
  hideHeader = false,
  hideActions = false,
  onCancel,
  onSave,
  isSubmitting = false,
}: Readonly<PdrSectionProps>) {
  const resolvedData: PdrSectionData = data ?? DEFAULT_PDR_SECTION_DATA;

  const appNo = applicationNo || resolvedData.applicationNo || "APP-2026-000184";
  const polNo = policyNo || resolvedData.policyNo || "PL-89562431";
  const laName = lifeAssuredName || resolvedData.lifeAssuredName || "Rohan Mehta";
  const decDate = declarationDate || resolvedData.declarationDate || "25 Sep 2026";

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Form State
  const initial = extractPdrInitialValues(resolvedData);
  const [q1Height, setQ1Height] = useState(() => initial.height);
  const [q1Weight, setQ1Weight] = useState(() => initial.weight);
  const [q2Answer, setQ2Answer] = useState(() => initial.q2Answer);
  const [q2Details, setQ2Details] = useState(() => initial.q2Details);

  const [q3Answers, setQ3Answers] = useState<Record<string, string>>(() => initial.q3Answers);
  const [q4Answer, setQ4Answer] = useState(() => initial.q4Answer);
  const [q4Details, setQ4Details] = useState(() => initial.q4Details);

  const [q5Answers, setQ5Answers] = useState<Record<string, string>>(() => initial.q5Answers);
  const [q5bWeeks, setQ5bWeeks] = useState(() => initial.q5bWeeks);

  const [q6Details, setQ6Details] = useState(() => initial.q6Details);

  const [habits, setHabits] = useState<PdrHabitItem[]>(() => initial.habits);

  const [q8Answer, setQ8Answer] = useState(() => initial.q8Answer);
  const [q8Details, setQ8Details] = useState(() => initial.q8Details);

  const [proposals, setProposals] = useState<PdrOtherProposalItem[]>(() => initial.proposals);

  const setQ3 = (key: string, value: string) => {
    setQ3Answers((prev) => ({ ...prev, [key]: value }));
  };

  const setQ5 = (key: string, value: string) => {
    setQ5Answers((prev) => ({ ...prev, [key]: value }));
  };

  const updateHabit = (index: number, field: keyof PdrHabitItem, value: string) => {
    setHabits((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const updateProposal = (index: number, field: keyof PdrOtherProposalItem, value: string) => {
    setProposals((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const handleSave = () => {
    const payload = {
      applicationNo: appNo,
      policyNo: polNo,
      lifeAssuredName: laName,
      declarationDate: decDate,
      q1: { heightCm: q1Height, weightKg: q1Weight },
      q2: { answer: q2Answer, details: q2Details },
      q3: q3Answers,
      q4: { answer: q4Answer, details: q4Details },
      q5: { ...q5Answers, pregnancyWeeks: q5bWeeks },
      q6: q6Details,
      habits,
      q8: { answer: q8Answer, details: q8Details },
      otherProposals: proposals,
    };

    if (onSave) {
      onSave(payload);
    } else {
      setToastMessage("PDR Section saved successfully.");
    }
  };

  return (
    <Box
      sx={{
        width: "100%",
        maxWidth: "1360px",
        mx: "auto",
        p: { xs: "12px", sm: "16px", md: "20px" },
        boxSizing: "border-box",
        fontFamily: "Mulish, Arial, sans-serif",
        color: "#302a27",
      }}
    >
      {/* Title & Subtitle */}
      {!hideHeader && (
        <Box sx={{ mb: "14px" }}>
          <Typography
            component="h1"
            sx={{
              m: 0,
              color: "#8d232a",
              fontSize: "21px",
              fontWeight: 800,
              lineHeight: 1.3,
            }}
          >
            {resolvedData.title || "PDR Section"}
          </Typography>
          <Typography sx={{ color: "#756d69", fontSize: "13px", mt: "4px" }}>
            {resolvedData.subtitle ||
              "Personal Health Declaration - Please provide the following information"}
          </Typography>
        </Box>
      )}

      {/* Meta Strip */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "repeat(2, 1fr)", md: "repeat(4, minmax(160px, 1fr))" },
          gap: "10px",
          p: "13px 15px",
          border: "1px solid #ead8ce",
          borderRadius: "8px",
          backgroundColor: "#fff",
          mb: "14px",
        }}
      >
        <Box>
          <Typography sx={{ color: "#756d69", fontSize: "11px" }}>Application No.</Typography>
          <Typography sx={{ color: "#302a27", fontSize: "13px", fontWeight: 700, mt: "3px" }}>
            {appNo}
          </Typography>
        </Box>
        <Box>
          <Typography sx={{ color: "#756d69", fontSize: "11px" }}>Policy No.</Typography>
          <Typography sx={{ color: "#302a27", fontSize: "13px", fontWeight: 700, mt: "3px" }}>
            {polNo}
          </Typography>
        </Box>
        <Box>
          <Typography sx={{ color: "#756d69", fontSize: "11px" }}>Life Assured</Typography>
          <Typography sx={{ color: "#302a27", fontSize: "13px", fontWeight: 700, mt: "3px" }}>
            {laName}
          </Typography>
        </Box>
        <Box>
          <Typography sx={{ color: "#756d69", fontSize: "11px" }}>Declaration Date</Typography>
          <Typography sx={{ color: "#302a27", fontSize: "13px", fontWeight: 700, mt: "3px" }}>
            {decDate}
          </Typography>
        </Box>
      </Box>

      {/* Card: Personal Health Declaration */}
      <Box
        sx={{
          border: "1px solid #ead8ce",
          borderRadius: "9px",
          overflow: "hidden",
          backgroundColor: "#fff",
          boxShadow: "0 2px 7px rgba(104, 58, 37, 0.07)",
        }}
      >
        {/* Card Header */}
        <Box
          sx={{
            p: "12px 16px",
            color: "#fff",
            backgroundColor: colors.primary,
            fontSize: "15px",
            fontWeight: 800,
          }}
        >
          {resolvedData.declarationTitle || "Personal Health Declaration"}
        </Box>

        {/* Hint Banner */}
        <Box
          sx={{
            p: "9px 16px",
            backgroundColor: "#fff4e9",
            color: "#7b4e31",
            borderBottom: "1px solid #f0d9c5",
            fontSize: "12px",
          }}
        >
          {resolvedData.declarationHint ||
            "Answer all questions for the Life Assured. Provide details wherever the response is Yes."}
        </Box>

        {/* Questions Body */}
        <Box sx={{ p: "7px 14px 14px" }}>
          {/* Question 1 */}
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "28px 1fr", sm: "28px minmax(0, 1fr) 110px" },
              gap: "10px",
              alignItems: "start",
              py: "11px",
              borderBottom: "1px solid #f0e8e2",
            }}
          >
            <Typography sx={{ color: "#8d232a", fontWeight: 800, fontSize: "14px", pt: "2px" }}>
              1.
            </Typography>
            <Typography sx={{ fontWeight: 700, lineHeight: 1.38, fontSize: "13px" }}>
              Height and weight of the Life Assured
            </Typography>
            <Box
              sx={{
                gridColumn: { xs: "2 / 3", sm: "2 / 4" },
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 320px))" },
                gap: "8px",
                mt: "2px",
              }}
            >
              <Box
                component="input"
                sx={FIELD_SX}
                placeholder="Height (cms)"
                value={q1Height}
                disabled={readOnly}
                onChange={(e: ChangeEvent<HTMLInputElement>) => setQ1Height(e.target.value)}
              />
              <Box
                component="input"
                sx={FIELD_SX}
                placeholder="Weight (kgs)"
                value={q1Weight}
                disabled={readOnly}
                onChange={(e: ChangeEvent<HTMLInputElement>) => setQ1Weight(e.target.value)}
              />
            </Box>
          </Box>

          {/* Question 2 */}
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "28px 1fr", sm: "28px minmax(0, 1fr) 110px" },
              gap: "10px",
              alignItems: "start",
              py: "11px",
              borderBottom: "1px solid #f0e8e2",
            }}
          >
            <Typography sx={{ color: "#8d232a", fontWeight: 800, fontSize: "14px", pt: "2px" }}>
              2.
            </Typography>
            <Box>
              <Typography sx={{ fontWeight: 700, lineHeight: 1.38, fontSize: "13px" }}>
                Is the Life Assured in good health?
              </Typography>
              <Typography sx={{ color: "#756d69", fontSize: "12px", mt: "3px" }}>
                If No, provide details.
              </Typography>
            </Box>
            <YesNoRadio
              name="pdr-q2"
              value={q2Answer}
              disabled={readOnly}
              onChange={(val) => setQ2Answer(val)}
            />
            {q2Answer === "NO" && (
              <Box sx={{ gridColumn: "2 / 4", mt: "4px" }}>
                <Box
                  component="textarea"
                  sx={{ ...FIELD_SX, minHeight: "48px" }}
                  placeholder="Health details / remarks"
                  value={q2Details}
                  disabled={readOnly}
                  onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setQ2Details(e.target.value)}
                />
              </Box>
            )}
          </Box>

          {/* Question 3: Health Questions */}
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "28px minmax(0, 1fr)",
              gap: "10px",
              alignItems: "start",
              py: "11px",
              borderBottom: "1px solid #f0e8e2",
            }}
          >
            <Typography sx={{ color: "#8d232a", fontWeight: 800, fontSize: "14px", pt: "2px" }}>
              3.
            </Typography>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontWeight: 700, lineHeight: 1.38, fontSize: "13px", mb: "6px" }}>
                Health Questions
              </Typography>

              {/* 3a to 3g */}
              {[
                {
                  key: "3a",
                  letter: "a)",
                  text: "Do you have any physical deformity/ handicap/ congenital defect/ abnormality?",
                },
                {
                  key: "3b",
                  letter: "b)",
                  text: "Have you ever consulted any doctor or are you currently undergoing any tests, investigations, awaiting results of any tests or investigations or have you ever been advised to undergo any tests, investigations or surgery or been hospitalized for general check up, Observation, Treatment or Surgery?",
                },
                {
                  key: "3c",
                  letter: "c)",
                  text: "Are you aware of or have you ever been treated or hospitalized for Cancer, Tumour, Cyst or any other growth or referred to an Oncologist or Cancer hospital for any investigation or treatment?",
                },
                {
                  key: "3d",
                  letter: "d)",
                  text: "Did you have any Ailment/ Injury/ Accident requiring Treatment/ Medication for more than a week?",
                },
                {
                  key: "3e",
                  letter: "e)",
                  text: "Have you ever availed leave on medical grounds in the last two years?",
                },
              ].map((item) => (
                <Box
                  key={item.key}
                  sx={{
                    display: "grid",
                    gridTemplateColumns: { xs: "28px 1fr", sm: "28px minmax(0, 1fr) 110px" },
                    gap: "7px",
                    alignItems: "start",
                    py: "4px",
                    fontSize: "12px",
                  }}
                >
                  <Typography sx={{ fontWeight: 800, fontSize: "12px" }}>
                    {item.letter}
                  </Typography>
                  <Typography sx={{ fontSize: "12px", lineHeight: 1.35 }}>{item.text}</Typography>
                  <YesNoRadio
                    name={`pdr-${item.key}`}
                    value={q3Answers[item.key] || ""}
                    disabled={readOnly}
                    onChange={(val) => setQ3(item.key, val)}
                  />
                </Box>
              ))}

              {/* 3f Parent */}
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: "28px minmax(0, 1fr)",
                  gap: "7px",
                  alignItems: "start",
                  py: "4px",
                  fontSize: "12px",
                }}
              >
                <Typography sx={{ fontWeight: 800, fontSize: "12px" }}>f)</Typography>
                <Typography sx={{ fontSize: "12px", lineHeight: 1.35, fontWeight: 700 }}>
                  Has the Life Assured (“you”) suffered or is suffering from any of the following?
                </Typography>
              </Box>

              {/* 3f Subquestions (i) to (xiii) */}
              <Box sx={{ pl: "20px" }}>
                {[
                  { key: "3f_1", num: "(i)", text: "Diabetes/ High Blood Sugar/ High/Low BP (Blood Pressure)" },
                  { key: "3f_2", num: "(ii)", text: "Disorders of Eye, Ear, Nose, Throat including defective sight or speech or hearing and discharge from ears" },
                  { key: "3f_3", num: "(iii)", text: "Ailments relating to Liver, Reproductive System" },
                  { key: "3f_4", num: "(iv)", text: "Loss of Weight of 10 kgs or more in the last six months" },
                  { key: "3f_5", num: "(v)", text: "Symptoms/ ailments relating to Brain, Mental / Psychiatric ailment, Parkinsonism, Multiple Sclerosis, Nervous system, Stroke, Paralysis or Epilepsy" },
                  { key: "3f_6", num: "(vi)", text: "Asthma, Bronchitis, Blood Spitting, Tuberculosis or other Respiratory disorders" },
                  { key: "3f_7", num: "(vii)", text: "Anemia, Blood or Blood related disorders, musculoskeletal disorders such as Arthritis, recurrent back pain, slipped disc or any other disorder of Spine, Joints or Limbs or Leprosy" },
                  { key: "3f_8", num: "(viii)", text: "Were you or your spouse ever tested for Hepatitis B or C, HIV/AIDS or any other Sexually Transmitted Disease?" },
                  { key: "3f_9", num: "(ix)", text: "Chest pain, Palpitation, Rheumatic fever, heart murmur, heart attack, shortness of breath or any other heart related disorder" },
                  { key: "3f_10", num: "(x)", text: "Symptoms/ ailments relating to kidney, prostate, hydrocele, urinary system" },
                  { key: "3f_11", num: "(xi)", text: "Gastritis, Stomach or Duodenal Ulcer, Hernia, Liver disease, Jaundice, Hepatitis, Fistula, Piles or any other disease or disorders of the Gastro-Intestinal System." },
                  { key: "3f_12", num: "(xii)", text: "Thyroid disorder or any other disease or disorder of the Endocrine system, High Cholesterol/Hyperlipidemia" },
                  { key: "3f_13", num: "(xiii)", text: "Have you undergone/ have been recommended to undergo any of the following - Angioplasty, Bypass Surgery, Brain surgery, Heart valve surgery, Aorta surgery or organ transplant or any other major Surgery or Treatment" },
                ].map((sub) => (
                  <Box
                    key={sub.key}
                    sx={{
                      display: "grid",
                      gridTemplateColumns: { xs: "36px 1fr", sm: "36px minmax(0, 1fr) 110px" },
                      gap: "7px",
                      alignItems: "start",
                      py: "3px",
                      fontSize: "12px",
                    }}
                  >
                    <Typography sx={{ fontWeight: 800, fontSize: "11px", color: "#594d48" }}>
                      {sub.num}
                    </Typography>
                    <Typography sx={{ fontSize: "12px", lineHeight: 1.3 }}>{sub.text}</Typography>
                    <YesNoRadio
                      name={`pdr-${sub.key}`}
                      value={q3Answers[sub.key] || ""}
                      disabled={readOnly}
                      onChange={(val) => setQ3(sub.key, val)}
                    />
                  </Box>
                ))}
              </Box>

              {/* 3g */}
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "28px 1fr", sm: "28px minmax(0, 1fr) 110px" },
                  gap: "7px",
                  alignItems: "start",
                  py: "4px",
                  mt: "3px",
                  fontSize: "12px",
                }}
              >
                <Typography sx={{ fontWeight: 800, fontSize: "12px" }}>g)</Typography>
                <Typography sx={{ fontSize: "12px", lineHeight: 1.35 }}>
                  Any other illness or impairment not mentioned above
                </Typography>
                <YesNoRadio
                  name="pdr-3g"
                  value={q3Answers["3g"] || ""}
                  disabled={readOnly}
                  onChange={(val) => setQ3("3g", val)}
                />
              </Box>
            </Box>
          </Box>

          {/* Question 4: Criminal Charges */}
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "28px 1fr", sm: "28px minmax(0, 1fr) 110px" },
              gap: "10px",
              alignItems: "start",
              py: "11px",
              borderBottom: "1px solid #f0e8e2",
            }}
          >
            <Typography sx={{ color: "#8d232a", fontWeight: 800, fontSize: "14px", pt: "2px" }}>
              4.
            </Typography>
            <Typography sx={{ fontWeight: 700, lineHeight: 1.38, fontSize: "13px" }}>
              Have you ever been or are you currently investigated, charge sheeted, prosecuted, convicted, acquitted, or subject to pending criminal/civil charges in India or abroad?
            </Typography>
            <YesNoRadio
              name="pdr-q4"
              value={q4Answer}
              disabled={readOnly}
              onChange={(val) => setQ4Answer(val)}
            />
            {q4Answer === "YES" && (
              <Box sx={{ gridColumn: "2 / 4", mt: "4px" }}>
                <Box
                  component="textarea"
                  sx={{ ...FIELD_SX, minHeight: "48px" }}
                  placeholder="Details, if Yes"
                  value={q4Details}
                  disabled={readOnly}
                  onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setQ4Details(e.target.value)}
                />
              </Box>
            )}
          </Box>

          {/* Question 5: Female Questions */}
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "28px minmax(0, 1fr)",
              gap: "10px",
              alignItems: "start",
              py: "11px",
              borderBottom: "1px solid #f0e8e2",
            }}
          >
            <Typography sx={{ color: "#8d232a", fontWeight: 800, fontSize: "14px", pt: "2px" }}>
              5.
            </Typography>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontWeight: 700, lineHeight: 1.38, fontSize: "13px", mb: "6px" }}>
                Following Questions need to be answered if the Life Assured (“you”) is a Female:
              </Typography>

              {/* 5a */}
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "28px 1fr", sm: "28px minmax(0, 1fr) 110px" },
                  gap: "7px",
                  alignItems: "start",
                  py: "4px",
                  fontSize: "12px",
                }}
              >
                <Typography sx={{ fontWeight: 800, fontSize: "12px" }}>a)</Typography>
                <Typography sx={{ fontSize: "12px", lineHeight: 1.35 }}>
                  Have you ever suffered / Are you suffering from Gynaecological problems?
                </Typography>
                <YesNoRadio
                  name="pdr-5a"
                  value={q5Answers["5a"] || ""}
                  disabled={readOnly}
                  onChange={(val) => setQ5("5a", val)}
                />
              </Box>

              {/* 5b(i) & (ii) */}
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "28px 1fr", sm: "28px minmax(0, 1fr) 110px" },
                  gap: "7px",
                  alignItems: "start",
                  py: "4px",
                  fontSize: "12px",
                }}
              >
                <Typography sx={{ fontWeight: 800, fontSize: "12px" }}>b)</Typography>
                <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px" }}>
                  <span>i) Are you pregnant at present? If Yes, duration in weeks</span>
                  <Box
                    component="input"
                    sx={{ ...FIELD_SX, width: "110px", minHeight: "26px", display: "inline-block" }}
                    placeholder="Weeks"
                    value={q5bWeeks}
                    disabled={readOnly}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => setQ5bWeeks(e.target.value)}
                  />
                </Box>
                <YesNoRadio
                  name="pdr-5b1"
                  value={q5Answers["5b1"] || ""}
                  disabled={readOnly}
                  onChange={(val) => setQ5("5b1", val)}
                />
              </Box>

              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "28px 1fr", sm: "28px minmax(0, 1fr) 110px" },
                  gap: "7px",
                  alignItems: "start",
                  py: "4px",
                  fontSize: "12px",
                }}
              >
                <Box />
                <Typography sx={{ fontSize: "12px", lineHeight: 1.35 }}>
                  ii) Any complications, miscarriage, medical Termination of Pregnancy or Caesarian, if applicable
                </Typography>
                <YesNoRadio
                  name="pdr-5b2"
                  value={q5Answers["5b2"] || ""}
                  disabled={readOnly}
                  onChange={(val) => setQ5("5b2", val)}
                />
              </Box>

              {/* 5c */}
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: "28px minmax(0, 1fr)",
                  gap: "7px",
                  alignItems: "start",
                  py: "4px",
                  fontSize: "12px",
                }}
              >
                <Typography sx={{ fontWeight: 800, fontSize: "12px" }}>c)</Typography>
                <Typography sx={{ fontSize: "12px", lineHeight: 1.35 }}>
                  Have you ever undergone any investigation or treatment or received medical advice or consulted a physician for
                </Typography>
              </Box>

              <Box sx={{ pl: "20px" }}>
                {[
                  {
                    key: "5c_1",
                    num: "i)",
                    text: "Any disease or disorder of the cervix, uterus, ovary(ies) or vagina, abnormal bleeding, cancer or growth?",
                  },
                  {
                    key: "5c_2",
                    num: "ii)",
                    text: "Any disease or disorder of the breast(s) such breast lump, cyst, fibrocystic disease, nipple change or discharge, cancer or growth?",
                  },
                  {
                    key: "5c_3",
                    num: "iii)",
                    text: "Have you undergone any mammogram or Papsmear?",
                  },
                ].map((item) => (
                  <Box
                    key={item.key}
                    sx={{
                      display: "grid",
                      gridTemplateColumns: { xs: "28px 1fr", sm: "28px minmax(0, 1fr) 110px" },
                      gap: "7px",
                      alignItems: "start",
                      py: "3px",
                      fontSize: "12px",
                    }}
                  >
                    <Typography sx={{ fontWeight: 800, fontSize: "11px", color: "#594d48" }}>
                      {item.num}
                    </Typography>
                    <Typography sx={{ fontSize: "12px", lineHeight: 1.3 }}>{item.text}</Typography>
                    <YesNoRadio
                      name={`pdr-${item.key}`}
                      value={q5Answers[item.key] || ""}
                      disabled={readOnly}
                      onChange={(val) => setQ5(item.key, val)}
                    />
                  </Box>
                ))}
              </Box>
            </Box>
          </Box>

          {/* Question 6: Details for Yes answers */}
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "28px 1fr", sm: "28px 1fr" },
              gap: "10px",
              alignItems: "start",
              py: "11px",
              borderBottom: "1px solid #f0e8e2",
            }}
          >
            <Typography sx={{ color: "#8d232a", fontWeight: 800, fontSize: "14px", pt: "2px" }}>
              6.
            </Typography>
            <Box>
              <Typography sx={{ fontWeight: 700, lineHeight: 1.38, fontSize: "13px", mb: "8px" }}>
                Details for Yes answers to Questions 3 and 5
              </Typography>
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" },
                  gap: "8px",
                }}
              >
                <Box
                  component="input"
                  sx={FIELD_SX}
                  placeholder="Nature of ailment / test"
                  value={q6Details.ailment}
                  disabled={readOnly}
                  onChange={(e: ChangeEvent<HTMLInputElement>) =>
                    setQ6Details({ ...q6Details, ailment: e.target.value })
                  }
                />
                <Box
                  component="input"
                  sx={FIELD_SX}
                  placeholder="Date of diagnosis / test"
                  value={q6Details.diagnosisDate}
                  disabled={readOnly}
                  onChange={(e: ChangeEvent<HTMLInputElement>) =>
                    setQ6Details({ ...q6Details, diagnosisDate: e.target.value })
                  }
                />
                <Box
                  component="input"
                  sx={FIELD_SX}
                  placeholder="Treatment / findings"
                  value={q6Details.treatment}
                  disabled={readOnly}
                  onChange={(e: ChangeEvent<HTMLInputElement>) =>
                    setQ6Details({ ...q6Details, treatment: e.target.value })
                  }
                />
                <Box
                  component="input"
                  sx={FIELD_SX}
                  placeholder="Doctor / hospital"
                  value={q6Details.hospital}
                  disabled={readOnly}
                  onChange={(e: ChangeEvent<HTMLInputElement>) =>
                    setQ6Details({ ...q6Details, hospital: e.target.value })
                  }
                />
                <Box
                  component="input"
                  sx={FIELD_SX}
                  placeholder="Leave period & dates"
                  value={q6Details.leavePeriod}
                  disabled={readOnly}
                  onChange={(e: ChangeEvent<HTMLInputElement>) =>
                    setQ6Details({ ...q6Details, leavePeriod: e.target.value })
                  }
                />
                <Box
                  component="input"
                  sx={FIELD_SX}
                  placeholder="Reason for leave"
                  value={q6Details.leaveReason}
                  disabled={readOnly}
                  onChange={(e: ChangeEvent<HTMLInputElement>) =>
                    setQ6Details({ ...q6Details, leaveReason: e.target.value })
                  }
                />
              </Box>
            </Box>
          </Box>

          {/* Question 7: Substance Consumption Table */}
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "28px minmax(0, 1fr)",
              gap: "10px",
              alignItems: "start",
              py: "11px",
              borderBottom: "1px solid #f0e8e2",
            }}
          >
            <Typography sx={{ color: "#8d232a", fontWeight: 800, fontSize: "14px", pt: "2px" }}>
              7.
            </Typography>
            <Box sx={{ minWidth: 0, overflowX: "auto" }}>
              <Typography sx={{ fontWeight: 700, lineHeight: 1.38, fontSize: "13px", mb: "8px" }}>
                Does the Life Assured consume / has consumed any of the following?
              </Typography>
              <Box
                component="table"
                sx={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontSize: "11px",
                }}
              >
                <thead>
                  <tr>
                    <Box component="th" sx={TABLE_HEADER_SX}>
                      Substance Consumed
                    </Box>
                    <Box component="th" sx={{ ...TABLE_HEADER_SX, width: "60px", textAlign: "center" }}>
                      YES
                    </Box>
                    <Box component="th" sx={{ ...TABLE_HEADER_SX, width: "60px", textAlign: "center" }}>
                      NO
                    </Box>
                    <Box component="th" sx={TABLE_HEADER_SX}>
                      Consumed as
                    </Box>
                    <Box component="th" sx={TABLE_HEADER_SX}>
                      Quantity / Day
                    </Box>
                    <Box component="th" sx={TABLE_HEADER_SX}>
                      For No. of Years
                    </Box>
                  </tr>
                </thead>
                <tbody>
                  {habits.map((item, idx) => (
                    <tr key={item.substance || idx}>
                      <Box component="td" sx={TABLE_CELL_SX}>
                        {item.substance}
                      </Box>
                      <Box component="td" sx={{ ...TABLE_CELL_SX, textAlign: "center" }}>
                        <input
                          type="checkbox"
                          checked={item.consumed === "Y"}
                          disabled={readOnly}
                          onChange={(e: ChangeEvent<HTMLInputElement>) =>
                            updateHabit(idx, "consumed", e.target.checked ? "Y" : "")
                          }
                          aria-label={`${item.substance} Yes`}
                        />
                      </Box>
                      <Box component="td" sx={{ ...TABLE_CELL_SX, textAlign: "center" }}>
                        <input
                          type="checkbox"
                          checked={item.consumed === "N"}
                          disabled={readOnly}
                          onChange={(e: ChangeEvent<HTMLInputElement>) =>
                            updateHabit(idx, "consumed", e.target.checked ? "N" : "")
                          }
                          aria-label={`${item.substance} No`}
                        />
                      </Box>
                      <Box component="td" sx={TABLE_CELL_SX}>
                        <Box
                          component="input"
                          sx={FIELD_SX}
                          placeholder={
                            item.substance === "Tobacco"
                              ? "Cigar/Cigarette/Beedi/Gutkha"
                              : item.substance === "Alcohol"
                                ? "Beer/Wine/Hard Liquor"
                                : "Form"
                          }
                          value={item.consumedAs}
                          disabled={readOnly}
                          onChange={(e: ChangeEvent<HTMLInputElement>) =>
                            updateHabit(idx, "consumedAs", e.target.value)
                          }
                        />
                      </Box>
                      <Box component="td" sx={TABLE_CELL_SX}>
                        <Box
                          component="input"
                          sx={FIELD_SX}
                          placeholder="Quantity"
                          value={item.quantityPerDay}
                          disabled={readOnly}
                          onChange={(e: ChangeEvent<HTMLInputElement>) =>
                            updateHabit(idx, "quantityPerDay", e.target.value)
                          }
                        />
                      </Box>
                      <Box component="td" sx={TABLE_CELL_SX}>
                        <Box
                          component="input"
                          sx={FIELD_SX}
                          placeholder="Years"
                          value={item.years}
                          disabled={readOnly}
                          onChange={(e: ChangeEvent<HTMLInputElement>) =>
                            updateHabit(idx, "years", e.target.value)
                          }
                        />
                      </Box>
                    </tr>
                  ))}
                </tbody>
              </Box>
            </Box>
          </Box>

          {/* Question 8: Changed Occupation */}
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "28px 1fr", sm: "28px minmax(0, 1fr) 110px" },
              gap: "10px",
              alignItems: "start",
              py: "11px",
              borderBottom: "1px solid #f0e8e2",
            }}
          >
            <Typography sx={{ color: "#8d232a", fontWeight: 800, fontSize: "14px", pt: "2px" }}>
              8.
            </Typography>
            <Box>
              <Typography sx={{ fontWeight: 700, lineHeight: 1.38, fontSize: "13px" }}>
                Has the Life Assured changed occupation, residence, or avocation since policy issuance / last revival?
              </Typography>
              <Typography sx={{ color: "#756d69", fontSize: "12px", mt: "3px" }}>
                Include any occupation or avocation associated with a specific hazard or risk.
              </Typography>
            </Box>
            <YesNoRadio
              name="pdr-q8"
              value={q8Answer}
              disabled={readOnly}
              onChange={(val) => setQ8Answer(val)}
            />
            {q8Answer === "YES" && (
              <Box sx={{ gridColumn: "2 / 4", mt: "4px" }}>
                <Box
                  component="textarea"
                  sx={{ ...FIELD_SX, minHeight: "48px" }}
                  placeholder="Change and hazard / risk details"
                  value={q8Details}
                  disabled={readOnly}
                  onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setQ8Details(e.target.value)}
                />
              </Box>
            )}
          </Box>

          {/* Question 9: Other Proposals Table */}
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "28px minmax(0, 1fr)",
              gap: "10px",
              alignItems: "start",
              py: "11px",
            }}
          >
            <Typography sx={{ color: "#8d232a", fontWeight: 800, fontSize: "14px", pt: "2px" }}>
              9.
            </Typography>
            <Box sx={{ minWidth: 0, overflowX: "auto" }}>
              <Typography sx={{ fontWeight: 700, lineHeight: 1.38, fontSize: "13px", mb: "8px" }}>
                What is the status of other proposal/ revival application (if any), for an insurance policy (ies) on the life of the Life Assured with ICICI Prudential or any other insurance company, after the date of proposal of this policy/ last revival?
              </Typography>
              <Box
                component="table"
                sx={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontSize: "10px",
                  tableLayout: "fixed",
                  minWidth: "800px",
                }}
              >
                <thead>
                  <tr>
                    <Box component="th" sx={TABLE_HEADER_SX}>
                      Policy or Proposal No.
                    </Box>
                    <Box component="th" sx={TABLE_HEADER_SX}>
                      Company Name
                    </Box>
                    <Box component="th" sx={TABLE_HEADER_SX}>
                      Year of Issue/ application
                    </Box>
                    <Box component="th" sx={{ ...TABLE_HEADER_SX, width: "90px" }}>
                      Medical Policy (Yes/No)
                    </Box>
                    <Box component="th" sx={TABLE_HEADER_SX}>
                      Annual Premium (₹)
                    </Box>
                    <Box component="th" sx={TABLE_HEADER_SX}>
                      Basic Sum Assured (₹)
                    </Box>
                    <Box component="th" sx={TABLE_HEADER_SX}>
                      Basic Plan - decision
                    </Box>
                    <Box component="th" sx={TABLE_HEADER_SX}>
                      Riders and decision
                    </Box>
                    <Box component="th" sx={TABLE_HEADER_SX}>
                      In Force/ Lapsed
                    </Box>
                  </tr>
                </thead>
                <tbody>
                  {proposals.map((row, idx) => (
                    <tr key={idx}>
                      <Box component="td" sx={TABLE_CELL_SX}>
                        <Box
                          component="input"
                          sx={FIELD_SX}
                          value={row.policyOrProposalNo}
                          disabled={readOnly}
                          onChange={(e: ChangeEvent<HTMLInputElement>) =>
                            updateProposal(idx, "policyOrProposalNo", e.target.value)
                          }
                          aria-label={`Policy Proposal ${idx + 1}`}
                        />
                      </Box>
                      <Box component="td" sx={TABLE_CELL_SX}>
                        <Box
                          component="input"
                          sx={FIELD_SX}
                          value={row.companyName}
                          disabled={readOnly}
                          onChange={(e: ChangeEvent<HTMLInputElement>) =>
                            updateProposal(idx, "companyName", e.target.value)
                          }
                          aria-label={`Company ${idx + 1}`}
                        />
                      </Box>
                      <Box component="td" sx={TABLE_CELL_SX}>
                        <Box
                          component="input"
                          sx={FIELD_SX}
                          value={row.yearOfIssueOrApplication}
                          disabled={readOnly}
                          onChange={(e: ChangeEvent<HTMLInputElement>) =>
                            updateProposal(idx, "yearOfIssueOrApplication", e.target.value)
                          }
                          aria-label={`Year ${idx + 1}`}
                        />
                      </Box>
                      <Box component="td" sx={TABLE_CELL_SX}>
                        <Box sx={{ display: "flex", gap: "4px", alignItems: "center" }}>
                          <label style={{ display: "flex", alignItems: "center", fontSize: "10px" }}>
                            <input
                              type="radio"
                              name={`pdr-med-${idx}`}
                              checked={row.medicalPolicy === "YES"}
                              disabled={readOnly}
                              onChange={() => updateProposal(idx, "medicalPolicy", "YES")}
                              style={{ accentColor: colors.primary, marginRight: "2px" }}
                            />
                            Yes
                          </label>
                          <label style={{ display: "flex", alignItems: "center", fontSize: "10px" }}>
                            <input
                              type="radio"
                              name={`pdr-med-${idx}`}
                              checked={row.medicalPolicy === "NO"}
                              disabled={readOnly}
                              onChange={() => updateProposal(idx, "medicalPolicy", "NO")}
                              style={{ accentColor: colors.primary, marginRight: "2px" }}
                            />
                            No
                          </label>
                        </Box>
                      </Box>
                      <Box component="td" sx={TABLE_CELL_SX}>
                        <Box
                          component="input"
                          sx={FIELD_SX}
                          value={row.annualPremium}
                          disabled={readOnly}
                          onChange={(e: ChangeEvent<HTMLInputElement>) =>
                            updateProposal(idx, "annualPremium", e.target.value)
                          }
                          aria-label={`Premium ${idx + 1}`}
                        />
                      </Box>
                      <Box component="td" sx={TABLE_CELL_SX}>
                        <Box
                          component="input"
                          sx={FIELD_SX}
                          value={row.basicSumAssured}
                          disabled={readOnly}
                          onChange={(e: ChangeEvent<HTMLInputElement>) =>
                            updateProposal(idx, "basicSumAssured", e.target.value)
                          }
                          aria-label={`Sum Assured ${idx + 1}`}
                        />
                      </Box>
                      <Box component="td" sx={TABLE_CELL_SX}>
                        <Box
                          component="input"
                          sx={FIELD_SX}
                          value={row.basicPlanDecision}
                          disabled={readOnly}
                          onChange={(e: ChangeEvent<HTMLInputElement>) =>
                            updateProposal(idx, "basicPlanDecision", e.target.value)
                          }
                          aria-label={`Basic Plan Decision ${idx + 1}`}
                        />
                      </Box>
                      <Box component="td" sx={TABLE_CELL_SX}>
                        <Box
                          component="input"
                          sx={FIELD_SX}
                          value={row.ridersAndDecision}
                          disabled={readOnly}
                          onChange={(e: ChangeEvent<HTMLInputElement>) =>
                            updateProposal(idx, "ridersAndDecision", e.target.value)
                          }
                          aria-label={`Rider Decision ${idx + 1}`}
                        />
                      </Box>
                      <Box component="td" sx={TABLE_CELL_SX}>
                        <Box
                          component="input"
                          sx={FIELD_SX}
                          value={row.inForceOrLapsed}
                          disabled={readOnly}
                          onChange={(e: ChangeEvent<HTMLInputElement>) =>
                            updateProposal(idx, "inForceOrLapsed", e.target.value)
                          }
                          aria-label={`Status ${idx + 1}`}
                        />
                      </Box>
                    </tr>
                  ))}
                </tbody>
              </Box>
              <Typography sx={{ color: "#756d69", fontSize: "11px", mt: "6px" }}>
                * Please attach a separate sheet in case the space is inadequate
              </Typography>
            </Box>
          </Box>
        </Box>
      </Box>

      {/* Action Buttons */}
      {!hideActions && !readOnly && (
        <Box sx={{ display: "flex", justifyContent: "flex-end", gap: "9px", mt: "14px" }}>
          <CustomButton
            variant="outlined"
            onClick={onCancel ?? (() => window.history.back())}
            sx={{
              borderColor: "#9e7e6e",
              color: "#7d5140",
              fontWeight: 700,
              fontSize: "12px",
              "&:hover": { borderColor: "#7d5140", backgroundColor: "#fdf8f5" },
            }}
          >
            Cancel
          </CustomButton>
          <CustomButton
            variant="contained"
            onClick={handleSave}
            disabled={isSubmitting}
            sx={{
              backgroundColor: colors.primary,
              color: "#fff",
              fontWeight: 700,
              fontSize: "12px",
              "&:hover": { backgroundColor: "#CE530F" },
            }}
          >
            {isSubmitting ? "Saving..." : "Save PDR"}
          </CustomButton>
        </Box>
      )}

      <CustomSnackbar
        open={toastMessage !== null}
        message={toastMessage ?? ""}
        severity="success"
        onClose={() => setToastMessage(null)}
      />
    </Box>
  );
}

/* -------------------------------------------------------------------------- */
/* Dialog Wrapper Component                                                   */
/* -------------------------------------------------------------------------- */

export function PdrSectionDialog({
  open,
  onClose,
  ...props
}: Readonly<PdrSectionDialogProps>) {
  return (
    <CustomDialog
      open={open}
      onClose={onClose}
      title={
        <Typography component="span" sx={{ fontSize: 14, fontWeight: 800 }}>
          PDR Section - Personal Health Declaration
        </Typography>
      }
      maxWidth="xl"
      fullWidth
    >
      <PdrSection
        {...props}
        hideHeader
        onCancel={props.onCancel ?? onClose}
        onSave={(answers) => {
          props.onSave?.(answers);
          onClose();
        }}
      />
    </CustomDialog>
  );
}

export default PdrSection;
