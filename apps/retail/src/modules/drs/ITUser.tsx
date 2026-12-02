import { useNavigate, useParams } from "react-router-dom";
import {
  colors,
  CustomBox,
  CustomButton,
  CustomLoader,
  CustomTypography,
} from "@insurance-poc/ui";
import type { FieldData } from "@insurance-poc/common/field-card";
import { useGetItApplicationQuery, type ItApplication } from "../../services/itApplicationApi";

function readQueryError(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    if ("error" in error && typeof error.error === "string" && error.error.length > 0) {
      return error.error;
    }
    if ("message" in error && typeof error.message === "string" && error.message.length > 0) {
      return error.message;
    }
  }
  return "Unable to load the Retail DRS.";
}

function displayValue(value: string): string {
  return value.length > 0 ? value : "-";
}

function topFields(application: ItApplication): FieldData[] {
  return [
    { label: "Reference Number", value: displayValue(application.referenceNumber) },
    { label: "Raised By", value: displayValue(application.raisedBy) },
    { label: "Raised Date", value: displayValue(application.raisedDate) },
    { label: "User Role", value: displayValue(application.userRole) },
    { label: "Error Step", value: displayValue(application.errorStep) },
    { label: "Error Code", value: displayValue(application.errorCode) },
  ];
}

function bottomFields(application: ItApplication): FieldData[] {
  return [
    { label: "User Remarks", value: displayValue(application.userRemarks) },
    { label: "Error Description", value: displayValue(application.errorDescription) },
  ];
}

/** Retail DRS for `roleType` `IT_TASK`. */
const ITUser = () => {
  const { applicationNo: applicationNoParam } = useParams();
  const applicationNo = applicationNoParam?.trim() ?? "";
  const navigate = useNavigate();

  const itApplication = useGetItApplicationQuery(
    { applicationNo },
    { skip: applicationNo.length === 0, refetchOnMountOrArgChange: true },
  );

  if (itApplication.isLoading) {
    return <CustomLoader message="Loading application" />;
  }

  if (itApplication.isError) {
    return (
      <CustomBox sx={{ p: 2 }}>
        <CustomTypography>{readQueryError(itApplication.error)}</CustomTypography>
      </CustomBox>
    );
  }

  if (!itApplication.data) {
    return (
      <CustomBox sx={{ p: 2 }}>
        <CustomTypography>IT application not found.</CustomTypography>
      </CustomBox>
    );
  }

  const topRows = topFields(itApplication.data);
  const bottomRows = bottomFields(itApplication.data);

  return (
    <CustomBox
      sx={{
        position: "relative",
        minHeight: "100%",
        p: 2,
        display: "flex",
        gap: 2,
        flexDirection: "column",
      }}
    >   
      <CustomBox
        sx={{
          minWidth: 0,
          p: 0,
          backgroundColor: "#ffffff",
          borderRadius: "8px",
          overflow: "hidden",
        }}
      >
        <CustomTypography
          sx={{
            px: 0.75,
            py: 0.5,
            fontSize: "12px",
            fontWeight: 600,
            color: colors.white,
            backgroundColor: "primary.main",
          }}
        >
          IT Decision
        </CustomTypography>
        <CustomBox sx={{ p: 0.75, display: "flex", flexDirection: "column", gap: 1 }}>
          <CustomBox
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", md: "repeat(6, minmax(0, 1fr))" },
              columnGap: 1,
              rowGap: 0.75,
            }}
          >
            {topRows.map((field) => (
              <CustomBox key={field.label} sx={{ minWidth: 0 }}>
                <CustomTypography sx={{ fontSize: "12px", color: colors.textLabel, lineHeight: 1.35 }}>
                  {field.label}
                </CustomTypography>
                <CustomTypography
                  sx={{
                    mt: "3px",
                    fontSize: "10px",
                    color: colors.textStrong,
                    fontWeight: 600,
                    lineHeight: 1.35,
                    overflowWrap: "anywhere",
                  }}
                >
                  {field.value}
                </CustomTypography>
              </CustomBox>
            ))}
          </CustomBox>

          <CustomBox
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" },
              columnGap: 1,
              rowGap: 0.75,
            }}
          >
            {bottomRows.map((field) => (
              <CustomBox key={field.label} sx={{ minWidth: 0 }}>
                <CustomTypography sx={{ fontSize: "12px", color: colors.textLabel, lineHeight: 1.35 }}>
                  {field.label}
                </CustomTypography>
                <CustomTypography
                  sx={{
                    mt: "3px",
                    fontSize: "10px",
                    color: colors.textStrong,
                    fontWeight: 600,
                    lineHeight: 1.35,
                    overflowWrap: "anywhere",
                  }}
                >
                  {field.value}
                </CustomTypography>
              </CustomBox>
            ))}
          </CustomBox>
        </CustomBox>
      </CustomBox>

      <CustomBox sx={{ display: "flex", justifyContent: "center", gap: 2, py: 1 }}>
        <CustomButton variant="outlined" onClick={() => void navigate("/inbox")}>
          Close
        </CustomButton>
        <CustomButton variant="contained" onClick={() => void itApplication.refetch()}>
          Retry
        </CustomButton>
      </CustomBox>
    </CustomBox>
  );
};

export default ITUser;
