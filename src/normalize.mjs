import { getStateRule } from './engine.mjs';

const VALID_FILING_STATUSES = new Set(['single', 'mfj', 'hoh', 'mfs']);

const DEFAULT_PERIOD_META = [
  {
    periodId: 1,
    label: 'Period 1 (Q1)',
    dateRange: 'Jan 1 – Mar 31, 2026',
    annualizationFactor: 4.0,
    cumulativeRequiredPct: 22.5,
    dueDateIso: '2026-04-15',
    dueDateLabel: 'Apr 15, 2026',
    monthShare: 3 / 12,
  },
  {
    periodId: 2,
    label: 'Period 2 (Q2)',
    dateRange: 'Apr 1 – May 31, 2026',
    annualizationFactor: 2.4,
    cumulativeRequiredPct: 45.0,
    dueDateIso: '2026-06-15',
    dueDateLabel: 'Jun 15, 2026',
    monthShare: 2 / 12,
  },
  {
    periodId: 3,
    label: 'Period 3 (Q3)',
    dateRange: 'Jun 1 – Aug 31, 2026',
    annualizationFactor: 1.5,
    cumulativeRequiredPct: 67.5,
    dueDateIso: '2026-09-15',
    dueDateLabel: 'Sep 15, 2026',
    monthShare: 3 / 12,
  },
  {
    periodId: 4,
    label: 'Period 4 (Q4)',
    dateRange: 'Sep 1 – Dec 31, 2026',
    annualizationFactor: 1.0,
    cumulativeRequiredPct: 90.0,
    dueDateIso: '2027-01-15',
    dueDateLabel: 'Jan 15, 2027',
    monthShare: 4 / 12,
  },
];

export function normalizeFilingStatus(raw) {
  const s = String(raw || 'mfj')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
  if (s === 's' || s === 'single') return 'single';
  if (s === 'mfj' || s === 'marriedfilingjointly' || s === 'joint') return 'mfj';
  if (s === 'hoh' || s === 'headofhousehold') return 'hoh';
  if (s === 'mfs' || s === 'marriedfilingseparately' || s === 'separate') return 'mfs';
  if (VALID_FILING_STATUSES.has(s)) return s;
  throw new RangeError(
    `Invalid filingStatus "${raw}". Expected one of: single, mfj, hoh, mfs.`
  );
}

function toCents(obj, centsKey, dollarKey, fallbackCents = 0) {
  if (obj[centsKey] !== undefined && obj[centsKey] !== null) {
    const n = Number(obj[centsKey]);
    if (!Number.isFinite(n)) {
      throw new RangeError(`Invalid numeric field "${centsKey}": ${obj[centsKey]}`);
    }
    return Math.round(n);
  }
  if (dollarKey && obj[dollarKey] !== undefined && obj[dollarKey] !== null) {
    const n = Number(String(obj[dollarKey]).replace(/[$,\s]/g, ''));
    if (!Number.isFinite(n)) {
      throw new RangeError(`Invalid numeric field "${dollarKey}": ${obj[dollarKey]}`);
    }
    return Math.round(n * 100);
  }
  return fallbackCents;
}

function toNullableCents(obj, centsKey, dollarKey) {
  if (obj[centsKey] === null || obj[dollarKey] === null) return null;
  if (obj[centsKey] !== undefined) {
    const n = Number(obj[centsKey]);
    if (!Number.isFinite(n)) {
      throw new RangeError(`Invalid numeric field "${centsKey}": ${obj[centsKey]}`);
    }
    return Math.round(n);
  }
  if (dollarKey && obj[dollarKey] !== undefined) {
    const n = Number(String(obj[dollarKey]).replace(/[$,\s]/g, ''));
    if (!Number.isFinite(n)) {
      throw new RangeError(`Invalid numeric field "${dollarKey}": ${obj[dollarKey]}`);
    }
    return Math.round(n * 100);
  }
  return null;
}

function splitExactFourPeriods(totalCents) {
  const p1 = Math.round(totalCents * (3 / 12));
  const p2 = Math.round(totalCents * (2 / 12));
  const p3 = Math.round(totalCents * (3 / 12));
  const p4 = Math.max(0, totalCents - p1 - p2 - p3);
  return [p1, p2, p3, p4];
}

