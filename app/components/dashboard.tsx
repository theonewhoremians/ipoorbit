'use client';
import {useState,useEffect,useRef,useCallback} from 'react';
import {motion,AnimatePresence,MotionConfig,useIsPresent,useReducedMotion} from 'framer-motion';
import {SwitchButtons,cardMotion,shiftTransition,usePanelSwitch} from './transitions';
import {ArrowUpRight,ArrowRight,Search,Bookmark,CalendarDays,Clock3,ArrowUpDown,LayoutGrid,RefreshCw,X,SlidersHorizontal,Pause,Play,Orbit as OrbitIcon,ExternalLink,FileText,Check} from 'lucide-react';
import OrbitSelect from './orbit-select';
import Orbit from './orbit';
import Research from './research';
import CompanyLogo from './company-logo';
import IPOCalendar from './ipo-calendar';
import {snapshot,snapshotDate,money,gmpLabel,sizeLabel,dateLabel,issueStatus,matchesBoard,pastBoard,allocationLabel,retailQuotaLabel,retailAmountLabel,retailPercentLabel,retailSubscriptionLabel,issueTypeLabel,offerAmountLabel,gmpTone,type IPO,type IPOOfferEvidence} from '../../lib/ipos';
type Extra={dates?:Record<string,string>;risks?:string[];about?:string;financials?:{headers:string[];rows:string[][]}[];facts:{label:string;value:string}[];documents:{title:string;url:string}[];error?:string};
type News={title:string;url:string;publishedAt:string|null;publisher:string};
const sections = ['Discover','Calendar','Newsroom','AI Research'];
const views = [...sections, 'Watchlist'];
const detailTabs = ['Overview','News & updates','Financials & filings','AI research'];
const filters = ['All IPOs','Upcoming','Open now','Pipeline'];

