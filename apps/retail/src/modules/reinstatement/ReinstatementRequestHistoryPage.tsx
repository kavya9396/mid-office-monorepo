import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { OpenTasks, type OpenTaskItem } from "@insurance-poc/common/open-tasks";
import { CustomBox, CustomLoader, CustomTypography } from "@insurance-poc/ui";
import { getDrsApplicationNo, getDrsMemberId, getDrsRoleType } from "@insurance-poc/utils";
import { fetchCuwDrs } from "../../services/drsService";

type PageState =
  | { kind: "loading" }
  | { kind: "missing-id" }
  | { kind: "not-found" }
  | { kind: "ready"; rows: OpenTaskItem[] };

/**
 * Request History page (opened from the SDT row button on the SUW Reinstatement DRS).
 * Structure is taken from the Open Tasks quick-link page (title bar, count pill, table, paging).
 * Rows come from the DRS `requestHistory` sub-section (same row shape as `openOtherTasks`).
 */
export function ReinstatementRequestHistoryPage() {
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
      setPage(
        record
          ? { kind: "ready", rows: record.quickLinks.requestHistory ?? [] }
          : { kind: "not-found" },
      );
    });
    return () => {
      active = false;
    };
  }, [applicationNo, memberId, roleType]);

  if (page.kind === "loading") return <CustomLoader message="Loading Request History" />;
  if (page.kind !== "ready") {
    return (
      <CustomBox sx={{ p: 3 }}>
        <CustomTypography sx={{ fontSize: 14, color: "#302a27" }}>
          {page.kind === "missing-id" ? "Application number is missing." : "Application not found."}
        </CustomTypography>
      </CustomBox>
    );
  }
  return (
    <CustomBox sx={{ p: { xs: 1, sm: 1.5 }, maxWidth: 1536, mx: "auto" }}>
      <OpenTasks title="Request History" tasks={page.rows} />
    </CustomBox>
  );
}

export default ReinstatementRequestHistoryPage;
