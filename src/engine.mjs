/**
 * 2026 IRS Form 1040-ES & Form 2210 Schedule AI Quarterly Estimated Tax Engine
 * Zero-dependency, 100% offline Node.js ESM implementation (all monetary values in integer cents).
 *
 * Math parity with QuarterlyTaxSheet (https://quarterlytax.hanzilla.co):
 * - 2026 Federal tax brackets (Ordinary + LTCG stacking across 0% / 15% / 20%)
 * - 2026 Standard Deduction: $16,100 S / $32,200 MFJ / $24,150 HOH / $16,100 MFS
 * - 2026 P.L. 119-21 (OBBB) SALT Cap: $40,000 ($20,000 MFS), 30% MAGI phase-down above $500,000 ($250,000 MFS) to $10,000 ($5,000 MFS) floor
 * - Schedule SE: 92.35% net earnings factor, $184,500 OASDI wage base (coordinated with W-2), 2.9% Medicare, 50% SE deduction
 * - Form 8960 3.8% NIIT & Form 8959 0.9% Additional Medicare Tax ($200K S/HOH, $250K MFJ, $125K MFS)
 * - Optional Form 6251 2026 AMT check (ISO bargain spread + SALT add-back)
 * - IRC §6654 Safe Harbor Proof (100%/110% Prior Year vs. 90% Current Year vs. <$1,000 De Minimis)
 * - Form 2210 Schedule AI 4-Period Annualized Income Installment (×4.0 / ×2.4 / ×1.5 / ×1.0, Lines 20–27)
 * - Form 2210 Regular Method daily penalty ledger & IRC §6654(g)(1) December W-2/IRA retroactive withholding catch-up
 * - 50-State + DC Safe Harbor Reference including California 30%/40%/0%/30% split & $1,000,000 ($500K MFS) AGI Trap
 */

export const CONSTANTS_2026 = {
  OASDI_CAP_CENTS: 18450000, // $184,500
  SE_NET_FACTOR: 0.9235,
  OASDI_RATE: 0.124,
  MEDICARE_SE_RATE: 0.029,
  NIIT_RATE: 0.038,
  ADDL_MEDICARE_RATE: 0.009,
  DE_MINIMIS_THRESHOLD_CENTS: 100000, // $1,000
  STANDARD_DEDUCTION_CENTS: {
    single: 1610000, // $16,100
    mfj: 3220000, // $32,200
    hoh: 2415000, // $24,150
    mfs: 1610000, // $16,100
  },
  SALT_BASE_CAP_CENTS: {
    single: 4000000, // $40,000
    mfj: 4000000, // $40,000
    hoh: 4000000, // $40,000
    mfs: 2000000, // $20,000
  },
  SALT_PHASEOUT_START_CENTS: {
    single: 50000000, // $500,000
    mfj: 50000000, // $500,000
    hoh: 50000000, // $500,000
    mfs: 25000000, // $250,000
  },
  SALT_FLOOR_CENTS: {
    single: 1000000, // $10,000
    mfj: 1000000, // $10,000
    hoh: 1000000, // $10,000
    mfs: 500000, // $5,000
  },
  NIIT_THRESHOLD_CENTS: {
    single: 20000000, // $200,000
    mfj: 25000000, // $250,000
    hoh: 20000000, // $200,000
    mfs: 12500000, // $125,000
  },
  PRIOR_AGI_110_THRESHOLD_CENTS: {
    single: 15000000, // $150,000
    mfj: 15000000, // $150,000
    hoh: 15000000, // $150,000
    mfs: 7500000, // $75,000
  },
  AMT_EXEMPTION_CENTS: {
    single: 9010000, // $90,100
    mfj: 14020000, // $140,200
    hoh: 9010000,
    mfs: 7010000,
  },
  AMT_PHASEOUT_CENTS: {
    single: 62635000,
    mfj: 125270000,
    hoh: 62635000,
    mfs: 62635000,
  },
  AMT_28_THRESHOLD_CENTS: {
    single: 24450000,
    mfj: 24450000,
    hoh: 24450000,
    mfs: 12225000,
  },
  CA_MILLION_TRAP_THRESHOLD_CENTS: {
    single: 100000000, // $1,000,000
    mfj: 100000000, // $1,000,000
    hoh: 100000000, // $1,000,000
    mfs: 50000000, // $500,000
  },
};

export const ORDINARY_BRACKETS_2026 = {
  single: [
    { upToCents: 1240000, rate: 0.1 },
    { upToCents: 5040000, rate: 0.12 },
    { upToCents: 10570000, rate: 0.22 },
    { upToCents: 20177500, rate: 0.24 },
    { upToCents: 25622500, rate: 0.32 },
    { upToCents: 64060000, rate: 0.35 },
    { upToCents: Number.POSITIVE_INFINITY, rate: 0.37 },
  ],
  mfj: [
    { upToCents: 2480000, rate: 0.1 },
    { upToCents: 10080000, rate: 0.12 },
    { upToCents: 21140000, rate: 0.22 },
    { upToCents: 40355000, rate: 0.24 },
    { upToCents: 51245000, rate: 0.32 },
    { upToCents: 76870000, rate: 0.35 },
    { upToCents: Number.POSITIVE_INFINITY, rate: 0.37 },
  ],
  hoh: [
    { upToCents: 1770000, rate: 0.1 },
    { upToCents: 6745000, rate: 0.12 },
    { upToCents: 10570000, rate: 0.22 },
    { upToCents: 20175000, rate: 0.24 },
    { upToCents: 25620000, rate: 0.32 },
    { upToCents: 64060000, rate: 0.35 },
    { upToCents: Number.POSITIVE_INFINITY, rate: 0.37 },
  ],
  mfs: [
    { upToCents: 1240000, rate: 0.1 },
    { upToCents: 5040000, rate: 0.12 },
    { upToCents: 10570000, rate: 0.22 },
    { upToCents: 20177500, rate: 0.24 },
    { upToCents: 25622500, rate: 0.32 },
    { upToCents: 38435000, rate: 0.35 },
    { upToCents: Number.POSITIVE_INFINITY, rate: 0.37 },
  ],
};

export const LTCG_BRACKETS_2026 = {
  single: { zeroUpTo: 4945000, fifteenUpTo: 54550000 },
  mfj: { zeroUpTo: 9890000, fifteenUpTo: 61370000 },
  hoh: { zeroUpTo: 6620000, fifteenUpTo: 57960000 },
  mfs: { zeroUpTo: 4945000, fifteenUpTo: 30685000 },
};

export const QUARTER_SCHEDULE_2026 = [
  {
    quarter: 1,
    label: 'Q1 2026',
    dueDateIso: '2026-04-15',
    dueDateLabel: 'Apr 15, 2026',
    daysToApril15: 365,
    daysToJan15: 275,
  },
  {
    quarter: 2,
    label: 'Q2 2026',
    dueDateIso: '2026-06-15',
    dueDateLabel: 'Jun 15, 2026',
    daysToApril15: 304,
    daysToJan15: 214,
  },
  {
    quarter: 3,
    label: 'Q3 2026',
    dueDateIso: '2026-09-15',
    dueDateLabel: 'Sep 15, 2026',
    daysToApril15: 212,
    daysToJan15: 122,
  },
  {
    quarter: 4,
    label: 'Q4 2026',
    dueDateIso: '2027-01-15',
    dueDateLabel: 'Jan 15, 2027',
    daysToApril15: 90,
    daysToJan15: 0,
  },
];

