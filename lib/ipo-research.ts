import type {CheerioAPI} from 'cheerio';
import type {IPO} from './ipos';
import baseline from './research-baseline.json' with {type:'json'};

type Link={name:string;url:string};
type Annual=Partial<Record<'revenue'|'pat'|'roe'|'roce'|'net'|'borrowing'|'cash'|'ebitda'|'margin'|'debt'|'pe'|'eps',number>>;
type History=Record<number,Annual>;
type Peer=Link&{years:History};
type Offer=Link&{close:string;fresh?:number;pre?:number;post?:number;qib?:number};
type Saved={years:History;pre?:number;post?:number;refs:Link[]};
export type ResearchFacts={
 years:History;pre?:number;post?:number;qib?:number;pe?:number;eps?:number;
 peers?:{name:string;pe:number}[]
};
type Source={provider:string;url:string;subscriptionUrl?:string;details:Partial<IPO>};
export type MetricKey='pe'|'revenue'|'pat'|'roe'|'roce'|'debt'|'cash'|'margin'|'fresh'|'holding'|'qib'|'premium';
export type Comparison={
 key:MetricKey;value?:number;median?:number;count:number;before?:number;beforeMedian?:number;
 note?:string;trend?:'higher'|'lower'|'near';tone?:'green'|'amber'|'red';
};
export type ResearchProfile={
 industry:string;offerIndustry:string;year?:number;date:string;metrics:Comparison[];
 annualProfit?:number;profitBase?:number;
 sources:Link[];peers:Link[];offers:Link[];peGroup?:string[];provisional:boolean;
};
const dataset: {
 asOf:string;matching:Record<string,string>;groups:Record<string,string[]>;historical:Record<string,number[]>;
 companies:Record<string,Peer>;previous:Record<string,Offer>;issuers:Record<string,Saved>
}=baseline;

const annualFields:Record<string,keyof Annual>={
 'revenue':'revenue','revenue from operations':'revenue','profit after tax':'pat','pat':'pat','ebitda':'ebitda',
 'net worth':'net','total borrowing':'borrowing','total borrowings':'borrowing',
 'cash flow operating':'cash','cash from operating activities':'cash','operating cash flow':'cash',
 'roe':'roe','return on equity':'roe','roce':'roce','return on capital employed':'roce',
 'debt equity ratio':'debt','debt equity':'debt','ebitda margin':'margin','eps':'eps','p e':'pe',
 'earning per share eps':'eps','price earning p e ratio':'pe'
};
const key=(s:string)=>s.toLowerCase().replace(/\(₹\s*(?:cr)?\)|\(x\)/gi,'').replace(/[^a-z0-9]+/g,' ').trim();
function parseNumber(value:string|undefined){
 const raw=(value||'').replace(/−/g,'-').replace(/[,\s₹%×x]/gi,'').replace(/^\(([\d.]+)\)$/,'-$1');
 if(/^[-+]?\d+(?:\.\d+)?$/.test(raw)&&Number.isFinite(+raw))return +raw;
}
function fiscalYear(s:string){
 const fy=s.match(/^(?:FY\s*(?:20)?|(?:31 Mar(?:ch)?|Mar(?:ch)? 31,?) 20)(\d{2})$/i);
 return fy?Number(fy[1]):undefined;
}

