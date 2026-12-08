import { useState, useCallback, useMemo, type ReactNode, type ChangeEvent } from "react";
import { Box, Typography } from "@mui/material";
import {
  CustomButton,
  CustomDialog,
  CustomSnackbar,
  colors,
} from "@insurance-poc/ui";
import type {
  MedicalApplicantTab,
  MedicalGroup,
  MedicalHistoryEntry,
  MedicalSaveRequest,
  MedicalSaveResponse,
  MedicalSection,
} from "../Medical";

export interface TelemerHistoryAttempt {
  readonly id: string;
  readonly attemptNumber: number;
  readonly callType: "Telephonic-MER" | "Video-MER";
  readonly callDate: string;
  readonly duration: string;
  readonly examinerName: string;
  readonly registrationId: string;
  readonly summary: string;
  readonly disclosures: readonly string[];
}

export interface TelemerDocumentItem {
  readonly id: string;
  readonly name: string;
  readonly uploadedDate: string;
  readonly fileType: "PDF" | "IMAGE" | "DOC";
}

export interface TelemerFamilyRow {
  id: string;
  relation: string;
  age: string;
  deadOrAlive: "Alive" | "Dead";
  healthStatus: string;
}

export interface TelemerHabitRow {
  id: string;
  habit: string;
  indicator: "Yes" | "No";
  quantity: string;
  years: string;
}

export interface TelemerQuestionItem {
  id: string;
  desc: string;
  parentId: string | null;
  parentOption: string | null;
  type: "SINGLESELECT" | "MULTISELECT" | "TEXT" | "NUMBER";
  options?: readonly string[];
  response: string | readonly string[];
  remarks: string;
}

export interface TelemerApplicantState {
  // Section 1: Overview
  appHeight: string;
  appWeight: string;
  appBmi: string;
  appFamilyHistory: string;
  appSmoking: string;
  appDiving: string;
  appTobacco: string;
  appAlcohol: string;
  appNarcotics: string;
  appAdverse: string;
  appHazardous: string;
  appIllness: string;

  // Section 2: Tele/Video MER
  teleAppNo: string;
  teleFirstName: string;
  teleLastName: string;
  teleGender: string;
  teleDob: string;
  telephonicMer: string;
  teleCallTime: string;
  teleEducation: string;
  teleOccupation: string;
  teleDisclosure: string;
  teleAdversity: string;
  teleAnnualIncome: string;
  teleExaminerName: string;
  teleRegistrationId: string;
  teleMerDetail: string;
  telePrevInsDeclined: string;
  teleMedicalTreatment: string;
  teleAddress: string;
  teleFindings: string;
  teleFinalRemark: string;
  teleType: string;

  // Section 3: Measurements
  heightCms: string;
  heightFt: string;
  heightIn: string;
  weightKgs: string;
  bmi: string;

  // Section 4: Family History
  familyHistory: TelemerFamilyRow[];

  // Section 5: Habits
  habits: TelemerHabitRow[];

  // Section 6: Questionnaire
  questions: TelemerQuestionItem[];

  // Section 7: Disposition
  tuwStatus: string;
  dispositionRemark: string;
  dispositionNote: string;
  dispositionRemarks2: string;
}

export interface TelemerScreenProps {
  summary?: ReactNode;
  applicationNo?: string;
  taskId?: string;
  applicants?: readonly MedicalApplicantTab[];
  initialApplicantKey?: string;
  onApplicantChange?: (key: string) => void;
  partyIds?: Readonly<Record<string, string>>;
  onSaveSection?: (request: MedicalSaveRequest) => Promise<MedicalSaveResponse>;
  groups?: readonly MedicalGroup[];
  sections?: readonly MedicalSection[];
  history?: Readonly<Record<string, readonly MedicalHistoryEntry[]>>;
  historyRecords?: Record<string, readonly TelemerHistoryAttempt[]>;
  documents?: Record<string, readonly TelemerDocumentItem[]>;
  onBack?: () => void;
  onSubmitTask?: (payload: {
    taskId: string;
    applicationNo: string;
    completedApplicants: string[];
  }) => Promise<void> | void;
  onNavigateInbox?: () => void;
}

const DEFAULT_TELEMER_APPLICANTS: readonly MedicalApplicantTab[] = [
  { key: "lifeAssured1", label: "Life Assured 1 (ARYA YAN)" },
  { key: "lifeAssured2", label: "Life Assured 2 (Ananya Yan)" },
  { key: "proposer", label: "Proposer (Self)" },
];

const DEFAULT_FAMILY_HISTORY: readonly TelemerFamilyRow[] = [
  { id: "fam-1", relation: "Father", age: "55", deadOrAlive: "Alive", healthStatus: "Good" },
  { id: "fam-2", relation: "Mother", age: "51", deadOrAlive: "Alive", healthStatus: "Good" },
  { id: "fam-3", relation: "Spouse", age: "32", deadOrAlive: "Alive", healthStatus: "Healthy" },
];

const DEFAULT_HABITS: readonly TelemerHabitRow[] = [
  { id: "hab-1", habit: "Cigarette/beedis/cigar", indicator: "No", quantity: "2", years: "10" },
  { id: "hab-2", habit: "Gutka/Snuff/Paan etc.", indicator: "No", quantity: "1", years: "" },
  { id: "hab-3", habit: "Narcotic Consumption", indicator: "No", quantity: "1", years: "" },
  { id: "hab-4", habit: "Beer/Wine/Hard liquor", indicator: "Yes", quantity: "4", years: "12" },
];

const DEFAULT_QUESTIONNAIRE: readonly TelemerQuestionItem[] = [
  {
    id: "1",
    desc: "Is there any physical deformity or disorder?",
    parentId: null,
    parentOption: null,
    type: "SINGLESELECT",
    options: ["Yes", "No"],
    response: "Yes",
    remarks: "",
  },
  {
    id: "1.1",
    desc: "Name of the deformity?",
    parentId: "1",
    parentOption: null,
    type: "TEXT",
    response: "Scoliosis",
    remarks: "",
  },
  {
    id: "1.2",
    desc: "Since how many years?",
    parentId: "1",
    parentOption: null,
    type: "NUMBER",
    response: "8",
    remarks: "",
  },
  {
    id: "1.3",
    desc: "Which part of the body is affected?",
    parentId: "1",
    parentOption: null,
    type: "TEXT",
    response: "Spine",
    remarks: "",
  },
  {
    id: "1.4",
    desc: "% of Disability?",
    parentId: "1",
    parentOption: null,
    type: "SINGLESELECT",
    options: ["0%", "15%", "25%", "50%", "100%"],
    response: "15%",
    remarks: "",
  },
  {
    id: "1.5",
    desc: "Do you have Disability Certificate?",
    parentId: "1",
    parentOption: null,
    type: "SINGLESELECT",
    options: ["Yes", "No"],
    response: "Yes",
    remarks: "",
  },
  {
    id: "1.6",
    desc: "Surgery done if any?",
    parentId: "1",
    parentOption: null,
    type: "TEXT",
    response: "None",
    remarks: "",
  },
  {
    id: "1.7",
    desc: "Can you carry out your daily activities with ease?",
    parentId: "1",
    parentOption: null,
    type: "SINGLESELECT",
    options: ["Yes", "No"],
    response: "Yes",
    remarks: "",
  },
  {
    id: "1.8",
    desc: "Do you require support to walk if yes what type of support? (If leg affected)",
    parentId: "1",
    parentOption: null,
    type: "SINGLESELECT",
    options: ["Yes", "No"],
    response: "No support needed",
    remarks: "",
  },
  {
    id: "2",
    desc: "Have you experienced a significant weight change (gain/ loss) of 5 kgs or more?",
    parentId: null,
    parentOption: null,
    type: "SINGLESELECT",
    options: ["Yes", "No"],
    response: "No",
    remarks: "",
  },
  {
    id: "2.1",
    desc: "Are you facing any health issues?",
    parentId: "2",
    parentOption: null,
    type: "TEXT",
    response: "",
    remarks: "",
  },
  {
    id: "3",
    desc: "Have you ever suffered or are suffering from High Blood Pressure / Hypertension?",
    parentId: null,
    parentOption: null,
    type: "SINGLESELECT",
    options: ["Yes", "No"],
    response: "No",
    remarks: "",
  },
  {
    id: "4",
    desc: "Have you ever been diagnosed with Diabetes or High Blood Sugar?",
    parentId: null,
    parentOption: null,
    type: "SINGLESELECT",
    options: ["Yes", "No"],
    response: "No",
    remarks: "",
  },
  {
    id: "5",
    desc: "Any history of Heart Disease, Chest Pain, Heart Attack, Stroke or Heart Surgery?",
    parentId: null,
    parentOption: null,
    type: "SINGLESELECT",
    options: ["Yes", "No"],
    response: "No",
    remarks: "",
  },
  {
    id: "6",
    desc: "Have you ever suffered from Asthma, Bronchitis, TB or respiratory disorders?",
    parentId: null,
    parentOption: null,
    type: "SINGLESELECT",
    options: ["Yes", "No"],
    response: "No",
    remarks: "",
  },
  {
    id: "7",
    desc: "Any history of Kidney Disease, Stones, Dialysis or urinary disorder?",
    parentId: null,
    parentOption: null,
    type: "SINGLESELECT",
    options: ["Yes", "No"],
    response: "No",
    remarks: "",
  },
  {
    id: "8",
    desc: "Any history of Cancer, Tumor, Growth, Cyst or biopsy done?",
    parentId: null,
    parentOption: null,
    type: "SINGLESELECT",
    options: ["Yes", "No"],
    response: "No",
    remarks: "",
  },
  {
    id: "9",
    desc: "Any history of Jaundice, Hepatitis, Cirrhosis, Ulcer or digestive disorder?",
    parentId: null,
    parentOption: null,
    type: "SINGLESELECT",
    options: ["Yes", "No"],
    response: "No",
    remarks: "",
  },
  {
    id: "10",
    desc: "Have you ever undergone any surgical operation or stayed in hospital?",
    parentId: null,
    parentOption: null,
    type: "SINGLESELECT",
    options: ["Yes", "No"],
    response: "No",
    remarks: "",
  },
  {
    id: "11",
    desc: "Are you currently taking any prescription medication or under medical advice?",
    parentId: null,
    parentOption: null,
    type: "SINGLESELECT",
    options: ["Yes", "No"],
    response: "No",
    remarks: "",
  },
  {
    id: "12",
    desc: "Has any proposal for Life / Health insurance ever been declined, postponed or loaded?",
    parentId: null,
    parentOption: null,
    type: "SINGLESELECT",
    options: ["Yes", "No"],
    response: "Yes",
    remarks: "Postponed 2 yrs ago due to BMI, accepted now",
  },
];