export const STATE_SAFE_HARBORS = [
  {
    code: 'AL',
    name: 'Alabama',
    hasIncomeTax: true,
    formNumber: 'Form 40ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year',
    currentYearPct: 90,
    deMinimisDollars: 500,
    topRateNote: '5.0% top rate (federal tax deductible)',
    portalName: 'My Alabama Taxes (MAT)',
  },
  {
    code: 'AK',
    name: 'Alaska',
    hasIncomeTax: false,
    formNumber: 'None',
    quarterlySplit: 'No state individual income tax',
    quarterlySplitPcts: [0, 0, 0, 0],
    priorYearRule: 'N/A',
    currentYearPct: 0,
    deMinimisDollars: 0,
    topRateNote: '0% individual income tax',
    portalName: 'N/A',
  },
  {
    code: 'AZ',
    name: 'Arizona',
    hasIncomeTax: true,
    formNumber: 'Form 140ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year (required only if prior AZ gross > $75K S / $150K MFJ)',
    currentYearPct: 90,
    deMinimisDollars: 1000,
    topRateNote: '2.5% flat rate',
    portalName: 'AZTaxes.gov',
  },
  {
    code: 'AR',
    name: 'Arkansas',
    hasIncomeTax: true,
    formNumber: 'Form AR1000ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year',
    currentYearPct: 90,
    deMinimisDollars: 1000,
    topRateNote: '3.9% top rate',
    portalName: 'ATAP Arkansas',
  },
  {
    code: 'CA',
    name: 'California',
    hasIncomeTax: true,
    formNumber: 'FTB Form 540-ES',
    quarterlySplit: '30% / 40% / 0% / 30%',
    quarterlySplitPcts: [30, 40, 0, 30],
    priorYearRule:
      '100% (<= $150K AGI) / 110% (> $150K) — NO prior-year safe harbor if CA AGI >= $1,000,000 ($500K MFS)!',
    currentYearPct: 90,
    deMinimisDollars: 500,
    topRateNote: 'Up to 13.3% (+ 1.1% CA SDI uncapped)',
    specialTrap:
      'TRAP: 30% Q1 / 40% Q2 / 0% Q3 / 30% Q4 front-loaded split AND zero prior-year safe harbor once CA AGI reaches $1,000,000 ($500K MFS) — must pay 90% current year!',
    portalName: 'FTB Web Pay',
  },
  {
    code: 'CO',
    name: 'Colorado',
    hasIncomeTax: true,
    formNumber: 'Form DR 0104EP',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% (<= $150K) / 110% (> $150K)',
    currentYearPct: 70,
    deMinimisDollars: 1000,
    topRateNote: '4.4% flat rate (70% current-year safe harbor!)',
    portalName: 'Colorado Revenue Online',
  },
  {
    code: 'CT',
    name: 'Connecticut',
    hasIncomeTax: true,
    formNumber: 'Form CT-1040ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year',
    currentYearPct: 90,
    deMinimisDollars: 1000,
    topRateNote: 'Up to 6.99%',
    portalName: 'myconneCT',
  },
  {
    code: 'DE',
    name: 'Delaware',
    hasIncomeTax: true,
    formNumber: 'Form PIT-EST',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% (<= $150K) / 110% (> $150K)',
    currentYearPct: 90,
    deMinimisDollars: 800,
    topRateNote: 'Up to 6.6% (Q1 due Apr 30)',
    portalName: 'Delaware Taxpayer Portal',
  },
  {
    code: 'DC',
    name: 'District of Columbia',
    hasIncomeTax: true,
    formNumber: 'Form D-40ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year (110% if prior AGI > $150K)',
    currentYearPct: 90,
    deMinimisDollars: 100,
    topRateNote: 'Up to 10.75% (low $100 threshold)',
    portalName: 'MyTax.DC.gov',
  },
  {
    code: 'FL',
    name: 'Florida',
    hasIncomeTax: false,
    formNumber: 'None',
    quarterlySplit: 'No state individual income tax',
    quarterlySplitPcts: [0, 0, 0, 0],
    priorYearRule: 'N/A',
    currentYearPct: 0,
    deMinimisDollars: 0,
    topRateNote: '0% individual income tax',
    portalName: 'N/A',
  },
  {
    code: 'GA',
    name: 'Georgia',
    hasIncomeTax: true,
    formNumber: 'Form 500-ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year',
    currentYearPct: 70,
    deMinimisDollars: 500,
    topRateNote: '5.19% flat rate (70% current-year threshold)',
    portalName: 'Georgia Tax Center (GTC)',
  },
  {
    code: 'HI',
    name: 'Hawaii',
    hasIncomeTax: true,
    formNumber: 'Form N-200V',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year (due Apr 20 / Jun 20 / Sep 20 / Jan 20)',
    currentYearPct: 60,
    deMinimisDollars: 500,
    topRateNote: 'Up to 11.0% (20th-of-month due dates)',
    portalName: 'Hawaii Tax Online',
  },
  {
    code: 'ID',
    name: 'Idaho',
    hasIncomeTax: true,
    formNumber: 'Form 51',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year',
    currentYearPct: 90,
    deMinimisDollars: 500,
    topRateNote: '5.695% flat rate',
    portalName: 'Idaho TAP',
  },
  {
    code: 'IL',
    name: 'Illinois',
    hasIncomeTax: true,
    formNumber: 'Form IL-1040-ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year',
    currentYearPct: 90,
    deMinimisDollars: 1000,
    topRateNote: '4.95% flat rate',
    portalName: 'MyTax Illinois',
  },
  {
    code: 'IN',
    name: 'Indiana',
    hasIncomeTax: true,
    formNumber: 'Form ES-40',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year',
    currentYearPct: 90,
    deMinimisDollars: 1000,
    topRateNote: '2.95% state flat + county tax',
    portalName: 'INTIME Indiana',
  },
  {
    code: 'IA',
    name: 'Iowa',
    hasIncomeTax: true,
    formNumber: 'Form IA 1040ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% (<= $150K) / 110% (> $150K)',
    currentYearPct: 90,
    deMinimisDollars: 200,
    topRateNote: '3.8% flat rate (Apr 30 / Jun 30 / Sep 30 / Jan 31)',
    portalName: 'GovConnectIowa',
  },
  {
    code: 'KS',
    name: 'Kansas',
    hasIncomeTax: true,
    formNumber: 'Form K-40ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year',
    currentYearPct: 90,
    deMinimisDollars: 500,
    topRateNote: 'Up to 5.58%',
    portalName: 'Kansas Customer Service Center',
  },
  {
    code: 'KY',
    name: 'Kentucky',
    hasIncomeTax: true,
    formNumber: 'Form 740-ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year',
    currentYearPct: 90,
    deMinimisDollars: 500,
    topRateNote: '3.5%–4.0% flat rate',
    portalName: 'KY E-Payments',
  },
  {
    code: 'LA',
    name: 'Louisiana',
    hasIncomeTax: true,
    formNumber: 'Form IT-540ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% (<= $150K) / 110% (> $150K)',
    currentYearPct: 90,
    deMinimisDollars: 1000,
    topRateNote: '3.0% flat rate',
    portalName: 'LaTAP',
  },
  {
    code: 'ME',
    name: 'Maine',
    hasIncomeTax: true,
    formNumber: 'Form 1040ES-ME',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year',
    currentYearPct: 90,
    deMinimisDollars: 1000,
    topRateNote: 'Up to 7.15%',
    portalName: 'Maine Tax Portal',
  },
  {
    code: 'MD',
    name: 'Maryland',
    hasIncomeTax: true,
    formNumber: 'Form PV (502D)',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '110% prior year (all filers > $500 due)',
    currentYearPct: 90,
    deMinimisDollars: 500,
    topRateNote: 'Up to 5.75% state + up to 3.2% local county tax',
    specialTrap:
      'Maryland uses 110% prior-year safe harbor broadly and includes local county piggyback tax.',
    portalName: 'Maryland Tax Connect',
  },
  {
    code: 'MA',
    name: 'Massachusetts',
    hasIncomeTax: true,
    formNumber: 'Form 1-ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year (80% current-year safe harbor!)',
    currentYearPct: 80,
    deMinimisDollars: 400,
    topRateNote: '5.0% flat + 4.0% Millionaires Surtax (> $1M indexed)',
    specialTrap:
      '4% Millionaires Surtax applies on MA taxable income over ~$1,083,150; 80% current-year safe harbor.',
    portalName: 'MassTaxConnect',
  },
  {
    code: 'MI',
    name: 'Michigan',
    hasIncomeTax: true,
    formNumber: 'Form MI-1040ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% (<= $150K) / 110% (> $150K)',
    currentYearPct: 90,
    deMinimisDollars: 500,
    topRateNote: '4.25% flat rate',
    portalName: 'Michigan Treasury e-Payments',
  },
  {
    code: 'MN',
    name: 'Minnesota',
    hasIncomeTax: true,
    formNumber: 'Form M1 / e-Services',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% (<= $150K) / 110% (> $150K)',
    currentYearPct: 90,
    deMinimisDollars: 500,
    topRateNote: 'Up to 9.85% + 1% Net Investment Income Tax (> $1M)',
    portalName: 'MN Revenue e-Services',
  },
  {
    code: 'MS',
    name: 'Mississippi',
    hasIncomeTax: true,
    formNumber: 'Form 80-106',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year',
    currentYearPct: 80,
    deMinimisDollars: 200,
    topRateNote: '4.0% flat rate over $10K',
    portalName: 'Mississippi TAP',
  },
  {
    code: 'MO',
    name: 'Missouri',
    hasIncomeTax: true,
    formNumber: 'Form MO-1040ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year',
    currentYearPct: 90,
    deMinimisDollars: 100,
    topRateNote: 'Up to 4.7%',
    portalName: 'MyTax Missouri',
  },
  {
    code: 'MT',
    name: 'Montana',
    hasIncomeTax: true,
    formNumber: 'Form ESW',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year',
    currentYearPct: 90,
    deMinimisDollars: 500,
    topRateNote: 'Up to 5.9%',
    portalName: 'TransAction Portal (TAP)',
  },
  {
    code: 'NE',
    name: 'Nebraska',
    hasIncomeTax: true,
    formNumber: 'Form 1040N-ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% (<= $150K) / 110% (> $150K)',
    currentYearPct: 90,
    deMinimisDollars: 500,
    topRateNote: 'Up to 4.55% (phasing down)',
    portalName: 'Nebraska e-Pay',
  },
  {
    code: 'NV',
    name: 'Nevada',
    hasIncomeTax: false,
    formNumber: 'None',
    quarterlySplit: 'No state individual income tax',
    quarterlySplitPcts: [0, 0, 0, 0],
    priorYearRule: 'N/A',
    currentYearPct: 0,
    deMinimisDollars: 0,
    topRateNote: '0% individual income tax',
    portalName: 'N/A',
  },
  {
    code: 'NH',
    name: 'New Hampshire',
    hasIncomeTax: false,
    formNumber: 'None (I&D repealed)',
    quarterlySplit: 'No state individual income tax (I&D repealed 2025+)',
    quarterlySplitPcts: [0, 0, 0, 0],
    priorYearRule: 'N/A',
    currentYearPct: 0,
    deMinimisDollars: 0,
    topRateNote: '0% individual income & I&D tax for 2026',
    portalName: 'Granite Tax Connect (BPT/BET only)',
  },
  {
    code: 'NJ',
    name: 'New Jersey',
    hasIncomeTax: true,
    formNumber: 'Form NJ-1040-ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% (<= $150K) / 110% (> $150K)',
    currentYearPct: 80,
    deMinimisDollars: 400,
    topRateNote: 'Up to 10.75% (80% current-year safe harbor!)',
    portalName: 'NJ Premier Business / Online Payment',
  },
  {
    code: 'NM',
    name: 'New Mexico',
    hasIncomeTax: true,
    formNumber: 'Form PIT-ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year',
    currentYearPct: 90,
    deMinimisDollars: 1000,
    topRateNote: 'Up to 5.9%',
    portalName: 'NM TAP',
  },
  {
    code: 'NY',
    name: 'New York',
    hasIncomeTax: true,
    formNumber: 'Form IT-2105',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% (<= $150K NY AGI) / 110% (> $150K NY AGI)',
    currentYearPct: 90,
    deMinimisDollars: 300,
    topRateNote: 'Up to 10.9% NYS + up to 3.876% NYC resident tax',
    specialTrap: 'Low $300 threshold; NYC residents must combine NYS + NYC + Yonkers on IT-2105.',
    portalName: 'NY.gov Online Services',
  },
  {
    code: 'NC',
    name: 'North Carolina',
    hasIncomeTax: true,
    formNumber: 'Form NC-40',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year',
    currentYearPct: 90,
    deMinimisDollars: 1000,
    topRateNote: '3.99% flat rate (2026 scheduled rate)',
    portalName: 'NCDOR eServices',
  },
  {
    code: 'ND',
    name: 'North Dakota',
    hasIncomeTax: true,
    formNumber: 'Form ND-1ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year',
    currentYearPct: 90,
    deMinimisDollars: 1000,
    topRateNote: 'Up to 2.5%',
    portalName: 'ND TAP',
  },
  {
    code: 'OH',
    name: 'Ohio',
    hasIncomeTax: true,
    formNumber: 'Form IT 1040ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year',
    currentYearPct: 90,
    deMinimisDollars: 500,
    topRateNote: '2.75% flat over $26,050 + municipal RITA/CCA estimates',
    portalName: 'OH|TAX eServices',
  },
  {
    code: 'OK',
    name: 'Oklahoma',
    hasIncomeTax: true,
    formNumber: 'Form OW-8-ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year',
    currentYearPct: 70,
    deMinimisDollars: 500,
    topRateNote: 'Up to 4.75% (70% current-year rule)',
    portalName: 'OkTAP',
  },
  {
    code: 'OR',
    name: 'Oregon',
    hasIncomeTax: true,
    formNumber: 'Form OR-40-V',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year',
    currentYearPct: 90,
    deMinimisDollars: 1000,
    topRateNote: 'Up to 9.9% (+ Metro/Multnomah local high-earner taxes)',
    portalName: 'Revenue Online (Oregon)',
  },
  {
    code: 'PA',
    name: 'Pennsylvania',
    hasIncomeTax: true,
    formNumber: 'Form PA-40 ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year (at current rate on prior taxable income)',
    currentYearPct: 90,
    deMinimisDollars: 246,
    topRateNote: '3.07% flat (required if non-withheld income > $8,000)',
    portalName: 'myPATH Pennsylvania',
  },
  {
    code: 'RI',
    name: 'Rhode Island',
    hasIncomeTax: true,
    formNumber: 'Form RI-1040ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year',
    currentYearPct: 80,
    deMinimisDollars: 250,
    topRateNote: 'Up to 5.99% (80% current-year safe harbor)',
    portalName: 'RI Division of Taxation Portal',
  },
  {
    code: 'SC',
    name: 'South Carolina',
    hasIncomeTax: true,
    formNumber: 'Form SC1040ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% (<= $150K) / 110% (> $150K)',
    currentYearPct: 90,
    deMinimisDollars: 100,
    topRateNote: 'Up to 6.0%',
    portalName: 'MyDORWAY',
  },
  {
    code: 'SD',
    name: 'South Dakota',
    hasIncomeTax: false,
    formNumber: 'None',
    quarterlySplit: 'No state individual income tax',
    quarterlySplitPcts: [0, 0, 0, 0],
    priorYearRule: 'N/A',
    currentYearPct: 0,
    deMinimisDollars: 0,
    topRateNote: '0% individual income tax',
    portalName: 'N/A',
  },
  {
    code: 'TN',
    name: 'Tennessee',
    hasIncomeTax: false,
    formNumber: 'None',
    quarterlySplit: 'No state individual income tax',
    quarterlySplitPcts: [0, 0, 0, 0],
    priorYearRule: 'N/A',
    currentYearPct: 0,
    deMinimisDollars: 0,
    topRateNote: '0% individual income tax',
    portalName: 'N/A',
  },
  {
    code: 'TX',
    name: 'Texas',
    hasIncomeTax: false,
    formNumber: 'None',
    quarterlySplit: 'No state individual income tax',
    quarterlySplitPcts: [0, 0, 0, 0],
    priorYearRule: 'N/A',
    currentYearPct: 0,
    deMinimisDollars: 0,
    topRateNote: '0% individual income tax',
    portalName: 'N/A',
  },
  {
    code: 'UT',
    name: 'Utah',
    hasIncomeTax: true,
    formNumber: 'Form TC-546',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year',
    currentYearPct: 90,
    deMinimisDollars: 400,
    topRateNote: '4.55% flat rate',
    portalName: 'Utah TAP',
  },
  {
    code: 'VT',
    name: 'Vermont',
    hasIncomeTax: true,
    formNumber: 'Form IN-114',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year',
    currentYearPct: 90,
    deMinimisDollars: 500,
    topRateNote: 'Up to 8.75%',
    portalName: 'myVTax',
  },
  {
    code: 'VA',
    name: 'Virginia',
    hasIncomeTax: true,
    formNumber: 'Form 760ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year (Q1 due May 1!)',
    currentYearPct: 90,
    deMinimisDollars: 150,
    topRateNote: 'Up to 5.75% (May 1 / Jun 15 / Sep 15 / Jan 15)',
    portalName: 'Virginia Tax Online',
  },
  {
    code: 'WA',
    name: 'Washington',
    hasIncomeTax: false,
    formNumber: 'WA Capital Gains Tax',
    quarterlySplit: 'Annual return & payment due April 15 (no quarterly vouchers)',
    quarterlySplitPcts: [0, 0, 0, 0],
    priorYearRule:
      'No wage income tax; 7% / 9.9% Capital Gains Tax over $278K indexed LTCG exemption',
    currentYearPct: 100,
    deMinimisDollars: 0,
    topRateNote: '0% wage tax; 7% LTCG (+ 2.9% tier > $1M LTCG)',
    specialTrap:
      'TRAP: No wage tax, but Washington imposes a 7%–9.9% Capital Gains Tax on non-real-estate LTCG above the annual exemption (~$278K), due April 15 via SAW!',
    portalName: 'WA DOR SecureAccess (SAW)',
  },
  {
    code: 'WV',
    name: 'West Virginia',
    hasIncomeTax: true,
    formNumber: 'Form IT-140ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year',
    currentYearPct: 90,
    deMinimisDollars: 600,
    topRateNote: 'Up to 4.82%',
    portalName: 'MyTaxes WV',
  },
  {
    code: 'WI',
    name: 'Wisconsin',
    hasIncomeTax: true,
    formNumber: 'Form 1-ES',
    quarterlySplit: '25% / 25% / 25% / 25%',
    quarterlySplitPcts: [25, 25, 25, 25],
    priorYearRule: '100% prior year (if WI AGI <= $150K; otherwise 90% current year)',
    currentYearPct: 90,
    deMinimisDollars: 500,
    topRateNote: 'Up to 7.65%',
    portalName: 'My Tax Account (WI)',
  },
  {
    code: 'WY',
    name: 'Wyoming',
    hasIncomeTax: false,
    formNumber: 'None',
    quarterlySplit: 'No state individual income tax',
    quarterlySplitPcts: [0, 0, 0, 0],
    priorYearRule: 'N/A',
    currentYearPct: 0,
    deMinimisDollars: 0,
    topRateNote: '0% individual income tax',
    portalName: 'N/A',
  },
];

