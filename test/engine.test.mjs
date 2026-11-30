import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  CONSTANTS_2026,
  STATE_SAFE_HARBORS,
  buildEstimatedTaxIcs,
  compute2026FederalTax,
  computeEffectiveSaltCap,
  computeForm2210ScheduleAi,
  computePenaltyLedger,
  computeSafeHarborProof,
  createCaMillionTrapWorkspace,
  createSampleWorkspace,
  evaluateStateSafeHarbor,
  getStateRule,
  normalizeScenarioJson,
  runQuarterlyTaxEngine,
} from '../src/index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_PATH = path.resolve(__dirname, '../bin/cli.mjs');
const SAMPLE_PATH = path.resolve(__dirname, '../samples/lumpy-q4-2026.json');
const CA_TRAP_SAMPLE_PATH = path.resolve(__dirname, '../samples/california-1m-trap-2026.json');

function runCliSubprocess(args, options = {}) {
  try {
    const stdout = execFileSync(process.execPath, [CLI_PATH, ...args], {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
      ...options,
    });
    return { status: 0, stdout, stderr: '' };
  } catch (err) {
    return {
      status: err.status ?? 1,
      stdout: err.stdout ? String(err.stdout) : '',
      stderr: err.stderr ? String(err.stderr) : '',
    };
  }
}