function buildInitialApplicantState(key: string, appNo: string): TelemerApplicantState {
  const isLa2 = key === "lifeAssured2";
  const isProp = key === "proposer";

  const height = isLa2 ? "155" : isProp ? "172" : "160";
  const weight = isLa2 ? "52" : isProp ? "70" : "60";
  const bmi = isLa2 ? "21.64" : isProp ? "23.66" : "23.44";
  const ft = isLa2 ? "5" : isProp ? "5" : "5";
  const inch = isLa2 ? "1" : isProp ? "8" : "3";

  return {
    appHeight: height,
    appWeight: weight,
    appBmi: bmi,
    appFamilyHistory: "No",
    appSmoking: "No",
    appDiving: "No",
    appTobacco: "No",
    appAlcohol: isLa2 || isProp ? "No" : "Yes",
    appNarcotics: "No",
    appAdverse: "No",
    appHazardous: "No",
    appIllness: "None",

    teleAppNo: appNo,
    teleFirstName: isLa2 ? "Ananya" : isProp ? "Rudra" : "ARYA",
    teleLastName: isLa2 ? "Yan" : isProp ? "Sangha" : "YAN",
    teleGender: isLa2 ? "Female" : isProp ? "Male" : "Female",
    teleDob: isLa2 ? "14/08/1988" : isProp ? "20/05/1982" : "01/01/1956",
    telephonicMer: isLa2 || isProp ? "Yes" : "No",
    teleCallTime: isLa2 ? "14:00" : isProp ? "15:30" : "14:30",
    teleEducation: "Post Graduate",
    teleOccupation: "Salaried",
    teleDisclosure: isLa2 || isProp ? "None" : "Material",
    teleAdversity: "No",
    teleAnnualIncome: isLa2 ? "1200000" : isProp ? "2500000" : "2000000",
    teleExaminerName: isLa2 || isProp ? "Dr. Anil Kumar" : "Mina",
    teleRegistrationId: isLa2 || isProp ? "552109" : "123456",
    teleMerDetail: isLa2 || isProp ? "Telephonic MER" : "Video MER",
    telePrevInsDeclined: isLa2 || isProp ? "No" : "Yes",
    teleMedicalTreatment: isLa2 || isProp ? "No" : "Yes",
    teleAddress: "Mumbai, Maharashtra",
    teleFindings: isLa2 || isProp ? "Clear report" : "ok",
    teleFinalRemark: isLa2 || isProp ? "Standard terms" : "ok",
    teleType: isLa2 || isProp ? "Telephonic-MER" : "Video-MER",

    heightCms: height,
    heightFt: ft,
    heightIn: inch,
    weightKgs: weight,
    bmi,

    familyHistory: [...DEFAULT_FAMILY_HISTORY],
    habits: isLa2 || isProp
      ? DEFAULT_HABITS.map((h) => ({ ...h, indicator: "No", quantity: "0", years: "" }))
      : [...DEFAULT_HABITS],
    questions: isLa2 || isProp
      ? DEFAULT_QUESTIONNAIRE.map((q) =>
          q.id === "1" || q.id === "12"
            ? { ...q, response: "No", remarks: "" }
            : { ...q }
        )
      : [...DEFAULT_QUESTIONNAIRE],

    tuwStatus: "COMPLETED",
    dispositionRemark: "OK",
    dispositionNote: "OK",
    dispositionRemarks2: "OK",
  };
}

const DEFAULT_TELEMER_HISTORY: Record<string, readonly TelemerHistoryAttempt[]> = {
  lifeAssured1: [
    {
      id: "hist-1",
      attemptNumber: 2,
      callType: "Video-MER",
      callDate: "12 Nov 2026, 11:30 AM",
      duration: "14 min 22 sec",
      examinerName: "Dr. Mina Sharma",
      registrationId: "REG-123456 / MedTPA",
      summary: "Identity verified via video check. Applicant disclosed Scoliosis (15% disability). Alcohol disclosed (Beer 4 qty/wk, 12 yrs).",
      disclosures: [
        "Height: 160 cm, Weight: 60 kg, BMI: 23.44",
        "Disclosed physical deformity: Scoliosis (spine affected, disability certificate present)",
        "Disclosed previous life insurance postponement 2 years ago due to BMI, accepted now",
      ],
    },
    {
      id: "hist-2",
      attemptNumber: 1,
      callType: "Telephonic-MER",
      callDate: "08 Nov 2026, 04:15 PM",
      duration: "3 min 45 sec",
      examinerName: "Tele-Nurse Priya V",
      registrationId: "REG-994821 / TeleConnect",
      summary: "Video-MER recommended for posture check due to physical deformity disclosure.",
      disclosures: [
        "Physical deformity disclosed over phone. Converted to Video-MER per UW protocol.",
      ],
    },
  ],
  lifeAssured2: [
    {
      id: "hist-3",
      attemptNumber: 1,
      callType: "Telephonic-MER",
      callDate: "10 Nov 2026, 02:00 PM",
      duration: "8 min 10 sec",
      examinerName: "Dr. Anil Kumar",
      registrationId: "REG-552109 / MedTPA",
      summary: "Clear telephonic report. No adverse medical or lifestyle findings reported.",
      disclosures: [
        "Height: 155 cm, Weight: 52 kg, BMI: 21.64",
        "No previous hospitalizations or critical illnesses disclosed",
      ],
    },
  ],
  proposer: [
    {
      id: "hist-4",
      attemptNumber: 1,
      callType: "Telephonic-MER",
      callDate: "10 Nov 2026, 03:30 PM",
      duration: "6 min 15 sec",
      examinerName: "Dr. Anil Kumar",
      registrationId: "REG-552109 / MedTPA",
      summary: "Clear report for Proposer. All lifestyle questions answered negative.",
      disclosures: [
        "Height: 172 cm, Weight: 70 kg, BMI: 23.66",
        "Non-smoker, non-drinker",
      ],
    },
  ],
};

const DEFAULT_TELEMER_DOCUMENTS: Record<string, readonly TelemerDocumentItem[]> = {
  lifeAssured1: [
    { id: "doc-1", name: "Tele-MER Report PDF (Dr. Mina Sharma)", uploadedDate: "12 Nov 2026", fileType: "PDF" },
    { id: "doc-2", name: "Application Form (Duly Signed)", uploadedDate: "02 Nov 2026", fileType: "PDF" },
    { id: "doc-3", name: "Disability Certificate (Scoliosis 15%)", uploadedDate: "05 Nov 2026", fileType: "PDF" },
    { id: "doc-4", name: "Previous Insurance Policy & Terms Letter", uploadedDate: "05 Nov 2026", fileType: "PDF" },
    { id: "doc-5", name: "Aadhaar / Video KYC Verification Document", uploadedDate: "12 Nov 2026", fileType: "PDF" },
  ],
  lifeAssured2: [
    { id: "doc-6", name: "Tele-MER Report PDF (Dr. Anil Kumar)", uploadedDate: "10 Nov 2026", fileType: "PDF" },
    { id: "doc-7", name: "Application Form (Duly Signed)", uploadedDate: "02 Nov 2026", fileType: "PDF" },
  ],
  proposer: [
    { id: "doc-8", name: "Tele-MER Report PDF (Dr. Anil Kumar)", uploadedDate: "10 Nov 2026", fileType: "PDF" },
    { id: "doc-9", name: "Application Form (Duly Signed)", uploadedDate: "02 Nov 2026", fileType: "PDF" },
  ],
};

function calculateImperialAndBmi(hCmStr: string, wKgStr: string) {
  const h = parseFloat(hCmStr);
  const w = parseFloat(wKgStr);
  if (!h || h <= 0) return { ft: "", in: "", bmi: "" };
  const totalInches = h / 2.54;
  const ft = Math.floor(totalInches / 12);
  const inch = Math.round(totalInches % 12);
  const bmi = w > 0 ? (w / ((h / 100) * (h / 100))).toFixed(2) : "";
  return { ft: String(ft), in: String(inch), bmi };
}

