import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load} from 'cheerio';
import {registerHooks} from 'node:module';
import {factorPoints, factorFragments, summaryText} from '../lib/company-text.ts';
import {addStrengths, financialStrengths} from '../lib/ipo-strengths.ts';

registerHooks({resolve(path, context, next) {
  if (context.parentURL?.endsWith('.ts') && path.startsWith('.') && !/\.(ts|json)$/.test(path)) path += '.ts';
  return next(path, context);
}});
const {readCompanyFactors, addFilingRisks} = await import('../lib/ipo-risks.ts');
const {companyFallback} = await import('../lib/ipo-terms.ts');
const {parseIPOOfferDetails} = await import('../lib/ipo-feed.ts');
const url = 'https://www.ipomarket.in/ipo/test-ipo';

test('risk extraction keeps numbered disclosures separate from strengths and headings', () => {
  const $ = load('<h3>Strengths</h3><ul><li>Market leader</li></ul>' +
    '<h3>Risk Factors (3)</h3><div><ul><li>• 1. Limited suppliers</li><li>2) Debt fell to ₹1,200 Cr.</li>' +
    '<li>• Output fell by 8.5%.</li></ul></div><h3>Schedule</h3><ul><li>Dates</li></ul>');
  assert.deepEqual(readCompanyFactors($,url), {strengths:['Market leader'], strengthsUrl:url,
    risks:['Limited suppliers', 'Debt fell to ₹1,200 Cr.', 'Output fell by 8.5%.']});
  const lines = load('<h2>Key risks</h2><p>Risk A<br/>Risk B</p><p>Risk C</p><h2>About</h2><p>Unrelated</p>');
  assert.deepEqual(readCompanyFactors(lines,url).risks, ['Risk A','Risk B','Risk C']);
  assert.deepEqual(factorPoints(['1. Risk A. 2. Risk B', '• Risk A\n- Risk C','—']), ['Risk A.', 'Risk B','Risk C']);
});

test('the offer feed keeps strengths and risks separate even when different providers supply them', () => {
  const first = parseIPOOfferDetails('<h2>Strengths and risks</h2><h3>Strengths</h3><p>NA</p><h3>Risk factors</h3><ul><li>High debt</li></ul>',url);
  const other = 'https://ipowatch.in/test-ipo/';
  const second = parseIPOOfferDetails('<h3> Key strengths (2) </h3><div><p>• 1. Exports to 14 countries<br/>2) 8 plants</p><p>8 plants.</p></div><h3>Risks</h3><p>Costs</p>',other);
  const report = companyFallback([first.supplement,second.supplement]);
  assert.deepEqual(report.strengths,['Exports to 14 countries','8 plants']);
  assert.equal(report.strengthsUrl,other);
  assert.deepEqual(report.risks,['High debt']);
});

test('the financial fallback uses positive business figures with meaningful peer comparisons only', () => {
  const research = {year:26,sources:[{name:'Filing',url}],metrics:[
    {key:'revenue',count:4,value:21,median:10,tone:'green'},
    {key:'pat',count:4,value:-5,median:-10,tone:'green'},
    {key:'roe',count:4,value:8,median:9,tone:'red'},
    {key:'margin',count:4,value:19,median:5,tone:'green'},
    {key:'qib',count:4,value:60,median:15,tone:'green'},
    {key:'roce',count:2,value:15,median:8,tone:'green'},
  ]};
  const ipo = {id:'test',open:'2026-12-22',research,supplement:{risks:['Risk']}};
  addStrengths(ipo);
  assert.equal(ipo.supplement.strengths.length,2);
  assert.match(ipo.supplement.strengths[0],/21% from FY24 to FY26/);
  assert.match(ipo.supplement.strengths[1],/19% in FY26/);
  assert.deepEqual(ipo.supplement.risks,['Risk']);
  assert.deepEqual(financialStrengths({...research,sources:[]}),[]);
  ipo.supplement.strengths=['Published point'];
  addStrengths(ipo);
  assert.deepEqual(ipo.supplement.strengths,['Published point']);
});

test('a queued company profile only applies to its own unscheduled entry', () => {
  const queued = {id:'chandan-steel',open:''};
  addStrengths(queued);
  assert.match(queued.supplement.strengthsUrl,/chandansteel/);
  const other = {id:'chandan-steel',open:'2027-01-10'};
  addStrengths(other);
  assert.equal(other.supplement,undefined);
});

test('important numbers stay intact, with no changes to the original text or automatic highlighting of dates', () => {
  const samples = [
    ['Customer exposure was 82-97% in June 2026, down from 98.5% in FY25.', ['82-97%','98.5%']],
    ['Debt of ₹1,202.73 crores came due with Rs. 15 lakh and 25,15,000 shares outstanding.', ['₹1,202.73 crores','Rs. 15 lakh','25,15,000 shares']],
    ['Top 10 customers made up 45%–65% of sales over 3 years.', ['Top 10','45%–65%','3 years']],
    ['A 2.5x increase, 15 to 20 per cent exposure and a 1:3 ratio.', ['2.5x','15 to 20 per cent','1:3']],
    ['A 16+ year track record, 750+ hotel tie-ups and 3 integrated facilities.', ['16+ year','750+ hotel','3 integrated facilities']],
    ['ISO 9001:2015 certification, 2,410 branches in 23 states and 486 districts.', ['2,410 branches','23 states','486 districts']],
    ['80,000 licensed outlets, 6,962 MT and 765 kV.', ['80,000 licensed outlets','6,962 MT','765 kV']],
    ['From May 2024 to 1,139 dark stores by March 2026.', ['1,139 dark stores']],
    ['All 3 manufacturing facilities supply 2 divisions.', ['3 manufacturing facilities','2 divisions']],
    ['Nothing quantitative in this point.', []],
    ['See section 12.3 dated 31 March 2026.', []],
  ];
  for (const [input, expected] of samples) {
    const parts = factorFragments(input);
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
