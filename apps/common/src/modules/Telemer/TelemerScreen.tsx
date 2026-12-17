import { useState, useCallback, useEffect, useMemo, useRef, type ReactNode, type ChangeEvent } from "react";
import { Box, Typography } from "@mui/material";
import {
  CustomButton,
  CustomDialog,
  CustomSnackbar,
  colors,
} from "@insurance-poc/ui";
import {
  getMedicalOptions,
  getVisibleMedicalQuestions,
  MULTI_SELECT_SEPARATOR,
  splitMultiSelect,
  type MedicalApplicantTab,
  type MedicalControlKind,
  type MedicalQuestion,
  type MedicalSaveRequest,
  type MedicalSaveResponse,
} from "../Medical";
import { getSessionUser, readApiErrorMessage } from "@insurance-poc/utils";
import {
  MEDICAL_MESSAGES,
  MEDICAL_TELE_DISPOSITION_SECTION,
  MEDICAL_TELE_FAMILY_HISTORY_SECTION,
  MEDICAL_TELE_HABIT_ADDICTION_SECTION,
  MEDICAL_TELE_MEASUREMENT_SECTION,
  MEDICAL_TELE_MER_SECTION,
  MEDICAL_TELE_QUESTION_TABLE_SECTION,
} from "../Medical/medical.config";
import type { MedicalFetchResult } from "../Medical/medical.mapper";
import { formatMedicalSaveMessage, readMedicalSaveSections } from "../Medical/medical.save";
import { fetchSearchApplicationMedical } from "../search-application/searchApplicationSubPageService";
import { openUdsDocuments } from "../../services/udsDocuments";
import {
  buildTelemerSaveRequest,
  mapTelemerFetch,
  mapTelemerHistory,
  type TelemerHistoryAttempt,
} from "./telemer.mapper";

export type { TelemerHistoryAttempt };

/** Sections 2-7 of the screen: the ones the save API receives. */
const TELEMER_SECTION_KEYS: readonly string[] = [
  MEDICAL_TELE_MER_SECTION.key,
  MEDICAL_TELE_MEASUREMENT_SECTION.key,
  MEDICAL_TELE_FAMILY_HISTORY_SECTION.key,
  MEDICAL_TELE_HABIT_ADDICTION_SECTION.key,
  MEDICAL_TELE_QUESTION_TABLE_SECTION.key,
  MEDICAL_TELE_DISPOSITION_SECTION.key,
];

export interface TelemerFamilyRow {
  id: string;
  relation: string;
  age: string;
  /** `misc` DEAD_ALIVE code (ALIVE / DEAD). */
  deadOrAlive: string;
  healthStatus: string;
}

export interface TelemerHabitRow {
  id: string;
  habit: string;
  /** `misc` YESNO code (Y / N). */
  indicator: string;
  quantity: string;
  years: string;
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
  questions: readonly MedicalQuestion[];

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
  onBack?: () => void;
  onSubmitTask?: (payload: {
    taskId: string;
    applicationNo: string;
    completedApplicants: string[];
  }) => Promise<void> | void;
  onNavigateInbox?: () => void;
}

const DEFAULT_TELEMER_APPLICANTS: readonly MedicalApplicantTab[] = [];

export function buildInitialApplicantState(_key: string, appNo: string): TelemerApplicantState {
  return {
    appHeight: "",
    appWeight: "",
    appBmi: "",
    appFamilyHistory: "",
    appSmoking: "",
    appDiving: "",
    appTobacco: "",
    appAlcohol: "",
    appNarcotics: "",
    appAdverse: "",
    appHazardous: "",
    appIllness: "",

    teleAppNo: appNo,
    teleFirstName: "",
    teleLastName: "",
    teleGender: "",
    teleDob: "",
    telephonicMer: "",
    teleCallTime: "",
    teleEducation: "",
    teleOccupation: "",
    teleDisclosure: "",
    teleAdversity: "",
    teleAnnualIncome: "",
    teleExaminerName: "",
    teleRegistrationId: "",
    teleMerDetail: "",
    telePrevInsDeclined: "",
    teleMedicalTreatment: "",
    teleAddress: "",
    teleFindings: "",
    teleFinalRemark: "",
    teleType: "",

    heightCms: "",
    heightFt: "",
    heightIn: "",
    weightKgs: "",
    bmi: "",

    familyHistory: [],
    habits: [],
    questions: [],

    tuwStatus: "",
    dispositionRemark: "",
    dispositionNote: "",
    dispositionRemarks2: "",
  };
}