function Mark({ipo}:{ipo:IPO;index?:number}){return <CompanyLogo id={ipo.id} name={ipo.name} source={ipo.source} logoUrls={ipo.logoUrls}/>}
function SourceChecks({ipo}:{ipo:IPO}){
 const amount=(value:number)=>'₹'+value.toLocaleString('en-IN',{maximumFractionDigits:3});
 const offers=(e:IPOOfferEvidence)=>[e.issueType,...(e.freshIssue!=null||e.freshShares!=null?['Fresh '+offerAmountLabel(e.freshIssue,e.freshShares)]:[]),...(e.ofsIssue!=null||e.ofsShares!=null?['OFS '+offerAmountLabel(e.ofsIssue,e.ofsShares)]:[])].filter(Boolean).join(' · ');
 const terms=ipo.termsEvidence||[];
 const allocations=terms.filter(r=>r.allocationCategory===ipo.allocationCategory&&(r.retailQuotaSize!=null||r.retailQuotaPercent!=null));
 const upcoming=!ipo.open||issueStatus(ipo)==='Upcoming';
 const groups=[
  {label:'GMP',rows:(ipo.gmpEvidence||[]).map(e=>({provider:e.provider,url:e.url,value:amount(e.value)}))},
  {label:'Issue size',rows:(ipo.sizeEvidence||[]).map(e=>({provider:e.provider,url:e.url,value:amount(e.value)+' Cr'}))},
  {label:allocationLabel(ipo),rows:allocations.length?allocations.map(r=>({...r,value:retailQuotaLabel(r)})):ipo.retailSource?[{...ipo.retailSource,value:retailQuotaLabel(ipo)}]:[]},
  {label:'Price band',rows:terms.filter(r=>r.low&&r.high).map(r=>({...r,value:r.low===r.high?amount(r.high!):amount(r.low!)+' – '+amount(r.high!)}))},
  {label:'Lot size',rows:terms.filter(r=>r.lot).map(r=>({...r,value:r.lot!.toLocaleString('en-IN')}))},
  {label:'Retail subscription',rows:upcoming||ipo.allocationCategory?[]:terms.filter(r=>r.retailSubscription!=null).map(r=>({...r,url:r.subscriptionUrl||r.url,value:r.retailSubscription!.toFixed(2)+'x'}))},
  {label:'Application dates',rows:terms.filter(r=>r.open&&r.close).map(r=>({...r,value:dateLabel(r.open!)+' – '+dateLabel(r.close!)}))},
  {label:'Allotment',rows:terms.filter(r=>r.allotment).map(r=>({...r,value:dateLabel(r.allotment!)}))},
  {label:'Listing',rows:terms.filter(r=>r.listing).map(r=>({...r,value:dateLabel(r.listing!)}))},
  {label:'Fresh / OFS',rows:(ipo.offerEvidence||[]).map(e=>({provider:e.provider,url:e.url,value:offers(e)})).filter(e=>e.value)}
 ].filter(group=>group.rows.length);
 if(!groups.length)return null;
 return <details className="source-checks"><summary>Compare source reports</summary><div className="source-checks-body">{groups.map(group=><div key={group.label}><strong>{group.label}</strong><div>{group.rows.map(row=><a key={row.provider} href={row.url} target="_blank" rel="noreferrer">{row.provider} · {row.value}<ExternalLink size={12}/></a>)}</div></div>)}</div></details>;
}
function NewsFeed({company='India',compact=false}:{company?:string;compact?:boolean}){
 const [items,setItems]=useState<News[]>([]),[busy,setBusy]=useState(true),[error,setError]=useState(''),[cycle,setCycle]=useState(0),[updated,setUpdated]=useState('');
 useEffect(()=>{const timer=setInterval(()=>setCycle(c=>c+1),300000);return()=>clearInterval(timer)},[]);
 useEffect(()=>{const controller=new AbortController();setBusy(true);setItems([]);setError('');fetch('/api/news?company='+encodeURIComponent(company),{signal:controller.signal}).then(r=>r.json() as Promise<{items:News[];error?:string;updatedAt?:string}>).then(d=>{setItems(d.items||[]);setError(d.error||'');setUpdated(d.updatedAt||'');}).catch(e=>{if(e.name!=='AbortError')setError('The news feed is unavailable. Please try again.');}).finally(()=>{if(!controller.signal.aborted)setBusy(false)});return()=>controller.abort()},[company,cycle]);
 return <section className={'news-feed '+(compact?'compact':'')}><div className="section-top"><div><span className="eyebrow">THE LATEST</span><h2>{compact?'On the radar':'News & updates'}</h2></div><button className="icon-button" title="Refresh news" aria-label="Refresh news" onClick={()=>setCycle(c=>c+1)} disabled={busy}><RefreshCw size={16} className={busy?'spin':''}/></button></div>
 {busy?<div className="loading-text">Finding the latest headlines…</div>:error?<div className="empty-small">{error}</div>:items.length===0?<div className="empty-small">No recent matching headlines found.</div>:items.slice(0,compact?4:24).map((n,i)=><a className="news-item" key={n.url+i} href={n.url} target="_blank" rel="noreferrer"><div className="news-meta">{n.publisher}<span>{n.publishedAt?new Date(n.publishedAt).toLocaleDateString('en-IN',{day:'numeric',month:'short'}):''}</span></div><h3>{n.title.replace(' - '+n.publisher,'')}</h3><ArrowUpRight size={16}/></a>)}
 <a className="text-link" href={'https://news.google.com/search?q='+encodeURIComponent(company+' IPO')+'&hl=en-IN&gl=IN&ceid=IN:en'} target="_blank" rel="noreferrer">Explore all news <ArrowUpRight size={15}/></a>{!compact&&updated&&<p className="fine-print">Retrieved {new Date(updated).toLocaleString('en-IN')} · Google News · relevance may vary</p>}</section>
}
function mergeExtra(primary:Extra,ipo:IPO):Extra {
 const more=ipo.supplement;
 const documents=[...(primary.documents||[]),...(more?.documents||[])];
 if(ipo.issueDisclosureUrl)documents.push({title:ipo.open?'Offer filing':'Draft offer filing',url:ipo.issueDisclosureUrl});
 const financials=primary.financials?.some(t=>t.rows.length)?primary.financials:more?.financials;
 const risks=primary.risks?.length?primary.risks:more?.risks;
 return {
  ...primary,financials,risks,
  facts:(primary.facts||[]).filter(f=>!/^[-—–]$|^TBA$|^NA$/i.test(f.value)&&!/^(?:issue size|fresh issue|offer for sale|OFS|price band|lot size|retail subscription|issue type)$/i.test(f.label)),
  about:primary.about&&primary.about.length>30?primary.about:more?.about,
  documents:[...new Map(documents.map(d=>[d.url,d])).values()],
  error:financials?.length||documents.length?undefined:primary.error
 };
}
function Detail({ipo,onClose,saved,onSave}:{ipo:IPO;onClose:()=>void;saved:boolean;onSave:()=>void}){
 const {active:tab,select:setTab,shift}=usePanelSwitch(detailTabs);
 const reduce=useReducedMotion();
 const present=useIsPresent();
 const [primary,setPrimary]=useState<Extra|null>(null);const extra=primary?mergeExtra(primary,ipo):null;const dialog=useRef<HTMLDialogElement>(null);const [lots,setLots]=useState(ipo.board==='SME'?2:1);
 useEffect(()=>{const el=dialog.current;el?.showModal();const before=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{el?.close();document.body.style.overflow=before;}},[]);
 useEffect(()=>{const ac=new AbortController();const refreshDetails=()=>{if(!ipo.source.startsWith('https://www.ipomarket.in/ipo/')||ipo.source.endsWith('/upcoming')){setPrimary({facts:[],documents:[]});return}return fetch('/api/company?source='+encodeURIComponent(ipo.source),{signal:ac.signal}).then(r=>r.json() as Promise<Extra>).then(setPrimary).catch(e=>{if(e.name!=='AbortError')setPrimary({facts:[],documents:[],error:'Unable to load additional disclosures.'})})};refreshDetails();const timer=setInterval(refreshDetails,300000);return()=>{ac.abort();clearInterval(timer)}},[ipo.source]);
 return <motion.dialog ref={dialog} className="detail-dialog" layoutRoot layoutScroll data-closing={!present}
  aria-labelledby="detail-title" onCancel={e=>{e.preventDefault();onClose()}}
  onClick={e=>{if(e.target===e.currentTarget)onClose()}}
  initial={reduce?false:{opacity:0,y:14}} animate={{opacity:1,y:0}}
  exit={reduce?undefined:{opacity:0,y:8,transition:{duration:.14}}} transition={shiftTransition}>
  <div className="detail-inner">
   <div className="detail-top"><span className="eyebrow">COMPANY INTELLIGENCE</span><button autoFocus className="icon-button" aria-label="Close company details" onClick={onClose}><X/></button></div><div className="detail-title"><Mark ipo={ipo}/><div><span className="muted">{ipo.board} · {ipo.sector}</span><h2 id="detail-title">{ipo.name}</h2></div></div><div className="detail-actions"><span className="status">{issueStatus(ipo)}</span><button className="secondary" onClick={onSave}>{saved?<Check size={15}/>:<Bookmark size={15}/>} {saved?'Saved to watchlist':'Add to watchlist'}</button><a className="text-link" href={ipo.source} target="_blank" rel="noreferrer">IPO data <ExternalLink size={14}/></a></div>
   <motion.div layoutScroll className="tabs detail-tabs">
    <SwitchButtons items={detailTabs} active={tab} onSelect={setTab}/>
   </motion.div>
   <motion.div key={tab} {...shift}>
 {tab==='Overview'?<><div className="detail-stats">{[['Price band',ipo.low?`${money(ipo.low)} – ${money(ipo.high)}`:'To be announced'],['Issue size',sizeLabel(ipo)],[allocationLabel(ipo),retailQuotaLabel(ipo)],...(ipo.allocationCategory?[]:[['Retail subscription',retailSubscriptionLabel(ipo)]]),['Issue type',issueTypeLabel(ipo)],['Fresh issue',offerAmountLabel(ipo.freshIssue,ipo.freshShares)],['OFS size',offerAmountLabel(ipo.ofsIssue,ipo.ofsShares)],['GMP · unofficial',gmpLabel(ipo)],['Lot size',ipo.lot?ipo.lot.toLocaleString('en-IN')+(ipo.allocationCategory?' units':' shares'):'To be announced'],['Market',ipo.board]].map(([k,v])=><div key={k} className={k==='GMP · unofficial'?gmpTone(ipo.gmp):undefined}><span>{k}</span><strong>{v}</strong></div>)}</div><SourceChecks ipo={ipo}/>{ipo.issueDisclosureUrl&&<p className="fine-print">Offer filing · <a href={ipo.issueDisclosureUrl} target="_blank" rel="noreferrer">Open filing</a>{ipo.issueDisclosureDate?` · ${dateLabel(ipo.issueDisclosureDate)} ${ipo.issueDisclosureDate.slice(0,4)}`:""}.</p>}{extra?.about&&<p className="company-about">{extra.about}</p>}<h3 className="subheading">IPO timeline</h3><div className="timeline">{[['Subscriptions open',dateLabel(ipo.open)],['Subscriptions close',dateLabel(ipo.close)],['Allotment',ipo.allotment?dateLabel(ipo.allotment):extra?.dates?.Allotment||'Not confirmed'],['Listing',ipo.listing?dateLabel(ipo.listing):extra?.dates?.Listing||'Not confirmed']].map(([k,v],i)=><div key={k}><span className={i<2?'timeline-dot known':'timeline-dot'}/><small>{k}</small><strong>{v}</strong></div>)}</div><div className="calculator"><div><h3>Application estimate · upper band</h3></div><label>Lots<input type="number" min={ipo.board==='SME'?2:1} max="10000" value={lots} onChange={e=>setLots(Math.min(10000,Math.max(ipo.board==='SME'?2:1,Number(e.target.value)||1)))}/></label><strong>{ipo.high&&ipo.lot?money(ipo.high*ipo.lot*lots):'Awaiting lot size'}</strong></div>{!!extra?.risks?.length&&<div className="company-risks"><h3>Risk factors</h3><ul>{extra.risks.map((risk,i)=><li key={i}>{risk}</li>)}</ul></div>}<NewsFeed company={ipo.name} compact/></>:tab==='News & updates'?<NewsFeed company={ipo.name}/>:tab==='AI research'?<Research ipos={[ipo]} companyId={ipo.id} onSelect={()=>{}}/>:<section className="filings"><h3>Financial information & disclosures</h3>{!extra?<p>Loading disclosures…</p>:<>{extra.error&&<p className="notice">{extra.error}</p>}{extra.financials?.map((table,i)=><div className="financial-table" key={i}><table><thead><tr>{table.headers.map((h,j)=><th key={j}>{h}</th>)}</tr></thead><tbody>{table.rows.map((row,j)=><tr key={j}>{row.map((cell,k)=><td key={k}>{cell}</td>)}</tr>)}</tbody></table></div>)}{extra.facts.length?<div className="facts">{extra.facts.map((f,i)=><div key={i}><span>{f.label}</span><strong>{f.value}</strong></div>)}</div>:!extra.financials?.length&&<p className="notice">Financial statements are unavailable.</p>}{extra.documents.map((d,i)=><a className="document-link" key={i} href={d.url} target="_blank" rel="noreferrer"><FileText size={18}/>{d.title}<ArrowUpRight size={16}/></a>)}</>}<a className="document-link" href={ipo.source} target="_blank" rel="noreferrer"><FileText size={18}/>Open full IPO source<ArrowUpRight size={16}/></a><a className="document-link" href="https://www.sebi.gov.in/filings/public-issues.html" target="_blank" rel="noreferrer"><FileText size={18}/>SEBI public issue filings<ArrowUpRight size={16}/></a></section>}
   </motion.div>
   <p className="fine-print">Public-source information may change. This is informational, not investment advice.</p>
  </div>
 </motion.dialog>
}
const indiaDay = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Kolkata'});
const dayMs = 86_400_000;

