import { useState, type ChangeEvent, type FormEvent } from "react";
import { createPortal } from "react-dom";
import Box from "@mui/material/Box";
import { useInRouterContext } from "react-router-dom";
import { CustomSnackbar } from "@insurance-poc/ui";
import { useApplicationSearch } from "./useApplicationSearch";
import { openSearchPanel } from "./searchPanelEvents";

function MagnifierIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      role="presentation"
    >
      <circle cx="11" cy="11" r="7" />
      <line x1="16.5" y1="16.5" x2="21" y2="21" />
    </svg>
  );
}

function BannerSearchInner({ mt }: Readonly<{ mt: string | number }>) {
  const { search, loading, error, clearError } = useApplicationSearch();
  const [value, setValue] = useState("");

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (await search(value)) setValue("");
  };

  return (
    <Box sx={{ mt, display: "flex", justifyContent: "flex-end" }}>
      <Box
        component="form"
        role="search"
        aria-label="Search application"
        onSubmit={handleSubmit}
        noValidate
        sx={{
          width: { xs: "100%", sm: 320 },
          height: 32,
          display: "flex",
          alignItems: "center",
          gap: "6px",
          pl: "12px",
          pr: "3px",
          boxSizing: "border-box",
          borderRadius: "999px",
          backgroundColor: "#ffffff",
          border: "1px solid #e4dedb",
          transition: "border-color .15s ease, box-shadow .15s ease",
          "&:hover": { borderColor: (theme) => theme.palette.primary.main },
          "&:focus-within": {
            borderColor: (theme) => theme.palette.primary.main,
            boxShadow: "0 0 0 3px rgba(228, 95, 20, .18)",
          },
        }}
      >
        <Box
          component="input"
          id="bannerApplicationSearch"
          name="applicationNumber"
          type="text"
          value={value}
          onChange={(event: ChangeEvent<HTMLInputElement>) => setValue(event.target.value)}
          placeholder="Search another application no."
          autoComplete="off"
          spellCheck={false}
          maxLength={15}
          disabled={loading}
          aria-label="Application number"
          sx={{
            flex: 1,
            minWidth: 0,
            border: 0,
            outline: "none",
            background: "transparent",
            color: "#302a27",
            font: "inherit",
            fontSize: "12px",
            fontWeight: 600,
            "&::placeholder": { color: "#7b716c", fontWeight: 400, opacity: 1 },
          }}
        />
        <Box
          component="button"
          type="button"
          onClick={openSearchPanel}
          title="Open search panel (Ctrl+K)"
          aria-label="Open search panel"
          sx={{
            flexShrink: 0,
            px: "6px",
            height: 20,
            border: "1px solid #e4dedb",
            borderRadius: "5px",
            backgroundColor: "#faf6f3",
            color: "#7b716c",
            fontFamily: "inherit",
            fontSize: "10px",
            fontWeight: 700,
            cursor: "pointer",
            display: { xs: "none", sm: "block" },
            "&:hover": {
              color: (theme) => theme.palette.primary.main,
              borderColor: (theme) => theme.palette.primary.main,
            },
            "&:focus-visible": { outline: (theme) => `2px solid ${theme.palette.primary.main}` },
          }}
        >
          Ctrl K
        </Box>
        <Box
          component="button"
          type="submit"
          disabled={loading}
          aria-label="Search"
          title="Search"
          sx={{
            width: 26,
            height: 26,
            flexShrink: 0,
            display: "grid",
            placeItems: "center",
            border: 0,
            borderRadius: "50%",
            color: "#ffffff",
            backgroundColor: (theme) => theme.palette.primary.main,
            cursor: loading ? "progress" : "pointer",
            opacity: loading ? 0.6 : 1,
            "&:hover": { backgroundColor: (theme) => theme.palette.primary.dark },
            "&:focus-visible": { outline: (theme) => `2px solid ${theme.palette.primary.main}`, outlineOffset: 1 },
          }}
        >
          <MagnifierIcon />
        </Box>
      </Box>
      {/* Portalled to <body>: the sticky banner is its own stacking context and would put the message behind the header. */}
      {createPortal(
        <CustomSnackbar open={error.length > 0} message={error} severity="error" onClose={clearError} />,
        document.body,
      )}
    </Box>
  );
}

/**
 * Compact search box shown inside the applicant banner, or above the detail cards on screens that have no
 * banner (`mt={0}`). Renders nothing outside a router.
 */
export function BannerSearch({ mt = "10px" }: Readonly<{ mt?: string | number }>) {
  return useInRouterContext() ? <BannerSearchInner mt={mt} /> : null;
}
