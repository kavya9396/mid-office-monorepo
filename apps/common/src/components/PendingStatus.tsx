import { Box, Typography } from "@mui/material";

export type PendingStatusProps = {
  /** Section heading from the API (e.g. "Pending Status"). */
  title: string;
  /** One entry per queue the case is pending with (e.g. "Pending with NML"). */
  items: string[];
};

/** Read-only strip showing where the case currently sits. Renders nothing when there are no items. */
export function PendingStatus({ title, items }: Readonly<PendingStatusProps>) {
  if (items.length === 0) return null;
  return (
    <Box
      component="section"
      aria-label={title}
      data-testid="pending-status"
      sx={{
        display: "flex",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "6px",
        mb: "6px",
        p: "6px 10px",
        border: "1px solid #f1d8c8",
        borderRadius: "6px",
        bgcolor: "#ffead7",
      }}
    >
      {title ? (
        <Typography component="h2" sx={{ m: 0, mr: "4px", color: "#9a2529", fontSize: "12px", fontWeight: 800 }}>
          {title}
        </Typography>
      ) : null}
      <Box component="ul" sx={{ display: "flex", flexWrap: "wrap", gap: "6px", m: 0, p: 0, listStyle: "none" }}>
        {items.map((item) => (
          <Box
            component="li"
            key={item}
            sx={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              p: "2px 10px",
              border: "1px solid #e4dedb",
              borderRadius: "999px",
              bgcolor: "#ffffff",
              color: "#302a27",
              fontSize: "12px",
              fontWeight: 700,
            }}
          >
            <Box
              component="span"
              aria-hidden="true"
              sx={{ width: "7px", height: "7px", borderRadius: "50%", bgcolor: (theme) => theme.palette.primary.main }}
            />
            {item}
          </Box>
        ))}
      </Box>
    </Box>
  );
}
