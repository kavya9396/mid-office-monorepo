
import type { ReactNode, Key } from "react";
import {
  Paper,
  Box,
  CircularProgress,
  Typography,
  TableContainer,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
} from "@mui/material";

import CustomButton from "../Button/Button";

export type Column<T> = {
  key: keyof T;
  header?: string;
  width?: string;
  sticky?: "left" | "right";
  render?: (
    value: T[keyof T],
    row: T,
    rowIndex: number
  ) => ReactNode;
  headerRender?: () => ReactNode;
  renderSelectAll?: () => void;
};

type CustomTableProps<T> = {
  title?: string;
  columns: Column<T>[];
  data: T[];
  headerAction?: ReactNode;
  /** Spinner in the table body. The rest of the page stays visible. */
  loading?: boolean;
  /** Shown when `data` is empty and the table is not loading. */
  emptyMessage?: string;

  // Each row must have a stable, unique key.
  getRowId?: (row: T, index: number) => Key;
};

export default function CustomTable<T extends object>({
  title,
  columns = [],
  data = [],
  headerAction,
  loading = false,
  emptyMessage = "No data available",
  getRowId,
}: Readonly<CustomTableProps<T>>) {
  return (
    <Paper
      elevation={0}
      sx={{
        border: "1px solid #D8D8D8",
        borderRadius: "14px",
        overflow: "hidden",
      }}
    >
      {/* HEADER */}
      {title && (
        <Box
          sx={{
            backgroundColor: "#E45F14",
            color: "#FFFFFF",
            px: 3,
            py: 1.2,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Typography
            sx={{
              fontSize: "12px",
              fontWeight: 700,
            }}
          >
            {title}
          </Typography>

          {headerAction && <Box>{headerAction}</Box>}
        </Box>
      )}

      {/* TABLE */}
      <TableContainer>
        <Table
          size="small"
          sx={{
            width: "100%",
            tableLayout: "fixed",

            "& th": {
              backgroundColor: "#FFEAD7",
              color: "#000",
              fontSize: "10px",
              fontWeight: 500,
              py: 0.5,
              px: 1,
              lineHeight: 1.2,
              borderBottom: "1px solid #D6D6D6",
              overflowWrap: "anywhere",
            },

            "& td": {
              color: "#4A4A4A",
              fontSize: "11px",
              py: 0.5,
              px: 1,
              lineHeight: 1.2,
              borderBottom: "1px solid #E1E1E1",
              whiteSpace: "normal",
              overflowWrap: "anywhere",
              wordBreak: "break-word",
            },

            "& tr:last-child td": {
              borderBottom: "none",
            },
          }}
        >
          {/* TABLE HEADER */}
          <TableHead>
            <TableRow>
              {columns.map((col) => (
                <TableCell
                  key={String(col.key)}
                  sx={{
                    width: col.width,
                    ...(col.sticky
                      ? {
                          position: "sticky",
                          [col.sticky]: 0,
                          zIndex: 3,
                          backgroundColor: "#E9EEF3",
                        }
                      : {}),
                  }}
                >
                  <Box
                    sx={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "flex-start",
                      lineHeight: 1.2,
                    }}
                  >
                    {col.headerRender ? (
                      col.headerRender()
                    ) : (
                      <Typography
                        sx={{
                          fontSize: "12px",
                          fontWeight: 600,
                          color: "#000",
                        }}
                      >
                        {col.header}
                      </Typography>
                    )}

                    {/* SELECT ALL */}
                    {col.renderSelectAll && (
                      <CustomButton
                        variant="text"
                        sx={{
                          color: "#E45F14",
                          fontSize: "12px",
                          p: 0,
                          textDecoration: "underline",

                          "&:hover": {
                            textDecoration: "underline",
                            backgroundColor: "transparent",
                          },
                        }}
                        onClick={col.renderSelectAll}
                      >
                        (Select All)
                      </CustomButton>
                    )}
                  </Box>
                </TableCell>
              ))}
            </TableRow>
          </TableHead>

          {/* TABLE BODY */}
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={columns.length || 1} align="center">
                  <CircularProgress size={28} sx={{ color: "#f58220", my: 1.5 }} />
                </TableCell>
              </TableRow>
            ) : data.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length || 1}
                  align="center"
                >
                  <Typography
                    sx={{
                      fontSize: "11px",
                      py: 1,
                    }}
                  >
                    {emptyMessage}
                  </Typography>
                </TableCell>
              </TableRow>
            ) : (
              data.map((row, rowIndex) => (
                <TableRow key={getRowId ? getRowId(row, rowIndex) : rowIndex}>
                  {columns.map((col) => {
                    const value = row[col.key];

                    const content = col.render
                      ? col.render(value, row, rowIndex)
                      : (value as ReactNode);

                    return (
                      <TableCell
                        key={String(col.key)}
                        sx={{
                          width: col.width,
                          fontSize: "12px",
                          ...(col.sticky
                            ? {
                                position: "sticky",
                                [col.sticky]: 0,
                                zIndex: 2,
                                backgroundColor: "#FFFFFF",
                              }
                            : {}),
                        }}
                      >
                        {col.render ? (
                          content
                        ) : (
                          <Typography
                            sx={{ fontSize: "10px" }}
                          >
                            {content}
                          </Typography>
                        )}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
}