export function buildDefaultPeriodsFromInputs(inputs) {
  const w2 = splitExactFourPeriods(inputs.w2WagesCents);
  const se = splitExactFourPeriods(inputs.seNetIncomeCents);
  const otherOrd = splitExactFourPeriods(inputs.otherOrdinaryIncomeCents);
  const ltcg = splitExactFourPeriods(inputs.ltcgQualifiedDivCents);
  const stInvest = splitExactFourPeriods(inputs.shortTermInvestIncomeCents);
  const rawItemized =
    inputs.stateLocalTaxesPaidCents +
    inputs.mortgageInterestCents +
    inputs.charitableAndOtherItemizedCents;
  const itemized = splitExactFourPeriods(rawItemized);

  return DEFAULT_PERIOD_META.map((meta, idx) => ({
    periodId: meta.periodId,
    label: meta.label,
    dateRange: meta.dateRange,
    annualizationFactor: meta.annualizationFactor,
    cumulativeRequiredPct: meta.cumulativeRequiredPct,
    dueDateIso: meta.dueDateIso,
    dueDateLabel: meta.dueDateLabel,
    w2WagesCents: w2[idx],
    seNetIncomeCents: se[idx],
    otherOrdinaryIncomeCents: otherOrd[idx],
    ltcgQualifiedDivCents: ltcg[idx],
    shortTermInvestIncomeCents: stInvest[idx],
    itemizedDeductionsCents: itemized[idx],
  }));
}

/**
 * Normalizes a workspace or flat scenario JSON object into { inputs, periods }.
 * Supports both `*Cents` integer-cent keys and dollar keys (e.g., `w2Wages`, `seNetIncome`, `priorYearAgi`).
 */
