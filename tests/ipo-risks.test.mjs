import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load} from 'cheerio';
import {registerHooks} from 'node:module';
import {riskPoints, riskFragments, summaryText} from '../lib/company-text.ts';

registerHooks({resolve(path, context, next) {
  if (context.parentURL?.endsWith('.ts') && path.startsWith('.') && !/\.(ts|json)$/.test(path)) path += '.ts';
  return next(path, context);
}});
const {readRiskList, addFilingRisks} = await import('../lib/ipo-risks.ts');

test('risk extraction keeps numbered disclosures separate from strengths and headings', () => {
  const $ = load('<h3>Strengths</h3><ul><li>Market leader</li></ul>' +
    '<h3>Risk Factors (3)</h3><div><ul><li>• 1. Limited suppliers</li><li>2) Debt fell to ₹1,200 Cr.</li>' +
    '<li>• Output fell by 8.5%.</li></ul></div><h3>Schedule</h3><ul><li>Dates</li></ul>');
  assert.deepEqual(readRiskList($), ['Limited suppliers', 'Debt fell to ₹1,200 Cr.', 'Output fell by 8.5%.']);
  const lines = load('<h2>Key risks</h2><p>Risk A<br/>Risk B</p><p>Risk C</p><h2>About</h2><p>Unrelated</p>');
  assert.deepEqual(readRiskList(lines), ['Risk A','Risk B','Risk C']);
  assert.deepEqual(riskPoints(['1. Risk A. 2. Risk B', '• Risk A\n- Risk C','—']), ['Risk A.', 'Risk B','Risk C']);
});

test('important numbers stay intact, with no changes to the original text or automatic highlighting of dates', () => {
  const samples = [
    ['Customer exposure was 82-97% in June 2026, down from 98.5% in FY25.', ['82-97%','98.5%']],
    ['Debt of ₹1,202.73 crores came due with Rs. 15 lakh and 25,15,000 shares outstanding.', ['₹1,202.73 crores','Rs. 15 lakh','25,15,000 shares']],
    ['Top 10 customers made up 45%–65% of sales over 3 years.', ['Top 10','45%–65%','3 years']],
    ['A 2.5x increase, 15 to 20 per cent exposure and a 1:3 ratio.', ['2.5x','15 to 20 per cent','1:3']],
    ['Nothing quantitative in this point.', []],
    ['See section 12.3 dated 31 March 2026.', []],
  ];
  for (const [input, expected] of samples) {
    const parts = riskFragments(input);
    assert.equal(parts.map(p => p.text).join(''),input);
    assert.deepEqual(parts.filter(p => p.marked).map(p => p.text),expected);
  }
});

test('the filing fallback only fills an empty list for the matching issue', () => {
  const example = {id:'maharaja-polyfab', open:'2026-12-22', supplement:{risks:['Some risk']}};
  addFilingRisks(example);
  assert.deepEqual(example.supplement.risks,['Some risk']);
  const other = {...example, open:'2027-01-18', supplement:{}};
  addFilingRisks(other);
  assert.equal(other.supplement.risks,undefined);
  example.supplement.risks = [];
  addFilingRisks(example);
  assert.equal(example.supplement.risks.length,5);
  assert.match(example.supplement.documents[0].url,/Maharaja-Polyfab-Limited\.pdf/);
});

test('long company descriptions end on a sentence or a marked excerpt', () => {
  assert.equal(summaryText('A short company summary.'),'A short company summary.');
  const first = 'A firm ' + 'makes products '.repeat(18) + 'in India.';
  assert.equal(summaryText(first + ' Remaining text'.repeat(55)),first);
  assert.ok(summaryText('word '.repeat(200)).endsWith('…'));
});