function ClosingCountdown({open, close}: Pick<IPO,'open'|'close'>) {
 const end = Date.parse(close);
 if (!Number.isFinite(end)) {
  return <span className="closing-countdown"><Clock3 size={17}/>Close date pending</span>;
 }
 // Compare Indian calendar dates at the same UTC boundary, independent of the viewer's timezone.
 const days = Math.round((end - Date.parse(indiaDay.format(new Date()))) / dayMs);
 const duration = (end - Date.parse(open)) / dayMs;
 const remaining = duration > 0 ? Math.min(1, days / duration) : 1;
 return (
  <time className="closing-countdown" dateTime={close} title={'Closes '+dateLabel(close)} data-final={days<=1}>
   {days>0 ? <>
    <span className="closing-dial">
     <svg width="34" height="34" viewBox="0 0 36 36" aria-hidden="true">
      <circle cx="18" cy="18" r="16"/>
      <circle cx="18" cy="18" r="16" pathLength="100" strokeDasharray="100" strokeDashoffset={100*(1-remaining)}/>
     </svg>
     <strong>{days}</strong>
    </span>
    <span>{days===1?' day left':' days left'}</span>
   </> : <><Clock3 size={18} aria-hidden="true"/>{days===0?'Closes today':'Closed'}</>}
  </time>
 );
}

