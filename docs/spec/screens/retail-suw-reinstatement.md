# Retail — SUW Reinstatement Screen Specs

> Part of the [Screen Specifications](./README.md).
> Source prototypes: `design-reference/ui-prototypes/Retail/SUW/Reinstatement/`

---

## Overview

SUW (Senior Underwriter) Reinstatement covers the underwriting review process for
policies that have lapsed and are being reinstated by the customer. The flow includes
a PDR section (Personal Health Declaration, per the prototype `pdr-section.html`) unique to this workstream.

---

## URL & Routing

| Route | Screen |
|---|---|
| `/retail/suw-reinstatement` | Inbox / Landing |
| `/retail/suw-reinstatement/login` | Login |
| `/retail/suw-reinstatement/:applicationId` | DRS |
| `/retail/suw-reinstatement/:applicationId/open-tasks` | Open Tasks |
| `/retail/suw-reinstatement/:applicationId/member-selection` | Member Selection |
| `/retail/suw-reinstatement/:applicationId/risk-details` | Risk Details |
| `/retail/suw-reinstatement/:applicationId/pdr-section` | PDR Section *(unique)* |
| `/retail/suw-reinstatement/:applicationId/previous-policy` | Previous Policy |
| `/retail/suw-reinstatement/:applicationId/audit-trail` | Audit Trail |
| `/retail/suw-reinstatement/:applicationId/view-medical` | Medical Report |
| `/retail/suw-reinstatement/:applicationId/view-financial` | Financial Report |

---

## Screens

### Login
**Prototype:** `login.html` — standard login, role `SUW_REINSTATEMENT_USER`.

---

### Inbox / Landing
**Prototype:** `landing-prototype.html`, `index.html`
Standard inbox layout; task sections reflect reinstatement queue.

---

### DRS
**Prototype:** `drs-screen-prototype.html`
Standard DRS; decision actions: `Reinstate`, `Decline`, `Refer`, `Hold`.


### DRS — Reinstatement (section-wise spec, v1)

> Section map: [`retail-suw-reinstatement.sections.md`](./retail-suw-reinstatement.sections.md)
> Prototype: `design-reference/ui-prototypes/Retail/SUW/Reinstatement/drs-screen-prototype.html`
> Reference screens: Group GUW Formal (`apps/group/src/modules/drs/GuwUser.tsx`) and Retail CUW
> (`apps/retail/src/modules/drs/CuwUser.tsx`). Common sections are reused from them.
> Role type for this task (confirmed by the user): Retail **`RETAIL_REINSTATEMENT_TASK`**,
> Group **`GROUP_REINSTATEMENT_TASK`**. Screen type: Retail **`RETAIL_REINSTATEMENT`**,
> Group **`GROUP_REINSTATEMENT`** (backend values to be confirmed later).

#### Prerequisites (not part of any one section)

- **Done (build-like-v1, `banner`):** `RETAIL_REINSTATEMENT_TASK` added to `RETAIL_DRS_TASK_CONFIG`,
  `RETAIL_REINSTATEMENT` added to `SCREEN_BY_SCREEN_TYPE`, new page
  `apps/retail/src/modules/drs/ReinstatementUser.tsx` (banner only; later sections are added to it).
  Auto-approved via build-like-v1 (no open questions for `banner`).
- Add to `RETAIL_DRS_TASK_CONFIG` in `apps/retail/src/config/drsTaskConfig.ts`:
  `RETAIL_REINSTATEMENT_TASK: { roleType: "RETAIL_REINSTATEMENT_TASK", screenType: "RETAIL_REINSTATEMENT", businessType: "RETAIL" }`,
  and a matching screen entry `RETAIL_REINSTATEMENT` in `SCREEN_BY_SCREEN_TYPE` in `RetailDrsPage.tsx`.
- The Group equivalent (`GROUP_REINSTATEMENT_TASK` / `GROUP_REINSTATEMENT`) goes in
  `apps/group/src/config/drsTaskConfig.ts` when the Group Reinstatement screen is built (not in this run).
- Route is the existing `/app/:applicationNo/drs`. No new route.

---

#### Section: `banner`

##### Purpose
Sticky applicant summary strip at the top of the DRS: name, App No. badge and the member, product,
riders and eligibility lines.

##### Prototype
`drs-screen-prototype.html` lines 2326-2353 (`.banner-shell` > `.banner`).

##### Component reuse (confirmed)

| Region | Component | Tag | Source | Fidelity note |
|---|---|---|---|---|
| Whole banner (avatar column, name, App No. badge, sticky shell) | `ApplicantBanner` | reuse | `@insurance-poc/common/applicant-banner` | Same props as `CuwUser` / `GuwUser`: `name`, `photoUrl`, `applicationNo`, `rowDetails`, `rowDetailsOptions`. |
| All text rows | `rowDetails` from the DRS fetch API | reuse | `fetchCuwDrs` → `mapCuwDrsPayload` → `record.rowDetails` | **Banner content and row details come from the API.** No row text is hard-coded in the screen. |
| Row-to-text mapping | `rowDetailsOptions` | reuse | Same options object as `CUW_BANNER_OPTIONS` | No change to mapping logic. |
| Header | `Header` | [shared] | `RetailAppLayout` | Not rebuilt. |
| Grievance History button under the banner | none | removed | Present in GUW only | Not in the Reinstatement prototype; do not render. |

##### Data / API
- Existing call, unchanged: `fetchCuwDrs(applicationNo, memberId, roleType)` →
  `loadCuwPayload` → `retailDrsApi.endpoints.getCuwDrsPayload`.
- Real mode: `POST retailBusinessUrls.drsData` with `roleType: "RETAIL_REINSTATEMENT_TASK"`. No change to
  the request builder.
- **Only change: Reinstatement mock data** in the mock branch of `getCuwDrsPayload`
  (`apps/retail/src/services/drsApi.ts`, `if (useMock)`).
  - Add `mock/drs/suw-reinstatement-drs.json`, same envelope as `mock/drs/cuw-informal-drs.json`
    (`success`, `data.applicationNo`, `data.roleType`, `data.commonSection`, `data.membersDetails[]`).
  - In the mock branch, return it when `mockRole === "RETAIL_REINSTATEMENT_TASK"`, as is done for
    `HOD` / `SR_UW`. The default CUW mock stays the fallback.
  - `membersDetails[0].rowDetails[]` carries the banner text taken from the prototype (below).

##### Mock `rowDetails` (written: `mock/drs/suw-reinstatement-drs.json`, values copied from the prototype)

