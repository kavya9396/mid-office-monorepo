import {
  CustomBox,
  CustomButton,
  CustomTypography,
  DangerIcon,
  colors,
} from "@insurance-poc/ui";
import { commonPaths, replaceUrl } from "@insurance-poc/routes";

/** `noData`: the API answered 200 but returned an empty array. */
export type ErrorPageStatus = 403 | 404 | 500 | "noData";

export type ErrorPageAction = {
  label: string;
  onClick: () => void;
};

export type ErrorPageProps = {
  /** Picks the default code, title and description. Defaults to 404. */
  status?: ErrorPageStatus;
  /** Overrides the default title for the status. */
  title?: string;
  /** Overrides the default description for the status. */
  description?: string;
  /** Defaults to "Go to Login" ("Go back" for `noData`). */
  primaryAction?: ErrorPageAction;
  /** Defaults to "Go back" ("Refresh" for `noData`). */
  secondaryAction?: ErrorPageAction;
};

const STATUS_COPY: Record<
  ErrorPageStatus,
  { code: string; title: string; description: string }
> = {
  404: {
    code: "404",
    title: "Page not found",
    description:
      "The page you are looking for does not exist or may have been moved. Check the address or go back and try again.",
  },
  403: {
    code: "403",
    title: "Access denied",
    description:
      "You do not have permission to view this page. Contact your administrator if you think this is a mistake.",
  },
  500: {
    code: "500",
    title: "Something went wrong",
    description:
      "We could not complete your request because of an unexpected error. Please try again in a few moments.",
  },
  noData: {
    code: "200",
    title: "No data found",
    description:
      // `No details available for this Application No. - ${OS123456}`,
      `No details available for this Application No.`,
  },
};

const DEFAULT_PRIMARY: ErrorPageAction = {
  label: "Go to Login",
  onClick: () => replaceUrl(commonPaths.login),
};

const GO_BACK: ErrorPageAction = {
  label: "Go back",
  onClick: () => window.history.back(),
};

const REFRESH: ErrorPageAction = {
  label: "Refresh",
  onClick: () => window.location.reload(),
};

const actionButtonSx = {
  px: 2.5,
  py: 0.875,
  fontSize: "13px",
  fontWeight: 700,
  "&:focus-visible": { outline: "2px solid #e45f14", outlineOffset: 2 },
} as const;

export function ErrorPage({
  status = 404,
  title,
  description,
  primaryAction,
  secondaryAction,
}: Readonly<ErrorPageProps>) {
  const copy = STATUS_COPY[status];
  const isNoData = status === "noData";
  const primary = primaryAction ?? (isNoData ? GO_BACK : DEFAULT_PRIMARY);
  const secondary = secondaryAction ?? (isNoData ? REFRESH : GO_BACK);

  return (
    <CustomBox
      sx={{
        minHeight: "92dvh",
        display: "flex",
        flexDirection: "column",
        bgcolor: "#fff8f3",
        fontFamily: "Mulish, Arial, sans-serif",
        fontSize: "12px",
      }}
    >
      <CustomBox
        component="main"
        sx={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          px: 2,
          py: 4,
        }}
      >
        <CustomBox
          role={status === 500 ? "alert" : undefined}
          sx={{
            width: "100%",
            maxWidth: 520,
            overflow: "hidden",
            textAlign: "center",
            bgcolor: "#ffffff",
            border: "1px solid #e4dedb",
            borderRadius: "16px",
            boxShadow: `0 6px 24px ${colors.shadowBrand}`,
          }}
        >
          <CustomBox sx={{ height: 4, bgcolor: "primary.main" }} />

          <CustomBox
            sx={{
              px: { xs: 3, sm: 6 },
              py: { xs: 4, sm: 5 },
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 1.5,
            }}
          >
            <CustomBox
              sx={{
                width: 72,
                height: 72,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: "50%",
                color: "primary.main",
                bgcolor: colors.surfaceAccent,
                border: `1px solid ${colors.borderAccent}`,
              }}
            >
              <DangerIcon width={34} height={34} />
            </CustomBox>

            <CustomTypography
              component="p"
              sx={{
                m: 0,
                fontSize: "56px",
                fontWeight: 800,
                lineHeight: 1,
                letterSpacing: "2px",
                color: "#9a2529",
              }}
            >
              {copy.code}
            </CustomTypography>

            <CustomTypography
              component="h1"
              sx={{ m: 0, fontSize: "20px", fontWeight: 700, color: "#302a27" }}
            >
              {title ?? copy.title}
            </CustomTypography>

            <CustomTypography
              sx={{
                maxWidth: 400,
                fontSize: "13px",
                lineHeight: 1.6,
                color: "#7b716c",
              }}
            >
              {description ?? copy.description}
            </CustomTypography>

            <CustomBox
              sx={{
                mt: 2,
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "center",
                gap: 1.5,
              }}
            >
              <CustomButton
                variant="contained"
                onClick={primary.onClick}
                sx={actionButtonSx}
              >
                {primary.label}
              </CustomButton>
              <CustomButton
                variant="outlined"
                onClick={secondary.onClick}
                sx={actionButtonSx}
              >
                {secondary.label}
              </CustomButton>
            </CustomBox>
          </CustomBox>
        </CustomBox>
      </CustomBox>

      <CustomBox sx={{ flexShrink: 0, py: 1.5, textAlign: "center" }}>
        <CustomTypography
          component="span"
          sx={{ fontSize: "11px", color: "#7b716c" }}
        >
          © 2026 ICICI Life Insurance
        </CustomTypography>
      </CustomBox>
    </CustomBox>
  );
}
