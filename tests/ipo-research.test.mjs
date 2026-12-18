import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load} from 'cheerio';
import {buildResearch, compare, readResearchFacts} from '../lib/ipo-research.ts';
import baseline from '../lib/research-baseline.json' with {type:'json'};

const date = '2026-12-18';
const ipo = {id:'example', name:'Example Ltd', sector:'Chemicals', high:120,
  open:'2026-12-17',close:'2026-12-21',issueType:'Hybrid',freshIssue:80,ofsIssue:20};
const report = (provider, facts) => ({provider, url:'https://example.com/' + provider,details:{researchFacts:facts}});
const row = (profile, key) => profile.metrics.find(m=>m.key===key);

test('reads full annual columns in either orientation and never treats a quota as QIB demand',()=>{
 const facts = readResearchFacts(load(
  '<table><tr><th>Period Ended</th><th>30 Sep 2026</th><th>31 Mar 2026</th></tr>'+
  '<tr><td>Profit after tax</td><td>19</td><td>(6.50)</td></tr>'+
  '<tr><td>Debt / equity</td><td>1</td><td>145%</td></tr></table>'+
  '<table><tr><th>Fiscal Year</th><th>Revenue</th></tr><tr><td>FY25</td><td>₹1,300</td></tr></table>'+
  '<table><tr><th>Category</th><th>Reservation</th></tr><tr><td>QIB</td><td>50%</td></tr></table>'));
 assert.deepEqual(facts.years,{25:{revenue:1300},26:{pat:-6.5}});
 assert.equal(facts.qib,undefined);
 const bids = readResearchFacts(load('<table><tr><th>Category</th><th>Day 1</th><th>Day 2</th></tr>'+
  '<tr><td>QIB</td><td>0×</td><td>—</td></tr><tr><td>Total</td><td>5x</td><td>6x</td></tr></table>'));
 assert.equal(bids.qib,0);
});

test('medians, direction and inclusive 10% band use comparable finite peers only',()=>{
 assert.deepEqual([80,90,110,120].map(n=>compare('roe',n,[50,250,80,120]).tone),['red','amber','amber','green']);
 assert.equal(compare('debt',0,[1,2,3]).tone,'green');
 assert.equal(compare('pe',40,[11,12,100]).tone,'red');
 assert.equal(compare('premium',-11,[0,0,0]).tone,'green');
 assert.equal(compare('cash',-2,[-10,-4,-3]).tone,'green');
 assert.equal(compare('cash',-8,[-10,-4,-3]).tone,'red');
 const sparse=compare('pat',3,[1,NaN,undefined,5]);
 assert.equal(sparse.count,2);
 assert.equal(sparse.median,undefined);
 assert.equal(sparse.tone,undefined);
 assert.equal(compare('qib',undefined,[0,0,1]).tone,undefined);
});

test('calculates all twelve metrics with consistent dates, one vote per source, and unique issuer peers',()=>{
 const current=report('current',{
  years:{24:{revenue:100,pat:1},25:{revenue:120,pat:2,net:20},
   26:{revenue:144,pat:4,net:30,borrowing:15,cash:-1,roce:12,ebitda:36}},
  pe:15,pre:80,post:60,qib:0,
  peers:[{name:'Example Limited',pe:15},{name:'One Ltd',pe:10},{name:'One Limited',pe:10},
   {name:'Two',pe:20},{name:'Three',pe:90}]
 });
 const stale=report('stale',{years:{24:{pat:1}},pe:220,pre:70,post:50});
 const r=buildResearch(ipo,[current,stale,current],date);
 assert.equal(r.year,26);
 assert.deepEqual(r.metrics.map(m=>m.value),[15,20,100,16,12,.5,-1,25,80,60,0,-25]);
 assert.equal(row(r,'pe').median,20);
 assert.equal(row(r,'pe').count,3);
 assert.equal(row(r,'holding').before,80);
 assert.equal(row(r,'premium').tone,'green');
 assert.equal(r.sources.length,2);
 assert.equal(r.provisional,true);
 assert.ok(r.offers.length>=3);
});

test('avoids invented metrics for losses, unpriced offers, and issues that have not opened',()=>{
 const future={...ipo,high:null,open:'2026-12-25',sector:'Unclassified',issueType:'OFS'};
 const r=buildResearch(future,[report('one',{years:{24:{pat:-4},26:{pat:-2}},pe:11,qib:7})],date);
 assert.equal(r.metrics.length,12);
 for (const key of ['pat','qib','pe','premium']) assert.equal(row(r,key).value,undefined);
 assert.equal(row(r,'fresh').value,0);
 assert.ok(r.metrics.every(m=>!m.tone));
 assert.equal(buildResearch({...future,issueType:'Fresh issue'},[],date).metrics[8].value,100);
});

test('all curated samples resolve to real, distinct linked records with consistent units',()=>{
 for(const [groups,records] of [[baseline.groups,baseline.companies],[baseline.historical,baseline.previous]]){
  for(const keys of Object.values(groups)){
   assert.equal(new Set(keys.map(k=>records[k].url)).size,keys.length);
   for(const key of keys)assert.match(records[key].url,/^https:\/\//);
  }
 }
 for(const offer of Object.values(baseline.previous)){
  assert.ok(offer.close<=baseline.asOf);
  for(const key of ['fresh','pre','post'])if(offer[key]!=null)assert.ok(offer[key]>=0&&offer[key]<=100);
 }
});
