// node --experimental-strip-types --test tests/ipo-gmp.test.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collectGmpReports, parseGmpAmount, parseGmpPage} from '../lib/ipo-gmp.ts';

test('preserves real zeros and signs without taking numbers from percentage-only cells',()=>{
 for(const raw of ['NA','₹—','— (0%)','--','₹-','+12.50%','₹12.5%','GMP pending','']){
  assert.equal(parseGmpAmount(raw),null,raw);
 }
 assert.equal(parseGmpAmount('GMP ₹0 (+0.00%)'),0);
 assert.equal(parseGmpAmount('−₹3 (-2.3%)'),-3);
 assert.equal(parseGmpAmount('₹-2.5'),-2.5);
 assert.equal(parseGmpAmount('+₹1,005.50'),1005.5);
});

function table(headers,values){
 return '<table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead>'+
  '<tbody><tr>'+values.map(v=>'<td>'+v+'</td>').join('')+'</tr></tbody></table>';
}

test('reads the named GMP column and skips listed rows and removed columns',()=>{
 const company='<a>Example IPO</a>';
 const headers=['IPO','Status','Price band','GMP'];
 const row=[company,'Open','<b><span>₹90 – ₹100</span><span>₹90–100</span></b>','<b>₹0</b><span>0.00%</span>'];
 const reports=parseGmpPage('InvestorTrack',table(headers,row)+table(headers,[company,'Listed · 1 Dec','₹100','₹9']));
 assert.deepEqual(reports.map(q=>[q.name,q.cap,q.value]),[['Example IPO',100,0]]);
 assert.deepEqual(parseGmpPage('IPO Master',table(['IPO','Price','GMP %'],[company,'₹100','15%'])),[]);
 assert.equal(parseGmpPage('IPO Master',table(['IPO','Price','GMP'],[company,'₹100','₹11']))[0].value,11);
 assert.equal(parseGmpPage('IPOCheckr',table(['Company','GMP'],[company,'<span>₹-3</span><span>0%</span>']))[0].value,-3);
 assert.equal(parseGmpPage('IPORise',table(['Company','GMP'],['<div class="gmp-cname">Example</div>','₹12(12%)']))[0].value,12);
 assert.equal(parseGmpPage('Demat Open',table(['Issue↕','Premium↕'],[company,'<span class="ipo-table__flat">Nil</span>']))[0].value,0);
});

test('excludes daily changes and projected prices from a card quote',()=>{
 const markup='<a class="card" href="/ipos/example"><p>Example</p><p>GMP</p>'+
  '<div><p>+₹6.50</p><span>▲2.0</span></div><p>Price</p><p>₹142</p><p>Est ₹149</p></a>';
 const [quote]=parseGmpPage('TopFund',markup);
 assert.equal(quote.value,6.5);
 assert.equal(quote.cap,142);
});

test('counts each provider once and rejects unrelated issuers, mismatched prices and conflicting duplicates',()=>{
 const ipo={name:'Example Works Ltd (EWL)',high:125};
 const quote={name:'Example Works (EWL IPO)',cap:125,value:11,provider:'A',url:'https://a.example/'};
 const reports=collectGmpReports(ipo,[quote,quote,
  {...quote,provider:'B',name:'EWL Limited'},
  {...quote,provider:'C',name:'Example Industries'},
  {...quote,provider:'D',cap:129},
  {...quote,provider:'E'},{...quote,provider:'E',value:12},
  {...quote,provider:'F',name:'EWL Limited',cap:null}]);
 assert.deepEqual(reports.map(r=>r.provider),['A','B']);
});

