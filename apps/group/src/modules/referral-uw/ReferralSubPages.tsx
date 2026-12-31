import { useEffect, useMemo, useState, type ReactNode } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { memberPhotoToDataUrl, readApiErrorMessage } from "@insurance-poc/utils";
import { CustomLoader } from "@insurance-poc/ui";
import type { BannerRowDetail } from "@insurance-poc/common/applicant-banner";
import { Financial } from "@insurance-poc/common/financial";
import { Medical } from "@insurance-poc/common/medical";
import type { GuwDrsRecord } from "../../services/drsService";
import {
  useGetGroupFinancialDetailsQuery,
  useSaveGroupFinancialMutation,
} from "../../services/financialApi";
import {
  useGetGroupMedicalDetailsQuery,
  useSaveGroupMedicalMutation,
} from "../../services/medicalApi";
import { GROUP_FINANCIAL_ACTIONS_CONFIG } from "../config/financialActions.config";
import { GROUP_MEDICAL_ACTIONS_CONFIG } from "../config/medicalActions.config";

/** Which "View ..." page the route shows on top of the banner; `null` for the main HOD / Sr UW DRS page. */
export type ReferralSubPageKind = "medical" | "financial";

export const readReferralSubPageKind = (pathname: string): ReferralSubPageKind | null => {
  const path = pathname.toLowerCase();
  if (path.includes("/drs/medical")) return "medical";
  if (path.includes("/drs/financial")) return "financial";
  return null;
};

export type ActiveMemberInfo = {
  name?: string;
  photoUrl?: string | null;
  rowDetails?: BannerRowDetail[];
};

type ReferralSubPageProps = {
  kind: ReferralSubPageKind;
  record: GuwDrsRecord;
  applicationNo: string;
  memberId: string;
  onMemberChange?: (member: ActiveMemberInfo) => void;
  /** Back to the main DRS page (after submit). */
  onClose: () => void;
};

/** A message box used for the error and "not found" states. */
const MessageBox = ({ children }: Readonly<{ children: ReactNode }>) => (
  <Box sx={{ p: 2 }}>
    <Typography>{children}</Typography>
  </Box>
);

const formatMemberLabel = (memberType: string): string => {
  const trimmed = memberType.trim();
  if (/^proposer$/i.test(trimmed)) return "Proposer";
  const laMatch = /^lifeassured(\d*)$/i.exec(trimmed);
  if (laMatch) {
    const num = laMatch[1];
    return num ? `Life Assured ${num}` : "Life Assured";
  }
  return trimmed ? `${trimmed.charAt(0).toUpperCase()}${trimmed.slice(1)}` : "Applicant";
};

type MemberApplicant = {
  key: string;
  label: string;
  partyId?: string;
  name?: string;
  photoUrl?: string | null;
  rowDetails?: BannerRowDetail[];
};

const isProposerMemberApplicant = (applicant: MemberApplicant): boolean => {
  const text = `${applicant.label} ${applicant.key} ${applicant.name ?? ""}`.toLowerCase();
  return text.includes("proposer") || text.includes("pr");
};

const mapDrsMemberApplicants = (record: GuwDrsRecord, memberId: string): MemberApplicant[] => {
  const membersDetails = Array.isArray(record.drsData?.membersDetails)
    ? record.drsData.membersDetails
    : [];

  const rawMembers = membersDetails.filter(
    (m): m is Record<string, unknown> => typeof m === "object" && m !== null && !Array.isArray(m),
  );

  if (rawMembers.length === 0) {
    const name = memberId || record.applicantName || "Applicant";
    return [
      {
        key: record.partyId || name,
        label: name,
        partyId: record.partyId || undefined,
        name: record.applicantName,
        photoUrl: record.photoUrl,
        rowDetails: record.rowDetails,
      },
    ];
  }

  const mapped = rawMembers.map((m, index) => {
    const sections = Array.isArray(m.sections) ? m.sections : [];
    const subSections = Array.isArray(m.subSections) ? m.subSections : [];
    const profile = [...sections, ...subSections].find(
      (s): s is Record<string, unknown> => typeof s === "object" && s !== null && s.name === "applicantProfile",
    );
    const profileVal = typeof profile?.value === "object" && profile?.value !== null ? (profile.value as Record<string, unknown>) : null;

    const memberType = String(profileVal?.memberType ?? m.memberType ?? "").trim();
    const partyId = String(profileVal?.partyId ?? m.partyId ?? "").trim();
    const key = partyId || memberType || `member-${index}`;
    const label = formatMemberLabel(memberType) || `Member ${index + 1}`;

    const rawRowDetails = Array.isArray(m.rowDetails) ? m.rowDetails : [];
    const rowDetails: BannerRowDetail[] = rawRowDetails.map((row, rIndex) => ({
      id: typeof row.id === "string" || typeof row.id === "number" ? row.id : rIndex,
      label: typeof row.label === "string" ? row.label : undefined,
      fields: Array.isArray(row.fields)
        ? row.fields.map((f: Record<string, unknown>) => ({
            name: typeof f.name === "string" ? f.name : "",
            value: typeof f.value === "string" ? f.value : "",
          }))
        : [],
    }));

    const foundName = rowDetails[0]?.fields?.find((f) => f.name.toLowerCase() === "name")?.value;
    const memberName =
      typeof foundName === "string" && foundName.trim().length > 0
        ? foundName
        : typeof foundName === "number"
          ? String(foundName)
          : record.applicantName;
    const photoUrl = memberPhotoToDataUrl(m.photo) ?? (index === 0 ? record.photoUrl : null);

    return {
      key,
      label,
      partyId: partyId || undefined,
      name: memberName,
      photoUrl,
      rowDetails: rowDetails.length > 0 ? rowDetails : record.rowDetails,
    };
  });

  return [...mapped].sort((a, b) => {
    const aIsProposer = isProposerMemberApplicant(a);
    const bIsProposer = isProposerMemberApplicant(b);
    if (aIsProposer && !bIsProposer) return 1;
    if (!aIsProposer && bIsProposer) return -1;
    return 0;
  });
};

