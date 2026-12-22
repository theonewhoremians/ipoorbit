import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fundamentalScore} from '../lib/fundamental-score.ts';
import {buildResearch} from '../lib/ipo-research.ts';

function profile(overrides = {}, options = {}) {
  const values = {pe:22,revenue:10,pat:10,roe:15,roce:15,debt:1,cash:80,margin:10,...overrides};
  const metrics = Object.entries(values).map(([key,value]) => ({key,value,count:3,median:20}));
  return {metrics, annualProfit:100, profitBase:70, industry:'Textiles', ...options};
}

test('ten transparent checks include the boundary for every ratio', () => {
  const r = fundamentalScore(profile());
  assert.equal(r.checks.length,10);
  assert.equal(r.score,10);
  assert.ok(r.checks.every(c => c.passed));
  assert.equal(r.outcome,'pass');
  for(const k of ['revenue','pat','roe','roce','margin','debt','pe','cash']){
    assert.equal(fundamentalScore(profile({[k]:k==='debt'?1.01:k==='pe'?22.01:1})).score,9,k);
  }
});

test('the cutoff changes the result, never the points', () => {
  const p = profile({roe:10,roce:8,margin:9});
  for (const [cutoff,outcome] of [[7,'pass'],[8,'below'],[1,'pass'],[NaN,'pass']]) {
    const r = fundamentalScore(p,cutoff);
    assert.equal(r.score,7);
    assert.equal(r.outcome,outcome);
    assert.equal(r.score,r.checks.filter(c=>c.passed).length);
  }
});

test('negative cash flow, declining profits and a steep premium trigger a review above the cutoff', () => {
  for(const fields of [{cash:-5},{cash:0},{pe:30.01},{pat:-1}]){
    const r = fundamentalScore(profile(fields));
    assert.equal(r.outcome,'review');
    assert.ok(r.score>=7);
    assert.equal(fundamentalScore(profile(fields),10).outcome,'below');
  }
  assert.equal(fundamentalScore(profile({pe:30})).outcome,'pass');
});

test('GMP, subscription, ownership, and offer mix have no influence and P/E is counted once', () => {
  const p = profile();
  const other = profile({fresh:0,qib:350,holding:94,premium:820,gmp:-300},{gmp:500,provisional:true});
  assert.deepEqual(fundamentalScore(other),fundamentalScore(p));
  assert.equal(fundamentalScore(profile({premium:85,pe:37})).score,9);
});

test('missing values and small peer groups cannot earn a score', () => {
  const few = profile();
  few.metrics.find(m=>m.key==='pe').count=2;
  for (const input of [undefined, few, profile({cash:undefined}), profile({debt:-1}), profile({pe:0}),
    profile({pat:NaN}), profile({revenue:Infinity}), profile({},{annualProfit:undefined})]) {
    const r = fundamentalScore(input);
    assert.equal(r.outcome,'pending');
    assert.equal(r.score,undefined);
  }
});

test('a loss in the starting year misses growth, while a current loss or incompatible sector stays unrated', () => {
  assert.equal(fundamentalScore(profile({pat:undefined},{profitBase:-1})).score,9);
  for(const override of [{annualProfit:0},{annualProfit:-5},{industry:'Finance'},
    {industry:'Microfinance'},{industry:'Infrastructure trusts'}]){
    assert.equal(fundamentalScore(profile({},override)).outcome,'unsupported');
    assert.equal(fundamentalScore(profile({},override)).score,undefined);
  }
});

test('annual results for new issuers retain the prospectus cash flow units and signs', () => {
  for (const [id,profit,cash] of [
    ['oswal-cables',28.929,-52.50],['conceptia-technologies',6.0299,3.68],
    ['shriram-food-industry',32.3511,88.68],['transline-technologies',70.277,-7.56],
  ]) {
    const r = buildResearch({id,sector:'Industry',name:id},[],'2026-12-22');
    assert.equal(r.annualProfit,profit);
    assert.equal(r.metrics.find(m=>m.key==='cash').value,cash);
    assert.equal(r.year,26);
    assert.equal(fundamentalScore(r).score,undefined);
  }
});
