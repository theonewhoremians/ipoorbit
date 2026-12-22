import {
 parseIPOFeed,
 parseIPOOfferDetails,
 parseIPOIssueTypeFromLabel,
 parseIPOWatchGMP,
 parseInvestorGainGMP,
 parseIPOCentralGMP,
 type IPOProviderRow
} from '../../../lib/ipo-feed';
import {snapshot,snapshotDate,issueStatus,type IPO,type IPOOfferEvidence,type IPOValueEvidence,type IPOConsensus} from '../../../lib/ipos';
import {applyIPOOfferDisclosure} from '../../../lib/ipo-offer-disclosures';
import {buildResearch} from '../../../lib/ipo-research';
import {addFilingRisks} from '../../../lib/ipo-risks';
import {addStrengths} from '../../../lib/ipo-strengths';
import {fallbackSchedules,matchIssuer,mergeReports,offerPages,parseOfferRows,resolveTerms,termsReport,companyFallback,type OfferRow} from '../../../lib/ipo-terms';
import {selectRetailQuote} from '../../../lib/ipo-retail';
import {collectGmpReports,gmpPages,parseGmpPage,type GmpQuote} from '../../../lib/ipo-gmp';

export const dynamic='force-dynamic';
let cache:{at:number;ipos:IPO[];partial:boolean;retry:boolean}|null=null;

type ProviderName='IPO Watch'|'InvestorGain'|'IPO Central'|'IPO Master';
type ProviderRow=IPOProviderRow&{provider:ProviderName};
type OfferRead={id:string;provider:'IPO Market'|ProviderName;url:string;details:Partial<IPO>};
const providerPages=[
 {provider:'IPO Watch' as const,url:'https://ipowatch.in/ipo-grey-market-premium-latest-ipo-gmp/',parse:parseIPOWatchGMP},
 {provider:'InvestorGain' as const,url:'https://www.investorgain.com/report/ipo-gmp-live/331/',parse:parseInvestorGainGMP},
 {provider:'IPO Central' as const,url:'https://ipocentral.in/ipo-discussion/',parse:parseIPOCentralGMP}
];
const providers:ProviderName[]=['IPO Watch','InvestorGain','IPO Central','IPO Master'];

async function fetchHTML(url:string,timeout=7000){
 const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(timeout),headers:{'User-Agent':'IPO-Orbit/1.0','Accept':'text/html'}});
 if(!response.ok)throw Error('Source unavailable');
 return response.text();
}
function numericConsensus(votes:IPOValueEvidence[],kind:'gmp'|'shares'|'crores'):{value:number|null;stats:IPOConsensus}{
 const values=votes.filter(v=>Number.isFinite(v.value));
 const exact=values.map(({value})=>values.filter(v=>v.value===value));
 const most=Math.max(0,...exact.map(g=>g.length));
 const repeated=exact.find(g=>g.length===most);
 if(repeated&&most>=2&&exact.every(g=>g.length<most||g[0].value===repeated[0].value)){
  return {value:repeated[0].value,stats:{agreeing:most,total:values.length}};
 }
 // Only average comparable monetary reports. Keep indivisible share counts exact.
 const same=(a:number,b:number)=>kind==='gmp'?Math.abs(a-b)<0.005:
  kind==='shares'?a===b:Math.abs(a-b)<=Math.max(0.03,Math.max(Math.abs(a),Math.abs(b))*0.003);
 const groups=values.map(({value})=>values.filter(v=>same(v.value,value)));
 const max=Math.max(0,...groups.map(g=>g.length));
 const winners=groups.filter(g=>g.length===max);
 const agreed=max>=2&&winners.every(g=>g.every(v=>winners[0].includes(v)));
 const pool=agreed?winners[0]:values;
 const value=values.length<2||kind==='shares'||(kind==='crores'&&!agreed)?null:Number((pool.reduce((sum,v)=>sum+v.value,0)/pool.length).toFixed(2));
 return {value,stats:{agreeing:max,total:values.length}};
}
function categoryConsensus(votes:Array<{value:string}>):{value:string|null;stats:IPOConsensus}{
 const counts=new Map<string,number>();
 for(const vote of votes)counts.set(vote.value,(counts.get(vote.value)||0)+1);
 const max=Math.max(0,...counts.values()),winners=[...counts].filter(([,count])=>count===max);
 return {value:max>=2&&winners.length===1?winners[0][0]:null,stats:{agreeing:max,total:votes.length}};
}
function amountLabel(value:number){return '₹'+value.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:3})+' Cr';}
function offerType(details:Partial<IPO>):string|null{
 if(details.issueType==='Fresh issue'||details.issueType==='OFS'||details.issueType==='Hybrid')return details.issueType;
 const fresh=(details.freshIssue??0)>0||(details.freshShares??0)>0;
 const ofs=(details.ofsIssue??0)>0||(details.ofsShares??0)>0;
 if(fresh&&ofs)return 'Hybrid';
 return null;
}

