import {load} from 'cheerio';
import {issuerKey} from './ipo-gmp';
import type {IPO,TermsReport,CompanySupplement} from './ipos';

export const offerPages={
 'IPO Watch':'https://ipowatch.in/upcoming-ipo-list',
 'IPO Master':'https://ipomaster.net/ipo-subscription',
 'InvestorGain':'https://www.investorgain.com/report/ipo-subscription-live/333/all/',
 'IPOCheckr':'https://www.ipocheckr.in/ipo-subscription-status',
 'IPORise':'https://www.iporise.com/ongoing-ipo',
} as const;

export type OfferRow=TermsReport & {name:string;size?:number|null;offerUrl?:string;board?:string;gmp?:number|null;closed?:boolean};
export const clean=(s:string)=>s.replace(/\s+/g,' ').trim();
const positive=(raw:string)=>{
 const n=Number(raw.replace(/[,₹\s]/g,'').replace(/(?:shares?|units?|cr\.?)$/i,''));
 return n>0&&Number.isFinite(n)?n:undefined;
};
export function priceBand(raw:string){
 const m=raw.replace(/[,₹\s]/g,'').match(/^(\d+(?:\.\d+)?)(?:(?:–|-|to)(\d+(?:\.\d+)?))?(?:pershare|perunit)?$/i);
 if(!m)return {};
 const low=Number(m[1]),high=Number(m[2]||m[1]);
 return low>0&&low<=high?{low,high}:{};
}

// For short dates in live directories, choose the nearest year, including Dec/Jan offers.
export function reportDate(raw:string,today:string){
 const date=clean(raw).replace(/(\d)(?:st|nd|rd|th)\b/ig,'$1').replace(/-/g,' ');
 const m=date.match(/^(\d{1,2}) ([a-z]{3,9}|\d{1,2})(?: (\d{4}))?$/i);
 if(!m)return;
 const month=Number(m[2])||1+['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(m[2].slice(0,3).toLowerCase());
 const year=Number(today.slice(0,4));
 const options=m[3]?[Number(m[3])]:[year,year+1,year-1];
 return options.map(y=>[y,String(month).padStart(2,'0'),m[1].padStart(2,'0')].join('-'))
  .filter(d=>Number.isFinite(Date.parse(d))&&new Date(d).toISOString().startsWith(d))
  .sort((a,b)=>Math.abs(Date.parse(a)-Date.parse(today))-Math.abs(Date.parse(b)-Date.parse(today)))[0];
}

export function parseOfferRows(html:string,provider:string,url:string,today:string):OfferRow[]{
 const $=load(html),result:OfferRow[]=[];
 if(provider==='TopFund'){
  $('a.grid[href^="/ipos/"]').each((_,row)=>{
   const parts=$(row).find('p').map((_,p)=>clean($(p).text())).get();
   const field=(label:string)=>parts.find(s=>s.startsWith(label+': '))?.slice(label.length+2)||'';
   const open=reportDate(field('Open'),today),close=reportDate(field('Close'),today);
   if(!open||!close||!parts[0])return;
   result.push({provider,url,name:parts[0],sector:parts[1],open,close,listing:reportDate(field('List'),today),
    ...priceBand(parts.find(s=>s.startsWith('₹'))||''),lot:positive(field('Lot'))});
  });
  return result;
 }
 $('table').each((_,table)=>{
  const rows=$(table).find('tr');
  const headers=rows.first().children('th,td').map((_,c)=>clean($(c).text().replace(/[▲▼]/g,'')).toLowerCase()).get();
  const nameCol=headers.findIndex(h=>/^(?:ipo|company|name)$/.test(h));
  if(nameCol<0)return;
  rows.slice(1).each((_,tr)=>{
   const cells=$(tr).children('td,th').not('.mob-accordion-cell');
   if(cells.length!==headers.length)return;
   const field=(label:string)=>{const i=headers.indexOf(label);return i<0?'':clean(cells.eq(i).text())};
   if(/^listed/i.test(field('status')))return;
   const company=cells.eq(nameCol),link=company.find('a[href]').first();
   const name=clean(link.text()||company.find('.gmp-cname').text());
   if(!name)return;
   const date=(key:string)=>reportDate(field(key),today);
   const terms:OfferRow={provider,url,name};
   if(provider==='InvestorGain'&&company.find('.badge').toArray().some(el=>clean($(el).text())==='C'))terms.closed=true;
   if(provider==='IPORise'&&company.find('.status-closed').length)terms.closed=true;
   const href=link.attr('href');
   if(href&&provider==='IPOCheckr'&&/^\/calendar\/(?:sme|mainboard)-[a-z0-9-]+$/.test(href)){
    terms.url=new URL(href,url).href;
   }
   if(href&&['IPO Watch','IPO Master'].includes(provider)){
    try{
     const target=new URL(href,url);
     const path=provider==='IPO Watch'?/^\/[a-z0-9-]+-ipo-details\/?$/:/^\/ipos\/[a-z0-9-]+\/?$/;
     if(target.origin===new URL(url).origin&&path.test(target.pathname))terms.offerUrl=target.origin+target.pathname;
    }catch{return}
   }
   Object.assign(terms,priceBand(field('price band')));
   if(field('lot'))terms.lot=positive(field('lot'));
   if(field('issue size')||field('ipo size'))terms.size=positive(field('issue size')||field('ipo size'));
   if(field('board'))terms.board=field('board');
   const range=field('dates').split(/\s+[-–]\s+/);
   terms.open=date('open')||reportDate(range[0],today);
   terms.close=date('close')||date('closing date')||reportDate(range[1]||'',today);
   terms.listing=date('listing')||reportDate(field('dates').match(/^Listing (.+)$/i)?.[1]||'',today);
   terms.allotment=date('boa dt');
   const retail=(field('rii')||field('retail')).match(/^(\d+(?:\.\d+)?)\s*[x×]?$/i);
   const qib=field('qib').match(/^(\d+(?:\.\d+)?)\s*[x×]?$/i);
   if(qib){
    terms.qib=Number(qib[1]);
    terms.subscriptionUrl=url;
   }
   if(retail){
    terms.retailSubscription=Number(retail[1]);
    terms.subscriptionUrl=url;
   }
   if(terms.size||terms.open||terms.high||terms.lot||terms.qib!=null||terms.retailSubscription!=null||terms.offerUrl)result.push(terms);
  });
 });
 return result;
}

export function matchIssuer<T extends {name:string}>(name:string,rows:T[]){
 const key=issuerKey(name);
 if(!key)return;
 const exact=rows.filter(row=>issuerKey(row.name)===key);
 if(exact.length)return exact.length===1?exact[0]:undefined;
 // A few directories explicitly shorten these issuer names.
 const alias=key==='ecofuel systems india'?'ecofuel systems':issuerKey(name.match(/\(([^)]+)\)$/)?.[1]||'');
 if(alias.length<3)return;
 const candidates=rows.filter(row=>issuerKey(row.name)===alias);
 return candidates.length===1?candidates[0]:undefined;
}

