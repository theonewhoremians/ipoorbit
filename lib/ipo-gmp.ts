import {load} from 'cheerio';
import type {IPO, IPOValueEvidence} from './ipos';

// One list request per website, independent of the number of IPOs.
export const gmpPages = {
 'IPORise':'https://www.iporise.com/gmp',
 'IPO Master':'https://ipomaster.net/ipo-gmp',
 'InvestorTrack':'https://investortrack.in/ipos/gmp',
 'IPOCheckr':'https://www.ipocheckr.in/ipo-gmp',
 'Demat Open':'https://dematopen.com/ipo/gmp/',
 'TopFund':'https://topfund.in/ipos/live',
 // These trackers also publish premiums after bidding closes.
 'IPOwiz':'https://www.ipowiz.in/ipo-grey-market-premium-live-ipo-gmp',
 'OpenIPO':'https://www.openipo.in/ipo-gmp',
 'IPO4U':'https://www.ipo4u.in/ipo-grey-market',
 'Today GMP':'https://todaygmp.online/',
 'IPO Today GMP':'https://www.ipotodaygmp.in/p/live-ipo-gmp-table_01087572514.html',
 'IPOView':'https://ipoview.in/',
 'The IPO List':'https://theipolist.in/ipo-gmp',
 'Alphave':'https://www.alphave.in/ipo',
 'Bloomstreet':'https://www.bloomstreet.tech/ipo-gmp',
 'IPO GMP Status':'https://ipogmpstatus.com/'
} as const;

type Provider = keyof typeof gmpPages;
export type GmpQuote = IPOValueEvidence & {name:string; cap?:number|null; close?:string; listing?:string};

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
 const add=(name:string,raw:string,price:string,close?:string,listing?:string)=>{
  const value=parseGmpAmount(raw);
  if(!name.trim()||value==null)return;
  quotes.push({provider,url:gmpPages[provider],name:name.trim(),value,cap:upperPrice(price),close,listing});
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
  const headers=rows.first().children('th,td').map((_,cell)=>$(cell).text().replace(/[↕↑↓▲▼ⓘ]/g,'').replace(/\s+/g,' ').trim().toLowerCase()).get();
  const col=(pattern:RegExp)=>headers.findIndex(h=>pattern.test(h));
  const nameCol=col(/^(?:ipo|ipo name|company|issue)$/);
  const gmpCol=col(provider==='Demat Open'?/^premium$/:/^(?:ipo |unofficial )?gmp(?: \(₹\)| today)?$/);
  const priceCol=col(/^(?:issue price|price|price band|price \(₹\))$/), statusCol=col(/^(?:status|stage)$/);
  const closeCol=col(/^(?:bids )?closes?$/),listingCol=col(/^listing(?: date)?$/);
  const actualCol=col(/^(?:actual listing|listing price)$/);
  if(nameCol<0||gmpCol<0)return;
  // IPO4U streams the body in separate one-row tables. Only read complete
  // rows with a company GMP link under the verified quote table schema.
  const body=provider==='IPO4U'
   ? rows.slice(1).add($('table[hidden] tbody tr').has('a[href^="/ipo-grey-market/"]'))
   : rows.slice(1);
  body.each((_,row)=>{
   const cells=$(row).children('th,td');
   if(cells.length!==headers.length)return;
   const field=(index:number)=>index>=0?cells.eq(index).text().replace(/\s+/g,' ').trim():'';
   if(/^(?:listed|lt|withdrawn|cancelled)\b/i.test(field(statusCol))||/\d/.test(field(actualCol)))return;
   const company=cells.eq(nameCol);
   const link=company.find('a, .gmp-cname').first();
   let name=link.text().trim();
   if(provider==='OpenIPO'){
    const label=link.clone();
    label.children('span').filter((_,el)=>/^(?:main|mainboard|sme)$/i.test($(el).text().trim())).remove();
    name=label.text().trim();
   }
   if(provider==='IPOwiz'&&company.find('span').toArray().some(el=>/^listed\b/i.test($(el).text().trim())))return;
   name=name.replace(/\s+(?:details\s+)?gmp$/i,'');
   const gmp=cells.eq(gmpCol),price=priceCol>=0?cells.eq(priceCol):null;
   // Separate adjacent percentage spans and the duplicated mobile price band.
   let raw=gmp.text();
   if(provider==='InvestorTrack')raw=gmp.find('b').first().text()||raw;
   if(provider==='IPOCheckr')raw=gmp.find('span').first().text()||raw;
   if(provider==='IPOwiz'||provider==='The IPO List'||provider==='Alphave'){
    raw=gmp.find('span').filter((_,el)=>!$(el).children('span').length).first().text()||raw;
   }
   if(provider==='Demat Open'&&gmp.find('.ipo-table__flat').text().trim()==='Nil')raw='0';
   const band=price?.find('b > span').first().text()||price?.text()||'';
   if(provider==='IPO4U'&&!upperPrice(band))return;
   let close=field(closeCol),listing=field(listingCol);
   if(provider==='IPO Master'||provider==='IPOwiz'){
    close=field(col(/^(?:dates|bidding)$/)).split(/\s*[–—]\s*/)[1]||close;
   }
   if(provider==='The IPO List'||provider==='Alphave'){
    const schedule=provider==='Alphave'?field(col(/^bidding dates$/)):field(statusCol);
    close=schedule.match(/(?:closes\s+|–\s*)(\d{1,2}\s+[a-z]{3})/i)?.[1]||close;
    listing=schedule.match(/lists\s+(\d{1,2}\s+[a-z]{3})/i)?.[1]||listing;
   }
   add(name,raw,band,close,listing);
  });
 });
 return quotes;
}

