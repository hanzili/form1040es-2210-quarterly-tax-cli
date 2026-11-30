#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {
  buildEstimatedTaxIcs,
  createCaMillionTrapWorkspace,
  createSampleWorkspace,
  formatCalcCsv,
  formatCalcMarkdown,
  formatCatchupCsv,
  formatCatchupMarkdown,
  formatScheduleAiCsv,
  formatScheduleAiMarkdown,
  getStateRule,
  normalizeFilingStatus,
  normalizeScenarioJson,
  runQuarterlyTaxEngine,
} from '../src/index.mjs';

const VERSION = '1.0.0';

function printHelp() {
  console.log(`form1040es v${VERSION}
Zero-dependency, 100% offline Node.js CLI for 2026 IRS Form 1040-ES Safe Harbor Proof,
Form 2210 Schedule AI 4-Period Annualized Income Installment (×4.0/×2.4/×1.5/×1.0),
IRC §6654(g)(1) December W-2/IRA Retroactive Withholding Catch-Up, 2026 P.L. 119-21
$40,000 SALT Cap, and 50-State + DC (CA 30/40/0/30 & $1M AGI Trap) checks.

USAGE:
  form1040es <command> [scenario.json] [options]

COMMANDS:
  calc <scenario.json>         Full 2026 Federal tax breakdown (brackets, P.L. 119-21 $40K SALT
                               cap, Schedule SE $184.5K OASDI cap, 3.8% NIIT, 0.9% Addl Medicare),
                               IRC §6654 Safe Harbor Proof, penalty summary & State/CA trap check
  schedule-ai <scenario.json>  IRS Form 2210 Schedule AI 4-Period Annualized Income Installment
                               (Lines 20–27) vs. Regular Method daily penalty ledger & savings
  catchup <scenario.json>      IRC §6654(g)(1) December W-2 / IRA retroactive withholding catch-up
                               simulator vs. Jan 15, 2027 Form 1040-ES voucher + CA trap check
  sample                       Emit a 100% synthetic 2026 scenario JSON starter file
                               (use --preset ca-1m or --ca-1m for the California $1M AGI trap case)

OUTPUT FORMAT OPTIONS:
  --json                       Output structured JSON
  --csv                        Output RFC 4180 CSV
  --ics                        Output RFC 5545 .ics calendar (2026 Q4, Dec Catch-Up, 2027 Q1–Q4)
  --format <fmt>               Explicit format: markdown (default), json, csv, ics
  -o, --output <path>          Write output to file instead of stdout

CALCULATION OVERRIDE OPTIONS:
  --sample                     Run command directly against the built-in synthetic 2026 sample
  --filing-status <status>     Override filing status: single, mfj, hoh, mfs
  --state <code>               Override 2-letter US state/DC code (e.g., CA, NY, TX, WA)
  --rate <pct>                 Override IRS underpayment annual interest rate % (default: 7.0)
  --extra-withholding <usd>    Simulate specific extra Dec W-2 / IRA withholding in dollars
  --salt-cap <usd>             Override 2026 P.L. 119-21 SALT cap in dollars
  --std-ded <usd>              Override 2026 standard deduction in dollars
  --fail-on-penalty            Exit with code 2 if Regular Method Form 2210 penalty > $0.00
  --fail-on-ca-trap            Exit with code 2 if California $1M ($500K MFS) AGI trap is triggered

GENERAL OPTIONS:
  -h, --help                   Show help
  -v, --version                Show version

EXAMPLES:
  form1040es calc samples/lumpy-q4-2026.json
  form1040es calc samples/lumpy-q4-2026.json --json
  form1040es calc samples/lumpy-q4-2026.json --ics -o out/2026-1040es-deadlines.ics
  form1040es schedule-ai samples/lumpy-q4-2026.json --csv -o out/form2210-schedule-ai.csv
  form1040es catchup samples/lumpy-q4-2026.json --extra-withholding 62800
  form1040es sample --ca-1m -o out/ca-1m-scenario.json`);
}

function parseFlags(argv) {
  const flags = {};
  const positionals = [];
  const booleanKeys = new Set([
    'help',
    'version',
    'json',
    'csv',
    'ics',
    'sample',
    'ca-1m',
    'fail-on-penalty',
    'fail-on-ca-trap',
  ]);

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '-h' || token === '--help') {
      flags.help = true;
    } else if (token === '-v' || token === '--version') {
      flags.version = true;
    } else if (token === '-o' || token === '--output') {
      flags.output = argv[++i];
    } else if (token === '-') {
      positionals.push('-');
    } else if (token.startsWith('--')) {
      const eqIdx = token.indexOf('=');
      if (eqIdx !== -1) {
        flags[token.slice(2, eqIdx)] = token.slice(eqIdx + 1);
      } else {
        const key = token.slice(2);
        const next = argv[i + 1];
        if (booleanKeys.has(key)) {
          if (
            next !== undefined &&
            ['true', 'false', '1', '0', 'yes', 'no'].includes(next.toLowerCase())
          ) {
            flags[key] = ['true', '1', 'yes'].includes(next.toLowerCase());
            i += 1;
          } else {
            flags[key] = true;
          }
        } else if (next === undefined || next.startsWith('-')) {
          flags[key] = true;
        } else {
          flags[key] = next;
          i += 1;
        }
      }
    } else {
      positionals.push(token);
    }
  }
  return { flags, positionals };
}

