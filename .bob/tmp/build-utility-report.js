const fs = require("fs");
const path = require("path");
const ExcelJS = require(path.join(process.env.TEMP, "xlsx-tools", "node_modules", "exceljs"));

const repo = path.resolve(__dirname, "../..").replace(/\\/g, "/");
const resultsFile = path.join(repo, "unit-test-reports/common/utility-vitest-results.json");
const out = path.join(repo, "unit-test-reports/common/Common-Utility-Unit-Test-Report.xlsx");

const report = JSON.parse(fs.readFileSync(resultsFile, "utf8"));
const rows = [];
for (const suite of report.testResults) {
  const source = suite.name.replace(/\\/g, "/").replace(repo + "/", "");
  for (const t of suite.assertionResults) {
    rows.push({
      group: t.ancestorTitles[t.ancestorTitles.length - 1] || "",
      title: t.title.charAt(0).toUpperCase() + t.title.slice(1),
      status: t.status === "passed" ? "PASS" : "FAIL",
      duration: Math.max(1, Math.round(t.duration || 0)),
      failure: (t.failureMessages || []).join("\n").split("\n")[0],
      source,
    });
  }
}

const passed = rows.filter((r) => r.status === "PASS").length;
const failed = rows.length - passed;
const exec = new Date(report.startTime);
const pad = (n) => String(n).padStart(2, "0");
const stamp = `${pad(exec.getDate())}/${pad(exec.getMonth() + 1)}/${exec.getFullYear()}, ${pad(exec.getHours())}:${pad(exec.getMinutes())}:${pad(exec.getSeconds())}`;

const groups = new Map();
for (const r of rows) {
  const g = groups.get(r.group) || { group: r.group, file: path.basename(r.source), passed: 0, failed: 0 };
  if (r.status === "PASS") g.passed += 1; else g.failed += 1;
  groups.set(r.group, g);
}

const orange = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE45F14" } };
const maroon = { type: "pattern", pattern: "solid", fgColor: { argb: "FF9A2529" } };

