import { useNavigate, useParams } from "react-router-dom";
import {
  colors,
  CustomBox,
  CustomButton,
  CustomLoader,
  CustomTypography,
} from "@insurance-poc/ui";
import { getDrsRoleType } from "@insurance-poc/utils";
import type { FieldData } from "@insurance-poc/common/field-card";
import { getRetailDrsTaskConfig } from "../../config/drsTaskConfig";
import { useGetRetailDrsQuery } from "../../services/drsApi";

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

// Static values from the IT Decision specification
const IT_DECISION_TOP_FIELDS: FieldData[] = [
  { label: "Reference Number", value: "IT-2026-000123" },
  { label: "Raised By", value: "Vijay Aahale" },
  { label: "Raised Date", value: "2026-08-29T10:30:00" },
  { label: "User Role", value: "CUW" },
  { label: "Error Step", value: "Complete Task Service" },
  { label: "Error Code", value: "IT-ERR-5001" },
];

const IT_DECISION_BOTTOM_FIELDS: FieldData[] = [
  {
    label: "User Remarks",
    value: "Application is unable to proceed due to an unexpected system error.",
  },
  {
    label: "Error Description",
    value: "Unable to complete the requested operation. Please retry after some time.",
  },
];

/** Retail DRS for `roleType` `IT_TASK`. */
const ITUser = () => {
  const { applicationNo: applicationNoParam } = useParams();
  const applicationNo = applicationNoParam?.trim() ?? "";
  const navigate = useNavigate();

  const drsTaskConfig = getRetailDrsTaskConfig(getDrsRoleType());
  const drsQueryArg = { applicationNo, ...drsTaskConfig };
  const drs = useGetRetailDrsQuery(drsQueryArg, {
    skip: applicationNo.length === 0,
    refetchOnMountOrArgChange: true,
  });

  if (drs.isLoading) {
    return <CustomLoader message="Loading application" />;
  }

  if (drs.isError || !drs.data) {
    return (
      <CustomBox sx={{ p: 2 }}>
        <CustomTypography>{readQueryError(drs.error)}</CustomTypography>
      </CustomBox>
    );
  }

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
            {IT_DECISION_TOP_FIELDS.map((field) => (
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
            {IT_DECISION_BOTTOM_FIELDS.map((field) => (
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
        <CustomButton variant="contained" onClick={() => void drs.refetch()}>
          Retry
        </CustomButton>
      </CustomBox>
    </CustomBox>
  );
};

export default ITUser;
