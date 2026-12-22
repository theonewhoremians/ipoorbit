import type {ResearchFacts,ResearchProfile} from './ipo-research';
export type IPOValueEvidence={provider:string;url:string;value:number};
export type IPOOfferEvidence={provider:string;url:string;issueType:string|null;freshIssue:number|null;ofsIssue:number|null;freshShares:number|null;ofsShares:number|null};
export type IPOConsensus={agreeing:number;total:number};
export type RetailQuote = {
 allocationCategory?:'Non-institutional';
 retailQuotaSize?:number|null;
 retailQuotaPercent?:number|null;
 retailBasis?:'net'|'total';
 retailBound?:'minimum'|'maximum';
 retailMethod?:'amount'|'shares'|'quota';
};
export type TermsReport = RetailQuote & {
 provider:string;url:string;subscriptionUrl?:string;
 low?:number|null;high?:number|null;lot?:number|null;
 open?:string;close?:string;allotment?:string;listing?:string;
 retailSubscription?:number|null;sector?:string;
 qib?:number;
};
export type CompanySupplement = {
 about?:string;risks?:string[];strengths?:string[];strengthsUrl?:string;
 financials?:{headers:string[];rows:string[][]}[];
 documents?:{title:string;url:string}[];
};
export type IPO = RetailQuote & {
 researchFacts?:ResearchFacts;
 research?:ResearchProfile;
 qib?:number;
 allotment?:string;
 termsEvidence?:TermsReport[];
 supplement?:CompanySupplement;
 issuerCin?:string;
 retailSource?:{provider:string;url:string};
 logoUrls?:string[];
 marketStatus?:'Closed'|'Listed';
 id:string; name:string; board:string; open:string; close:string; listing?:string; low:number|null; high:number|null; size:number|null; sizeLabel?:string; gmp?:number|null; lot:number|null; sector:string; source:string; retailSubscription?:number|null; issueType?:string|null; freshIssue?:number|null; ofsIssue?:number|null; freshShares?:number|null; ofsShares?:number|null; issueDisclosureUrl?:string; issueDisclosureDate?:string; gmpEvidence?:IPOValueEvidence[]; sizeEvidence?:IPOValueEvidence[]; offerEvidence?:IPOOfferEvidence[]; gmpConsensus?:IPOConsensus; sizeConsensus?:IPOConsensus; offerConsensus?:IPOConsensus; freshIssueConsensus?:IPOConsensus; ofsIssueConsensus?:IPOConsensus; freshSharesConsensus?:IPOConsensus; ofsSharesConsensus?:IPOConsensus
};
const rows: [string,string,string,string,number|null,number|null,number|null,number|null,string][] = [
 ['National Stock Exchange of India','Mainboard','2026-09-17','2026-09-21',1700,1785,22561.57,8,'Financial services'],
 ['Hero Motors','Mainboard','2026-09-16','2026-09-18',79,84,1000,178,'Automotive'],
 ['SS Retail','Mainboard','2026-09-16','2026-09-18',403,424,500,35,'Retail'],
 ['Jindal Supreme (India)','Mainboard','2026-09-16','2026-09-18',88,93,124.88,161,'Industrials'],
 ['Sonaselection India','Mainboard','2026-09-17','2026-09-21',94,99,141.57,150,'Retail'],
 ['A-One Steels India','Mainboard','2026-09-24','2026-09-28',null,null,405,null,'Steel'],
 ['SpectraA Technology Solutions','SME','2026-09-17','2026-09-21',112,118,42.52,1200,'Technology'],
 ['Kheria Autocomp','SME','2026-09-17','2026-09-21',96,101,46.44,1200,'Automotive'],
 ['Axiom Gas Engineering','SME','2026-09-18','2026-09-22',50,53,49.81,2000,'Energy'],
 ['Robokidz Eduventures','SME','2026-09-21','2026-09-23',100,106,31.09,1200,'Education'],
 ['FX Multitech','SME','2026-09-21','2026-09-23',null,null,3.9,null,'Industrials'],
 ['S.K.Offset','SME','2026-09-23','2026-09-25',119,125,29.06,1000,'Printing'],
];
export const slug = (s:string) => s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
export const snapshot: IPO[] = rows.map(([name,board,open,close,low,high,size,lot,sector])=>({id:slug(name),name,board,open,close,low,high,size,lot,sector,source:['Hero Motors','National Stock Exchange of India'].includes(name)?'https://www.ipomarket.in/ipo/'+slug(name):'https://www.ipomarket.in/ipo/upcoming'}));
export const snapshotDate='2026-09-15T10:00:00.000Z';
export const money=(n:number|null)=>n===null?'To be announced':'₹'+n.toLocaleString('en-IN');
export const dateLabel=(s:string)=>s?new Date(s+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short'}):'To be announced';
const indiaDate = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata'});
export function issueStatus(p:IPO, now=new Date()){
 const today=indiaDate.format(now);
 if(p.marketStatus==='Listed'||(p.listing&&p.listing<=today))return 'Closed';
 if(p.close&&(p.close<today||(p.close===today&&p.marketStatus==='Closed'))){
  return p.listing&&p.listing>today?'Awaiting listing':'Closed';
 }
 if(!p.open)return 'Pipeline';
 return today<p.open?'Upcoming':'Open now';
}

export const pastBoard='Past Board';
export function matchesBoard(p:IPO,board:string,filter:string,now=new Date()){
 const status=issueStatus(p,now);
 if(board===pastBoard)return status==='Awaiting listing';
 return status!=='Awaiting listing'&&status!=='Closed'&&
  (board==='All boards'||p.board===board)&&(filter==='All IPOs'||filter===status);
}

export const gmpLabel=(p:IPO)=>p.gmp==null?'NA':money(p.gmp)+(p.high?` (${p.gmp>0?'+':''}${(p.gmp/p.high*100).toFixed(2)}%)`: "");
export const gmpTone=(value:number|null|undefined)=>value==null?'gmp-neutral':value>0?'gmp-positive':value<0?'gmp-negative':'gmp-neutral';
export function sizeLabel(p:IPO){
 if(p.size!=null)return p.sizeLabel||money(p.size)+' Cr';
 if(!p.open&&p.issueDisclosureUrl){
  const shares=(p.freshShares||0)+(p.ofsShares||0);
  if(shares&&!(p.freshIssue||p.ofsIssue))return 'Up to '+shares.toLocaleString('en-IN')+' shares';
  if(p.freshIssue||p.ofsIssue)return 'Price pending';
 }
 return p.sizeLabel||(p.sizeEvidence?.length===1?'Awaiting another issue-size report':p.sizeEvidence?.length?'Waiting for comparable issue-size figures':'Awaiting issuer disclosure');
}
export const allocationLabel=(p:RetailQuote)=>p.allocationCategory||'Retail issue · est.';
export function retailPercentLabel(p:RetailQuote) {
 if(p.retailQuotaPercent==null)return '';
 const bound=p.retailBound==='minimum'?'≥':p.retailBound==='maximum'?'≤':'';
 return bound+p.retailQuotaPercent.toLocaleString('en-IN',{maximumFractionDigits:2})+'%'+(p.retailBasis==='net'?' of net issue':'');
}
export function retailAmountLabel(p:RetailQuote) {
 const bound=p.retailBound==='minimum'?'≥':p.retailBound==='maximum'?'≤':'';
 return p.retailQuotaSize==null?'':bound+'₹'+p.retailQuotaSize.toFixed(2)+' Cr';
}
export function retailQuotaLabel(p:RetailQuote) {
 const amount=retailAmountLabel(p),percent=retailPercentLabel(p);
 if(!amount)return percent||'Awaiting prospectus';
 return percent?amount+' ('+percent+')':amount;
}
export const retailSubscriptionLabel=(p:IPO)=>p.retailSubscription==null?(issueStatus(p)==='Awaiting listing'?'Not reported':issueStatus(p)==='Open now'?'Awaiting exchange update':'Shown after bidding opens'):`${p.retailSubscription.toFixed(2)}x`;
const offerAmount=(amount:number|undefined|null,shares:number|undefined|null)=>amount!=null&&(amount>0||shares==null)?(amount===0?'None':`₹${amount.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:3})} Cr`):shares!=null?`${shares.toLocaleString('en-IN')} shares`:'Amount not disclosed';
export const offerAmountLabel=offerAmount;
export const issueTypeLabel=(p:IPO)=>{
 const fresh=offerAmount(p.freshIssue,p.freshShares),ofs=offerAmount(p.ofsIssue,p.ofsShares);
 if(!p.issueType){const state=p.offerEvidence?.length?(p.offerEvidence.length===1?'Awaiting another offer report':'Offer type differs by source'):'Awaiting offer document';const amounts=[p.freshIssue!=null||p.freshShares!=null?`Fresh (${fresh})`:'',p.ofsIssue!=null||p.ofsShares!=null?`OFS (${ofs})`:''].filter(Boolean);return amounts.length?`${state} · ${amounts.join(' + ')}`:state;}
 return p.issueType==='Hybrid'?`Hybrid · Fresh (${fresh}) + OFS (${ofs})`:p.issueType==='Fresh issue'?`Fresh issue (${fresh})`:`OFS (${ofs})`;
};
