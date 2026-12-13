import {load} from 'cheerio';
import brands from '../../../lib/company-brands.json';
import issuers from '../../../lib/issuer-sites.json';
export async function GET(request:Request){
 const params=new URL(request.url).searchParams,id=params.get('id')||'',source=params.get('source')||'';
 const known=Object.hasOwn(brands,id)?(brands as Record<string,{source:string;logo:string}>)[id]:undefined;
 const issuer=Object.hasOwn(issuers,id)?(issuers as Record<string,{host:string;logo?:string}>)[id]:undefined;
 const images:string[]=[];
 if(known)images.push(known.logo,known.source);
 if(issuer?.logo)images.push(issuer.logo);
 const domains=new Set<string>();
 if(issuer)domains.add(issuer.host);
 if(known)domains.add(new URL(known.source).hostname);
 try{
  const url=new URL(source);
  if(url.protocol==='https:'&&url.hostname==='www.ipomarket.in'&&!url.port&&!url.username&&!url.password&&/^\/ipo\/[a-z0-9-]+$/.test(url.pathname)&&!['/ipo/upcoming','/ipo/open'].includes(url.pathname)){
   const r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(10000),cache:'no-store'});
   if(r.ok){const $=load(await r.text());
    const about=$('h2').filter((_,h)=>$(h).text().startsWith('About ')).parent();
    const website=about.find('a[href]').map((_,a)=>$(a).attr('href')||'').get().find(s=>{try{const u=new URL(s);return u.protocol==='https:'&&!/ipomarket|nseindia|bseindia|sebi\.gov/.test(u.hostname)}catch{return false}});
    const logo=$('h1').parent().find('img').first().attr('src');
    if(logo){const u=new URL(logo,url);if(u.protocol==='https:'&&u.hostname===url.hostname)images.push(u.href);}
    if(website)domains.add(new URL(website).hostname);
   }
  }
 }catch{}
 for(const domain of domains){
  images.push('https://www.google.com/s2/favicons?domain='+encodeURIComponent(domain)+'&sz=128');
  images.push('https://icons.duckduckgo.com/ip3/'+encodeURIComponent(domain)+'.ico');
 }
 return Response.json({images:[...new Set(images)]},{headers:{'Cache-Control':images.length?'public, max-age=3600, s-maxage=86400':'public, max-age=60, s-maxage=60'}});
}