function OpenIPOContent({ipo,index,saved,onToggle,onSelect}:{ipo:IPO;index:number;saved:boolean;onToggle:()=>void;onSelect:()=>void}){
 const offerTotal=(ipo.freshIssue||0)+(ipo.ofsIssue||0);
 const freshWidth=offerTotal>0?(ipo.freshIssue||0)/offerTotal*100:0;
 const ofsWidth=offerTotal>0?(ipo.ofsIssue||0)/offerTotal*100:0;
 const hasOfferDetails=ipo.freshIssue!=null||ipo.ofsIssue!=null||ipo.freshShares!=null||ipo.ofsShares!=null;
 const retailPercent=ipo.retailQuotaPercent;
 const gmpText=ipo.gmp==null?'NA':`${ipo.gmp>0?'+':ipo.gmp<0?'−':''}${money(Math.abs(ipo.gmp))}`;
 const gmpPercent=ipo.gmp!=null&&ipo.high?`${ipo.gmp>0?'+':ipo.gmp<0?'−':''}${(Math.abs(ipo.gmp)/ipo.high*100).toFixed(2)}%`:null;
 return <>
  <div className="open-card-header">
   <div className="card-identity">
    <Mark ipo={ipo} index={index}/>
    <div className="card-heading">
     <button className="company-title" onClick={onSelect}>{ipo.name}<ArrowUpRight size={16}/></button>
     <div className="company-sub">{ipo.sector} · {ipo.board}</div>
    </div>
   </div>
   <div className={'open-gmp '+gmpTone(ipo.gmp)} role="group" aria-label="Unofficial grey market premium" title="Grey market premium (unofficial)">
    <strong key={gmpPercent??gmpText}>{gmpPercent??gmpText}</strong>
    {gmpPercent!=null&&<span className="open-gmp-change">{gmpText}</span>}
   </div>
   <button className={'save-button '+(saved?'saved':'')} aria-label={(saved?'Remove ':'Save ')+ipo.name} aria-pressed={saved} onClick={onToggle}>
    <Bookmark size={17} fill={saved?'currentColor':'none'}/>
   </button>
  </div>
  <div className="open-summary-grid">
   <section className="open-summary-card">
    <div className="open-summary-heading"><span>Issue size</span>{ipo.issueType&&<small>{ipo.issueType}</small>}</div>
    <strong className="open-summary-value" data-pending={ipo.size==null}>{sizeLabel(ipo)}</strong>
    {offerTotal>0&&<div className="open-split-track" aria-hidden="true">
     <span className="open-split-fresh" style={{width:`${freshWidth}%`}}/>
     <span className="open-split-ofs" style={{width:`${ofsWidth}%`}}/>
    </div>}
    {hasOfferDetails&&<div className="open-split-labels">
     {(ipo.freshIssue!=null||ipo.freshShares!=null)&&<span>Fresh {offerAmountLabel(ipo.freshIssue,ipo.freshShares)}</span>}
     {(ipo.ofsIssue!=null||ipo.ofsShares!=null)&&<span>OFS {offerAmountLabel(ipo.ofsIssue,ipo.ofsShares)}</span>}
    </div>}
   </section>
   <section className="open-summary-card">
    <div className="open-summary-heading"><span>{allocationLabel(ipo)}</span></div>
    <strong className="open-summary-value" data-pending={ipo.retailQuotaSize==null&&retailPercent==null}>{retailAmountLabel(ipo)||retailPercentLabel(ipo)||'Awaiting prospectus'}</strong>
    {retailPercent!=null&&<div className="open-retail-track" aria-hidden="true">
     <span style={{width:`${Math.max(0,Math.min(100,retailPercent))}%`}}/>
    </div>}
    <span className="open-summary-note">{ipo.retailQuotaSize!=null?(retailPercent!=null?retailPercentLabel(ipo)+(ipo.retailBasis==='net'?'':' of the issue'):'Retail allocation'):''}</span>
   </section>
  </div>
  <div className="open-card-footer">
   {issueStatus(ipo)==='Awaiting listing'&&ipo.listing
    ? <time className="closing-countdown" dateTime={ipo.listing}>
       <CalendarDays size={17} color="var(--accent)" aria-hidden="true"/>
       Lists {dateLabel(ipo.listing)}
      </time>
    : <ClosingCountdown open={ipo.open} close={ipo.close}/>}
   <div className="open-card-actions">
    <div className="open-source-links">
     <a className="card-source" href={ipo.source} target="_blank" rel="noreferrer" aria-label={'IPO data source for '+ipo.name}>IPO data <ExternalLink size={13}/></a>
     {ipo.issueDisclosureUrl&&<a className="card-source" href={ipo.issueDisclosureUrl} target="_blank" rel="noreferrer" aria-label={'Official offer filing for '+ipo.name}>Offer filing <ExternalLink size={13}/></a>}
    </div>
    <button aria-label={'View '+ipo.name+' details'} onClick={onSelect}><ArrowRight size={17}/></button>
   </div>
  </div>
 </>;
}

