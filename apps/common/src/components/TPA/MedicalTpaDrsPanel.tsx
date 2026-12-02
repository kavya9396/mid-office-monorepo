import { useTheme } from "@mui/material/styles";
import { CustomBox, CustomTypography } from "@insurance-poc/ui";
import { TpaApiFailureStrip } from "./TpaApiFailureStrip";
import { TpaDetailsGrid } from "./TpaDetailsGrid";
import { TpaServiceProviderForm } from "./TpaServiceProviderForm";
import type {
  MedicalTpaDrsRecord,
  MedicalTpaSelectOption,
  MedicalTpaSubmitPayload,
} from "./types";

export type MedicalTpaDrsPanelProps = {
  record: MedicalTpaDrsRecord;
  serviceProviderOptions: MedicalTpaSelectOption[];
  reasonOptions: MedicalTpaSelectOption[];
  readOnly?: boolean;
  submitting?: boolean;
  onSubmit?: (payload: MedicalTpaSubmitPayload) => void | Promise<void>;
  taskId?: string;
  instanceId?: string;
  /** Inbox TPA error tasks show the failure strip. Application-number search hides it. */
  showApiFailureReason?: boolean;
};

export function MedicalTpaDrsPanel({
  record,
  serviceProviderOptions,
  reasonOptions,
  readOnly = false,
  submitting = false,
  onSubmit,
  taskId,
  instanceId,
  showApiFailureReason = true,
}: Readonly<MedicalTpaDrsPanelProps>) {
  const theme = useTheme();
  const failureMessage = record.failureReason.trim();
  const hasDetails = Object.keys(record.details).length > 0;

  return (
    <CustomBox
      sx={{
        mx: { xs: 0.5, sm: 1.75 },
        my: { xs: 1.25, md: 0 },
        flex: { md: 1 },
        height: { xs: "auto", md: "100%" },
        maxHeight: { md: "100%" },
        minHeight: 0,
        display: "flex",
        flexDirection: "column",
        border: "1px solid #D8D8D8",
        borderRadius: "10px",
        boxShadow: "0 5px 18px rgba(0, 0, 0, .06)",
        overflow: "hidden",
        bgcolor: "#fff",
      }}
    >
      <CustomBox
        sx={{
          height: 44,
          flex: "0 0 44px",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          px: 2,
          bgcolor: theme.palette.primary.main,
          color: "#fff",
        }}
      >
        <CustomTypography
          component="h1"
          sx={{ m: 0, fontSize: "16px", fontWeight: 700, letterSpacing: "0.1px" }}
        >
          Application No: {record.applicationNo}
        </CustomTypography>
      </CustomBox>

      <CustomBox
        sx={{
          flex: 1,
          minHeight: 0,
          display: "grid",
          gridTemplateRows: "auto minmax(0, 1fr)",
          overflow: "hidden",
          borderBottom: "1px solid #E3E3E3",
        }}
      >
        <CustomBox
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-start",
            flexWrap: "wrap",
            gap: 1.5,
            px: 1.5,
            py: 0.75,
            minHeight: 34,
            bgcolor: "#fff1e6",
            borderBottom: "1px solid #F1D4BF",
          }}
        >
          <CustomTypography
            component="span"
            sx={{ fontSize: "12.5px", fontWeight: 700, color: "#263238" }}
          >
            Medical TPA Details
          </CustomTypography>
          {showApiFailureReason && hasDetails && failureMessage.length > 0 ? (
            <TpaApiFailureStrip
              reason={record.failureReason}
              detail={record.failureDetail}
            />
          ) : null}
        </CustomBox>
        {hasDetails ? (
          <TpaDetailsGrid details={record.details} />
        ) : (
          <CustomBox role="alert" sx={{ px: 1.75, py: 1.5, overflowY: "auto" }}>
            <CustomTypography
              sx={{ m: 0, color: "#a3201a", fontSize: "12px", fontWeight: 700, lineHeight: 1.45 }}
            >
              {failureMessage.length > 0 ? failureMessage : "Unable to load Medical TPA details."}
            </CustomTypography>
          </CustomBox>
        )}
      </CustomBox>

      <CustomBox sx={{ flex: "0 0 auto", minHeight: 0 }}>
        <TpaServiceProviderForm
          serviceProviderOptions={serviceProviderOptions}
          defaultServiceProvider={record.defaultServiceProvider}
          reasonOptions={reasonOptions}
          readOnly={readOnly}
          submitting={submitting}
          onSubmit={
            onSubmit
              ? (fields) => {
                  const reasonLabel =
                    reasonOptions.find((option) => option.value === fields.reason)?.label.trim() ??
                    "";
                  void onSubmit({
                    applicationNo: record.applicationNo,
                    taskId,
                    instanceId,
                    serviceProvider: fields.serviceProvider,
                    reason: reasonLabel.length > 0 ? reasonLabel : fields.reason,
                    remarks: fields.remarks,
                  });
                }
              : undefined
          }
        />
      </CustomBox>
    </CustomBox>
  );
}