const resolveInitialApplicant = (applicants: MemberApplicant[], record: GuwDrsRecord): MemberApplicant | undefined => {
  if (record.partyId) {
    const matching = applicants.find((a) => a.partyId === record.partyId && !isProposerMemberApplicant(a));
    if (matching) return matching;
  }
  const firstLifeAssured = applicants.find((a) => !isProposerMemberApplicant(a));
  if (firstLifeAssured) return firstLifeAssured;
  return applicants[0];
};

const useSubPageApplicant = (
  record: GuwDrsRecord,
  memberId: string,
  onMemberChange?: (member: ActiveMemberInfo) => void,
) => {
  const applicants = useMemo(() => mapDrsMemberApplicants(record, memberId), [record, memberId]);
  const initialApplicant = useMemo(() => resolveInitialApplicant(applicants, record), [applicants, record]);
  const [activeApplicantKey, setActiveApplicantKey] = useState(initialApplicant?.key ?? "");
  const activeApplicant = applicants.find((a) => a.key === activeApplicantKey) ?? initialApplicant ?? applicants[0];
  const activePartyId = activeApplicant?.partyId || initialApplicant?.partyId || record.partyId;

  useEffect(() => {
    if (activeApplicant) {
      onMemberChange?.({
        name: activeApplicant.name,
        photoUrl: activeApplicant.photoUrl,
        rowDetails: activeApplicant.rowDetails,
      });
    }
  }, [activeApplicant, onMemberChange]);

  return {
    applicants,
    activeApplicantKey,
    activePartyId,
    setActiveApplicantKey,
  };
};

const ReferralMedicalPage = ({
  record,
  applicationNo,
  memberId,
  onMemberChange,
  onClose,
}: Readonly<Omit<ReferralSubPageProps, "kind">>) => {
  const { applicants, activeApplicantKey, activePartyId, setActiveApplicantKey } = useSubPageApplicant(
    record,
    memberId,
    onMemberChange,
  );

  const [saveMedical] = useSaveGroupMedicalMutation();
  const medicalQuery = useGetGroupMedicalDetailsQuery(
    { applicationNumber: applicationNo, partyId: activePartyId },
    { skip: !applicationNo || !activePartyId },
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
      key={activePartyId}
      applicationNumber={applicationNo}
      partyId={activePartyId || undefined}
      applicants={applicants}
      initialApplicantKey={activeApplicantKey}
      groups={medicalQuery.data?.groups}
      sections={medicalQuery.data?.sections}
      history={medicalQuery.data?.history}
      actions={GROUP_MEDICAL_ACTIONS_CONFIG.guw}
      onApplicantChange={setActiveApplicantKey}
      onSaveSection={(saveRequest) => saveMedical(saveRequest).unwrap()}
      onSubmit={onClose}
    />
  );
};

const ReferralFinancialPage = ({
  record,
  applicationNo,
  memberId,
  onMemberChange,
  onClose,
}: Readonly<Omit<ReferralSubPageProps, "kind">>) => {
  const { applicants, activeApplicantKey, activePartyId, setActiveApplicantKey } = useSubPageApplicant(
    record,
    memberId,
    onMemberChange,
  );

  const [saveFinancial] = useSaveGroupFinancialMutation();
  const financialQuery = useGetGroupFinancialDetailsQuery(
    { applicationNumber: applicationNo, partyId: activePartyId },
    { skip: !applicationNo || !activePartyId },
  );

  if (financialQuery.isLoading || financialQuery.isFetching) {
    return <CustomLoader message="Loading financial details" />;
  }
  return (
    <Financial
      key={activePartyId}
      applicationNumber={applicationNo}
      partyId={activePartyId || undefined}
      applicants={applicants}
      initialApplicantKey={activeApplicantKey}
      sections={financialQuery.data}
      actions={GROUP_FINANCIAL_ACTIONS_CONFIG.guw}
      onApplicantChange={setActiveApplicantKey}
      onSaveSection={(saveRequest) => saveFinancial(saveRequest).unwrap()}
      onSubmit={onClose}
    />
  );
};

/** The View Medical / View Financial page of the HOD / Sr UW DRS. Owns its own data fetch. */
export const ReferralSubPage = ({ kind, ...props }: Readonly<ReferralSubPageProps>) =>
  kind === "medical" ? <ReferralMedicalPage {...props} /> : <ReferralFinancialPage {...props} />;
