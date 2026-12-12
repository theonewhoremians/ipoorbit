'use client';
import {useState,useEffect,useRef,useCallback} from 'react';
import {motion,AnimatePresence,MotionConfig,useIsPresent,useReducedMotion} from 'framer-motion';
import {SwitchButtons,cardMotion,shiftTransition,usePanelSwitch} from './transitions';
import {ArrowUpRight,ArrowRight,Search,Bookmark,CalendarDays,LayoutGrid,RefreshCw,X,SlidersHorizontal,Pause,Play,Orbit as OrbitIcon,ExternalLink,FileText,Check} from 'lucide-react';
import Orbit from './orbit';
import Research from './research';
import CompanyLogo from './company-logo';
import IPOCalendar from './ipo-calendar';
import {snapshot,snapshotDate,money,gmpLabel,sizeLabel,dateLabel,issueStatus,retailQuotaLabel,retailSubscriptionLabel,issueTypeLabel,offerAmountLabel,gmpTone,type IPO,type IPOOfferEvidence} from '../../lib/ipos';
type Extra={dates?:Record<string,string>;risks?:string[];about?:string;financials?:{headers:string[];rows:string[][]}[];facts:{label:string;value:string}[];documents:{title:string;url:string}[];error?:string};
type News={title:string;url:string;publishedAt:string|null;publisher:string};
const sections = ['Discover','Calendar','Newsroom','AI Research'];
const views = [...sections, 'Watchlist'];
const detailTabs = ['Overview','News & updates','Financials & filings','AI research'];
const filters = ['All IPOs','Upcoming','Open now','Pipeline'];

