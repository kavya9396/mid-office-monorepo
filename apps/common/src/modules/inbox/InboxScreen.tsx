import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { drsRoutePath, searchApplicationRoutePath, tpaMedicalRoutePath } from "@insurance-poc/routes";
import Box from "@mui/material/Box";
import { SearchApplicationDialog } from "../../components/SearchApplication/SearchApplicationDialog";
import { TpaMedicalSearchDialog } from "../../components/TPA/TpaMedicalSearchDialog";
import Typography from "@mui/material/Typography";
import { CustomButton, CustomLoader, CustomSnackbar } from "@insurance-poc/ui";
import { clearRequirementMstContext } from "../../components/Requirement Mgmt/requirementMstSession";
import {
  clearDrsTaskIds,
  getInboxSelectedTask,
  getLastLoginAt,
  readApiErrorMessage,
  setDrsOpenContext,
  setInboxSelectedTask,
} from "@insurance-poc/utils";
import type { ClaimTaskResponse } from "../../services/landingInboxQueries";
import {
  casesForTask,
  firstPoolKey,
  poolKeysInOrder,
  type InboxCase,
  type InboxData,
} from "./inboxApi";
import { taskDetailsTitle, toDisplayLabel } from "./inboxFormat";
import { InboxSidebar, type InboxUtilityItem } from "./InboxSidebar";
import AdminCaseMovementUtility from "../caseMovementUtility/CaseMovement";
import BulkComments from "../bulkCommentsUtility/BulkComments";
import FupCodeClosure from "../fupCodeClosureUtility/FupCodeClosure";
import UserManagement from "../userManagementUtility/UserManagement";
import ReinsurerDecision from "../reinsurerDecisionUtility/ReinsurerDecision";
import CaseReallocation from "../caseReallocationUtility/CaseReallocation";
import BulkClaimReview from "../bulkClaimReviewUtility/BulkClaimReview";
import DecisionUpdate from "../decisionUpdateUtility/DecisionUpdate";
import { InboxTable } from "./InboxTable";

export type InboxBusiness = "RETAIL" | "GROUP";

const ADMIN_UTILITIES: InboxUtilityItem[] = [
  { key: "admin-case-movement-utility", label: "Admin Case Movement Utility" },
  { key: "bulk-comments", label: "Bulk Comments" },
  { key: "fup-code-closure", label: "FUP Code Closure" },
  // { key: "decision-update", label: "Decision Update" },
  { key: "user-management", label: "User Management" },
  { key: "reinsurer-decision", label: "Reinsurer Decision" },
  { key: "case-reallocation", label: "Case Reallocation" },
  { key: "bulk-claim-review", label: "Bulk Claim Review" },
  { key: "decision-update", label: "Decision Update" },
];

function UtilityPanel({ utilityKey }: Readonly<{ utilityKey: string }>) {
  switch (utilityKey) {
    case "admin-case-movement-utility":
      return <AdminCaseMovementUtility />;
    case "bulk-comments":
      return <BulkComments />;
    case "fup-code-closure":
      return <FupCodeClosure />;
    // case "decision-update":
    //   return <DecisionUpdate />;
    case "user-management":
      return <UserManagement />;
    case "reinsurer-decision":
      return <ReinsurerDecision />;
    case "bulk-claim-review":
      return <BulkClaimReview/>;
    case "case-reallocation":
      return <CaseReallocation/>;
    case "decision-update":
      return <DecisionUpdate/>;
    default:
      return null;
  }
}

