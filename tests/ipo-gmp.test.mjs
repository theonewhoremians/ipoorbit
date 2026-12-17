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