(async () => {
  const wb = new ExcelJS.Workbook();
  const summary = wb.addWorksheet("Summary");
  const tests = wb.addWorksheet("Test Cases");
  const shots = wb.addWorksheet("Screenshots");
  const defects = wb.addWorksheet("Defects");

  summary.getColumn(2).width = 62; summary.getColumn(3).width = 78;
  summary.getColumn(4).width = 14; summary.getColumn(5).width = 14;
  summary.getCell("B2").value = "Unit Test Report";
  summary.getCell("B2").font = { bold: true, size: 16, color: { argb: "FFFFFFFF" } };
  summary.getCell("B2").fill = orange;
  summary.mergeCells("B2:E2");
  summary.getCell("B3").value = "ICICI Prudential Life Insurance - Mid-Office Platform  |  Common - Utility screens (Bulk Comments, Case Movement, Case Reallocation, FUP Code Closure, Reinsurer Decision)";
  summary.getCell("B3").font = { bold: true, size: 12 };

  const meta = [
    ["Screen / Module", "Utility screens: Bulk Comments, Case Movement, Case Reallocation, FUP Code Closure, Reinsurer Decision (+ shared utility master data API)"],
    ["Application(s)", "Common (Retail + Group)"],
    ["Report date", "14 Dec 2026"],
    ["Test execution date", stamp],
    ["Test type", "Automated unit tests (service / API layer)"],
    ["Test framework", `Vitest ${report.vitestVersion || "5.0.5"} + happy-dom`],
    ["Runtime", `Node ${process.version}, Windows`],
    ["Test data", "Mock mode (VITE_USE_MOCK) and stubbed fetch responses (no live backend calls)"],
    ["Source repository", "mid-office-monorepo (pnpm + Turborepo)"],
    ["Primary source file", "apps/common/src/services (bulkCommentsApi, caseMovementApi, caseReallocationApi, fupCodeClosureApi, reinsurerDecisionApi, masterApi); test file apps/common/src/services/utilityApis.test.ts"],
  ];
  meta.forEach((p, i) => {
    summary.getCell(`B${5 + i}`).value = p[0];
    summary.getCell(`B${5 + i}`).font = { bold: true };
    summary.getCell(`C${5 + i}`).value = p[1];
  });

  summary.getCell("B16").value = "Result summary";
  summary.getCell("B16").font = { bold: true, size: 13 };
  [
    ["Total test cases", rows.length], ["Passed", passed], ["Failed", failed], ["Skipped", 0],
    ["Pass rate", rows.length ? passed / rows.length : 0], ["Overall status", failed === 0 ? "PASS" : "FAIL"],
  ].forEach((p, i) => {
    summary.getCell(`B${17 + i}`).value = p[0];
    summary.getCell(`B${17 + i}`).font = { bold: true };
    summary.getCell(`C${17 + i}`).value = p[1];
  });
  summary.getCell("C21").numFmt = "0%";

  summary.getCell("B24").value = "Results by test group";
  summary.getCell("B24").font = { bold: true, size: 13 };
  ["Test group", "Test file(s)", "Passed", "Failed"].forEach((h, i) => {
    const c = summary.getCell(25, 2 + i);
    c.value = h; c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = maroon;
  });
  let r = 26;
  for (const g of groups.values()) {
    summary.getCell(r, 2).value = g.group; summary.getCell(r, 3).value = g.file;
    summary.getCell(r, 4).value = g.passed; summary.getCell(r, 5).value = g.failed;
    r += 1;
  }
  r += 1;
  summary.getCell(`B${r}`).value = "Utility screens: each screen submits through a Redux Toolkit Query mutation (Case Movement also fetches the pending-payment grid; Reallocation and Reinsurer Decision use the master data API for their dropdowns). The tests cover mock-mode behaviour (APP-prefixed application numbers succeed for Bulk Comments and FUP Code Closure), the real-API request path, body and lob/userName payload, per-case status mapping (upper-cased), non-200 response messages, malformed responses, and network errors. No React component (RTL) tests exist yet for the Utility screens.";
  summary.getCell(`B${r}`).alignment = { wrapText: true, vertical: "top" };
  summary.mergeCells(`B${r}:E${r}`);
  summary.getRow(r).height = 90;
  r += 2;
  summary.getCell(`B${r}`).value = "Sheets: Test Cases (every executed test with result) | Screenshots (screen evidence) | Defects (failures / observations).";
  r += 2;
  summary.getCell(`B${r}`).value = "Prepared by";
  summary.getCell(`C${r}`).value = "Reviewed by";
  summary.getCell(`D${r}`).value = "Client approval";

  tests.columns = [{ width: 14 }, { width: 62 }, { width: 78 }, { width: 36 }, { width: 12 }, { width: 62 }, { width: 12 }, { width: 16 }, { width: 40 }];
  ["TC ID", "Test group (scenario)", "Test case description / expected behaviour", "Test type", "App", "Test file", "Result", "Duration (ms)", "Failure detail"].forEach((h, i) => {
    const c = tests.getCell(1, i + 1);
    c.value = h; c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = orange;
  });
  rows.forEach((row, i) => {
    [`CUTL-${String(i + 1).padStart(3, "0")}`, row.group, row.title, "Unit (logic)", "common", row.source, row.status, row.duration, row.status === "FAIL" ? row.failure : ""]
      .forEach((v, c) => { tests.getCell(i + 2, c + 1).value = v; });
  });
  tests.autoFilter = { from: "A1", to: "I1" };
  tests.views = [{ state: "frozen", ySplit: 1 }];

  shots.getColumn(2).width = 110;
  shots.getCell("B1").value = "Screen evidence";
  shots.getCell("B1").font = { bold: true, size: 14 };
  shots.getCell("B2").value = "No screen capture was taken for this run. The sheets above list the automated tests only.";
  shots.getCell("B2").alignment = { wrapText: true };

  defects.columns = [{ width: 16 }, { width: 24 }, { width: 48 }, { width: 88 }, { width: 52 }, { width: 16 }];
  ["Defect ID", "Area / test group", "Title / failing test", "Detail / failure message", "Source file", "Status"].forEach((h, i) => {
    const c = defects.getCell(1, i + 1);
    c.value = h; c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = maroon;
  });
  const dRows = failed === 0
    ? [["-", "-", "No failing tests and no defects observed for this screen in this run.", "", "", ""]]
    : rows.filter((x) => x.status === "FAIL").map((x, i) => [`D-${i + 1}`, x.group, x.title, x.failure, x.source, "Open"]);
  dRows.forEach((row, i) => row.forEach((v, c) => {
    const cell = defects.getCell(i + 2, c + 1);
    cell.value = v; cell.alignment = { wrapText: true, vertical: "top" };
  }));

  await wb.xlsx.writeFile(out);
  console.log(`${rows.length} tests, ${passed} passed, ${failed} failed; groups: ${[...groups.entries()].map(([k, v]) => k + "=" + v.passed).join(" | ")}; exec ${stamp}`);
})();