export function getStateRule(code) {
  const normalized = String(code || 'CA').trim().toUpperCase();
  return (
    STATE_SAFE_HARBORS.find((s) => s.code === normalized) ||
    STATE_SAFE_HARBORS.find((s) => s.code === 'CA')
  );
}

export function formatCents(cents, signed = false) {
  const neg = cents < 0;
  const absDollars = Math.abs(cents) / 100;
  const formatted = absDollars.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (neg) return `-$${formatted}`;
  if (signed && cents > 0) return `+$${formatted}`;
  return `$${formatted}`;
}

export function formatDollarsWhole(cents, signed = false) {
  const rounded = Math.round(cents / 100);
  const neg = rounded < 0;
  const formatted = Math.abs(rounded).toLocaleString('en-US');
  if (neg) return `-$${formatted}`;
  if (signed && rounded > 0) return `+$${formatted}`;
  return `$${formatted}`;
}

export function formatPct(val, digits = 1) {
  return `${val.toFixed(digits)}%`;
}

export function computeEffectiveSaltCap(filingStatus, agiCents, saltCapOverrideCents) {
  if (saltCapOverrideCents !== null && saltCapOverrideCents !== undefined && Number.isFinite(saltCapOverrideCents)) {
    return Math.max(0, Math.round(saltCapOverrideCents));
  }
  const baseCap = CONSTANTS_2026.SALT_BASE_CAP_CENTS[filingStatus];
  const phaseStart = CONSTANTS_2026.SALT_PHASEOUT_START_CENTS[filingStatus];
  const floor = CONSTANTS_2026.SALT_FLOOR_CENTS[filingStatus];
  if (agiCents <= phaseStart) return baseCap;
  const reduction = Math.round((agiCents - phaseStart) * 0.3);
  return Math.max(floor, baseCap - reduction);
}

