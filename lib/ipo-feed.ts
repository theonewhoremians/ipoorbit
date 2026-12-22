import {load} from 'cheerio';
import type {IPO,CompanySupplement} from './ipos';
import {parseRetailQuote} from './ipo-retail';
import {parseGmpAmount} from './ipo-gmp';
import {clean,priceBand} from './ipo-terms';
import {readResearchFacts} from './ipo-research';
import {readCompanyFactors} from './ipo-risks';
import {summaryText} from './company-text';
function isoDate(value:string){
 const input=value.replace(/(\d)(st|nd|rd|th)\b/ig,'$1').trim();
 const iso=input.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
 const dayFirst=input.match(/\b(\d{1,2})[\s./-]+([A-Za-z]{3,9})[\s,./-]+(\d{4})\b/);
 const monthFirst=input.match(/\b([A-Za-z]{3,9})[\s,./-]+(\d{1,2})[\s,./-]+(\d{4})\b/);
 const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
 const year=Number(iso?.[1]||dayFirst?.[3]||monthFirst?.[3]);
 const month=iso?Number(iso[2])-1:months.findIndex(name=>(dayFirst?.[2]||monthFirst?.[1]||'').toLowerCase().startsWith(name));
 const day=Number(iso?.[3]||dayFirst?.[1]||monthFirst?.[2]);
 if(!year||month<0||day<1)return undefined;
 const date=new Date(Date.UTC(year,month,day));
 return date.getUTCFullYear()===year&&date.getUTCMonth()===month&&date.getUTCDate()===day?`${year}-${String(month+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`:undefined;
}
export function parseIPOFeed(html:string,source:string):IPO[]{
 const $=load(html),ipos:IPO[]=[];
 if(!$('h1').text().match(/IPO/i))throw Error('Unexpected source page');
 $('table').each((_,table)=>{
  const headers=$(table).find('thead th').map((_,h)=>$(h).text().trim()).get();
  if(!headers.includes('Company'))return;
  const col=(pattern:RegExp)=>headers.findIndex(h=>pattern.test(h));
  const oi=col(/^Open(?: Date)?$/),ci=col(/^Close(?: Date)?$/),pi=col(/^Price(?: Band)?$/),si=col(/^Issue Size/),li=col(/^Lot(?: Size)?$/),gi=col(/^GMP(?: \(₹\))?$/i);
  const listingCol=col(/^Listing Date$/),statusCol=col(/^Status$/);
  if(source.includes('/ipo-calendar/')&&(oi<0||ci<0||listingCol<0))return;
  if(source.endsWith('/open')&&oi<0)return;
 const section=$(table).parents().filter((_,e)=>$(e).find('h3').length===1).first().find('h3').text();
  $(table).find('tbody tr').each((_,row)=>{
   const cells=$(row).find('td'),cell=cells.eq(0),link=cell.find('a').first();
   const label=link.children('span').last();const name=link.find('[role=img][title]').attr('title')||(label.children('span').first().text()||label.text()).trim()||link.text().trim()||cell.text().trim();if(!name)return;
   const value=(i:number)=>i<0?'':cells.eq(i).text().trim();
   const number=(s:string)=>{const match=s.replace(/,/g,'').match(/-?\d+(?:\.\d+)?/);return match?Number(match[0]):null};
   const prices=value(pi).replace(/,/g,'').match(/\d+(?:\.\d+)?/g);
   const canonical=name==='NSE (National Stock Exchange)'?'National Stock Exchange of India':name;
   const href=link.attr('href');let target=source;try{if(href){const u=new URL(href,source);if(u.protocol==='https:'&&u.hostname==='www.ipomarket.in')target=u.href;}}catch{}
   const status=value(statusCol).toUpperCase();
   const marketStatus=status==='CLOSED'?'Closed':status==='LISTED'?'Listed':undefined;
   const board=/SME/i.test(section)||target.endsWith('-sme-ipo')?'SME':'Mainboard';
   ipos.push({
    id:canonical.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''),name:canonical,board,
    open:isoDate(value(oi))||'',close:isoDate(value(ci))||'',listing:isoDate(value(listingCol)),marketStatus,
    low:prices?Number(prices[0]):null,high:prices?Number(prices[1]||prices[0]):null,
    size:number(value(si)),sizeLabel:value(si)||undefined,gmp:parseGmpAmount(value(gi)),lot:number(value(li)),
    sector:value(col(/^Sector$/))||label.children('span').eq(1).text().trim()||'Industry',source:target
   });
  });
 });
 if(!ipos.length&&!/no (?:\w+ )*IPOs|0 IPOs/i.test($('main').text()))throw Error('Source format changed');
 return ipos;
}

