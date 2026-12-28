import { useEffect, useState } from "react";
import {
  canInvokeBreRetrigger,
  readApiErrorMessage,
  setBreRetriggerCount,
} from "@insurance-poc/utils";
import { drsRoutePath } from "@insurance-poc/routes";
import type { RequirementItem } from "@insurance-poc/common/requirement-mgmt";
import { useRetriggerGroupBreMutation } from "../../services/breRetriggerApi";
import {
  useGetGuwMemberUwDecisionQuery,
  useGetGuwUwDecisionHistoryQuery,
  useLazyGetGuwClaimAuditListQuery,
  useSaveGroupDrsRequirementsMutation,
} from "../../services/drsApi";
import {
  GUW_LOB,
  buildBreStatusChips,
  fetchGuwDrs,
  mapClaimAuditListPayload,
  type GuwClaimAuditSection,
  type GuwDrsRecord,
  type ReferralDecisionHistoryRow,
} from "../../services/drsService";
import { getGroupDrsTaskConfig } from "../../config/drsTaskConfig";
import type { BreRetriggerFinalOverrides } from "./GuwDrsParts";

export type GuwPageState =
  | { kind: "loading" }
  | { kind: "missing-id" }
  | { kind: "not-found" }
  | { kind: "ready"; record: GuwDrsRecord };

/** The API's error message, or `fallback` when it has none. */
const apiMessageOr = (reason: unknown, fallback: string): string => {
  const message = readApiErrorMessage(reason);
  return message.length > 0 ? message : fallback;
};

/** DRS, financial and medical page paths for the application ("" while there is no application). */
export const readGuwPaths = (applicationNo: string) => ({
  drsBasePath: applicationNo ? drsRoutePath(applicationNo) : "",
  financialPath: applicationNo ? drsRoutePath(applicationNo, "financial") : "",
  medicalPath: applicationNo ? drsRoutePath(applicationNo, "medical") : "",
});

/** Underwriting Decision History: same `parallel-decision` GET as the HOD / Sr UW page. */
export const useGuwDecisionHistory = (
  applicationNo: string,
  memberId: string,
  roleType: string,
): ReferralDecisionHistoryRow[] => {
  const query = useGetGuwUwDecisionHistoryQuery(
    {
      appNo: applicationNo,
      partyId: memberId || undefined,
      screenType: getGroupDrsTaskConfig(roleType).screenType ?? "GUW",
      lob: GUW_LOB,
    },
    { skip: !applicationNo },
  );
  return query.data ?? [];
};

/**
 * Member-level UW decision (`uw-decision/fetch`, `level: "member"`): called once the DRS of a selected
 * member has loaded and its `partyId` is known. Does nothing without a selected member.
 */
export const useGuwMemberUwDecision = (
  applicationNo: string,
  memberId: string,
  roleType: string,
  partyId: string,
): void => {
  useGetGuwMemberUwDecisionQuery(
    {
      applicationNumber: applicationNo,
      partyId,
      screenType: getGroupDrsTaskConfig(roleType).screenType ?? "GUW",
      lob: GUW_LOB,
    },
    { skip: !applicationNo || !memberId || !partyId },
  );
};

/** Loads the GUW DRS record for the application / member / role. */
export const useGuwDrsPage = (applicationNo: string, memberId: string, roleType: string) => {
  const [page, setPage] = useState<GuwPageState>(
    applicationNo ? { kind: "loading" } : { kind: "missing-id" },
  );

  useEffect(() => {
    if (!applicationNo) {
      setPage({ kind: "missing-id" });
      return;
    }
    let active = true;
    setPage({ kind: "loading" });
    void fetchGuwDrs(applicationNo, memberId, roleType).then((record) => {
      if (!active) return;
      setPage(record ? { kind: "ready", record } : { kind: "not-found" });
    });
    return () => {
      active = false;
    };
  }, [applicationNo, memberId, roleType]);

  return [page, setPage] as const;
};

