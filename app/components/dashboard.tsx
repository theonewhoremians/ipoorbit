'use client';
import {useState,useEffect,useCallback} from 'react';
import {motion,AnimatePresence,MotionConfig,useReducedMotion} from 'framer-motion';
import {SwitchButtons,cardMotion,shiftTransition,usePanelSwitch} from './transitions';
import {ArrowUpRight,ArrowRight,Search,Bookmark,CalendarDays,Clock3,ArrowUpDown,LayoutGrid,RefreshCw,X,SlidersHorizontal,Pause,Play,Orbit as OrbitIcon,ExternalLink} from 'lucide-react';
import OrbitSelect from './orbit-select';
import Orbit from './orbit';
import Research from './research';
import NewsFeed from './news-feed';
import Detail from './company-detail';
import CompanyLogo from './company-logo';
import IPOCalendar from './ipo-calendar';
import {snapshot,snapshotDate,money,gmpLabel,sizeLabel,dateLabel,issueStatus,matchesBoard,pastBoard,allocationLabel,retailQuotaLabel,retailAmountLabel,retailPercentLabel,issueTypeLabel,offerAmountLabel,gmpTone,type IPO} from '../../lib/ipos';
const sections = ['Discover','Calendar','Newsroom','AI Research'];
const views = [...sections, 'Watchlist'];
const filters = ['All IPOs','Upcoming','Open now','Pipeline'];

function Mark({ipo}:{ipo:IPO;index?:number}){return <CompanyLogo id={ipo.id} name={ipo.name} source={ipo.source} logoUrls={ipo.logoUrls}/>}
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





