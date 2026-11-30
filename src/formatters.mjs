import { formatCents, formatDollarsWhole, formatPct } from './engine.mjs';

function csvEscape(val) {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function centsToDecimal(cents) {
  return (cents / 100).toFixed(2);
}

export function formatCalcMarkdown(inputs, report) {
  const { tax, safeHarbor, standardPenalty, scheduleAiPenalty, w2CatchUp, stateSafeHarbor } = report;

  const lines = [
    `# 2026 IRS Form 1040-ES Safe Harbor & Form 2210 Quarterly Tax Report`,
    '',
    `- **Scenario:** ${inputs.scenarioName} | **Taxpayer:** ${inputs.taxpayerName} | **Tax Year:** ${inputs.taxYear}`,
    `- **Filing Status:** \`${inputs.filingStatus.toUpperCase()}\` | **State:** \`${stateSafeHarbor.stateCode}\` (${stateSafeHarbor.stateName}) | **IRS Penalty Rate:** ${inputs.irsUnderpaymentRatePct.toFixed(1)}%`,
    `- **2026 Total Federal Tax Liability:** **${formatCents(tax.totalFederalTaxCents)}** (Effective: **${formatPct(tax.effectiveFederalRatePct)}** · Marginal Ordinary: **${tax.marginalOrdinaryRatePct}%**)`,
    `- **Winning IRC §6654 Safe Harbor:** **${safeHarbor.winningLabel}** → Required Annual Payment: **${formatCents(safeHarbor.requiredAnnualPaymentCents)}**`,
    `- **Recommended Q4 Payment (Due Jan 15, 2027):** **${formatCents(report.recommendedQ4VoucherCents)}** | **Projected Apr 15 Balance Due:** ${formatCents(safeHarbor.projectedApril15BalanceDueCents, true)}`,
    `- **Action Plan:** ${report.recommendedActionHeadline}`,
    '',
    '## 1. 2026 Federal Tax Liability Breakdown (Form 1040 + P.L. 119-21 SALT)',
    '',
    '| Line / Component | Amount | Notes |',
    '| --- | ---: | --- |',
    `| Gross Income | ${formatCents(tax.grossIncomeCents)} | W-2 ${formatCents(inputs.w2WagesCents)} · SE ${formatCents(inputs.seNetIncomeCents)} · Other Ord ${formatCents(inputs.otherOrdinaryIncomeCents)} · LTCG ${formatCents(inputs.ltcgQualifiedDivCents)} · STCG ${formatCents(inputs.shortTermInvestIncomeCents)} |`,
    `| Schedule SE Net Earnings (92.35%) | ${formatCents(tax.seNetEarningsCents)} | OASDI $184,500 cap coordinated with W-2 |`,
    `| Schedule SE Tax (OASDI + Medicare) | ${formatCents(tax.totalSeTaxCents)} | OASDI ${formatCents(tax.seOasdiTaxCents)} + Medicare ${formatCents(tax.seMedicareTaxCents)} |`,
    `| Less: 50% SE Tax Deduction | ${formatCents(-tax.halfSeDeductionCents)} | Above-the-line adjustment |`,
    `| Adjusted Gross Income (AGI) | **${formatCents(tax.agiCents)}** | After 50% SE & other above-line deductions (${formatCents(inputs.otherAboveLineDeductionsCents)}) |`,
    `| 2026 P.L. 119-21 Effective SALT Cap | ${formatCents(tax.effectiveSaltCapCents)} | Allowed SALT: ${formatCents(tax.allowedSaltCents)} of ${formatCents(inputs.stateLocalTaxesPaidCents)} paid |`,
    `| Deduction Applied (\`${tax.deductionUsed}\`) | ${formatCents(tax.deductionAppliedCents)} | Standard ${formatCents(tax.standardDeductionCents)} vs. Itemized ${formatCents(tax.itemizedDeductionCents)} |`,
    `| Taxable Income | ${formatCents(tax.taxableIncomeCents)} | Ordinary ${formatCents(tax.ordinaryTaxableCents)} · LTCG ${formatCents(tax.ltcgTaxableCents)} |`,
    `| Ordinary Income Tax (2026 Brackets) | ${formatCents(tax.ordinaryIncomeTaxCents)} | Top marginal rate ${tax.marginalOrdinaryRatePct}% |`,
    `| Long-Term Capital Gains / Qual. Div Tax | ${formatCents(tax.ltcgTaxCents)} | Stacked across 0% / 15% / 20% brackets |`,
    `| Form 8960 3.8% NIIT | ${formatCents(tax.niitTaxCents)} | Investment income base: ${formatCents(tax.niitIncomeBaseCents)} |`,
    `| Form 8959 0.9% Additional Medicare Tax | ${formatCents(tax.additionalMedicareTaxCents)} | Combined W-2 + SE net earnings above threshold |`,
    `| Form 6251 Tentative AMT (ISO Spread) | ${formatCents(tax.amtTaxCents)} | ISO bargain spread: ${formatCents(inputs.isoAmtSpreadCents)} |`,
    `| Nonrefundable Tax Credits Applied | ${formatCents(-tax.creditsAppliedCents)} | Reduces regular/AMT income tax |`,
    `| **Total 2026 Federal Tax Liability** | **${formatCents(tax.totalFederalTaxCents)}** | Effective rate ${formatPct(tax.effectiveFederalRatePct)} |`,
    '',
    '## 2. IRC §6654 Safe Harbor Proof',
    '',
    '| Safe Harbor Test | Computed Requirement | Status |',
    '| --- | ---: | --- |',
    `| Prior-Year Safe Harbor (${safeHarbor.priorYearMultiplierPct}% of ${formatCents(inputs.priorYearTotalTaxCents)}) | ${formatCents(safeHarbor.priorYearSafeHarborCents)} | Prior AGI ${formatCents(inputs.priorYearAgiCents)} (${safeHarbor.isHighIncomePriorYear ? '>' : '<='} ${formatDollarsWhole(safeHarbor.priorYearHighIncomeThresholdCents)})${safeHarbor.winningMethod.startsWith('prior_year') ? ' — **WINNER**' : ''} |`,
    `| 90% Current-Year Tax Safe Harbor | ${formatCents(safeHarbor.currentYear90PctCents)} | 90% × ${formatCents(tax.totalFederalTaxCents)}${safeHarbor.winningMethod === 'current_year_90' ? ' — **WINNER**' : ''} |`,
    `| <$1,000 De Minimis Exception (§6654(e)(1)) | ${formatCents(safeHarbor.balanceAfterWithholdingCents)} balance | ${safeHarbor.deMinimisExempt ? '**EXEMPT ($0 Required)**' : 'Not exempt (>= $1,000)'} |`,
    `| **Required Annual Payment** | **${formatCents(safeHarbor.requiredAnnualPaymentCents)}** | Standard Equal Quarterly: ${formatCents(safeHarbor.quarterlyStandardInstallmentCents)}/qtr |`,
    `| Paid Before Q4 (Withholding + Q1–Q3 Est.) | ${formatCents(safeHarbor.totalPaidBeforeQ4Cents)} | W-2/IRA WH ${formatCents(inputs.w2AndIraWithholdingCents)} + Q1–Q3 ${formatCents(inputs.estimatedPaidQ1Cents + inputs.estimatedPaidQ2Cents + inputs.estimatedPaidQ3Cents)} |`,
    `| **Remaining for Safe Harbor (Q4 Due Jan 15, 2027)** | **${formatCents(safeHarbor.remainingForSafeHarborQ4Cents)}** | Safe Harbor Met After Planned Q4: ${safeHarbor.safeHarborMetAfterQ4 ? 'Yes' : 'No'} |`,
    '',
    '## 3. Form 2210 Penalty Comparison Summary',
    '',
    '| Method | Total Penalty | Penalty Saved vs. Regular |',
    '| --- | ---: | ---: |',
    `| Regular Equal-Installment Method | ${formatCents(standardPenalty.totalPenaltyCents)} | — |`,
    `| Form 2210 Schedule AI (Annualized Income) | **${formatCents(scheduleAiPenalty.totalPenaltyCents)}** | **${formatCents(report.scheduleAiPenaltySavedCents)}** |`,
    `| Jan 15, 2027 Q4 1040-ES Voucher (${formatDollarsWhole(w2CatchUp.simulatedExtraWithholdingCents)}) | ${formatCents(w2CatchUp.penaltyWithJan15VoucherCents)} | ${formatCents(Math.max(0, standardPenalty.totalPenaltyCents - w2CatchUp.penaltyWithJan15VoucherCents))} |`,
    `| Dec 2026 W-2 / IRA Retroactive Catch-Up (${formatDollarsWhole(w2CatchUp.simulatedExtraWithholdingCents)}) | **${formatCents(w2CatchUp.penaltyWithDecW2CatchUpCents)}** | **${formatCents(w2CatchUp.penaltySavedByW2CatchUpVsStandardCents)}** |`,
    '',
    `## 4. State Safe Harbor & Trap Check (${stateSafeHarbor.stateCode} — ${stateSafeHarbor.stateName})`,
    '',
    `- **Form:** ${stateSafeHarbor.formNumber} | **Quarterly Split:** \`${stateSafeHarbor.quarterlySplit}\` | **Portal:** ${stateSafeHarbor.portalName}`,
    `- **Prior-Year Rule:** ${stateSafeHarbor.priorYearRule}`,
    `- **Current-Year Safe Harbor:** ${stateSafeHarbor.hasIncomeTax ? `${stateSafeHarbor.currentYearPct}%` : 'N/A'} | **De Minimis:** ${stateSafeHarbor.hasIncomeTax ? `$${stateSafeHarbor.deMinimisDollars}` : 'N/A'} | **Rate Note:** ${stateSafeHarbor.topRateNote}`,
  ];

  if (stateSafeHarbor.stateCode === 'CA') {
    lines.push(
      `- **California 30%/40%/0%/30% Split:** **ACTIVE** (70% due by June 15 vs. 50% federal)`,
      `- **California $1M AGI Trap (${formatDollarsWhole(stateSafeHarbor.caMillionDollarThresholdCents)} threshold):** ${
        stateSafeHarbor.caMillionDollarTrapTriggered
          ? '**TRIGGERED — Prior-Year Safe Harbor DISALLOWED (Must Pay 90% Current Year)**'
          : `Clear (Current AGI ${formatCents(tax.agiCents)} < ${formatDollarsWhole(stateSafeHarbor.caMillionDollarThresholdCents)})`
      }`
    );
  }

  for (const w of stateSafeHarbor.warnings) {
    lines.push(`- **Alert:** ${w}`);
  }

  return lines.join('\n');
}

export function formatScheduleAiMarkdown(inputs, report) {
  const { safeHarbor, scheduleAiColumns, standardPenalty, scheduleAiPenalty } = report;

  const lines = [
    `# IRS Form 2210 Schedule AI — 4-Period Annualized Income Installment Report (2026)`,
    '',
    `- **Scenario:** ${inputs.scenarioName} | **Filing Status:** \`${inputs.filingStatus.toUpperCase()}\` | **Required Annual Payment:** **${formatCents(safeHarbor.requiredAnnualPaymentCents)}**`,
    `- **Schedule AI Line 27 Total:** **${formatCents(report.scheduleAiTotalRequiredCents)}** (Conservation Delta: ${formatCents(report.scheduleAiTotalRequiredCents - safeHarbor.requiredAnnualPaymentCents, true)})`,
    `- **4-Period Gross Income Tie-Out:** ${report.scheduleAiMatchesFullYearIncome ? '**VERIFIED** (Matches full-year gross income)' : `**MISMATCH** (Delta: ${formatCents(report.scheduleAiIncomeDeltaCents, true)})`}`,
    `- **Form 2210 Penalty Comparison:** Regular **${formatCents(standardPenalty.totalPenaltyCents)}** vs. Schedule AI **${formatCents(scheduleAiPenalty.totalPenaltyCents)}** → **Saves ${formatCents(report.scheduleAiPenaltySavedCents)}**`,
    '',
    '## Schedule AI Lines 1–27 Summary (×4.0 / ×2.4 / ×1.5 / ×1.0)',
    '',
    '| Period | Date Range | Factor | Cum. % | YTD Gross | Annualized AGI | Annualized Tax | Line 20 Cum. Tax | Line 21 Prior | Line 22 Ann. Inst. | Line 23 25% Limit | Line 24 Carryover | Line 25 Cap | Line 26 Next Carry | **Line 27 Required** |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ];

  for (const c of scheduleAiColumns) {
    lines.push(
      `| ${c.label} | ${c.dateRange} | ×${c.annualizationFactor.toFixed(1)} | ${c.cumulativeRequiredPct.toFixed(1)}% | ${formatCents(c.ytdGrossIncomeCents)} | ${formatCents(c.annualizedAgiCents)} | ${formatCents(c.annualizedTotalTaxCents)} | ${formatCents(c.line20CumulativeTaxCents)} | ${formatCents(c.line21PriorInstallmentsCents)} | ${formatCents(c.line22AnnualizedInstallmentCents)} | ${formatCents(c.line23QuarterSafeHarborCents)} | ${formatCents(c.line24PriorCarryoverCents)} | ${formatCents(c.line25LimitCents)} | ${formatCents(c.line26NextCarryoverCents)} | **${formatCents(c.line27RequiredInstallmentCents)}** |`
    );
  }

  lines.push(
    '',
    `## Regular Method vs. Schedule AI Daily Penalty Ledger (${inputs.irsUnderpaymentRatePct.toFixed(1)}% IRS Rate)`,
    '',
    '| Quarter | Due Date | Days | Regular Req. | Regular Shortfall | Regular Penalty | Schedule AI Req. | AI Shortfall | Schedule AI Penalty |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |'
  );

  for (let i = 0; i < 4; i++) {
    const std = standardPenalty.rows[i];
    const ai = scheduleAiPenalty.rows[i];
    lines.push(
      `| ${std.label} | ${std.dueDateLabel} | ${std.segmentDays}d | ${formatCents(std.requiredInstallmentCents)} | ${formatCents(std.cumulativeShortfallAtDueDateCents)} | ${formatCents(std.accruedPenaltyCents)} | ${formatCents(ai.requiredInstallmentCents)} | ${formatCents(ai.cumulativeShortfallAtDueDateCents)} | ${formatCents(ai.accruedPenaltyCents)} |`
    );
  }

  lines.push(
    `| **Total** | — | **365d** | **${formatCents(standardPenalty.totalRequiredCents)}** | Max ${formatCents(standardPenalty.maxQuarterShortfallCents)} | **${formatCents(standardPenalty.totalPenaltyCents)}** | **${formatCents(scheduleAiPenalty.totalRequiredCents)}** | Max ${formatCents(scheduleAiPenalty.maxQuarterShortfallCents)} | **${formatCents(scheduleAiPenalty.totalPenaltyCents)}** |`
  );

  return lines.join('\n');
}

export function formatCatchupMarkdown(inputs, report) {
  const { safeHarbor, w2CatchUp, stateSafeHarbor } = report;

  const lines = [
    `# IRC §6654(g)(1) December W-2 / IRA Retroactive Withholding Catch-Up Simulator (2026)`,
    '',
    `- **Scenario:** ${inputs.scenarioName} | **Taxpayer:** ${inputs.taxpayerName} | **IRS Underpayment Rate:** ${inputs.irsUnderpaymentRatePct.toFixed(1)}%`,
    `- **Required Annual Safe Harbor:** **${formatCents(safeHarbor.requiredAnnualPaymentCents)}** | **Paid Before Q4:** ${formatCents(safeHarbor.totalPaidBeforeQ4Cents)}`,
    `- **Recommended Extra Dec Withholding:** **${formatCents(w2CatchUp.recommendedExtraWithholdingCents)}** | **Simulated Catch-Up Amount:** **${formatCents(w2CatchUp.simulatedExtraWithholdingCents)}** (${formatCents(w2CatchUp.perQuarterRetroactiveCreditCents)} credited retroactively to each quarter!)`,
    '',
    '## Strategy Comparison: No Catch-Up vs. Jan 15 Voucher vs. Dec W-2 / IRA Withholding',
    '',
    '| Strategy | Q4 / Dec Cash Outlay | Retroactive Q1–Q3 Credit | Form 2210 Penalty | Savings vs. Baseline |',
    '| --- | ---: | --- | ---: | ---: |',
    `| Baseline (Current Payments Only) | ${formatCents(inputs.estimatedPaidQ4Cents)} | None | ${formatCents(w2CatchUp.penaltyWithoutCatchUpCents)} | — |`,
    `| Pay Jan 15, 2027 Form 1040-ES Voucher | ${formatCents(w2CatchUp.simulatedExtraWithholdingCents)} | None (credited Jan 15 only) | ${formatCents(w2CatchUp.penaltyWithJan15VoucherCents)} | ${formatCents(Math.max(0, w2CatchUp.penaltyWithoutCatchUpCents - w2CatchUp.penaltyWithJan15VoucherCents))} |`,
    `| **Extra Dec 2026 W-2 / IRA Withholding (§6654(g)(1))** | **${formatCents(w2CatchUp.simulatedExtraWithholdingCents)}** | **25%/qtr (${formatCents(w2CatchUp.perQuarterRetroactiveCreditCents)}/qtr)** | **${formatCents(w2CatchUp.penaltyWithDecW2CatchUpCents)}** | **${formatCents(w2CatchUp.penaltySavedByW2CatchUpVsStandardCents)}** |`,
    '',
    `- **Extra Penalty Eliminated vs. Paying a Jan 15, 2027 Voucher:** **${formatCents(w2CatchUp.penaltySavedVsJan15VoucherCents)}**`,
    '',
    '## Quarter-by-Quarter Ledger: Jan 15 Voucher vs. Dec W-2 / IRA Retroactive Catch-Up',
    '',
    '| Quarter | Due Date | Required Inst. | Jan 15 Voucher Shortfall | Jan 15 Penalty | Dec W-2 Catch-Up Credit | Dec W-2 Shortfall | Dec W-2 Penalty |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |',
  ];

  for (let i = 0; i < 4; i++) {
    const v = w2CatchUp.jan15VoucherLedger.rows[i];
    const w = w2CatchUp.decW2CatchUpLedger.rows[i];
    lines.push(
      `| ${v.label} | ${v.dueDateLabel} | ${formatCents(v.requiredInstallmentCents)} | ${formatCents(v.cumulativeShortfallAtDueDateCents)} | ${formatCents(v.accruedPenaltyCents)} | ${formatCents(w.totalCreditCents)} | ${formatCents(w.cumulativeShortfallAtDueDateCents)} | ${formatCents(w.accruedPenaltyCents)} |`
    );
  }

  lines.push(
    '',
    `## State Safe Harbor Note (${stateSafeHarbor.stateCode} — ${stateSafeHarbor.stateName})`,
    '',
    `- **Quarterly Split:** \`${stateSafeHarbor.quarterlySplit}\` | **Form:** ${stateSafeHarbor.formNumber}`
  );
  if (stateSafeHarbor.caMillionDollarTrapTriggered) {
    lines.push(
      `- **CALIFORNIA $1M AGI TRAP ACTIVE:** CA prior-year safe harbor is disallowed — ensure state withholding or FTB 540-ES covers 90% of current-year CA tax on the 30%/40%/0%/30% schedule.`
    );
  }

  return lines.join('\n');
}

export function formatCalcCsv(inputs, report) {
  const { tax, safeHarbor, standardPenalty, scheduleAiPenalty, w2CatchUp, stateSafeHarbor } = report;
  const rows = [
    ['Section', 'Metric', 'AmountDollars', 'Notes'],
    ['Metadata', 'ScenarioName', inputs.scenarioName, inputs.taxpayerName],
    ['Metadata', 'FilingStatus', inputs.filingStatus, `TaxYear=${inputs.taxYear};State=${stateSafeHarbor.stateCode}`],
    ['FederalTax', 'GrossIncome', centsToDecimal(tax.grossIncomeCents), 'All income sources'],
    ['FederalTax', 'SeNetEarnings', centsToDecimal(tax.seNetEarningsCents), '92.35% of SE net income'],
    ['FederalTax', 'TotalSeTax', centsToDecimal(tax.totalSeTaxCents), `OASDI=${centsToDecimal(tax.seOasdiTaxCents)};Medicare=${centsToDecimal(tax.seMedicareTaxCents)}`],
    ['FederalTax', 'HalfSeDeduction', centsToDecimal(tax.halfSeDeductionCents), '50% of SE tax'],
    ['FederalTax', 'AGI', centsToDecimal(tax.agiCents), 'Adjusted Gross Income'],
    ['FederalTax', 'EffectiveSaltCap', centsToDecimal(tax.effectiveSaltCapCents), '2026 P.L. 119-21 SALT cap'],
    ['FederalTax', 'AllowedSalt', centsToDecimal(tax.allowedSaltCents), 'Capped SALT deduction'],
    ['FederalTax', 'DeductionApplied', centsToDecimal(tax.deductionAppliedCents), `Method=${tax.deductionUsed}`],
    ['FederalTax', 'TaxableIncome', centsToDecimal(tax.taxableIncomeCents), `Ordinary=${centsToDecimal(tax.ordinaryTaxableCents)};LTCG=${centsToDecimal(tax.ltcgTaxableCents)}`],
    ['FederalTax', 'OrdinaryIncomeTax', centsToDecimal(tax.ordinaryIncomeTaxCents), `MarginalRate=${tax.marginalOrdinaryRatePct}%`],
    ['FederalTax', 'LtcgTax', centsToDecimal(tax.ltcgTaxCents), '0%/15%/20% stacked'],
    ['FederalTax', 'NiitTax', centsToDecimal(tax.niitTaxCents), '3.8% Form 8960'],
    ['FederalTax', 'AdditionalMedicareTax', centsToDecimal(tax.additionalMedicareTaxCents), '0.9% Form 8959'],
    ['FederalTax', 'AmtTax', centsToDecimal(tax.amtTaxCents), 'Form 6251 ISO spread'],
    ['FederalTax', 'TotalFederalTax', centsToDecimal(tax.totalFederalTaxCents), `EffectiveRate=${tax.effectiveFederalRatePct.toFixed(2)}%`],
    ['SafeHarbor', 'PriorYearSafeHarbor', centsToDecimal(safeHarbor.priorYearSafeHarborCents), `${safeHarbor.priorYearMultiplierPct}% of prior tax`],
    ['SafeHarbor', 'CurrentYear90Pct', centsToDecimal(safeHarbor.currentYear90PctCents), '90% of 2026 total tax'],
    ['SafeHarbor', 'RequiredAnnualPayment', centsToDecimal(safeHarbor.requiredAnnualPaymentCents), safeHarbor.winningMethod],
    ['SafeHarbor', 'RemainingQ4Voucher', centsToDecimal(report.recommendedQ4VoucherCents), 'Due 2027-01-15'],
    ['Penalty', 'RegularMethodPenalty', centsToDecimal(standardPenalty.totalPenaltyCents), `Rate=${inputs.irsUnderpaymentRatePct}%`],
    ['Penalty', 'ScheduleAiPenalty', centsToDecimal(scheduleAiPenalty.totalPenaltyCents), `Saved=${centsToDecimal(report.scheduleAiPenaltySavedCents)}`],
    ['Penalty', 'Jan15VoucherPenalty', centsToDecimal(w2CatchUp.penaltyWithJan15VoucherCents), `Amount=${centsToDecimal(w2CatchUp.simulatedExtraWithholdingCents)}`],
    ['Penalty', 'DecW2CatchUpPenalty', centsToDecimal(w2CatchUp.penaltyWithDecW2CatchUpCents), `SavedVsRegular=${centsToDecimal(w2CatchUp.penaltySavedByW2CatchUpVsStandardCents)}`],
    ['State', 'StateSafeHarbor', stateSafeHarbor.quarterlySplit, `CA1MTrap=${stateSafeHarbor.caMillionDollarTrapTriggered}`],
  ];

  return `${rows.map((r) => r.map(csvEscape).join(',')).join('\n')}\n`;
}

export function formatScheduleAiCsv(report) {
  const header = [
    'PeriodId',
    'Label',
    'DateRange',
    'DueDate',
    'AnnualizationFactor',
    'CumulativeRequiredPct',
    'YtdGrossDollars',
    'AnnualizedAgiDollars',
    'AnnualizedTaxDollars',
    'Line20CumulativeTaxDollars',
    'Line21PriorInstallmentsDollars',
    'Line22AnnualizedInstallmentDollars',
    'Line23QuarterSafeHarborDollars',
    'Line24PriorCarryoverDollars',
    'Line25LimitDollars',
    'Line26NextCarryoverDollars',
    'Line27RequiredInstallmentDollars',
    'RegularPenaltyDollars',
    'ScheduleAiPenaltyDollars',
  ];

  const rows = [header];
  for (let i = 0; i < report.scheduleAiColumns.length; i++) {
    const c = report.scheduleAiColumns[i];
    const stdRow = report.standardPenalty.rows[i];
    const aiRow = report.scheduleAiPenalty.rows[i];
    rows.push([
      c.periodId,
      c.label,
      c.dateRange,
      c.dueDateIso,
      c.annualizationFactor.toFixed(1),
      c.cumulativeRequiredPct.toFixed(1),
      centsToDecimal(c.ytdGrossIncomeCents),
      centsToDecimal(c.annualizedAgiCents),
      centsToDecimal(c.annualizedTotalTaxCents),
      centsToDecimal(c.line20CumulativeTaxCents),
      centsToDecimal(c.line21PriorInstallmentsCents),
      centsToDecimal(c.line22AnnualizedInstallmentCents),
      centsToDecimal(c.line23QuarterSafeHarborCents),
      centsToDecimal(c.line24PriorCarryoverCents),
      centsToDecimal(c.line25LimitCents),
      centsToDecimal(c.line26NextCarryoverCents),
      centsToDecimal(c.line27RequiredInstallmentCents),
      centsToDecimal(stdRow?.accruedPenaltyCents || 0),
      centsToDecimal(aiRow?.accruedPenaltyCents || 0),
    ]);
  }

  return `${rows.map((r) => r.map(csvEscape).join(',')).join('\n')}\n`;
}

export function formatCatchupCsv(report) {
  const { w2CatchUp } = report;
  const header = [
    'Quarter',
    'DueDate',
    'SegmentDays',
    'RequiredInstallmentDollars',
    'BaselineShortfallDollars',
    'BaselinePenaltyDollars',
    'Jan15VoucherShortfallDollars',
    'Jan15VoucherPenaltyDollars',
    'DecW2CatchUpCreditDollars',
    'DecW2CatchUpShortfallDollars',
    'DecW2CatchUpPenaltyDollars',
  ];

  const rows = [header];
  for (let i = 0; i < 4; i++) {
    const base = report.standardPenalty.rows[i];
    const v = w2CatchUp.jan15VoucherLedger.rows[i];
    const w = w2CatchUp.decW2CatchUpLedger.rows[i];
    rows.push([
      base.label,
      base.dueDateIso,
      base.segmentDays,
      centsToDecimal(base.requiredInstallmentCents),
      centsToDecimal(base.cumulativeShortfallAtDueDateCents),
      centsToDecimal(base.accruedPenaltyCents),
      centsToDecimal(v.cumulativeShortfallAtDueDateCents),
      centsToDecimal(v.accruedPenaltyCents),
      centsToDecimal(w.totalCreditCents),
      centsToDecimal(w.cumulativeShortfallAtDueDateCents),
      centsToDecimal(w.accruedPenaltyCents),
    ]);
  }

  return `${rows.map((r) => r.map(csvEscape).join(',')).join('\n')}\n`;
}
