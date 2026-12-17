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
import {selectRetailQuote} from '../../../lib/ipo-retail';
import {collectGmpReports,gmpPages,parseGmpPage,type GmpQuote} from '../../../lib/ipo-gmp';

export const dynamic='force-dynamic';
let cache:{at:number;ipos:IPO[];partial:boolean;retryGmp:boolean}|null=null;

type ProviderName='IPO Watch'|'InvestorGain'|'IPO Central';
type ProviderRow=IPOProviderRow&{provider:ProviderName};
type OfferRead={id:string;provider:'IPO Market'|ProviderName;url:string;details:Partial<IPO>};
const providerPages=[
 {provider:'IPO Watch' as const,url:'https://ipowatch.in/ipo-grey-market-premium-latest-ipo-gmp/',parse:parseIPOWatchGMP},
 {provider:'InvestorGain' as const,url:'https://www.investorgain.com/report/ipo-gmp-live/331/',parse:parseInvestorGainGMP},
 {provider:'IPO Central' as const,url:'https://ipocentral.in/ipo-discussion/',parse:parseIPOCentralGMP}
];
const providers:ProviderName[]=['IPO Watch','InvestorGain','IPO Central'];

async function fetchHTML(url:string,timeout=7000){
 const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(timeout),headers:{'User-Agent':'IPO-Orbit/1.0','Accept':'text/html'}});
 if(!response.ok)throw Error('Source unavailable');
 return response.text();
}
function nameTokens(value:string){
 return value.toLowerCase().replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').trim().split(/\s+/).filter(token=>token&&!['ipo','the','of','limited','ltd','industries','private','pvt','company','corporation','incorporated'].includes(token));
}
function nameScore(first:string,second:string){
 const a=nameTokens(first),b=nameTokens(second);
 if(!a.length||!b.length)return 0;
 if(a.join(' ' )===b.join(' '))return 1;
 const shared=a.filter(token=>b.includes(token)).length;
 if(Math.min(a.length,b.length)===1){
  const short=a.length===1?a[0]:b[0],long=a.length===1?b:a;
  return short.length>=3&&long.includes(short)?0.8:0;
 }
 return shared>=2?shared/Math.max(a.length,b.length):0;
}
function findProviderRow(name:string,provider:ProviderName,rows:ProviderRow[]){
 const matches=rows.filter(row=>row.provider===provider).map(row=>({row,score:nameScore(name,row.name)})).filter(item=>item.score>=0.66).sort((a,b)=>b.score-a.score);
 if(!matches.length||(matches[1]&&matches[1].score===matches[0].score))return undefined;
 return matches[0].row;
}
function numericConsensus(votes:IPOValueEvidence[],same:(a:number,b:number)=>boolean):{value:number|null;stats:IPOConsensus}{
 const values=votes.filter(v=>Number.isFinite(v.value));
 let best:number[]=[];
 for(const candidate of values){
  const group=values.filter(v=>same(v.value,candidate.value));
  if(group.length>best.length)best=group.map(v=>v.value);
 }
 const distinctGroups:number[][]=[];
 for(const candidate of values){
  const group=values.filter(v=>same(v.value,candidate.value)).map(v=>v.value);
  if(!distinctGroups.some(existing=>same(existing[0],group[0])))distinctGroups.push(group);
 }
 const max=best.length;
 const tied=distinctGroups.filter(group=>group.length===max).length>1;
 const chosen=max>=2&&!tied?best:values.map(v=>v.value);
 const value=values.length>=2?chosen.reduce((sum,current)=>sum+current,0)/chosen.length:null;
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
 if(fresh)return 'Fresh issue';
 if(ofs)return 'OFS';
 return null;
}

