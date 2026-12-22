import type {MetricKey, ResearchProfile} from './ipo-research';

export const defaultCutoff = 7;

export type FundamentalCheck = {
  label: string;
  rule: string;
  value?: number;
  unit: '%' | '×' | 'Cr';
  passed?: boolean;
};

type Result = {
  score?: number;
  outcome: 'pass' | 'review' | 'below' | 'pending' | 'unsupported';
  message: string;
  checks: FundamentalCheck[];
};

const valid = (value?: number): value is number => typeof value === 'number' && Number.isFinite(value);

function check(label: string, rule: string, value: number | undefined, unit: FundamentalCheck['unit'],
               passes: (value: number) => boolean): FundamentalCheck {
  return valid(value) ? {label, rule, value, unit, passed: passes(value)} : {label, rule, unit};
}

// The whitelist deliberately excludes subscriptions, GMP, fresh/OFS, promoter
// ownership and the premium row (the same P/E comparison would count twice).
type Input = Pick<ResearchProfile, 'metrics' | 'annualProfit' | 'profitBase' | 'industry'>;
export function fundamentalScore(report: Input | undefined, cutoff = defaultCutoff): Result {
  const metrics = new Map(report?.metrics.map(row => [row.key, row]));
  const get = (key: MetricKey) => metrics.get(key)?.value;
  if (/^(?:Finance|Microfinance|Banks?|Banking|NBFC|Insurance|Infrastructure trusts|Property trusts)$/i.test(report?.industry || '')
      || metrics.get('pe')?.note === 'Trust units' || metrics.get('roce')?.note === 'Lender') {
    return {outcome:'unsupported', message:'Financial firms and trusts need different debt and cash flow checks.', checks:[]};
  }

  const profit = report?.annualProfit;
  const cash = get('cash');
  const debt = get('debt');
  const pe = metrics.get('pe');
  const peerPE = pe && pe.count >= 3 && valid(pe.median) && pe.median > 0 ? pe.median : undefined;
  const price = valid(pe?.value) && pe.value > 0 ? pe.value : undefined;
  const profitGrowth = get('pat');
  const conversion = valid(profit) && profit > 0 && valid(cash) ? cash / profit * 100 : undefined;

  const valuation = check('IPO P/E', 'At most 10% above the peer median', price, '×',
    n => valid(peerPE) && n <= peerPE * 1.1 + 1e-8);
  if (peerPE == null) valuation.passed = undefined;
  const growth = check('Profit growth', 'At least 10% a year from a positive base', profitGrowth, '%', n => n >= 10);
  // A loss in the base year makes the growth check ineligible even if the
  // company turned profitable. Missing starting data earns no assumed result.
  if (valid(report?.profitBase) && report.profitBase <= 0) {
    growth.value = undefined;
    growth.passed = false;
    growth.rule = 'Starting profit was zero or negative';
  }
  const checks = [
    check('Net profit', 'Above zero', profit, 'Cr', n => n > 0),
    check('Revenue growth', 'At least 10% a year', get('revenue'), '%', n => n >= 10),
    growth,
    check('Return on equity', 'At least 15%', get('roe'), '%', n => n >= 15),
    check('Return on capital', 'At least 15%', get('roce'), '%', n => n >= 15),
    check('EBITDA margin', 'At least 10%', get('margin'), '%', n => n >= 10),
    check('Debt to equity', 'At most 1×', valid(debt) && debt >= 0 ? debt : undefined, '×', n => n <= 1),
    check('Operating cash flow', 'Above zero', cash, 'Cr', n => n > 0),
    check('Cash flow ÷ net profit', 'At least 80% of positive profit', conversion, '%', n => n >= 80),
    valuation,
  ];

  if (valid(profit) && profit <= 0) {
    return {outcome:'unsupported', checks, message:'No positive annual profit. P/E and cash conversion cannot be scored.'};
  }
  const missing = checks.filter(c => c.passed == null);
  if (missing.length) {
    const message = missing.length === 1 && missing[0] === valuation
      ? price == null ? 'Waiting for the IPO price and earnings multiple.' : 'At least three peer P/E values are needed.'
      : missing.length === 1 ? 'Waiting for ' + missing[0].label + '.' : missing.length + ' of 10 checks need more financial data.';
    return {outcome:'pending', checks, message};
  }

  const score = checks.filter(c => c.passed).length;
  const minimum = Number.isInteger(cutoff) && cutoff >= 1 && cutoff <= 10 ? cutoff : defaultCutoff;
  const cautions: string[] = [];
  if (valid(cash) && cash <= 0) cautions.push('Operating cash flow is zero or negative.');
  if (valid(price) && valid(peerPE) && price > peerPE * 1.5 + 1e-8) cautions.push('P/E is over 50% above peers.');
  if (valid(profitGrowth) && profitGrowth < 0) cautions.push('Annualised profit growth is negative.');
  const missed = checks.filter(c => !c.passed).map(c => c.label);
  const message = cautions.length ? cautions.join(' ') : missed.length
    ? missed.slice(0,2).join(' and ') + (missed.length > 1 ? ' missed their targets.' : ' missed its target.')
    : 'All ten financial checks passed.';
  const outcome = score < minimum ? 'below' : cautions.length ? 'review' : 'pass';
  return {score, checks, outcome, message};
}