function parseNumberOption(raw, flagName, min = 0) {
  const cleaned = String(raw).replace(/[$,\s%]/g, '');
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n < min) {
    throw new RangeError(`Invalid --${flagName} "${raw}". Expected a number >= ${min}.`);
  }
  return n;
}

function resolveOutputFormat(flags, defaultFormat = 'markdown') {
  const explicit = [];
  if (flags.json) explicit.push('json');
  if (flags.csv) explicit.push('csv');
  if (flags.ics) explicit.push('ics');
  if (explicit.length > 1) {
    throw new RangeError(
      `Conflicting format flags (${explicit.map((f) => `--${f}`).join(', ')}). Specify only one.`
    );
  }
  if (explicit.length === 1) return explicit[0];

  const fmt = String(flags.format || defaultFormat).toLowerCase();
  if (!['markdown', 'md', 'json', 'csv', 'ics'].includes(fmt)) {
    throw new RangeError(
      `Invalid --format "${fmt}". Expected "markdown", "json", "csv", or "ics".`
    );
  }
  return fmt === 'md' ? 'markdown' : fmt;
}

function loadScenarioInput(positionals, flags) {
  if (flags.sample) {
    return flags['ca-1m'] ? createCaMillionTrapWorkspace() : createSampleWorkspace();
  }
  const filePath = positionals[0] || flags.input;
  if (!filePath) {
    throw new Error(
      'Provide a scenario JSON file path (or pass --sample). Run "form1040es --help" for usage.'
    );
  }
  let rawText;
  if (filePath === '-') {
    rawText = fs.readFileSync(0, 'utf8');
  } else {
    const resolved = path.resolve(filePath);
    rawText = fs.readFileSync(resolved, 'utf8');
  }
  try {
    return JSON.parse(rawText);
  } catch (err) {
    throw new SyntaxError(`Invalid JSON in "${filePath}": ${err.message}`);
  }
}

function applyOverrides(inputs, flags) {
  if (flags['filing-status'] !== undefined) {
    inputs.filingStatus = normalizeFilingStatus(flags['filing-status']);
  }
  if (flags.state !== undefined) {
    inputs.stateCode = getStateRule(flags.state).code;
  }
  if (flags.rate !== undefined) {
    inputs.irsUnderpaymentRatePct = parseNumberOption(flags.rate, 'rate', 0);
  }
  if (flags['extra-withholding'] !== undefined || flags.extra !== undefined) {
    const val = flags['extra-withholding'] ?? flags.extra;
    inputs.extraDecWithholdingCents = Math.round(
      parseNumberOption(val, 'extra-withholding', 0) * 100
    );
  }
  if (flags['salt-cap'] !== undefined) {
    inputs.saltCapOverrideCents = Math.round(parseNumberOption(flags['salt-cap'], 'salt-cap', 0) * 100);
  }
  if (flags['std-ded'] !== undefined) {
    inputs.standardDeductionOverrideCents = Math.round(
      parseNumberOption(flags['std-ded'], 'std-ded', 0) * 100
    );
  }
}

function writeOut(content, outputPath) {
  if (outputPath) {
    const resolved = path.resolve(outputPath);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    fs.writeFileSync(resolved, content, 'utf8');
  } else {
    process.stdout.write(content);
  }
}