// On a calendar outage, require two publishers to identify the same scheduled
// offer. These rows only seed the schedule and never provide an extra vote.
export function fallbackSchedules(directories:OfferRow[][],today:string):IPO[]{
 const schedules:IPO[]=[];
 const index=directories.find(rows=>rows[0]?.provider==='IPOCheckr'&&rows.some(r=>r.board));
 for(const row of index||[]){
  if(!row.board||!['Mainboard','SME'].includes(row.board)||!row.url.includes('/calendar/'))continue;
  const others=directories.filter(rows=>rows[0]?.provider!==row.provider)
   .map(rows=>matchIssuer(row.name,rows)).filter((r):r is OfferRow=>!!r?.open&&!!r?.close&&r.open<=r.close&&
    (!row.open||row.open===r.open)&&(!row.close||row.close===r.close)&&(!row.high||!r.high||r.high===row.high));
  const first=others.find(r=>row.open||others.some(s=>s.provider!==r.provider&&s.open===r.open&&s.close===r.close));
  if(!first?.open||!first.close)continue;
  const listing=mode(others.filter(r=>r.open===first.open&&r.close===first.close&&r.listing&&r.listing>first.close!).map(r=>r.listing!),row.listing);
  if((listing&&listing<=today)||(first.close<today&&!listing))continue;
  const name=row.name.replace(/ Trust InvIT$/i,' Trust');
  const closed=others.some(r=>r.close===first.close&&r.closed);
  schedules.push({id:name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''),name,board:row.board,source:row.url,
   open:first.open,close:first.close,listing,marketStatus:closed?'Closed':undefined,low:null,high:null,size:null,lot:null,sector:'Industry'});
 }
 return schedules;
}