export async function GET(){
 const now=new Date();
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata'}).format(now);
 const tracked=(items:IPO[])=>items.filter(p=>issueStatus(p)!=='Closed');
 const reply=(ipos:IPO[],updatedAt:string,mode:string,message:string)=>Response.json({
  ipos:tracked(ipos).map(applyIPOOfferDisclosure).map(p=>{
   const item={...p,research:p.research??buildResearch(p,[],today)};
   addStrengths(item);
   return item;
  }),
  updatedAt,mode,message
 },{headers:{'Cache-Control':'no-store'}});

 if(cache&&Date.now()-cache.at<(cache.partial||cache.retry?30000:300000))return reply(cache.ipos,new Date(cache.at).toISOString(),cache.partial?'partial':'refreshed',cache.partial?'Partial live feed · retrying for missing source':'Auto-updates every 5 minutes · cross-checking provider figures');

 // The open feed drops closed offers. Monthly calendars retain their full schedules,
 // including IPOs that opened in the previous month and have not listed yet.
 const [year,month]=today.split('-').map(Number);
 const calendars=Promise.allSettled([0,1].map(async offset=>{
  const first=new Date(Date.UTC(year,month-1-offset,1));
  const slug=first.toLocaleDateString('en-US',{timeZone:'UTC',month:'long'}).toLowerCase()+'-'+first.getUTCFullYear();
  const source='https://www.ipomarket.in/ipo-calendar/'+slug;
  return parseIPOFeed(await fetchHTML(source,8500),source);
 }));
 const feedRequests=Promise.allSettled(['upcoming','open'].map(async kind=>{
  const source='https://www.ipomarket.in/ipo/'+kind;
  const html=await fetchHTML(source,12000);
  return parseIPOFeed(html,source);
 }));
 const providerRequests=Promise.allSettled(providerPages.map(async source=>{
  const html=await fetchHTML(source.url,9000);
  const rows=source.parse(html,source.url).map(row=>({...row,provider:source.provider}));
  const terms=source.provider==='InvestorGain'?parseOfferRows(html,source.provider,source.url,today):[];
  return {rows,terms};
 }));
 const quoteRequests=Promise.allSettled((Object.keys(gmpPages) as Array<keyof typeof gmpPages>).map(async provider=>{
  const url=gmpPages[provider],html=await fetchHTML(url);
  const terms=['IPOCheckr','IPORise','TopFund'].includes(provider)?parseOfferRows(html,provider,url,today):[];
  return {quotes:parseGmpPage(provider,html),terms};
 }));
 const offerRequests=Promise.allSettled(Object.entries(offerPages).map(async ([provider,url])=>
  parseOfferRows(await fetchHTML(url),provider,url,today)
 ));
 const [results,providerResults,calendarResults,quoteResults,offerResults]=await Promise.all([feedRequests,providerRequests,calendars,quoteRequests,offerRequests]);
 const quotes=quoteResults.flatMap(result=>result.status==='fulfilled'?result.value.quotes:[]);
 const directories=[...providerResults,...quoteResults].flatMap(r=>r.status==='fulfilled'?[r.value.terms]:[])
  .concat(offerResults.flatMap(r=>r.status==='fulfilled'?[r.value]:[])).filter(rows=>rows.length);
 const successful=results.filter((result):result is PromiseFulfilledResult<IPO[]>=>result.status==='fulfilled');
 const providerRows:ProviderRow[]=providerResults.flatMap(r=>r.status==='fulfilled'?r.value.rows:[]);
 const calendarRows=calendarResults.flatMap(result=>result.status==='fulfilled'?result.value:[]);
 const backup=successful.length<2||calendarResults.some(r=>r.status==='rejected')?fallbackSchedules(directories,today):[];
 if(successful.length>0||calendarRows.length>0||backup.length){
  const records=new Map<string,IPO>();
  for(const p of successful.flatMap(result=>result.value)){
   const old=records.get(p.id);
   if(old?.open&&!p.open)continue;
   records.set(p.id,old?{...old,...p,size:p.size??old.size,sizeLabel:p.sizeLabel||old.sizeLabel,lot:p.lot??old.lot}:p);
  }
  const bySource=new Map([...records.values()].map(p=>[p.source,p]));
  for(const row of calendarRows){
   if(!row.open||!row.close||!row.listing||row.listing<=today||row.open>row.close||row.close>=row.listing)continue;
   const current=bySource.get(row.source)??records.get(row.id);
   if(current?.open){
    if(row.close===current.close){current.listing??=row.listing;current.lot??=row.lot;current.low??=row.low;current.high??=row.high}
    continue;
   }
   if(row.close<today||successful.length<2)records.set(row.id,row);
  }
  for(const row of backup){
   if(records.has(row.id)||matchIssuer(row.name,[...records.values()])||[...records.values()].some(p=>matchIssuer(p.name,[row])))continue;
   records.set(row.id,row);
  }
  // A same-day close may have a status flag before the listing date is fetched.
  const items=[...records.values()].filter(p=>issueStatus(p,now)!=='Closed'||
   (p.marketStatus!=='Listed'&&!p.listing&&p.close===today));
  for(const p of items)Object.assign(p,parseIPOIssueTypeFromLabel(p.sizeLabel||'',p.size));

  const lookup=new Map<string,Map<string,OfferRow>>();
  const detailTasks:Omit<OfferRead,'details'>[]=[];
  for(const p of items){
   if(!p.open)continue;
   const sources=new Map<string,OfferRow>();
   lookup.set(p.id,sources);
   for(const provider of providers){
    const row=matchIssuer(p.name,providerRows.filter(r=>r.provider===provider));
    if(row)sources.set(provider,row);
   }
   for(const directory of directories){
    const row=matchIssuer(p.name,directory);
    if(!row||(row.open&&row.open!==p.open)||(row.close&&p.close&&row.close!==p.close))continue;
    const old=sources.get(row.provider);
    const merged=mergeReports(old,row);
    if(old?.url&&row.subscriptionUrl)merged.url=old.url;
    sources.set(row.provider,merged);
   }
   if(/^https:\/\/www\.ipomarket\.in\/ipo\/[a-z0-9-]+$/.test(p.source)&&!p.source.endsWith('/upcoming'))detailTasks.push({id:p.id,provider:'IPO Market',url:p.source});
   for(const provider of providers){
    const url=sources.get(provider)?.offerUrl;
    if(url)detailTasks.push({id:p.id,provider,url});
   }
  }
  // Slow or unavailable publishers should not block every subsequent batch.
  const offerReads:OfferRead[]=[];
  let next=0;
  await Promise.all(Array.from({length:Math.min(16,detailTasks.length)},async()=>{
   while(next<detailTasks.length){
    const task=detailTasks[next++];
    try{
     const details=parseIPOOfferDetails(await fetchHTML(task.url,5500),task.url);
     offerReads.push({...task,details});
    }catch{ /* Keep the directory's figures when a detail page is unavailable. */ }
   }
  }));

  for(const p of items){
   const reads=offerReads.filter(r=>r.id===p.id&&(!r.details.open||r.details.open===p.open)&&(!r.details.close||r.details.close===p.close));
   const market=reads.find(r=>r.provider==='IPO Market')?.details;
   const primary=mergeReports<Partial<IPO>>(p,market);
   p.issuerCin=primary.issuerCin;p.marketStatus=primary.marketStatus;
   p.close ||= primary.close||'';
   const gmpQuotes:GmpQuote[]=[...quotes];
   const marketGmp=p.gmp??market?.gmp;
   if(marketGmp!=null)gmpQuotes.push({provider:'IPO Market',name:p.name,url:p.source,value:marketGmp});
   const sourceValues:Array<{provider:string;url:string;size:number|null;details:Partial<IPO>;subscriptionUrl?:string}>=[
    ...(p.source.startsWith('https://www.ipomarket.in/')?[{provider:'IPO Market',url:p.source,size:primary.size??null,details:primary}]:[])
   ];
   for(const [provider,row] of lookup.get(p.id)??[]){
    const read=reads.find(item=>item.provider===provider);
    const details=mergeReports<Partial<IPO>>(row,read?.details);
    if(row.qib!=null)details.qib=row.qib;
    if(row.retailSubscription!=null)details.retailSubscription=row.retailSubscription;
    if(row.gmp!=null)gmpQuotes.push({provider,name:row.name,url:row.url,value:row.gmp,cap:details.high});
    sourceValues.push({provider,url:read?.url||row.url,size:details.size??null,details,subscriptionUrl:row.subscriptionUrl});
   }
   if(p.id==='ndr-invit-trust'&&p.open==='2026-12-18'){
    sourceValues.push({provider:'Offer document',url:'https://www.icicisecurities.com/console/uploads/actual/NDR-INVIT-TRUST---OFFER-DOCUMENT_1796926291_81.pdf',size:750,
     details:{allocationCategory:'Non-institutional',retailQuotaSize:187.5,retailQuotaPercent:25,retailBasis:'total',retailBound:'minimum',retailMethod:'quota'}});
   }
   if(p.open){
    const reports=sourceValues.map(termsReport);
    resolveTerms(p,reports,today);
    const eligible=sourceValues.filter(s=>!p.high||!s.details.high||s.details.high===p.high);
    const isTrust=/\b(?:InvIT|REIT)\b/i.test(p.name);
    const allocation=eligible.filter(s=>!!s.details.allocationCategory===isTrust);
    Object.assign(p,selectRetailQuote(allocation));
    if(isTrust)p.retailSubscription=null;
    p.termsEvidence=reports.filter(r=>r.high||r.lot||r.open||r.close||r.listing||r.allotment||r.retailSubscription!=null||r.retailQuotaPercent!=null||r.retailQuotaSize!=null);
    p.supplement=companyFallback(eligible.map(s=>s.details.supplement));
    addFilingRisks(p);
    if(p.supplement.about){
     const words=p.name.toLowerCase().split(/[^a-z0-9]+/).filter(w=>w.length>=3);
     const intro=p.supplement.about.toLowerCase().replace(/[^a-z0-9]/g,'');
     if(!words.some(w=>intro.includes(w)))delete p.supplement.about;
    }
    p.logoUrls=[...new Set(eligible.flatMap(s=>s.details.logoUrls??[]))];
   }
   const comparable=sourceValues.filter(s=>!p.high||!s.details.high||s.details.high===p.high);
   const gmpEvidence=collectGmpReports(p,gmpQuotes);
   const sizeEvidence:IPOValueEvidence[]=comparable.filter(source=>source.size!=null&&source.size>0&&Number.isFinite(source.size)).map(source=>({provider:source.provider,url:source.url,value:source.size!}));
   const offerEvidence:IPOOfferEvidence[]=comparable.map(source=>{
    const details=source.details;
    return {provider:source.provider,url:source.url,issueType:offerType(details),freshIssue:details.freshIssue??null,ofsIssue:details.ofsIssue??null,freshShares:details.freshShares??null,ofsShares:details.ofsShares??null};
   }).filter(evidence=>evidence.issueType||evidence.freshIssue!=null||evidence.ofsIssue!=null||evidence.freshShares!=null||evidence.ofsShares!=null);

   const gmpResult=numericConsensus(gmpEvidence,'gmp');
   const sizeResult=numericConsensus(sizeEvidence,'crores');
   const offerTypeResult=categoryConsensus(offerEvidence.filter(evidence=>evidence.issueType).map(evidence=>({value:evidence.issueType!})));
   const component=(field:'freshIssue'|'ofsIssue'|'freshShares'|'ofsShares')=>numericConsensus(
    offerEvidence.flatMap(e=>e[field]==null?[]:[{provider:e.provider,url:e.url,value:e[field]}]),
    field.endsWith('Shares')?'shares':'crores');
   const freshResult=component('freshIssue'),ofsResult=component('ofsIssue');
   const freshSharesResult=component('freshShares'),ofsSharesResult=component('ofsShares');
   const freshKnown=freshResult.value!=null||freshSharesResult.value!=null,ofsKnown=ofsResult.value!=null||ofsSharesResult.value!=null;
   const freshPositive=(freshResult.value??0)>0||(freshSharesResult.value??0)>0,ofsPositive=(ofsResult.value??0)>0||(ofsSharesResult.value??0)>0;
   const inferredType=freshKnown&&ofsKnown?(freshPositive&&ofsPositive?'Hybrid':freshPositive?'Fresh issue':ofsPositive?'OFS':null):null;
   const issueType=offerTypeResult.value||inferredType;
   const offerAgreeing=Math.max(offerTypeResult.stats.agreeing,freshResult.stats.agreeing,ofsResult.stats.agreeing,freshSharesResult.stats.agreeing,ofsSharesResult.stats.agreeing);
   const offerTotal=Math.max(offerTypeResult.stats.total,offerEvidence.length);

   p.gmpEvidence=gmpEvidence;p.gmpConsensus=gmpResult.stats;
   p.gmp=gmpResult.value==null?null:Number(gmpResult.value.toFixed(2));
   p.sizeEvidence=sizeEvidence;p.sizeConsensus=sizeResult.stats;p.size=sizeResult.value;
   p.sizeLabel=sizeResult.value!=null?amountLabel(sizeResult.value):sizeEvidence.length>1?'Waiting for comparable issue-size figures':sizeEvidence.length===1?'Awaiting another issue-size report':undefined;
   p.offerEvidence=offerEvidence;p.offerConsensus={agreeing:offerAgreeing,total:offerTotal};
   p.issueType=issueType;
   p.freshIssue=freshResult.value;p.ofsIssue=ofsResult.value;
   p.freshShares=freshSharesResult.value;p.ofsShares=ofsSharesResult.value;
   // With the gross size and structure confirmed, use the complementary component
   // instead of mixing a net amount with a gross one or averaging rounded splits.
   if(p.size!=null&&issueType==='Fresh issue'){p.freshIssue=p.size;p.ofsIssue=null}
   if(p.size!=null&&issueType==='OFS'){p.ofsIssue=p.size;p.freshIssue=null}
   if(p.size!=null&&issueType==='Hybrid'){
    const total=p.size;
    const splits=offerEvidence.filter(e=>e.issueType==='Hybrid'&&e.freshIssue!=null&&e.ofsIssue!=null&&Math.abs(e.freshIssue+e.ofsIssue-total)<0.011);
    if(splits.length&&(p.freshIssue==null||p.ofsIssue==null||Math.abs(p.freshIssue+p.ofsIssue-total)>0.011)){
     const pair=splits.find(e=>e.ofsIssue===p.ofsIssue||e.freshIssue===p.freshIssue);
     if(pair){p.freshIssue=pair.freshIssue;p.ofsIssue=pair.ofsIssue}
    }
    if(p.freshIssue==null&&p.ofsIssue!=null&&p.ofsIssue<total)p.freshIssue=Number((total-p.ofsIssue).toFixed(2));
    if(p.ofsIssue==null&&p.freshIssue!=null&&p.freshIssue<total)p.ofsIssue=Number((total-p.freshIssue).toFixed(2));
   }
   p.freshIssueConsensus=freshResult.stats;p.ofsIssueConsensus=ofsResult.stats;
   p.freshSharesConsensus=freshSharesResult.stats;p.ofsSharesConsensus=ofsSharesResult.stats;
   p.research=buildResearch(applyIPOOfferDisclosure(p),comparable,today);
  }

  // A directory may retain a placeholder alongside the full record for the same offer.
  const offers=new Map<string,IPO>();
  const quality=(item:IPO)=>Number(item.gmp!=null)*2+Number(item.lot!=null);
  for(const p of items){
   const key=p.issuerCin&&p.open&&p.close?[p.issuerCin,p.open,p.close].join('|'):p.id;
   const existing=offers.get(key);
   if(!existing||quality(p)>quality(existing))offers.set(key,p);
  }
  const partial=successful.length<2||calendarResults.some(result=>result.status==='rejected');
  const ipos=[...offers.values()];
  // Cached aggregates are fallbacks only, never a new vote from IPO Market.
  if(partial)for(const old of cache?.ipos??[])if(!records.has(old.id)&&!ipos.some(p=>p.source===old.source))ipos.push(old);
  const retryGmp=ipos.some(p=>p.open&&p.gmp==null)&&quoteResults.some(r=>r.status==='rejected'||!r.value.quotes.length);
  const retryTerms=ipos.some(p=>p.open&&(!p.size||!p.high||!p.lot||!p.issueType||!p.listing||p.retailQuotaPercent==null))
   &&(offerResults.some(r=>r.status==='rejected')||offerReads.length<detailTasks.length);
  cache={at:Date.now(),ipos,partial,retry:retryGmp||retryTerms};
  return reply(cache.ipos,new Date(cache.at).toISOString(),partial?'partial':'refreshed',partial?'Showing cross-checked data from available sources · retrying missing feeds':'Auto-updates every 5 minutes · values use available source consensus');
 }

 // ponytail: warm-instance fallback only; use persistent storage if a durable feed history is required.
 const fallback=cache?.ipos??snapshot;
 const records=new Map(fallback.map(p=>[p.id,p]));
 for(const p of successful.flatMap(result=>result.value))records.set(p.id,p);
 return reply([...records.values()],cache?new Date(cache.at).toISOString():snapshotDate,'snapshot','Live feed partially unavailable · showing dated fallback data; retrying automatically');
}
