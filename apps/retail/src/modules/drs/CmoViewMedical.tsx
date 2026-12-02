import { Medical } from "@insurance-poc/common/medical";
import { CustomBox, CustomLoader } from "@insurance-poc/ui";
import { readApiErrorMessage } from "@insurance-poc/utils";
import { RETAIL_MEDICAL_ACTIONS_CONFIG } from "../config/medicalActions.config";
import { useGetRetailMedicalDetailsQuery } from "../../services/medicalApi";

type CmoViewMedicalProps = {
  applicationNumber: string;
  partyId: string;
  applicantKey: string;
  applicantLabel: string;
  onBack: () => void;
};

function MedicalMessage({ children }: { children: string }) {
  return (
    <CustomBox role="alert" sx={{ p: 2, color: "#302a27", fontSize: "12px" }}>
      {children}
    </CustomBox>
  );
}

/** Read-only View Medical for Retail CMO. Uses the retail medical-data fetch. */
export function CmoViewMedical({
  applicationNumber,
  partyId,
  applicantKey,
  applicantLabel,
  onBack,
}: CmoViewMedicalProps) {
  const application = applicationNumber.trim();
  const party = partyId.trim();
  const medical = useGetRetailMedicalDetailsQuery(
    { applicationNumber: application, partyId: party },
    { skip: application.length === 0 || party.length === 0 },
  );

  if (application.length === 0 || party.length === 0) {
    return <MedicalMessage>No medical details found for this applicant.</MedicalMessage>;
  }
  if (medical.isLoading || medical.isFetching) {
    return <CustomLoader message="Loading medical details" />;
  }
  if (medical.isError) {
    const message = readApiErrorMessage(medical.error);
    return (
      <MedicalMessage>
        {message.length > 0 ? message : "Unable to load the medical details."}
      </MedicalMessage>
    );
  }
  if (medical.data == null) {
    return <MedicalMessage>No medical details found for this applicant.</MedicalMessage>;
  }

  return (
    <Medical
      key={party}
      applicationNumber={application}
      partyId={party}
      applicants={[{ key: applicantKey, label: applicantLabel }]}
      initialApplicantKey={applicantKey}
      groups={medical.data.groups}
      sections={medical.data.sections}
      history={medical.data.history}
      actions={RETAIL_MEDICAL_ACTIONS_CONFIG.cmo}
      onBack={onBack}
    />
  );
}
