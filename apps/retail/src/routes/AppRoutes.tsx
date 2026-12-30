import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
} from "react-router-dom";
import { appBasename, viteBase } from "@insurance-poc/routes";
import { LegacyDrsRedirect } from "@insurance-poc/common/legacy-drs-redirect";
import { RouteScrollReset } from "@insurance-poc/common/route-scroll-reset";
import { AuthNavigation } from "../app/AuthNavigation";
import { RetailDrsPage } from "../modules/drs/RetailDrsPage";
import TpaDrsPage from "../modules/drs/TpaDrsPage";
import { RetailInboxPage } from "../modules/inbox/RetailInboxPage";
import { RetailPreviousPolicyPage } from "../modules/previousPolicy/RetailPreviousPolicyPage";
import { RetailOpenTasksPage } from "../modules/openTasks/RetailOpenTasksPage";
import { ReinstatementRequestHistoryPage } from "../modules/reinstatement/ReinstatementRequestHistoryPage";
import { ReinstatementPdrPage } from "../modules/reinstatement/ReinstatementPdrPage";
import { RetailAuditTrailPage } from "../modules/auditTrail/RetailAuditTrailPage";
import { RetailRiskDetailsPage } from "../modules/riskDetails/RetailRiskDetailsPage";
import { RetailApplicantProfilePage } from "../modules/applicantProfile/RetailApplicantProfilePage";
import { MemberSelection } from "../modules/member-selection/MemberSelection";
import { SearchApplicationDrsPage } from "@insurance-poc/common/search-application";
import { RequireSession } from "./RequireSession";
import { RetailAppLayout } from "./RetailAppLayout";
import AdminCaseMovementUtility from '@insurance-poc/common/case-movement';
import BulkComments from '@insurance-poc/common/bulk-comments';
import FupCodeClosure from '@insurance-poc/common/fup-code-closure';
import DecisionUpdate from '@insurance-poc/common/decision-update';
import ReinsurerDecision from '@insurance-poc/common/reinsurer-decision';
import CaseReallocation from '@insurance-poc/common/case-reallocation';
import UserManagement from '@insurance-poc/common/user-management';
import BulkClaimReview from '@insurance-poc/common/bulk-claim-review';

export function AppRoutes() {
  return (
    <BrowserRouter basename={appBasename(viteBase.retail)}>
      <RouteScrollReset />
      <AuthNavigation />
      <Routes>
        <Route
          element={
            <RequireSession>
              <RetailAppLayout />
            </RequireSession>
          }
        >
          <Route index element={<Navigate to="/inbox" replace />} />
          <Route path="/inbox" element={<RetailInboxPage />} />
          <Route path="/cuw/member-selection" element={<MemberSelection />} />
          <Route path="/referral/member-selection" element={<MemberSelection />} />
          <Route path="/app/:applicationNo/drs" element={<RetailDrsPage />} />
          <Route path="/app/:applicationNo/drs/financial" element={<RetailDrsPage />} />
          <Route path="/app/:applicationNo/drs/medical" element={<RetailDrsPage />} />
          <Route
            path="/app/:applicationNo/tpa-medical"
            element={
              <TpaDrsPage showApiFailureReason={false} completeTaskOnSubmit={false} />
            }
          />
          <Route path="/app/:applicationNo/search-application" element={<SearchApplicationDrsPage />} />
          <Route path="/app/:applicationNo/search-application/financial" element={<SearchApplicationDrsPage />} />
          <Route path="/app/:applicationNo/search-application/medical" element={<SearchApplicationDrsPage />} />
          <Route path="/search-application" element={<SearchApplicationDrsPage />} />
          <Route path="/drs" element={<LegacyDrsRedirect />} />
          <Route path="/drs/:applicationNo/previous-policy" element={<RetailPreviousPolicyPage />} />
          <Route path="/drs/:applicationNo/open-tasks" element={<RetailOpenTasksPage />} />
          <Route path="/drs/:applicationNo/risk-details" element={<RetailRiskDetailsPage />} />
          <Route path="/drs/:applicationNo/applicant-profile" element={<RetailApplicantProfilePage />} />
          <Route path="/drs/:applicationNo/audit-trail" element={<RetailAuditTrailPage />} />
          <Route path="/drs/:applicationNo/pdr-section" element={<ReinstatementPdrPage />} />
          <Route path="/previous-policy" element={<RetailPreviousPolicyPage />} />
          <Route path="/open-tasks" element={<RetailOpenTasksPage />} />
          <Route path="/request-history" element={<ReinstatementRequestHistoryPage />} />
          <Route path="/pdr-section" element={<ReinstatementPdrPage />} />
          <Route path="/risk-details" element={<RetailRiskDetailsPage />} />
          <Route path="/applicant-profile" element={<RetailApplicantProfilePage />} />
          <Route path="/audit-trail" element={<RetailAuditTrailPage />} />
          <Route path="/admin-case-movement-utility" element={<AdminCaseMovementUtility />} />
          <Route path="/bulk-comments" element={<BulkComments />} />
          <Route path="/fup-code-closure" element={<FupCodeClosure />} />
          <Route path="/decision-update" element={<DecisionUpdate />} />
          <Route path="/reinsurer-decision" element={<ReinsurerDecision />} />
          <Route path="/bulk-claim-review" element={<BulkClaimReview />} />
           <Route path="/case-reallocation" element={<CaseReallocation />} />
            <Route path="/user-management" element={<UserManagement />} />
          <Route path="*" element={<Navigate to="/inbox" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