function offerLogos($:ReturnType<typeof load>, source:string) {
 if(!source)return [];
 const hosts=['ipowatch.in','www.ipowatch.in','www.chittorgarh.net','chittorgarh.net','ipomarket.in','www.ipomarket.in','ipocentral.in','www.ipocentral.in','www.investorgain.com','investorgain.com'];
 const logos:string[]=[];
 const heading=$('h1').first().text().toLowerCase();
 $('img').each((_,img)=>{
  const el=$(img);
  const src=el.attr('data-src')||el.attr('src');
  if(!src||!/\/CompanyLogo\/|\/images\/ipo\/[^/]*logo|\/logos?\//i.test(src))return;
  const alt=(el.attr('alt')||'').toLowerCase().replace(/\b(?:logo|ipo|sme|limited|ltd)\b/g,' ').trim();
  const name=alt.split(/[^a-z0-9]+/).filter(word=>word.length>=3);
  if(!name.length||!name.some(word=>heading.includes(word)))return;
  const url=providerURL(src,source,hosts);
  if(url)logos.push(url);
 });
 return [...new Set(logos)].slice(0,2);
}

function companySupplement($:ReturnType<typeof load>,source:string):CompanySupplement{
 const headings=$('h2,h3');
 const aboutHeading=headings.filter((_,e)=>/^About (?:Company|.+ Limited)$/i.test(clean($(e).text()))).first();
 const section=aboutHeading.closest('section').length?aboutHeading.closest('section'):aboutHeading.parent().parent();
 const about=summaryText(section.find('p').first().text());
 const factors=readCompanyFactors($,source);
 const documents:NonNullable<CompanySupplement['documents']>=[];
 $('a[href]').each((_,e)=>{
  const link=$(e),raw=link.attr('href')||'';
  const label=clean(link.closest('tr').children().first().text()||link.text());
  if(!/^(?:red herring prospectus|draft red herring prospectus|(?:U?D)?RHP|final prospectus|offer document)\b/i.test(label))return;
  try{
   const target=new URL(raw,source);
   if(target.protocol!=='https:'||target.username||target.password||!/(?:\.pdf$|\.zip$|\/filings\/)/i.test(target.pathname))return;
   if(!documents.some(d=>d.url===target.href))documents.push({title:label.replace(/↗/g,'').trim().slice(0,75),url:target.href});
  }catch{}
 });
 const financials:NonNullable<CompanySupplement['financials']>=[];
 $('table').each((_,table)=>{
  const rows=$(table).find('tr').map((_,r)=>[$(r).children('td,th').map((_,e)=>clean($(e).text())).get()]).get() as string[][];
  const [headers,...data]=rows;
  if(!headers||!/^period ended$/i.test(headers[0])||headers.length<3||!data.some(r=>/total income|profit after tax/i.test(r[0])))return;
  if(!/₹\s*(?:in\s*)?crore/i.test($(table).parent().parent().text()))return;
  financials.push({headers:['₹ crore',...headers.slice(1)],rows:data.filter(r=>r.length===headers.length)});
 });
 return {about:about.length>30?about:undefined,...factors,financials,documents:documents.slice(0,6)};
}

export function parseIPOOfferDetails(html:string,source=''):Partial<IPO>{
 const $=load(html);
 $('script,style,noscript').remove();
 const amount=(raw:string):number|null=>{
  if(/^\s*(?:nil|none|no\s+(?:fresh\s+)?issue|0+(?:\.0+)?(?:\s*(?:Cr|crores?))?)\s*$/i.test(raw))return 0;
  const match=raw.replace(/,/g,'').match(/(?:₹|Rs\.?\s*)?(\d+(?:\.\d+)?)\s*(Cr\.?|crores?|lakhs?|lacs?)/i);
  if(!match)return null;
  return /^(?:lakh|lac)/i.test(match[2])?Number(match[1])/100:Number(match[1]);
 };
 const shareCount=(raw:string):number|null=>{
  const quantified=raw.replace(/,/g,'').match(/(\d+(?:\.\d+)?)\s*(cr\.?|crores?|lakhs?|lacs?)\s*(?:equity\s+)?shares?/i);
  if(quantified)return Math.round(Number(quantified[1])*(/^(?:lakh|lac)/i.test(quantified[2])?100000:10000000));
  const shares=raw.match(/(\d[\d,]*)\s*(?:equity\s+)?shares?/i);
  return shares?Number(shares[1].replace(/,/g,'')):null;
 };
 let size:number|null=null,freshIssue:number|null=null,ofsIssue:number|null=null,freshShares:number|null=null,ofsShares:number|null=null;
 let sizeLabel:string|undefined;
 let saleType:string|null=null,marketMaker:number|null=null;
 const terms:Partial<IPO>={};
 const field=(key:string,value:string)=>{
  if(/^(?:Price Band|Issue Price|Offer Price)$/i.test(key))Object.assign(terms,priceBand(value));
  if(/^Lot Size$/i.test(key)){
   const lot=value.replace(/,/g,'').match(/^(\d+)\s*(?:shares?|units?)?$/i);
   if(lot&&Number(lot[1])>0)terms.lot=Number(lot[1]);
  }
  if(/^(?:IPO Date|IPO Dates)$/i.test(key)){
   const [from,to]=value.split(/\s+(?:to|–|-)\s+/i);
   if(from&&to&&isoDate(from)&&isoDate(to)){terms.open=isoDate(from);terms.close=isoDate(to)}
  }
  const date=isoDate(value);
  if(date){
   if(/^(?:IPO Opens|Issue Opens|Open Date)$/i.test(key))terms.open=date;
   if(/^(?:IPO Closes|Issue Closes|Close Date)$/i.test(key))terms.close=date;
   if(/^(?:Listing Date|Listing|Listing on .+)$/i.test(key))terms.listing=date;
   if(/^(?:Basis of Allotment|Allotment|Allotment Date)$/i.test(key))terms.allotment=date;
  }
  if(/^sector$/i.test(key)&&value&&value.length<65)terms.sector=value;
 };
 $('dt').each((_,el)=>{
  const key=clean($(el).text()),dd=$(el).next('dd'),value=clean(dd.text());
  if(key.length>40||value.length>110)return;
  field(key,dd.find('time').attr('datetime')||value);
  if(/^(?:Total )?Issue Size$/i.test(key))size=amount(value)??size;
  if(/^Fresh Issue$/i.test(key)){freshIssue=amount(value);freshShares=shareCount(value)}
  if(/^Offer for Sale$/i.test(key)){ofsIssue=amount(value);ofsShares=shareCount(value)}
 });
 $('.tl-title').each((_,el)=>field(clean($(el).text()),clean($(el).next('.tl-date').text())));
 const sector=clean($('.ipo-acc-sub').filter((_,el)=>/^\s*sector\s*-/i.test($(el).text())).first().find('.ipo-acc-chip-val').text());
 if(sector)field('Sector',sector);
 $('tr').each((_,row)=>{
  const cells=$(row).find('td,th');if(cells.length!==2)return;
  const key=cells.eq(0).text().replace(/\([^)]*\)/g,' ').replace(/\s+/g,' ').trim(),value=cells.eq(1).text().trim(),parsed=amount(value),shares=shareCount(value);
  field(key,value);
  if(/^Reserved for Market Maker$/i.test(key))marketMaker=parsed;
  if(/^(?:(?:Total )?Issue Size|Total IPO Size)(?: in .*)?$/i.test(key)&&parsed!=null){size=parsed;sizeLabel=value;}
  else if(/^Fresh Issue(?: Size)?(?: in .*)?$/i.test(key)){freshIssue=parsed;freshShares=shares;}
  else if(/^(?:OFS|Offer for Sale)(?: Size)?(?: in .*)?$/i.test(key)){ofsIssue=parsed;ofsShares=shares;}
  else if(/^Sale Type$/i.test(key)){saleType=/\bOFS|offer for sale\b/i.test(value)?(/\bfresh\b/i.test(value)?'Hybrid':'OFS'):/\bfresh\b/i.test(value)?'Fresh issue':null;}
 });
 // Some SME pages give fresh proceeds excluding the market-maker reservation.
 // Do not compare that net figure with a gross issue component.
 if(marketMaker&&size&&freshIssue&&Math.abs(size-freshIssue-(ofsIssue??0)-marketMaker)<0.03){
  freshIssue=null;
  saleType=ofsIssue?'Hybrid':'Fresh issue';
 }
 const fullText=$('body').text().replace(/\s+/g,' ').trim();
 const quotaStart=fullText.search(/Investor Quota/i);
 const quotaEnd=quotaStart<0?-1:fullText.slice(quotaStart+14).search(/Application Lot Sizes/i);
 const quotaText=quotaStart<0?'':fullText.slice(quotaStart,quotaEnd<0?quotaStart+1200:quotaStart+14+quotaEnd);
 const retail=parseRetailQuote($,size,quotaText,terms.high);
 let retailSubscriptionFromRow:number|null=null;
 $('tr').each((_,row)=>{
  const cells=$(row).find('td,th');if(cells.length<2)return;
  const category=cells.eq(0).text().replace(/\s+/g,' ').trim();
  if(!/^Retail(?:\s+(?:Individual\s+)?(?:Investors?|Bidders?))?(?:\s*\([^)]*\))?$/i.test(category))return;
  const headers=$(row).closest('table').find('tr').first().children('td,th');
  if(!/Day\s*\d|Subscribed|Subscription/i.test(headers.text()))return;
  for(let col=cells.length-1;col>0;col--){
   const match=cells.eq(col).text().trim().match(/^(\d+(?:\.\d+)?)\s*[x×]$/i);
   if(match){retailSubscriptionFromRow=Number(match[1]);break}
  }
 });
 const subStart=fullText.search(/Subscription Status/i);
 const subTail=subStart<0?'':fullText.slice(subStart+18);
 const subEnd=subTail.search(/Allotment Statistics|Subscription Details/i);
 const subText=subStart<0?'':subTail.slice(0,subEnd<0?2200:subEnd);
 const subscriptionMatch=subText.match(/\bRetail(?:\s+(?:Individual\s+)?(?:Investors?|Bidders?))?\b[^\d.]{0,80}(\d+(?:\.\d+)?)\s*x\b/i);
 const retailSubscription=retailSubscriptionFromRow??(subscriptionMatch?Number(subscriptionMatch[1]):null);
 let issueType:string|null=null;
 const hasFresh=freshIssue!=null||freshShares!=null,hasOfs=ofsIssue!=null||ofsShares!=null;
 const freshPositive=(freshIssue??0)>0||(freshShares??0)>0,ofsPositive=(ofsIssue??0)>0||(ofsShares??0)>0;
 if(hasFresh&&hasOfs){
  if(freshPositive&&ofsPositive)issueType='Hybrid';
  else if(freshPositive)issueType='Fresh issue';
  else if(ofsPositive)issueType='OFS';
 }else if(saleType)issueType=saleType;
 else if(hasFresh&&!hasOfs&&freshIssue!=null&&size!=null&&Math.abs(freshIssue-size)<=Math.max(0.03,size*0.003))issueType='Fresh issue';
 else if(hasOfs&&!hasFresh&&ofsIssue!=null&&size!=null&&Math.abs(ofsIssue-size)<=Math.max(0.03,size*0.003))issueType='OFS';
 $('h2').filter((_,heading)=>$(heading).text().trim()==='IPO Timeline').parent().find('p').each((_,paragraph)=>{
  field($(paragraph).text().trim(),$(paragraph).next('p').text().split(' · ')[0]);
 });
 const market:Partial<IPO>={};
 if(source.startsWith('https://www.ipomarket.in/ipo/')){
  const cin=$('span').filter((_,s)=>$(s).text().trim()==='CIN:').first().next().text().trim();
  if(/^[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/.test(cin))market.issuerCin=cin;
  const badges=$('h1').first().parent().find('span').map((_,s)=>$(s).text().trim().toUpperCase()).get();
  if(badges.includes('LISTED'))market.marketStatus='Listed';
  else if(badges.includes('CLOSED'))market.marketStatus='Closed';
  const trend=$('h2,h3').filter((_,h)=>$(h).text().trim()==='GMP Trend').first().parent().text();
  const latest=trend.replace(/,/g,'').match(/Latest:\s*([−-]?)\s*₹\s*([−-]?)\s*(\d+(?:\.\d+)?)/i);
  if(latest)market.gmp=Number(latest[3])*(latest[1]||latest[2]?-1:1);
 }
 // Keep both lists with the initial feed so the opened view needn't wait for
 // the second request to the same company page.
 const supplement=source.startsWith('https://www.ipomarket.in/')?readCompanyFactors($,source):companySupplement($,source);
 const researchFacts=readResearchFacts($);
 return {size,sizeLabel,freshIssue,ofsIssue,freshShares,ofsShares,issueType,...retail,logoUrls:offerLogos($,source),retailSubscription,...terms,...market,supplement,researchFacts};
}