// Parse only explicitly labelled columns. Interim results, post-issue annualised
// earnings, the QIB reservation and the total bid multiple are different figures.
export function readResearchFacts($:CheerioAPI):ResearchFacts{
 const facts:ResearchFacts={years:{}};
 const put=(year:number|undefined,label:string,cell?:string)=>{
  const kind=annualFields[key(label)],value=parseNumber(cell);
  if(!kind||!year||value==null||(kind==='debt'&&cell?.includes('%')))return;
  const annual=facts.years[year]??={};
  annual[kind]??=value;
 };
 $('table').each((_,table)=>{
  const rows=$(table).find('tr').toArray().map(tr=>$(tr).children('th,td').toArray().map(cell=>$(cell).text().replace(/\s+/g,' ').trim()));
  const [headers,...data]=rows;
  if(!headers?.length)return;
  if(/^(?:period ended|kpi|line item)$/i.test(headers[0])){
   headers.forEach((h,j)=>{
    const year=fiscalYear(h);
    if(year)for(const r of data)put(year,r[0]||'',r[j]);
   });
  }
  if(headers[0]==='Fiscal Year')for(const r of data)headers.forEach((label,j)=>put(fiscalYear(r[0]||''),label,r[j]));
  if(headers[1]==='Pre IPO'&&headers[2]==='Post IPO'){
   for(const [label,a,b] of data){
    if(/^Promoter (?:holding|and promoter group)$/i.test(label)){facts.pre=parseNumber(a);facts.post=parseNumber(b)}
    if(key(label)==='p e')facts.pe=parseNumber(a);
    if(key(label)==='eps')facts.eps=parseNumber(a);
   }
  }
  if(/^EPS \(pre-issue\)/i.test(headers[0])){
   facts.eps=parseNumber(headers[1]);
   facts.pe=parseNumber(data.find(r=>/^P\/E \(pre-issue\)/i.test(r[0]))?.[1]);
   facts.pre=parseNumber(data.find(r=>/^Promoter holding \(pre-issue\)/i.test(r[0]))?.[1]);
   facts.post=parseNumber(data.find(r=>/^Promoter holding \(post-issue\)/i.test(r[0]))?.[1]);
  }
  if(headers[0]==='Category'&&headers.some(h=>/^Day \d+|^Subscribed$/i.test(h))){
   const qib=data.find(r=>/^QIB$/i.test(r[0]))?.slice(1).reverse().find(c=>/[\d.]\s*[x×]$/i.test(c));
   if(qib)facts.qib=parseNumber(qib);
  }
  if(/^Company(?: Name)?$/i.test(headers[0])){
   const column=headers.findIndex(h=>key(h)==='p e');
   if(column<0)return;
   facts.peers=data.flatMap(row=>{
    const pe=parseNumber(row[column]);
    return row[0]&&pe!=null&&pe>0?[{name:row[0],pe}]:[];
   });
  }
 });
 return facts;
}

const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n);
const round=(n:number)=>Number(n.toFixed(2));
function median(values:number[]){
 const a=[...values].sort((a,b)=>a-b),i=Math.floor(a.length/2);
 return a.length?(a[i]+a[a.length-1-i])/2:undefined;
}
function consensus(values:(number|undefined)[]){
 const candidates=values.filter(finite);
 const counts=new Map<number,number>();
 for(const n of candidates)counts.set(round(n),(counts.get(round(n))||0)+1);
 const winners=[...counts].filter(([,count])=>count===Math.max(...counts.values()));
 if(winners.length===1)return candidates.find(v=>round(v)===winners[0][0]);
 return median(candidates);
}
function growth(years:History,y:number,k:'revenue'|'pat'){
 const a=years[y-2]?.[k],b=years[y]?.[k];
 return a!=null&&a>0&&b!=null&&b>=0?(Math.sqrt(b/a)-1)*100:undefined;
}
function split(p:IPO){
 if(p.issueType==='Fresh issue')return 100;
 if(p.issueType==='OFS')return 0;
 if(p.issueType!=='Hybrid')return;
 if(p.freshIssue&&p.ofsIssue)return p.freshIssue/(p.freshIssue+p.ofsIssue)*100;
 if(p.freshShares&&p.ofsShares)return p.freshShares/(p.freshShares+p.ofsShares)*100;
}
const sectors:Record<string,string>={
 'specialty chemicals':'Chemicals','paper & paper products':'Paper','hotels & resorts':'Hotels','aerospace & defense':'Defence',
 'microfinance institutions':'Microfinance|Finance','auto components & equipments':'Auto parts','other textile products':'Textiles',
 'advertising & media agencies':'Advertising','tour, travel related services':'Travel','nbfc':'Finance',
 'gems, jewellery and watches':'Jewellery','healthcare service provider':'Hospitals|Healthcare'
};
const compactName=(s:string)=>s.toLowerCase().replace(/\b(?:limited|ipo|ltd)\b/g,'').replace(/[^a-z0-9]/g,'');