export function computeOrdinaryTax(ordinaryTaxableCents, filingStatus) {
  if (ordinaryTaxableCents <= 0) {
    return { taxCents: 0, marginalRatePct: 10 };
  }
  const brackets = ORDINARY_BRACKETS_2026[filingStatus];
  let tax = 0;
  let prev = 0;
  let marginal = 0.1;

  for (const b of brackets) {
    if (ordinaryTaxableCents <= prev) break;
    const upper = Math.min(ordinaryTaxableCents, b.upToCents);
    const slice = Math.max(0, upper - prev);
    tax += slice * b.rate;
    marginal = b.rate;
    prev = b.upToCents;
  }
  return {
    taxCents: Math.round(tax),
    marginalRatePct: Math.round(marginal * 100),
  };
}

export function computeLtcgTax(ordinaryTaxableCents, ltcgTaxableCents, filingStatus) {
  if (ltcgTaxableCents <= 0) return 0;
  const b = LTCG_BRACKETS_2026[filingStatus];
  const stackStart = Math.max(0, ordinaryTaxableCents);
  const stackEnd = stackStart + ltcgTaxableCents;

  let tax = 0;
  const fifteenStart = Math.max(stackStart, b.zeroUpTo);
  const fifteenEnd = Math.min(stackEnd, b.fifteenUpTo);
  if (fifteenEnd > fifteenStart) {
    tax += (fifteenEnd - fifteenStart) * 0.15;
  }
  const twentyStart = Math.max(stackStart, b.fifteenUpTo);
  if (stackEnd > twentyStart) {
    tax += (stackEnd - twentyStart) * 0.2;
  }
  return Math.round(tax);
}

/**
 * Core 2026 Federal Tax Liability Engine (used for both full-year and Schedule AI annualized columns)
 */
export function compute2026FederalTax(params) {
  const w2 = Math.max(0, Math.round(params.w2WagesCents || 0));
  const seRaw = Math.max(0, Math.round(params.seNetIncomeCents || 0));
  const otherOrd = Math.max(0, Math.round(params.otherOrdinaryIncomeCents || 0));
  const ltcg = Math.max(0, Math.round(params.ltcgQualifiedDivCents || 0));
  const stInvest = Math.max(0, Math.round(params.shortTermInvestIncomeCents || 0));
  const aboveLine = Math.max(0, Math.round(params.otherAboveLineDeductionsCents || 0));
  const qbi = Math.max(0, Math.round(params.qbiDeductionCents || 0));
  const credits = Math.max(0, Math.round(params.taxCreditsCents || 0));

  const grossIncomeCents = w2 + seRaw + otherOrd + ltcg + stInvest;

  // Schedule SE (2026 $184,500 OASDI wage base, 92.35% factor)
  const seNetEarningsCents = Math.round(seRaw * CONSTANTS_2026.SE_NET_FACTOR);
  const remainingOasdiRoom = Math.max(0, CONSTANTS_2026.OASDI_CAP_CENTS - w2);
  const seOasdiTaxCents = Math.round(
    Math.min(seNetEarningsCents, remainingOasdiRoom) * CONSTANTS_2026.OASDI_RATE
  );
  const seMedicareTaxCents = Math.round(seNetEarningsCents * CONSTANTS_2026.MEDICARE_SE_RATE);
  const totalSeTaxCents = seOasdiTaxCents + seMedicareTaxCents;
  const halfSeDeductionCents = Math.round(totalSeTaxCents * 0.5);

  const agiCents = Math.max(0, grossIncomeCents - halfSeDeductionCents - aboveLine);

  // 2026 Standard Deduction vs. Itemized Deduction (P.L. 119-21 $40,000 SALT cap)
  const standardDeductionCents =
    params.standardDeductionOverrideCents !== null &&
    params.standardDeductionOverrideCents !== undefined &&
    Number.isFinite(params.standardDeductionOverrideCents)
      ? Math.max(0, Math.round(params.standardDeductionOverrideCents))
      : CONSTANTS_2026.STANDARD_DEDUCTION_CENTS[params.filingStatus];

  const effectiveSaltCapCents = computeEffectiveSaltCap(
    params.filingStatus,
    agiCents,
    params.saltCapOverrideCents ?? null
  );
  const allowedSaltCents = Math.min(
    Math.max(0, Math.round(params.stateLocalTaxesPaidCents || 0)),
    effectiveSaltCapCents
  );
  const itemizedDeductionCents =
    allowedSaltCents +
    Math.max(0, Math.round(params.mortgageInterestCents || 0)) +
    Math.max(0, Math.round(params.charitableAndOtherItemizedCents || 0));

  const deductionUsed = itemizedDeductionCents > standardDeductionCents ? 'itemized' : 'standard';
  const deductionAppliedCents = Math.max(standardDeductionCents, itemizedDeductionCents);

  const taxableIncomeCents = Math.max(0, agiCents - deductionAppliedCents - qbi);
  const ltcgTaxableCents = Math.min(ltcg, taxableIncomeCents);
  const ordinaryTaxableCents = Math.max(0, taxableIncomeCents - ltcgTaxableCents);

  const { taxCents: ordinaryIncomeTaxCents, marginalRatePct: marginalOrdinaryRatePct } =
    computeOrdinaryTax(ordinaryTaxableCents, params.filingStatus);
  const ltcgTaxCents = computeLtcgTax(ordinaryTaxableCents, ltcgTaxableCents, params.filingStatus);

  // Form 8960 3.8% NIIT
  const niitThreshold = CONSTANTS_2026.NIIT_THRESHOLD_CENTS[params.filingStatus];
  const niitIncomeBaseCents = ltcg + stInvest;
  const niitTaxable = Math.min(niitIncomeBaseCents, Math.max(0, agiCents - niitThreshold));
  const niitTaxCents = Math.round(niitTaxable * CONSTANTS_2026.NIIT_RATE);

  // Form 8959 0.9% Additional Medicare Tax
  const combinedEarnedCents = w2 + seNetEarningsCents;
  const additionalMedicareTaxCents = Math.round(
    Math.max(0, combinedEarnedCents - niitThreshold) * CONSTANTS_2026.ADDL_MEDICARE_RATE
  );

  // Optional 2026 AMT Check (Form 6251 simplified: ISO spread + SALT add-back if itemizing)
  const isoSpread = Math.max(0, Math.round(params.isoAmtSpreadCents || 0));
  let amtTaxCents = 0;
  if (isoSpread > 0) {
    const saltAddBack = deductionUsed === 'itemized' ? allowedSaltCents : standardDeductionCents;
    const amti = taxableIncomeCents + saltAddBack + isoSpread;
    const baseExemption = CONSTANTS_2026.AMT_EXEMPTION_CENTS[params.filingStatus];
    const phaseStart = CONSTANTS_2026.AMT_PHASEOUT_CENTS[params.filingStatus];
    const exemption = Math.max(
      0,
      baseExemption - Math.round(Math.max(0, amti - phaseStart) * 0.25)
    );
    const amtBase = Math.max(0, amti - exemption);
    const amtOrdBase = Math.max(0, amtBase - ltcgTaxableCents);
    const t28 = CONSTANTS_2026.AMT_28_THRESHOLD_CENTS[params.filingStatus];
    const tmtOrd = Math.min(amtOrdBase, t28) * 0.26 + Math.max(0, amtOrdBase - t28) * 0.28;
    const tmtTotal = Math.round(tmtOrd) + ltcgTaxCents;
    const regularTax = ordinaryIncomeTaxCents + ltcgTaxCents;
    amtTaxCents = Math.max(0, tmtTotal - regularTax);
  }

  const incomeTaxAfterCredits = Math.max(
    0,
    ordinaryIncomeTaxCents + ltcgTaxCents + amtTaxCents - credits
  );
  const creditsAppliedCents =
    ordinaryIncomeTaxCents + ltcgTaxCents + amtTaxCents - incomeTaxAfterCredits;

  const totalFederalTaxCents =
    incomeTaxAfterCredits + totalSeTaxCents + niitTaxCents + additionalMedicareTaxCents;

  const effectiveFederalRatePct =
    grossIncomeCents > 0 ? (totalFederalTaxCents / grossIncomeCents) * 100 : 0;

  return {
    grossIncomeCents,
    seNetEarningsCents,
    seOasdiTaxCents,
    seMedicareTaxCents,
    totalSeTaxCents,
    halfSeDeductionCents,
    agiCents,
    standardDeductionCents,
    effectiveSaltCapCents,
    allowedSaltCents,
    itemizedDeductionCents,
    deductionUsed,
    deductionAppliedCents,
    taxableIncomeCents,
    ordinaryTaxableCents,
    ltcgTaxableCents,
    ordinaryIncomeTaxCents,
    ltcgTaxCents,
    niitIncomeBaseCents,
    niitTaxCents,
    additionalMedicareTaxCents,
    amtTaxCents,
    creditsAppliedCents,
    totalFederalTaxCents,
    effectiveFederalRatePct,
    marginalOrdinaryRatePct,
  };
}