export function normalizeScenarioJson(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Scenario JSON must be an object.');
  }

  const src = raw.inputs && typeof raw.inputs === 'object' ? raw.inputs : raw;
  const filingStatus = normalizeFilingStatus(src.filingStatus || src.filing_status || 'mfj');
  const stateCode = getStateRule(src.stateCode || src.state || 'CA').code;

  const inputs = {
    scenarioName: String(src.scenarioName || src.name || '2026 Quarterly Tax Scenario'),
    taxpayerName: String(src.taxpayerName || src.taxpayer || 'Taxpayer'),
    taxYear: Number.isFinite(Number(src.taxYear)) ? Math.round(Number(src.taxYear)) : 2026,
    filingStatus,
    stateCode,

    w2WagesCents: Math.max(0, toCents(src, 'w2WagesCents', 'w2Wages', 0)),
    seNetIncomeCents: Math.max(0, toCents(src, 'seNetIncomeCents', 'seNetIncome', 0)),
    otherOrdinaryIncomeCents: Math.max(
      0,
      toCents(src, 'otherOrdinaryIncomeCents', 'otherOrdinaryIncome', 0)
    ),
    ltcgQualifiedDivCents: Math.max(
      0,
      toCents(src, 'ltcgQualifiedDivCents', 'ltcgQualifiedDiv', 0)
    ),
    shortTermInvestIncomeCents: Math.max(
      0,
      toCents(src, 'shortTermInvestIncomeCents', 'shortTermInvestIncome', 0)
    ),

    otherAboveLineDeductionsCents: Math.max(
      0,
      toCents(src, 'otherAboveLineDeductionsCents', 'otherAboveLineDeductions', 0)
    ),
    qbiDeductionCents: Math.max(0, toCents(src, 'qbiDeductionCents', 'qbiDeduction', 0)),
    standardDeductionOverrideCents: toNullableCents(
      src,
      'standardDeductionOverrideCents',
      'standardDeductionOverride'
    ),
    stateLocalTaxesPaidCents: Math.max(
      0,
      toCents(src, 'stateLocalTaxesPaidCents', 'stateLocalTaxesPaid', 0)
    ),
    saltCapOverrideCents: toNullableCents(src, 'saltCapOverrideCents', 'saltCapOverride'),
    mortgageInterestCents: Math.max(
      0,
      toCents(src, 'mortgageInterestCents', 'mortgageInterest', 0)
    ),
    charitableAndOtherItemizedCents: Math.max(
      0,
      toCents(src, 'charitableAndOtherItemizedCents', 'charitableAndOtherItemized', 0)
    ),
    isoAmtSpreadCents: Math.max(0, toCents(src, 'isoAmtSpreadCents', 'isoAmtSpread', 0)),
    taxCreditsCents: Math.max(0, toCents(src, 'taxCreditsCents', 'taxCredits', 0)),

    priorYearAgiCents: Math.max(0, toCents(src, 'priorYearAgiCents', 'priorYearAgi', 0)),
    priorYearTotalTaxCents: Math.max(
      0,
      toCents(src, 'priorYearTotalTaxCents', 'priorYearTotalTax', 0)
    ),
    priorYearFullYearResident:
      src.priorYearFullYearResident === undefined ? true : Boolean(src.priorYearFullYearResident),

    w2AndIraWithholdingCents: Math.max(
      0,
      toCents(src, 'w2AndIraWithholdingCents', 'w2AndIraWithholding', 0)
    ),
    estimatedPaidQ1Cents: Math.max(0, toCents(src, 'estimatedPaidQ1Cents', 'estimatedPaidQ1', 0)),
    estimatedPaidQ2Cents: Math.max(0, toCents(src, 'estimatedPaidQ2Cents', 'estimatedPaidQ2', 0)),
    estimatedPaidQ3Cents: Math.max(0, toCents(src, 'estimatedPaidQ3Cents', 'estimatedPaidQ3', 0)),
    estimatedPaidQ4Cents: Math.max(0, toCents(src, 'estimatedPaidQ4Cents', 'estimatedPaidQ4', 0)),

    irsUnderpaymentRatePct:
      src.irsUnderpaymentRatePct !== undefined && Number.isFinite(Number(src.irsUnderpaymentRatePct))
        ? Math.max(0, Number(src.irsUnderpaymentRatePct))
        : 7.0,
    extraDecWithholdingCents: Math.max(
      0,
      toCents(src, 'extraDecWithholdingCents', 'extraDecWithholding', 0)
    ),
    useScheduleAiFromPeriods:
      src.useScheduleAiFromPeriods === undefined ? true : Boolean(src.useScheduleAiFromPeriods),
  };

  let periods;
  if (Array.isArray(raw.periods) && raw.periods.length === 4) {
    periods = raw.periods.map((p, idx) => {
      const meta = DEFAULT_PERIOD_META[idx];
      return {
        periodId: Number(p.periodId) || meta.periodId,
        label: String(p.label || meta.label),
        dateRange: String(p.dateRange || meta.dateRange),
        annualizationFactor:
          Number.isFinite(Number(p.annualizationFactor)) && Number(p.annualizationFactor) > 0
            ? Number(p.annualizationFactor)
            : meta.annualizationFactor,
        cumulativeRequiredPct:
          Number.isFinite(Number(p.cumulativeRequiredPct)) && Number(p.cumulativeRequiredPct) > 0
            ? Number(p.cumulativeRequiredPct)
            : meta.cumulativeRequiredPct,
        dueDateIso: String(p.dueDateIso || meta.dueDateIso),
        dueDateLabel: String(p.dueDateLabel || meta.dueDateLabel),
        w2WagesCents: Math.max(0, toCents(p, 'w2WagesCents', 'w2Wages', 0)),
        seNetIncomeCents: Math.max(0, toCents(p, 'seNetIncomeCents', 'seNetIncome', 0)),
        otherOrdinaryIncomeCents: Math.max(
          0,
          toCents(p, 'otherOrdinaryIncomeCents', 'otherOrdinaryIncome', 0)
        ),
        ltcgQualifiedDivCents: Math.max(
          0,
          toCents(p, 'ltcgQualifiedDivCents', 'ltcgQualifiedDiv', 0)
        ),
        shortTermInvestIncomeCents: Math.max(
          0,
          toCents(p, 'shortTermInvestIncomeCents', 'shortTermInvestIncome', 0)
        ),
        itemizedDeductionsCents: Math.max(
          0,
          toCents(p, 'itemizedDeductionsCents', 'itemizedDeductions', 0)
        ),
      };
    });
  } else if (Array.isArray(raw.periods) && raw.periods.length > 0 && raw.periods.length !== 4) {
    throw new RangeError(
      `Schedule AI requires exactly 4 annualization periods (received ${raw.periods.length}).`
    );
  } else {
    periods = buildDefaultPeriodsFromInputs(inputs);
  }

  return { inputs, periods };
}
