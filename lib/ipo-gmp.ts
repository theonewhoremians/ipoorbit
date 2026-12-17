import {load} from 'cheerio';
import type {IPO, IPOValueEvidence} from './ipos';

// One list request per website, independent of the number of IPOs.
export const gmpPages = {
 'IPORise':'https://www.iporise.com/gmp',
 'IPO Master':'https://ipomaster.net/ipo-gmp',
 'InvestorTrack':'https://investortrack.in/ipos/gmp',
 'IPOCheckr':'https://www.ipocheckr.in/ipo-gmp',
 'Demat Open':'https://dematopen.com/ipo/gmp/',
 'TopFund':'https://topfund.in/ipos/live'
} as const;

type Provider = keyof typeof gmpPages;
export type GmpQuote = IPOValueEvidence & {name:string; cap?:number|null};

// Read only the rupee amount. Dashes, percentages and missing quotes are not zero.
export function parseGmpAmount(raw:string):number|null {
 const text=raw.trim().replace(/^GMP\s*:?\s*/i,'').replace(/−/g,'-').replace(/,/g,'');
 const amount=text.replace(/\s*(?:\([+-]?\d+(?:\.\d+)?%\)|[+-]\d+(?:\.\d+)?%)$/,'');
 const match=amount.match(/^([+-]?)\s*(?:₹|INR|Rs\.?)?\s*([+-]?)\s*(\d+(?:\.\d+)?)$/i);
 if(!match||(match[1]&&match[2]))return null;
 const n=Number(match[3]);
 return Number.isFinite(n)?(match[1]||match[2])==='-'?-n:n:null;
}

function upperPrice(text:string) {
 const match=text.replace(/,/g,'').trim().match(/^(?:₹\s*)?(\d+(?:\.\d+)?)(?:\s*(?:–|-|to)\s*₹?\s*(\d+(?:\.\d+)?))?$/i);
 return match?Number(match[2]||match[1]):null;
}

export function parseGmpPage(provider:Provider,html:string):GmpQuote[] {
 const $=load(html), quotes:GmpQuote[]=[];
 const add=(name:string,raw:string,price:string)=>{
  const value=parseGmpAmount(raw);
  if(!name.trim()||value==null)return;
  quotes.push({provider,url:gmpPages[provider],name:name.trim(),value,cap:upperPrice(price)});
 };
 if(provider==='TopFund'){
  $('a.card[href^="/ipos/"]').each((_,card)=>{
   const lines=$(card).find('p');
   const field=(label:string)=>lines.filter((_,p)=>$(p).text().trim()===label).first().next();
   // The adjacent arrow is the day-to-day change, not part of the quote.
   add(lines.first().text(),field('GMP').find('p').first().text(),field('Price').text());
  });
  return quotes;
 }
 $('table').each((_,table)=>{
  const rows=$(table).find('tr');
  const headers=rows.first().children('th,td').map((_,cell)=>$(cell).text().replace(/[↕↑↓▲▼]/g,'').trim().toLowerCase()).get();
  const col=(pattern:RegExp)=>headers.findIndex(h=>pattern.test(h));
  const nameCol=col(/^(?:ipo|ipo name|company|issue)$/);
  const gmpCol=col(provider==='Demat Open'?/^premium$/:/^(?:ipo )?gmp(?: \(₹\))?$/);
  const priceCol=col(/^(?:issue price|price|price band)$/), statusCol=col(/^(?:status|stage)$/);
  if(nameCol<0||gmpCol<0)return;
  rows.slice(1).each((_,row)=>{
   const cells=$(row).children('th,td');
   if(statusCol>=0&&/^listed\b/i.test(cells.eq(statusCol).text().trim()))return;
   const name=cells.eq(nameCol).find('a, .gmp-cname').first().text();
   const gmp=cells.eq(gmpCol),price=priceCol>=0?cells.eq(priceCol):null;
   // Separate adjacent percentage spans and the duplicated mobile price band.
   let raw=gmp.text();
   if(provider==='InvestorTrack')raw=gmp.find('b').first().text()||raw;
   if(provider==='IPOCheckr')raw=gmp.find('span').first().text()||raw;
   if(provider==='Demat Open'&&gmp.find('.ipo-table__flat').text().trim()==='Nil')raw='0';
   add(name,raw,price?.find('b > span').first().text()||price?.text()||'');
  });
 });
 return quotes;
}

export const issuerKey=(name:string)=>name.toLowerCase().replace(/&/g,' and ')
 .replace(/\b(?:ipo|sme|limited|ltd|pvt|private)\b/g,' ')
 .replace(/[^a-z0-9]+/g,' ').trim().replace(/\binvit trust invit$/,'invit trust');

export function collectGmpReports(ipo:Pick<IPO,'name'|'high'>, quotes:GmpQuote[]):IPOValueEvidence[] {
 const key=issuerKey(ipo.name);
 const alias=issuerKey(ipo.name.match(/\(([^)]+)\)$/)?.[1]??'');
 const reports=new Map<string,IPOValueEvidence|null>();
 for(const {provider,url,name,value,cap} of quotes){
  if(!Number.isFinite(value)||!key)continue;
  if(cap!=null&&ipo.high!=null&&cap!==ipo.high)continue;
  const candidate=issuerKey(name);
  if(candidate!==key&&!(alias.length>=3&&candidate===alias&&cap!=null&&cap===ipo.high))continue;
  // Repeated mobile/desktop rows get one vote. Drop conflicting duplicates.
  if(reports.has(provider)&&reports.get(provider)?.value!==value)reports.set(provider,null);
  else reports.set(provider,{provider,url,value});
 }
 return [...reports.values()].filter((r):r is IPOValueEvidence=>r!=null);
}
