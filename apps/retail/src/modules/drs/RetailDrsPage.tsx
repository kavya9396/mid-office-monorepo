import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getDrsApplicationNo,
  getDrsMemberId,
  getDrsRoleType,
  setDrsOpenContext,
} from "@insurance-poc/utils";
import { MmtGrievanceDrsPage } from "./MmtGrievanceDrsPage";
import CvtUser from "./CvtUser";
import CvtReinstatementUser from "./CvtReinstatementUser";
import CptNmrUser from "./CptNmrUser";
import CptMrUser from "./CptMrUser";
import PreIssuanceCvtUser from "./PreIssuanceCvtUser";
import TpaDrsPage from "./TpaDrsPage";
import CuwUser from "./CuwUser";
import PivvUser from "./PivvUser";
import ReinsurerUser from "./ReinsurerUser";
import { HoCmoDrs } from "./HoCmoDrs";
import { VendorCmoDrs } from "./VendorCmoDrs";
import { RefCmoDrsPage } from "./RefCmoDrsPage";
import ReinstatementUser from "./ReinstatementUser";
import { DrsNoDataGate } from "@insurance-poc/common/drs-no-data-gate";
import { retailDrsApi } from "../../services/drsApi";
import { fetchCuwMembers, referralConfigForRoleType } from "../../services/drsService";
import { ReferralDrsPage } from "../referral-uw/ReferralDrsPage";
import { findRetailDrsTaskConfig } from "../../config/drsTaskConfig";
import RetailDrsRecordPage from "./RetailDrsRecordPage";
import PreLoginUser from "./PreLoginUser";
import ITUser from "./ITUser";
import { MasDrsScreen } from "./MasDrsScreen";
import { TelemerDrsPage } from "./TelemerDrsPage";

interface MemberEntryProps {
  /** Member selection page opened when the DRS payload holds more than one member. */
  memberSelectionPath: string;
  children: JSX.Element;
}

/**
 * CUW / HOD / Sr UW entry: the DRS API (`roleType` from the task config) returns the members. When it holds
 * more than one member and no member is selected yet, go to the member selection page; otherwise open the DRS.
 */
function MemberEntry({ memberSelectionPath, children }: Readonly<MemberEntryProps>) {
  const navigate = useNavigate();
  const applicationNo = getDrsApplicationNo();
  const memberId = getDrsMemberId();
  const needsCheck = memberId === "" && applicationNo !== "";
  const [checked, setChecked] = useState(!needsCheck);

  useEffect(() => {
    if (!needsCheck) return;
    let active = true;
    void fetchCuwMembers(applicationNo, getDrsRoleType()).then((members) => {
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

function CuwEntry() {
  return (
    <MemberEntry memberSelectionPath="/cuw/member-selection">
      <CuwUser />
    </MemberEntry>
  );
}

/** HOD / Sr UW: same member entry as CUW, then the referral DRS (prototype hod-drs / sr-uw-drs). */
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
 * `RETAIL_DRS_TASK_CONFIG`; its `screenType` picks the screen. A new task needs a config entry only.
 */
const SCREEN_BY_SCREEN_TYPE: Record<string, () => JSX.Element | null> = {
  CUW: CuwEntry,
  CVT: CvtUser,
  CVT_REINSTATEMENT: CvtReinstatementUser,
  MMT: MmtGrievanceDrsPage,
TPA: () => <TpaDrsPage showApiFailureReason />,
  CPT_DE_NMR: CptNmrUser,
  CPT_DE_MR: CptMrUser,
  PIVV: PivvUser,
  PRE_ISSUANCE_CVT: PreIssuanceCvtUser,
  REINSURER: ReinsurerUser,
  HO_CMO: HoCmoDrs,
  VENDOR_CMO: VendorCmoDrs,
  REF_CMO: RefCmoDrsPage,
  PRELOGIN: PreLoginUser,
  IT: ITUser,
  REINSTATEMENT: ReinstatementUser,
  SUW: ReinstatementUser,
  MAS: MasDrsScreen,
  TELE_MER: TelemerDrsPage,
};

function RetailDrsScreen() {
  const roleType = getDrsRoleType();
  if (referralConfigForRoleType(roleType)) return <ReferralEntry roleType={roleType} />;
  const taskConfig = findRetailDrsTaskConfig(roleType);
  const Screen = (taskConfig ? SCREEN_BY_SCREEN_TYPE[taskConfig.screenType] : undefined) ?? RetailDrsRecordPage;
  return <Screen />;
}

/** Shows the "No data found" error page when the DRS API returns 200 with an empty `membersDetails`. */
export function RetailDrsPage() {
  return (
    <DrsNoDataGate apiReducerPath={retailDrsApi.reducerPath}>
      <RetailDrsScreen />
    </DrsNoDataGate>
  );
}

export default RetailDrsPage;