/** BRE retrigger: result overrides, the retrigger-limit dialog and the retrigger action. */
export const useGuwBreRetrigger = (
  applicationNo: string,
  notify: (message: string) => void,
  onRetriggered?: () => void,
) => {
  const [retriggerGroupBre, state] = useRetriggerGroupBreMutation();
  const [finals, setFinals] = useState<BreRetriggerFinalOverrides>({});
  const [barDecision, setBarDecision] = useState<string | null>(null);
  const [limitDialogOpen, setLimitDialogOpen] = useState(false);

  useEffect(() => {
    setFinals({});
    setBarDecision(null);
  }, [applicationNo]);

  const retrigger = async () => {
    const appNo = applicationNo.trim();
    if (appNo.length === 0) {
      notify("Application number is missing.");
      return;
    }
    if (state.isLoading) return;
    if (!canInvokeBreRetrigger()) {
      setLimitDialogOpen(true);
      return;
    }
    try {
      const mapped = await retriggerGroupBre({ applicationNumber: appNo }).unwrap();
      setBreRetriggerCount(mapped.reTriggerCount);
      setBarDecision(mapped.barDecision);
      setFinals(mapped.rows);
      onRetriggered?.();
    } catch (reason: unknown) {
      setFinals((previous) => ({ ...previous, status: "" }));
      notify(apiMessageOr(reason, "Unable to retrigger BRE."));
    }
  };

  return { finals, barDecision, limitDialogOpen, setLimitDialogOpen, isLoading: state.isLoading, retrigger };
};

/** Claim Audit rows from the claim-audit list API; `override` is null until they have been loaded. */
export const useGuwClaimAudit = (
  applicationNo: string,
  memberId: string,
  notify: (message: string) => void,
  onLoaded: () => void,
) => {
  const [fetchClaimAuditList] = useLazyGetGuwClaimAuditListQuery();
  const [override, setOverride] = useState<GuwClaimAuditSection | null>(null);

  useEffect(() => {
    setOverride(null);
  }, [applicationNo, memberId]);

  const open = async (record: GuwDrsRecord) => {
    try {
      const payload = await fetchClaimAuditList({
        applicationNumber: record.applicationNo || applicationNo,
        partyId: record.partyId,
      }).unwrap();
      setOverride(mapClaimAuditListPayload(payload, record.sections.claimAudit));
      onLoaded();
    } catch (reason: unknown) {
      notify(apiMessageOr(reason, "Unable to load Claim Audit."));
    }
  };

  return { override, open };
};

/** Saves requirement edits and merges the saved list back into the loaded record. */
export const useGuwSaveRequirements = (
  page: GuwPageState,
  setPage: (update: (previous: GuwPageState) => GuwPageState) => void,
  applicationNo: string,
  roleType: string,
  notify: (message: string) => void,
) => {
  const [saveGroupDrsRequirements] = useSaveGroupDrsRequirementsMutation();
  const drsTaskConfig = getGroupDrsTaskConfig(roleType);

  return async (updatedRequirements: RequirementItem[]) => {
    const record = page.kind === "ready" ? page.record : undefined;
    try {
      const saved = await saveGroupDrsRequirements({
        applicationNo,
        roleType: drsTaskConfig.roleType,
        screenType: drsTaskConfig.screenType,
        businessType: drsTaskConfig.businessType,
        lob: "G",
        requirements: updatedRequirements,
        initialRequirements: record?.requirements,
        ...(record ? { drsData: record.drsData, caseType: record.caseType } : {}),
      }).unwrap();
      setPage((prev) =>
        prev.kind === "ready"
          ? {
              kind: "ready",
              record: {
                ...prev.record,
                requirements: saved,
                breData: { ...prev.record.breData, statusChips: buildBreStatusChips(saved) },
              },
            }
          : prev,
      );
      notify("Requirements saved successfully.");
    } catch (err: unknown) {
      notify(apiMessageOr(err, "Failed to save requirements."));
    }
  };
};