describe('2026 Federal Tax & P.L. 119-21 SALT Engine', () => {
  it('1. applies exact 2026 standard deductions ($16,100 S / $32,200 MFJ / $24,150 HOH / $16,100 MFS)', () => {
    assert.equal(CONSTANTS_2026.STANDARD_DEDUCTION_CENTS.single, 1610000);
    assert.equal(CONSTANTS_2026.STANDARD_DEDUCTION_CENTS.mfj, 3220000);
    assert.equal(CONSTANTS_2026.STANDARD_DEDUCTION_CENTS.hoh, 2415000);
    assert.equal(CONSTANTS_2026.STANDARD_DEDUCTION_CENTS.mfs, 1610000);
  });

  it('2. enforces 2026 P.L. 119-21 $40,000 SALT cap with 30% MAGI phase-down above $500K ($250K MFS) to $10K ($5K MFS) floor', () => {
    assert.equal(computeEffectiveSaltCap('mfj', 35000000, null), 4000000);
    assert.equal(computeEffectiveSaltCap('mfs', 20000000, null), 2000000);
    // $550,000 AGI -> $50,000 over $500K * 30% = $15,000 reduction -> $25,000 cap
    assert.equal(computeEffectiveSaltCap('single', 55000000, null), 2500000);
    // $700,000 AGI -> hits $10,000 floor
    assert.equal(computeEffectiveSaltCap('mfj', 70000000, null), 1000000);
    // MFS $350,000 AGI -> $100K over $250K * 30% = $30K reduction -> hits $5,000 floor
    assert.equal(computeEffectiveSaltCap('mfs', 35000000, null), 500000);
    // Explicit override
    assert.equal(computeEffectiveSaltCap('mfj', 70000000, 1500000), 1500000);
  });

  it('3. auto-selects itemized deduction when P.L. 119-21 $40K SALT + mortgage beats standard deduction', () => {
    const res = compute2026FederalTax({
      filingStatus: 'mfj',
      w2WagesCents: 20000000,
      seNetIncomeCents: 0,
      otherOrdinaryIncomeCents: 0,
      ltcgQualifiedDivCents: 0,
      shortTermInvestIncomeCents: 0,
      otherAboveLineDeductionsCents: 0,
      qbiDeductionCents: 0,
      standardDeductionOverrideCents: null,
      stateLocalTaxesPaidCents: 3800000,
      saltCapOverrideCents: null,
      mortgageInterestCents: 1000000,
      charitableAndOtherItemizedCents: 0,
      isoAmtSpreadCents: 0,
      taxCreditsCents: 0,
    });
    assert.equal(res.deductionUsed, 'itemized');
    assert.equal(res.allowedSaltCents, 3800000);
    assert.equal(res.deductionAppliedCents, 4800000);
  });

  it('4. computes Schedule SE tax with 92.35% net earnings, $184,500 OASDI cap, W-2 coordination & 50% SE deduction', () => {
    const res = compute2026FederalTax({
      filingStatus: 'single',
      w2WagesCents: 15000000, // leaves $34,500 OASDI room
      seNetIncomeCents: 10000000, // $92,350 net earnings
      otherOrdinaryIncomeCents: 0,
      ltcgQualifiedDivCents: 0,
      shortTermInvestIncomeCents: 0,
      otherAboveLineDeductionsCents: 0,
      qbiDeductionCents: 0,
      standardDeductionOverrideCents: null,
      stateLocalTaxesPaidCents: 0,
      saltCapOverrideCents: null,
      mortgageInterestCents: 0,
      charitableAndOtherItemizedCents: 0,
      isoAmtSpreadCents: 0,
      taxCreditsCents: 0,
    });
    assert.equal(res.seNetEarningsCents, 9235000);
    assert.equal(res.seOasdiTaxCents, 427800); // $34,500 * 12.4%
    assert.equal(res.seMedicareTaxCents, 267815); // $92,350 * 2.9%
    assert.equal(res.totalSeTaxCents, 695615);
    assert.equal(res.halfSeDeductionCents, Math.round(695615 * 0.5));
  });

  it('5. computes zero OASDI SE tax when W-2 wages already exceed the $184,500 2026 OASDI cap', () => {
    const res = compute2026FederalTax({
      filingStatus: 'single',
      w2WagesCents: 21000000,
      seNetIncomeCents: 5000000,
      otherOrdinaryIncomeCents: 0,
      ltcgQualifiedDivCents: 0,
      shortTermInvestIncomeCents: 0,
      otherAboveLineDeductionsCents: 0,
      qbiDeductionCents: 0,
      standardDeductionOverrideCents: null,
      stateLocalTaxesPaidCents: 0,
      saltCapOverrideCents: null,
      mortgageInterestCents: 0,
      charitableAndOtherItemizedCents: 0,
      isoAmtSpreadCents: 0,
      taxCreditsCents: 0,
    });
    assert.equal(res.seOasdiTaxCents, 0);
    assert.ok(res.seMedicareTaxCents > 0);
  });

  it('6. computes 3.8% NIIT above $200K Single / $250K MFJ and 0.9% Additional Medicare Tax', () => {
    const res = compute2026FederalTax({
      filingStatus: 'single',
      w2WagesCents: 22000000, // $20K over $200K -> $180 Addl Med
      seNetIncomeCents: 0,
      otherOrdinaryIncomeCents: 0,
      ltcgQualifiedDivCents: 8000000, // AGI $300K -> min($80K, $100K) * 3.8% = $3,040 NIIT
      shortTermInvestIncomeCents: 0,
      otherAboveLineDeductionsCents: 0,
      qbiDeductionCents: 0,
      standardDeductionOverrideCents: null,
      stateLocalTaxesPaidCents: 0,
      saltCapOverrideCents: null,
      mortgageInterestCents: 0,
      charitableAndOtherItemizedCents: 0,
      isoAmtSpreadCents: 0,
      taxCreditsCents: 0,
    });
    assert.equal(res.niitTaxCents, 304000);
    assert.equal(res.additionalMedicareTaxCents, 18000);
  });

  it('7. stacks Long-Term Capital Gains across 0%, 15%, and 20% brackets cleanly', () => {
    const res = compute2026FederalTax({
      filingStatus: 'single',
      w2WagesCents: 0,
      seNetIncomeCents: 0,
      otherOrdinaryIncomeCents: 0,
      ltcgQualifiedDivCents: 61610000, // minus $16,100 std ded = $600,000 taxable LTCG
      shortTermInvestIncomeCents: 0,
      otherAboveLineDeductionsCents: 0,
      qbiDeductionCents: 0,
      standardDeductionOverrideCents: null,
      stateLocalTaxesPaidCents: 0,
      saltCapOverrideCents: null,
      mortgageInterestCents: 0,
      charitableAndOtherItemizedCents: 0,
      isoAmtSpreadCents: 0,
      taxCreditsCents: 0,
    });
    assert.equal(res.ltcgTaxableCents, 60000000);
    // 0% up to $49,450; 15% from $49,450 to $545,500 ($74,407.50); 20% on $54,500 ($10,900)
    assert.equal(res.ltcgTaxCents, 7440750 + 1090000);
  });

  it('8. triggers Form 6251 AMT calculation when large ISO bargain spread is entered', () => {
    const res = compute2026FederalTax({
      filingStatus: 'single',
      w2WagesCents: 18000000,
      seNetIncomeCents: 0,
      otherOrdinaryIncomeCents: 0,
      ltcgQualifiedDivCents: 0,
      shortTermInvestIncomeCents: 0,
      otherAboveLineDeductionsCents: 0,
      qbiDeductionCents: 0,
      standardDeductionOverrideCents: null,
      stateLocalTaxesPaidCents: 0,
      saltCapOverrideCents: null,
      mortgageInterestCents: 0,
      charitableAndOtherItemizedCents: 0,
      isoAmtSpreadCents: 25000000,
      taxCreditsCents: 0,
    });
    assert.ok(res.amtTaxCents > 3000000);
  });

  it('9. applies nonrefundable tax credits cleanly without reducing SE tax below zero', () => {
    const res = compute2026FederalTax({
      filingStatus: 'single',
      w2WagesCents: 0,
      seNetIncomeCents: 4000000,
      otherOrdinaryIncomeCents: 0,
      ltcgQualifiedDivCents: 0,
      shortTermInvestIncomeCents: 0,
      otherAboveLineDeductionsCents: 0,
      qbiDeductionCents: 0,
      standardDeductionOverrideCents: null,
      stateLocalTaxesPaidCents: 0,
      saltCapOverrideCents: null,
      mortgageInterestCents: 0,
      charitableAndOtherItemizedCents: 0,
      isoAmtSpreadCents: 0,
      taxCreditsCents: 1000000, // exceeds income tax, cannot wipe out SE tax
    });
    assert.equal(res.creditsAppliedCents, res.ordinaryIncomeTaxCents);
    assert.equal(res.totalFederalTaxCents, res.totalSeTaxCents);
  });
});

