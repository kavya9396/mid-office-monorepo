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
import { GroupInboxPage } from "../modules/inbox/GroupInboxPage";
import { GroupAppLayout } from "./GroupAppLayout";
import { RequireSession } from "./RequireSession";
import GroupDrsPage from "../modules/drs/GroupDrsPage";
import { GroupAuditTrailPage } from "../modules/auditTrail/GroupAuditTrailPage";
// import { GroupApplicantProfilePage } from "../modules/applicantProfile/GroupApplicantProfilePage";
import { GroupOpenTasksPage } from "../modules/openTasks/GroupOpenTasksPage";
import { GroupPreviousPolicyPage } from "../modules/previousPolicy/GroupPreviousPolicyPage";
import { GroupRiskDetailsPage } from "../modules/riskDetails/GroupRiskDetailsPage";
import { MemberSelection } from "../modules/member-selection/MemberSelection";
import { SearchApplicationDrsPage } from "@insurance-poc/common/search-application";
import { TpaDrsPage } from "../modules/drs/TpaDrsPage";

export function AppRoutes() {
  return (
    <BrowserRouter basename={appBasename(viteBase.group)}>
      <RouteScrollReset />
      <AuthNavigation />
      <Routes>
        <Route
          element={
            <RequireSession>
              <GroupAppLayout />
            </RequireSession>
          }
        >
          <Route index element={<Navigate to="/inbox" replace />} />
          <Route path="/inbox" element={<GroupInboxPage />} />
          {/* <Route path="/drs" element={<GroupDrsRouter />} /> */}
          <Route path="/guw/member-selection" element={<MemberSelection />} />
          {/* <Route path="/guw/drs" element={<GroupDrsRouter />} /> */}
          <Route path="/referral/member-selection" element={<MemberSelection />} />
          {/* <Route path="/referral/drs" element={<GroupDrsRouter />} /> */}
          <Route path="/drs" element={<GroupDrsPage />} />
          <Route path="/drs/financial" element={<GroupDrsPage />} />
          <Route path="/drs/medical" element={<GroupDrsPage />} />
          <Route path="/app/:applicationNo/drs" element={<GroupDrsPage />} />
          <Route path="/app/:applicationNo/drs/financial" element={<GroupDrsPage />} />
          <Route path="/app/:applicationNo/drs/medical" element={<GroupDrsPage />} />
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
          <Route path="/drs/financial" element={<LegacyDrsRedirect />} />
          <Route path="/drs/medical" element={<LegacyDrsRedirect />} />
          {/* <Route path="/applicant-profile" element={<GroupApplicantProfilePage />} /> */}
          <Route path="/drs/:applicationNo/previous-policy" element={<GroupPreviousPolicyPage />} />
          <Route path="/drs/:applicationNo/open-tasks" element={<GroupOpenTasksPage />} />
          <Route path="/drs/:applicationNo/risk-details" element={<GroupRiskDetailsPage />} />
          <Route path="/drs/:applicationNo/audit-trail" element={<GroupAuditTrailPage />} />
          <Route path="/previous-policy" element={<GroupPreviousPolicyPage />} />
          <Route path="/open-tasks" element={<GroupOpenTasksPage />} />
          <Route path="/risk-details" element={<GroupRiskDetailsPage />} />
          <Route path="/audit-trail" element={<GroupAuditTrailPage />} />
          <Route path="*" element={<Navigate to="/inbox" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