/**
 * IRS Safe Harbor Engine (IRC §6654)
 * Picks the lowest legally required annual payment:
 *  1. <$1,000 balance after withholding -> $0 required (De Minimis Exception)
 *  2. min(100%/110% Prior-Year Total Tax, 90% Current-Year Total Tax)
 */
export function computeSafeHarborProof(inputs, tax) {
  const highIncomeThreshold = CONSTANTS_2026.PRIOR_AGI_110_THRESHOLD_CENTS[inputs.filingStatus];
  const isHighIncomePriorYear = inputs.priorYearAgiCents > highIncomeThreshold;
  const priorYearMultiplierPct = isHighIncomePriorYear ? 110 : 100;

  const priorYearSafeHarborCents = inputs.priorYearFullYearResident
    ? Math.round(Math.max(0, inputs.priorYearTotalTaxCents) * (priorYearMultiplierPct / 100))
    : Number.POSITIVE_INFINITY;

  const currentYear90PctCents = Math.round(tax.totalFederalTaxCents * 0.9);
  const withholding = Math.max(0, Math.round(inputs.w2AndIraWithholdingCents));
  const balanceAfterWithholdingCents = tax.totalFederalTaxCents - withholding;
  const deMinimisExempt =
    balanceAfterWithholdingCents < CONSTANTS_2026.DE_MINIMIS_THRESHOLD_CENTS;

  let winningMethod;
  let winningLabel;
  let requiredAnnualPaymentCents;

  if (deMinimisExempt) {
    winningMethod = 'de_minimis';
    winningLabel = 'Under $1,000 De Minimis Exception (IRC §6654(e)(1))';
    requiredAnnualPaymentCents = 0;
  } else if (priorYearSafeHarborCents <= currentYear90PctCents) {
    winningMethod = isHighIncomePriorYear ? 'prior_year_110' : 'prior_year_100';
    winningLabel =
      inputs.priorYearTotalTaxCents === 0
        ? 'Zero Prior-Year Tax Safe Harbor ($0 Required)'
        : `${priorYearMultiplierPct}% Prior-Year Safe Harbor (${
            isHighIncomePriorYear ? 'Prior AGI > threshold' : 'Prior AGI <= threshold'
          })`;
    requiredAnnualPaymentCents = priorYearSafeHarborCents;
  } else {
    winningMethod = 'current_year_90';
    winningLabel = '90% Current-Year Tax Safe Harbor';
    requiredAnnualPaymentCents = currentYear90PctCents;
  }

  const quarterlyStandardInstallmentCents = Math.round(requiredAnnualPaymentCents / 4);

  const q1ToQ3 =
    Math.max(0, Math.round(inputs.estimatedPaidQ1Cents)) +
    Math.max(0, Math.round(inputs.estimatedPaidQ2Cents)) +
    Math.max(0, Math.round(inputs.estimatedPaidQ3Cents));
  const q4 = Math.max(0, Math.round(inputs.estimatedPaidQ4Cents));

  const totalPaidBeforeQ4Cents = withholding + q1ToQ3;
  const remainingForSafeHarborQ4Cents = Math.max(
    0,
    requiredAnnualPaymentCents - totalPaidBeforeQ4Cents
  );
  const totalPaymentsIncludingQ4Cents = totalPaidBeforeQ4Cents + q4;
  const safeHarborMetAfterQ4 = totalPaymentsIncludingQ4Cents >= requiredAnnualPaymentCents;
  const projectedApril15BalanceDueCents =
    tax.totalFederalTaxCents - totalPaymentsIncludingQ4Cents;

  return {
    priorYearHighIncomeThresholdCents: highIncomeThreshold,
    isHighIncomePriorYear,
    priorYearMultiplierPct,
    priorYearSafeHarborCents: Number.isFinite(priorYearSafeHarborCents)
      ? priorYearSafeHarborCents
      : currentYear90PctCents,
    currentYear90PctCents,
    balanceAfterWithholdingCents,
    deMinimisExempt,
    winningMethod,
    winningLabel,
    requiredAnnualPaymentCents,
    quarterlyStandardInstallmentCents,
    totalPaidBeforeQ4Cents,
    remainingForSafeHarborQ4Cents,
    totalPaymentsIncludingQ4Cents,
    safeHarborMetAfterQ4,
    projectedApril15BalanceDueCents,
  };
}

/**
 * IRS Form 2210 Schedule AI — Annualized Income Installment Method
 * 4 IRS Annualization Periods:
 *   P1: Jan 1 - Mar 31 (factor 4.0, 22.5% cumulative)
 *   P2: Jan 1 - May 31 (factor 2.4, 45.0% cumulative)
 *   P3: Jan 1 - Aug 31 (factor 1.5, 67.5% cumulative)
 *   P4: Jan 1 - Dec 31 (factor 1.0, 90.0% cumulative)
 * Exact Form 2210 Schedule AI Lines 20–27 conservation to Required Annual Payment!
 */
export function computeForm2210ScheduleAi(inputs, periods, requiredAnnualPaymentCents) {
  const sorted = [...periods].sort((a, b) => a.periodId - b.periodId);
  const quarterStandard = Math.round(requiredAnnualPaymentCents / 4);

  let ytdW2 = 0;
  let ytdSe = 0;
  let ytdOtherOrd = 0;
  let ytdLtcg = 0;
  let ytdStInvest = 0;
  let ytdItemized = 0;

  let cumulativePriorInstallments = 0;
  let priorCarryover = 0;
  const results = [];

  for (let i = 0; i < sorted.length; i++) {
    const p = sorted[i];
    ytdW2 += Math.max(0, Math.round(p.w2WagesCents));
    ytdSe += Math.max(0, Math.round(p.seNetIncomeCents));
    ytdOtherOrd += Math.max(0, Math.round(p.otherOrdinaryIncomeCents));
    ytdLtcg += Math.max(0, Math.round(p.ltcgQualifiedDivCents));
    ytdStInvest += Math.max(0, Math.round(p.shortTermInvestIncomeCents));
    ytdItemized += Math.max(0, Math.round(p.itemizedDeductionsCents));

    const f = p.annualizationFactor;
    const annW2 = Math.round(ytdW2 * f);
    const annSe = Math.round(ytdSe * f);
    const annOtherOrd = Math.round(ytdOtherOrd * f);
    const annLtcg = Math.round(ytdLtcg * f);
    const annStInvest = Math.round(ytdStInvest * f);
    const annItemizedTotal = Math.round(ytdItemized * f);

    const annTax = compute2026FederalTax({
      filingStatus: inputs.filingStatus,
      w2WagesCents: annW2,
      seNetIncomeCents: annSe,
      otherOrdinaryIncomeCents: annOtherOrd,
      ltcgQualifiedDivCents: annLtcg,
      shortTermInvestIncomeCents: annStInvest,
      otherAboveLineDeductionsCents: inputs.otherAboveLineDeductionsCents,
      qbiDeductionCents: inputs.qbiDeductionCents,
      standardDeductionOverrideCents: inputs.standardDeductionOverrideCents,
      stateLocalTaxesPaidCents: 0,
      saltCapOverrideCents: inputs.saltCapOverrideCents,
      mortgageInterestCents: 0,
      charitableAndOtherItemizedCents: annItemizedTotal,
      isoAmtSpreadCents: i === 3 ? inputs.isoAmtSpreadCents : 0,
      taxCreditsCents: inputs.taxCreditsCents,
    });

    const line20CumulativeTaxCents = Math.round(
      annTax.totalFederalTaxCents * (p.cumulativeRequiredPct / 100)
    );
    const line21PriorInstallmentsCents = cumulativePriorInstallments;
    const line22AnnualizedInstallmentCents = Math.max(
      0,
      line20CumulativeTaxCents - line21PriorInstallmentsCents
    );

    const line23QuarterSafeHarborCents =
      i === 3
        ? Math.max(0, requiredAnnualPaymentCents - quarterStandard * 3)
        : quarterStandard;
    const line24PriorCarryoverCents = priorCarryover;
    const line25LimitCents = line23QuarterSafeHarborCents + line24PriorCarryoverCents;
    const line27RequiredInstallmentCents = Math.min(
      line22AnnualizedInstallmentCents,
      line25LimitCents
    );
    const line26NextCarryoverCents = Math.max(
      0,
      line25LimitCents - line27RequiredInstallmentCents
    );

    cumulativePriorInstallments += line27RequiredInstallmentCents;
    priorCarryover = line26NextCarryoverCents;

    results.push({
      periodId: p.periodId,
      label: p.label,
      dateRange: p.dateRange,
      dueDateIso: p.dueDateIso,
      dueDateLabel: p.dueDateLabel,
      annualizationFactor: p.annualizationFactor,
      cumulativeRequiredPct: p.cumulativeRequiredPct,
      ytdGrossIncomeCents: ytdW2 + ytdSe + ytdOtherOrd + ytdLtcg + ytdStInvest,
      ytdItemizedCents: ytdItemized,
      annualizedAgiCents: annTax.agiCents,
      annualizedDeductionCents: annTax.deductionAppliedCents,
      annualizedTaxableCents: annTax.taxableIncomeCents,
      annualizedTotalTaxCents: annTax.totalFederalTaxCents,
      line20CumulativeTaxCents,
      line21PriorInstallmentsCents,
      line22AnnualizedInstallmentCents,
      line23QuarterSafeHarborCents,
      line24PriorCarryoverCents,
      line25LimitCents,
      line26NextCarryoverCents,
      line27RequiredInstallmentCents,
    });
  }

  return results;
}