// Keep one report per site, even when its directory, timeline and offer page all have the same value.
export function mergeReports<T extends object>(...parts:(T|undefined)[]):T{
 const result={} as T;
 for(const part of parts)if(part){
  for(const key of Object.keys(part) as (keyof T)[]){
   const value=part[key];
   if(value!=null&&value!=='')result[key]=value;
  }
 }
 return result;
}

export function termsReport({provider,url,subscriptionUrl,details}:{provider:string;url:string;subscriptionUrl?:string;details:Partial<IPO>}):TermsReport {
 const {low,high,lot,open,close,allotment,listing,sector,retailQuotaSize,retailQuotaPercent,retailBound,retailBasis,retailMethod,retailSubscription,allocationCategory}=details;
 return {provider,url,subscriptionUrl,low,high,lot,open,close,allotment,listing,sector,retailQuotaSize,retailQuotaPercent,retailBound,retailBasis,retailMethod,retailSubscription,allocationCategory};
}

export function companyFallback(sources:(CompanySupplement|undefined)[]):CompanySupplement {
 const documents=sources.flatMap(s=>s?.documents||[]);
 const strengthsSource=sources.find(s=>s?.strengths?.length);
 return {
  about:sources.find(s=>s?.about)?.about,
  strengths:strengthsSource?.strengths,
  strengthsUrl:strengthsSource?.strengthsUrl,
  risks:sources.find(s=>s?.risks?.length)?.risks,
  financials:sources.find(s=>s?.financials?.length)?.financials,
  documents:[...new Map(documents.map(d=>[d.url,d])).values()].slice(0,6)
 };
}

function mode<T>(values:T[],fallback?:T){
 const counts=new Map<T,number>();
 for(const value of values)counts.set(value,(counts.get(value)||0)+1);
 const best=Math.max(0,...counts.values());
 const winners=[...counts.keys()].filter(k=>counts.get(k)===best);
 return winners.length===1?winners[0]:fallback;
}

export function resolveTerms(p:IPO,reports:TermsReport[],today:string){
 const valid=reports.filter(r=>(!r.open||!p.open||r.open===p.open)&&(!r.close||!p.close||r.close===p.close));
 const bands=valid.filter(r=>r.low&&r.high&&r.low<=r.high);
 const bandKey=(r:TermsReport)=>[r.low,r.high].join('/');
 const winner=mode(bands.map(bandKey),p.high&&p.low?[p.low,p.high].join('/'):undefined);
 const band=bands.find(r=>bandKey(r)===winner);
 if(band){p.low=band.low!;p.high=band.high!}
 const compatible=valid.filter(r=>!p.high||!r.high||r.high===p.high);
 const lots=compatible.flatMap(r=>r.lot&&r.lot>0&&Number.isInteger(r.lot)?[r.lot]:[]);
 p.lot=mode(lots,p.lot??undefined)??null;
 const dates=(key:'allotment'|'listing')=>compatible.flatMap(r=>{
  const d=r[key];
  return d&&d>p.close&&Date.parse(d)-Date.parse(p.close)<60*86400000?[d]:[];
 });
 p.listing=mode(dates('listing'),p.listing);
 p.allotment=mode(dates('allotment').filter(d=>!p.listing||d<=p.listing),p.allotment);
 const sectors=compatible.flatMap(r=>r.sector&&!/^(?:industry|other|—|-|NA)$/i.test(r.sector)&&!r.sector.includes('...')?[r.sector]:[]);
 p.sector=mode(sectors,sectors[0])||p.sector;
 const subscriptions=compatible.flatMap(r=>r.retailSubscription!=null&&Number.isFinite(r.retailSubscription)&&r.retailSubscription>=0?[r.retailSubscription]:[]);
 // Only compare like-for-like retail multiples. The middle report resists lagging snapshots.
 subscriptions.sort((a,b)=>a-b);
 const mid=Math.floor(subscriptions.length/2);
 const median=subscriptions.length?(subscriptions[mid]+subscriptions[subscriptions.length-1-mid])/2:undefined;
 p.retailSubscription=p.open&&p.open<=today&&median!=null?Number((mode(subscriptions,median)!).toFixed(2)):null;
}