function Mark({ipo}:{ipo:IPO;index?:number}){return <CompanyLogo id={ipo.id} name={ipo.name} source={ipo.source}/>}
function SourceChecks({ipo}:{ipo:IPO}){
 const amount=(value:number)=>'₹'+value.toLocaleString('en-IN',{maximumFractionDigits:3});
 const offers=(e:IPOOfferEvidence)=>[e.issueType,...(e.freshIssue!=null||e.freshShares!=null?['Fresh '+offerAmountLabel(e.freshIssue,e.freshShares)]:[]),...(e.ofsIssue!=null||e.ofsShares!=null?['OFS '+offerAmountLabel(e.ofsIssue,e.ofsShares)]:[])].filter(Boolean).join(' · ');
 const groups=[
  {label:'GMP',rows:(ipo.gmpEvidence||[]).map(e=>({provider:e.provider,url:e.url,value:amount(e.value)}))},
  {label:'Issue size',rows:(ipo.sizeEvidence||[]).map(e=>({provider:e.provider,url:e.url,value:amount(e.value)+' Cr'}))},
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
function Detail({ipo,onClose,saved,onSave}:{ipo:IPO;onClose:()=>void;saved:boolean;onSave:()=>void}){
 const {active:tab,select:setTab,shift}=usePanelSwitch(detailTabs);
 const reduce=useReducedMotion();
 const present=useIsPresent();
 const [extra,setExtra]=useState<Extra|null>(null);const dialog=useRef<HTMLDialogElement>(null);const [lots,setLots]=useState(ipo.board==='SME'?2:1);
 useEffect(()=>{const el=dialog.current;el?.showModal();const before=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{el?.close();document.body.style.overflow=before;}},[]);
 useEffect(()=>{const ac=new AbortController();const refreshDetails=()=>fetch('/api/company?source='+encodeURIComponent(ipo.source),{signal:ac.signal}).then(r=>r.json() as Promise<Extra>).then(setExtra).catch(e=>{if(e.name!=='AbortError')setExtra({facts:[],documents:[],error:'Unable to load additional disclosures.'})});refreshDetails();const timer=setInterval(refreshDetails,300000);return()=>{ac.abort();clearInterval(timer)}},[ipo.source]);
 return <motion.dialog ref={dialog} className="detail-dialog" layoutRoot layoutScroll data-closing={!present}
  aria-labelledby="detail-title" onCancel={e=>{e.preventDefault();onClose()}}
  onClick={e=>{if(e.target===e.currentTarget)onClose()}}
  initial={reduce?false:{opacity:0,y:14}} animate={{opacity:1,y:0}}
  exit={reduce?undefined:{opacity:0,y:8,transition:{duration:.14}}} transition={shiftTransition}>
  <div className="detail-inner">
   <div className="detail-top"><span className="eyebrow">COMPANY INTELLIGENCE</span><button autoFocus className="icon-button" aria-label="Close company details" onClick={onClose}><X/></button></div><div className="detail-title"><Mark ipo={ipo}/><div><span className="muted">{ipo.board} · {ipo.sector}</span><h2 id="detail-title">{ipo.name}</h2></div></div><div className="detail-actions"><span className="status">{issueStatus(ipo)}</span><button className="secondary" onClick={onSave}>{saved?<Check size={15}/>:<Bookmark size={15}/>} {saved?'Saved to watchlist':'Add to watchlist'}</button><a className="text-link" href={ipo.source} target="_blank" rel="noreferrer">IPO Market data <ExternalLink size={14}/></a></div>
   <motion.div layoutScroll className="tabs detail-tabs">
    <SwitchButtons items={detailTabs} active={tab} onSelect={setTab}/>
   </motion.div>
   <motion.div key={tab} {...shift}>
 {tab==='Overview'?<><div className="detail-stats">{[['Price band',ipo.low?`${money(ipo.low)} – ${money(ipo.high)}`:'To be announced'],['Issue size',sizeLabel(ipo)],['Retail issue size · est.',retailQuotaLabel(ipo)],['Retail subscription',retailSubscriptionLabel(ipo)],['Issue type',issueTypeLabel(ipo)],['Fresh issue',offerAmountLabel(ipo.freshIssue,ipo.freshShares)],['OFS size',offerAmountLabel(ipo.ofsIssue,ipo.ofsShares)],['GMP · unofficial',gmpLabel(ipo)],['Lot size',ipo.lot?ipo.lot+' shares':'To be announced'],['Market',ipo.board]].map(([k,v])=><div key={k} className={k==='GMP · unofficial'?gmpTone(ipo.gmp):undefined}><span>{k}</span><strong>{v}</strong></div>)}</div><SourceChecks ipo={ipo}/>{ipo.issueDisclosureUrl&&<p className="fine-print">Official offer filing: <a href={ipo.issueDisclosureUrl} target="_blank" rel="noreferrer">Open filing</a>{ipo.issueDisclosureDate?` · checked ${dateLabel(ipo.issueDisclosureDate)}`:""}.</p>}{extra?.about&&<p className="company-about">{extra.about}</p>}<h3 className="subheading">IPO timeline</h3><div className="timeline">{[['Subscriptions open',dateLabel(ipo.open)],['Subscriptions close',dateLabel(ipo.close)],['Allotment',extra?.dates?.Allotment||'Not confirmed'],['Listing',extra?.dates?.Listing||'Not confirmed']].map(([k,v],i)=><div key={k}><span className={i<2?'timeline-dot known':'timeline-dot'}/><small>{k}</small><strong>{v}</strong></div>)}</div><div className="calculator"><div><h3>Application estimate · upper band</h3></div><label>Lots<input type="number" min={ipo.board==='SME'?2:1} max="10000" value={lots} onChange={e=>setLots(Math.min(10000,Math.max(ipo.board==='SME'?2:1,Number(e.target.value)||1)))}/></label><strong>{ipo.high&&ipo.lot?money(ipo.high*ipo.lot*lots):'Awaiting lot size'}</strong></div>{!!extra?.risks?.length&&<div className="company-risks"><h3>Risk factors</h3><ul>{extra.risks.map((risk,i)=><li key={i}>{risk}</li>)}</ul></div>}<NewsFeed company={ipo.name} compact/></>:tab==='News & updates'?<NewsFeed company={ipo.name}/>:tab==='AI research'?<Research ipos={[ipo]} companyId={ipo.id} onSelect={()=>{}}/>:<section className="filings"><h3>Financial information & disclosures</h3>{!extra?<p>Loading disclosures…</p>:<>{extra.error&&<p className="notice">{extra.error}</p>}{extra.financials?.map((table,i)=><div className="financial-table" key={i}><table><thead><tr>{table.headers.map((h,j)=><th key={j}>{h}</th>)}</tr></thead><tbody>{table.rows.map((row,j)=><tr key={j}>{row.map((cell,k)=><td key={k}>{cell}</td>)}</tr>)}</tbody></table></div>)}{extra.facts.length?<div className="facts">{extra.facts.map((f,i)=><div key={i}><span>{f.label}</span><strong>{f.value}</strong></div>)}</div>:<p className="notice">Verified financial statements are not available in this feed.</p>}{extra.documents.map((d,i)=><a className="document-link" key={i} href={d.url} target="_blank" rel="noreferrer"><FileText size={18}/>{d.title}<ArrowUpRight size={16}/></a>)}</>}<a className="document-link" href={ipo.source} target="_blank" rel="noreferrer"><FileText size={18}/>Open full IPO source<ArrowUpRight size={16}/></a><a className="document-link" href="https://www.sebi.gov.in/filings/public-issues.html" target="_blank" rel="noreferrer"><FileText size={18}/>SEBI public issue filings<ArrowUpRight size={16}/></a></section>}
   </motion.div>
   <p className="fine-print">Public-source information may change. This is informational, not investment advice.</p>
  </div>
 </motion.dialog>
}
function OpenIPOContent({ipo,index,saved,onToggle,onSelect}:{ipo:IPO;index:number;saved:boolean;onToggle:()=>void;onSelect:()=>void}){
 const hasBand=ipo.low!=null&&ipo.high!=null;
 const implied=hasBand&&ipo.gmp!=null?ipo.high!+ipo.gmp:null;
 const axisMin=hasBand?Math.min(ipo.low!,ipo.high!,implied??ipo.low!):0;
 const axisMax=hasBand?Math.max(ipo.low!,ipo.high!,implied??ipo.high!):1;
 const axisSpan=Math.max(axisMax-axisMin,1);
 const position=(value:number)=>Math.max(0,Math.min(100,(value-axisMin)/axisSpan*100));
 const floorPosition=hasBand?position(ipo.low!):0;
 const capPosition=hasBand?position(ipo.high!):100;
 const impliedPosition=implied==null?null:position(implied);
 const issueBandLeft=Math.min(floorPosition,capPosition);
 const issueBandWidth=Math.abs(capPosition-floorPosition);
 const gmpLineLeft=impliedPosition==null?0:Math.min(capPosition,impliedPosition);
 const gmpLineWidth=impliedPosition==null?0:Math.abs(capPosition-impliedPosition);
 const offerTotal=(ipo.freshIssue||0)+(ipo.ofsIssue||0);
 const freshWidth=offerTotal>0?(ipo.freshIssue||0)/offerTotal*100:0;
 const ofsWidth=offerTotal>0?(ipo.ofsIssue||0)/offerTotal*100:0;
 const hasOfferDetails=ipo.freshIssue!=null||ipo.ofsIssue!=null||ipo.freshShares!=null||ipo.ofsShares!=null;
 const retailPercent=ipo.retailQuotaPercent??(ipo.retailQuotaSize!=null&&ipo.size?ipo.retailQuotaSize/ipo.size*100:null);
 const gmpText=ipo.gmp==null?'NA':`${ipo.gmp>0?'+':ipo.gmp<0?'−':''}${money(Math.abs(ipo.gmp))}`;
 const gmpPercent=ipo.gmp!=null&&ipo.high?`${ipo.gmp>0?'+':ipo.gmp<0?'−':''}${(Math.abs(ipo.gmp)/ipo.high*100).toFixed(2)}%`:null;
 const today=Date.parse(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata'}).format(new Date())+'T00:00:00Z');
 const close=ipo.close?Date.parse(ipo.close+'T00:00:00Z'):NaN;
 const open=ipo.open?Date.parse(ipo.open+'T00:00:00Z'):today;
 const daysToClose=Number.isFinite(close)?Math.round((close-today)/86400000):null;
 const closeText=daysToClose==null?'Closing date not announced':daysToClose<0?'Subscription window ended':daysToClose===0?'Closes today':`Closes in ${daysToClose} ${daysToClose===1?'day':'days'}`;
 const windowProgress=Number.isFinite(close)&&close>open?Math.max(0,Math.min(100,(today-open)/(close-open)*100)):100;
 return <>
  <div className="open-card-header"><div className="card-identity"><Mark ipo={ipo} index={index}/><div className="card-heading"><button className="company-title" onClick={onSelect}>{ipo.name}<ArrowUpRight size={16}/></button><div className="company-sub">{ipo.sector}<span>·</span>{ipo.board}</div></div></div><div className={'open-gmp '+gmpTone(ipo.gmp)} role="group" aria-label="Unofficial grey market premium"><strong key={gmpText}>{gmpText}</strong>{gmpPercent&&<span className={'open-gmp-percent '+gmpTone(ipo.gmp)}>{gmpPercent}</span>}</div><button className={'save-button '+(saved?'saved':'')} aria-label={(saved?'Remove ':'Save ')+ipo.name} aria-pressed={saved} onClick={onToggle}><Bookmark size={17} fill={saved?'currentColor':'none'}/></button></div>
  <section className="open-price-panel" aria-label="IPO price band and estimated GMP price"><div className="open-price-heading"><span>Price band</span>{implied!=null&&<strong className={'open-implied-value '+gmpTone(ipo.gmp)}>{money(implied)}</strong>}</div>{hasBand?<><div className="open-price-track" aria-hidden="true"><span className="open-price-range" style={{left:`${issueBandLeft}%`,width:`${issueBandWidth}%`}}/><span className={'open-price-extension '+gmpTone(ipo.gmp)} style={{left:`${gmpLineLeft}%`,width:`${gmpLineWidth}%`}}/><i className="open-price-cap" style={{left:`${capPosition}%`}}/>{impliedPosition!=null&&<i className={'open-price-gmp '+gmpTone(ipo.gmp)} style={{left:`${impliedPosition}%`}}/>}</div><div className="open-price-labels"><span><strong>{money(ipo.low)}</strong><small>Floor</small></span><span><strong>{money(ipo.high)}</strong><small>Cap</small></span><span><strong>{implied==null?'NA':money(implied)}</strong><small>{implied==null?'GMP':'GMP implied'}</small></span></div></>:<p className="open-price-unavailable">Price band not available</p>}</section>
  <div className="open-summary-grid"><section className="open-summary-card"><div className="open-summary-heading"><span>Issue size</span>{ipo.issueType&&<small>{ipo.issueType}</small>}</div><strong className="open-summary-value">{sizeLabel(ipo)}</strong>{offerTotal>0&&<div className="open-split-track" aria-label="Fresh issue and offer for sale amounts"><span className="open-split-fresh" style={{width:`${freshWidth}%`}}/><span className="open-split-ofs" style={{width:`${ofsWidth}%`}}/></div>}{hasOfferDetails&&<div className="open-split-labels">{(ipo.freshIssue!=null||ipo.freshShares!=null)&&<span>Fresh {offerAmountLabel(ipo.freshIssue,ipo.freshShares)}</span>}{(ipo.ofsIssue!=null||ipo.ofsShares!=null)&&<span>OFS {offerAmountLabel(ipo.ofsIssue,ipo.ofsShares)}</span>}</div>}</section><section className="open-summary-card"><div className="open-summary-heading"><span>Retail issue · est.</span></div><strong className="open-summary-value">{ipo.retailQuotaSize!=null?`₹${ipo.retailQuotaSize.toFixed(2)} Cr`:ipo.retailQuotaPercent!=null?'Amount pending':'Awaiting prospectus'}</strong>{retailPercent!=null&&<div className="open-retail-track" aria-hidden="true"><span style={{width:`${Math.max(0,Math.min(100,retailPercent))}%`}}/></div>}<span className="open-summary-note">{retailPercent!=null?`${retailPercent}% of the issue`:'Retail allocation not disclosed'}</span></section></div>
  <div className="open-card-footer"><div className="open-close-timeline"><div className="open-close-track" aria-hidden="true"><span style={{width:`${windowProgress}%`}}/></div><div className="open-date-row"><span><CalendarDays size={14}/>{ipo.open&&ipo.close?`${dateLabel(ipo.open)} – ${dateLabel(ipo.close)}`:'Dates not announced'}</span><strong>{closeText}</strong></div></div><div className="open-card-actions"><div className="open-source-links"><a className="card-source" href={ipo.source} target="_blank" rel="noreferrer" aria-label={'IPO Market data source for '+ipo.name}>IPO data <ExternalLink size={13}/></a>{ipo.issueDisclosureUrl&&<a className="card-source" href={ipo.issueDisclosureUrl} target="_blank" rel="noreferrer" aria-label={'Official offer filing for '+ipo.name}>Offer filing <ExternalLink size={13}/></a>}</div><button aria-label={'View '+ipo.name+' details'} onClick={onSelect}><ArrowRight size={17}/></button></div></div>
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
 const activeIpos=ipos.filter(p=>issueStatus(p)!=='Closed');
 const filtered=activeIpos.filter(p=>(view!=='Watchlist'||saved.includes(p.id))&&(filter==='All IPOs'||issueStatus(p)===filter)&&(board==='All boards'||p.board===board)&&(view==='Calendar'||`${p.name} ${p.sector}`.toLowerCase().includes(query.toLowerCase()))).sort((a,b)=>sort==='Issue size'?(b.size||0)-(a.size||0):sort==='Company A–Z'?a.name.localeCompare(b.name):(a.open||'9999').localeCompare(b.open||'9999'));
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
 <section className="stats-bar">{[[String(upcoming.length).padStart(2,'0'),'Upcoming IPOs','On the horizon'],[String(ipos.filter(p=>issueStatus(p)==='Open now').length).padStart(2,'0'),'Open for subscription','Accepting applications'],[money(Math.round(total))+' Cr','Tracked issue value','Scheduled issues'],[String(ipos.filter(p=>!p.open).length).padStart(2,'0'),'In the pipeline','Dates yet to be announced']].map(([value,title,note],i)=><div className="stat" key={title}><div><span>{title}</span>{i===0?<ArrowUpRight size={16}/>:i===1?<span className="tiny-dot"/>:null}</div><strong>{value}</strong><small>{note}</small></div>)}</section>
 <motion.div key={view} {...shift} className={'content-grid '+(['Discover','Calendar'].includes(view)?'no-latest':'')} id="explore"><section className="main-content"><div className="section-top"><div>{view==='Watchlist'&&<span className="eyebrow">YOUR PERSONAL RADAR</span>}<h2>{view==='Discover'?'Explore IPOs':view==='Watchlist'?'Your watchlist':view==='Calendar'?'IPO calendar':view==='AI Research'?'AI recommendations':'The newsroom'}<span className="count">{view==='Watchlist'?saved.length:activeIpos.length}</span></h2></div><button className="refresh-button" disabled={loading} onClick={refresh}><RefreshCw size={14} className={loading?'spin':''}/><span>{loading?'Refreshing':'Refresh'}</span></button></div>
 {storageError&&<p role="status" className="notice">{storageError}</p>}
 {view==='AI Research'?<Research ipos={activeIpos} onSelect={selectIPO}/>:view==='Newsroom'?<NewsFeed/>:<><div className="toolbar">{view!=='Calendar'&&<label className="search-box"><Search size={17}/><input aria-label="Search companies" placeholder="Search a company or sector…" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button aria-label="Clear search" onClick={()=>setQuery('')}><X size={14}/></button>}</label>}<label className="board-select"><SlidersHorizontal size={15}/><select aria-label="Filter market board" value={board} onChange={e=>setBoard(e.target.value)}><option>All boards</option><option>Mainboard</option><option>SME</option></select></label></div>
 {view==='Calendar'?<IPOCalendar ipos={filtered} month={month} onMonthChange={changeMonth} onSelect={selectIPO}/>:<><div className="filter-row"><div className="tabs">
   <SwitchButtons items={filters} active={filter} onSelect={setFilter}/>
  </div><select className="sort-select" aria-label="Sort IPOs" value={sort} onChange={e=>setSort(e.target.value)}><option>Opening soon</option><option>Issue size</option><option>Company A–Z</option></select></div>
  <div className="cards">
   <AnimatePresence mode="popLayout" initial={false}>
    {filtered.map((p,i)=>{
     const status=issueStatus(p);
     const open=status==='Open now';
     return <motion.article key={p.id} {...cardMotion(i,reduce)} className={open?'ipo-card open-ipo-card':'ipo-card'}>
      {open ? <OpenIPOContent ipo={p} index={i} saved={saved.includes(p.id)} onToggle={()=>toggle(p.id)} onSelect={()=>selectIPO(p)}/> : <>
        <div className="card-top"><div className="card-identity"><Mark ipo={p} index={i}/><div className="card-heading"><button className="company-title" onClick={()=>selectIPO(p)}>{p.name}<ArrowUpRight size={16}/></button><div className="company-sub">{p.sector}<span>·</span>{p.board}</div></div></div><span className="status">{status==='Pipeline'?'Queue':status}</span><button className={"save-button "+(saved.includes(p.id)?"saved":"")} aria-label={(saved.includes(p.id)?"Remove ":"Save ")+p.name} aria-pressed={saved.includes(p.id)} onClick={()=>toggle(p.id)}><Bookmark size={17} fill={saved.includes(p.id)?"currentColor":"none"}/></button></div>
        <div className="card-metrics"><div className="metric-price"><span>Price band</span><strong>{p.low?`${money(p.low)} – ${money(p.high)}`:'To be announced'}</strong></div><div className="metric-size"><span>Issue size</span><strong>{sizeLabel(p)}</strong></div><div className={"metric-gmp gmp-metric "+gmpTone(p.gmp)}><span>GMP · unofficial</span><strong>{gmpLabel(p)}</strong></div><div className="metric-retail"><span>Retail issue size · est.</span><strong>{retailQuotaLabel(p)}</strong></div><div className="share-issue"><span>Issue type</span><strong>{issueTypeLabel(p)}</strong></div></div>
        <div className="card-bottom"><span><CalendarDays size={14}/>{p.open?`${dateLabel(p.open)} – ${dateLabel(p.close)}`:'Dates to be announced'}</span><div className="card-sources"><a className="card-source" href={p.source} target="_blank" rel="noreferrer" aria-label={'IPO Market data source for '+p.name}>IPO data <ExternalLink size={13}/></a>{p.issueDisclosureUrl&&<a className="card-source" href={p.issueDisclosureUrl} target="_blank" rel="noreferrer" aria-label={'Official offer filing for '+p.name}>Offer filing <ExternalLink size={13}/></a>}</div><button aria-label={'View '+p.name+' details'} onClick={()=>selectIPO(p)}><ArrowRight size={17}/></button></div>
      </>}
     </motion.article>;
    })}
   </AnimatePresence>
  </div>
  {filtered.length===0&&<div className="empty-state"><Search size={30}/><h3>{view==='Watchlist'&&!saved.length?'Your next opportunity belongs here.':'No IPOs match these filters.'}</h3><p>{view==='Watchlist'&&!saved.length?'Save a company using the bookmark on its card.':'Try a different company, board or status.'}</p><button className="secondary" onClick={()=>{setQuery('');setFilter('All IPOs');setBoard('All boards');setView('Discover')}}>Explore all IPOs <ArrowRight size={14}/></button></div>}<div className="results-footer">Showing {filtered.length} {filtered.length===1?'company':'companies'}<span><LayoutGrid size={13}/> Mainboard & SME</span></div></>}</>}
 </section>{!['Discover','Calendar'].includes(view)&&<aside><NewsFeed compact/></aside>}</motion.div>
 <footer><a className="brand" href="/"><OrbitIcon size={22}/> ipo<span className="brand-light">orbit</span></a><p>Check prospectus for final terms. Not investment advice.</p><a href="https://www.ipomarket.in/ipo/upcoming" target="_blank" rel="noreferrer">Data sources <ArrowUpRight size={13}/></a></footer></main><AnimatePresence>{selected&&<Detail key={selected.id} ipo={selected} onClose={()=>{setSelected(null);window.history.replaceState(null,'',window.location.pathname)}} saved={saved.includes(selected.id)} onSave={()=>toggle(selected.id)}/>}</AnimatePresence></div></MotionConfig>
}