/**
 * IRS Form 2210 Regular Method Underpayment Penalty Ledger
 * - Withholding is split 25% per quarter (IRC §6654(g)(1))
 * - Estimated payments apply on their respective due date (FIFO against prior unpaid shortfall)
 * - Daily simple interest at `annualRatePct / 365` from each due date until satisfied or April 15, 2027
 */
export function computePenaltyLedger(params) {
  const rate = Math.max(0, params.annualRatePct) / 100;
  const wPerQ = Math.round(Math.max(0, params.totalWithholdingCents) / 4);
  const whCredits = [
    wPerQ,
    wPerQ,
    wPerQ,
    Math.max(0, Math.round(params.totalWithholdingCents)) - wPerQ * 3,
  ];

  // Segment lengths between the 4 due dates and April 15, 2027:
  // Apr 15 -> Jun 15: 61 days
  // Jun 15 -> Sep 15: 92 days
  // Sep 15 -> Jan 15: 122 days
  // Jan 15 -> Apr 15: 90 days (Total = 365 days)
  const segmentDays = [61, 92, 122, 90];

  let runningBalance = 0;
  let totalPenalty = 0;
  let maxShortfall = 0;
  const rows = [];

  for (let i = 0; i < 4; i++) {
    const qInfo = QUARTER_SCHEDULE_2026[i];
    const req = Math.max(0, Math.round(params.requiredInstallmentsCents[i]));
    const wh = whCredits[i];
    const est = Math.max(0, Math.round(params.estimatedPaymentsCents[i]));
    const totalCredit = wh + est;

    runningBalance += req - totalCredit;
    const unpaidAtDueDate = Math.max(0, runningBalance);
    maxShortfall = Math.max(maxShortfall, unpaidAtDueDate);

    const segPenalty = Math.round(unpaidAtDueDate * rate * (segmentDays[i] / 365));
    totalPenalty += segPenalty;

    rows.push({
      quarter: qInfo.quarter,
      label: qInfo.label,
      dueDateIso: qInfo.dueDateIso,
      dueDateLabel: qInfo.dueDateLabel,
      daysToApril15: qInfo.daysToApril15,
      segmentDays: segmentDays[i],
      requiredInstallmentCents: req,
      withholdingCreditCents: wh,
      estimatedPaymentCents: est,
      totalCreditCents: totalCredit,
      cumulativeShortfallAtDueDateCents: unpaidAtDueDate,
      accruedPenaltyCents: segPenalty,
    });
  }

  return {
    method: params.method,
    rows,
    totalRequiredCents: params.requiredInstallmentsCents.reduce((a, b) => a + b, 0),
    totalPenaltyCents: totalPenalty,
    maxQuarterShortfallCents: maxShortfall,
  };
}

/**
 * State Safe Harbor & California 30%/40%/0%/30% + $1,000,000 AGI Trap Check
 */
export function evaluateStateSafeHarbor(inputs, tax) {
  const rule = getStateRule(inputs.stateCode);
  const warnings = [];
  let caFrontLoadedSplitApplies = false;
  let caMillionDollarTrapTriggered = false;
  let caMillionDollarThresholdCents =
    CONSTANTS_2026.CA_MILLION_TRAP_THRESHOLD_CENTS[inputs.filingStatus] || 100000000;
  let waCapitalGainsTrapTriggered = false;
  let maMillionairesSurtaxTriggered = false;

  if (rule.code === 'CA') {
    caFrontLoadedSplitApplies = true;
    warnings.push(
      'California FTB Form 540-ES uses a front-loaded 30% Q1 / 40% Q2 / 0% Q3 / 30% Q4 installment split (70% due by June 15 vs. 50% federal).'
    );
    if (tax.agiCents >= caMillionDollarThresholdCents) {
      caMillionDollarTrapTriggered = true;
      warnings.push(
        `CALIFORNIA $1M AGI TRAP TRIGGERED (R&TC §19136.3): Current AGI (${formatCents(
          tax.agiCents
        )}) meets/exceeds ${formatDollarsWhole(
          caMillionDollarThresholdCents
        )} (${inputs.filingStatus.toUpperCase()}). California DISALLOWS the 100%/110% prior-year safe harbor — you MUST pay 90% of current-year CA tax on the 30%/40%/0%/30% schedule!`
      );
    }
  } else if (rule.code === 'WA') {
    if (inputs.ltcgQualifiedDivCents > 27800000) {
      waCapitalGainsTrapTriggered = true;
      warnings.push(
        `WASHINGTON CAPITAL GAINS TAX ALERT: LTCG (${formatCents(
          inputs.ltcgQualifiedDivCents
        )}) exceeds ~$278,000 annual exemption — 7%–9.9% WA Capital Gains Tax due April 15 via SAW.`
      );
    }
  } else if (rule.code === 'MA') {
    if (tax.agiCents > 108315000) {
      maMillionairesSurtaxTriggered = true;
      warnings.push(
        `MASSACHUSETTS MILLIONAIRES SURTAX ALERT: AGI (${formatCents(
          tax.agiCents
        )}) exceeds ~$1,083,150 indexed threshold — 4% surtax applies above threshold (80% current-year safe harbor).`
      );
    }
  }

  return {
    stateCode: rule.code,
    stateName: rule.name,
    hasIncomeTax: rule.hasIncomeTax,
    formNumber: rule.formNumber,
    quarterlySplit: rule.quarterlySplit,
    quarterlySplitPcts: rule.quarterlySplitPcts,
    priorYearRule: rule.priorYearRule,
    currentYearPct: rule.currentYearPct,
    deMinimisDollars: rule.deMinimisDollars,
    topRateNote: rule.topRateNote,
    portalName: rule.portalName,
    specialTrap: rule.specialTrap || null,
    caFrontLoadedSplitApplies,
    caMillionDollarTrapTriggered,
    caMillionDollarThresholdCents,
    waCapitalGainsTrapTriggered,
    maMillionairesSurtaxTriggered,
    priorYearSafeHarborAllowedByState: !caMillionDollarTrapTriggered && rule.hasIncomeTax,
    warnings,
  };
}

/**
 * Full QuarterlyTaxSheet Master Calculation Pipeline
 */
