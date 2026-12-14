import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { readApiErrorMessage } from "@insurance-poc/utils";
import { CustomLoader } from "@insurance-poc/ui";
import { Financial } from "@insurance-poc/common/financial";
import { Medical } from "@insurance-poc/common/medical";
import type { CuwDrsRecord } from "../../services/drsService";
import {
  useGetRetailFinancialDetailsQuery,
  useSaveRetailFinancialMutation,
} from "../../services/financialApi";
import {
  useGetRetailMedicalDetailsQuery,
  useSaveRetailMedicalMutation,
} from "../../services/medicalApi";
import { RETAIL_FINANCIAL_ACTIONS_CONFIG } from "../config/financialActions.config";
import { RETAIL_MEDICAL_ACTIONS_CONFIG } from "../config/medicalActions.config";

/** Which "View ..." page the route shows on top of the banner; `null` for the main HOD / Sr UW DRS page. */
export type ReferralSubPageKind = "medical" | "financial";

export const readReferralSubPageKind = (pathname: string): ReferralSubPageKind | null => {
  const path = pathname.toLowerCase();
  if (path.includes("/drs/medical")) return "medical";
  if (path.includes("/drs/financial")) return "financial";
  return null;
};

type ReferralSubPageProps = {
  kind: ReferralSubPageKind;
  record: CuwDrsRecord;
  applicationNo: string;
  memberId: string;
  /** Back to the main DRS page. */
  onClose: () => void;
};

/** A message box used for the error and "not found" states. */
const MessageBox = ({ children }: Readonly<{ children: ReactNode }>) => (
  <Box sx={{ p: 2 }}>
    <Typography>{children}</Typography>
  </Box>
);

/** The member shown in the Financial / Medical applicant switcher (this page has a single member). */
const toSingleApplicant = (record: CuwDrsRecord, memberId: string) => {
  const name = memberId || record.applicantName;
  return { key: name, label: name };
};

const ReferralMedicalPage = ({
  record,
  applicationNo,
  memberId,
  onClose,
}: Readonly<Omit<ReferralSubPageProps, "kind">>) => {
  const partyId = record.partyId;
  const [saveMedical] = useSaveRetailMedicalMutation();
  const medicalQuery = useGetRetailMedicalDetailsQuery(
    { applicationNumber: applicationNo, partyId },
    { skip: !applicationNo || !partyId },
  );

  if (medicalQuery.isLoading || medicalQuery.isFetching) {
    return <CustomLoader message="Loading medical details" />;
  }
  if (medicalQuery.isError) {
    const message = readApiErrorMessage(medicalQuery.error);
    return <MessageBox>{message || "Unable to load the medical details."}</MessageBox>;
  }
  // `null` means the API found no medical record; show that instead of another record.
  if (medicalQuery.data === null) {
    return <MessageBox>No medical details found for this applicant.</MessageBox>;
  }
  return (
    <Medical
      // A new key per applicant resets the form state held inside Medical.
      key={partyId}
      applicationNumber={applicationNo}
      partyId={partyId || undefined}
      applicants={[toSingleApplicant(record, memberId)]}
      groups={medicalQuery.data?.groups}
      sections={medicalQuery.data?.sections}
      history={medicalQuery.data?.history}
      actions={RETAIL_MEDICAL_ACTIONS_CONFIG.cuw}
      onBack={onClose}
      onSaveSection={(saveRequest) => saveMedical(saveRequest).unwrap()}
      onSubmit={onClose}
    />
  );
};

const ReferralFinancialPage = ({
  record,
  applicationNo,
  memberId,
  onClose,
}: Readonly<Omit<ReferralSubPageProps, "kind">>) => {
  const partyId = record.partyId;
  const [saveFinancial] = useSaveRetailFinancialMutation();
  const financialQuery = useGetRetailFinancialDetailsQuery(
    { applicationNumber: applicationNo, partyId },
    { skip: !applicationNo || !partyId },
  );

  if (financialQuery.isLoading || financialQuery.isFetching) {
    return <CustomLoader message="Loading financial details" />;
  }
  return (
    <Financial
      applicationNumber={applicationNo}
      partyId={partyId || undefined}
      applicants={[{ ...toSingleApplicant(record, memberId), partyId: partyId || undefined }]}
      sections={financialQuery.data}
      actions={RETAIL_FINANCIAL_ACTIONS_CONFIG.cuw}
      onBack={onClose}
      onSaveSection={(saveRequest) => saveFinancial(saveRequest).unwrap()}
      onSubmit={onClose}
    />
  );
};

/** The View Medical / View Financial page of the HOD / Sr UW DRS. Owns its own data fetch. */
export const ReferralSubPage = ({ kind, ...props }: Readonly<ReferralSubPageProps>) =>
  kind === "medical" ? <ReferralMedicalPage {...props} /> : <ReferralFinancialPage {...props} />;
