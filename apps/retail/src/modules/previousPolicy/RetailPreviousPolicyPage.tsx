import { Box } from "@mui/material";
import { PreviousPolicy } from "@insurance-poc/common/previous-policy";
import { CustomLoader } from "@insurance-poc/ui";
import { useRetailQuickLinks } from "../drs/useRetailQuickLinks";

export function RetailPreviousPolicyPage() {
  const { data, loading } = useRetailQuickLinks();
  // Wait for the DRS so the built-in sample data is not shown before the API response.
  if (loading) return <CustomLoader message="Loading previous policies" />;
  return (
    <Box sx={{ maxWidth: 1536, mx: "auto", p: { xs: 0.5, sm: 1 } }}>
      <PreviousPolicy data={data?.previousPolicy} />
    </Box>
  );
}

export default RetailPreviousPolicyPage;
