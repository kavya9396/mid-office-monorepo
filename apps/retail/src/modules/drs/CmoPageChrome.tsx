import { CustomBox, CustomLoader } from "@insurance-poc/ui";
import type { CmoPageKind } from "./cmoPageState";

type CmoPageChromeProps = {
  pageKind: CmoPageKind;
  applicationNo: string;
};

/** Loading and empty states shared by the Retail CMO screens. */
export function CmoPageChrome({ pageKind, applicationNo }: Readonly<CmoPageChromeProps>) {
  if (pageKind === "loading") return <CustomLoader message="Loading application" />;
  if (pageKind === "missing-id") {
    return (
      <CustomBox role="alert" sx={{ p: 2, color: "#302a27", fontSize: "12px" }}>
        Application number is missing.
      </CustomBox>
    );
  }
  if (pageKind === "not-found") {
    return (
      <CustomBox role="alert" sx={{ p: 2, color: "#302a27", fontSize: "12px" }}>
        No application header was found for {applicationNo}.
      </CustomBox>
    );
  }
  return null;
}