function readFieldText(value: InboxCase["fields"][string]): string {
  if (typeof value === "string") return value.trim();
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function drsRoleFromInboxCase(item: InboxCase): string {
  const role = readFieldText(item.fields.role);
  if (
    role === "GROUP_FORMAL_GUW_USER" ||
    role === "GROUP_GUW_USER" ||
    role === "GROUP_GUW_FORMAL_USER" ||
    role === "GROUP_GUW_INFORMAL_USER"
  ) {
    return role;
  }
  const fromApi = readFieldText(item.fields.roleType) || role;
  if (fromApi.length > 0) {
    return fromApi;
  }
  return item.poolName;
}

type InboxScreenProps = {
  businessType: InboxBusiness;
  data: InboxData | null;
  loading: boolean;
  error: string;
  onRetry: () => void;
  onLoadColumns?: (poolKey: string) => Promise<string[]>;
  onSaveColumns?: (poolKey: string, selectedFields: string[]) => Promise<string[]>;
  onClaimTask?: (taskId: string) => Promise<ClaimTaskResponse>;
  /** App-owned TPA details fetch, then that app's TPA route. */
  onSearchTpaMedical?: (applicationNo: string) => Promise<void>;
};

export function InboxScreen({
  businessType,
  data,
  loading,
  error,
  onRetry,
  onLoadColumns,
  onSaveColumns,
  onClaimTask,
  onSearchTpaMedical,
}: Readonly<InboxScreenProps>) {
  const navigate = useNavigate();
  const [notice, setNotice] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [casesOpen, setCasesOpen] = useState(true);
  const [selectedTask, setSelectedTask] = useState(() => getInboxSelectedTask() ?? "ALL_CASES");
  const [selectedUtility, setSelectedUtility] = useState<string | null>(null);
  const [searchDialogOpen, setSearchDialogOpen] = useState(false);
  const [tpaDialogOpen, setTpaDialogOpen] = useState(false);
  const [lastLoginAt] = useState(() => getLastLoginAt());

  useEffect(() => {
    clearDrsTaskIds();
    clearRequirementMstContext();
  }, []);

  const pools = useMemo(() => {
    if (!data) return [] as string[];
    return poolKeysInOrder(data);
  }, [data]);

  const counts = useMemo(() => {
    const next: Record<string, number> = {};
    if (!data) return next;
    for (const pool of pools) {
      next[pool] = data.poolData[pool]?.length ?? 0;
    }
    return next;
  }, [data, pools]);

  const totalCount = data
    ? Object.values(data.poolData).reduce((total, cases) => total + (cases?.length ?? 0), 0)
    : 0;
  const poolSet = useMemo(() => new Set(pools), [pools]);
  const activeTask = selectedTask === "ALL_CASES" || poolSet.has(selectedTask) ? selectedTask : "ALL_CASES";

  const columnContextKey = useMemo(() => {
    if (!data || pools.length === 0) return null;
    if (activeTask === "ALL_CASES") return firstPoolKey(data);
    return activeTask;
  }, [activeTask, data, pools.length]);

  const cases = useMemo(
    () => (data ? casesForTask(data, activeTask) : []),
    [activeTask, data],
  );

  async function openCase(item: InboxCase) {
    const caseBusiness = item.fields.businessType;
    if (typeof caseBusiness === "string" && caseBusiness.length > 0 && caseBusiness !== businessType) {
      setNotice(`Cannot open ${item.applicationNo} in the ${businessType} application.`);
      return;
    }
    if (item.applicationNo.length === 0) {
      setNotice("This task is missing an application number.");
      return;
    }
    const drsTarget = drsRoutePath(item.applicationNo);
    const taskId = readFieldText(item.fields.taskId);
    const instanceId = readFieldText(item.fields.instanceId);

    const persistTaskContext = () => {
      const roleType = drsRoleFromInboxCase(item);
      const role = readFieldText(item.fields.role);
      // Header label comes from the role type (e.g. GUW_TASK -> "GUW Task"), not the `role` key (GROUP_GUW_USER).
      const roleLabel = toDisplayLabel(
        readFieldText(item.fields.roleType) || roleType || item.poolName || activeTask,
      );
      if (taskId.length > 0 || instanceId.length > 0 || roleType.length > 0 || roleLabel.length > 0) {
        setDrsOpenContext({
          taskId,
          instanceId,
          roleType,
          role,
          roleLabel,
          applicationNo: item.applicationNo,
          poolName: item.poolName,
        });
      } else {
        clearDrsTaskIds();
      }
    };

    if (onClaimTask && taskId.length > 0) {
      try {
        const response = await onClaimTask(taskId);
        const errorCode = String(response?.errorCode ?? "").trim();
        const isSuccess =
          errorCode === "200" || (response?.success === true && errorCode !== "400");
        if (isSuccess) {
          persistTaskContext();
          void navigate(drsTarget);
          return;
        }
        const apiMessage = String(response?.message ?? "").trim();
        if (apiMessage.length > 0) setNotice(apiMessage);
        return;
      } catch (err: unknown) {
        const apiMessage = readApiErrorMessage(err);
        if (apiMessage.length > 0) setNotice(apiMessage);
        return;
      }
    }

    persistTaskContext();
    void navigate(drsTarget);
  }

  if (loading) {
    return <CustomLoader message="Loading inbox" height="100%" />;
  }

  return (
    <Box sx={{ height: "100%", minHeight: 0, display: "flex", alignItems: "stretch", overflow: "hidden", backgroundColor: "#FFF8F3" }}>
      <InboxSidebar
        pools={pools}
        counts={counts}
        totalCount={totalCount}
        selectedTask={activeTask}
        collapsed={collapsed}
        casesOpen={casesOpen}
        lastLoginAt={lastLoginAt}
        onToggleCollapsed={() => setCollapsed((current) => !current)}
        onToggleCases={() => setCasesOpen((current) => !current)}
        onSelectTask={(taskKey) => {
          setSelectedUtility(null);
          setSelectedTask(taskKey);
          setInboxSelectedTask(taskKey);
        }}
        utilities={businessType === "RETAIL" ? ADMIN_UTILITIES : undefined}
        selectedUtility={selectedUtility}
        onSelectUtility={setSelectedUtility}
        onOpenSearch={() => setSearchDialogOpen(true)}
        onOpenTpaMedical={() => setTpaDialogOpen(true)}
      />
      <Box sx={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", overflow: "hidden", p: 2 }}>
        {selectedUtility ? (
          <Box
            sx={{
              flex: 1,
              minWidth: 0,
              minHeight: 0,
              overflow: "auto",
              "& > *:first-of-type": { minHeight: 0 },
            }}
          >
            <UtilityPanel utilityKey={selectedUtility} />
          </Box>
        ) : error.length > 0 ? (
          <Box sx={{ m: 2 }}>
            <Typography sx={{ mb: 1 }}>{error}</Typography>
            <CustomButtonRetry onRetry={onRetry} />
          </Box>
        ) : (
          <InboxTable
            title={taskDetailsTitle(activeTask)}
            cases={cases}
            inboxData={data}
            columnContextKey={columnContextKey}
            onOpen={openCase}
            onLoadColumns={onLoadColumns}
            onSaveColumns={onSaveColumns}
            onColumnNotice={setNotice}
          />
        )}
      </Box>
      <CustomSnackbar open={notice.length > 0} message={notice} severity="error" onClose={() => setNotice("")} />
      <SearchApplicationDialog
        open={searchDialogOpen}
        onClose={() => setSearchDialogOpen(false)}
        onSubmit={(appNo) => {
          setSearchDialogOpen(false);
          void navigate(searchApplicationRoutePath(appNo));
        }}
      />
      <TpaMedicalSearchDialog
        open={tpaDialogOpen}
        onClose={() => setTpaDialogOpen(false)}
        onSubmit={async (appNo) => {
          if (onSearchTpaMedical) {
            await onSearchTpaMedical(appNo);
          } else {
           void navigate(tpaMedicalRoutePath(appNo));
          }
          setTpaDialogOpen(false);
        }}
      />
    </Box>
  );
}

function CustomButtonRetry({ onRetry }: Readonly<{ onRetry: () => void }>) {
  return (
    <CustomButton variant="text" onClick={onRetry} sx={{ color: "#9A2529", p: 0, fontWeight: 700 }}>
      Retry
    </CustomButton>
  );
}
