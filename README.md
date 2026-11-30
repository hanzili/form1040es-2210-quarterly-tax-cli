# form1040es-2210-quarterly-tax-cli

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen.svg)](https://nodejs.org)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-success.svg)](#quick-usage)
[![Tests](https://img.shields.io/badge/tests-28%20passing-brightgreen.svg)](#running-tests)

A zero-dependency, 100% offline Node.js CLI & ESM library (`form1040es`) for freelancers, 1099 contractors, equity-compensated employees (RSU/ISO), K-1 partners, and tax preparers computing **2026 IRS Form 1040-ES Quarterly Estimated Tax Safe Harbors**, **2026 P.L. 119-21 `$40,000` SALT Cap Phase-Downs**, **IRS Form 2210 Schedule AI (4-Period Annualized Income Installment)**, **IRC §6654(g)(1) December W-2 / IRA Retroactive Withholding Catch-Up**, **50-State + DC Safe Harbor & California `30%/40%/0%/30%` / `$1M` AGI Trap checks**, and **RFC 5545 `.ics` Deadline Calendars** — with **zero tax returns, W-2s, or income numbers ever leaving your machine**:

1. **2026 Federal Tax, P.L. 119-21 SALT & IRC §6654 Safe Harbor Proof (`calc`):** Computes integer-cent **2026 Federal income tax** (exact 2026 ordinary brackets + `0% / 15% / 20%` LTCG stacking, standard deduction `$16,100` S / `$32,200` MFJ / `$24,150` HOH / `$16,100` MFS, **2026 P.L. 119-21 `$40,000` SALT cap** with `30%` MAGI phase-down above `$500,000` to `$10,000` floor, Schedule SE `92.35%` net earnings + `$184,500` OASDI cap coordinated with W-2 + `50%` SE deduction, Form 8960 `3.8%` NIIT, Form 8959 `0.9%` Additional Medicare Tax, and optional Form 6251 ISO AMT), proves the lowest **IRC §6654 Safe Harbor** (`100%/110%` Prior-Year vs. `90%` Current-Year vs. `<$1,000` De Minimis), and checks all **50 states + DC** including California's **`30%/40%/0%/30%`** split and **`$1,000,000` (`$500K` MFS) AGI Trap** (`--json`, `--csv`, `--ics`, `--fail-on-penalty`, `--fail-on-ca-trap`).
2. **IRS Form 2210 Schedule AI Annualized Income Engine (`schedule-ai`):** Models the 4 official IRS annualization periods (`Jan–Mar ×4.0 / 22.5%`, `Jan–May ×2.4 / 45.0%`, `Jan–Aug ×1.5 / 67.5%`, `Jan–Dec ×1.0 / 90.0%`), computes **Lines 20–27** with exact conservation to Required Annual Payment, and compares the **Regular Equal-Installment** vs. **Schedule AI** daily penalty ledgers.
3. **IRC §6654(g)(1) December W-2 / IRA Retroactive Withholding Catch-Up Simulator (`catchup`):** Compares paying a Q4 shortfall via a **Jan 15, 2027 Form 1040-ES voucher** (credited Q4 only) versus shifting that amount into **December 2026 W-2 or IRA withholding** (treated as paid `25%` per quarter retroactively across Q1–Q4!).
4. **Synthetic Starter Scenarios (`sample`):** Emits ready-to-edit 100% synthetic 2026 JSON workbooks (`lumpy-q4` Q4 RSU/1099 surge or `--ca-1m` California `$1.15M` AGI trap).

> **Prefer an interactive browser-local 2026 Form 1040-ES & Form 2210 workbench with live Schedule AI sliders, December W-2 Catch-Up charts, 50-state safe harbor lookup, CPA Excel (`.xlsx`) workpapers, and PDF packets (100% client-side, zero tax data uploaded)?** Use **[QuarterlyTaxSheet (`https://quarterlytax.hanzilla.co`)](https://quarterlytax.hanzilla.co)** — part of the local-first finance & tax toolkit at **[Hanzilla Tools (`https://tools.hanzilla.co`)](https://tools.hanzilla.co)**.

## Quick Usage

Requires Node.js `>= 18.0.0` (zero runtime dependencies — no `npm install` needed).

```bash
# 1. Full 2026 Federal tax breakdown, IRC §6654 Safe Harbor Proof & State/CA trap check
node bin/cli.mjs calc samples/lumpy-q4-2026.json
node bin/cli.mjs calc samples/lumpy-q4-2026.json --json
node bin/cli.mjs calc samples/lumpy-q4-2026.json --csv -o out/quarterly-tax-2026.csv
node bin/cli.mjs calc samples/lumpy-q4-2026.json --ics -o out/2026-1040es-deadlines.ics

# 2. Form 2210 Schedule AI (×4.0 / ×2.4 / ×1.5 / ×1.0, Lines 20–27) vs. Regular Penalty Ledger
node bin/cli.mjs schedule-ai samples/lumpy-q4-2026.json
node bin/cli.mjs schedule-ai samples/lumpy-q4-2026.json --csv -o out/form2210-schedule-ai.csv

# 3. IRC §6654(g)(1) December W-2 / IRA Retroactive Withholding Catch-Up Simulator
node bin/cli.mjs catchup samples/lumpy-q4-2026.json
node bin/cli.mjs catchup samples/lumpy-q4-2026.json --extra-withholding 49467 --json

# 4. Emit starter synthetic JSON scenarios or test California's $1M AGI Trap guardrail
node bin/cli.mjs sample -o out/my-2026-scenario.json
node bin/cli.mjs sample --ca-1m -o out/ca-1m-trap.json
node bin/cli.mjs calc samples/california-1m-trap-2026.json --fail-on-ca-trap
```

All commands accept either unified workspace JSON files (`{ inputs, periods }`, like `samples/lumpy-q4-2026.json`) or flat JSON files using either integer-cent keys (`*Cents`) or dollar keys (e.g., `w2Wages`, `seNetIncome`, `priorYearAgi`, `w2AndIraWithholding`). Pass `-` to read JSON from `stdin` (e.g., `node bin/cli.mjs sample | node bin/cli.mjs calc -`).

### Verifiable Example Output (`calc`, `schedule-ai`, & `catchup`)

Running `node bin/cli.mjs calc samples/lumpy-q4-2026.json`:

```markdown
# 2026 IRS Form 1040-ES Safe Harbor & Form 2210 Quarterly Tax Report

- **Scenario:** Lumpy Q4 RSU + 1099 Surge (MFJ) | **Taxpayer:** Alex & Jordan Mercer | **Tax Year:** 2026
- **Filing Status:** `MFJ` | **State:** `CA` (California) | **IRS Penalty Rate:** 7.0%
- **2026 Total Federal Tax Liability:** **$68,296.75** (Effective: **18.2%** · Marginal Ordinary: **24%**)
- **Winning IRC §6654 Safe Harbor:** **90% Current-Year Tax Safe Harbor** → Required Annual Payment: **$61,467.08**
- **Recommended Q4 Payment (Due Jan 15, 2027):** **$49,467.08** | **Projected Apr 15 Balance Due:** +$56,296.75
- **Action Plan:** Pay $49,467 by Jan 15, 2027 & attach Form 2210 Schedule AI (saves $1,449), OR shift $49,467 into Dec W-2/IRA withholding (saves $2,303).

## 1. 2026 Federal Tax Liability Breakdown (Form 1040 + P.L. 119-21 SALT)

| Line / Component | Amount | Notes |
| --- | ---: | --- |
| Gross Income | $375,000.00 | W-2 $135,000.00 · SE $130,000.00 · Other Ord $0.00 · LTCG $75,000.00 · STCG $35,000.00 |
| Schedule SE Net Earnings (92.35%) | $120,055.00 | OASDI $184,500 cap coordinated with W-2 |
| Schedule SE Tax (OASDI + Medicare) | $9,619.60 | OASDI $6,138.00 + Medicare $3,481.60 |
| Less: 50% SE Tax Deduction | -$4,809.80 | Above-the-line adjustment |
| Adjusted Gross Income (AGI) | **$361,690.20** | After 50% SE & other above-line deductions ($8,500.00) |
| 2026 P.L. 119-21 Effective SALT Cap | $40,000.00 | Allowed SALT: $31,000.00 of $31,000.00 paid |
| Deduction Applied (`itemized`) | $45,000.00 | Standard $32,200.00 vs. Itemized $45,000.00 |
| Taxable Income | $316,690.20 | Ordinary $241,690.20 · LTCG $75,000.00 |
| Ordinary Income Tax (2026 Brackets) | $43,201.65 | Top marginal rate 24% |
| Long-Term Capital Gains / Qual. Div Tax | $11,250.00 | Stacked across 0% / 15% / 20% brackets |
| Form 8960 3.8% NIIT | $4,180.00 | Investment income base: $110,000.00 |
| Form 8959 0.9% Additional Medicare Tax | $45.50 | Combined W-2 + SE net earnings above threshold |
| **Total 2026 Federal Tax Liability** | **$68,296.75** | Effective rate 18.2% |

## 3. Form 2210 Penalty Comparison Summary

| Method | Total Penalty | Penalty Saved vs. Regular |
| --- | ---: | ---: |
| Regular Equal-Installment Method | $2,302.93 | — |
| Form 2210 Schedule AI (Annualized Income) | **$853.82** | **$1,449.11** |
| Jan 15, 2027 Q4 1040-ES Voucher ($49,467) | $1,449.11 | $853.82 |
| Dec 2026 W-2 / IRA Retroactive Catch-Up ($49,467) | **$0.00** | **$2,302.93** |
```

Running `node bin/cli.mjs schedule-ai samples/lumpy-q4-2026.json`:

```markdown
| Period | Date Range | Factor | Cum. % | YTD Gross | Annualized AGI | Annualized Tax | Line 20 Cum. Tax | **Line 27 Required** |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Period 1 (Q1) | Jan 1 – Mar 31, 2026 | ×4.0 | 22.5% | $33,750.00 | $126,500.00 | $9,284.00 | $2,088.90 | **$2,088.90** |
| Period 2 (Q2) | Apr 1 – May 31, 2026 | ×2.4 | 45.0% | $56,250.00 | $126,500.00 | $9,284.00 | $4,177.80 | **$2,088.90** |
| Period 3 (Q3) | Jun 1 – Aug 31, 2026 | ×1.5 | 67.5% | $90,000.00 | $126,500.00 | $9,284.00 | $6,266.70 | **$2,088.90** |
| Period 4 (Q4 Surge) | Sep 1 – Dec 31, 2026 | ×1.0 | 90.0% | $375,000.00 | $361,690.20 | $68,296.75 | $61,467.08 | **$55,200.38** |
```

Running `node bin/cli.mjs catchup samples/lumpy-q4-2026.json`:

```markdown
| Strategy | Q4 / Dec Cash Outlay | Retroactive Q1–Q3 Credit | Form 2210 Penalty | Savings vs. Baseline |
| --- | ---: | --- | ---: | ---: |
| Baseline (Current Payments Only) | $0.00 | None | $2,302.93 | — |
| Pay Jan 15, 2027 Form 1040-ES Voucher | $49,467.08 | None (credited Jan 15 only) | $1,449.11 | $853.82 |
| **Extra Dec 2026 W-2 / IRA Withholding (§6654(g)(1))** | **$49,467.08** | **25%/qtr ($12,366.77/qtr)** | **$0.00** | **$2,302.93** |
```

## Programmatic Library API

```js
import fs from 'node:fs';
import {
  buildEstimatedTaxIcs,
  normalizeScenarioJson,
  runQuarterlyTaxEngine,
} from './src/index.mjs';

const raw = JSON.parse(fs.readFileSync('samples/lumpy-q4-2026.json', 'utf8'));
const { inputs, periods } = normalizeScenarioJson(raw);
const report = runQuarterlyTaxEngine(inputs, periods);

console.log({
  totalFederalTaxCents: report.tax.totalFederalTaxCents,                    // 6829675 ($68,296.75)
  requiredAnnualPaymentCents: report.safeHarbor.requiredAnnualPaymentCents, // 6146708 ($61,467.08)
  recommendedQ4VoucherCents: report.recommendedQ4VoucherCents,              // 4946708 ($49,467.08)
  scheduleAiPenaltySavedCents: report.scheduleAiPenaltySavedCents,          // 144911  ($1,449.11)
  decW2CatchUpPenaltyCents: report.w2CatchUp.penaltyWithDecW2CatchUpCents,  // 0       ($0.00)
  caMillionDollarTrap: report.stateSafeHarbor.caMillionDollarTrapTriggered, // false
});

const icsText = buildEstimatedTaxIcs(inputs, report);
```

## Important Non-CPA & Non-Tax-Advice Disclaimer

`form1040es-2210-quarterly-tax-cli` is an **offline mathematical estimated-tax modeling and IRS Form 1040-ES / Form 2210 Schedule AI calculation utility** — it is **not** a CPA firm, enrolled agent, tax advisor, legal counsel, or official IRS filing software.

- Estimated tax obligations under **IRC §6654**, **IRS Form 1040-ES**, **IRS Form 2210 & Schedule AI**, **P.L. 119-21 (SALT cap phase-down)**, **Form 8960 (NIIT)**, **Form 8959 (Additional Medicare)**, **Form 6251 (AMT)**, and **50-state / local estimated tax rules** (including California FTB **Form 540-ES** `30%/40%/0%/30%` and **R&TC §19136.3** `$1M` AGI rules) depend on individual facts, quarterly IRS interest-rate changes, prior-year return transcripts, and state-specific conformity.
- Always verify voucher amounts, withholding adjustments, and Form 2210 Schedule AI elections with a licensed CPA or qualified tax professional before remitting payments to the IRS or state tax authorities.
- All records in `samples/lumpy-q4-2026.json` and `samples/california-1m-trap-2026.json` are 100% synthetic fictional test data.

## Running Tests

```bash
npm test
# or
node --test
```

## License

MIT — see [LICENSE](LICENSE).
