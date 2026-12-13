'use client';
import {useEffect,useState} from 'react';
import brands from '../../lib/company-brands.json';
import issuers from '../../lib/issuer-sites.json';

type LogoProps={id:string;name:string;source?:string;logoUrls?:string[]};

export default function CompanyLogo(props:LogoProps) {
 return <LogoImages key={props.id} {...props}/>;
}

function LogoImages({id,name,source='',logoUrls=[]}:LogoProps) {
 const known=(brands as Record<string,{logo:string;source:string}>)[id];
 const issuer=(issuers as Record<string,{host:string;logo?:string}>)[id];
 const [extra,setExtra]=useState<string[]>([]);
 const [failed,setFailed]=useState<string[]>([]);
 const images=[known?.logo,issuer?.logo,...logoUrls,known?.source,...extra];
 const image=images.find(url=>url&&!failed.includes(url));
 // Only request the fallback directory if no supplied image works.
 const needsLookup=!image&&!extra.length;
 useEffect(()=>{
  if(!needsLookup)return;
  const controller=new AbortController();
  const refresh=async()=>{
   try{
    const query=new URLSearchParams({id,source});
    const response=await fetch('/api/logo?'+query,{signal:controller.signal});
    if(!response.ok)return;
    const data=await response.json() as {images?:unknown[]};
    if(Array.isArray(data.images)&&!controller.signal.aborted)setExtra(data.images.filter((url:unknown)=>typeof url==='string'));
   }catch{/* Keep initials if the directory is unavailable. */}
  };
  refresh();
  return ()=>controller.abort();
 },[id,source,needsLookup]);
 useEffect(()=>{
  const timer=setInterval(()=>{setFailed([]);setExtra([])},3600000);
  return ()=>clearInterval(timer);
 },[]);
 return (
  <span className={'company-mark '+(image?'official-logo':'')} title={image?name:'Logo unavailable'}>
   {image
    ? <img key={image} src={image} alt={name+' logo'} loading="lazy" referrerPolicy="no-referrer"
       onError={()=>setFailed(prev=>[...prev,image])}/>
    : <span aria-label={name+' — logo unavailable'}>{name.split(/\s+/).map(x=>x[0]).slice(0,2).join('')}</span>}
  </span>
 );
}