export function parseIPOIssueTypeFromLabel(label:string,totalSize:number|null):Partial<IPO>{
 const fresh=label.match(/(?:₹|Rs\.?\s*)([\d,]+(?:\.\d+)?)\s*Cr\s*fresh(?:\s+issue)?/i);
 const ofs=label.match(/(?:₹|Rs\.?\s*)([\d,]+(?:\.\d+)?)\s*Cr\s*(?:OFS|offer\s+for\s+sale)/i);
 const shares=(side:'fresh'|'ofs')=>{
  const sidePattern=side==='fresh'?'fresh(?: issue)?':'(?:OFS|offer for sale)';
  const match=label.match(new RegExp(`${sidePattern}[^;|]{0,45}?(\\d[\\d,]*(?:\\.\\d+)?)\\s*(cr\\.?|crores?)?\\s*(?:equity\\s+)?shares?`,'i'));
  if(!match)return null;
  const count=Number(match[1].replace(/,/g,''));
  return match[2]?Math.round(count*10000000):count;
 };
 const freshIssue=fresh?Number(fresh[1].replace(/,/g,'')):null;
 const ofsIssue=ofs?Number(ofs[1].replace(/,/g,'')):null;
 const freshShares=shares('fresh'),ofsShares=shares('ofs');
 const hasFresh=freshIssue!=null||freshShares!=null,hasOfs=ofsIssue!=null||ofsShares!=null;
 const freshPositive=(freshIssue??0)>0||(freshShares??0)>0,ofsPositive=(ofsIssue??0)>0||(ofsShares??0)>0;
 if(hasFresh&&hasOfs)return {freshIssue,freshShares,ofsIssue,ofsShares,issueType:freshPositive&&ofsPositive?'Hybrid':freshPositive?'Fresh issue':'OFS'};
 if(hasFresh&&/\bfresh(?:\s+issue)?\b/i.test(label)&&!/(?:\bOFS\b|offer\s+for\s+sale)/i.test(label))return {freshIssue:freshIssue??(freshShares==null?totalSize:null),freshShares,ofsIssue:0,issueType:'Fresh issue'};
 if(hasOfs&&/\b(?:OFS|offer\s+for\s+sale)\s+issue\b/i.test(label))return {ofsIssue,ofsShares,issueType:'OFS'};
 if(/\bfresh\s+issue\b/i.test(label)&&!/\bOFS\b/i.test(label))return {freshIssue:totalSize,issueType:'Fresh issue'};
 return {};
}