Ids follow what the existing mapper and `CUW_BANNER_OPTIONS` already expect: id 0 holds name, App No.
and the member line (`memberIdOf` / `mapCuwMembers` read id 0), id 1 is bold, id 2 is labelled "Riders".
Id 3 carries its own `label` from the API ("Sum at Risk" in the mock; user decision: the prototype's "Eligibility Parameters" is renamed), which takes precedence over
`rowLabels` in `CUW_BANNER_OPTIONS`.

| Banner line (prototype) | rowDetails id | Fields (name → value) |
|---|---|---|
| Title (name, App No. badge) + member line (value only) | 0 | `Name` → Rudra Prakash Sangha; `App No.` → OB90377122 (skipped by `skipFieldNames`); then `Member` → Life Assured 1; Marital status → Married; Gender → Male; Age → 40; Education → Graduate; Occupation → Salaried; Organisation → 3I INFOTECH; Declared income → ₹10,00,000; City, State → Pune, Maharashtra; Nationality → Indian; Country → India |
| Product line (bold) | 1 | Product Name & product code → ICICI Pru GIFT Pro; Channel → Agency; SA → ₹10,68,000; Call Type → Policy Level Change; Sub Type → Reinstatement; PTD → (empty); RCD → (empty) |
| Riders | 2 | `WOP` → SA ₹15,00,000; `BTBB` → SA ₹25,00,000; `TI Rider` → SA ₹25,00,000; `ADBR` → SA ₹25,00,000; `CI Rider` → SA ₹25,00,000 (renders `WOP - SA ₹15,00,000`, as in the prototype) |
| Sum at Risk (prototype text: "Eligibility Parameters") | 3 | TSA ₹10,00,000; TRSA ₹5,00,000; TPSA ₹10,00,000; TFSA ₹10,00,000; TFESA ₹10,00,000; TSSA ₹10,00,000; ADBR TSA ₹5,00,000; ATPD TSA ₹5,00,000; CI Rider TSA ₹3,00,000; CI Rider TRSA ₹3,00,000; WOP TSA ₹10,00,000; BTBB TSA ₹5,00,000; Total Premium ₹10,000; Total Premium Paid (AML) ₹10,000 |

Fields are `{ name, value }` pairs, as `mapRowDetails` expects. Empty values (PTD, RCD) render as
`PTD -` per `rowDetailsToBannerRows`. Row 3 has `"label": "Sum at Risk"` (see `banner-2`).

##### Other mock sections written (same file)
`commonSection` (BRE decision, 7 requirement rows), `cardDetails` (Financial, Medical, Risk Parameters),
`sections` (`latestBreDecision`, `sdtDecision`, `claimAudit`, `uwGuidelines` with 7 reasons,
`specialRemarks` with 2 rows, `caseUwDecision` with choices Accept / Raise Requirements /
Forward to SUW / Refer to IT). Values come from the prototype's `requirements`, `breRows`,
`claimAuditRows`, `specialRemarksRows` and `uwGuidelinesHtml`. Card values that the prototype renders
from its own inline data are listed under each later section's spec.

##### Behaviour & interactions
- Sticky at `top: 0`, `z-index: 20` inside `<main>` (handled by `ApplicantBanner`).
- Avatar shows the placeholder profile image (same inline SVG as CUW / GUW).
- Page states unchanged: loading, missing application number, "not found" (record is `null`).

##### Accessibility notes
`ApplicantBanner` already renders `<section aria-label="Application summary">` and
`data-testid="applicant-banner"`. Nothing extra.

##### Differences from `GuwUser` / `CuwUser`
| Item | Reference | Reinstatement |
|---|---|---|
| Role type / mock | `GUW_*` / `CUW_TASK` mock | `RETAIL_REINSTATEMENT_TASK` + new `suw-reinstatement-drs.json` |
| Member line | Group has Emp ID, Designation, Annual Income | Education, Occupation, Employer, Income (from the prototype) |
| Product line | Group: Call ID, Policy no., Re-insurer name, Cover… | Product, Channel, SA, Call Type, Sub Type, PTD, RCD |
| Riders row | Same | Same |
| Row 4 | GUW: extra line of rider SAs and previous UW decision | Eligibility Parameters |
| Grievance History button | Rendered (GUW) | Not rendered |
| Mapping code, `ApplicantBanner`, fetch, request builder | — | Unchanged |

---

### PDR Section *(Unique to SUW Reinstatement)*
**Prototype:** `pdr-section.html`. Opened from the Quick Links item **PDR Section** (`quick-links`), which is shown and enabled for Reinstatement only. The earlier component tree and `GET`/`POST .../pdr` endpoints in this block were not in the prototype or any API, so they are removed; see the `pdr-page` section below for what the prototype shows and the open questions.

---

### Open Tasks, Member Selection, Risk Details, Previous Policy, Audit Trail, Medical Report, Financial Report

Follow the same patterns as [`retail-cuw.md`](./retail-cuw.md) with:
- Role: `SUW_REINSTATEMENT_USER`
- API base: `/api/retail/suw-reinstatement/`

---

## Shared Rules (SUW Reinstatement)

- All routes require `businessLine === 'RETAIL'` and role `SUW_REINSTATEMENT_USER`.
- The PDR Section is exclusive to this workstream; do not expose it in other routes.
- Reuse all shared components from `src/shared/`.

#### Section: `risk-cards` (cards + Financial / Medical / Other Risk detail dialogs)

> Merged with the former `dialog-risk-details` section at the user's request.

##### Purpose
Three summary cards (Financial, Medical, Risk Parameters) in the first column of the top row. Each card
shows a few key fields; the arrow opens a read-only details dialog. Financial and Medical cards also
navigate to the full View Financial / View Medical page.

##### Prototype
`drs-screen-prototype.html` lines 2358-2393 (cards), 2488-2561 (dialog data and renderers),
3046-3050 (click handlers), CSS 312-395 and 1189-1231 / 1718-1728.

##### Component reuse (confirmed: use the common component as is)

| Region | Component | Tag | Source | Fidelity note |
|---|---|---|---|---|
| Card panel, three cards, arrow button, "View …" pill, details dialog | `RiskCards` | reuse | `@insurance-poc/common/risk-cards` | Same usage as `CuwUser` (`cards`, `onView`, `viewCardIds`). Colours, border, 190px min-height, arrow and pill styles already match the prototype CSS. |
| Cards data | `riskCards` from `mapCuwDrsPayload` → `mapCard` | reuse | `drsService.ts` | **Comes from the API `cardDetails[]`.** `attributes` is the card face, `expandedAttributes` is the dialog grid. No change to the mapper. |
| Financial / Medical card click and pill | `onView={openCardPage}` + `viewCardIds={["FINANCIAL","MEDICAL"]}` | reuse | `CuwUser` | Navigates to `/app/:applicationNo/drs/financial` or `/medical`, as the prototype's `cuw-nmr-view-financial.html` / `cuw-mr-view-medical.html`. |
| Risk Parameters card click and arrow | built-in details dialog | reuse | `RiskCards` | Prototype `openOtherRiskDetails()` shows the dialog with title "Other Risk Details". |
| Financial / Medical arrow | built-in details dialog | reuse-with-gap | `RiskCards` | Dialog title and remarks differ from the prototype, see the gaps below. |

##### Data / API
- No new call. Cards come from the existing DRS fetch, `membersDetails[].cardDetails[]`.
- Mock (already written in `mock/drs/suw-reinstatement-drs.json`):

| Card `type` | `attributes` (card face, prototype order) | `expandedAttributes` (dialog) |
|---|---|---|
| `FINANCIAL` (tone danger, pill "View Financial") | Financial Decision NON-FSTP; Financial Eligibility ₹4,80,000; Derived Income ₹16,00,000; Verified Income ₹16,00,000 | Financial Decision, Financial Eligibility, Derived Income, Verified Income, Counter Offer Value ₹50,00,000, Additional SA 0.0, BIU Financial Status, Final Bureau Income, Reinsurer Case, Financial Remark |
| `MEDICAL` (tone success, pill "View Medical") | Physical Medical Decision STP | Physical Medical Decision, Tele/Video MER Decision, Tele/Video MER Remark, Physical Medical Remark, MunichRe Medical Decision, MunichRe Rating, BIU Medical Status |
| `RISK_PARAMETERS` (tone danger, no pill) | DRC Response Y; Criminal Question Response LA No; PEP Question Response LA No | 25 fields in the prototype's `otherRiskFields` order (PTLR Response … Nominee Other than Blood relative) |

- Tone and "View …" label come from the existing `CARD_TONES` / `CARD_VIEW_LABELS` in `drsService.ts`,
  which already match the prototype (Financial red, Medical green, Risk Parameters red; no pill on Risk Parameters).

##### Behaviour & interactions
- Hover lifts the card 1px with a shadow (in `RiskCards`).
- Card click: Financial and Medical navigate to their sub-pages; Risk Parameters opens its dialog.
- Arrow click stops propagation and opens the dialog for all three cards.
- Dialog: close icon, grid of label / value pairs; empty values show as a dash in the prototype.
- Back from the Financial / Medical sub-page returns to the DRS (`closeFinancial` / `closeMedical`).

##### Accessibility notes
Cards are focusable (`tabIndex=0`), Enter or Space activates; the arrow has
`aria-label="View {title} details"`.

##### Mock parameter check
Card parameter names in `mock/drs/suw-reinstatement-drs.json` were compared with the CUW API mock
(`cuw-hod-drs.json`). `FINANCIAL` and `MEDICAL` names are identical for both `attributes` and
`expandedAttributes`; `RISK_PARAMETERS` `attributes` are identical. The only difference is two extra
`RISK_PARAMETERS` `expandedAttributes` from the prototype's `otherRiskFields`: `Negative Pincode` and
`Nominee Other than Blood relative`. Values are filled from the prototype.

##### Gaps between the shared `RiskCards` and the prototype (not changed; the user said to keep the rest as is)
| # | Prototype | `RiskCards` today | Effect |
|---|---|---|---|
| g1 | Empty values in the dialog render as "-" (`displayValue`) | Renders the raw value, so empty shows blank | Cosmetic; dialog cells for empty fields are blank. |
| g2 | Dialog titles: "Financial Details", "Medical Details", "Other Risk Details" | `mapCard` builds `"{card title} Details"`, so "Financial Details", "Medical Details", **"Risk Parameters Details"** | Only the third title differs. |
| g3 | Remarks (Financial Remark, Physical Medical Remark, Tele/Video MER Remark) shown as bold-title lines under the grid | `mapCard` puts every `expandedAttributes` entry in the grid and sets no `remarks` | Remarks appear in the grid, not below it. |
| g4 | Card face for Financial shows 4 fields | `attributes` takes priority in `mapCard` | No gap; works because the mock sends `attributes`. |

**Build status (build-like-v1 --go):** `RiskCards` is rendered in the top-row grid of `ReinstatementUser.tsx`
with `onView={openCardPage}` and `viewCardIds={["FINANCIAL","MEDICAL"]}`. `ReinstatementUser` handles
`/app/:applicationNo/drs/financial` and `/drs/medical` through `useLocation`, as `CuwUser` does: the banner
stays and `Financial` / `Medical` render below it, using `RETAIL_FINANCIAL_ACTIONS_CONFIG.cuw`,
`RETAIL_MEDICAL_ACTIONS_CONFIG.cuw` and `useGetRetailFinancialDetailsQuery` / `useSaveRetailFinancialMutation`.
The Risk Parameters card still opens its details dialog. See `risk-3`.

See Open questions `risk-1` to `risk-3`.

---

#### Section: `bre-card` (BRE card + BRE Decision detail dialog)

> Merged with the former `dialog-bre-detail` (#10) because "View Detail" and the "+N" button open that
> dialog from the same BRE data. The Requirement Management dialog (chip click) stays its own section (#11).

##### Purpose
Second card of the top row. Shows the latest BRE decision code, a "BRE Discrepancy Change" box (Initial vs
Final codes), and the requirement status chips (All, Pending, Received, Accept, Cancelled, Reject, Waived)
with counts. "View Detail" opens the BRE Decision comparison dialog; the round arrow retriggers BRE.

##### Prototype
`drs-screen-prototype.html` lines 2394-2417 (card), 2678-2689 (BRE rows, detail dialog, retrigger handler),
CSS 397-470.

##### Component reuse (confirmed: use the common component as is)

| Region | Component | Tag | Source | Fidelity note |
|---|---|---|---|---|
| Whole card (code, View Detail pill, retrigger icon button, discrepancy box, "+N", status chips) | `BreCard` | reuse | `@insurance-poc/common/bre-card` | Same usage as `CuwUser`. Pill, border, gradient, 18px green code, 9px outline pills all match the prototype CSS. |
| Card data (`decision`, `initialDiscrepancies`, `finalDiscrepancies`, chips) | `record.breData` from `mapBreData` | reuse | `drsService.ts` | **From the DRS API** (`commonSection[latestBreDecision]` + requirement rows). No change to the mapper. |
| Status chips | `statusChips` + `onStatusClick` | reuse | `CuwUser` | Click opens the Requirement Management dialog filtered by status (section #11). |
| BRE Decision detail dialog | `DecisionComparisonTable` in `CustomDialog` | reuse | `@insurance-poc/common/decision-bar` | Headers and rows from `breData.detailHeaders` / `detailRows`. Final column is overridden after a retrigger (`readBreRowFinal`). |
| Retrigger button | `onRefresh={handleBreRetrigger}` | **new for Reinstatement** | `breRetriggerApi.ts` | **The Reinstatement BRE API is different.** Only this call changes, see Data / API. |
| Retrigger limit dialog ("Kindly raise ticket with IT team") | `CustomDialog` | reuse | `CuwUser` | Same `canInvokeBreRetrigger` / `setBreRetriggerCount` logic; not in the prototype (its handler is empty). |

##### Data / API
- **Card data, no new call.** Comes from the existing DRS fetch. The mock (`suw-reinstatement-drs.json`)
  already has `commonSection[latestBreDecision]` with `code: "ST"` and the five rows from the prototype's
  `breRows` (Status, Decision, Remarks, Discrepancy, Timestamp; Initial and Final), plus the 7 requirement
  rows that feed the chip counts.
- Expected chips from the mock: All 7, Pending 1, Received 1, Accept 2, Cancelled 1, Reject 1, Waived 1 (same
  order as the prototype `statuses`).
- Initial discrepancy codes ACR, OCD, PAN shown, "+4" for the remaining (maxVisible 3), as in the prototype.
- **Retrigger (different API, built with a mock):** `CuwUser` calls `useRetriggerRetailBreMutation` →
  `mutateBreRetrigger(baseQuery, breUrls.retrigger, applicationNumber, businessType)` in
  `@insurance-poc/common/bre-retrigger`, which sends `{ eventName: "BRE-RETAIL", applicationNumber, lob: "R" }`
  to `VITE_BRE_RETRIGGER_API`. Reinstatement has its own call, added next to it:
  - `useRetriggerReinstatementBreMutation` (`retriggerReinstatementBre`) in
    `apps/retail/src/services/breRetriggerApi.ts`. With `useMock` it returns
    `mock/drs/suw-reinstatement-bre-retrigger.json`; otherwise it calls `mutateBreRetrigger` with
    `breUrls.reinstatementRetrigger`.
  - `breUrls.reinstatementRetrigger` (`packages/utils/src/config/appConfig.ts`) reads
    `VITE_REINSTATEMENT_BRE_RETRIGGER_API` (typed in `vite-env.d.ts`, empty in `.env.example`).
  - The mock `breOutput` is a **placeholder** with the same shape as the shared one. The real endpoint,
    request body and response shape are **not known** and not invented (see `bre-1`).
  - Nothing calls it yet: the Reinstatement screen is not built. When it is, `handleBreRetrigger` uses this
    mutation instead of `useRetriggerRetailBreMutation`. `BreCard`, the dialog logic and the DRS mock are
    not touched.
- The prototype retrigger button does nothing (`$("#bre-refresh").addEventListener("click", () => { })`),
  so there is no prototype behaviour to copy.

##### Behaviour & interactions
- "View Detail" and "+4" both open the BRE Decision dialog (columns BRE / Initial BRE / Final BRE; rows Status,
  Decision, Remarks, Discrepancy, Timestamp; Decision shown as value diff, Discrepancy as token diff).
- Chip click opens Requirement Management with that status filter ("All" = no filter).
- Retrigger: loader "Retriggering BRE"; success replaces the bar decision, Final discrepancies and Final
  column; failure shows a snackbar; limit reached opens the IT-ticket dialog.

##### Accessibility notes
`BreCard` renders `<section aria-label="BRE Decision">`; the retrigger button has `title` and
`aria-label="BRE Retrigger"`; chips are buttons.

##### Gaps between the shared code and the prototype (not changed)
| # | Prototype | Today | Effect |
|---|---|---|---|
| g1 | Card "Final" box shows only `NYC` (the added code) | `mapBreData` splits the whole Final string, so the card shows ACR OCD PAN ADP AGE IDM KYP NYC | See `bre-2`. |
| g2 | Detail dialog Timestamp is raw: `14/08/2026, 1108hrs` | `formatBreTimestamp` shows `14 Aug 2026, 11:08:00 am` | See `bre-3`. |


**Build status (build-like-v1 --go):** `BreCard`, the BRE Decision dialog and the retrigger-limit dialog are in
`ReinstatementUser.tsx`. `handleBreRetrigger` uses `useRetriggerReinstatementBreMutation` (mock, placeholder
shape; see `bre-1`). `onStatusClick` is passed: a chip click opens the Requirement Management dialog
(section #11 `dialog-requirements`, built) with that status filter.




#### Section: `sdt-row` (BRE Overall Decision / Remarks + action buttons)

##### Purpose
Strip under the risk / BRE cards. Left: two read-only cells, **BRE Overall Decision** and **BRE Overall
Remarks**. Right: action buttons that open the Claim Audit, UW Guidelines and Special Remarks dialogs (section
#12), plus a new **Request History (n)** button (user request, not in the prototype).
Financial Decision / Medical Decision are not here; the prototype shows them in the UW panel (section #6).

##### Prototype
`drs-screen-prototype.html` lines 2419-2423 (markup), CSS 627-668 (`.sdt-row`), 852-865 (`.contained`),
1736-1748 (< 900px: one column, top border instead of left), click handlers 2993-3003.

##### Layout (copy verbatim)
- Grid `minmax(130px, .65fr) minmax(0, 2fr) auto`, margin-top 7px, background `#fcfaf9`, border `1px solid
  #e4dedb`, left border `4px solid #e45f14`, radius 8px, shadow `0 2px 7px rgba(60,42,35,.04)`, overflow hidden.
- Cells: padding `8px 12px`; every cell after the first has `border-left: 1px solid #e8e1de`.
- Label `span`: block, margin-bottom 3px, `#8b807b`, 9px, weight 700, letter-spacing .45px, **no uppercase**.
- Value `strong`: `#302a27`, 11px, weight 800. The prototype value is a literal `—`.
- Action cell: flex, centred, `justify-content: flex-end`, gap 8px, padding `8px 12px`.
- Buttons (`.contained`): min-height 28px, padding `4px 14px`, no border, radius 6px, background `#e45f14`
  (`theme.palette.primary.main`), hover `#c94f0d`, white, 11px, weight 700.
- Button order and labels (user): `Request History (n)`, `Claim Audit (n)`, `UW Guidelines (n)`,
  `Special Remarks (n)`. (The prototype has only the last three, with `Special Remarks` bare.)
- Under 900px: single column; cells get `border-top: 1px solid #e8e1de` instead of `border-left`.

##### Component reuse
| Part | Component | Status | Notes |
|---|---|---|---|
| Whole strip | new `ReinstatementSdtRow` in `apps/retail` | **new (confirmed, `sdt-4`)** | `CuwSdtRow` cannot be reused as is: it hard-codes the Financial / Medical / LumiQ cells, uppercase labels, 24px buttons with 6px gap, a "Grievance History" button and a count on Special Remarks. None of these match the prototype. `CuwSdtRow` and `GuwSdtRow` are left unchanged. |
| Buttons | `CustomBox component="button"` as in `CuwSdtRow`, or `CustomButton` if it can reach the CSS above | decide at build | `sx` only. |
| Dialogs opened | `CuwSectionDialogs` | reuse | Section #12; not specified here. Request History page: see `sdt-1`. |

##### Data / API
| UI | Source | Notes |
|---|---|---|
| BRE Overall Decision | `uwData.breOverallDecision` | From `sections.caseUwDecision.fields["BRE Overall Decision"]`, already mapped in `drsService.ts`. Mock value is `""`. |
| BRE Overall Remarks | `uwData.breOverallRemarks` | Same, `"BRE Overall Remarks"`. Mock value is `""`. |
| Claim Audit (n) | `sdtRow.claimAuditCount` | `sections.claimAudit.rows.length`. Mock: 1. |
| UW Guidelines (n) | `sdtRow.uwGuidelinesCount` | `sections.uwGuidelines.rows.length`. Mock: 7. |
| Special Remarks (n) | `sdtRow.specialRemarksCount` | `sections.specialRemarks.rows.length`. Mock: 2 (`sdt-3`). |
| Request History (n) | `quickLinks.requestHistory.length` | DRS sub-section `requestHistory` (`sdt-1`). Mock: 3. |

No new endpoint. Clicking Claim Audit reuses `fetchClaimAuditList` through `handleClaimAuditClick`, as in
`CuwUser` (the prototype just opens a dialog from static rows).

##### Behaviour & interactions
- Claim Audit, UW Guidelines and Special Remarks open their dialogs (section #12).
- Request History (n) navigates to `/request-history?applicationNo=…`, a page with the Open Tasks structure
  (`sdt-1`) listing the DRS `requestHistory` rows. Header back returns to the application's DRS
  (`RetailAppLayout` treats `/request-history` like the Financial / Medical sub-pages).
- Empty BRE Overall values: the prototype shows `—`. **Decision for build:** show `—` when the API value is
  blank (the mock values are blank, so the strip would otherwise look empty).

##### Accessibility notes
Buttons are real `<button type="button">` elements with their visible text as the name. The strip is a plain
group; labels are `span` text next to their value.

##### Gaps between the shared code and the prototype
| # | Prototype | `CuwSdtRow` today | Effect |
|---|---|---|---|
| g1 | BRE Overall Decision / Remarks cells | Financial / Medical / LumiQ cells | New component (`sdt-4`). |
| g2 | No Grievance History button | Has one | Not rendered here. |
| g3 | `Special Remarks` without count | `Special Remarks (n)` | Count kept, as CUW (`sdt-3`). |
| g4 | Mixed-case labels, 28px buttons, 8px gap | Uppercase labels, 24px buttons, 6px gap | Prototype wins. |
| g5 | No Request History button | n/a | Added by the user (`sdt-1`, `sdt-2`). |

#### Section: `uw-panel` (Financial / Medical Decision + Case UW Decision select)

##### Purpose
Panel at the bottom of the screen. Left card: read-only **Financial Decision** and **Medical Decision**
(these two moved here from the SDT row, see `sdt-row`). Right: the **Case UW Decision** select. Picking a value
opens the Case UW Decision dialog (section #7 `dialog-uw-decision`), which is not specified here.

##### Prototype
`drs-screen-prototype.html` lines 2426-2439 (markup), CSS 670-736 (`.uw-panel`, `.uw-grid`, `.uw-readonly`,
`.field-label`, `.select`), 1736-1742 (< 900px: one column), change handler 2909-2924.

##### Layout (copy verbatim)
- Panel: margin 0, padding `8px 16px`, transparent, no border, radius 0.
- Grid: `2fr 1fr`, gap 8px (one column under 900px).
- Read-only card (`.uw-readonly`): grid `1fr 1fr`, background `#fcfaf9`, `border-bottom: 1px solid #e5e0dd`.
  Each cell: `min-width: 0`, padding `10px 16px`; second cell `border-left: 1px solid #e5e0dd`.
  Label `b`: block, margin-bottom 7px, `#938883`, 12px, letter-spacing .3px. Value `span`: `#37312e`, 12px, weight 600.
- Select label `.field-label`: block, margin-bottom 5px, `#444`, 11px. Select: full width, min-height 34px,
  padding `5px 10px`, border `1px solid #c4c4c4`, radius 6px, white, `#333`, 11px; hover border `#333`.
- Select placeholder `Select` (disabled, selected). `required`.

##### Component reuse
| Part | Component | Status | Notes |
|---|---|---|---|
| Whole panel | `CuwUwPanel` (`apps/retail/src/modules/cuw`) | **reuse, accepted as is (`uw-1`)** | Pass `summaryFields` = Financial Decision, Medical Decision. The panel also renders the Raise Referral / Hold / Counter Sign buttons and a Submit button, uppercase 11px labels and a 2px orange select border; the prototype panel has none of these, and the user accepted the difference. |
| Select | `CustomSelect` | reuse | `sx` only. |

##### Data / API
| UI | Source | Notes |
|---|---|---|
| Financial Decision | `sdtRow.financialDecision` | `sections.sdtDecision.fields["Financial Decision"]`, already mapped by `mapSdtRow`. Mock: `Standard`. |
| Medical Decision | `sdtRow.medicalDecision` | Same, `"Medical Decision"`. Mock: `Standard`. |
| Case UW Decision options | master `misc / CUW_TERM_DESC` (`uw-2`) | As CUW (`readCuwCaseDecisionOptions`). The mock `sections.caseUwDecision.choices` (Accept, Raise Requirements, Forward to SUW, Refer to IT) are not read and stay as sample data. |
| Submit | section #7 | Decision submit and the `uw-decision` API are out of scope here. |

No new endpoint is introduced by this section.

##### Behaviour & interactions
- Prototype: choosing a value (not the placeholder) opens the Case UW Decision dialog with the value preselected
  (section #7). The prototype also adds a `Clear Case UW Decision` option (value `CLEAR`) once a value is chosen;
  picking it empties the select. Backend equivalent: `CuwUwPanel` has a `CLEAR` branch in `handleMainSelectChange`.
- The select is `required` before submit.
- Changing Financial / Medical Decision is not possible (read-only).

##### Accessibility notes
Select has a visible label ("Case UW Decision"). Read-only values are plain text next to their label.

##### Gaps between `CuwUwPanel` and the prototype
| # | Prototype | `CuwUwPanel` today | Effect |
|---|---|---|---|
| g1 | No action buttons or Submit in this panel | Renders action buttons and a Submit button | Accepted (`uw-1`). |
| g2 | Labels 11-12px, not uppercase | Uppercase 11px labels | Accepted (`uw-1`). |
| g3 | Options: Accept, Raise Requirements, Forward to SUW, Refer to IT | Options from master `CUW_TERM_DESC` | Accepted, master options (`uw-2`). |
| g4 | 1px `#c4c4c4` select border | 2px orange (`#e45f14`) border | Accepted (`uw-1`). |


#### Section: `dialog-uw-decision` (Case UW Decision dialog + UW Guidelines confirmation step)

> **Decision (user): use as is for now.** The dialog is `CuwUwPanel`'s own dialog (see `uw-1`). If the
> Reinstatement flow needs customisation later, a **copy** of `CuwUwPanel` is made then; `CuwUwPanel` itself is
> not changed for Reinstatement. Nothing is built or edited for this section.

##### Purpose
Opens when a value is picked in the Case UW Decision select (or an action button is clicked). Collects UW
Remarks and the decision-specific fields, then moves to a UW Guidelines confirmation step with Back and
Confirm & Submit.

##### Prototype
`drs-screen-prototype.html` lines 2813-2965 (select sync, dialog markup, field rendering), 3005-3040
(UW Guidelines step and Confirm & Submit).

##### What the prototype actually shows
- Dialog fields: **UW Remarks** (textarea, max 10000, counter `0/10000`, placeholder `Enter remarks...`),
  **Case UW Decision** select (same options, plus `Clear Case UW Decision`), and a details area.
- `renderUwDialogFields` returns right after the first `if`, so the only reachable field is **Decision Code**
  = `STD` (disabled) when the decision is `ACCEPT`. Everything after the `return` (Refer To, Outlier, reasons,
  Counter Offer table, Hold, Counter Sign, Reinsurer) is unreachable in the prototype.
- Submit: needs non-empty UW Remarks (`Please enter UW Remarks`), then opens the **UW Guidelines** step:
  table Reason / Remark / System Action / Justification Reason / Justification Remarks, intro text, Back,
  and **Confirm & Submit**. A reason needs a remark and vice versa
  (`Please complete both justification fields for each applicable guideline`). On success:
  `Decision submitted successfully`, then redirect to the landing page after 700 ms.

##### Component reuse
| Part | Component | Status | Notes |
|---|---|---|---|
| Dialog, decision fields, validation step, submit | `CuwUwPanel` | **reuse as is (user)** | Behaviour, fields, validation call, `uw-decision` API, redirect and look are `CuwUwPanel`'s. |

##### Data / API
Unchanged from CUW; no new endpoint or field is introduced for Reinstatement. The shared flow uses the
`uw_decision_mapping` master (Decision Code options), the validation API (`useValidateCuwDecisionMutation`) and
the `uw-decision` API (`useGetCuwUwDecisionMutation`, parallel decision), all driven by `CuwUwPanel` props
(`products`, `partyId`, `caseType`, `applicationNo`, `redirectUrl`). Which values `ReinstatementUser` passes
for these is decided at build, mirroring `CuwUser`.

##### Behaviour & interactions
As in `CuwUwPanel`. The prototype shows less (Accept → Decision Code `STD` only), but the shared dialog shows
the full CUW field set for each decision. Accepted as is.

##### Accessibility notes
As in `CuwUwPanel`.

##### Gaps between `CuwUwPanel` and the prototype (accepted, not changed)
| # | Prototype | `CuwUwPanel` today | Effect |
|---|---|---|---|
| g1 | Decision-specific fields are unreachable except Decision Code for Accept | Full field set per decision (reasons, Counter Offer rows, referral, Counter Sign, ...) | Accepted as is. |
| g2 | Decision options Accept, Raise Requirements, Forward to SUW, Refer to IT | Master options (`uw-2`) | Accepted. |
| g3 | `Clear Case UW Decision` option and in-dialog decision select | `CLEAR` branch in `handleMainSelectChange`; dialog has its own select | Accepted. |
| g4 | UW Guidelines step with static rows | Rows from the validation API | Accepted. |
| g5 | Redirect to `landing-prototype.html` | `redirectUrl` (inbox by default) | Accepted. |


#### Section: `quick-links` (Quick Links FAB + panel)

##### Purpose
Round button fixed at the bottom-right that opens a "Quick Links" panel. Each row is a link to another page or
dialog for the same application.

##### Prototype
`drs-screen-prototype.html` lines 2442-2454 (markup), CSS 928-989, items and click handlers 3229-3255.

##### Layout (copy verbatim)
- FAB: fixed, `right: 3%`, `bottom: 10%`, z-index 80, 50 x 50, circle, background `#9a2529`, hover `#822026`,
  white link icon; when open it rotates 45 degrees (plus-to-cross) and shows a close icon.
- Panel: fixed, `right: 3%`, `bottom: calc(10% + 66px)`, width 276px, radius 8px, white, shadow
  `0 4px 12px rgba(0,0,0,.12)`, overflow hidden.
- Title `Quick Links`: padding `12px 16px`, background `#f5f5f5`, `#1e1e1e`, 14px.
- Rows: full-width, flex `space-between`, padding `12px 16px`, `border-top: 1px solid #e5e5e5`, white,
  `#444`, 14px, left aligned, with a right-arrow icon at the end.
- Items, in order: Applicant Profile, Proposal Form & Documents, Previous Policies, **PDR Section**,
  Risk Details, Audit Trail, Raise Grievance.

##### Prototype behaviour
| Item | Opens |
|---|---|
| Applicant Profile | Applicant Profile dialog (section #13) |
| Proposal Form & Documents | nothing (prototype-only item) |
| Previous Policies | `previous-policy.html` page |
| PDR Section | `pdr-section.html` page |
| Risk Details | `risk-details.html` page |
| Audit Trail | `audit-trail.html` page |
| Raise Grievance | Raise Grievance dialog (section #14), panel closes |

##### Component reuse (existing code)
| Part | Component | Status | Notes |
|---|---|---|---|
| FAB + panel | `QuickLinksModule` (`@insurance-poc/common/quick-links`) | reuse | Takes `items`, `dialogItemIds`, `onDialogItemClick`. As in `CuwUser`. |
| Item list | `RETAIL_QUICK_LINKS_CONFIG` (`apps/retail/src/modules/config/quickLinks.config.ts`) | **done: `reinstatement` entry added** | Same seven items as `cuw`, with **PDR Section** (`id: "pdr-section"`) in place of Open Tasks. `RetailQuickLinksScreen` is now `"cuw" \| "reinstatement"`; `defaultRoleType` is `RETAIL_REINSTATEMENT_TASK`. The `cuw` entry is unchanged, so no other screen shows PDR Section. The Reinstatement screen will read `RETAIL_QUICK_LINKS_CONFIG.reinstatement` (not built yet). |
| Item behaviour | `buildQuickLinkItems`, `withProposalFormLink` (`cuwQuickLinks.ts`) | reuse | Page ids (`previous-policies`, `open-tasks`, `risk-details`, `audit-trail`) navigate; other ids only notify; `proposal-documents` opens `quickLinks.proposalFormLink` in a new tab when the API gives one. |
| Destination pages | existing Retail routes | reuse | `/previous-policy`, `/risk-details`, `/audit-trail`, `/applicant-profile` exist in `AppRoutes.tsx`. |

##### Data / API
| UI | Source | Notes |
|---|---|---|
| Item list | `RETAIL_QUICK_LINKS_CONFIG` entry | Ids and labels are static config, not API data. |
| Proposal Form & Documents link | `record.quickLinks.proposalFormLink` | From the DRS API (already mapped); mock has none, so it only notifies. |
| Applicant Profile data | `record.quickLinks.applicantProfile` | Section #13. Mock has none yet (`subSections` is `[]`). |
| Raise Grievance data | `record.quickLinks.raiseGrievance` | Section #14. Mock has none yet. |
| PDR Section | none for the list item | The page is a separate screen (`ql-1`): prototype `pdr-section.html` (see the `pdr-page` section below). Opens the app route `/pdr-section?applicationNo=...` (`ReinstatementPdrPage`) through the quick-links dialog hook, so the shared `QUICK_LINK_PATHS` is unchanged. |

No new endpoint is introduced by this section.

##### Behaviour & interactions
- FAB toggles the panel; Escape and click-away close it (`QuickLinksModule`).
- Applicant Profile and Raise Grievance open dialogs (`dialogItemIds`); the other items navigate to a page or notify.
- PDR Section is shown, and enabled, in the list for Reinstatement only (`ql-1`). `pdr-section` has no entry in `QUICK_LINK_PATHS` (`QuickLinksModule`) and is not a `PAGE_LINK_IDS` page, so `buildQuickLinkItems` gives it the "Navigating to PDR Section" notice until the PDR page and its route exist. The item is not `disabled`.

##### Accessibility notes
FAB has `aria-label` "Quick Links" and `aria-expanded`; the panel is `role="region"` with a `nav`; rows are buttons.

##### Gaps between the shared code and the prototype
| # | Prototype | Shared code today | Effect |
|---|---|---|---|
| g1 | FAB background `#9a2529` (maroon), shadow `0 3px 7px rgba(0,0,0,.15)` | `colors.primary` (orange), shadow `0 3px 8px rgba(228,95,20,.35)` | Minor: the FAB stays orange as in CUW (`ql-2`, accepted). |
| g2 | FAB rotates 45 degrees when open | Swaps link / close icon, no rotation | Minor; same intent. |
| g3 | No item badge; no hover colour change | Hover turns the row `colors.background` / `colors.primary` | Minor. |
| g4 | PDR Section in the list | Was in no config | Added to the `reinstatement` config only (`ql-1`). |



#### Section: `dialog-requirements` (Requirement Management dialog + FILTER and Description sub-dialogs)

##### Purpose
Opens from the BRE card status chips (`bre-card`). Shows every requirement for the application in a paged,
filterable, editable table; lets the underwriter add a requirement, change a status, add extra remarks and
save. Two small dialogs hang off it: **FILTER** (field list + value checkboxes) and **Description**.

##### Prototype
`drs-screen-prototype.html` lines 2691-2811 (table, filter, handlers), 2478-2486 (sample rows),
2534-2537 (statuses, columns, widths, status order), CSS 1261-1550 (`.req-*`), 1804-1810 (< 900px scroll).

##### What the prototype shows
- Title **Requirement Management**. Toolbar: **Add** (outlined pill, maroon `#a92129`, 25px high).
- Table columns, in order: **Actions, Status, OCR Status, Team, Profile, Category, Sub Category, Document,
  Reason, FUP Code, Extra Remarks, Description** (relative widths 60, 125, 95, 85, 95, 105, 115, 120, 145, 85,
  170, 85; draggable header resizers).
- Status chips with counts under the header: All, Pending, Received, Accept, Cancelled, Reject, Waived; a
  **Clear filters** link when filters are on, and a filter icon button (tooltip `Filter requirements`).
- Rows: new rows first, then by status order Accept, Reject, Cancelled, Waived, Received, Pending. Five rows per
  page with `‹ 1 2 ... ›` pagination only when there are more than five.
- Existing rows are read-only except **Status** (select, disabled once `Accept`) and **Extra Remarks** (input,
  placeholder `Optional remarks`). The **Description** eye button is disabled when there is no description.
- **Add** inserts a new `Pending` row at the top with a remove (x) button; Team defaults to `UW`; Team, Profile,
  Category, Sub Category, Document, Reason and FUP Code are selects. Category to FUP Code are a cascade: a field
  stays disabled until the one before it has a value, and changing one clears the later ones.
- **Save** checks that new rows have Team, Profile, Category, Sub Category, Document, Reason, FUP Code
  (`Please fill required fields: ...`), else `Requirements saved successfully`. Disabled with no rows.
- **FILTER** dialog: left list Category, Sub Category, Profile, FUP Code, Status (a count shows when values are
  chosen); right a checkbox list of the values; **Clear All** and **Apply**.
- **Description** dialog: the row text.
- Empty state: `No requirements available`.

##### Component reuse
| Part | Component | Status | Notes |
|---|---|---|---|
| Table, chips, filter, pagination, Add, Save, Description | `RequirementMgmt` (`apps/common/src/components/Requirement Mgmt`) | **reuse as is** | Same defaults already match: the 11 data columns and weights, status chips with counts, `FILTER` dialog with Clear All / Apply, `Clear filters`, `Filter requirements`, `No requirements available`, `No description available`, page size 5, the cascade through `requirement master`. |
| Dialog wrapper | `CustomDialog` | reuse | As in `CuwUser`: title `Requirement Management`, `maxWidth="xl"`, `fullWidth`. |
| Status look and order | `requirementStatusVariants`, `requirementStatusOrder` (`requirementData.ts`) | reuse | Order matches the prototype's `statusPriority` except the prototype also lists `Not Required`, which no row uses. |
| Page wiring | as in `CuwUser` | reuse | `initialStatus` from the clicked BRE chip, `fieldOptions.profile` from `record.memberTypes`, `onSave` = `handleSaveRequirements` (`saveRetailDrsRequirements`), `rowActions` remove for new rows. |

##### Data / API
| UI | Source | Notes |
|---|---|---|
| Rows | `record.requirements` | From `sections.requirements` in the DRS mock `suw-reinstatement-drs.json` (7 rows, same values as the prototype). |
| Profile options | `record.memberTypes` | From the DRS API (as CUW). |
| Cascade options (Team to FUP Code) | requirement master API | Already driven by `RequirementMgmt` (`applicationKey`, `requirementMst*`). Unchanged. |
| Save | `saveRetailDrsRequirements` | Existing mutation, `roleType` from `drsTaskConfig.roleType`, `lob: "R"`. Unchanged. |

No new endpoint or field. The role type sent on save depends on the Reinstatement `drsTaskConfig` entry
(`prereq`, `RETAIL_REINSTATEMENT_TASK`).

##### Behaviour & interactions
- Clicking a BRE chip opens the dialog with that status pre-selected (`All` clears the filter), as in `CuwUser`.
- Add / edit / remove / filter / paginate / save as in `RequirementMgmt`; the prototype and the shared code agree
  on the flow.
- Description and FILTER are `RequirementMgmt`'s own dialogs.

##### Accessibility notes
As in `RequirementMgmt`: the remove and Description buttons carry `aria-label`s, the status chips expose pressed
state, and the filter button has a tooltip and `aria-label`.

##### Gaps between `RequirementMgmt` and the prototype (accepted, not changed)
| # | Prototype | `RequirementMgmt` / `CuwUser` today | Effect |
|---|---|---|---|
| g1 | Add button labelled `Add`, 25px maroon outlined pill | `+ Add Requirement`, `CustomButton` outlined small | Accepted: shared look and label (as CUW). |
| g2 | No header strip; Add sits above the table | Header strip with title row | Accepted. |
| g3 | Draggable column header resizers | Fixed column weights | Accepted; no resizing. |
| g4 | Save blocks with `Please fill required fields: ...` when a new row misses Team, Profile, Category, Sub Category, Document, Reason or FUP Code | `RequirementMgmt` has no such check; Save calls `onSave` with the rows, and `CuwUser.handleSaveRequirements` does not check either | Accepted as CUW, no check (`rq-1`). |
| g5 | Actions column first, 60 wide | Actions column first (default `position: "start"`) | Same. |
| g6 | `Not Required` in the status order | Not in `requirementStatusOrder` | None; no row uses it. |
| g7 | Table colours, row stripes (`#d5dbe1` border, 10px radius) | MUI table styled by `colors.*` | Accepted. |


#### Section: `dialog-sdt` (Claim Audit / UW Guidelines / Special Remarks dialogs)

##### Purpose
Three read-and-act dialogs opened from the SDT row buttons (`sdt-row`): **Claim Audit**, **UW Guidelines** and
**Special Remarks**. (Grievance History is not part of Reinstatement; see `sdt-row`.)

##### Prototype
`drs-screen-prototype.html` lines 2986-3003 (Claim Audit and Special Remarks tables), 3005-3044 (UW Guidelines
step), CSS 867-926 (`.claim-audit-table`, `.special-remarks-table`, `.audit-status`), 1138-1148
(`.uw-guideline-*`).

##### What the prototype shows
- **Claim Audit**: one table, columns Policy Number, Product Code, Claim Key, Canonical ID, Patient Name, Ailment
  for Communication, Claim Type, Subtype, Intimation Date, DOA, DOD, Decision Status. Decision Status is a green
  pill (`#eef8f1` / `#28743c`). One sample row.
- **Special Remarks**: columns Comments, Updated Date, Updated By; two sample rows.
- **UW Guidelines**: the same step the Case UW Decision dialog opens (`dialog-uw-decision`): intro text, table
  Reason / Remark / System Action / Justification Reason / Justification Remarks (seven rows), Back and
  Confirm & Submit. Remarks are enabled once a reason is picked; a reason needs a remark and vice versa.
- Header cells use `#ffead7` / `#5b261c`, 10-11px.

##### Component reuse
| Part | Component | Status | Notes |
|---|---|---|---|
| All three dialogs | `CuwSectionDialogs` (`apps/retail/src/modules/cuw`) | **reuse as is** | Wraps `ClaimAudit`, `SpecialRemarks` and `UwGuidelines` (`@insurance-poc/common`), as in `CuwUser`. Pass `sections`, `open`, `onClose`, `notify`, `validationKey`. No Grievance History needed (no button opens it). |
| Claim Audit rows after a click | `handleClaimAuditClick` (`CuwUser`) | reuse | Loads the claim-audit list API and passes it as `claimAuditOverride`, as the SDT row spec says. Unchanged. |

##### Data / API
| UI | Source | Notes |
|---|---|---|
| Claim Audit table | `sections.claimAudit` | Mock (`suw-reinstatement-drs.json`): 1 row, same values as the prototype. |
| Special Remarks table | `sections.specialRemarks` | Mock: 2 rows, same values as the prototype. |
| UW Guidelines table | `sections.uwGuidelines.reasons` + `justificationChoices` | Mock: 7 `reasons` rows. The mapper (`mapUwGuidelinesSection`) reads `reasons`, so these show. |
| Counts on the SDT buttons | `sdtRow.claimAuditCount`, `uwGuidelinesCount`, `specialRemarksCount` | Counted from these rows (1, 7, 2). |

No new endpoint or field.

##### Behaviour & interactions
As in `CuwSectionDialogs`. Claim Audit and Special Remarks open as tables with a **Validate** action per row
(editable variant); UW Guidelines opens editable with Back and Confirm & Submit. The choices (justification
reasons) come from the API, not the prototype's hard-coded list.

##### Accessibility notes
As in the shared components; dialogs have a title and a close control.

##### Gaps between the shared code and the prototype (accepted, not changed)
| # | Prototype | Shared code today | Effect |
|---|---|---|---|
| g1 | Claim Audit and Special Remarks tables are plain, with no action column | Editable variant adds a **Validate** column (Claim Audit first, Special Remarks last) | Accepted as CUW. |
| g2 | Pagination does not exist | `ClaimAudit` and `SpecialRemarks` page at 5 rows | Accepted. |
| g3 | UW Guidelines justification list is hard-coded | List from `justificationChoices` (API) | Accepted, API-driven. |
| g4 | UW Guidelines Back closes the dialog; Submit redirects to the landing page | `CuwSectionDialogs` Confirm & Submit saves the guidelines and shows `Guidelines updated successfully` (the decision submit is in `CuwUwPanel`, `dialog-uw-decision`) | Accepted as CUW. |
| g5 | System Action text is maroon bold (`#8d232a`) | Plain text | Accepted. |
| g6 | Table borders / header colours as the prototype CSS | Shared `CustomTable` and inline styles | Accepted. |


#### Section: `dialog-applicant-profile` (Applicant Profile dialog: member tabs + detail tabs)

##### Purpose
Opens from the Quick Links item **Applicant Profile** (`quick-links`). Titleless dialog with a member selector
(life assured 1, 2, ...) and a row of detail tabs. Read-only.

##### Prototype
`drs-screen-prototype.html` lines 3052-3228 (data, tabs by role, renderers, open/click handlers), CSS 1813-2292
(`.applicant-profile-dialog ...`).

##### What the prototype shows
- Member row: round profile image button (initial of the member when there is no photo) + member tabs
  (`Lifeassured1`, `Lifeassured2`, ...); selecting a member resets to the first detail tab.
- Detail tabs come from a map keyed on **role type**. The prototype default (and the CUW role) is **8 tabs**:
  Image Details, Personal & KYC, Contact & Address, Nominee, Generic, Product Details, eIA, Payment & Payout.
  Other roles get Financial & Profession and Medical & Lifestyle too. The map has **no Reinstatement role**.
- Tab content:
  - **Image Details**: table Image Type, Document, Face Match Score, Image Quality, Remarks (one or more rows).
  - **Personal & KYC**: 15 personal fields and 13 KYC fields in 8-column grids; PRAN, PAN and Identity Proof
    numbers are masked to the last four characters.
  - **Contact & Address**: cards Communication Address, Permanent Address, Contact Details; values over 30
    characters are cut with a `Show more` / `Show less` toggle.
  - **Nominee**: Nominee Details table (Name, DOB, Gender, Relationship, Share %) and Appointee Details table;
    `No nominees have been selected` / `No appointees have been selected` when empty.
  - **Generic**: 9 fields (Existing Policy Number, Client ID, Self Proposed, Type of Proposer, Relationship with
    Life Assured, Type of Proposal, OID App form, OID IIB, Previous policy).
  - **Product Details**: 8 fields. **eIA**: 4 fields. **Payment & Payout**: cards Payment Details, Payout Details.
- Footer **View Medicals** / **View Financials** buttons appear only for roles not in the hide list; the CUW role
  hides them.
- `-` shown for empty values.

##### Component reuse
| Part | Component | Status | Notes |
|---|---|---|---|
| Dialog, member tabs, detail tabs, tab content | `ApplicantProfile` (`@insurance-poc/common/applicant-profile`, `apps/common/src/components/Quick Links/ApplicantProfile.tsx`) wrapping `LifeAssured` | **reuse as is** | Same call as `CuwUser`: `applicants`, `memberTabs`, `variant="guw"`, `open`, `onClose`. |
| Tab set | `LifeAssured` `variant="guw"` (`GUW_PROFILE_TABS`) | reuse | Image Details, Personal & KYC, Contact & Address, Nominee, Generic, Product Details, eIA, Payment & Payout, which is the same 8 tabs and order as the prototype's default. |
| View Medicals / Financials | `onViewMedical`, `onViewFinancial` | **not passed** | Same as the prototype's CUW role (hidden). Out of scope (as `risk-cards`). |

##### Data / API
| UI | Source | Notes |
|---|---|---|
| All tabs and member tabs | `record.quickLinks.applicantProfile` | Mapped by `mapMembersQuickLinks` (`@insurance-poc/common`) from each `membersDetails[].subSections` entry named `applicantProfile` (`image_details`, `personal_kyc`, `contact_and_address`, `nominee`, `generic`, `product_details`, `eia`, `payment_and_payout`). |
| Mock data | `suw-reinstatement-drs.json` | `membersDetails[0].subSections[applicantProfile]` added (`ap-1`), in the API shape the CUW mock uses (`image_details`, `personal_kyc.groups`, `contact_and_address`, `nominee`, `generic`, `product_details`, `eia`, `payment_and_payout`) with the prototype's values. One member (`lifeassured1`); `product_details.rows` is empty, as the prototype shows `-`. |

No new endpoint.

##### Behaviour & interactions
- Open from Quick Links; closes the Quick Links panel. Member and detail tabs switch content in place.
- As in `ApplicantProfile` / `LifeAssured`; the prototype and the shared dialog agree on the flow.

##### Accessibility notes
As in the shared components; the prototype tab rails use `role="tablist"` with `aria-selected`.

##### Gaps between the shared dialog and the prototype (accepted unless listed in Open questions)
| # | Prototype | Shared dialog today | Effect |
|---|---|---|---|
| g1 | Round profile image / initial next to the member tabs | `hideProfileImage` is set, so no image | Accepted as CUW. |
| g2 | Tab set chosen by role type | `variant="guw"` fixed (8 tabs) | Same tabs as the prototype default; kept for Reinstatement (`ap-2`). |
| g3 | PRAN, PAN and Identity Proof numbers masked to the last four characters | Masked by the Retail mapper (`MASKED_KYC_LABELS` and `maskValue` in `lifeAssuredData.ts`) | Same behaviour (`ap-3`). |
| g4 | Values over 30 characters cut with Show more / Show less | `Fields.tsx` has Show more / Show less | Same behaviour; the length limit is not checked here. |
| g7 | Product Details shows 8 fields (Top Advisor Flag, Partner Type, Benefit Option, Policy Term, Premium Paying Term, Proposer Type, Annual Premium, Sum Assured to Premium Ratio) | Mapper shows 4 fields from `product_details` (Product Code, Product Type, Fund Source, Partner Type) | Accepted as CUW; the fields come from the API. |
| g8 | Two members (`lifeassured1`, `lifeassured2`) | Mock has one member; the dialog shows one entry per `membersDetails[]` member | Accepted; more members come from the API. |
| g5 | Titleless dialog | `CustomDialog` with a title area | Accepted as CUW. |
| g6 | Mock data in the prototype | Mock now has `applicantProfile` | Done (`ap-1`). |


#### Section: `dialog-raise-grievance` (Raise Grievance dialog + Confirm Raise Grievance dialog)

##### Purpose
Opens from the Quick Links item **Raise Grievance** (`quick-links`). Lists the application's **Medical
Requirements**; the underwriter ticks rows, enters a mandatory remark for each, and raises a grievance.

##### Prototype
`drs-screen-prototype.html` lines 2634-2667 (state, table, validation, confirmation, handlers), CSS 1233-1258
(`.grievance-*`), opened from Quick Links at line 3244.

##### What the prototype shows
- Title **Raise Grievance**. A card headed **Medical Requirements** (orange `#e45f14` strip, white 12px bold).
- Table columns: a select-all checkbox, **FUP Code**, **Profile**, **Remarks By User \***. Remarks input:
  placeholder `Enter remarks...`, max 1000 characters; helper `Remarks are mandatory.` and a red border for a
  ticked row with no remark.
- Rows are the requirements whose category is `medical` or `medicals` (case-insensitive). With none, one row
  `No data available` and the **Raise Grievance** button is disabled.
- Button **Raise Grievance** (pill, min-width 180px, centred). Validation text under the table (`#d32f2f`, 12px):
  `Please select at least one requirement.` / `Remarks By User is mandatory for every selected requirement.`
- Valid: a second, narrow dialog **Confirm Raise Grievance**, text `Do you want to raise a grievance for the
  selected requirement(s)?`, buttons **Cancel** (back to the table, selection kept) and **Yes, Raise Grievance**.
  Confirming clears the selection, closes the dialog and toasts `Grievance raised successfully.`
- No API call in the prototype.

##### Component reuse
| Part | Component | Status | Notes |
|---|---|---|---|
| Dialog, table, validation, save | `CuwRaiseGrievanceDialog` (`apps/retail/src/modules/cuw`) | **reuse as is** | Same props as `CuwUser`: `open`, `onClose`, `data={record.quickLinks.raiseGrievance}`, `context` (applicationNo, partyId, lifeNumber, transactionId), `requirements={record.requirements}`, `notify`. |
| Title and column headers | `subSections[raiseGrievance]` | optional | Falls back to `Raise Grievance`, `FUP Code`, `Profile`, `Remarks By User` when the mock has none. |

##### Data / API
| UI | Source | Notes |
|---|---|---|
| Rows | `record.requirements` (Medicals) **and** the MMT grievance fetch API | The shared dialog shows the fetch API's `openGrievances` rows first, then adds Medicals requirements not already in them (`knownKeys`). In mock mode the fetch returns `apps/retail/src/modules/drs/mock/mmt-grievance-fetch.json` (one open row, `ECG` / `UW`). |
| Save | `useSaveRetailMmtGrievancesMutation` -> `mmtGrievanceUrls.save` | Sends `{ fupCode, profile, userRemarks }` per selected row. In mock mode it returns `Grievances saved successfully.`. |

No new endpoint is introduced by this section. Reinstatement uses the same MMT grievance fetch and save APIs
as CUW (`gr-3` resolved).

##### Behaviour & interactions
As in `CuwRaiseGrievanceDialog`: fetches on open, select all, per-row remark with the mandatory check, save,
then close and toast `Grievance raised successfully.`.

##### Accessibility notes
Checkboxes carry `aria-label`s (`Select all requirements`, `Select requirement <fupCode>`); the validation
message has `role="alert"`.

##### Gaps between the shared dialog and the prototype
| # | Prototype | `CuwRaiseGrievanceDialog` today | Effect |
|---|---|---|---|
| g1 | Rows = Medical requirements only; category `medical` or `medicals` | Matches category `medicals` only; the Reinstatement mock requirement is `Medical`, so it would not be listed | Accepted as CUW; the API category value decides (`gr-1`). |
| g2 | No fetch; rows are only the requirements | Also lists `openGrievances` from the MMT fetch API | Accepted as CUW (`gr-3`). |
| g3 | Second dialog `Confirm Raise Grievance` (Cancel / Yes, Raise Grievance) before raising | Raises directly after validation | Accepted as CUW (`gr-2`). |
| g4 | `No data available` row when empty | Empty table; button disabled | Minor; accepted. |
| g5 | Card headed `Medical Requirements` with an orange strip | No card heading (title comes from `data.section`, not shown) | Accepted as CUW. |


#### Section: `pdr-page` (PDR Section page, Personal Health Declaration)

> Reached from the Quick Links item **PDR Section** (`quick-links`), which is shown and enabled for Reinstatement
> only. This is a separate page, not a dialog. Spec only; nothing is built.

##### Purpose
A form where the underwriter records the Life Assured's Personal Health Declaration for the reinstatement.
Title **PDR Section**, subtitle `Personal Health Declaration - Please provide the following information`.

##### Prototype
`pdr-section.html` (own file, 131 lines): header 58-63, title 65, meta strip 66, card and questions 67-121,
actions 122.

##### What the prototype shows
- Standard header with back button (`Back to Inbox`), logo, date and session time, user menu.
- Meta strip: Application No., Policy No., Life Assured, Declaration Date (hard-coded sample values).
- Card **Personal Health Declaration**, hint `Answer all questions for the Life Assured. Provide details wherever the response is Yes.` Nine numbered questions:
  1. Height (cms) and Weight (kgs) inputs.
  2. Good health? Yes / No, plus a details textarea.
  3. Health Questions: a) to g), with f) holding 13 sub-items (i) to (xiii); each a Yes / No radio.
  4. Investigated / charged / convicted? Yes / No, plus a details textarea.
  5. Female-only questions: a), b) i and ii (weeks input), c) i to iii; Yes / No radios.
  6. Details for Yes answers to Questions 3 and 5: six inputs (nature of ailment / test, date, treatment /
     findings, doctor / hospital, leave period and dates, reason for leave).
  7. Substance table: Tobacco, Alcohol, Any Narcotic; Yes / No checkboxes, consumed as, quantity per day, years.
  8. Changed occupation, residence or avocation? Yes / No, plus a details textarea.
  9. Other proposal / revival applications: three-row table (policy or proposal no., company, year, medical
     policy Yes / No, annual premium, basic sum assured, basic plan decision, rider decision, in force / lapsed).
- Actions: **Cancel** (back) and **Save PDR**. The prototype has no handler for Save PDR and no validation.

##### Component reuse
No existing component covers this form, so it is a retail-only page: `apps/retail/src/modules/reinstatement/ReinstatementPdrPage.tsx`
(mapper `pdr.mapper.ts`, types `pdr.types.ts`). It uses `CustomBox`, `CustomTypography`, `CustomButton`,
`CustomCheckbox`, `CustomLoader` and `CustomSnackbar`. `CustomTextField` (40 px, rounded) and `CustomRadioGroup`
(label-only, no bordered chips) do not render the prototype's compact fields and Yes / No chips, so the inputs,
textareas and radios are `Box component="input|textarea"` styled with the prototype's `sx` values (the same
approach as `RiskDetails`). Header, back button follow `00-shared-layout.md`; the header back returns to the DRS.

##### Data / API
**Read (`pdr-1`, resolved by the user):** PDR details come in the **DRS API** response for the Reinstatement
roleType (`RETAIL_REINSTATEMENT_TASK`), not from a separate API. They are a `subSections` entry named
`pdrDetails` in `mock/drs/suw-reinstatement-drs.json` (the mock was written from the prototype):

| Key under `pdrDetails.value` | Content |
|---|---|
| `title`, `subtitle` | `PDR Section`, `Personal Health Declaration - Please provide the following information` |
| `meta` | Four label / value pairs: Application No., Policy No., Life Assured, Declaration Date (application no. and Life Assured match the banner mock) |
| `declaration` | Card `title` (`Personal Health Declaration`) and `hint` |
| `question_table.questions` | **Same shape as `question_table` in `mock/medical/medical-data-fetch.json` (Tele-MER)**: `id`, `parentId`, `parentOption`, `questionDesc`, `questionDetails`, `questionGroup`, `mandatory`, `questionType` (`SINGLESELECT`, `TEXT`, `NUMBER`), `answerType` (`key`, `label`, `subQuestionIds`, `remarkMandatory`), `dropdownOptions`, `section` (`PDR`), `response`, `remarks`, `responseId`. 43 rows covering prototype questions 1-6 and 8; headings (3, 5, 6, 3.6, 5.4, 1) have `questionType: null` |
| `habit_and_addictions` | Question 7 table, same shape as the Medical `habit_and_addictions` (`habit`, `habitId`, `indicator`, `quantity`, `year`) plus `columns`, `consumedAs` and `consumedAsHint` |
| `other_proposals` | Question 9 table: `columns` (key / label) and three empty `rows` |

All answers (`response`, `remarks`, table cells) are `null` in the mock, as the prototype starts blank.
`mandatory` is `true` on the questions the mock marks as required (1.1, 1.2, 2, 3.1-3.5, 3.6.1-3.6.13, 3.7, 4, 8),
`answerType[].remarkMandatory` is `true` for 2 = No, 4 = Yes, 8 = Yes, and each Yes / No row has a `remarksHint`
(the prototype textarea placeholder). These values imitate the question master; the real API supplies them.

**Write (`pdr-2`):** Save PDR is an API call. The URL is **not given**, so it is read from
`VITE_RETAIL_PDR_SAVE_API` (`retailBusinessUrls.pdrSave`; empty in `.env.example`). The mutation
`useSaveRetailPdrMutation` (`drsApi.ts`) POSTs `PdrSaveRequest` and, in mock mode, returns the `response.message` of
`mock/drs/suw-reinstatement-pdr-save.json`. **Both the request body and the response are placeholders modelled on
the Medical save** (`applicationNumber`, `partyId`, `createdBy`, `roleType`, `sections.pdr.question_table.questions[]`
with `id`, `parentId`, `section`, `responseId`, `response`, `remarks`; plus `habit_and_addictions.value[]` and
`other_proposals.rows[]`; response `{ response_code, error, message, data }`). They are to be replaced when the real
contract is known.

##### Behaviour & interactions
- Loads through `fetchCuwDrs` (`pdr` = `mapPdrDetails(subSections)`); no `pdrDetails` => "PDR details not found.".
- Children appear by the Tele-MER rule (`parentOption`, a Yes answer, or the selected option's `subQuestionIds`);
  a hidden question's answer is cleared in the save payload.
- Cancel goes back (`navigate(-1)`).
- **Save PDR** validates, then calls the API. Mandatory is **not hard-coded**: it comes from each question's
  `mandatory` and `answerType[].remarkMandatory`. A missing answer shows `This field is required`, missing remarks show
  `Remarks are required`, and the snackbar says `Please fill the mandatory fields.` (the text is not in the prototype;
  see `pdr-3`). Success shows the API `message`; failure shows the API error.
- Questions 7 and 9 have no mandatory source in the API shape, so they are never required.

##### Accessibility notes
The prototype radios and checkboxes are grouped by `name` and the table inputs carry `aria-label`s (for example
`Tobacco Yes`); keep these.

---

## Open questions

- `prereq` — **Resolved:** roleType `RETAIL_REINSTATEMENT_TASK` / `GROUP_REINSTATEMENT_TASK`; screenType
  `RETAIL_REINSTATEMENT` / `GROUP_REINSTATEMENT`. Backend must confirm the real screenType values later.
- `banner-1` — **Resolved by the mock:** ids 0-3 as in the table above (the user asked for the mock to
  be prepared from the Reinstatement prototype; the existing options are left unchanged).
- `banner-2` — **Resolved:** the row label comes from the API. Row id 3 carries
  `"label": "Sum at Risk"` in the mock (user decision; the prototype text says "Eligibility Parameters", renamed);
  `rowDetailsToBannerRows` already prefers `row.label`
  over `rowLabels`, so `CUW_BANNER_OPTIONS` is unchanged. Only code change: `mapRowDetails` in
  `drsService.ts` now keeps `label`. Rows without a `label` (all other CUW mocks) still fall back to
  "Riders" / "Sum at Risk".
- `banner-3` — **Resolved:** the malformed `<Product Name &amp; product code -` tag in the prototype is an
  HTML typo. It is the text "Product Name & product code -" (confirmed by the user).
- `risk-1` — **Resolved (accepted as is):** same parameters as the API, so the mock is filled and the
  common `RiskCards` / `mapCard` are not changed (gaps g1, g2). Empty dialog values show blank, and the
  Risk Parameters dialog title is "Risk Parameters Details".
- `risk-2` — **Resolved (accepted as is):** remarks stay in the dialog grid (gap g3); no change to `mapCard`.
- `risk-3` — **Resolved:** the Reinstatement View Financial / View Medical pages are the same as CUW. Reuse
  the existing `/drs/financial` and `/drs/medical` routes (`Financial` / `Medical` common modules); they are
  out of scope for this screen.
- `bre-0` — **Resolved (user):** section #10 `dialog-bre-detail` stays merged into `bre-card` (same BRE data,
  opened by "View Detail" and "+N").
- `bre-1` — **Resolved for now (user decision):** the Reinstatement retrigger is a separate mutation with its
  own env var and a mock response (see Data / API). **Still pending from the backend:** real endpoint, request
  body, response shape and how it maps to the Final column, bar decision and `reTriggerCount`. Replace the
  placeholder mock and the call in `retriggerReinstatementBre` when known.
- `bre-2` (gap g1) — **Resolved (user):** the Final codes are API data, so the card shows whatever the API
  returns. The prototype's `NYC`-only box is just sample data. No code change; the mock may hold any value.
- `bre-3` (gap g2) — **Resolved (user):** accept the shared formatting. The detail dialog Timestamp shows
  `14 Aug 2026, 11:08:00 am` (existing `formatBreTimestamp`, same as CUW) instead of the prototype's raw
  `14/08/2026, 1108hrs`. No code change.
- `sdt-1` — **Resolved (user):** Request History opens a new page that takes its **structure from the
  Open Tasks quick-link page** (`OpenTasks` from `@insurance-poc/common/open-tasks`), built as
  `ReinstatementRequestHistoryPage` at route `/request-history`. Data comes **in the DRS** as the
  `requestHistory` sub-section (same `columns` / `rows` shape as `openOtherTasks`; mock has 3 rows in
  `mock/drs/suw-reinstatement-drs.json`). The button count `(n)` is the row count. Columns stay the Open Tasks
  ones; the mock mirrors the `openOtherTasks` row keys. Real API field names are still to be confirmed.
- `sdt-2` — **Resolved (user):** Request History is the **first** button, label `Request History (n)`. Order:
  Request History, Claim Audit, UW Guidelines, Special Remarks.
- `sdt-3` — **Resolved (user):** the label is `Special Remarks (n)` with a count, like CUW (not the
  prototype's bare `Special Remarks`). Count is `sdtRow.specialRemarksCount` (mock: 2).
- `sdt-4` — **Resolved (user):** new `ReinstatementSdtRow` in `apps/retail` matching the prototype;
  `CuwSdtRow` stays unchanged.
- `uw-1` — **Resolved (user):** reuse `CuwUwPanel` with `summaryFields` (Financial Decision, Medical Decision)
  and accept its look, action buttons (Raise Referral, Hold, Counter Sign) and Submit. No new panel component.
  The Case UW Decision dialog (#7) is then `CuwUwPanel`'s own dialog; confirm its scope when #7 is specified.
- `uw-2` — **Resolved (user):** keep the master options (`misc / CUW_TERM_DESC`) as CUW does. The mock
  `caseUwDecision.choices` stay unused and the options are API/master data.
- `ql-1` — **Resolved (user):** PDR Section is in the Quick Links list for **SUW Reinstatement only** (not CUW or
  any other screen). Its page is described by the prototype `pdr-section.html` (title "PDR Section", subtitle
  "Personal Health Declaration - Please provide the following information"; numbered questions with Yes/No
  and detail tables). It is its own screen, so it gets its own spec and section map later; this section only
  adds the list item. Until that page and its route exist, the item shows the standard "Navigating to PDR
  Section" notice (same as other unbuilt links in `buildQuickLinkItems`).
- `ql-2` — **Resolved (user):** keep the shared look (orange FAB), same as CUW. No `fabSx` override.
- `rq-1` — **Resolved (user):** keep as CUW. No required-field check on Save, so the prototype's `Please fill required fields: ...` message is not built. `RequirementMgmt` and the save handler stay as they are.
- `ap-1` — **Resolved (user):** the data is API-supplied, so the screen reads it as the API sends it; a mock `applicantProfile` sub-section was added to `mock/drs/suw-reinstatement-drs.json` in that shape, using the prototype's values.
- `ap-2` — **Resolved (user):** keep the 8 tabs, as in CUW and the prototype default (`variant="guw"`): Image Details, Personal & KYC, Contact & Address, Nominee, Generic, Product Details, eIA, Payment & Payout. No Financial & Profession or Medical & Lifestyle tab.
- `ap-3` — **Resolved (no change needed):** the Retail mapper already masks PRAN, PAN and Identity Proof numbers to the last four characters (`lifeAssuredData.ts`), as the prototype does.
- `gr-1` — **Resolved (user):** accept as CUW. The API category value decides which requirements are listed; the mock stays as is (requirement 12069 has category `Medical`, so the shared dialog, which matches `medicals`, does not list it).
- `gr-2` — **Resolved (user):** accept as CUW. Raise directly after validation; no `Confirm Raise Grievance` step.
- `gr-3` — **Resolved (user):** Reinstatement uses the same MMT grievance fetch and save APIs as CUW (`useSaveRetailMmtGrievancesMutation` -> `mmtGrievanceUrls.save`; fetch inside `CuwRaiseGrievanceDialog`).
- `pdr-1` — **Resolved (user):** PDR data is part of the DRS API for the Reinstatement roleType. Mock added as `subSections[name=pdrDetails]` in `suw-reinstatement-drs.json`, in the prototype's structure; the questionnaire follows the Medical `question_table` (Tele-MER) shape. Not yet read by `drsService.ts` / `drsApi.ts` (no mapper), and the question rows for 7 (habits) and 9 (other proposals) are separate keys because they are tables, not Yes/No questions.
- `pdr-2` — **Built on a placeholder (user: create a mock imitating the API):** Save PDR is an API call. The page route is `/pdr-section` (opened from the quick link through `onDialogItemClick`, header back returns to the DRS). **Still open:** the real save endpoint (URL, operation id) and the real request / response body. `VITE_RETAIL_PDR_SAVE_API` is empty and the body is a Medical-save-shaped placeholder (see Data / API).
- `pdr-3` — **Partly resolved (user):** mandatory questions come from the API (a super master for the questionnaire), via each question's `mandatory` and `answerType[].remarkMandatory`; nothing is hard-coded in the page. The mock now sends `mandatory` / `remarkMandatory` for the required rows. **Still open:** the final success and error message text (the page shows the API `message`), and whether Save PDR blocks the decision submit.
- `pdr-4` — **Resolved (user):** Personal Health Declaration is right. The earlier "Policy Data Review" wording is wrong and stays removed.




Status: Draft

