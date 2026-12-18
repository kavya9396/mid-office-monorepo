import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { TPA_MEDICAL_HEADER_LABEL } from "@insurance-poc/common/tpa";
import { tpaMedicalRoutePath } from "@insurance-poc/routes";
import { clearBreRetriggerCount, clearInboxNavigationLoading, setDrsOpenContext } from "@insurance-poc/utils";
import { getInboxRefreshIntervalMs, useInboxLoading } from "@insurance-poc/common/inbox-refresh";
import { InboxScreen } from "@insurance-poc/common/inbox-screen";
import {
  useClaimGroupTaskMutation,
  useGetGroupInboxQuery,
  useLazyFetchGroupPoolColumnsQuery,
  useSaveGroupPoolColumnsMutation,
} from "../../services/inboxApi";
import { searchMedicalTpaDrs } from "../../services/tpaService";

function readQueryError(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    if ("error" in error && typeof error.error === "string" && error.error.length > 0) {
      return error.error;
    }
    if ("message" in error && typeof error.message === "string" && error.message.length > 0) {
      return error.message;
    }
  }
  return "Unable to load the Group inbox.";
}

export function GroupInboxPage() {
  const navigate = useNavigate();
  useEffect(() => {
    clearBreRetriggerCount();
    clearInboxNavigationLoading();
  }, []);

  // Reload the role list on entering the inbox (e.g. after completing a task), then poll at the
  // `misc` / `REFRESH_INBOX` master interval (seconds). 0 = no polling.
  const [pollingInterval] = useState(getInboxRefreshIntervalMs);
  const inbox = useGetGroupInboxQuery(undefined, {
    refetchOnMountOrArgChange: true,
    pollingInterval,
  });
  const inboxLoading = useInboxLoading(inbox);
  const [loadColumns] = useLazyFetchGroupPoolColumnsQuery();
  const [saveColumns] = useSaveGroupPoolColumnsMutation();
  const [claimTask] = useClaimGroupTaskMutation();
  const onLoadColumns = useCallback(
    (poolKey: string) => loadColumns(poolKey).unwrap(),
    [loadColumns],
  );
  const onSaveColumns = useCallback(
    (poolKey: string, selectedFields: string[]) => saveColumns({ poolKey, selectedFields }).unwrap(),
    [saveColumns],
  );
  const onClaimTask = useCallback(
    (taskId: string) => claimTask({ taskId }).unwrap(),
    [claimTask],
  );
  const onSearchTpaMedical = useCallback(
    async (applicationNo: string) => {
      try {
        await searchMedicalTpaDrs(applicationNo);
      } catch {
        // The TPA screen calls the fetch API itself and shows that response.
      }
      setDrsOpenContext({
        taskId: "",
        instanceId: "",
        roleType: "",
        roleLabel: TPA_MEDICAL_HEADER_LABEL,
        applicationNo,
        poolName: "",
        memberId: "",
        memberCount: 0,
      });
      void navigate(tpaMedicalRoutePath(applicationNo));
    },
    [navigate],
  );

  return (
    <InboxScreen
      businessType="GROUP"
      data={inbox.data ?? null}
      loading={inboxLoading}
      error={inbox.isError ? readQueryError(inbox.error) : ""}
      onRetry={() => {
        void inbox.refetch();
      }}
      onLoadColumns={onLoadColumns}
      onSaveColumns={onSaveColumns}
      onClaimTask={onClaimTask}
      onSearchTpaMedical={onSearchTpaMedical}
    />
  );
}