export function runQuarterlyTaxEngine(inputs, periods) {
  const tax = compute2026FederalTax({
    filingStatus: inputs.filingStatus,
    w2WagesCents: inputs.w2WagesCents,
    seNetIncomeCents: inputs.seNetIncomeCents,
    otherOrdinaryIncomeCents: inputs.otherOrdinaryIncomeCents,
    ltcgQualifiedDivCents: inputs.ltcgQualifiedDivCents,
    shortTermInvestIncomeCents: inputs.shortTermInvestIncomeCents,
    otherAboveLineDeductionsCents: inputs.otherAboveLineDeductionsCents,
    qbiDeductionCents: inputs.qbiDeductionCents,
    standardDeductionOverrideCents: inputs.standardDeductionOverrideCents,
    stateLocalTaxesPaidCents: inputs.stateLocalTaxesPaidCents,
    saltCapOverrideCents: inputs.saltCapOverrideCents,
    mortgageInterestCents: inputs.mortgageInterestCents,
    charitableAndOtherItemizedCents: inputs.charitableAndOtherItemizedCents,
    isoAmtSpreadCents: inputs.isoAmtSpreadCents,
    taxCreditsCents: inputs.taxCreditsCents,
  });

  const safeHarbor = computeSafeHarborProof(inputs, tax);

  const scheduleAiColumns = computeForm2210ScheduleAi(
    inputs,
    periods,
    safeHarbor.requiredAnnualPaymentCents
  );

  const scheduleAiTotalRequiredCents = scheduleAiColumns.reduce(
    (s, c) => s + c.line27RequiredInstallmentCents,
    0
  );
  const periodsTotalGross =
    scheduleAiColumns.length === 4 ? scheduleAiColumns[3].ytdGrossIncomeCents : 0;
  const scheduleAiIncomeDeltaCents = periodsTotalGross - tax.grossIncomeCents;
  const scheduleAiMatchesFullYearIncome = Math.abs(scheduleAiIncomeDeltaCents) <= 100;

  const qStd = Math.round(safeHarbor.requiredAnnualPaymentCents / 4);
  const stdInstallments = [
    qStd,
    qStd,
    qStd,
    Math.max(0, safeHarbor.requiredAnnualPaymentCents - qStd * 3),
  ];
  const aiInstallments = [
    scheduleAiColumns[0]?.line27RequiredInstallmentCents || 0,
    scheduleAiColumns[1]?.line27RequiredInstallmentCents || 0,
    scheduleAiColumns[2]?.line27RequiredInstallmentCents || 0,
    scheduleAiColumns[3]?.line27RequiredInstallmentCents || 0,
  ];
  const actualEstPayments = [
    Math.max(0, Math.round(inputs.estimatedPaidQ1Cents)),
    Math.max(0, Math.round(inputs.estimatedPaidQ2Cents)),
    Math.max(0, Math.round(inputs.estimatedPaidQ3Cents)),
    Math.max(0, Math.round(inputs.estimatedPaidQ4Cents)),
  ];

  const standardPenalty = computePenaltyLedger({
    method: 'standard_equal',
    requiredInstallmentsCents: stdInstallments,
    totalWithholdingCents: inputs.w2AndIraWithholdingCents,
    estimatedPaymentsCents: actualEstPayments,
    annualRatePct: inputs.irsUnderpaymentRatePct,
  });

  const scheduleAiPenalty = computePenaltyLedger({
    method: 'schedule_ai',
    requiredInstallmentsCents: aiInstallments,
    totalWithholdingCents: inputs.w2AndIraWithholdingCents,
    estimatedPaymentsCents: actualEstPayments,
    annualRatePct: inputs.irsUnderpaymentRatePct,
  });

  const scheduleAiPenaltySavedCents = Math.max(
    0,
    standardPenalty.totalPenaltyCents - scheduleAiPenalty.totalPenaltyCents
  );

  // December W-2 / IRA Withholding Retroactive Catch-Up Analysis
  const recommendedExtraWithholdingCents = safeHarbor.remainingForSafeHarborQ4Cents;
  const simulatedExtraWithholdingCents =
    inputs.extraDecWithholdingCents > 0
      ? Math.round(inputs.extraDecWithholdingCents)
      : recommendedExtraWithholdingCents;

  const jan15VoucherLedger = computePenaltyLedger({
    method: 'standard_equal',
    requiredInstallmentsCents: stdInstallments,
    totalWithholdingCents: inputs.w2AndIraWithholdingCents,
    estimatedPaymentsCents: [
      actualEstPayments[0],
      actualEstPayments[1],
      actualEstPayments[2],
      Math.max(actualEstPayments[3], simulatedExtraWithholdingCents),
    ],
    annualRatePct: inputs.irsUnderpaymentRatePct,
  });

  const decW2CatchUpLedger = computePenaltyLedger({
    method: 'w2_catch_up',
    requiredInstallmentsCents: stdInstallments,
    totalWithholdingCents: inputs.w2AndIraWithholdingCents + simulatedExtraWithholdingCents,
    estimatedPaymentsCents: [actualEstPayments[0], actualEstPayments[1], actualEstPayments[2], 0],
    annualRatePct: inputs.irsUnderpaymentRatePct,
  });

  const w2CatchUp = {
    recommendedExtraWithholdingCents,
    simulatedExtraWithholdingCents,
    penaltyWithoutCatchUpCents: standardPenalty.totalPenaltyCents,
    penaltyWithJan15VoucherCents: jan15VoucherLedger.totalPenaltyCents,
    penaltyWithDecW2CatchUpCents: decW2CatchUpLedger.totalPenaltyCents,
    penaltySavedByW2CatchUpVsStandardCents: Math.max(
      0,
      standardPenalty.totalPenaltyCents - decW2CatchUpLedger.totalPenaltyCents
    ),
    penaltySavedVsJan15VoucherCents: Math.max(
      0,
      jan15VoucherLedger.totalPenaltyCents - decW2CatchUpLedger.totalPenaltyCents
    ),
    perQuarterRetroactiveCreditCents: Math.round(simulatedExtraWithholdingCents / 4),
    jan15VoucherLedger,
    decW2CatchUpLedger,
  };

  const stateSafeHarbor = evaluateStateSafeHarbor(inputs, tax);

  const recommendedQ4VoucherCents = safeHarbor.remainingForSafeHarborQ4Cents;

  let recommendedActionHeadline = '';
  if (safeHarbor.deMinimisExempt) {
    recommendedActionHeadline =
      'Safe Harbor Satisfied (<$1,000 balance after withholding) — $0 Q4 1040-ES payment required.';
  } else if (safeHarbor.remainingForSafeHarborQ4Cents === 0) {
    recommendedActionHeadline =
      '2026 Federal Safe Harbor Already Met — $0 additional Jan 15, 2027 voucher required.';
  } else if (scheduleAiPenaltySavedCents > 0) {
    recommendedActionHeadline = `Pay ${formatDollarsWhole(
      recommendedQ4VoucherCents
    )} by Jan 15, 2027 & attach Form 2210 Schedule AI (saves ${formatDollarsWhole(
      scheduleAiPenaltySavedCents
    )}), OR shift ${formatDollarsWhole(
      recommendedExtraWithholdingCents
    )} into Dec W-2/IRA withholding (saves ${formatDollarsWhole(
      w2CatchUp.penaltySavedByW2CatchUpVsStandardCents
    )}).`;
  } else {
    recommendedActionHeadline = `Pay ${formatDollarsWhole(
      recommendedQ4VoucherCents
    )} by Jan 15, 2027 (or take extra Dec W-2/IRA withholding) to lock in your 2026 Safe Harbor.`;
  }

  return {
    tax,
    safeHarbor,
    scheduleAiColumns,
    scheduleAiTotalRequiredCents,
    scheduleAiMatchesFullYearIncome,
    scheduleAiIncomeDeltaCents,
    standardPenalty,
    scheduleAiPenalty,
    scheduleAiPenaltySavedCents,
    w2CatchUp,
    stateSafeHarbor,
    recommendedActionHeadline,
    recommendedQ4VoucherCents,
  };
}

/**
 * Generates an RFC 5545 .ics calendar file with 2026 Q4 (Jan 15, 2027), Dec W-2 Catch-Up,
 * and 2027 Q1–Q4 IRS Form 1040-ES + State quarterly estimated tax deadlines.
 */