describe('IRC §6654 Safe Harbor Proof', () => {
  it('10. applies 100% prior-year safe harbor when Prior AGI <= $150K and 110% when > $150K (and $75K MFS)', () => {
    const base = normalizeScenarioJson({
      filingStatus: 'single',
      w2Wages: 100000,
      seNetIncome: 60000,
      priorYearAgi: 150000,
      priorYearTotalTax: 25000,
      w2AndIraWithholding: 16000,
    });
    const r1 = runQuarterlyTaxEngine(base.inputs, base.periods);
    assert.equal(r1.safeHarbor.priorYearMultiplierPct, 100);
    assert.equal(r1.safeHarbor.priorYearSafeHarborCents, 2500000);

    base.inputs.priorYearAgiCents = 15000100;
    const r2 = runQuarterlyTaxEngine(base.inputs, base.periods);
    assert.equal(r2.safeHarbor.priorYearMultiplierPct, 110);
    assert.equal(r2.safeHarbor.priorYearSafeHarborCents, 2750000);

    base.inputs.filingStatus = 'mfs';
    base.inputs.priorYearAgiCents = 8000000;
    const r3 = runQuarterlyTaxEngine(base.inputs, base.periods);
    assert.equal(r3.safeHarbor.priorYearMultiplierPct, 110);
  });

  it('11. picks 90% Current-Year Safe Harbor when lower than 110% Prior-Year Safe Harbor', () => {
    const { inputs, periods } = normalizeScenarioJson({
      filingStatus: 'single',
      w2Wages: 100000,
      seNetIncome: 60000,
      priorYearAgi: 400000,
      priorYearTotalTax: 120000,
    });
    const rep = runQuarterlyTaxEngine(inputs, periods);
    assert.equal(rep.safeHarbor.winningMethod, 'current_year_90');
    assert.equal(rep.safeHarbor.requiredAnnualPaymentCents, rep.safeHarbor.currentYear90PctCents);
  });

  it('12. triggers <$1,000 De Minimis Exception when balance after withholding is under $1,000', () => {
    const { inputs, periods } = normalizeScenarioJson({
      filingStatus: 'single',
      w2Wages: 100000,
      seNetIncome: 20000,
      priorYearAgi: 120000,
      priorYearTotalTax: 25000,
    });
    const prelim = runQuarterlyTaxEngine(inputs, periods);
    inputs.w2AndIraWithholdingCents = prelim.tax.totalFederalTaxCents - 90000;
    const rep = runQuarterlyTaxEngine(inputs, periods);
    assert.equal(rep.safeHarbor.deMinimisExempt, true);
    assert.equal(rep.safeHarbor.winningMethod, 'de_minimis');
    assert.equal(rep.safeHarbor.requiredAnnualPaymentCents, 0);
    assert.equal(rep.standardPenalty.totalPenaltyCents, 0);
  });

  it('13. grants $0 required annual payment when prior-year total tax was $0 (full-year resident)', () => {
    const { inputs, periods } = normalizeScenarioJson({
      filingStatus: 'single',
      w2Wages: 120000,
      priorYearAgi: 25000,
      priorYearTotalTax: 0,
      priorYearFullYearResident: true,
    });
    const rep = runQuarterlyTaxEngine(inputs, periods);
    assert.equal(rep.safeHarbor.requiredAnnualPaymentCents, 0);
    assert.equal(rep.recommendedQ4VoucherCents, 0);
  });

  it('14. disallows prior-year safe harbor when priorYearFullYearResident is false', () => {
    const { inputs, periods } = normalizeScenarioJson({
      filingStatus: 'single',
      w2Wages: 150000,
      priorYearAgi: 10000,
      priorYearTotalTax: 1000,
      priorYearFullYearResident: false,
    });
    const rep = runQuarterlyTaxEngine(inputs, periods);
    assert.equal(rep.safeHarbor.winningMethod, 'current_year_90');
    assert.equal(rep.safeHarbor.requiredAnnualPaymentCents, rep.safeHarbor.currentYear90PctCents);
  });
});