function optionLabel(kind: MedicalControlKind, value: string): string {
  return getMedicalOptions(kind).find((option) => option.value === value)?.label ?? value;
}

function MasterOptions({ kind, current }: Readonly<{ kind: MedicalControlKind; current: string }>) {
  const options = getMedicalOptions(kind);
  const hasCurrent = current === "" || options.some((option) => option.value === current);
  return (
    <>
      <option value="">--Select--</option>
      {!hasCurrent && <option value={current}>{current}</option>}
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </>
  );
}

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
  applicationNo = "",
  taskId = "",
  applicants = DEFAULT_TELEMER_APPLICANTS,
  initialApplicantKey,
  onApplicantChange,
  partyIds,
  onSaveSection,
  onBack,
  onSubmitTask,
  onNavigateInbox,
}: Readonly<TelemerScreenProps>) {
  const [activeApplicantKey, setActiveApplicantKey] = useState<string>(
    initialApplicantKey ?? applicants[0]?.key ?? "lifeAssured1"
  );
  const [isOverallEditing, setIsOverallEditing] = useState<boolean>(false);
  const [historyModalOpen, setHistoryModalOpen] = useState<boolean>(false);
  const [activeHistoryAttempt, setActiveHistoryAttempt] = useState<number>(0);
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

  const showSnackbar = useCallback((message: string, severity: "success" | "error") => {
    setSnackbarMessage(message);
    setSnackbarSeverity(severity);
    setSnackbarOpen(true);
  }, []);

  // Medical fetch API: runs for the active member on load and on every member tab click, with
  // `{ applicationNumber, partyId }` of that member. The response is kept per applicant.
  const [fetchedResults, setFetchedResults] = useState<Record<string, MedicalFetchResult>>({});
  const activePartyId = partyIds?.[activeApplicantKey] ?? "";
  useEffect(() => {
    if (applicationNo.length === 0 || activePartyId.length === 0 || activeApplicantKey.length === 0) return;
    let active = true;
    const applicantKey = activeApplicantKey;
    fetchSearchApplicationMedical({ applicationNumber: applicationNo, partyId: activePartyId })
      .then((result) => {
        if (!active || !result) return;
        setFetchedResults((prev) => ({ ...prev, [applicantKey]: result }));
      })
      .catch((reason: unknown) => {
        if (!active) return;
        showSnackbar(
          reason instanceof Error && reason.message ? reason.message : "Unable to load the medical details.",
          "error",
        );
      });
    return () => {
      active = false;
    };
  }, [applicationNo, activePartyId, activeApplicantKey, showSnackbar]);

  // Sections 1-7 are filled from the medical fetch response (see telemer.mapper.ts).
  // Applied once per fetched result and applicant, so returning to a tab keeps unsaved edits.
  const hydratedResults = useRef<Map<string, MedicalFetchResult>>(new Map());
  useEffect(() => {
    const fetched = fetchedResults[activeApplicantKey];
    if (!fetched) return;
    if (hydratedResults.current.get(activeApplicantKey) === fetched) return;
    hydratedResults.current.set(activeApplicantKey, fetched);
    const mapped = mapTelemerFetch(fetched);
    setApplicantData((prev) => ({
      ...prev,
      [activeApplicantKey]: {
        ...(prev[activeApplicantKey] ?? buildInitialApplicantState(activeApplicantKey, applicationNo)),
        ...mapped,
      },
    }));
  }, [fetchedResults, activeApplicantKey, applicationNo]);

  // History button: past Tele/Video MER records (`history[]`) of the fetched response.
  const activeHistoryList = useMemo(
    () => mapTelemerHistory(fetchedResults[activeApplicantKey]),
    [fetchedResults, activeApplicantKey],
  );

  // View Documents: UDS document fetch API (VITE_UDS_DOCUMENT_FETCH_API); opens the returned link.
  const handleViewDocuments = useCallback(() => {
    void openUdsDocuments(applicationNo, "medical", MEDICAL_MESSAGES.documentsUnavailable).then((failure) => {
      if (failure) showSnackbar(failure.error, "error");
    });
  }, [applicationNo, showSnackbar]);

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
        relation: "",
        age: "",
        deadOrAlive: "ALIVE",
        healthStatus: "",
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
    const createdBy = getSessionUser()?.username.trim() ?? "";
    if (createdBy.length === 0) {
      showSnackbar(MEDICAL_MESSAGES.sessionMissing, "error");
      return;
    }
    const partyId = partyIds?.[activeApplicantKey] ?? "";
    if (partyId.length === 0) {
      showSnackbar(MEDICAL_MESSAGES.partyMissing, "error");
      return;
    }
    if (!onSaveSection) {
      showSnackbar(MEDICAL_MESSAGES.saveFailed, "error");
      return;
    }

    // Only the open member's data is sent: its party id and its sections 2-7.
    const request = buildTelemerSaveRequest({
      applicationNumber: applicationNo,
      partyId,
      createdBy,
      fetched: fetchedResults[activeApplicantKey],
      data: currentData,
    });

    try {
      const response = await onSaveSection(request);
      if (response.error || response.response_code !== 200) {
        showSnackbar(formatMedicalSaveMessage(response, MEDICAL_MESSAGES.saveFailed), "error");
        return;
      }
      // The response echoes the saved sections with their stored ids (memberId, responseId, ...).
      const refreshed = readMedicalSaveSections(response, TELEMER_SECTION_KEYS);
      if (refreshed.length > 0) {
        setFetchedResults((prev) => {
          const previous = prev[activeApplicantKey];
          if (!previous) return prev;
          return {
            ...prev,
            [activeApplicantKey]: {
              ...previous,
              sections: previous.sections.map(
                (section) => refreshed.find((item) => item.key === section.key) ?? section,
              ),
            },
          };
        });
      }
      setSavedApplicants((prev) => new Set([...prev, activeApplicantKey]));
      showSnackbar(formatMedicalSaveMessage(response, `Data for ${activeApplicantLabel} saved successfully.`), "success");
      setIsOverallEditing(false);
    } catch (reason: unknown) {
      showSnackbar(readApiErrorMessage(reason, MEDICAL_MESSAGES.saveFailed), "error");
    }
  }, [
    onSaveSection,
    partyIds,
    activeApplicantKey,
    applicationNo,
    currentData,
    fetchedResults,
    activeApplicantLabel,
    showSnackbar,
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

  // Submit & Complete Task: the complete-task API (via `onSubmitTask`) runs only after the user confirms.
  const handleConfirmTaskCompletion = useCallback(async () => {
    if (!onSubmitTask) {
      showSnackbar("Failed to submit task. Please try again.", "error");
      return;
    }
    setIsSubmitting(true);
    try {
      await onSubmitTask({
        taskId,
        applicationNo,
        completedApplicants: Array.from(savedApplicants),
      });
      setConfirmModalOpen(false);
      showSnackbar("Task submitted and completed successfully. Returning to Inbox.", "success");
      setTimeout(() => {
        if (onNavigateInbox) {
          onNavigateInbox();
        } else if (onBack) {
          onBack();
        }
      }, 800);
    } catch (reason: unknown) {
      showSnackbar(readApiErrorMessage(reason, "Failed to submit task. Please try again."), "error");
    } finally {
      setIsSubmitting(false);
    }
  }, [onSubmitTask, taskId, applicationNo, savedApplicants, onNavigateInbox, onBack, showSnackbar]);

  // Filtered questions based on search and hierarchy (a sub question shows when its parent's answer triggers it)
  const visibleQuestions = useMemo(() => {
    const query = questionSearch.toLowerCase().trim();
    if (query.length > 0) {
      return currentData.questions.filter(
        (q) => q.questionDesc.toLowerCase().includes(query) || q.id.includes(query)
      );
    }
    const responses = new Map(currentData.questions.map((q) => [q.id, q.response ?? ""]));
    return getVisibleMedicalQuestions(currentData.questions, (id) => responses.get(id) ?? "");
  }, [currentData.questions, questionSearch]);

  const activeHistoryAttemptItem = useMemo(() => {
    return activeHistoryList.find((a) => a.attemptNumber === activeHistoryAttempt) ?? activeHistoryList[0];
  }, [activeHistoryList, activeHistoryAttempt]);

  // History dialog shows the selected attempt's sections 2-7 over the current data.
  const historyData = useMemo(
    () => ({ ...currentData, ...(activeHistoryAttemptItem?.data ?? {}) }),
    [currentData, activeHistoryAttemptItem],
  );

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
      {summary && (
        <Box sx={{ position: "sticky", top: 0, zIndex: 20 }}>{summary}</Box>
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
            onClick={handleViewDocuments}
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
                  <MasterOptions kind="gender" current={currentData.teleGender} />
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
                  <MasterOptions kind="miscYesNo" current={currentData.telephonicMer} />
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
                  <MasterOptions kind="miscEducation" current={currentData.teleEducation} />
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
                  <MasterOptions kind="miscOccupation" current={currentData.teleOccupation} />
                </Box>
              </Box>

              <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <Typography component="label" sx={{ fontSize: "10.5px", fontWeight: 700, color: "#554f4b" }}>
                  Disclosure
                </Typography>
                <Box
                  component="select"
                  value={currentData.teleDisclosure}
                  disabled={!isOverallEditing}
                  onChange={(e: ChangeEvent<HTMLSelectElement>) => updateCurrentField("teleDisclosure", e.target.value)}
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
                  <MasterOptions kind="teleDisclosure" current={currentData.teleDisclosure} />
                </Box>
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
                  <MasterOptions kind="teleAdversity" current={currentData.teleAdversity} />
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
                  component="select"
                  value={currentData.teleMerDetail}
                  disabled={!isOverallEditing}
                  onChange={(e: ChangeEvent<HTMLSelectElement>) => updateCurrentField("teleMerDetail", e.target.value)}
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
                  <MasterOptions kind="teleMerDetail" current={currentData.teleMerDetail} />
                </Box>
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
                  <MasterOptions kind="miscYesNo" current={currentData.telePrevInsDeclined} />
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
                  <MasterOptions kind="miscYesNo" current={currentData.teleMedicalTreatment} />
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
                        <MasterOptions kind="deadOrAlive" current={row.deadOrAlive} />
                      </Box>
                    </td>
                    <td>
                      <Box
                        component="select"
                        value={row.healthStatus}
                        disabled={!isOverallEditing}
                        onChange={(e: ChangeEvent<HTMLSelectElement>) =>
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
                      >
                        <MasterOptions kind="healthStatus" current={row.healthStatus} />
                      </Box>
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
                        <MasterOptions kind="miscYesNo" current={row.indicator} />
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
                          {q.questionDesc}
                        </Typography>
                        {isChild && (
                          <Typography sx={{ color: colors.primary, fontSize: "10px", fontWeight: 700, pl: 1.5 }}>
                            Triggered by #{q.parentId} Response{q.parentOption ? ` (${q.parentOption})` : ""}
                          </Typography>
                        )}
                      </td>
                      <td>
                        {q.answerType && q.answerType.length > 0 ? (
                          <Box
                            component="select"
                            multiple={q.questionType === "MULTISELECT"}
                            value={
                              q.questionType === "MULTISELECT"
                                ? splitMultiSelect(q.response ?? "")
                                : (q.response ?? "")
                            }
                            disabled={!isOverallEditing}
                            onChange={(e: ChangeEvent<HTMLSelectElement>) =>
                              handleQuestionResponse(
                                q.id,
                                q.questionType === "MULTISELECT"
                                  ? Array.from(e.target.selectedOptions, (option) => option.value).join(
                                      MULTI_SELECT_SEPARATOR,
                                    )
                                  : e.target.value,
                              )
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
                            {q.questionType !== "MULTISELECT" && <option value="">--Select--</option>}
                            {q.answerType.map((opt) => (
                              <option key={opt.key} value={opt.key}>
                                {opt.label}
                              </option>
                            ))}
                          </Box>
                        ) : (
                          <Box
                            component="input"
                            type={q.questionType === "NUMBER" ? "number" : "text"}
                            value={q.response ?? ""}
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
                          value={q.remarks ?? ""}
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
        title="Historical Tele-MER Records"
        onClose={() => setHistoryModalOpen(false)}
        maxWidth="lg"
        fullWidth
        actions={
          <CustomButton variant="outlined" color="secondary" onClick={() => setHistoryModalOpen(false)}>
            Close
          </CustomButton>
        }
      >
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5, mt: 0.5, "& > *": { flexShrink: 0 } }}>
          <Typography sx={{ fontSize: "11px", color: colors.textMuted }}>
            Applicant: <strong style={{ color: "#302a27" }}>{activeApplicantLabel}</strong> | App No:{" "}
            <strong>{applicationNo}</strong>
          </Typography>

          {/* Attempt Switcher Buttons */}
          <Box sx={{ display: "flex", gap: "6px", borderBottom: "1px solid #e4dedb", pb: "6px" }}>
            {activeHistoryList.length === 0 && (
              <Typography sx={{ fontSize: "11px", color: colors.textMuted }}>
                No historical records available.
              </Typography>
            )}
            {activeHistoryList.map((attempt) => {
              const isActiveAttempt = activeHistoryAttemptItem?.attemptNumber === attempt.attemptNumber;
              return (
                <Box
                  key={attempt.id}
                  component="button"
                  onClick={() => setActiveHistoryAttempt(attempt.attemptNumber)}
                  sx={{
                    p: "4px 10px",
                    border: "1px solid",
                    borderColor: isActiveAttempt ? "#9a2529" : "#e4dedb",
                    borderRadius: "4px",
                    bgcolor: isActiveAttempt ? "#9a2529" : "#f7f4f1",
                    color: isActiveAttempt ? "#fff" : colors.textMuted,
                    fontWeight: isActiveAttempt ? 800 : 700,
                    fontSize: "11px",
                    cursor: "pointer",
                  }}
                >
                  Attempt #{attempt.attemptNumber}
                  {attempt.label ? ` (${attempt.label})` : ""}
                </Box>
              );
            })}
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
              Examiner: <strong>{historyData.teleExaminerName || "-"}</strong> (
              <span>{historyData.teleRegistrationId || "-"}</span>) | MER Detail:{" "}
              <strong>{optionLabel("teleMerDetail", historyData.teleMerDetail) || "-"}</strong>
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
              "& > *": { flexShrink: 0 },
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
                    { label: "Height (cm)", value: historyData.appHeight },
                    { label: "Weight (kg)", value: historyData.appWeight },
                    { label: "BMI", value: historyData.appBmi },
                    { label: "Family History As Per App Form", value: historyData.appFamilyHistory },
                    { label: "Smoking", value: historyData.appSmoking },
                    { label: "Diving", value: historyData.appDiving },
                    { label: "Tobacco", value: historyData.appTobacco },
                    { label: "Alcohol", value: historyData.appAlcohol },
                    { label: "Narcotics", value: historyData.appNarcotics },
                    { label: "Adverse", value: historyData.appAdverse },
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
                    { label: "First Name", value: historyData.teleFirstName },
                    { label: "Last Name", value: historyData.teleLastName },
                    { label: "Gender", value: historyData.teleGender },
                    { label: "Date of Birth", value: historyData.teleDob },
                    { label: "Telephonic MER", value: historyData.telephonicMer },
                    { label: "Time of Tele call", value: historyData.teleCallTime },
                    { label: "Education", value: historyData.teleEducation },
                    { label: "Occupation", value: historyData.teleOccupation },
                    { label: "Disclosure", value: historyData.teleDisclosure },
                    { label: "Adversity", value: historyData.teleAdversity },
                    { label: "Annual Income", value: historyData.teleAnnualIncome },
                    { label: "Examiner Name", value: historyData.teleExaminerName },
                    { label: "Registration ID", value: historyData.teleRegistrationId },
                    { label: "MER Detail", value: historyData.teleMerDetail },
                    { label: "Previous Insurance Declined", value: historyData.telePrevInsDeclined },
                    { label: "Medical Treatment", value: historyData.teleMedicalTreatment },
                    { label: "Address Including City and State", value: historyData.teleAddress },
                    { label: "Tele Findings", value: historyData.teleFindings },
                    { label: "Tele MER Final Remark", value: historyData.teleFinalRemark },
                    { label: "Tele Type", value: historyData.teleType },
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
                    { label: "Height (cms)", value: historyData.heightCms },
                    { label: "Height (ft)", value: historyData.heightFt },
                    { label: "Inches", value: historyData.heightIn },
                    { label: "Weight (kgs)", value: historyData.weightKgs },
                    { label: "BMI", value: historyData.bmi },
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
                    {historyData.familyHistory.map((row) => (
                      <tr key={row.id}>
                        <td>{row.relation}</td>
                        <td>{row.age}</td>
                        <td>{optionLabel("deadOrAlive", row.deadOrAlive)}</td>
                        <td>{optionLabel("healthStatus", row.healthStatus)}</td>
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
                    {historyData.habits.map((row) => (
                      <tr key={row.id}>
                        <td><strong>{row.habit}</strong></td>
                        <td>{optionLabel("miscYesNo", row.indicator)}</td>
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
                    {historyData.questions.filter((q) => q.response !== null || q.remarks !== null).map((q) => (
                      <tr key={q.id}>
                        <td style={{ fontWeight: 800, color: "#9a2529" }}>{q.id}</td>
                        <td>{q.questionDesc}</td>
                        <td>
                          <strong>
                            {splitMultiSelect(q.response ?? "")
                              .map((key) => q.answerType?.find((opt) => opt.key === key)?.label ?? key)
                              .join(", ")}
                          </strong>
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
                    { label: "TUW Status", value: historyData.tuwStatus },
                    { label: "Remark", value: historyData.dispositionRemark },
                    { label: "Note", value: historyData.dispositionNote },
                    { label: "Remarks2", value: historyData.dispositionRemarks2 },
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

      {/* 6. Task Confirmation Dialog */}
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
