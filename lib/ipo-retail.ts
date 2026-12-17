import type {CheerioAPI} from 'cheerio';
import type {RetailQuote} from './ipos';

const clean = (s:string)=>s.replace(/\s+/g,' ').trim();
const isRetail = /^(?:retail(?: individual)?(?: investors?| bidders?)?|individual investors? \(retail\)|RII)(?: (?:portion|quota|allocation|reservation|issue size|shares offered|investors' portion))?(?: \(RII\))?\s*:?$/i;
const round = (n:number)=>Math.round((n+Number.EPSILON)*100)/100;

function percent(text:string) {
 const match=text.match(/(\d+(?:\.\d+)?)\s*%/);
 if(!match||Number(match[1])>100)return null;
 return Number(match[1]);
}
function limit(text:string):RetailQuote['retailBound'] {
 if(/not less than|at least|minimum|≥/i.test(text))return 'minimum';
 if(/not more than|at most|up to|maximum|≤/i.test(text))return 'maximum';
}

// Keep every calculation inside one provider's offer page, before size consensus.
export function parseRetailQuote($:CheerioAPI,size:number|null,quotaText:string,price?:number|null):RetailQuote {
 // Trust offerings can reserve a single non-institutional category, including individuals.
 if(/\b(?:InvIT|REIT)\b/i.test($('h1').first().text())){
  const nii=$('tr').filter((_,r)=>/^(?:NII|Non-institutional investors?)$/i.test(clean($(r).children().first().text())))
   .filter((_,r)=>!/retail/i.test($(r).closest('table').text())).first();
  const text=clean(nii.children().eq(1).text());
  const pct=percent(text);
  if(pct!=null)return {allocationCategory:'Non-institutional',retailQuotaPercent:pct,retailBasis:/net/i.test(text)?'net':'total',retailBound:limit(text),retailMethod:'quota'};
  return {};
 }
 let cap:number|null=price??null,shares:number|null=null,amount:number|null=null,netSize:number|null=null;
 let totalPercent:number|null=null,netPercent:number|null=null;
 let quota=quotaText.match(/\bRetail(?:\s+(?:Individual\s+)?(?:Investors?|Bidders?))?\b[^\d%]{0,24}\d{1,3}(?:\.\d+)?\s*%/i)?.[0]||'';
 const crores=(value:string)=>{
  const m=value.replace(/,/g,'').match(/(\d+(?:\.\d+)?)\s*(Cr(?:ores?)?\.?|Lakhs?|Lacs?)(?![a-z])/i);
  return m?Number(m[1])*(/^l/i.test(m[2]) ? 0.01 : 1):null;
 };
 $('tr').each((_,tr)=>{
  const cells=$(tr).children('td,th').map((_,cell)=>clean($(cell).text())).get();
  if(cells.length<2)return;
  const [name,value]=cells;
  if(/^Net (?:Issue|Offer) Size:?$/i.test(name)){netSize=crores(value);return;}
  if(/^(?:IPO )?(?:Price Band|Issue Price|Offer Price|IPO Price|Fixed Price)(?: \(.*\))?:?$/i.test(name)){
   const prices=value.replace(/,/g,'').match(/\d+(?:\.\d+)?/g);
   if(prices?.length)cap=Number(prices[1]||prices[0]);
   return;
  }
  if(!isRetail.test(name))return;
  const headers=$(tr).closest('table').find('tr').first().children('th,td').map((_,cell)=>clean($(cell).text())).get();
  if(headers.some(h=>/subscri|\blots?\b|applications?|bids received|times subscribed/i.test(h)))return;
  const col=(re:RegExp)=>cells[headers.findIndex(h=>re.test(h))]||'';
  const total=col(/(?:%|percent).*total (?:issue|offer)/i);
  const net=col(/(?:%|percent).*net (?:issue|offer)/i);
  totalPercent??=percent(total);
  netPercent??=percent(net);
  const shareCell=col(/^(?:no\.? of )?shares(?: (?:offered|reserved|allocated))?$/i);
  const count=shareCell.replace(/,/g,'').match(/^(\d+)(?:\s+(?:equity )?shares)?$/i);
  if(count&&Number(count[1])>0)shares=Number(count[1]);
  const rawAmount=col(/(?:amount|value|size).*(?:cr|₹|rs)|^amount$/i);
  if(rawAmount)amount=crores(rawAmount)??(/^\d+(?:\.\d+)?$/.test(rawAmount)&&headers.some(h=>/amount.*cr/i.test(h))?Number(rawAmount):null);
  if(cells.length===2){
   if(percent(value)!=null)quota=value;
   if(!/shares/i.test(value)&&!shareCell)amount??=crores(value);
  }
 });
 const total=size!=null&&size>0?size:null;
 // Shares at the cap give the amount reserved, even when a quota excludes reserved categories.
 const reserved=shares!=null&&cap!=null&&cap>0?Number(shares)*Number(cap)/1e7:null;
 // A retail share of the total cannot exceed its share of the smaller net issue.
 // Some tables use share counts from an earlier price band. Discard those counts.
 const exceedsNet=total!=null&&netPercent!=null&&reserved!=null&&reserved/total*100>Number(netPercent)+0.05;
 const value=amount??(exceedsNet?null:reserved);
 if(value!=null&&value>=0&&(!total||value<=total)){
  const effective=total?round(value/total*100):totalPercent;
  return {retailQuotaSize:round(value),retailQuotaPercent:effective??netPercent,retailBasis:effective==null&&netPercent!=null?'net':'total',retailMethod:amount!=null?'amount':'shares'};
 }
 const net=totalPercent==null&&(netPercent!=null||/net (?:issue|offer)/i.test(quota));
 const pct=totalPercent??netPercent??percent(quota);
 if(pct==null)return {};
 const base=net?netSize:total;
 return {
  retailQuotaSize:base==null?null:round(base*pct/100),
  retailQuotaPercent:pct,retailBasis:net?'net':'total',retailMethod:'quota',
  retailBound:totalPercent==null&&netPercent==null?limit(quota):undefined
 };
}

type Report={provider:string;url:string;details:RetailQuote};

export function selectRetailQuote(reports:Report[]) {
 const quality=(r:Report)=>{
  const {retailQuotaSize,retailMethod,retailBound}=r.details;
  if(retailQuotaSize==null)return 0;
  if(retailMethod==='amount')return 4;
  if(retailMethod==='shares')return 3;
  return retailBound?1:2;
 };
 const candidates=reports.filter(r=>r.details.retailQuotaSize!=null||r.details.retailQuotaPercent!=null);
 // Prefer a corroborated amount in a tie. Never combine two providers' figures.
 const agreement=(r:Report)=>candidates.filter(({details:q})=>{
  const d=r.details;
  if(d.retailQuotaSize!=null&&q.retailQuotaSize!=null)return Math.abs(q.retailQuotaSize-d.retailQuotaSize)<=0.02;
  return d.retailQuotaPercent!=null&&q.retailQuotaPercent===d.retailQuotaPercent&&q.retailBasis===d.retailBasis;
 }).length;
 const best=candidates.sort((a,b)=>quality(b)-quality(a)||agreement(b)-agreement(a)||Number(!!b.details.retailBound)-Number(!!a.details.retailBound))[0];
 const q=best?.details;
 return {
  retailQuotaSize:q?.retailQuotaSize??null,retailQuotaPercent:q?.retailQuotaPercent??null,
  retailBasis:q?.retailBasis,retailMethod:q?.retailMethod,retailBound:q?.retailBound,
  allocationCategory:q?.allocationCategory,
  retailSource:best?{provider:best.provider,url:best.url}:undefined
 };
}