describe('Form 2210 Schedule AI & Daily Penalty Ledger', () => {
  it('15. conserves Schedule AI Line 27 installments to exact Required Annual Payment and shifts Q4 surge to Q4', () => {
    const sample = createSampleWorkspace();
    const rep = runQuarterlyTaxEngine(sample.inputs, sample.periods);
    assert.equal(rep.scheduleAiColumns.length, 4);
    assert.deepEqual(
      rep.scheduleAiColumns.map((c) => c.annualizationFactor),
      [4.0, 2.4, 1.5, 1.0]
    );
    assert.deepEqual(
      rep.scheduleAiColumns.map((c) => c.cumulativeRequiredPct),
      [22.5, 45.0, 67.5, 90.0]
    );
    assert.ok(
      Math.abs(rep.scheduleAiTotalRequiredCents - rep.safeHarbor.requiredAnnualPaymentCents) <= 5
    );
    assert.ok(
      rep.scheduleAiColumns[3].line27RequiredInstallmentCents >
        rep.scheduleAiColumns[0].line27RequiredInstallmentCents * 10
    );
  });

  it('16. demonstrates >= $1,400 penalty savings on the Sample Lumpy Q4 dataset via Schedule AI and Dec W-2 Catch-Up', () => {
    const sample = createSampleWorkspace();
    const rep = runQuarterlyTaxEngine(sample.inputs, sample.periods);
    assert.equal(rep.scheduleAiMatchesFullYearIncome, true);
    assert.equal(rep.tax.totalFederalTaxCents, 6829675);
    assert.equal(rep.safeHarbor.requiredAnnualPaymentCents, 6146708);
    assert.ok(rep.scheduleAiPenaltySavedCents >= 140000);
    assert.ok(rep.w2CatchUp.penaltySavedByW2CatchUpVsStandardCents >= 230000);
    assert.equal(rep.w2CatchUp.penaltyWithDecW2CatchUpCents, 0);
    assert.ok(rep.w2CatchUp.penaltySavedVsJan15VoucherCents >= 140000);
  });

  it('17. proves IRC §6654(g)(1) December W-2/IRA withholding cures Q1–Q3 shortfalls that a Jan 15 voucher cannot', () => {
    const req = [1000000, 1000000, 1000000, 1000000];
    const voucherLedger = computePenaltyLedger({
      method: 'standard_equal',
      requiredInstallmentsCents: req,
      totalWithholdingCents: 0,
      estimatedPaymentsCents: [0, 0, 0, 4000000],
      annualRatePct: 7.0,
    });
    const w2Ledger = computePenaltyLedger({
      method: 'w2_catch_up',
      requiredInstallmentsCents: req,
      totalWithholdingCents: 4000000,
      estimatedPaymentsCents: [0, 0, 0, 0],
      annualRatePct: 7.0,
    });
    assert.ok(voucherLedger.totalPenaltyCents > 100000);
    assert.equal(w2Ledger.totalPenaltyCents, 0);
  });

  it('18. handles zero penalty cleanly when all 4 quarterly installments are paid on time', () => {
    const ledger = computePenaltyLedger({
      method: 'standard_equal',
      requiredInstallmentsCents: [500000, 500000, 500000, 500000],
      totalWithholdingCents: 800000,
      estimatedPaymentsCents: [300000, 300000, 300000, 300000],
      annualRatePct: 7.0,
    });
    assert.equal(ledger.totalPenaltyCents, 0);
    assert.equal(ledger.maxQuarterShortfallCents, 0);
  });

  it('19. handles all-Q4 Schedule AI income without negative installments', () => {
    const sample = createSampleWorkspace();
    const q4Only = sample.periods.map((p) =>
      p.periodId < 4
        ? {
            ...p,
            w2WagesCents: 0,
            seNetIncomeCents: 0,
            otherOrdinaryIncomeCents: 0,
            ltcgQualifiedDivCents: 0,
            shortTermInvestIncomeCents: 0,
            itemizedDeductionsCents: 0,
          }
        : p
    );
    const cols = computeForm2210ScheduleAi(sample.inputs, q4Only, 5000000);
    assert.equal(cols[0].line27RequiredInstallmentCents, 0);
    assert.equal(cols[1].line27RequiredInstallmentCents, 0);
    assert.equal(cols[2].line27RequiredInstallmentCents, 0);
    assert.ok(cols[3].line27RequiredInstallmentCents > 0);
  });
});