export const issuerKey=(name:string)=>name.toLowerCase().replace(/&/g,' and ')
 .replace(/\b(?:ipo|sme|limited|ltd|pvt|private)\b/g,' ')
 .replace(/[^a-z0-9]+/g,' ').trim().replace(/\binvit trust invit$/,'invit trust');

// Compare the date parts supplied by each tracker. Many omit the year,
// particularly for December offers with a January listing.
const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
function dateMatches(raw?:string,expected?:string) {
 if(!raw||!expected)return true;
 if(/^\d{4}-\d{2}-\d{2}$/.test(raw))return raw===expected;
 const m=raw.match(/^(\d{1,2})[-\s]+([a-z]{3,9})(?:[-\s,]+(\d{4}))?$/i);
 if(!m)return true;
 const [year,month,day]=expected.split('-');
 return (!m[3]||m[3]===year)&&+m[1]===+day&&m[2].slice(0,3).toLowerCase()===months[+month-1];
}

export function collectGmpReports(ipo:Pick<IPO,'name'|'high'> & Partial<Pick<IPO,'close'|'listing'>>, quotes:GmpQuote[]):IPOValueEvidence[] {
 const key=issuerKey(ipo.name);
 const alias=issuerKey(ipo.name.match(/\(([^)]+)\)$/)?.[1]??'');
 const reports=new Map<string,IPOValueEvidence|null>();
 for(const {provider,url,name,value,cap,close,listing} of quotes){
  if(!Number.isFinite(value)||!key)continue;
  if(cap!=null&&ipo.high!=null&&cap!==ipo.high)continue;
  if(!dateMatches(close,ipo.close)||!dateMatches(listing,ipo.listing))continue;
  const candidate=issuerKey(name);
  if(candidate!==key&&!(alias.length>=3&&candidate===alias&&cap!=null&&cap===ipo.high))continue;
  // Repeated mobile/desktop rows get one vote. Drop conflicting duplicates.
  if(reports.has(provider)&&reports.get(provider)?.value!==value)reports.set(provider,null);
  else reports.set(provider,{provider,url,value});
 }
 return [...reports.values()].filter((r):r is IPOValueEvidence=>r!=null);
}