export function buildEstimatedTaxIcs(inputs, report) {
  const state = getStateRule(inputs.stateCode);
  const q4Amt = formatDollarsWhole(report.recommendedQ4VoucherCents);
  const nextYearQuarterly = formatDollarsWhole(
    Math.round(
      (report.tax.totalFederalTaxCents * (report.safeHarbor.isHighIncomePriorYear ? 1.1 : 1.0)) / 4
    )
  );
  const stateNote = state.hasIncomeTax
    ? `State (${state.code} ${state.formNumber}): ${state.quarterlySplit} via ${state.portalName}.`
    : `State (${state.code}): ${state.topRateNote}.`;

  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');

  const events = [
    {
      uid: 'qtax-dec-w2-2026@quarterlytax.hanzilla.co',
      dtStart: '20261215',
      dtEnd: '20261216',
      summary: `December W-2 / IRA Withholding Catch-Up Cutoff (${inputs.scenarioName})`,
      desc: `Optional IRC 6654(g)(1) retroactive catch-up: adjust final Dec 2026 paycheck or IRA withholding by ${formatDollarsWhole(
        report.w2CatchUp.recommendedExtraWithholdingCents
      )} to eliminate Q1-Q3 Form 2210 underpayment penalties (est. savings ${formatDollarsWhole(
        report.w2CatchUp.penaltySavedByW2CatchUpVsStandardCents
      )}).`,
    },
    {
      uid: 'qtax-q4-2026@quarterlytax.hanzilla.co',
      dtStart: '20270115',
      dtEnd: '20270116',
      summary: `IRS Q4 2026 Form 1040-ES Deadline — Est. ${q4Amt}`,
      desc: `2026 Q4 Federal Estimated Tax Due (IRS Direct Pay / EFTPS). Recommended Safe Harbor Q4 payment: ${q4Amt}. ${stateNote}`,
    },
    {
      uid: 'qtax-q1-2027@quarterlytax.hanzilla.co',
      dtStart: '20270415',
      dtEnd: '20270416',
      summary: `2026 Form 1040 Filing & Q1 2027 1040-ES Due — Est. ${nextYearQuarterly}`,
      desc: `File 2026 Form 1040 (plus Form 2210 Schedule AI if applicable) and pay Q1 2027 estimated tax (${nextYearQuarterly} safe harbor benchmark). ${stateNote}`,
    },
    {
      uid: 'qtax-q2-2027@quarterlytax.hanzilla.co',
      dtStart: '20270615',
      dtEnd: '20270616',
      summary: `IRS Q2 2027 Form 1040-ES Deadline — Est. ${nextYearQuarterly}`,
      desc: `Q2 2027 Federal Estimated Tax Due. ${stateNote}`,
    },
    {
      uid: 'qtax-q3-2027@quarterlytax.hanzilla.co',
      dtStart: '20270915',
      dtEnd: '20270916',
      summary: `IRS Q3 2027 Form 1040-ES Deadline — Est. ${nextYearQuarterly}`,
      desc: `Q3 2027 Federal Estimated Tax Due. ${stateNote}`,
    },
    {
      uid: 'qtax-q4-2027@quarterlytax.hanzilla.co',
      dtStart: '20280118',
      dtEnd: '20280119',
      summary: `IRS Q4 2027 Form 1040-ES Deadline — Est. ${nextYearQuarterly}`,
      desc: `Q4 2027 Federal Estimated Tax Due (Jan 18, 2028 due to weekend & MLK Day). ${stateNote}`,
    },
  ];

  const escIcs = (s) =>
    String(s)
      .replace(/\\/g, '\\\\')
      .replace(/,/g, '\\,')
      .replace(/;/g, '\\;')
      .replace(/\n/g, '\\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//QuarterlyTaxSheet//2026-2027 IRS 1040-ES Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  for (const ev of events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${ev.uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${ev.dtStart}`,
      `DTEND;VALUE=DATE:${ev.dtEnd}`,
      `SUMMARY:${escIcs(ev.summary)}`,
      `DESCRIPTION:${escIcs(ev.desc)}`,
      'BEGIN:VALARM',
      'TRIGGER:-P7D',
      'ACTION:DISPLAY',
      `DESCRIPTION:7 days until ${escIcs(ev.summary)}`,
      'END:VALARM',
      'BEGIN:VALARM',
      'TRIGGER:-P1D',
      'ACTION:DISPLAY',
      `DESCRIPTION:Tomorrow: ${escIcs(ev.summary)}`,
      'END:VALARM',
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR', '');
  return lines.join('\r\n');
}

/**
 * 100% synthetic sample dataset matching QuarterlyTaxSheet's preloaded Lumpy Q4 RSU + 1099 Surge (MFJ) workspace.
 */
export function createSampleWorkspace() {
  const periods = [
    {
      periodId: 1,
      label: 'Period 1 (Q1)',
      dateRange: 'Jan 1 – Mar 31, 2026',
      annualizationFactor: 4.0,
      cumulativeRequiredPct: 22.5,
      dueDateIso: '2026-04-15',
      dueDateLabel: 'Apr 15, 2026',
      w2WagesCents: 3375000,
      seNetIncomeCents: 0,
      otherOrdinaryIncomeCents: 0,
      ltcgQualifiedDivCents: 0,
      shortTermInvestIncomeCents: 0,
      itemizedDeductionsCents: 1125000,
    },
    {
      periodId: 2,
      label: 'Period 2 (Q2)',
      dateRange: 'Apr 1 – May 31, 2026',
      annualizationFactor: 2.4,
      cumulativeRequiredPct: 45.0,
      dueDateIso: '2026-06-15',
      dueDateLabel: 'Jun 15, 2026',
      w2WagesCents: 2250000,
      seNetIncomeCents: 0,
      otherOrdinaryIncomeCents: 0,
      ltcgQualifiedDivCents: 0,
      shortTermInvestIncomeCents: 0,
      itemizedDeductionsCents: 750000,
    },
    {
      periodId: 3,
      label: 'Period 3 (Q3)',
      dateRange: 'Jun 1 – Aug 31, 2026',
      annualizationFactor: 1.5,
      cumulativeRequiredPct: 67.5,
      dueDateIso: '2026-09-15',
      dueDateLabel: 'Sep 15, 2026',
      w2WagesCents: 3375000,
      seNetIncomeCents: 0,
      otherOrdinaryIncomeCents: 0,
      ltcgQualifiedDivCents: 0,
      shortTermInvestIncomeCents: 0,
      itemizedDeductionsCents: 1125000,
    },
    {
      periodId: 4,
      label: 'Period 4 (Q4 Surge)',
      dateRange: 'Sep 1 – Dec 31, 2026',
      annualizationFactor: 1.0,
      cumulativeRequiredPct: 90.0,
      dueDateIso: '2027-01-15',
      dueDateLabel: 'Jan 15, 2027',
      w2WagesCents: 4500000,
      seNetIncomeCents: 13000000,
      otherOrdinaryIncomeCents: 0,
      ltcgQualifiedDivCents: 7500000,
      shortTermInvestIncomeCents: 3500000,
      itemizedDeductionsCents: 1500000,
    },
  ];

  return {
    id: 'scenario-sample-1',
    inputs: {
      scenarioName: 'Lumpy Q4 RSU + 1099 Surge (MFJ)',
      taxpayerName: 'Alex & Jordan Mercer',
      taxYear: 2026,
      filingStatus: 'mfj',
      stateCode: 'CA',
      w2WagesCents: 13500000,
      seNetIncomeCents: 13000000,
      otherOrdinaryIncomeCents: 0,
      ltcgQualifiedDivCents: 7500000,
      shortTermInvestIncomeCents: 3500000,
      otherAboveLineDeductionsCents: 850000,
      qbiDeductionCents: 0,
      standardDeductionOverrideCents: null,
      stateLocalTaxesPaidCents: 3100000,
      saltCapOverrideCents: null,
      mortgageInterestCents: 1200000,
      charitableAndOtherItemizedCents: 200000,
      isoAmtSpreadCents: 0,
      taxCreditsCents: 0,
      priorYearAgiCents: 24500000,
      priorYearTotalTaxCents: 6800000,
      priorYearFullYearResident: true,
      w2AndIraWithholdingCents: 1200000,
      estimatedPaidQ1Cents: 0,
      estimatedPaidQ2Cents: 0,
      estimatedPaidQ3Cents: 0,
      estimatedPaidQ4Cents: 0,
      irsUnderpaymentRatePct: 7.0,
      extraDecWithholdingCents: 0,
      useScheduleAiFromPeriods: true,
    },
    periods,
  };
}

/**
 * 100% synthetic high-income California $1M+ AGI trap preset (MFJ with Q4 liquidity event).
 */
export function createCaMillionTrapWorkspace() {
  const periods = [
    {
      periodId: 1,
      label: 'Period 1 (Q1)',
      dateRange: 'Jan 1 – Mar 31, 2026',
      annualizationFactor: 4.0,
      cumulativeRequiredPct: 22.5,
      dueDateIso: '2026-04-15',
      dueDateLabel: 'Apr 15, 2026',
      w2WagesCents: 10000000,
      seNetIncomeCents: 0,
      otherOrdinaryIncomeCents: 0,
      ltcgQualifiedDivCents: 0,
      shortTermInvestIncomeCents: 0,
      itemizedDeductionsCents: 625000,
    },
    {
      periodId: 2,
      label: 'Period 2 (Q2)',
      dateRange: 'Apr 1 – May 31, 2026',
      annualizationFactor: 2.4,
      cumulativeRequiredPct: 45.0,
      dueDateIso: '2026-06-15',
      dueDateLabel: 'Jun 15, 2026',
      w2WagesCents: 6666700,
      seNetIncomeCents: 0,
      otherOrdinaryIncomeCents: 0,
      ltcgQualifiedDivCents: 0,
      shortTermInvestIncomeCents: 0,
      itemizedDeductionsCents: 416700,
    },
    {
      periodId: 3,
      label: 'Period 3 (Q3)',
      dateRange: 'Jun 1 – Aug 31, 2026',
      annualizationFactor: 1.5,
      cumulativeRequiredPct: 67.5,
      dueDateIso: '2026-09-15',
      dueDateLabel: 'Sep 15, 2026',
      w2WagesCents: 10000000,
      seNetIncomeCents: 0,
      otherOrdinaryIncomeCents: 0,
      ltcgQualifiedDivCents: 0,
      shortTermInvestIncomeCents: 0,
      itemizedDeductionsCents: 625000,
    },
    {
      periodId: 4,
      label: 'Period 4 (Q4 Equity Liquidity)',
      dateRange: 'Sep 1 – Dec 31, 2026',
      annualizationFactor: 1.0,
      cumulativeRequiredPct: 90.0,
      dueDateIso: '2027-01-15',
      dueDateLabel: 'Jan 15, 2027',
      w2WagesCents: 13333300,
      seNetIncomeCents: 0,
      otherOrdinaryIncomeCents: 0,
      ltcgQualifiedDivCents: 75000000,
      shortTermInvestIncomeCents: 0,
      itemizedDeductionsCents: 833300,
    },
  ];

  return {
    id: 'scenario-ca-1m-trap',
    inputs: {
      scenarioName: 'California $1.15M AGI Trap & Q4 Equity Sale (MFJ)',
      taxpayerName: 'Taylor & Morgan Ellis',
      taxYear: 2026,
      filingStatus: 'mfj',
      stateCode: 'CA',
      w2WagesCents: 40000000,
      seNetIncomeCents: 0,
      otherOrdinaryIncomeCents: 0,
      ltcgQualifiedDivCents: 75000000,
      shortTermInvestIncomeCents: 0,
      otherAboveLineDeductionsCents: 0,
      qbiDeductionCents: 0,
      standardDeductionOverrideCents: null,
      stateLocalTaxesPaidCents: 6500000, // Subject to 2026 P.L. 119-21 phase-down to $10K floor (> $600K MAGI)
      saltCapOverrideCents: null,
      mortgageInterestCents: 1500000,
      charitableAndOtherItemizedCents: 0,
      isoAmtSpreadCents: 0,
      taxCreditsCents: 0,
      priorYearAgiCents: 38000000,
      priorYearTotalTaxCents: 9200000,
      priorYearFullYearResident: true,
      w2AndIraWithholdingCents: 8800000,
      estimatedPaidQ1Cents: 0,
      estimatedPaidQ2Cents: 0,
      estimatedPaidQ3Cents: 0,
      estimatedPaidQ4Cents: 0,
      irsUnderpaymentRatePct: 7.0,
      extraDecWithholdingCents: 0,
      useScheduleAiFromPeriods: true,
    },
    periods,
  };
}