export default function Dashboard(){
 const [ipos,setIpos]=useState<IPO[]>([]),[updated,setUpdated]=useState(snapshotDate),[loading,setLoading]=useState(false);
 const {active:view,select:setView,shift}=usePanelSwitch(views);
 const [filter,setFilter]=useState('All IPOs'),[board,setBoard]=useState('All boards'),[query,setQuery]=useState(''),[sort,setSort]=useState('Opening soon'),[selected,setSelected]=useState<IPO|null>(null),[saved,setSaved]=useState<string[]>([]),[paused,setPaused]=useState(false),[storageError,setStorageError]=useState('');
 const reduce=useReducedMotion();const [month,setMonth]=useState(()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit'}).format(new Date()));
 const refresh=useCallback(async()=>{setLoading(true);try{const r=await fetch('/api/ipos');if(!r.ok)throw Error();const d=await r.json() as {ipos:IPO[];updatedAt:string;mode:string};let items=d.ipos,updatedAt=d.updatedAt;try{const saved=JSON.parse(localStorage.getItem('ipo-orbit-data-v1')||'null') as {ipos?:IPO[];updatedAt?:string}|null;if(Array.isArray(saved?.ipos)&&saved.ipos.length){if(d.mode==='partial'){const records=new Map<string,IPO>(saved.ipos.map(p=>[p.id,p] as [string,IPO]));for(const p of d.ipos)records.set(p.id,p);items=[...records.values()];}else if(d.mode==='snapshot'){items=saved.ipos;updatedAt=saved.updatedAt||updatedAt;}}if(d.mode!=='snapshot')localStorage.setItem('ipo-orbit-data-v1',JSON.stringify({...d,ipos:items}));}catch{}setIpos(items);setSelected(current=>current?(items.find(p=>p.id===current.id)??null):null);setUpdated(updatedAt);}catch{}finally{setLoading(false)}},[]);
 useEffect(()=>{try{const saved=JSON.parse(localStorage.getItem('ipo-orbit-data-v1')||'null') as {ipos?:IPO[];updatedAt?:string}|null;if(Array.isArray(saved?.ipos)&&saved.ipos.length){setIpos(saved.ipos);if(saved.updatedAt)setUpdated(saved.updatedAt);}}catch{}refresh();const id=setInterval(refresh,60000);const tick=setInterval(()=>setIpos(p=>p.filter(x=>issueStatus(x)!=='Closed')),30000);const resume=()=>{if(document.visibilityState==='visible')refresh()};document.addEventListener('visibilitychange',resume);window.addEventListener('online',refresh);try{const value=JSON.parse(localStorage.getItem('ipo-orbit-watchlist-v1')||'[]');if(Array.isArray(value))setSaved(value.filter(x=>typeof x==='string'));}catch{}return()=>{clearInterval(id);clearInterval(tick);document.removeEventListener('visibilitychange',resume);window.removeEventListener('online',refresh)}},[refresh]);
 const toggle=(id:string)=>setSaved(prev=>{const next=prev.includes(id)?prev.filter(x=>x!==id):[...prev,id];try{localStorage.setItem('ipo-orbit-watchlist-v1',JSON.stringify(next));}catch{setStorageError('Your browser could not save the watchlist. Changes will last for this visit.');}return next});
 const past=board===pastBoard;
 const now=new Date();
 const activeIpos=ipos.filter(p=>matchesBoard(p,'All boards','All IPOs',now));
 const filtered=ipos.filter(p=>
  matchesBoard(p,board,filter,now)&&
  (view!=='Watchlist'||saved.includes(p.id))&&
  (view==='Calendar'||`${p.name} ${p.sector}`.toLowerCase().includes(query.toLowerCase()))
 ).sort((a,b)=>{
  if(sort==='Issue size')return (b.size||0)-(a.size||0);
  if(sort==='Company A–Z')return a.name.localeCompare(b.name);
  const date=(p:IPO)=>past?p.listing:p.open;
  return (date(a)||'9999').localeCompare(date(b)||'9999');
 });
 const dateSort=past?'Listing soon':'Opening soon';
 const scheduled=activeIpos.filter(p=>p.open);const upcoming=activeIpos.filter(p=>issueStatus(p)==='Upcoming');const total=scheduled.reduce((n,p)=>n+(p.size||0),0);
 function selectIPO(p:IPO){setSelected(p);window.history.replaceState(null,'','#'+p.id)}
 useEffect(()=>{const id=window.location.hash.slice(1);if(id){const found=ipos.find(p=>p.id===id);if(found)setSelected(found)}},[ipos]);
 const changeMonth=(delta:number)=>setMonth(current=>{
  const d=new Date(current+'-01T12:00:00');
  d.setMonth(d.getMonth()+delta);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
 });
 return <MotionConfig reducedMotion="user"><div className="site-shell"><header className="header"><a href="/" className="brand"><span className="brand-icon"><OrbitIcon size={25}/></span>ipo<span className="brand-light">orbit</span><span className="beta">BETA</span></a>
  <nav aria-label="Main navigation">
   <SwitchButtons navigation items={sections} active={view} onSelect={setView}/>
  </nav>
  <button className={'watch-button '+(view==='Watchlist'?'selected':'')} aria-pressed={view==='Watchlist'} onClick={()=>setView('Watchlist')}><Bookmark size={16}/> <span>Watchlist</span><b>{saved.length}</b></button></header>
 <main><div className="market-strip"><span className="strip-date">{new Date(updated).toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'})}</span></div>
 <AnimatePresence initial={false}>
  {view==='Discover'&&<motion.div key="discover-banner" className="hero-transition"
    initial={reduce?false:{height:0,opacity:0}} animate={{height:'auto',opacity:1}}
    exit={reduce?undefined:{height:0,opacity:0}} transition={reduce?{duration:0}:shiftTransition}>
    <section className={'hero '+(paused||reduce?'motion-paused':'')}><div className="hero-copy"><div className="eyebrow"><span className="tiny-line"/> AHEAD OF THE OPENING BELL</div><h1>The next big thing.<br/><span>Before it’s listed.</span></h1><div className="hero-actions"><button className="primary" onClick={()=>document.getElementById('explore')?.scrollIntoView({behavior:reduce?'instant':'smooth'})}>Explore IPOs <ArrowUpRight size={18}/></button><button className="hero-calendar" onClick={()=>setView('Calendar')}><CalendarDays size={16}/> IPO calendar <ArrowRight size={15}/></button></div></div><div className="hero-art"><div className="art-coordinate">ORB / 001 <span>THE NEXT FRONTIER</span></div><Orbit paused={paused||!!reduce}/><div className="orbital-label label-one"><span className="tiny-dot"/> NEW OPPORTUNITIES<br/><strong>{upcoming.length.toString().padStart(2,'0')} <small>on the horizon</small></strong></div><div className="orbital-label label-two">DISCOVER. RESEARCH. FOLLOW.<span>19.0760° N &nbsp; 72.8777° E</span></div><button className="motion-button" aria-label={paused?'Play animation':'Pause animation'} onClick={()=>setPaused(p=>!p)}>{paused?<Play size={12}/>:<Pause size={12}/>}</button></div></section>
  </motion.div>}
 </AnimatePresence>
 <section className="stats-bar">{[[String(upcoming.length).padStart(2,'0'),'Upcoming IPOs','On the horizon'],[String(activeIpos.filter(p=>issueStatus(p)==='Open now').length).padStart(2,'0'),'Open for subscription','Accepting applications'],[money(Math.round(total))+' Cr','Tracked issue value','Scheduled issues'],[String(activeIpos.filter(p=>!p.open).length).padStart(2,'0'),'In the pipeline','Dates yet to be announced']].map(([value,title,note],i)=><div className="stat" key={title}><div><span>{title}</span>{i===0?<ArrowUpRight size={16}/>:i===1?<span className="tiny-dot"/>:null}</div><strong>{value}</strong><small>{note}</small></div>)}</section>
 <motion.div key={view} {...shift} className={'content-grid '+(['Discover','Calendar','AI Research'].includes(view)?'no-latest':'')} id="explore"><section className="main-content"><div className="section-top"><div>{view==='Watchlist'&&<span className="eyebrow">YOUR PERSONAL RADAR</span>}<h2>{view==='Discover'?'Explore IPOs':view==='Watchlist'?'Your watchlist':view==='Calendar'?'IPO calendar':view==='AI Research'?'AI research':'The newsroom'}{view!=='AI Research'&&<span className="count">{view==='Newsroom'?activeIpos.length:filtered.length}</span>}</h2></div><button className="refresh-button" disabled={loading} onClick={refresh}><RefreshCw size={14} className={loading?'spin':''}/><span>{loading?'Refreshing':'Refresh'}</span></button></div>
 {storageError&&<p role="status" className="notice">{storageError}</p>}
 {view==='AI Research'?<Research ipos={ipos} onSelect={selectIPO}/>:view==='Newsroom'?<NewsFeed/>:<><div className="toolbar">{view!=='Calendar'&&<label className="search-box"><Search size={17}/><input aria-label="Search companies" placeholder="Search a company or sector…" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button aria-label="Clear search" onClick={()=>setQuery('')}><X size={14}/></button>}</label>}
  <OrbitSelect label="Filter market board" icon={SlidersHorizontal} options={['All boards','Mainboard','SME',pastBoard]} value={board} onChange={setBoard}/>
 </div>
 {view==='Calendar'?<IPOCalendar ipos={filtered} month={month} onMonthChange={changeMonth} onSelect={selectIPO}/>:<><div className="filter-row">
  {past
   ? <span className="past-board-status"><Clock3 size={15} aria-hidden="true"/>Awaiting listing</span>
   : <div className="tabs"><SwitchButtons items={filters} active={filter} onSelect={setFilter}/></div>}
  <OrbitSelect label="Sort IPOs" icon={ArrowUpDown} options={[dateSort,'Issue size','Company A–Z']}
   value={sort==='Opening soon'?dateSort:sort} onChange={value=>setSort(value===dateSort?'Opening soon':value)}/>
 </div>
  <div className="cards" key={past?pastBoard:'active'}>
   <AnimatePresence mode="popLayout" initial={false}>
    {filtered.map((p,i)=>{
     const status=issueStatus(p);
     const useOpenCard=status==='Open now'||status==='Awaiting listing';
     return <motion.article key={p.id} {...cardMotion(i,reduce)} className={useOpenCard?'ipo-card open-ipo-card':'ipo-card'}>
      {useOpenCard ? <OpenIPOContent ipo={p} index={i} saved={saved.includes(p.id)} onToggle={()=>toggle(p.id)} onSelect={()=>selectIPO(p)}/> : <>
        <div className="card-top"><div className="card-identity"><Mark ipo={p} index={i}/><div className="card-heading"><button className="company-title" onClick={()=>selectIPO(p)}>{p.name}<ArrowUpRight size={16}/></button><div className="company-sub">{p.sector}<span>·</span>{p.board}</div></div></div><span className="status">{status==='Pipeline'?'Queue':status}</span><button className={"save-button "+(saved.includes(p.id)?"saved":"")} aria-label={(saved.includes(p.id)?"Remove ":"Save ")+p.name} aria-pressed={saved.includes(p.id)} onClick={()=>toggle(p.id)}><Bookmark size={17} fill={saved.includes(p.id)?"currentColor":"none"}/></button></div>
        <div className="card-metrics"><div className="metric-price"><span>Price band</span><strong>{p.low?`${money(p.low)} – ${money(p.high)}`:'To be announced'}</strong></div><div className="metric-size"><span>Issue size</span><strong>{sizeLabel(p)}</strong></div><div className={"metric-gmp gmp-metric "+gmpTone(p.gmp)}><span>GMP · unofficial</span><strong>{gmpLabel(p)}</strong></div><div className="metric-retail"><span>{allocationLabel(p)}</span><strong>{retailQuotaLabel(p)}</strong></div><div className="share-issue"><span>Issue type</span><strong>{issueTypeLabel(p)}</strong></div></div>
        <div className="card-bottom"><span><CalendarDays size={14}/>{p.open?`${dateLabel(p.open)} – ${dateLabel(p.close)}`:'Dates to be announced'}</span><div className="card-sources"><a className="card-source" href={p.source} target="_blank" rel="noreferrer" aria-label={'IPO data source for '+p.name}>IPO data <ExternalLink size={13}/></a>{p.issueDisclosureUrl&&<a className="card-source" href={p.issueDisclosureUrl} target="_blank" rel="noreferrer" aria-label={'Official offer filing for '+p.name}>Offer filing <ExternalLink size={13}/></a>}</div><button aria-label={'View '+p.name+' details'} onClick={()=>selectIPO(p)}><ArrowRight size={17}/></button></div>
      </>}
     </motion.article>;
    })}
   </AnimatePresence>
  </div>
  {filtered.length===0&&<div className="empty-state">
   {past?<CalendarDays size={30}/>:<Search size={30}/>}
   <h3>{past&&!query?(loading?'Checking listing dates…':view==='Watchlist'?'No saved IPOs awaiting listing':'No IPOs awaiting listing'):view==='Watchlist'&&!saved.length?'Your next opportunity belongs here.':'No IPOs match these filters.'}</h3>
   {(!past||query)&&<p>{view==='Watchlist'&&!saved.length?'Save a company using the bookmark on its card.':'Try a different company or board.'}</p>}
   <button className="secondary" onClick={()=>{setQuery('');setFilter('All IPOs');setBoard('All boards');setView('Discover')}}>Explore all IPOs <ArrowRight size={14}/></button>
  </div>}
  <div className="results-footer">Showing {filtered.length} {filtered.length===1?'company':'companies'}<span><LayoutGrid size={13}/> Mainboard &amp; SME</span></div></>}</>}
 </section>{!['Discover','Calendar','AI Research'].includes(view)&&<aside><NewsFeed compact/></aside>}</motion.div>
 <footer><a className="brand" href="/"><OrbitIcon size={22}/> ipo<span className="brand-light">orbit</span></a><p>Check prospectus for final terms. Not investment advice.</p><a href="https://www.ipomarket.in/ipo/upcoming" target="_blank" rel="noreferrer">Data sources <ArrowUpRight size={13}/></a></footer></main><AnimatePresence>{selected&&<Detail key={selected.id} ipo={selected} onClose={()=>{setSelected(null);window.history.replaceState(null,'',window.location.pathname)}} saved={saved.includes(selected.id)} onSave={()=>toggle(selected.id)}/>}</AnimatePresence></div></MotionConfig>
}





