import { Box } from "@mui/material";
import { OpenTasks } from "@insurance-poc/common/open-tasks";
import { CustomLoader } from "@insurance-poc/ui";
import { useRetailQuickLinks } from "../drs/useRetailQuickLinks";

export function RetailOpenTasksPage() {
  const { data, loading } = useRetailQuickLinks();
  // Wait for the DRS so the built-in sample data is not shown before the API response.
  if (loading) return <CustomLoader message="Loading open tasks" />;
  return (
    <Box sx={{ p: { xs: 1, sm: 1.5 }, maxWidth: 1536, mx: "auto" }}>
      <OpenTasks tasks={data?.openTasks} />
    </Box>
  );
}

export default RetailOpenTasksPage;