describe('50-State + DC Safe Harbor, California $1M AGI Trap & RFC 5545 .ics', () => {
  it('20. includes all 51 jurisdictions (50 states + DC) with California 30%/40%/0%/30% split & $1M rule', () => {
    assert.equal(STATE_SAFE_HARBORS.length, 51);
    const ca = getStateRule('CA');
    assert.ok(ca.formNumber.includes('540-ES'));
    assert.equal(ca.quarterlySplit, '30% / 40% / 0% / 30%');
    assert.deepEqual(ca.quarterlySplitPcts, [30, 40, 0, 30]);
    assert.ok(ca.priorYearRule.includes('$1,000,000'));
    const wa = getStateRule('WA');
    assert.equal(wa.hasIncomeTax, false);
    assert.ok(wa.specialTrap.includes('Capital Gains'));
  });

  it('21. triggers California $1M AGI trap (MFJ/Single >= $1M, MFS >= $500K) and clears below threshold', () => {
    const caHigh = createCaMillionTrapWorkspace();
    const repHigh = runQuarterlyTaxEngine(caHigh.inputs, caHigh.periods);
    assert.equal(repHigh.stateSafeHarbor.caFrontLoadedSplitApplies, true);
    assert.equal(repHigh.stateSafeHarbor.caMillionDollarTrapTriggered, true);
    assert.equal(repHigh.stateSafeHarbor.priorYearSafeHarborAllowedByState, false);
    assert.equal(repHigh.tax.effectiveSaltCapCents, 1000000); // P.L. 119-21 phase-down floor!

    // MFS $520K AGI in CA triggers $500K MFS trap
    const mfsTrap = evaluateStateSafeHarbor(
      { stateCode: 'CA', filingStatus: 'mfs', ltcgQualifiedDivCents: 0 },
      { agiCents: 52000000 }
    );
    assert.equal(mfsTrap.caMillionDollarTrapTriggered, true);
    assert.equal(mfsTrap.caMillionDollarThresholdCents, 50000000);

    // Sample MFJ $361K AGI in CA does NOT trigger $1M trap
    const sample = createSampleWorkspace();
    const repSample = runQuarterlyTaxEngine(sample.inputs, sample.periods);
    assert.equal(repSample.stateSafeHarbor.caFrontLoadedSplitApplies, true);
    assert.equal(repSample.stateSafeHarbor.caMillionDollarTrapTriggered, false);
  });

  it('22. generates a valid RFC 5545 .ics calendar file with Dec catch-up, Q4 2026, and 2027 Q1–Q4 deadlines', () => {
    const sample = createSampleWorkspace();
    const rep = runQuarterlyTaxEngine(sample.inputs, sample.periods);
    const ics = buildEstimatedTaxIcs(sample.inputs, rep);
    assert.ok(ics.includes('BEGIN:VCALENDAR'));
    assert.ok(ics.includes('END:VCALENDAR'));
    assert.ok(ics.includes('DTSTART;VALUE=DATE:20261215'));
    assert.ok(ics.includes('DTSTART;VALUE=DATE:20270115'));
    assert.ok(ics.includes('DTSTART;VALUE=DATE:20270415'));
    assert.ok(ics.includes('DTSTART;VALUE=DATE:20270615'));
    assert.ok(ics.includes('DTSTART;VALUE=DATE:20270915'));
    assert.ok(ics.includes('DTSTART;VALUE=DATE:20280118'));
    assert.ok(ics.includes('BEGIN:VALARM'));
  });

  it('23. normalizes flat dollar-based JSON scenarios and auto-synthesizes 4 Schedule AI periods when omitted', () => {
    const { inputs, periods } = normalizeScenarioJson({
      scenarioName: 'Dollar Key Input Test',
      filingStatus: 'HOH',
      state: 'TX',
      w2Wages: 120000,
      seNetIncome: 40000,
      priorYearAgi: 140000,
      priorYearTotalTax: 22000,
      w2AndIraWithholding: 15000,
    });
    assert.equal(inputs.filingStatus, 'hoh');
    assert.equal(inputs.stateCode, 'TX');
    assert.equal(inputs.w2WagesCents, 12000000);
    assert.equal(inputs.seNetIncomeCents, 4000000);
    assert.equal(periods.length, 4);
    const totalW2 = periods.reduce((s, p) => s + p.w2WagesCents, 0);
    assert.equal(totalW2, 12000000);
  });
});

