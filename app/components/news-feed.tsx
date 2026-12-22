'use client';
import {useEffect,useState} from 'react';
import {ArrowUpRight,RefreshCw} from 'lucide-react';

type News={title:string;url:string;publishedAt:string|null;publisher:string};
export default function NewsFeed({company='India',compact=false}:{company?:string;compact?:boolean}){
 const [cycle,setCycle]=useState(0);
 const [result,setResult]=useState<{company:string;cycle:number;items:News[];error?:string;updatedAt?:string}>();
 const busy=result?.company!==company||result.cycle!==cycle;
 const {items=[],error,updatedAt:updated}=result||{};
 useEffect(()=>{const timer=setInterval(()=>setCycle(c=>c+1),300000);return()=>clearInterval(timer)},[]);
 useEffect(()=>{
  const controller=new AbortController();
  fetch('/api/news?company='+encodeURIComponent(company),{signal:controller.signal})
   .then(r=>r.json() as Promise<{items:News[];error?:string;updatedAt?:string}>)
   .then(d=>{if(!controller.signal.aborted)setResult({company,cycle,items:d.items||[],error:d.error,updatedAt:d.updatedAt})})
   .catch(()=>{if(!controller.signal.aborted)setResult({company,cycle,items:[],error:'The news feed is unavailable. Please try again.'})});
  return()=>controller.abort();
 },[company,cycle]);
 return <section className={'news-feed '+(compact?'compact':'')}><div className="section-top"><div><span className="eyebrow">THE LATEST</span><h2>{compact?'On the radar':'News & updates'}</h2></div><button className="icon-button" title="Refresh news" aria-label="Refresh news" onClick={()=>setCycle(c=>c+1)} disabled={busy}><RefreshCw size={16} className={busy?'spin':''}/></button></div>
 {busy?<div className="loading-text">Finding the latest headlines…</div>:error?<div className="empty-small">{error}</div>:items.length===0?<div className="empty-small">No recent matching headlines found.</div>:items.slice(0,compact?4:24).map((n,i)=><a className="news-item" key={n.url+i} href={n.url} target="_blank" rel="noreferrer"><div className="news-meta">{n.publisher}<span>{n.publishedAt?new Date(n.publishedAt).toLocaleDateString('en-IN',{day:'numeric',month:'short'}):''}</span></div><h3>{n.title.replace(' - '+n.publisher,'')}</h3><ArrowUpRight size={16}/></a>)}
 <a className="text-link" href={'https://news.google.com/search?q='+encodeURIComponent(company+' IPO')+'&hl=en-IN&gl=IN&ceid=IN:en'} target="_blank" rel="noreferrer">Explore all news <ArrowUpRight size={15}/></a>{!compact&&updated&&<p className="fine-print">Retrieved {new Date(updated).toLocaleString('en-IN')} · Google News · relevance may vary</p>}</section>
}
