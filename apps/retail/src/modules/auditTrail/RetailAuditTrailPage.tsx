import { Box } from "@mui/material";
import { AuditTrail } from "@insurance-poc/common/audit-trail";
import { CustomLoader } from "@insurance-poc/ui";
import { useRetailQuickLinks } from "../drs/useRetailQuickLinks";

export function RetailAuditTrailPage() {
  const { data, loading } = useRetailQuickLinks();
  // Wait for the DRS so the built-in sample data is not shown before the API response.
  if (loading) return <CustomLoader message="Loading audit trail" />;
  return (
    <Box sx={{ p: { xs: 1, sm: 1.5 }, maxWidth: 1536, mx: "auto" }}>
      <AuditTrail items={data?.auditTrail} />
    </Box>
  );
}

export default RetailAuditTrailPage;
