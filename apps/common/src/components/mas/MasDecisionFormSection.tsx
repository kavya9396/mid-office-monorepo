import { Box } from "@mui/material";
import dayjs, { type Dayjs } from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  CustomBox,
  CustomButton,
  CustomSelect,
  CustomTextField,
  colors,
} from "@insurance-poc/ui";
import type { MasDecisionField, MasDecisionFieldOption, MasDecisionFormValues, MasDecisionSection } from "./types";
import { masDecisionValuesFromFields } from "./masDecisionSection";
import { getMasDecisionOptions, normalizeMasDecisionCode } from "./masDecisionOptions";

dayjs.extend(customParseFormat);

const DISPLAY_DATE = "DD/MM/YYYY";
const DISPLAY_DATE_RE = /^\d{2}\/\d{2}\/\d{4}$/;
const MASTER_EMPTY_HINT_VALUE = "__mas_master_empty_hint__";
const MASTER_EMPTY_HINT_LABEL = "Need to add data in master";

const controlHeightSx = {
  "& .MuiOutlinedInput-root": {
    height: 40,
    minHeight: 40,
  },
  "& .MuiOutlinedInput-root.MuiInputBase-multiline": {
    height: "auto",
    minHeight: 40,
  },
};

function isoToDisplay(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) return "";
  if (DISPLAY_DATE_RE.test(trimmed)) return trimmed;
  const iso = dayjs(trimmed, "YYYY-MM-DD", true);
  return iso.isValid() ? iso.format(DISPLAY_DATE) : trimmed;
}

function displayToIso(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) return "";
  const parsed = dayjs(trimmed, DISPLAY_DATE, true);
  return parsed.isValid() ? parsed.format("YYYY-MM-DD") : trimmed;
}

type SelectOption = MasDecisionFieldOption & { disabled?: boolean };

function withMasterEmptyHint(options: readonly MasDecisionFieldOption[]): SelectOption[] {
  return options.length > 0
    ? options.map((option) => ({ ...option }))
    : [{ label: MASTER_EMPTY_HINT_LABEL, value: MASTER_EMPTY_HINT_VALUE, disabled: true }];
}

type MasDecisionFormSectionProps = Readonly<{
  section: MasDecisionSection;
  submitting?: boolean;
  onSubmit?: (values: MasDecisionFormValues) => void;
}>;

function resolveSelectOptions(field: MasDecisionField): readonly MasDecisionFieldOption[] {
  if (field.key === "masDecision") return getMasDecisionOptions();
  return field.options ?? [];
}

function validateMasDecisionField(
  field: MasDecisionField,
  values: MasDecisionFormValues,
): string | undefined {
  if (field.type !== "select" || field.key !== "masDecision") return undefined;
  const options = resolveSelectOptions(field);
  const value = values[field.key]?.trim() ?? "";
  if (options.length === 0) return "MAS Decision options are not available.";
  if (value.length === 0) return `${field.label} is required`;
  if (value === MASTER_EMPTY_HINT_VALUE) return `${field.label} is required`;
  return undefined;
}

export function MasDecisionFormSection({
  section,
  submitting = false,
  onSubmit,
}: Readonly<MasDecisionFormSectionProps>) {
  const initial = useMemo(() => {
    const masDecisionOptions = getMasDecisionOptions();
    const mappedFields = section.fields.map((field) => {
      if (field.type === "date") return { ...field, value: isoToDisplay(field.value) };
      if (field.key === "masDecision") {
        return { ...field, value: normalizeMasDecisionCode(field.value, masDecisionOptions) };
      }
      return field;
    });
    return masDecisionValuesFromFields(mappedFields);
  }, [section]);
  const [values, setValues] = useState<MasDecisionFormValues>(initial);
  const [masDecisionError, setMasDecisionError] = useState("");

  useEffect(() => {
    setValues(initial);
    setMasDecisionError("");
  }, [initial]);

  const updateValue = (key: string, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    if (key === "masDecision") setMasDecisionError("");
  };

  const handleSubmit = () => {
    const masField = section.fields.find((field) => field.key === "masDecision");
    const message = masField ? validateMasDecisionField(masField, values) : undefined;
    if (message) {
      setMasDecisionError(message);
      return;
    }
    const payload = Object.fromEntries(
      Object.entries(values).map(([key, value]) => {
        const field = section.fields.find((item) => item.key === key);
        if (field?.type === "date") return [key, displayToIso(value)];
        return [key, value];
      }),
    );
    onSubmit?.(payload);
  };

  const firstRowFields = section.fields.slice(0, 3);
  const secondRowFields = section.fields.slice(3);

  const renderField = (field: MasDecisionField) => {
    const value = values[field.key] ?? "";
    if (field.type === "date") {
      const parsed = value ? dayjs(value, DISPLAY_DATE, true) : null;
      return (
        <CustomBox key={field.key} sx={controlHeightSx}>
          <Calendar
            label={field.label}
            value={parsed?.isValid() ? parsed : null}
            format={DISPLAY_DATE}
            maxDate={dayjs()}
            disableTodayAndFuture={false}
            onChange={(next: Dayjs | null) =>
              updateValue(field.key, next?.isValid() ? next.format(DISPLAY_DATE) : "")
            }
          />
        </CustomBox>
      );
    }
    if (field.type === "select") {
      const options = withMasterEmptyHint(resolveSelectOptions(field));
      const fieldError = field.key === "masDecision" ? masDecisionError : "";
      return (
        <CustomBox key={field.key} sx={controlHeightSx}>
          <CustomSelect
            label={`${field.label} *`}
            placeholder="Select"
            fullWidth
            value={value}
            error={fieldError.length > 0}
            helperText={fieldError || undefined}
            options={options.map((option) => ({
              label: option.label,
              value: option.value,
              disabled: "disabled" in option ? Boolean(option.disabled) : false,
            }))}
            onChange={(next) => updateValue(field.key, next)}
          />
        </CustomBox>
      );
    }
    const isRemarks = field.key === "remarks";
    return (
      <CustomBox key={field.key} sx={controlHeightSx}>
        <CustomTextField
          labelText={field.label}
          fullWidth
          size="small"
          multiline={isRemarks}
          minRows={1}
          value={value}
          onChange={(event) => updateValue(field.key, event.target.value)}
        />
      </CustomBox>
    );
  };

  return (
    <Box
      component="section"
      aria-label={section.title}
      sx={{ display: "flex", flexDirection: "column", gap: 1.25 }}
    >
      <Box
        sx={{
          p: 1.25,
          display: "flex",
          flexDirection: "column",
          gap: 1.25,
          border: "1px solid #D8D8D8",
          borderLeft: `4px solid ${colors.primary}`,
          borderRadius: 2,
          backgroundColor: colors.white,
        }}
      >
        <CustomBox
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "repeat(3, minmax(0, 1fr))" },
            gap: 1.25,
          }}
        >
          {firstRowFields.map(renderField)}
        </CustomBox>
        {secondRowFields.length > 0 ? (
          <CustomBox
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" },
              gap: 1.25,
            }}
          >
            {secondRowFields.map(renderField)}
          </CustomBox>
        ) : null}
      </Box>
      <Box sx={{ display: "flex", justifyContent: "center" }}>
        <CustomButton variant="contained" disabled={submitting} onClick={handleSubmit}>
          Submit
        </CustomButton>
      </Box>
    </Box>
  );
}