describe('CLI Integration Tests (calc, schedule-ai, catchup, sample)', () => {
  it('24. CLI `calc --json` matches engine calculations on sample file', () => {
    const res = runCliSubprocess(['calc', SAMPLE_PATH, '--json']);
    assert.equal(res.status, 0);
    const parsed = JSON.parse(res.stdout);
    assert.equal(parsed.tax.totalFederalTaxCents, 6829675);
    assert.equal(parsed.safeHarbor.requiredAnnualPaymentCents, 6146708);
    assert.equal(parsed.scheduleAiPenaltySavedCents, 144911);
    assert.equal(parsed.w2CatchUp.penaltyWithDecW2CatchUpCents, 0);
  });

  it('25. CLI `schedule-ai --csv` outputs 4-period CSV rows with exact Line 27 values', () => {
    const res = runCliSubprocess(['schedule-ai', SAMPLE_PATH, '--csv']);
    assert.equal(res.status, 0);
    const lines = res.stdout.trim().split('\n');
    assert.equal(lines.length, 5); // header + 4 periods
    assert.ok(lines[0].includes('Line27RequiredInstallmentDollars'));
    assert.ok(lines[1].includes('2088.90'));
    assert.ok(lines[4].includes('55200.38'));
  });

  it('26. CLI `catchup --extra-withholding` simulates custom December W-2/IRA withholding override', () => {
    const res = runCliSubprocess([
      'catchup',
      SAMPLE_PATH,
      '--extra-withholding',
      '20000',
      '--json',
    ]);
    assert.equal(res.status, 0);
    const parsed = JSON.parse(res.stdout);
    assert.equal(parsed.w2CatchUp.simulatedExtraWithholdingCents, 2000000);
    assert.equal(parsed.w2CatchUp.perQuarterRetroactiveCreditCents, 500000);
    assert.ok(parsed.w2CatchUp.penaltySavedVsJan15VoucherCents > 0);
  });

  it('27. CLI `calc --ics` writes RFC 5545 calendar to file via -o', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'form1040es-cli-'));
    const outFile = path.join(tmpDir, 'deadlines.ics');
    try {
      const res = runCliSubprocess(['calc', SAMPLE_PATH, '--ics', '-o', outFile]);
      assert.equal(res.status, 0);
      const ics = fs.readFileSync(outFile, 'utf8');
      assert.ok(ics.startsWith('BEGIN:VCALENDAR'));
      assert.ok(ics.includes('DTSTART;VALUE=DATE:20270115'));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('28. CLI `sample` emits valid JSON and `--fail-on-ca-trap` exits with code 2 on CA $1M trap', () => {
    const sampleRes = runCliSubprocess(['sample']);
    assert.equal(sampleRes.status, 0);
    const sampleObj = JSON.parse(sampleRes.stdout);
    assert.equal(sampleObj.inputs.taxYear, 2026);
    assert.equal(sampleObj.periods.length, 4);

    const trapRes = runCliSubprocess(['calc', CA_TRAP_SAMPLE_PATH, '--fail-on-ca-trap']);
    assert.equal(trapRes.status, 2);
    assert.ok(trapRes.stdout.includes('CALIFORNIA $1M AGI TRAP TRIGGERED'));
  });
});