test('keeps closed and allotted issues, excluding listed rows and mismatched offer dates across New Year',()=>{
 const ipo={name:'Example Works',high:125,close:'2026-12-30',listing:'2027-01-04'};
 const company='<a>Example Works IPO</a>';
 const headers=['IPO','GMP today','Closes','Listing','Stage'];
 const row=[company,'₹1.5 (+1.20%)','30 Dec 2026','4 Jan 2027','Closed'];
 const reports=[
  ...parseGmpPage('Today GMP',table(headers,row)),
  ...parseGmpPage('IPO Today GMP',table(['IPO','Price band','GMP','Close','Listing','Status'],[company,'₹120–125','₹1.5 (1.2%)','30-Dec','4-Jan','Allotted'])),
  ...parseGmpPage('Bloomstreet',table(['IPO','GMP','Status','Listing'],[company,'₹99','closed','3 Jan'])),
  ...parseGmpPage('IPO GMP Status',table(['IPO','GMP','Closes'],[company,'₹30','30 Dec 2025'])),
  ...parseGmpPage('IPOView',table(['Company','GMP ↕','Close','Status'],[company,'₹70','2026-12-28','Open'])),
  ...parseGmpPage('IPO Master',table(['IPO','GMP','Dates'],[company,'₹50','28 Dec – 31 Dec 2026'])),
 ];
 assert.deepEqual(collectGmpReports(ipo,reports).map(q=>[q.provider,q.value]),[['Today GMP',1.5],['IPO Today GMP',1.5]]);
 for(const status of ['Listed','LT','Cancelled'])assert.deepEqual(parseGmpPage('Today GMP',table(headers,[...row.slice(0,4),status])),[]);
 assert.deepEqual(parseGmpPage('Today GMP',table(headers,[company,'Not quoted',...row.slice(2)])),[]);
});

test('handles board labels, trust suffixes and adjacent percentages without turning a genuine zero into NA',()=>{
 const ipo={name:'Example InvIT Trust',high:145,close:'2026-12-22',listing:'2026-12-31'};
 const wiz=table(['IPO','GMP','Issue price','Bidding','Listing'],[
  '<a>Example InvIT Trust</a><span>Allotted</span>',
  '<span><span>₹0</span><span>0.0%</span></span>','₹145','18–22 Dec','31 Dec']);
 const open=table(['IPO Name','Price Band','GMP (₹)','Est. Listing'],[
  '<a>Example InvIT Trust InvIT<span>Main</span></a>','₹145','<span>₹0</span><span>(0.00%)</span>','₹145']);
 const quotes=[...parseGmpPage('IPOwiz',wiz),...parseGmpPage('OpenIPO',open)];
 assert.deepEqual(collectGmpReports(ipo,quotes).map(q=>q.value),[0,0]);
 assert.deepEqual(parseGmpPage('IPOwiz',wiz.replace('Allotted','Listed')),[]);
 assert.deepEqual(parseGmpPage('IPOwiz',wiz.replace('₹0','—')),[]);
});

test('reads only complete IPO4U rows under a known header and excludes actual listings and placeholder prices',()=>{
 const header=table(['IPO Name','Unofficial GMP','Actual Listing','Price Band'],['Loading']);
 const row='<table hidden><tbody><tr><td><a href="/ipo-grey-market/sample">Example InvIT Trust InvIT Details GMP</a></td>'+
  '<td>₹2.75</td><td>—</td><td>₹144 - ₹145</td></tr></tbody></table>';
 const quotes=parseGmpPage('IPO4U',header+row+row.replace('—','₹149')+row.replace('₹144 - ₹145','—'));
 assert.equal(quotes.length,1);
 assert.equal(quotes[0].value,2.75);
 assert.equal(collectGmpReports({name:'Example InvIT Trust',high:145},quotes).length,1);
 assert.deepEqual(parseGmpPage('IPO4U',row),[]);
});

test('reads signed rupee amounts separately from small percentage labels on additional sites',()=>{
 const company='<a>Example</a>';
 const raw='<span>−₹1.5</span><span>1.2% of price</span>';
 const reports=[
  ...parseGmpPage('The IPO List',table(['IPO','Status','GMP'],[company,'ClosedLists 4 Jan',raw])),
  ...parseGmpPage('Alphave',table(['Company','Bidding dates','GMP ⓘ'],[company,'28 Dec – 30 DecBidding closedLists 04 Jan',raw])),
  ...parseGmpPage('IPO GMP Status',table(['IPO','GMP','GMP vs issue'],['<a>Example IPO GMP</a>','−₹1.5','−1.2%'])),
 ];
 assert.deepEqual(collectGmpReports({name:'Example',high:125,listing:'2027-01-04'},reports).map(q=>q.value),[-1.5,-1.5,-1.5]);
 assert.deepEqual(parseGmpPage('The IPO List',table(['IPO','GMP'],[company,'No GMP'])),[]);
});
