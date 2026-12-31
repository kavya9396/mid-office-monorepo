import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  getDrsApplicationNo,
  getDrsMemberId,
  getDrsRoleType,
  setDrsOpenContext,
} from "@insurance-poc/utils";
import { MmtGrievanceDrsPage } from "./MmtGrievanceDrsPage";
import DvtUser from "./DvtUser";
import PreIssuanceDvtUser from "./PreIssuanceDvtUser";
import GuwUser from "./GuwUser";
import { RefCmoDrsPage } from "./RefCmoDrsPage";
import { HoCmoDrs } from "./HoCmoDrs";
import { VendorCmoDrs } from "./VendorCmoDrs";
import { DrsNoDataGate } from "@insurance-poc/common/drs-no-data-gate";
import { groupDrsApi } from "../../services/drsApi";
import { fetchGuwMembers, referralConfigForRoleType } from "../../services/drsService";
import { ReferralDrsPage } from "../referral-uw/ReferralDrsPage";
import DptNmrUser from "./DptNmrUser";
import DptMrUser from "./DptMrUser";
import ReinsurerUser from "./ReinsurerUser";
import { TpaDrsPage } from "./TpaDrsPage";
import { findGroupDrsTaskConfig } from "../../config/drsTaskConfig";
import MasDrsScreen from "./MasDrsScreen";

interface MemberEntryProps {
  /** Member selection page opened when the DRS payload holds more than one member. */
  memberSelectionPath: string;
  children: JSX.Element;
}

/**
 * GUW / HOD / Sr UW entry: the DRS API (same request body as DVT, `roleType` from the task config) returns
 * the members. When it holds more than one member and no member is selected yet, go to the member selection
 * page; otherwise open the DRS directly.
 */
function MemberEntry({ memberSelectionPath, children }: Readonly<MemberEntryProps>) {
  const { applicationNo: applicationNoParam } = useParams();
  const navigate = useNavigate();
  const applicationNo = getDrsApplicationNo() || applicationNoParam?.trim() || "";
  const memberId = getDrsMemberId();
  const needsCheck = memberId === "" && applicationNo !== "";
  const [checked, setChecked] = useState(!needsCheck);

  useEffect(() => {
    if (!needsCheck) return;
    let active = true;
    void fetchGuwMembers(applicationNo, getDrsRoleType()).then((members) => {
      if (!active) return;
      if (members.length > 1) {
        setDrsOpenContext({
          applicationNo,
          memberCount: members.length,
          memberId: "",
        });
        void navigate(memberSelectionPath, { replace: true });
      } else {
        setDrsOpenContext({ applicationNo, memberCount: 1, memberId: "" });
        setChecked(true);
      }
    });
    return () => {
      active = false;
    };
  }, [needsCheck, applicationNo, memberSelectionPath, navigate]);

  return checked ? children : null;
}

function GuwEntry() {
  return (
    <MemberEntry memberSelectionPath="/guw/member-selection">
      <GuwUser />
    </MemberEntry>
  );
}

/** HOD / Sr UW: same member entry as GUW, then the referral DRS (prototype hod-drs / sr-uw-drs). */
function ReferralEntry({ roleType }: Readonly<{ roleType: string }>) {
  const config = referralConfigForRoleType(roleType);
  if (!config) return null;
  return (
    <MemberEntry memberSelectionPath="/referral/member-selection">
      <ReferralDrsPage config={config} />
    </MemberEntry>
  );
}

/**
 * `/app/{applicationNo}/drs` — the inbox session `roleType` (from the role-list response) is looked up in
 * `GROUP_DRS_TASK_CONFIG`; its `screenType` picks the screen. A new task needs a config entry only.
 */
const SCREEN_BY_SCREEN_TYPE: Record<string, () => JSX.Element | null> = {
  GUW_INFORMAL: GuwEntry,
  GUW_FORMAL: GuwEntry,
  DVT_INFORMAL: DvtUser,
  PRE_ISSUANCE_DVT: PreIssuanceDvtUser,
  MMT: MmtGrievanceDrsPage,
  GRP_DE_NMR: DptNmrUser,
  GRP_DE_MR: DptMrUser,
  REINSURER: ReinsurerUser,
  VENDOR_CMO: VendorCmoDrs,
  REF_CMO: RefCmoDrsPage,
  HO_CMO: HoCmoDrs,
  MAS: MasDrsScreen,
  TPA: () => <TpaDrsPage showApiFailureReason />,
};

function GroupDrsScreen() {
  const roleType = getDrsRoleType();
  if (referralConfigForRoleType(roleType)) return <ReferralEntry roleType={roleType} />;
  const taskConfig = findGroupDrsTaskConfig(roleType);
  console.log("Screen", taskConfig)
  const Screen = taskConfig ? SCREEN_BY_SCREEN_TYPE[taskConfig.screenType] : undefined;
  console.log("Screen", Screen)
  if (!Screen) return <div>Page not found</div>;
  return <Screen />;
}

/** Shows the "No data found" error page when the DRS API returns 200 with an empty `membersDetails`. */
export function GroupDrsPage() {
  return (
    <DrsNoDataGate apiReducerPath={groupDrsApi.reducerPath}>
      <GroupDrsScreen />
    </DrsNoDataGate>
  );
}

export default GroupDrsPage;