export type IPOProviderRow={name:string;url:string;offerUrl:string;gmp:number|null;size:number|null};
const providerURL=(href:string,base:string,hosts:string[])=>{try{const url=new URL(href,base);return url.protocol==='https:'&&hosts.includes(url.hostname)?url.href:null;}catch{return null;}};
const providerCrores=(value:string)=>{const matches=[...value.replace(/,/g,'').matchAll(/(\d+(?:\.\d+)?)\s*(?:Cr\.?|crores?)\b/ig)];return matches.length?Number(matches[matches.length-1][1]):null;};
const cleanHeader=(value:string)=>value.replace(/[▲▼]/g,'').replace(/\s+/g,' ').trim().toUpperCase();

export function parseIPOWatchGMP(html:string,source:string):IPOProviderRow[]{
 const $=load(html),rows:IPOProviderRow[]=[];
 $('table').each((_,table)=>{
  const header=$(table).find('tr').first().find('th,td').map((_,cell)=>cleanHeader($(cell).text())).get();
  const nameIndex=header.findIndex(h=>/^(?:IPO )?NAME$|^COMPANY$/.test(h)),gmpIndex=header.findIndex(h=>/^(?:IPO )?GMP$/.test(h));
  // Some publishers removed the GMP column but still list offer details.
  if(nameIndex<0||(gmpIndex<0&&!header.includes('PRICE BAND')))return;
  $(table).find('tr').slice(1).each((_,row)=>{
   const cells=$(row).find('td,th'),link=cells.eq(nameIndex).find('a[href]').first(),name=link.text().trim()||cells.eq(nameIndex).text().trim();
   const url=providerURL(link.attr('href')||'',source,['ipowatch.in','www.ipowatch.in']);if(!name||!url)return;
   rows.push({name,url,offerUrl:url,gmp:gmpIndex<0?null:parseGmpAmount(cells.eq(gmpIndex).text()),size:null});
  });
 });
 // Upcoming SMEs may appear as issuer links outside the main GMP table.
 $('a.ipo-link-item[href]').each((_,item)=>{
  const link=$(item),name=link.find('img[alt]').first().attr('alt')?.trim();
  const url=providerURL(link.attr('href')||'',source,['ipowatch.in','www.ipowatch.in']);
  if(!name||!url||!url.endsWith('-ipo-details/')||rows.some(row=>row.url===url))return;
  rows.push({name,url,offerUrl:url,gmp:null,size:null});
 });
 return rows;
}