export function compare(key:MetricKey,value:number|undefined,values:(number|undefined)[],note?:string):Comparison{
 const valid=values.filter(finite);
 const mid=valid.length>=3?median(valid):undefined;
 const row:Comparison={key,value:finite(value)?round(value):undefined,median:mid==null?undefined:round(mid),count:valid.length,note};
 if(row.value==null||row.median==null)return row;
 const delta=row.value-row.median;
 const near=key==='premium'?10:Math.abs(row.median)*0.10;
 const trend=Math.abs(delta)<=near+1e-8?'near':delta>0?'higher':'lower';
 const lower=['pe','premium','debt'].includes(key);
 return {...row,trend,tone:trend==='near'?'amber':(trend==='lower')===lower?'green':'red'};
}

export function buildResearch(p:IPO,reports:Source[],today:string):ResearchProfile{
 const reference=dataset.issuers[p.id];
 const mapped=dataset.matching[p.id]||sectors[p.sector.toLowerCase()]||Object.keys(dataset.groups).find(s=>s.toLowerCase()===p.sector.toLowerCase());
 const [industry,offerIndustry=industry]=(mapped||(/^(?:—|Industry|-)$/i.test(p.sector)?'Industry pending':p.sector)).split('|');
 const peers=(dataset.groups[industry]||[]).map(s=>dataset.companies[s]).filter(r=>compactName(r.name)!==compactName(p.name));
 const offers=(dataset.historical[offerIndustry]||[]).map(s=>dataset.previous[s]).filter(r=>r.close<(p.open||today)&&compactName(r.name)!==compactName(p.name));
 const sources:Link[]=[...(reference?.refs||[])];
 const unique=[...new Map(reports.map(r=>[r.provider,r])).values()];
 const data=unique.flatMap(({provider,url,details,subscriptionUrl})=>{
  const facts=details.researchFacts;
  if(facts&&(Object.keys(facts.years).length||facts.pe||facts.pre||facts.qib!=null||facts.peers?.length))sources.push({name:provider,url});
  if(details.qib!=null&&subscriptionUrl&&subscriptionUrl!==url)sources.push({name:provider+' bids',url:subscriptionUrl});
  if(!facts&&details.qib==null)return [];
  return [{...facts,years:facts?.years||{},qib:details.qib??facts?.qib}];
 });
 if(p.issueDisclosureUrl)sources.push({name:'Offer filing',url:p.issueDisclosureUrl});
 const history:History={};
 const allYears=[...new Set([...Object.keys(reference?.years||{}),...data.flatMap(f=>Object.keys(f.years))].map(Number))];
 const y=allYears.filter(v=>v>0&&v<=Number(today.slice(2,4))&&[reference,...data].some(f=>{
  const a=f?.years[v];return a&&(a.pat!=null||a.revenue!=null||a.roe!=null||a.net!=null);
 })).sort((a,b)=>b-a)[0];
 for(const yr of allYears){
  const a:Annual=history[yr]={};
  const fields=new Set([...Object.keys(reference?.years[yr]||{}),...data.flatMap(f=>Object.keys(f.years[yr]||{}))] as (keyof Annual)[]);
  for(const field of fields){
   const values=data.map(f=>f.years[yr]?.[field]).filter(finite);
   const filing=reference?.years[yr]?.[field];
   const official=reference?.refs.some(s=>/document|draft filing|results/i.test(s.name));
   a[field]=official&&filing!=null?filing:consensus([...values,filing])??filing;
   if(filing!=null&&(field==='revenue'||field==='cash'||values.length<2))a[field]=filing;
  }
 }
 const a:Annual=history[y]||{},prior=history[y-1];
 const isTrust=/\b(?:invit|reit)\b/i.test(p.name);
 const lender=['Microfinance','Finance'].includes(industry);
 const recent=data.filter(f=>!Object.keys(f.years).length||!!f.years[y]);
 const reportedPE=consensus(recent.map(f=>f.pe??f.years[y]?.pe).filter(v=>v!=null&&v>0));
 const eps=consensus(recent.map(f=>f.eps??f.years[y]?.eps));
 const pe=p.high&&!isTrust&&(a.pat==null||a.pat>0)?reportedPE??(eps&&eps>0?p.high/eps:undefined):undefined;
 const roe=a.roe??(finite(a.pat)&&a.net&&a.net>0&&prior?.net&&prior.net>0?200*a.pat/(a.net+prior.net):undefined);
 const debt=reference?.years[y]?.debt??(finite(a.borrowing)&&a.net&&a.net>0?a.borrowing/a.net:a.debt);
 const margin=lender?undefined:finite(a.ebitda)&&a.revenue&&a.revenue>0?a.ebitda/a.revenue*100:a.margin;
 // Use a published pair. Averaging conflicting percentages can invent a holding.
 const validHolding=(v?:number)=>v!=null&&v>0&&v<=100;
 const pairs=[reference,...recent].filter(f=>validHolding(f?.pre)&&validHolding(f?.post));
 const votes=(f:typeof pairs[number])=>pairs.filter(o=>o?.pre===f?.pre&&o?.post===f?.post).length;
 const pair=pairs.sort((u,v)=>votes(v)-votes(u))[0];
 const pre=isTrust?undefined:pair?.pre??[reference,...recent].find(f=>validHolding(f?.pre))?.pre;
 const post=isTrust?undefined:pair?.post;
 const started=!!p.open&&p.open<=today;
 const provisional=started&&p.close>=today&&p.marketStatus!=='Closed';
 const qib=started?consensus(data.map(r=>r.qib).filter(v=>v!=null&&v>=0)):undefined;
 const byYear=(k:keyof Annual)=>peers.map(r=>r.years[y]?.[k]);
 // Never count the same peer once per publisher. Prefer one complete offer peer
 // table, falling back to annual earnings and dated prices from the industry set.
 const candidate=recent.map(f=>[...new Map((f.peers||[]).filter(r=>compactName(r.name)!==compactName(p.name)).map(r=>[compactName(r.name),r])).values()])
  .sort((a,b)=>b.length-a.length)[0]||[];
 const useOfferPeers=candidate.length>=3;
 const multiples=useOfferPeers?candidate.map(r=>r.pe):byYear('pe').filter((n):n is number=>finite(n)&&n>0);
 const peRow=compare('pe',pe,multiples,isTrust?'Trust units':!p.high?'Price pending':a.pat!=null&&a.pat<=0?'Loss reported':undefined);
 const base=multiples.length>=3?median(multiples):undefined;
 const premium=peRow.value!=null&&base?(peRow.value/base-1)*100:undefined;
 const holding=compare('holding',post,offers.map(r=>r.post),isTrust?'Trust units':'After pending');
 holding.before=pre;
 holding.beforeMedian=compare('holding',pre,offers.map(r=>r.pre)).median;
 const metrics:Comparison[]=[
  peRow,
  compare('revenue',growth(history,y,'revenue'),peers.map(r=>growth(r.years,y,'revenue')),'History pending'),
  compare('pat',growth(history,y,'pat'),peers.map(r=>growth(r.years,y,'pat')),a.pat!=null&&a.pat<0?'Loss reported':history[y-2]?.pat!=null&&history[y-2].pat!<=0?'Loss or zero base':'History pending'),
  compare('roe',roe,byYear('roe')),
  compare('roce',lender?undefined:a.roce,byYear('roce'),lender?'Lender':undefined),
  compare('debt',debt,byYear('debt')),
  compare('cash',a.cash,byYear('cash')),
  compare('margin',margin,byYear('margin'),lender?'Lender':undefined),
  compare('fresh',split(p),offers.map(r=>r.fresh),'Terms pending'),
  holding,
  compare('qib',qib,offers.map(r=>r.qib),started?'Awaiting bids':'Bidding pending'),
  // Normalise the peer multiples to their own median, making zero the baseline.
  compare('premium',premium,multiples.map(n=>base?(n/base-1)*100:undefined),peRow.value==null?peRow.note||'P/E pending':'Few peers')
 ];
 const link=({name,url}:Link)=>({name,url});
 return {industry,offerIndustry,year:y,date:dataset.asOf,provisional,metrics,
  annualProfit:a.pat,profitBase:history[y-2]?.pat,
  peers:peers.map(link),offers:offers.map(link),peGroup:useOfferPeers?candidate.map(r=>r.name):undefined,
  sources:[...new Map(sources.map(s=>[s.url,s])).values()]};
}