export async function GET(){
 const tracked=(items:IPO[])=>items.filter(p=>issueStatus(p)!=='Closed');
 const reply=(ipos:IPO[],updatedAt:string,mode:string,message:string)=>Response.json({
  ipos:tracked(ipos).map(p=>{
   const disclosed=applyIPOOfferDisclosure(p),disclosureReplacedSize=disclosed.sizeLabel!==p.sizeLabel,hasAverageSize=(p.sizeConsensus?.total??0)>=2;
   const offerValue=(reported:number|null|undefined,official:number|null|undefined,stats?:IPOConsensus)=>official!==reported?official:(stats?.total??0)>=2?reported:null;
   return {
    ...disclosed,
    gmp:(p.gmpConsensus?.total??0)>=2?p.gmp:null,
    size:disclosureReplacedSize?disclosed.size:hasAverageSize?p.size:null,
    sizeConsensus:disclosureReplacedSize?undefined:p.sizeConsensus,
    sizeLabel:disclosureReplacedSize?disclosed.sizeLabel:p.sizeLabel,
    issueType:disclosed.issueType!==p.issueType?disclosed.issueType:p.offerConsensus?.agreeing&&p.offerConsensus.agreeing>=2?p.issueType:null,
    freshIssue:offerValue(p.freshIssue,disclosed.freshIssue,p.freshIssueConsensus),
    ofsIssue:offerValue(p.ofsIssue,disclosed.ofsIssue,p.ofsIssueConsensus),
    freshShares:offerValue(p.freshShares,disclosed.freshShares,p.freshSharesConsensus),
    ofsShares:offerValue(p.ofsShares,disclosed.ofsShares,p.ofsSharesConsensus),
    freshIssueConsensus:disclosed.freshIssue!==p.freshIssue?undefined:p.freshIssueConsensus,
    ofsIssueConsensus:disclosed.ofsIssue!==p.ofsIssue?undefined:p.ofsIssueConsensus,
    freshSharesConsensus:disclosed.freshShares!==p.freshShares?undefined:p.freshSharesConsensus,
    ofsSharesConsensus:disclosed.ofsShares!==p.ofsShares?undefined:p.ofsSharesConsensus
   };
  }),
  updatedAt,mode,message
 },{headers:{'Cache-Control':'no-store'}});

 if(cache&&Date.now()-cache.at<(cache.partial||cache.retryGmp?30000:300000))return reply(cache.ipos,new Date(cache.at).toISOString(),cache.partial?'partial':'refreshed',cache.partial?'Partial live feed · retrying for missing source':'Auto-updates every 5 minutes · cross-checking provider figures');

 // The open feed drops closed offers. Monthly calendars retain their full schedules,
 // including IPOs that opened in the previous month and have not listed yet.
 const now=new Date();
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata'}).format(now);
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
  return source.parse(html,source.url).map(row=>({...row,provider:source.provider}));
 }));
 const quoteRequests=Promise.allSettled((Object.keys(gmpPages) as Array<keyof typeof gmpPages>).map(async provider=>
  parseGmpPage(provider,await fetchHTML(gmpPages[provider],7000))
 ));
 const [results,providerResults,calendarResults,quoteResults]=await Promise.all([feedRequests,providerRequests,calendars,quoteRequests]);
 const quotes=quoteResults.flatMap(result=>result.status==='fulfilled'?result.value:[]);
 const successful=results.filter((result):result is PromiseFulfilledResult<IPO[]>=>result.status==='fulfilled');
 const providerRows=providerResults.filter((result):result is PromiseFulfilledResult<ProviderRow[]>=>result.status==='fulfilled').flatMap(result=>result.value);

 const calendarRows=calendarResults.flatMap(result=>result.status==='fulfilled'?result.value:[]);
 if(successful.length>0||calendarRows.length>0){
  // Reuse schedules on a partial refresh, never count a cached consensus as a fresh IPO Market quote.
  const records=new Map<string,IPO>((successful.length===2?[]:(cache?.ipos??[])).map(p=>[p.id,{...p,gmp:null}]));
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
    if(row.close===current.close)current.listing??=row.listing;
    continue;
   }
   if(row.close<today)records.set(row.id,row);
  }
  // A same-day close may have a status flag before the listing date is fetched.
  const items=[...records.values()].filter(p=>issueStatus(p,now)!=='Closed'||
   (p.marketStatus!=='Listed'&&!p.listing&&p.close===today));
  for(const p of items)Object.assign(p,parseIPOIssueTypeFromLabel(p.sizeLabel||'',p.size));

  const detailTasks:Array<{id:string;provider:'IPO Market'|ProviderName;url:string}>=[];
  const taskKeys=new Set<string>();
  const addTask=(id:string,provider:'IPO Market'|ProviderName,url:string)=>{
   const key=id+'|'+provider;
   if(!taskKeys.has(key)){taskKeys.add(key);detailTasks.push({id,provider,url});}
  };
  for(const p of items){
   if(!p.open)continue;
   if(/^https:\/\/www\.ipomarket\.in\/ipo\/[a-z0-9-]+$/.test(p.source)&&!p.source.endsWith('/upcoming'))addTask(p.id,'IPO Market',p.source);
   for(const provider of providers){
    const row=findProviderRow(p.name,provider,providerRows);
    if(row?.offerUrl)addTask(p.id,provider,row.offerUrl);
   }
  }
  const offerReads:OfferRead[]=[];
  for(let start=0;start<detailTasks.length;start+=16){
   const batch=await Promise.allSettled(detailTasks.slice(start,start+16).map(async task=>{
    const details=parseIPOOfferDetails(await fetchHTML(task.url,6500),task.url);
    return {...task,details};
   }));
   for(const result of batch)if(result.status==='fulfilled')offerReads.push(result.value);
  }

  for(const p of items){
   const reads=offerReads.filter(read=>read.id===p.id);
   const market=reads.find(read=>read.provider==='IPO Market')?.details;
   if(market){
    Object.assign(p,market,{
     listing:market.listing??p.listing,gmp:p.gmp??market.gmp,
     size:market.size??p.size,sizeLabel:market.sizeLabel||p.sizeLabel,
     freshIssue:market.freshIssue??p.freshIssue,ofsIssue:market.ofsIssue??p.ofsIssue,
     freshShares:market.freshShares??p.freshShares,ofsShares:market.ofsShares??p.ofsShares,
     issueType:market.issueType??p.issueType
    });
   }
   const matched=reads.filter(read=>{
    if(read.provider==='IPO Market')return true;
    const row=findProviderRow(p.name,read.provider,providerRows);
    return row&&nameScore(p.name,row.name)>=0.8;
   });
   // A retail allocation always stays paired with its reporting provider.
   Object.assign(p,selectRetailQuote(matched));
   p.logoUrls=[...new Set(matched.flatMap(read=>read.details.logoUrls??[]))];

   const gmpQuotes:GmpQuote[]=[...quotes];
   if(p.gmp!=null)gmpQuotes.push({provider:'IPO Market',name:p.name,url:p.source,value:p.gmp});
   const sourceValues:Array<{provider:'IPO Market'|ProviderName;url:string;size:number|null;details:Partial<IPO>}>=[
    {provider:'IPO Market',url:p.source,size:p.size,details:p}
   ];
   for(const provider of providers){
    const row=findProviderRow(p.name,provider,providerRows);
    if(!row)continue;
    const read=reads.find(item=>item.provider===provider);
    if(row.gmp!=null)gmpQuotes.push({provider,name:row.name,url:row.url,value:row.gmp});
    sourceValues.push({provider,url:read?.url||row.offerUrl||row.url,size:read?.details.size??row.size,details:read?.details||{}});
   }
   const gmpEvidence=collectGmpReports(p,gmpQuotes);
   const sizeEvidence:IPOValueEvidence[]=sourceValues.filter(source=>source.size!=null&&Number.isFinite(source.size)).map(source=>({provider:source.provider,url:source.url,value:source.size!}));
   const offerEvidence:IPOOfferEvidence[]=sourceValues.map(source=>{
    const details=source.details;
    return {provider:source.provider,url:source.url,issueType:offerType(details),freshIssue:details.freshIssue??null,ofsIssue:details.ofsIssue??null,freshShares:details.freshShares??null,ofsShares:details.ofsShares??null};
   }).filter(evidence=>evidence.issueType||evidence.freshIssue!=null||evidence.ofsIssue!=null||evidence.freshShares!=null||evidence.ofsShares!=null);

   const gmpResult=numericConsensus(gmpEvidence,(a,b)=>Math.abs(a-b)<0.005);
   const sizeResult=numericConsensus(sizeEvidence,(a,b)=>Math.abs(a-b)<=Math.max(0.03,Math.max(Math.abs(a),Math.abs(b))*0.003));
   const offerTypeResult=categoryConsensus(offerEvidence.filter(evidence=>evidence.issueType).map(evidence=>({value:evidence.issueType!})));
   const freshResult=numericConsensus(offerEvidence.filter(evidence=>evidence.freshIssue!=null).map(evidence=>({provider:evidence.provider,url:evidence.url,value:evidence.freshIssue!})),(a,b)=>Math.abs(a-b)<=Math.max(0.03,Math.max(Math.abs(a),Math.abs(b))*0.003));
   const ofsResult=numericConsensus(offerEvidence.filter(evidence=>evidence.ofsIssue!=null).map(evidence=>({provider:evidence.provider,url:evidence.url,value:evidence.ofsIssue!})),(a,b)=>Math.abs(a-b)<=Math.max(0.03,Math.max(Math.abs(a),Math.abs(b))*0.003));
   const freshSharesResult=numericConsensus(offerEvidence.filter(evidence=>evidence.freshShares!=null).map(evidence=>({provider:evidence.provider,url:evidence.url,value:evidence.freshShares!})),(a,b)=>a===b);
   const ofsSharesResult=numericConsensus(offerEvidence.filter(evidence=>evidence.ofsShares!=null).map(evidence=>({provider:evidence.provider,url:evidence.url,value:evidence.ofsShares!})),(a,b)=>a===b);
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
   p.freshIssueConsensus=freshResult.stats;p.ofsIssueConsensus=ofsResult.stats;
   p.freshSharesConsensus=freshSharesResult.stats;p.ofsSharesConsensus=ofsSharesResult.stats;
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
  const retryGmp=ipos.some(p=>p.open&&p.gmp==null)&&quoteResults.some(r=>r.status==='rejected'||!r.value.length);
  cache={at:Date.now(),ipos,partial,retryGmp};
  return reply(cache.ipos,new Date(cache.at).toISOString(),partial?'partial':'refreshed',partial?'Showing cross-checked data from available sources · retrying missing feeds':'Auto-updates every 5 minutes · values use available source consensus');
 }

 // ponytail: warm-instance fallback only; use persistent storage if a durable feed history is required.
 const fallback=cache?.ipos??snapshot;
 const records=new Map(fallback.map(p=>[p.id,p]));
 for(const p of successful.flatMap(result=>result.value))records.set(p.id,p);
 return reply([...records.values()],cache?new Date(cache.at).toISOString():snapshotDate,'snapshot','Live feed partially unavailable · showing dated fallback data; retrying automatically');
}