export function parseInvestorGainGMP(html:string,source:string):IPOProviderRow[]{
 const $=load(html),table=$('#reportTable');if(!table.length)return [];
 const header=table.find('thead tr').first().find('th,td').map((_,cell)=>cleanHeader($(cell).text())).get();
 const nameIndex=header.findIndex(h=>h==='NAME'),gmpIndex=header.findIndex(h=>h==='GMP'),sizeIndex=header.findIndex(h=>h==='IPO SIZE');
 if(nameIndex<0||(gmpIndex<0&&sizeIndex<0))return [];
 const rows:IPOProviderRow[]=[];
 table.find('tbody tr').each((_,row)=>{
  const cells=$(row).find('td,th'),link=cells.eq(nameIndex).find('a[href]').first(),name=link.text().trim();
  const url=providerURL(link.attr('href')||'',source,['investorgain.com','www.investorgain.com']);if(!name||!url)return;
  const offerUrl=providerURL(url.replace('/gmp/','/ipo/'),source,['investorgain.com','www.investorgain.com']);
  rows.push({name,url,offerUrl:offerUrl||url,gmp:gmpIndex<0?null:parseGmpAmount(cells.eq(gmpIndex).text()),size:sizeIndex<0?null:providerCrores(cells.eq(sizeIndex).text())});
 });
 return rows;
}

export function parseIPOCentralGMP(html:string,source:string):IPOProviderRow[]{
 const $=load(html),rows:IPOProviderRow[]=[];
 $('table').each((_,table)=>{
  const header=$(table).find('tr').first().find('th,td').map((_,cell)=>cleanHeader($(cell).text())).get();
  const nameIndex=header.findIndex(h=>h==='IPO NAME'),gmpIndex=header.findIndex(h=>h==='GMP');
  if(nameIndex<0||gmpIndex<0)return;
  $(table).find('tr').slice(1).each((_,row)=>{
   const cells=$(row).find('td,th'),link=cells.eq(nameIndex).find('a[href]').first(),name=link.text().trim()||cells.eq(nameIndex).text().trim();
   const url=providerURL(link.attr('href')||'',source,['ipocentral.in','www.ipocentral.in']);if(!name||!url)return;
   rows.push({name,url,offerUrl:url,gmp:parseGmpAmount(cells.eq(gmpIndex).text()),size:null});
  });
 });
 return rows;
}