export function runCli(argv = process.argv.slice(2)) {
  if (argv.length === 0 || argv[0] === '-h' || argv[0] === '--help' || argv[0] === 'help') {
    printHelp();
    return 0;
  }
  if (argv[0] === '-v' || argv[0] === '--version') {
    console.log(VERSION);
    return 0;
  }

  const command = argv[0].toLowerCase();
  const { flags, positionals } = parseFlags(argv.slice(1));
  if (flags.help) {
    printHelp();
    return 0;
  }

  try {
    if (command === 'sample') {
      const preset = String(flags.preset || (flags['ca-1m'] ? 'ca-1m' : 'lumpy-q4')).toLowerCase();
      let workspace;
      if (preset === 'ca-1m' || preset === 'ca1m' || preset === 'ca') {
        workspace = createCaMillionTrapWorkspace();
      } else if (preset === 'lumpy-q4' || preset === 'default' || preset === 'lumpy') {
        workspace = createSampleWorkspace();
      } else {
        throw new RangeError(`Unknown sample preset "${preset}". Expected "lumpy-q4" or "ca-1m".`);
      }

      const format = resolveOutputFormat(flags, 'json');
      let output;
      if (format === 'json') {
        output = `${JSON.stringify(workspace, null, 2)}\n`;
      } else {
        const report = runQuarterlyTaxEngine(workspace.inputs, workspace.periods);
        if (format === 'csv') {
          output = formatCalcCsv(workspace.inputs, report);
        } else if (format === 'ics') {
          output = buildEstimatedTaxIcs(workspace.inputs, report);
        } else {
          output = `${formatCalcMarkdown(workspace.inputs, report)}\n`;
        }
      }
      writeOut(output, flags.output);
      return 0;
    }

    if (command === 'calc' || command === 'calculate') {
      const format = resolveOutputFormat(flags, 'markdown');
      const raw = loadScenarioInput(positionals, flags);
      const { inputs, periods } = normalizeScenarioJson(raw);
      applyOverrides(inputs, flags);

      const report = runQuarterlyTaxEngine(inputs, periods);
      let output;
      if (format === 'json') {
        output = `${JSON.stringify({ inputs, periods, ...report }, null, 2)}\n`;
      } else if (format === 'csv') {
        output = formatCalcCsv(inputs, report);
      } else if (format === 'ics') {
        output = buildEstimatedTaxIcs(inputs, report);
      } else {
        output = `${formatCalcMarkdown(inputs, report)}\n`;
      }
      writeOut(output, flags.output);

      if (flags['fail-on-ca-trap'] && report.stateSafeHarbor.caMillionDollarTrapTriggered) {
        return 2;
      }
      if (flags['fail-on-penalty'] && report.standardPenalty.totalPenaltyCents > 0) {
        return 2;
      }
      return 0;
    }

    if (command === 'schedule-ai' || command === 'ai' || command === '2210') {
      const format = resolveOutputFormat(flags, 'markdown');
      const raw = loadScenarioInput(positionals, flags);
      const { inputs, periods } = normalizeScenarioJson(raw);
      applyOverrides(inputs, flags);

      const report = runQuarterlyTaxEngine(inputs, periods);
      let output;
      if (format === 'json') {
        output = `${JSON.stringify(
          {
            inputs,
            requiredAnnualPaymentCents: report.safeHarbor.requiredAnnualPaymentCents,
            scheduleAiTotalRequiredCents: report.scheduleAiTotalRequiredCents,
            scheduleAiMatchesFullYearIncome: report.scheduleAiMatchesFullYearIncome,
            scheduleAiIncomeDeltaCents: report.scheduleAiIncomeDeltaCents,
            scheduleAiColumns: report.scheduleAiColumns,
            standardPenalty: report.standardPenalty,
            scheduleAiPenalty: report.scheduleAiPenalty,
            scheduleAiPenaltySavedCents: report.scheduleAiPenaltySavedCents,
          },
          null,
          2
        )}\n`;
      } else if (format === 'csv') {
        output = formatScheduleAiCsv(report);
      } else if (format === 'ics') {
        output = buildEstimatedTaxIcs(inputs, report);
      } else {
        output = `${formatScheduleAiMarkdown(inputs, report)}\n`;
      }
      writeOut(output, flags.output);

      if (flags['fail-on-penalty'] && report.scheduleAiPenalty.totalPenaltyCents > 0) {
        return 2;
      }
      return 0;
    }

    if (command === 'catchup' || command === 'w2-catchup' || command === 'dec-catchup') {
      const format = resolveOutputFormat(flags, 'markdown');
      const raw = loadScenarioInput(positionals, flags);
      const { inputs, periods } = normalizeScenarioJson(raw);
      applyOverrides(inputs, flags);

      const report = runQuarterlyTaxEngine(inputs, periods);
      let output;
      if (format === 'json') {
        output = `${JSON.stringify(
          {
            inputs,
            safeHarbor: report.safeHarbor,
            w2CatchUp: report.w2CatchUp,
            stateSafeHarbor: report.stateSafeHarbor,
            recommendedActionHeadline: report.recommendedActionHeadline,
          },
          null,
          2
        )}\n`;
      } else if (format === 'csv') {
        output = formatCatchupCsv(report);
      } else if (format === 'ics') {
        output = buildEstimatedTaxIcs(inputs, report);
      } else {
        output = `${formatCatchupMarkdown(inputs, report)}\n`;
      }
      writeOut(output, flags.output);

      if (flags['fail-on-ca-trap'] && report.stateSafeHarbor.caMillionDollarTrapTriggered) {
        return 2;
      }
      if (flags['fail-on-penalty'] && report.w2CatchUp.penaltyWithDecW2CatchUpCents > 0) {
        return 2;
      }
      return 0;
    }

    throw new Error(`Unknown command "${command}". Run "form1040es --help" for usage.`);
  } catch (err) {
    console.error(`Error: ${err.message}`);
    return 1;
  }
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isDirectRun) {
  process.exitCode = runCli();
}
