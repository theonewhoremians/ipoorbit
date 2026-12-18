// node --experimental-strip-types --test tests/ipo-terms.test.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {load} from 'cheerio';
import {parseRetailQuote,selectRetailQuote} from '../lib/ipo-retail.ts';
import {applyIPOOfferDisclosure} from '../lib/ipo-offer-disclosures.ts';
import {sizeLabel,retailQuotaLabel} from '../lib/ipos.ts';

// Next resolves relative imports without extensions. Node's type stripper needs one.
registerHooks({resolve(path,context,next){
 if(context.parentURL?.endsWith('.ts')&&/^\.\.?\//.test(path)&&!/\.(ts|json)$/.test(path))path+='.ts';
 return next(path,context);
}});
const {parseOfferRows,matchIssuer,resolveTerms,fallbackSchedules,reportDate}=await import('../lib/ipo-terms.ts');
const {parseIPOOfferDetails}=await import('../lib/ipo-feed.ts');
const today='2026-12-17';
const example={name:'Lake Engineering',low:75,high:80,open:'2026-12-16',close:'2026-12-18'};
function table(rows){
 return '<table>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</table>';
}

test('retail stays with one provider, even when another quota or issue size differs',()=>{
 const details=parseRetailQuote(load(table([['Category','Shares offered'],['Retail Investors','2,00,000']])),100,'',80);
 const reports=[{provider:'A',url:'a',details},{provider:'B',url:'b',details:{retailMethod:'quota',retailQuotaSize:35,retailQuotaPercent:35}}];
 const chosen=selectRetailQuote(reports);
 assert.equal(chosen.retailQuotaSize,1.6);
 assert.equal(chosen.retailQuotaPercent,1.6);
 assert.equal(chosen.retailSource.provider,'A');
 assert.equal(selectRetailQuote(reports.slice(1)).retailQuotaSize,35);
 const vote=(provider,amount)=>({provider,url:provider,details:{retailMethod:'amount',retailQuotaSize:amount}});
 assert.equal(selectRetailQuote([vote('A',20),vote('B',30),vote('C',30)]).retailQuotaSize,30);
});

test('preserves net percentage limits, reserved categories and true zero subscriptions',()=>{
 const html=table([['Category','Shares'],['Retail','Not more than 10% of the Net Offer']])+
  table([['Category','Day 1','Day 2'],['Retail','1.20x','0.00x']]);
 const data=parseIPOOfferDetails(html);
 assert.equal(retailQuotaLabel(data),'≤10% of net issue');
 assert.equal(data.retailSubscription,0);
 const trust=parseIPOOfferDetails('<h1>Example InvIT</h1>'+table([['Investor Category','Shares'],['NII','Not less than 25% of the Net Offer']]));
 assert.equal(trust.allocationCategory,'Non-institutional');
 assert.equal(retailQuotaLabel(trust),'≥25% of net issue');
});

test('excludes net proceeds from the gross Fresh + OFS breakdown',()=>{
 const data=parseIPOOfferDetails(table([['Issue Size','₹100 Cr'],['Reserved for Market Maker','₹5 Cr'],['Fresh Issue','₹80 Cr'],['Offer for Sale','₹15 Cr']]));
 assert.equal(data.issueType,'Hybrid');
 assert.equal(data.freshIssue,null);
 assert.equal(data.ofsIssue,15);
});

test('matches the same issuer, paired price band and schedule, without averaging lots or dates',()=>{
 const reports=[{...example,lot:20,listing:'2026-12-23',allotment:'2026-12-21',retailSubscription:2},
  {...example,lot:20,listing:'2026-12-23',allotment:'2026-12-22',retailSubscription:2},
  {...example,lot:50,listing:'2026-12-29',allotment:'2026-12-21',retailSubscription:9},
  {...example,open:'2026-10-10',lot:50,listing:'2026-12-29',retailSubscription:9}];
 const p={...example,low:70,high:78};
 resolveTerms(p,reports,today);
 assert.deepEqual([p.low,p.high,p.lot,p.listing,p.allotment,p.retailSubscription],[75,80,20,'2026-12-23','2026-12-21',2]);
 assert.equal(matchIssuer('Lake',reports),undefined);
 assert.equal(matchIssuer('Lake Engineering',reports),undefined);
 assert.equal(matchIssuer('Lake Engineering Limited IPO',[example]),example);
 assert.equal(reportDate('03-Jan',today),'2027-01-03');
 assert.equal(reportDate('31 Feb',today),undefined);
});

test('fallback schedule needs corroboration and keeps a closed issue until listing',()=>{
 const markup=table([['Company','Price band','Lot','Issue size','Dates','Board'],['<a href="/calendar/sme-lake-engineering-2026-12-16">Lake Engineering</a>','₹75–80','1,600 shares','₹45.5 Cr','16 Dec – 18 Dec','SME']]);
 const index=parseOfferRows(markup,'IPOCheckr','https://www.ipocheckr.in/ipo-gmp',today);
 assert.deepEqual([index[0].lot,index[0].size,index[0].high],[1600,45.5,80]);
 assert.deepEqual(fallbackSchedules([index],today),[]);
 const other=[{...example,provider:'Example',listing:'2026-12-23',closed:true}];
 const [row]=fallbackSchedules([index,other],'2026-12-18');
 assert.equal(row.marketStatus,'Closed');
 assert.equal(row.size,null);
 assert.deepEqual(fallbackSchedules([index,other],'2026-12-23'),[]);
});

test('draft share counts are never presented as a crore amount or applied to a scheduled issue',()=>{
 const draft={id:'ultravibrant-integrated-energy',open:'',sector:'Industry',size:null};
 assert.equal(sizeLabel(applyIPOOfferDisclosure(draft)),'Up to 1,45,00,000 shares');
 assert.equal(applyIPOOfferDisclosure({...draft,open:today}).freshShares,undefined);
});