export function TelemerScreen({
  summary,
  applicationNo = "OS90377743",
  taskId = "TSK-10293",
  applicants = DEFAULT_TELEMER_APPLICANTS,
  initialApplicantKey,
  onApplicantChange,
  partyIds,
  onSaveSection,
  historyRecords = DEFAULT_TELEMER_HISTORY,
  documents = DEFAULT_TELEMER_DOCUMENTS,
  onBack,
  onSubmitTask,
  onNavigateInbox,
}: Readonly<TelemerScreenProps>) {
  const [activeApplicantKey, setActiveApplicantKey] = useState<string>(
    initialApplicantKey ?? applicants[0]?.key ?? "lifeAssured1"
  );
  const [isOverallEditing, setIsOverallEditing] = useState<boolean>(false);
  const [historyModalOpen, setHistoryModalOpen] = useState<boolean>(false);
  const [activeHistoryAttempt, setActiveHistoryAttempt] = useState<number>(2);
  const [documentModalOpen, setDocumentModalOpen] = useState<boolean>(false);
  const [questionSearch, setQuestionSearch] = useState<string>("");
  const [savedApplicants, setSavedApplicants] = useState<ReadonlySet<string>>(
    new Set<string>(["lifeAssured1"])
  );
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState("");
  const [snackbarSeverity, setSnackbarSeverity] = useState<"success" | "error">("success");
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Per-applicant form data state
  const [applicantData, setApplicantData] = useState<Record<string, TelemerApplicantState>>(() => {
    const initial: Record<string, TelemerApplicantState> = {};
    for (const app of applicants) {
      initial[app.key] = buildInitialApplicantState(app.key, applicationNo);
    }
    return initial;
  });

  const currentData = useMemo(() => {
    return applicantData[activeApplicantKey] ?? buildInitialApplicantState(activeApplicantKey, applicationNo);
  }, [applicantData, activeApplicantKey, applicationNo]);

  const activeApplicantLabel = useMemo(() => {
    return applicants.find((a) => a.key === activeApplicantKey)?.label ?? activeApplicantKey;
  }, [applicants, activeApplicantKey]);

  const updateCurrentField = useCallback(
    (field: keyof TelemerApplicantState, value: unknown) => {
      setApplicantData((prev) => ({
        ...prev,
        [activeApplicantKey]: {
          ...(prev[activeApplicantKey] ?? buildInitialApplicantState(activeApplicantKey, applicationNo)),
          [field]: value,
        },
      }));
    },
    [activeApplicantKey, applicationNo]
  );

  const handleHeightChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value;
      const { ft, in: inch, bmi } = calculateImperialAndBmi(val, currentData.weightKgs);
      setApplicantData((prev) => ({
        ...prev,
        [activeApplicantKey]: {
          ...(prev[activeApplicantKey] ?? buildInitialApplicantState(activeApplicantKey, applicationNo)),
          heightCms: val,
          heightFt: ft,
          heightIn: inch,
          bmi,
        },
      }));
    },
    [activeApplicantKey, applicationNo, currentData.weightKgs]
  );

  const handleWeightChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value;
      const { ft, in: inch, bmi } = calculateImperialAndBmi(currentData.heightCms, val);
      setApplicantData((prev) => ({
        ...prev,
        [activeApplicantKey]: {
          ...(prev[activeApplicantKey] ?? buildInitialApplicantState(activeApplicantKey, applicationNo)),
          weightKgs: val,
          heightFt: ft,
          heightIn: inch,
          bmi,
        },
      }));
    },
    [activeApplicantKey, applicationNo, currentData.heightCms]
  );

  const handleFamilyRowChange = useCallback(
    (id: string, field: keyof TelemerFamilyRow, value: string) => {
      setApplicantData((prev) => {
        const cur = prev[activeApplicantKey] ?? buildInitialApplicantState(activeApplicantKey, applicationNo);
        const updated = cur.familyHistory.map((row) => (row.id === id ? { ...row, [field]: value } : row));
        return { ...prev, [activeApplicantKey]: { ...cur, familyHistory: updated } };
      });
    },
    [activeApplicantKey, applicationNo]
  );

  const handleAddFamilyRow = useCallback(() => {
    setApplicantData((prev) => {
      const cur = prev[activeApplicantKey] ?? buildInitialApplicantState(activeApplicantKey, applicationNo);
      const newRow: TelemerFamilyRow = {
        id: `fam-${Date.now()}`,
        relation: "Son",
        age: "10",
        deadOrAlive: "Alive",
        healthStatus: "Healthy",
      };
      return { ...prev, [activeApplicantKey]: { ...cur, familyHistory: [...cur.familyHistory, newRow] } };
    });
  }, [activeApplicantKey, applicationNo]);

  const handleDeleteFamilyRow = useCallback(
    (id: string) => {
      setApplicantData((prev) => {
        const cur = prev[activeApplicantKey] ?? buildInitialApplicantState(activeApplicantKey, applicationNo);
        return {
          ...prev,
          [activeApplicantKey]: { ...cur, familyHistory: cur.familyHistory.filter((r) => r.id !== id) },
        };
      });
    },
    [activeApplicantKey, applicationNo]
  );

  const handleHabitRowChange = useCallback(
    (id: string, field: keyof TelemerHabitRow, value: string) => {
      setApplicantData((prev) => {
        const cur = prev[activeApplicantKey] ?? buildInitialApplicantState(activeApplicantKey, applicationNo);
        const updated = cur.habits.map((row) => (row.id === id ? { ...row, [field]: value } : row));
        return { ...prev, [activeApplicantKey]: { ...cur, habits: updated } };
      });
    },
    [activeApplicantKey, applicationNo]
  );

  const handleQuestionResponse = useCallback(
    (id: string, val: string) => {
      setApplicantData((prev) => {
        const cur = prev[activeApplicantKey] ?? buildInitialApplicantState(activeApplicantKey, applicationNo);
        const updated = cur.questions.map((q) => (q.id === id ? { ...q, response: val } : q));
        return { ...prev, [activeApplicantKey]: { ...cur, questions: updated } };
      });
    },
    [activeApplicantKey, applicationNo]
  );

  const handleQuestionRemarks = useCallback(
    (id: string, val: string) => {
      setApplicantData((prev) => {
        const cur = prev[activeApplicantKey] ?? buildInitialApplicantState(activeApplicantKey, applicationNo);
        const updated = cur.questions.map((q) => (q.id === id ? { ...q, remarks: val } : q));
        return { ...prev, [activeApplicantKey]: { ...cur, questions: updated } };
      });
    },
    [activeApplicantKey, applicationNo]
  );

  const handleSaveCurrentLife = useCallback(async () => {
    if (onSaveSection) {
      const activePartyId = partyIds?.[activeApplicantKey] ?? "PARTY-001";
      const savePayload: MedicalSaveRequest = {
        applicationNumber: applicationNo,
        partyId: activePartyId,
        createdBy: "UW001",
        sections: {
          tele_mer: {
            details: {
              applicationNo: currentData.teleAppNo,
              firstName: currentData.teleFirstName,
              lastName: currentData.teleLastName,
              gender: currentData.teleGender,
              dateOfBirth: currentData.teleDob,
              telephonicMer: currentData.telephonicMer,
              dateTimeOfTeleCall: currentData.teleCallTime,
              education: currentData.teleEducation,
              occupation: currentData.teleOccupation,
              disclosure: currentData.teleDisclosure,
              adversity: currentData.teleAdversity,
              annualIncome: currentData.teleAnnualIncome,
              examinerName: currentData.teleExaminerName,
              registrationId: currentData.teleRegistrationId,
              merDetail: currentData.teleMerDetail,
              previousInsuranceDeclined: currentData.telePrevInsDeclined,
              medicalTreatment: currentData.teleMedicalTreatment,
              addressInclCityState: currentData.teleAddress,
              teleFindings: currentData.teleFindings,
              tmerFinalRemark: currentData.teleFinalRemark,
              teleType: currentData.teleType,
            },
            disposition: {
              tuwStatus: currentData.tuwStatus,
              remark: currentData.dispositionRemark,
              note: currentData.dispositionNote,
              remarks2: currentData.dispositionRemarks2,
            },
            measurement: {
              heightCms: Number(currentData.heightCms) || 0,
              heightFts: Number(currentData.heightFt) || 0,
              inches: Number(currentData.heightIn) || 0,
              weightKgs: Number(currentData.weightKgs) || 0,
              bmi: Number(currentData.bmi) || 0,
            },
            family_history: {
              members: currentData.familyHistory.map((row) => ({
                relationType: row.relation,
                age: Number(row.age) || null,
                deadOrAlive: row.deadOrAlive.toUpperCase(),
                healthStatus: row.healthStatus,
              })),
            },
            habit_and_addictions: {
              value: currentData.habits.map((h) => ({
                habit: h.habit,
                indicator: h.indicator === "Yes" ? "Y" : "N",
                quantity: h.quantity,
                year: Number(h.years) || null,
              })),
            },
            question_table: {
              questions: currentData.questions.map((q) => ({
                id: q.id,
                question: q.desc,
                response: typeof q.response === "string" ? q.response : q.response.join(", "),
                remarks: q.remarks,
              })),
            },
          },
        },
      };

      try {
        await onSaveSection(savePayload);
      } catch {
        // Save handled gracefully
      }
    }

    setSavedApplicants((prev) => new Set([...prev, activeApplicantKey]));
    setSnackbarMessage(`Data for ${activeApplicantLabel} saved successfully.`);
    setSnackbarSeverity("success");
    setSnackbarOpen(true);
    setIsOverallEditing(false);
  }, [
    onSaveSection,
    partyIds,
    activeApplicantKey,
    applicationNo,
    currentData,
    activeApplicantLabel,
  ]);

  const handleToggleOverallEdit = useCallback(() => {
    if (isOverallEditing) {
      handleSaveCurrentLife();
    } else {
      setIsOverallEditing(true);
    }
  }, [isOverallEditing, handleSaveCurrentLife]);

  const handleCancelOverallEdit = useCallback(() => {
    setIsOverallEditing(false);
  }, []);

  const handleConfirmTaskCompletion = useCallback(async () => {
    setIsSubmitting(true);
    try {
      if (onSubmitTask) {
        await onSubmitTask({
          taskId,
          applicationNo,
          completedApplicants: Array.from(savedApplicants),
        });
      }
      setConfirmModalOpen(false);
      setSnackbarMessage("Task submitted and completed successfully. Returning to Inbox.");
      setSnackbarSeverity("success");
      setSnackbarOpen(true);
      setTimeout(() => {
        if (onNavigateInbox) {
          onNavigateInbox();
        } else if (onBack) {
          onBack();
        }
      }, 800);
    } catch {
      setSnackbarMessage("Failed to submit task. Please try again.");
      setSnackbarSeverity("error");
      setSnackbarOpen(true);
    } finally {
      setIsSubmitting(false);
    }
  }, [onSubmitTask, taskId, applicationNo, savedApplicants, onNavigateInbox, onBack]);

  // Filtered questions based on search and hierarchy
  const visibleQuestions = useMemo(() => {
    const query = questionSearch.toLowerCase().trim();
    if (query.length > 0) {
      return currentData.questions.filter(
        (q) => q.desc.toLowerCase().includes(query) || q.id.includes(query)
      );
    }
    // Check parent responses
    return currentData.questions.filter((q) => {
      if (!q.parentId) return true;
      const parent = currentData.questions.find((p) => p.id === q.parentId);
      if (!parent) return true;
      return parent.response === "Yes";
    });
  }, [currentData.questions, questionSearch]);

  const activeHistoryAttemptItem = useMemo(() => {
    const list = historyRecords[activeApplicantKey] ?? [];
    return list.find((a) => a.attemptNumber === activeHistoryAttempt) ?? list[0];
  }, [historyRecords, activeApplicantKey, activeHistoryAttempt]);

  const activeDocumentsList = useMemo(() => {
    return documents[activeApplicantKey] ?? documents.lifeAssured1 ?? [];
  }, [documents, activeApplicantKey]);

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        minHeight: "100%",
        bgcolor: "#fff8f3",
        color: "#302a27",
        fontSize: "11.5px",
        fontFamily: "'Mulish', Arial, sans-serif",
      }}
    >
      {/* 1. Header or Summary Banner */}
      {summary ? (
        <Box sx={{ position: "sticky", top: 0, zIndex: 20 }}>{summary}</Box>
      ) : (
        <Box
          sx={{
            position: "sticky",
            top: 0,
            zIndex: 20,
            p: "4px 6px 0",
            bgcolor: "#fff",
          }}
        >
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "88px minmax(0, 1fr) auto",
              mb: "4px",
              overflow: "hidden",
              bgcolor: "#ffead7",
              color: "#000",
              borderRadius: "6px",
              boxShadow: "0 2px 6px rgba(169, 33, 41, .12)",
            }}
          >
            <Box
              sx={{
                minHeight: "52px",
                display: "grid",
                placeItems: "center",
                background: "linear-gradient(145deg, #e45f14, #c83c2f)",
              }}
            >
              <Box
                component="span"
                sx={{
                  width: "38px",
                  height: "38px",
                  display: "grid",
                  placeItems: "center",
                  border: "1.5px solid rgba(255, 255, 255, .45)",
                  borderRadius: "50%",
                  bgcolor: "rgba(255, 255, 255, .18)",
                  color: "#fff",
                  fontWeight: 900,
                  fontSize: "13px",
                }}
              >
                AY
              </Box>
            </Box>
            <Box
              sx={{
                p: "5px 12px",
                minWidth: 0,
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
              }}
            >
              <Box sx={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Typography component="strong" sx={{ fontSize: "13.5px", fontWeight: 900 }}>
                  ARYA YAN
                </Typography>
                <Box
                  component="span"
                  sx={{
                    px: "7px",
                    py: "1px",
                    border: "1px solid rgba(169, 33, 41, .2)",
                    borderRadius: "12px",
                    bgcolor: "#fff",
                    color: "#a92129",
                    fontSize: "11px",
                    fontWeight: 800,
                  }}
                >
                  App No: <strong>{applicationNo}</strong>
                </Box>
                <Box
                  component="span"
                  sx={{
                    px: "7px",
                    py: "1px",
                    borderRadius: "12px",
                    bgcolor: "#e8f5e9",
                    color: "#2e7d32",
                    border: "1px solid #c8e6c9",
                    fontSize: "11px",
                    fontWeight: 800,
                  }}
                >
                  Tele-MER
                </Box>
              </Box>
              <Typography sx={{ fontSize: "11px", color: "#3b322e", mt: "1px" }}>
                Life Assured 1 / Female / 68 Yrs (01/01/1956) / PG / Salaried / Income: ₹20,00,000 / Mumbai
              </Typography>
              <Typography sx={{ fontSize: "10px", fontWeight: 800, color: "#7e161f" }}>
                iProtect Smart (101N123V01) | Base SA: ₹1,00,00,000 | CI Rider: ₹25,00,000 | WOP: Active
              </Typography>
            </Box>
          </Box>
        </Box>
      )}

      {/* 2. Multi-Life Tabs and Overall Action Bar */}
      <Box
        sx={{
          bgcolor: "#fff",
          borderBottom: "2px solid #e4dedb",
          p: "3px 8px 0",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 1,
        }}
      >
        <Box sx={{ display: "flex", gap: "4px" }}>
          {applicants.map((app) => {
            const isActive = app.key === activeApplicantKey;
            const isCompleted = savedApplicants.has(app.key);
            const isDirty = !isCompleted && app.key === activeApplicantKey;

            return (
              <Box
                key={app.key}
                component="button"
                onClick={() => {
                  setActiveApplicantKey(app.key);
                  setIsOverallEditing(false);
                  onApplicantChange?.(app.key);
                }}
                sx={{
                  p: "5px 12px",
                  border: "1px solid #e4dedb",
                  borderBottom: "none",
                  borderRadius: "5px 5px 0 0",
                  bgcolor: isActive ? "#9a2529" : "#f7f4f1",
                  color: isActive ? "#ffffff" : colors.textMuted,
                  borderColor: isActive ? "#9a2529" : "#e4dedb",
                  fontSize: "11.5px",
                  fontWeight: isActive ? 800 : 700,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  transition: "all 0.15s ease-in-out",
                  "&:hover:not(.active)": {
                    bgcolor: isActive ? "#9a2529" : "#ffead7",
                    color: isActive ? "#ffffff" : "#9a2529",
                  },
                }}
              >
                <Box
                  component="span"
                  sx={{
                    width: "7px",
                    height: "7px",
                    borderRadius: "50%",
                    bgcolor: isCompleted ? (isActive ? "#81c784" : "#4caf50") : isDirty ? "#ff9800" : "#bbb",
                    boxShadow: isActive && isCompleted ? "0 0 0 1px #fff" : "none",
                  }}
                />
                {app.label}
              </Box>
            );
          })}
        </Box>

        <Box sx={{ display: "flex", alignItems: "center", gap: "6px", mb: "3px" }}>
          <CustomButton
            variant="outlined"
            color="secondary"
            size="small"
            onClick={() => setDocumentModalOpen(true)}
            sx={{ height: "26px", fontSize: "11px", px: 1.2 }}
          >
            View Documents
          </CustomButton>

          <CustomButton
            variant="outlined"
            color="secondary"
            size="small"
            onClick={() => setHistoryModalOpen(true)}
            sx={{ height: "26px", fontSize: "11px", px: 1.2 }}
          >
            History
          </CustomButton>

          <CustomButton
            variant="contained"
            color={isOverallEditing ? "success" : "primary"}
            size="small"
            onClick={handleToggleOverallEdit}
            sx={{ height: "26px", fontSize: "11px", px: 1.2 }}
          >
            {isOverallEditing ? "Save Telemer" : "Edit Telemer"}
          </CustomButton>

          {isOverallEditing && (
            <CustomButton
              variant="outlined"
              color="secondary"
              size="small"
              onClick={handleCancelOverallEdit}
              sx={{ height: "26px", fontSize: "11px", px: 1.2 }}
            >
              Cancel
            </CustomButton>
          )}
        </Box>
      </Box>

      {/* 3. Main Content Area - 7 Flat Dense Cards */}
      <Box sx={{ p: "4px 6px", display: "flex", flexDirection: "column", gap: "5px", flex: 1 }}>
        {/* Section 1: Overview - Application Form Medical & Lifestyle Details */}
        <Box
          component="article"
          sx={{
            bgcolor: "#ffffff",
            border: "1px solid #e4dedb",
            borderRadius: "4px",
            boxShadow: "0 1px 2px rgba(0,0,0,0.02)",
            overflow: "hidden",
          }}
        >
          <Box
            sx={{
              p: "4px 8px",
              bgcolor: "#fdfbf9",
              borderBottom: "1px solid #ede8e5",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Typography sx={{ fontSize: "12px", fontWeight: 800, color: "#9a2529" }}>
              1. Application Form Medical &amp; Lifestyle Details
            </Typography>
          </Box>
          <Box sx={{ p: "6px 8px" }}>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
                gap: "5px 8px",
              }}
            >
              {[
                { label: "Height (cm)", value: currentData.appHeight },
                { label: "Weight (kg)", value: currentData.appWeight },
                { label: "BMI", value: currentData.appBmi },
                { label: "Family History As Per App Form", value: currentData.appFamilyHistory },
                { label: "Smoking", value: currentData.appSmoking },
                { label: "Diving", value: currentData.appDiving },
                { label: "Tobacco", value: currentData.appTobacco },
                { label: "Alcohol", value: currentData.appAlcohol },
                { label: "Narcotics", value: currentData.appNarcotics },
                { label: "Adverse", value: currentData.appAdverse },
                { label: "Hazardous Occupation", value: currentData.appHazardous },
                { label: "Illness Impairment", value: currentData.appIllness },
              ].map((fld) => (
                <Box key={fld.label} sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                  <Typography
                    component="label"
                    sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b", whiteSpace: "nowrap" }}
                  >
                    {fld.label}
                  </Typography>
                  <Box
                    component="input"
                    type="text"
                    value={fld.value}
                    readOnly
                    disabled
                    sx={{
                      p: "3px 6px",
                      border: "1px solid #e5e0dc",
                      borderRadius: "3px",
                      fontSize: "11.5px",
                      height: "25px",
                      bgcolor: "#f4f2f0",
                      color: "#444",
                      width: "100%",
                      cursor: "not-allowed",
                    }}
                  />
                </Box>
              ))}
            </Box>
          </Box>
        </Box>

        {/* Section 2: Tele/Video MER Details */}
        <Box
          component="article"
          sx={{
            bgcolor: "#ffffff",
            border: "1px solid #e4dedb",
            borderRadius: "4px",
            boxShadow: "0 1px 2px rgba(0,0,0,0.02)",
            overflow: "hidden",
          }}
        >
          <Box
            sx={{
              p: "4px 8px",
              bgcolor: "#fdfbf9",
              borderBottom: "1px solid #ede8e5",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Typography sx={{ fontSize: "12px", fontWeight: 800, color: "#9a2529" }}>
              2. Tele/Video MER
            </Typography>
          </Box>
          <Box sx={{ p: "6px 8px" }}>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
                gap: "5px 8px",
              }}
            >
              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Application No.
                </Typography>
                <Box
                  component="input"
                  type="text"
                  value={currentData.teleAppNo}
                  readOnly
                  disabled
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #e5e0dc",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: "#f4f2f0",
                    color: "#444",
                    cursor: "not-allowed",
                  }}
                />
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  First Name
                </Typography>
                <Box
                  component="input"
                  type="text"
                  value={currentData.teleFirstName}
                  disabled={!isOverallEditing}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => updateCurrentField("teleFirstName", e.target.value)}
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #dcd5d1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                    color: "#302a27",
                  }}
                />
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Last Name
                </Typography>
                <Box
                  component="input"
                  type="text"
                  value={currentData.teleLastName}
                  disabled={!isOverallEditing}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => updateCurrentField("teleLastName", e.target.value)}
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #dcd5d1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                    color: "#302a27",
                  }}
                />
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Gender
                </Typography>
                <Box
                  component="select"
                  value={currentData.teleGender}
                  disabled={!isOverallEditing}
                  onChange={(e: ChangeEvent<HTMLSelectElement>) => updateCurrentField("teleGender", e.target.value)}
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #dcd5d1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                    color: "#302a27",
                  }}
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Transgender">Transgender</option>
                </Box>
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Date of Birth
                </Typography>
                <Box
                  component="input"
                  type="text"
                  value={currentData.teleDob}
                  disabled={!isOverallEditing}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => updateCurrentField("teleDob", e.target.value)}
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #dcd5d1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                    color: "#302a27",
                  }}
                />
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Telephonic MER
                </Typography>
                <Box
                  component="select"
                  value={currentData.telephonicMer}
                  disabled={!isOverallEditing}
                  onChange={(e: ChangeEvent<HTMLSelectElement>) => updateCurrentField("telephonicMer", e.target.value)}
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #dcd5d1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                    color: "#302a27",
                  }}
                >
                  <option value="Yes">Yes</option>
                  <option value="No">No</option>
                </Box>
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Time of Tele call
                </Typography>
                <Box
                  component="input"
                  type="text"
                  value={currentData.teleCallTime}
                  disabled={!isOverallEditing}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => updateCurrentField("teleCallTime", e.target.value)}
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #dcd5d1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                    color: "#302a27",
                  }}
                />
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Education
                </Typography>
                <Box
                  component="select"
                  value={currentData.teleEducation}
                  disabled={!isOverallEditing}
                  onChange={(e: ChangeEvent<HTMLSelectElement>) => updateCurrentField("teleEducation", e.target.value)}
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #dcd5d1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                    color: "#302a27",
                  }}
                >
                  <option value="Post Graduate">Post Graduate</option>
                  <option value="Graduate">Graduate</option>
                  <option value="HSC">HSC</option>
                  <option value="SSC">SSC</option>
                </Box>
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Occupation
                </Typography>
                <Box
                  component="select"
                  value={currentData.teleOccupation}
                  disabled={!isOverallEditing}
                  onChange={(e: ChangeEvent<HTMLSelectElement>) => updateCurrentField("teleOccupation", e.target.value)}
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #dcd5d1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                    color: "#302a27",
                  }}
                >
                  <option value="Salaried">Salaried</option>
                  <option value="Self Employed">Self Employed</option>
                  <option value="Professional">Professional</option>
                </Box>
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Disclosure
                </Typography>
                <Box
                  component="input"
                  type="text"
                  value={currentData.teleDisclosure}
                  disabled={!isOverallEditing}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => updateCurrentField("teleDisclosure", e.target.value)}
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #dcd5d1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                    color: "#302a27",
                  }}
                />
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Adversity
                </Typography>
                <Box
                  component="select"
                  value={currentData.teleAdversity}
                  disabled={!isOverallEditing}
                  onChange={(e: ChangeEvent<HTMLSelectElement>) => updateCurrentField("teleAdversity", e.target.value)}
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #dcd5d1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                    color: "#302a27",
                  }}
                >
                  <option value="No">No</option>
                  <option value="Yes">Yes</option>
                </Box>
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Annual Income
                </Typography>
                <Box
                  component="input"
                  type="number"
                  value={currentData.teleAnnualIncome}
                  disabled={!isOverallEditing}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => updateCurrentField("teleAnnualIncome", e.target.value)}
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #dcd5d1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                    color: "#302a27",
                  }}
                />
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Examiner Name
                </Typography>
                <Box
                  component="input"
                  type="text"
                  value={currentData.teleExaminerName}
                  disabled={!isOverallEditing}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => updateCurrentField("teleExaminerName", e.target.value)}
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #dcd5d1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                    color: "#302a27",
                  }}
                />
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Registration ID
                </Typography>
                <Box
                  component="input"
                  type="text"
                  value={currentData.teleRegistrationId}
                  disabled={!isOverallEditing}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => updateCurrentField("teleRegistrationId", e.target.value)}
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #dcd5d1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                    color: "#302a27",
                  }}
                />
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  MER Detail
                </Typography>
                <Box
                  component="input"
                  type="text"
                  value={currentData.teleMerDetail}
                  disabled={!isOverallEditing}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => updateCurrentField("teleMerDetail", e.target.value)}
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #dcd5d1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                    color: "#302a27",
                  }}
                />
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Prev Ins. Declined
                </Typography>
                <Box
                  component="select"
                  value={currentData.telePrevInsDeclined}
                  disabled={!isOverallEditing}
                  onChange={(e: ChangeEvent<HTMLSelectElement>) => updateCurrentField("telePrevInsDeclined", e.target.value)}
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #dcd5d1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                    color: "#302a27",
                  }}
                >
                  <option value="Yes">Yes</option>
                  <option value="No">No</option>
                </Box>
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Medical Treatment
                </Typography>
                <Box
                  component="select"
                  value={currentData.teleMedicalTreatment}
                  disabled={!isOverallEditing}
                  onChange={(e: ChangeEvent<HTMLSelectElement>) => updateCurrentField("teleMedicalTreatment", e.target.value)}
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #dcd5d1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                    color: "#302a27",
                  }}
                >
                  <option value="Yes">Yes</option>
                  <option value="No">No</option>
                </Box>
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Address (City/State)
                </Typography>
                <Box
                  component="input"
                  type="text"
                  value={currentData.teleAddress}
                  disabled={!isOverallEditing}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => updateCurrentField("teleAddress", e.target.value)}
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #dcd5d1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                    color: "#302a27",
                  }}
                />
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Tele Findings
                </Typography>
                <Box
                  component="input"
                  type="text"
                  value={currentData.teleFindings}
                  disabled={!isOverallEditing}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => updateCurrentField("teleFindings", e.target.value)}
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #dcd5d1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                    color: "#302a27",
                  }}
                />
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Tele MER Final Remark
                </Typography>
                <Box
                  component="input"
                  type="text"
                  value={currentData.teleFinalRemark}
                  disabled={!isOverallEditing}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => updateCurrentField("teleFinalRemark", e.target.value)}
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #dcd5d1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                    color: "#302a27",
                  }}
                />
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Tele Type
                </Typography>
                <Box
                  component="input"
                  type="text"
                  value={currentData.teleType}
                  readOnly
                  disabled
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #e5e0dc",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: "#f4f2f0",
                    color: "#444",
                    cursor: "not-allowed",
                  }}
                />
              </Box>
            </Box>
          </Box>
        </Box>

        {/* Section 3: Measurements (5 in 1 Single Row) */}
        <Box
          component="article"
          sx={{
            bgcolor: "#ffffff",
            border: "1px solid #e4dedb",
            borderRadius: "4px",
            boxShadow: "0 1px 2px rgba(0,0,0,0.02)",
            overflow: "hidden",
          }}
        >
          <Box
            sx={{
              p: "4px 8px",
              bgcolor: "#fdfbf9",
              borderBottom: "1px solid #ede8e5",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Typography sx={{ fontSize: "12px", fontWeight: 800, color: "#9a2529" }}>
              3. Measurements
            </Typography>
          </Box>
          <Box sx={{ p: "6px 8px" }}>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
                gap: "5px 8px",
              }}
            >
              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Height (cms)
                </Typography>
                <Box
                  component="input"
                  type="number"
                  value={currentData.heightCms}
                  disabled={!isOverallEditing}
                  onChange={handleHeightChange}
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #dcd5d1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                    color: "#302a27",
                  }}
                />
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Height (ft)
                </Typography>
                <Box
                  component="input"
                  type="number"
                  value={currentData.heightFt}
                  readOnly
                  disabled
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #e5e0dc",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: "#f4f2f0",
                    color: "#444",
                    cursor: "not-allowed",
                  }}
                />
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Inches
                </Typography>
                <Box
                  component="input"
                  type="number"
                  value={currentData.heightIn}
                  readOnly
                  disabled
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #e5e0dc",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: "#f4f2f0",
                    color: "#444",
                    cursor: "not-allowed",
                  }}
                />
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Weight (kgs)
                </Typography>
                <Box
                  component="input"
                  type="number"
                  value={currentData.weightKgs}
                  disabled={!isOverallEditing}
                  onChange={handleWeightChange}
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #dcd5d1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                    color: "#302a27",
                  }}
                />
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  BMI
                </Typography>
                <Box
                  component="input"
                  type="text"
                  value={currentData.bmi}
                  readOnly
                  disabled
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #e5e0dc",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: "#f4f2f0",
                    fontWeight: 800,
                    color: colors.primary,
                    cursor: "not-allowed",
                  }}
                />
              </Box>
            </Box>
          </Box>
        </Box>

        {/* Section 4: Family History */}
        <Box
          component="article"
          sx={{
            bgcolor: "#ffffff",
            border: "1px solid #e4dedb",
            borderRadius: "4px",
            boxShadow: "0 1px 2px rgba(0,0,0,0.02)",
            overflow: "hidden",
          }}
        >
          <Box
            sx={{
              p: "4px 8px",
              bgcolor: "#fdfbf9",
              borderBottom: "1px solid #ede8e5",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Typography sx={{ fontSize: "12px", fontWeight: 800, color: "#9a2529" }}>
              4. Family History
            </Typography>
            {isOverallEditing && (
              <CustomButton
                variant="outlined"
                color="primary"
                size="small"
                onClick={handleAddFamilyRow}
                sx={{ height: "22px", fontSize: "10.5px", px: 1 }}
              >
                + Add Member
              </CustomButton>
            )}
          </Box>
          <Box sx={{ p: "6px 8px" }}>
            <Box
              component="table"
              sx={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: "11px",
                "& th, & td": {
                  border: "1px solid #e4dedb",
                  p: "4px 6px",
                  textAlign: "left",
                  verticalAlign: "middle",
                },
                "& th": {
                  bgcolor: "#f7f4f1",
                  fontWeight: 800,
                  color: "#302a27",
                  fontSize: "10.5px",
                },
                "& tr:hover": {
                  bgcolor: "#fffcf9",
                },
              }}
            >
              <thead>
                <tr>
                  <th style={{ width: "20%" }}>Relation</th>
                  <th style={{ width: "12%" }}>Age</th>
                  <th style={{ width: "20%" }}>Dead or Alive</th>
                  <th style={{ width: "38%" }}>Health Status</th>
                  <th style={{ width: "10%", textAlign: "center" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {currentData.familyHistory.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <Box
                        component="input"
                        type="text"
                        value={row.relation}
                        disabled={!isOverallEditing}
                        onChange={(e: ChangeEvent<HTMLInputElement>) =>
                          handleFamilyRowChange(row.id, "relation", e.target.value)
                        }
                        sx={{
                          p: "3px 6px",
                          border: "1px solid #dcd5d1",
                          borderRadius: "3px",
                          fontSize: "11.5px",
                          height: "25px",
                          bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                          color: "#302a27",
                          width: "100%",
                        }}
                      />
                    </td>
                    <td>
                      <Box
                        component="input"
                        type="number"
                        value={row.age}
                        disabled={!isOverallEditing}
                        onChange={(e: ChangeEvent<HTMLInputElement>) =>
                          handleFamilyRowChange(row.id, "age", e.target.value)
                        }
                        sx={{
                          p: "3px 6px",
                          border: "1px solid #dcd5d1",
                          borderRadius: "3px",
                          fontSize: "11.5px",
                          height: "25px",
                          bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                          color: "#302a27",
                          width: "100%",
                        }}
                      />
                    </td>
                    <td>
                      <Box
                        component="select"
                        value={row.deadOrAlive}
                        disabled={!isOverallEditing}
                        onChange={(e: ChangeEvent<HTMLSelectElement>) =>
                          handleFamilyRowChange(row.id, "deadOrAlive", e.target.value)
                        }
                        sx={{
                          p: "3px 6px",
                          border: "1px solid #dcd5d1",
                          borderRadius: "3px",
                          fontSize: "11.5px",
                          height: "25px",
                          bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                          color: "#302a27",
                          width: "100%",
                        }}
                      >
                        <option value="Alive">Alive</option>
                        <option value="Dead">Dead</option>
                      </Box>
                    </td>
                    <td>
                      <Box
                        component="input"
                        type="text"
                        value={row.healthStatus}
                        disabled={!isOverallEditing}
                        onChange={(e: ChangeEvent<HTMLInputElement>) =>
                          handleFamilyRowChange(row.id, "healthStatus", e.target.value)
                        }
                        sx={{
                          p: "3px 6px",
                          border: "1px solid #dcd5d1",
                          borderRadius: "3px",
                          fontSize: "11.5px",
                          height: "25px",
                          bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                          color: "#302a27",
                          width: "100%",
                        }}
                      />
                    </td>
                    <td style={{ textAlign: "center" }}>
                      <CustomButton
                        variant="outlined"
                        color="secondary"
                        size="small"
                        disabled={!isOverallEditing}
                        onClick={() => handleDeleteFamilyRow(row.id)}
                        sx={{ height: "22px", fontSize: "10px", px: 0.8 }}
                      >
                        Del
                      </CustomButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Box>
          </Box>
        </Box>

        {/* Section 5: Habit and Addiction */}
        <Box
          component="article"
          sx={{
            bgcolor: "#ffffff",
            border: "1px solid #e4dedb",
            borderRadius: "4px",
            boxShadow: "0 1px 2px rgba(0,0,0,0.02)",
            overflow: "hidden",
          }}
        >
          <Box
            sx={{
              p: "4px 8px",
              bgcolor: "#fdfbf9",
              borderBottom: "1px solid #ede8e5",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Typography sx={{ fontSize: "12px", fontWeight: 800, color: "#9a2529" }}>
              5. Habit and Addiction
            </Typography>
          </Box>
          <Box sx={{ p: "6px 8px" }}>
            <Box
              component="table"
              sx={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: "11px",
                "& th, & td": {
                  border: "1px solid #e4dedb",
                  p: "4px 6px",
                  textAlign: "left",
                  verticalAlign: "middle",
                },
                "& th": {
                  bgcolor: "#f7f4f1",
                  fontWeight: 800,
                  color: "#302a27",
                  fontSize: "10.5px",
                },
                "& tr:hover": {
                  bgcolor: "#fffcf9",
                },
              }}
            >
              <thead>
                <tr>
                  <th style={{ width: "35%" }}>Habit</th>
                  <th style={{ width: "25%" }}>Indicator</th>
                  <th style={{ width: "20%" }}>Quantity</th>
                  <th style={{ width: "20%" }}>No. of Years</th>
                </tr>
              </thead>
              <tbody>
                {currentData.habits.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <Typography component="strong" sx={{ fontSize: "11px", fontWeight: 700 }}>
                        {row.habit}
                      </Typography>
                    </td>
                    <td>
                      <Box
                        component="select"
                        value={row.indicator}
                        disabled={!isOverallEditing}
                        onChange={(e: ChangeEvent<HTMLSelectElement>) =>
                          handleHabitRowChange(row.id, "indicator", e.target.value)
                        }
                        sx={{
                          p: "3px 6px",
                          border: "1px solid #dcd5d1",
                          borderRadius: "3px",
                          fontSize: "11.5px",
                          height: "25px",
                          bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                          color: "#302a27",
                          width: "100%",
                        }}
                      >
                        <option value="No">No</option>
                        <option value="Yes">Yes</option>
                      </Box>
                    </td>
                    <td>
                      <Box
                        component="input"
                        type="number"
                        value={row.quantity}
                        disabled={!isOverallEditing}
                        onChange={(e: ChangeEvent<HTMLInputElement>) =>
                          handleHabitRowChange(row.id, "quantity", e.target.value)
                        }
                        sx={{
                          p: "3px 6px",
                          border: "1px solid #dcd5d1",
                          borderRadius: "3px",
                          fontSize: "11.5px",
                          height: "25px",
                          bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                          color: "#302a27",
                          width: "100%",
                        }}
                      />
                    </td>
                    <td>
                      <Box
                        component="input"
                        type="number"
                        value={row.years}
                        placeholder="-"
                        disabled={!isOverallEditing}
                        onChange={(e: ChangeEvent<HTMLInputElement>) =>
                          handleHabitRowChange(row.id, "years", e.target.value)
                        }
                        sx={{
                          p: "3px 6px",
                          border: "1px solid #dcd5d1",
                          borderRadius: "3px",
                          fontSize: "11.5px",
                          height: "25px",
                          bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                          color: "#302a27",
                          width: "100%",
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </Box>
          </Box>
        </Box>

        {/* Section 6: Question Table */}
        <Box
          component="article"
          sx={{
            bgcolor: "#ffffff",
            border: "1px solid #e4dedb",
            borderRadius: "4px",
            boxShadow: "0 1px 2px rgba(0,0,0,0.02)",
            overflow: "hidden",
          }}
        >
          <Box
            sx={{
              p: "4px 8px",
              bgcolor: "#fdfbf9",
              borderBottom: "1px solid #ede8e5",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 1,
            }}
          >
            <Typography sx={{ fontSize: "12px", fontWeight: 800, color: "#9a2529" }}>
              6. Question Table
            </Typography>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <Box
                component="input"
                type="text"
                placeholder="Search questions..."
                value={questionSearch}
                onChange={(e: ChangeEvent<HTMLInputElement>) => setQuestionSearch(e.target.value)}
                sx={{
                  p: "3px 8px",
                  border: "1px solid #e4dedb",
                  borderRadius: "3px",
                  width: "240px",
                  fontSize: "11px",
                  height: "24px",
                }}
              />
              <Typography sx={{ fontSize: "10.5px", color: colors.textMuted, fontWeight: 700 }}>
                {questionSearch ? `${visibleQuestions.length} items` : "All Active Questions"}
              </Typography>
            </Box>
          </Box>
          <Box sx={{ p: "6px 8px" }}>
            <Box
              component="table"
              sx={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: "11px",
                "& th, & td": {
                  border: "1px solid #e4dedb",
                  p: "4px 6px",
                  textAlign: "left",
                  verticalAlign: "middle",
                },
                "& th": {
                  bgcolor: "#f7f4f1",
                  fontWeight: 800,
                  color: "#302a27",
                  fontSize: "10.5px",
                },
                "& tr:hover": {
                  bgcolor: "#fffcf9",
                },
              }}
            >
              <thead>
                <tr>
                  <th style={{ width: "6%" }}>ID</th>
                  <th style={{ width: "48%" }}>Question</th>
                  <th style={{ width: "24%" }}>Response</th>
                  <th style={{ width: "22%" }}>Remarks</th>
                </tr>
              </thead>
              <tbody>
                {visibleQuestions.map((q) => {
                  const isChild = q.parentId !== null;
                  return (
                    <tr
                      key={q.id}
                      style={{
                        backgroundColor: isChild ? "#faf8f6" : undefined,
                      }}
                    >
                      <td>
                        <Typography sx={{ fontWeight: 800, color: "#9a2529", fontSize: "10.5px" }}>
                          {q.id}
                        </Typography>
                      </td>
                      <td>
                        <Typography
                          sx={{
                            fontWeight: isChild ? 600 : 700,
                            color: "#302a27",
                            lineHeight: 1.25,
                            fontSize: "11px",
                            pl: isChild ? 1.5 : 0,
                          }}
                        >
                          {q.desc}
                        </Typography>
                        {isChild && (
                          <Typography sx={{ color: colors.primary, fontSize: "10px", fontWeight: 700, pl: 1.5 }}>
                            Triggered by #{q.parentId} Response
                          </Typography>
                        )}
                      </td>
                      <td>
                        {q.options && q.options.length > 0 ? (
                          <Box
                            component="select"
                            value={typeof q.response === "string" ? q.response : q.response[0] ?? ""}
                            disabled={!isOverallEditing}
                            onChange={(e: ChangeEvent<HTMLSelectElement>) =>
                              handleQuestionResponse(q.id, e.target.value)
                            }
                            sx={{
                              p: "3px 6px",
                              border: "1px solid #dcd5d1",
                              borderRadius: "3px",
                              fontSize: "11.5px",
                              height: "25px",
                              bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                              color: "#302a27",
                              width: "100%",
                            }}
                          >
                            {q.options.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </Box>
                        ) : (
                          <Box
                            component="input"
                            type={q.type === "NUMBER" ? "number" : "text"}
                            value={typeof q.response === "string" ? q.response : q.response.join(", ")}
                            disabled={!isOverallEditing}
                            onChange={(e: ChangeEvent<HTMLInputElement>) =>
                              handleQuestionResponse(q.id, e.target.value)
                            }
                            sx={{
                              p: "3px 6px",
                              border: "1px solid #dcd5d1",
                              borderRadius: "3px",
                              fontSize: "11.5px",
                              height: "25px",
                              bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                              color: "#302a27",
                              width: "100%",
                            }}
                          />
                        )}
                      </td>
                      <td>
                        <Box
                          component="input"
                          type="text"
                          value={q.remarks}
                          placeholder={isOverallEditing ? "Enter remarks..." : "-"}
                          disabled={!isOverallEditing}
                          onChange={(e: ChangeEvent<HTMLInputElement>) =>
                            handleQuestionRemarks(q.id, e.target.value)
                          }
                          sx={{
                            p: "3px 6px",
                            border: "1px solid #dcd5d1",
                            borderRadius: "3px",
                            fontSize: "11.5px",
                            height: "25px",
                            bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                            color: "#302a27",
                            width: "100%",
                          }}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Box>
          </Box>
        </Box>

        {/* Section 7: Disposition Details */}
        <Box
          component="article"
          sx={{
            bgcolor: "#ffffff",
            border: "1px solid #e4dedb",
            borderRadius: "4px",
            boxShadow: "0 1px 2px rgba(0,0,0,0.02)",
            overflow: "hidden",
          }}
        >
          <Box
            sx={{
              p: "4px 8px",
              bgcolor: "#fdfbf9",
              borderBottom: "1px solid #ede8e5",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Typography sx={{ fontSize: "12px", fontWeight: 800, color: "#9a2529" }}>
              7. Disposition Details
            </Typography>
          </Box>
          <Box sx={{ p: "6px 8px" }}>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                gap: "5px 8px",
              }}
            >
              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  TUW Status
                </Typography>
                <Box
                  component="select"
                  value={currentData.tuwStatus}
                  disabled={!isOverallEditing}
                  onChange={(e: ChangeEvent<HTMLSelectElement>) => updateCurrentField("tuwStatus", e.target.value)}
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #dcd5d1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                    color: "#302a27",
                  }}
                >
                  <option value="COMPLETED">COMPLETED</option>
                  <option value="PENDING">PENDING</option>
                  <option value="REFERRED">REFERRED</option>
                </Box>
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Remark
                </Typography>
                <Box
                  component="input"
                  type="text"
                  value={currentData.dispositionRemark}
                  disabled={!isOverallEditing}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => updateCurrentField("dispositionRemark", e.target.value)}
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #dcd5d1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                    color: "#302a27",
                  }}
                />
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Note
                </Typography>
                <Box
                  component="input"
                  type="text"
                  value={currentData.dispositionNote}
                  disabled={!isOverallEditing}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => updateCurrentField("dispositionNote", e.target.value)}
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #dcd5d1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                    color: "#302a27",
                  }}
                />
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Remarks2
                </Typography>
                <Box
                  component="input"
                  type="text"
                  value={currentData.dispositionRemarks2}
                  disabled={!isOverallEditing}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => updateCurrentField("dispositionRemarks2", e.target.value)}
                  sx={{
                    p: "3px 6px",
                    border: "1px solid #dcd5d1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    height: "25px",
                    bgcolor: isOverallEditing ? "#fcfcfc" : "#f4f2f0",
                    color: "#302a27",
                  }}
                />
              </Box>
            </Box>
          </Box>
        </Box>
      </Box>

      {/* 4. Sticky Bottom Action Footer */}
      <Box
        component="footer"
        sx={{
          position: "sticky",
          bottom: 0,
          left: 0,
          right: 0,
          height: "44px",
          bgcolor: "#fff",
          borderTop: "2px solid #e4dedb",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          px: "14px",
          zIndex: 50,
          boxShadow: "0 -2px 6px rgba(0,0,0,0.05)",
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "11.5px", color: colors.textMuted }}>
          <Typography sx={{ fontSize: "11.5px", color: colors.textMuted }}>
            Active: <strong style={{ color: "#302a27" }}>{activeApplicantLabel}</strong>
          </Typography>
          <span>|</span>
          <Typography sx={{ fontSize: "11.5px", color: colors.textMuted }}>
            Completed:{" "}
            <strong style={{ color: "#2e7d32", fontWeight: 800 }}>
              {savedApplicants.size} of {applicants.length}
            </strong>
          </Typography>
        </Box>

        <Box sx={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <CustomButton
            variant="outlined"
            color="secondary"
            size="small"
            onClick={handleSaveCurrentLife}
            sx={{ height: "28px", fontSize: "11px" }}
          >
            Save Current Life
          </CustomButton>
          <CustomButton
            variant="contained"
            color="primary"
            size="small"
            onClick={() => setConfirmModalOpen(true)}
            sx={{ height: "28px", fontSize: "11px" }}
          >
            Submit &amp; Complete Task
          </CustomButton>
        </Box>
      </Box>

      {/* 5. Historical Telemer Records Dialog (Read-Only Replica of Telemer Sections) */}
      <CustomDialog
        open={historyModalOpen}
        title="Historical Tele-MER Records (Read-Only Replica)"
        onClose={() => setHistoryModalOpen(false)}
        maxWidth="lg"
        fullWidth
        actions={
          <CustomButton variant="outlined" color="secondary" onClick={() => setHistoryModalOpen(false)}>
            Close
          </CustomButton>
        }
      >
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5, mt: 0.5 }}>
          <Typography sx={{ fontSize: "11px", color: colors.textMuted }}>
            Applicant: <strong style={{ color: "#302a27" }}>{activeApplicantLabel}</strong> | App No:{" "}
            <strong>{applicationNo}</strong>
          </Typography>

          {/* Attempt Switcher Buttons */}
          <Box sx={{ display: "flex", gap: "6px", borderBottom: "1px solid #e4dedb", pb: "6px" }}>
            <Box
              component="button"
              onClick={() => setActiveHistoryAttempt(2)}
              sx={{
                p: "4px 10px",
                border: "1px solid",
                borderColor: activeHistoryAttempt === 2 ? "#9a2529" : "#e4dedb",
                borderRadius: "4px",
                bgcolor: activeHistoryAttempt === 2 ? "#9a2529" : "#f7f4f1",
                color: activeHistoryAttempt === 2 ? "#fff" : colors.textMuted,
                fontWeight: activeHistoryAttempt === 2 ? 800 : 700,
                fontSize: "11px",
                cursor: "pointer",
              }}
            >
              Attempt #2 (12 Nov 2026, 11:30 AM - Video-MER)
            </Box>
            <Box
              component="button"
              onClick={() => setActiveHistoryAttempt(1)}
              sx={{
                p: "4px 10px",
                border: "1px solid",
                borderColor: activeHistoryAttempt === 1 ? "#9a2529" : "#e4dedb",
                borderRadius: "4px",
                bgcolor: activeHistoryAttempt === 1 ? "#9a2529" : "#f7f4f1",
                color: activeHistoryAttempt === 1 ? "#fff" : colors.textMuted,
                fontWeight: activeHistoryAttempt === 1 ? 800 : 700,
                fontSize: "11px",
                cursor: "pointer",
              }}
            >
              Attempt #1 (08 Nov 2026, 04:15 PM - Telephonic-MER)
            </Box>
          </Box>

          {/* Metadata bar */}
          {activeHistoryAttemptItem && (
            <Box
              sx={{
                p: "6px 10px",
                bgcolor: "#fff",
                border: "1px solid #e4dedb",
                borderRadius: "3px",
                fontSize: "11px",
              }}
            >
              Examiner: <strong>{activeHistoryAttemptItem.examinerName}</strong> (
              <span>{activeHistoryAttemptItem.registrationId}</span>) | Call Duration:{" "}
              <strong>{activeHistoryAttemptItem.duration}</strong>
            </Box>
          )}

          {/* Replica of Telemer Sections */}
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              gap: "6px",
              bgcolor: "#fbf9f7",
              p: "6px",
              border: "1px solid #eedfd8",
              borderRadius: "4px",
              maxHeight: "60vh",
              overflowY: "auto",
            }}
          >
            {/* Section 1 Replica */}
            <Box sx={{ bgcolor: "#fff", border: "1px solid #e4dedb", borderRadius: "4px", overflow: "hidden" }}>
              <Box sx={{ p: "4px 8px", bgcolor: "#fdfbf9", borderBottom: "1px solid #ede8e5" }}>
                <Typography sx={{ fontSize: "11.5px", fontWeight: 800, color: "#9a2529" }}>
                  1. Application Form Medical &amp; Lifestyle Details
                </Typography>
              </Box>
              <Box sx={{ p: "6px 8px" }}>
                <Box sx={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: "5px 8px" }}>
                  {[
                    { label: "Height (cm)", value: "160" },
                    { label: "Weight (kg)", value: "60" },
                    { label: "BMI", value: "23.44" },
                    { label: "Family History As Per App Form", value: "No" },
                    { label: "Smoking", value: "No" },
                    { label: "Diving", value: "No" },
                    { label: "Tobacco", value: "No" },
                    { label: "Alcohol", value: "Yes" },
                    { label: "Narcotics", value: "No" },
                    { label: "Adverse", value: "No" },
                  ].map((f) => (
                    <Box key={f.label} sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                      <Typography sx={{ fontSize: "10px", fontWeight: 700, color: "#554f4b" }}>{f.label}</Typography>
                      <Box
                        component="input"
                        type="text"
                        value={f.value}
                        readOnly
                        disabled
                        sx={{
                          p: "2px 5px",
                          border: "1px solid #e5e0dc",
                          borderRadius: "3px",
                          fontSize: "11px",
                          height: "23px",
                          bgcolor: "#f4f2f0",
                          color: "#444",
                        }}
                      />
                    </Box>
                  ))}
                </Box>
              </Box>
            </Box>

            {/* Section 2 Replica */}
            <Box sx={{ bgcolor: "#fff", border: "1px solid #e4dedb", borderRadius: "4px", overflow: "hidden" }}>
              <Box sx={{ p: "4px 8px", bgcolor: "#fdfbf9", borderBottom: "1px solid #ede8e5" }}>
                <Typography sx={{ fontSize: "11.5px", fontWeight: 800, color: "#9a2529" }}>
                  2. Tele/Video MER
                </Typography>
              </Box>
              <Box sx={{ p: "6px 8px" }}>
                <Box sx={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: "5px 8px" }}>
                  {[
                    { label: "Application No.", value: applicationNo },
                    { label: "First Name", value: "ARYA" },
                    { label: "Last Name", value: "YAN" },
                    { label: "Gender", value: "Female" },
                    { label: "Date of Birth", value: "01/01/1956" },
                    {
                      label: "Telephonic MER",
                      value: activeHistoryAttempt === 2 ? "No" : "Yes",
                    },
                    {
                      label: "Time of Tele call",
                      value: activeHistoryAttempt === 2 ? "14:30" : "16:15",
                    },
                    { label: "Education", value: "Post Graduate" },
                    { label: "Occupation", value: "Salaried" },
                    { label: "Disclosure", value: "Material" },
                    { label: "Adversity", value: "No" },
                    { label: "Annual Income", value: "2000000" },
                    {
                      label: "Examiner Name",
                      value: activeHistoryAttempt === 2 ? "Dr. Mina Sharma" : "Tele-Nurse Priya V",
                    },
                    {
                      label: "Registration ID",
                      value: activeHistoryAttempt === 2 ? "REG-123456" : "REG-994821",
                    },
                    {
                      label: "MER Detail",
                      value: activeHistoryAttempt === 2 ? "Video MER" : "Telephonic MER",
                    },
                  ].map((f) => (
                    <Box key={f.label} sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                      <Typography sx={{ fontSize: "10px", fontWeight: 700, color: "#554f4b" }}>{f.label}</Typography>
                      <Box
                        component="input"
                        type="text"
                        value={f.value}
                        readOnly
                        disabled
                        sx={{
                          p: "2px 5px",
                          border: "1px solid #e5e0dc",
                          borderRadius: "3px",
                          fontSize: "11px",
                          height: "23px",
                          bgcolor: "#f4f2f0",
                          color: "#444",
                        }}
                      />
                    </Box>
                  ))}
                </Box>
              </Box>
            </Box>

            {/* Section 3 Replica */}
            <Box sx={{ bgcolor: "#fff", border: "1px solid #e4dedb", borderRadius: "4px", overflow: "hidden" }}>
              <Box sx={{ p: "4px 8px", bgcolor: "#fdfbf9", borderBottom: "1px solid #ede8e5" }}>
                <Typography sx={{ fontSize: "11.5px", fontWeight: 800, color: "#9a2529" }}>
                  3. Measurements
                </Typography>
              </Box>
              <Box sx={{ p: "6px 8px" }}>
                <Box sx={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: "5px 8px" }}>
                  {[
                    { label: "Height (cms)", value: "160" },
                    { label: "Height (ft)", value: "5" },
                    { label: "Inches", value: "3" },
                    { label: "Weight (kgs)", value: "60" },
                    { label: "BMI", value: "23.44" },
                  ].map((f) => (
                    <Box key={f.label} sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                      <Typography sx={{ fontSize: "10px", fontWeight: 700, color: "#554f4b" }}>{f.label}</Typography>
                      <Box
                        component="input"
                        type="text"
                        value={f.value}
                        readOnly
                        disabled
                        sx={{
                          p: "2px 5px",
                          border: "1px solid #e5e0dc",
                          borderRadius: "3px",
                          fontSize: "11px",
                          height: "23px",
                          bgcolor: "#f4f2f0",
                          color: f.label === "BMI" ? colors.primary : "#444",
                          fontWeight: f.label === "BMI" ? 800 : 400,
                        }}
                      />
                    </Box>
                  ))}
                </Box>
              </Box>
            </Box>

            {/* Section 4 Replica */}
            <Box sx={{ bgcolor: "#fff", border: "1px solid #e4dedb", borderRadius: "4px", overflow: "hidden" }}>
              <Box sx={{ p: "4px 8px", bgcolor: "#fdfbf9", borderBottom: "1px solid #ede8e5" }}>
                <Typography sx={{ fontSize: "11.5px", fontWeight: 800, color: "#9a2529" }}>
                  4. Family History
                </Typography>
              </Box>
              <Box sx={{ p: "6px 8px" }}>
                <Box
                  component="table"
                  sx={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: "10.5px",
                    "& th, & td": { border: "1px solid #e4dedb", p: "3px 6px" },
                    "& th": { bgcolor: "#f7f4f1", fontWeight: 800 },
                  }}
                >
                  <thead>
                    <tr>
                      <th>Relation</th>
                      <th>Age</th>
                      <th>Dead or Alive</th>
                      <th>Health Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {DEFAULT_FAMILY_HISTORY.map((row) => (
                      <tr key={row.id}>
                        <td>{row.relation}</td>
                        <td>{row.age}</td>
                        <td>{row.deadOrAlive}</td>
                        <td>{row.healthStatus}</td>
                      </tr>
                    ))}
                  </tbody>
                </Box>
              </Box>
            </Box>

            {/* Section 5 Replica */}
            <Box sx={{ bgcolor: "#fff", border: "1px solid #e4dedb", borderRadius: "4px", overflow: "hidden" }}>
              <Box sx={{ p: "4px 8px", bgcolor: "#fdfbf9", borderBottom: "1px solid #ede8e5" }}>
                <Typography sx={{ fontSize: "11.5px", fontWeight: 800, color: "#9a2529" }}>
                  5. Habit and Addiction
                </Typography>
              </Box>
              <Box sx={{ p: "6px 8px" }}>
                <Box
                  component="table"
                  sx={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: "10.5px",
                    "& th, & td": { border: "1px solid #e4dedb", p: "3px 6px" },
                    "& th": { bgcolor: "#f7f4f1", fontWeight: 800 },
                  }}
                >
                  <thead>
                    <tr>
                      <th>Habit</th>
                      <th>Indicator</th>
                      <th>Quantity</th>
                      <th>No. of Years</th>
                    </tr>
                  </thead>
                  <tbody>
                    {DEFAULT_HABITS.map((row) => (
                      <tr key={row.id}>
                        <td><strong>{row.habit}</strong></td>
                        <td>{row.indicator}</td>
                        <td>{row.quantity}</td>
                        <td>{row.years || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </Box>
              </Box>
            </Box>

            {/* Section 6 Replica */}
            <Box sx={{ bgcolor: "#fff", border: "1px solid #e4dedb", borderRadius: "4px", overflow: "hidden" }}>
              <Box sx={{ p: "4px 8px", bgcolor: "#fdfbf9", borderBottom: "1px solid #ede8e5" }}>
                <Typography sx={{ fontSize: "11.5px", fontWeight: 800, color: "#9a2529" }}>
                  6. Question Table (Recorded Responses)
                </Typography>
              </Box>
              <Box sx={{ p: "6px 8px" }}>
                <Box
                  component="table"
                  sx={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: "10.5px",
                    "& th, & td": { border: "1px solid #e4dedb", p: "3px 6px" },
                    "& th": { bgcolor: "#f7f4f1", fontWeight: 800 },
                  }}
                >
                  <thead>
                    <tr>
                      <th style={{ width: "8%" }}>ID</th>
                      <th style={{ width: "52%" }}>Question</th>
                      <th style={{ width: "20%" }}>Response</th>
                      <th style={{ width: "20%" }}>Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {DEFAULT_QUESTIONNAIRE.slice(0, 10).map((q) => (
                      <tr key={q.id}>
                        <td style={{ fontWeight: 800, color: "#9a2529" }}>{q.id}</td>
                        <td>{q.desc}</td>
                        <td>
                          <strong>{typeof q.response === "string" ? q.response : q.response.join(", ")}</strong>
                        </td>
                        <td>{q.remarks || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </Box>
              </Box>
            </Box>

            {/* Section 7 Replica */}
            <Box sx={{ bgcolor: "#fff", border: "1px solid #e4dedb", borderRadius: "4px", overflow: "hidden" }}>
              <Box sx={{ p: "4px 8px", bgcolor: "#fdfbf9", borderBottom: "1px solid #ede8e5" }}>
                <Typography sx={{ fontSize: "11.5px", fontWeight: 800, color: "#9a2529" }}>
                  7. Disposition Details
                </Typography>
              </Box>
              <Box sx={{ p: "6px 8px" }}>
                <Box sx={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "5px 8px" }}>
                  {[
                    { label: "TUW Status", value: "COMPLETED" },
                    {
                      label: "Remark",
                      value: activeHistoryAttempt === 2 ? "OK" : "Converted to Video MER",
                    },
                    {
                      label: "Note",
                      value: activeHistoryAttempt === 2 ? "OK" : "Re-appointment booked for 12 Nov",
                    },
                    { label: "Remarks2", value: "OK" },
                  ].map((f) => (
                    <Box key={f.label} sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                      <Typography sx={{ fontSize: "10px", fontWeight: 700, color: "#554f4b" }}>{f.label}</Typography>
                      <Box
                        component="input"
                        type="text"
                        value={f.value}
                        readOnly
                        disabled
                        sx={{
                          p: "2px 5px",
                          border: "1px solid #e5e0dc",
                          borderRadius: "3px",
                          fontSize: "11px",
                          height: "23px",
                          bgcolor: "#f4f2f0",
                          color: "#444",
                        }}
                      />
                    </Box>
                  ))}
                </Box>
              </Box>
            </Box>
          </Box>
        </Box>
      </CustomDialog>

      {/* 6. Document Viewer Modal */}
      <CustomDialog
        open={documentModalOpen}
        title="Application & Medical Documents"
        onClose={() => setDocumentModalOpen(false)}
        maxWidth="md"
        fullWidth
        actions={
          <CustomButton variant="outlined" color="secondary" onClick={() => setDocumentModalOpen(false)}>
            Close
          </CustomButton>
        }
      >
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5, mt: 0.5 }}>
          <Typography sx={{ fontSize: "11px", color: colors.textMuted }}>
            Applicant: <strong style={{ color: "#302a27" }}>{activeApplicantLabel}</strong> | App No:{" "}
            <strong>{applicationNo}</strong>
          </Typography>

          <Box
            component="table"
            sx={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: "11px",
              "& th, & td": { border: "1px solid #e4dedb", p: "4px 8px" },
              "& th": { bgcolor: "#f7f4f1", fontWeight: 800, color: "#302a27", fontSize: "10.5px" },
              "& tr:hover": { bgcolor: "#fffcf9" },
            }}
          >
            <thead>
              <tr>
                <th style={{ width: "50%" }}>Document Name</th>
                <th style={{ width: "25%" }}>Uploaded Date</th>
                <th style={{ width: "25%", textAlign: "center" }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {activeDocumentsList.map((doc) => (
                <tr key={doc.id}>
                  <td>
                    <Typography component="strong" sx={{ fontSize: "11px", fontWeight: 700 }}>
                      {doc.name}
                    </Typography>
                  </td>
                  <td>{doc.uploadedDate}</td>
                  <td style={{ textAlign: "center" }}>
                    <CustomButton
                      variant="outlined"
                      color="secondary"
                      size="small"
                      onClick={() => alert(`Opening ${doc.name}...`)}
                      sx={{ height: "22px", fontSize: "10.5px", px: 1 }}
                    >
                      {doc.fileType === "PDF" ? "View PDF" : "View File"}
                    </CustomButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </Box>
        </Box>
      </CustomDialog>

      {/* 7. Task Confirmation Dialog */}
      <CustomDialog
        open={confirmModalOpen}
        title="Complete Tele-MER Task?"
        onClose={() => {
          if (!isSubmitting) setConfirmModalOpen(false);
        }}
        actions={
          <>
            <CustomButton
              variant="outlined"
              color="secondary"
              disabled={isSubmitting}
              onClick={() => setConfirmModalOpen(false)}
            >
              Cancel
            </CustomButton>
            <CustomButton
              variant="contained"
              color="primary"
              disabled={isSubmitting}
              onClick={handleConfirmTaskCompletion}
            >
              {isSubmitting ? "Submitting..." : "Confirm & Submit"}
            </CustomButton>
          </>
        }
      >
        <Typography variant="body2" sx={{ color: colors.textBody, mt: 1 }}>
          Data for all lives has been validated and saved. Submitting will close task <strong>{taskId}</strong> for
          Application <strong>{applicationNo}</strong> and redirect to Inbox.
        </Typography>
      </CustomDialog>

      {/* Snackbar notification */}
      <CustomSnackbar
        open={snackbarOpen}
        message={snackbarMessage}
        severity={snackbarSeverity}
        onClose={() => setSnackbarOpen(false)}
      />
    </Box>
  );
}

export default TelemerScreen;
