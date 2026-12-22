'use client';

import {useEffect, useRef, useState} from 'react';
import {motion, useIsPresent, useReducedMotion} from 'framer-motion';
import {
  ArrowUpRight, Bookmark, Building2, Calculator, CalendarDays, ChartPie, Check,
  ExternalLink, FileText, Minus, Plus, TrendingUp, TriangleAlert, X,
} from 'lucide-react';
import {
  allocationLabel, dateLabel, gmpTone, issueStatus, money, offerAmountLabel,
  retailAmountLabel, retailPercentLabel, retailQuotaLabel, retailSubscriptionLabel, sizeLabel,
  type CompanySupplement, type IPO, type IPOOfferEvidence,
} from '../../lib/ipos';
import {factorFragments, factorPoints} from '../../lib/company-text';
import CompanyLogo from './company-logo';
import NewsFeed from './news-feed';
import Research from './research';
import {SwitchButtons, shiftTransition, usePanelSwitch} from './transitions';
import './company-detail.css';

const detailTabs = ['Overview','News & updates','Financials & filings','AI research'];
const empty: Extra = {facts:[], documents:[]};
const blank = 'To be announced';
const count = (value: number) => value.toLocaleString('en-IN');
const pct = (value: number) => value.toLocaleString('en-IN', {maximumFractionDigits:1}) + '%';

type Extra=CompanySupplement & {dates?:Record<string,string>;facts:{label:string;value:string}[];documents:{title:string;url:string}[];error?:string};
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
function mergeExtra(primary:Extra,ipo:IPO) {
 const more=ipo.supplement;
 const documents=[...(primary.documents||[]),...(more?.documents||[])];
 if(ipo.issueDisclosureUrl)documents.push({title:ipo.open?'Offer filing':'Draft offer filing',url:ipo.issueDisclosureUrl});
 const financials=primary.financials?.some(t=>t.rows.length)?primary.financials:more?.financials;
 const risks=factorPoints(primary.risks?.length ? primary.risks : more?.risks ?? []);
 const source=primary.strengths?.length ? primary : more;
 return {
  ...primary,financials,risks,strengths:factorPoints(source?.strengths ?? []),strengthsUrl:source?.strengthsUrl,
  facts:(primary.facts||[]).filter(f=>!/^[-—–]$|^TBA$|^NA$/i.test(f.value)&&!/^(?:issue size|fresh issue|offer for sale|OFS(?: size)?|price band|lot size|retail subscription|issue type)$/i.test(f.label)),
  about:primary.about&&primary.about.length>30?primary.about:more?.about,
  documents:[...new Map(documents.map(d=>[d.url,d])).values()],
  error:financials?.length||documents.length?undefined:primary.error
 };
}

function HeadlineFigures({ipo}: {ipo: IPO}) {
  const {low, high, gmp, lot} = ipo;
  const band = low && high && low !== high ? money(low) + ' – ' + money(high) : money(high || low);
  const price = low && high && low === high ? 'Issue price' : 'Price band';
  const premium = gmp != null && high ? (gmp > 0 ? '+' : '') + (gmp / high * 100).toFixed(2) + '%' : null;
  const figures = [
    {label:price, value:band, pending:!high && !low},
    {label:'Issue size', value:sizeLabel(ipo), pending:ipo.size == null},
    {label:'Lot size', value:lot ? count(lot) + (ipo.allocationCategory ? ' units' : ' shares') : blank, pending:!lot},
    {label:'GMP · unofficial', value:gmp == null ? 'NA' : (gmp < 0 ? '−' : '') + money(Math.abs(gmp)),
     tone:gmpTone(gmp), change:premium, pending:gmp == null},
  ];
  if (!ipo.open && figures.every(f => f.pending)) return null;
  return <dl className="cd-figures">{figures.map(f =>
    <div key={f.label} className={f.tone}>
      <dt>{f.label}</dt>
      <dd data-pending={f.pending}>{f.value}{f.change && <span>{f.change}</span>}</dd>
    </div>
  )}</dl>;
}

function OfferBreakdown({ipo}: {ipo: IPO}) {
  const amount = (value: number | null | undefined, shares: number | null | undefined) =>
    value != null || shares != null ? offerAmountLabel(value, shares) : null;
  const fresh = amount(ipo.freshIssue, ipo.freshShares);
  const ofs = amount(ipo.ofsIssue, ipo.ofsShares);
  // Never mix share counts with rupees or assume the missing leg is zero.
  const split = (a?: number | null, b?: number | null) =>
    a != null && b != null && a > 0 && b > 0 ? 100 * a / (a + b) : null;
  const share = ipo.issueType === 'Fresh issue' ? 100 : ipo.issueType === 'OFS' ? 0 :
    split(ipo.freshIssue, ipo.ofsIssue) ?? split(ipo.freshShares, ipo.ofsShares);
  const issue = ipo.issueType === 'OFS' ? 'Offer for sale' : ipo.issueType;
  const retail = retailAmountLabel(ipo);
  const quota = retailPercentLabel(ipo);
  const hasOffer = !!(fresh || ofs || issue);
  if (!ipo.open && !hasOffer && !quota && !retail) return null;
  return <section className="cd-panel cd-offer">
    <div className="cd-section-title"><h3><ChartPie/>Offer structure</h3>{issue && <span className="cd-tag">{issue}</span>}</div>
    {hasOffer && <div className="cd-split">
      {share != null && <div className="cd-ring" aria-hidden="true">
        <svg viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="44" stroke="var(--ofs)"/>
          <circle cx="50" cy="50" r="44" stroke="var(--fresh)" pathLength="100" strokeDasharray={share + ' 100'}/>
        </svg>
        <strong>{pct(share === 0 ? 100 : share)}</strong><span>{share === 0 ? 'OFS' : 'Fresh'}</span>
      </div>}
      <dl>
        {(['Fresh issue', 'Offer for sale'] as const).map((label,i) => {
          const value = i === 0 ? fresh : ofs;
          const portion = share == null ? null : i === 0 ? share : 100 - share;
          return <div key={label}>
            <dt>{label}{portion != null && <span>{pct(portion)}</span>}</dt>
            <dd>{value ?? (portion === 0 ? 'None' : 'Not disclosed')}</dd>
          </div>;
        })}
      </dl>
    </div>}
    <dl className="cd-allocation">
      <div><dt>{allocationLabel(ipo)}</dt><dd>{retail || quota || 'Awaiting prospectus'}{retail && quota && <span> ({quota})</span>}</dd></div>
      {!ipo.allocationCategory && <div><dt>Retail subscription</dt><dd data-pending={ipo.retailSubscription == null}>{retailSubscriptionLabel(ipo)}</dd></div>}
    </dl>
  </section>;
}

function KeyDates({ipo, extra}: {ipo: IPO; extra: Extra}) {
  const events = [
    ['Opens', ipo.open], ['Closes', ipo.close],
    ['Allotment', ipo.allotment, extra.dates?.Allotment], ['Listing', ipo.listing, extra.dates?.Listing],
  ];
  if (!events.some(([,date, source]) => date || source)) return null;
  return <section className="cd-panel cd-dates">
    <h3><CalendarDays/>IPO timeline</h3>
    <dl>{events.map(([label, date, source]) => <div key={label}>
      <dt>{label}</dt><dd>{date ? <time dateTime={date}>{dateLabel(date)} {date.slice(0,4)}</time> : source || 'Not confirmed'}</dd>
    </div>)}</dl>
  </section>;
}

function Estimate({ipo, lots, setLots}: {ipo: IPO; lots: number; setLots: (n: number) => void}) {
  const minimum = ipo.board === 'SME' ? 2 : 1;
  const [draft, setDraft] = useState<string | null>(null);
  const limit = (n: number) => Math.min(10000, Math.max(minimum, Math.floor(n) || minimum));
  if (!ipo.high || !ipo.lot) return null;
  const shares = ipo.lot * lots;
  const unit = ipo.allocationCategory ? 'units' : 'shares';
  return <section className="cd-panel cd-estimate">
    <h3><Calculator/>Application estimate</h3>
    <div className="cd-step">
      <label htmlFor="cd-lots">Lots</label>
      <div>
        <button type="button" aria-label="Remove one lot" disabled={lots <= minimum} onClick={() => setLots(limit(lots-1))}><Minus size={16}/></button>
        <input type="number" inputMode="numeric" id="cd-lots" min={minimum} max={10000} step={1} value={draft ?? lots}
          onChange={e => { setDraft(e.target.value); setLots(limit(e.target.valueAsNumber)); }}
          onBlur={() => setDraft(null)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}/>
        <button type="button" aria-label="Add one lot" disabled={lots >= 10000} onClick={() => setLots(limit(lots+1))}><Plus size={16}/></button>
      </div>
    </div>
    <div className="cd-total">
      <span>{count(shares)} {unit} × {money(ipo.high)}{ipo.high !== ipo.low && <small>Upper price band</small>}</span>
      <output htmlFor="cd-lots" aria-label="Estimated amount">{money(ipo.high * shares)}</output>
    </div>
  </section>;
}

function FactorList({kind, points, url, loading, onResearch}: {
  kind: 'strengths' | 'risks'; points: string[]; url?: string; loading: boolean; onResearch?: () => void;
}) {
  const positive = kind === 'strengths';
  const title = positive ? 'Strengths' : 'Risk factors';
  const Icon = positive ? TrendingUp : TriangleAlert;
  const unavailable = positive ? 'No strengths have been reported by the available sources.' :
    url ? 'See the risk factors in the offer filing.' : 'Risk disclosures are unavailable from the current sources.';
  return <section className={'cd-panel cd-factors cd-' + kind} aria-label={title}>
    <div className="cd-section-title">
      <h3><Icon/>{title}</h3>
      {url ? <a href={url} target="_blank" rel="noreferrer">{positive ? 'View source' : 'View filing'} <ArrowUpRight size={15}/></a> :
        onResearch && points.length > 0 && <button type="button" onClick={onResearch}>View metrics <ArrowUpRight size={15}/></button>}
    </div>
    {points.length ? <ol role="list">{points.map((point, i) =>
      <li key={point}>
        <span aria-hidden="true">{String(i + 1).padStart(2,'0')}</span>
        <p>{factorFragments(point).map((part,j) => part.marked ? <mark key={j}>{part.text}</mark> : part.text)}</p>
      </li>
    )}</ol> : <p className="cd-muted">{loading ? 'Loading ' + title.toLowerCase() + '…' : unavailable}</p>}
  </section>;
}

function Filings({ipo, extra, loading}: {ipo: IPO; extra: Extra; loading: boolean}) {
  const docs = [...extra.documents, {title:'Full IPO source', url:ipo.source},
    {title:'SEBI public issue filings',url:'https://www.sebi.gov.in/filings/public-issues.html'}];
  return <div className="cd-columns cd-filings">
    <div className="cd-stack">
      <section className="cd-panel">
        <h3>Financial information</h3>
        {extra.financials?.map((table,i) =>
          <div className="cd-table" key={i} tabIndex={0} role="region" aria-label={'Financial table ' + (i+1)}>
            <table>
              <thead><tr>{table.headers.map((h,j) => <th scope="col" key={j}>{h}</th>)}</tr></thead>
              <tbody>{table.rows.map((row,j) => <tr key={j}>{row.map((cell,k) =>
                k === 0 ? <th scope="row" key={k}>{cell}</th> : <td key={k}>{cell}</td>
              )}</tr>)}</tbody>
            </table>
          </div>)}
        {!extra.financials?.length && <p className="cd-muted">{loading ? 'Loading disclosures…' : extra.error || 'Financial statements are unavailable.'}</p>}
      </section>
      {!!extra.facts.length && <section className="cd-panel">
        <h3>Additional disclosures</h3>
        <dl className="cd-facts">{extra.facts.map(({label,value},i) =>
          <div key={i}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </section>}
    </div>
    <div className="cd-stack">
      <section className="cd-panel cd-docs">
        <h3><FileText/>Documents</h3>
        {docs.map(({title,url},i) => <a key={i} href={url} target="_blank" rel="noreferrer">{title}<ArrowUpRight size={17}/></a>)}
      </section>
      <SourceChecks ipo={ipo}/>
    </div>
  </div>;
}

type DetailProps = {ipo: IPO; onClose: () => void; saved: boolean; onSave: () => void};

export default function Detail({ipo, onClose, saved, onSave}: DetailProps) {
  const {active:tab, select:setTab, shift} = usePanelSwitch(detailTabs);
  const reduce = useReducedMotion();
  const present = useIsPresent();
  const [primary,setPrimary] = useState<Extra | null>(null);
  const [lots,setLots] = useState(ipo.board === 'SME' ? 2 : 1);
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const status = issueStatus(ipo);
  const hasSource = ipo.source.startsWith('https://www.ipomarket.in/ipo/') && !ipo.source.endsWith('/upcoming');
  const loading = hasSource && !primary;
  const extra = mergeExtra(primary ?? empty, ipo);
  const filing = extra.documents.find(d => /^final prospectus/i.test(d.title)) ??
    extra.documents.find(d => /^red herring|^rhp|^offer document/i.test(d.title)) ?? extra.documents[0];
  const sidebarNews = extra.strengths.length + extra.risks.length >= 7;
  const sector = /^(?:industry|—|-)$/i.test(ipo.sector) ? ipo.research?.industry : ipo.sector;

  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { el?.close(); document.body.style.overflow = before; };
  }, []);
  useEffect(() => {
    if (!hasSource) return;
    const ac = new AbortController();
    async function refresh() {
      try {
        const response = await fetch('/api/company?source=' + encodeURIComponent(ipo.source), {signal:ac.signal});
        if (!response.ok) throw Error();
        const result = await response.json() as Extra;
        if (!ac.signal.aborted) setPrimary(result);
      } catch {
        if (!ac.signal.aborted) setPrimary(previous => previous ?? {...empty, error:'Unable to load additional disclosures.'});
      }
    }
    refresh();
    const timer = setInterval(refresh, 300000);
    return () => { ac.abort(); clearInterval(timer); };
  }, [hasSource, ipo.source]);

  function showTab(next: string) {
    if (next === tab) return;
    if (body.current) body.current.scrollTop = 0;
    setTab(next);
  }

  return <motion.dialog ref={dialog} className="detail-dialog cd-view" layoutRoot data-closing={!present}
    aria-labelledby="detail-title" onCancel={e => { e.preventDefault(); onClose(); }}
    onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    initial={reduce ? false : {opacity:0,y:14}} animate={{opacity:1,y:0}}
    exit={reduce ? undefined : {opacity:0,y:8,transition:{duration:.14}}} transition={shiftTransition}>
    <div className="cd-shell">
      <header className="cd-header">
        <div className="cd-identity">
          <CompanyLogo id={ipo.id} name={ipo.name} source={ipo.source} logoUrls={ipo.logoUrls}/>
          <div>
            <h2 id="detail-title">{ipo.name}</h2>
            <div className="cd-meta"><span className="cd-status" data-stage={status}>{status === 'Pipeline' ? 'In queue' : status}</span>
              <span>{ipo.board}{sector && sector !== 'Industry pending' ? ' · ' + sector : ''}</span>
            </div>
          </div>
        </div>
        <div className="cd-actions">
          <a href={ipo.source} aria-label="IPO data" title="IPO data" target="_blank" rel="noreferrer"><span>IPO data</span><ExternalLink size={17}/></a>
          <button onClick={onSave} aria-pressed={saved} aria-label={saved ? 'Remove from watchlist' : 'Add to watchlist'}
            title={saved ? 'Remove from watchlist' : 'Add to watchlist'}>
            {saved ? <Check size={18}/> : <Bookmark size={18}/>}<span>{saved ? 'Saved' : 'Watchlist'}</span>
          </button>
          <button autoFocus onClick={onClose} aria-label="Close company details"><X size={21}/></button>
        </div>
      </header>
      <div className="tabs cd-tabs" role="group" aria-label="Company sections">
        <SwitchButtons items={detailTabs} active={tab} onSelect={showTab}/>
      </div>
      <motion.div ref={body} layoutScroll className="cd-body" role="region" aria-label={tab} tabIndex={0}>
        <motion.div key={tab} {...shift}>
          {tab === 'Overview' && <>
            <HeadlineFigures ipo={ipo}/>
            <div className="cd-columns">
              <div className="cd-stack cd-story">
                {extra.about && <section className="cd-panel cd-about"><h3><Building2/>About the company</h3><p>{extra.about}</p></section>}
                <FactorList kind="strengths" points={extra.strengths} url={extra.strengthsUrl}
                  loading={loading} onResearch={() => showTab('AI research')}/>
                <FactorList kind="risks" points={extra.risks} url={filing?.url} loading={loading}/>
              </div>
              <div className="cd-stack cd-terms">
                <OfferBreakdown ipo={ipo}/>
                <KeyDates ipo={ipo} extra={extra}/>
                <Estimate ipo={ipo} lots={lots} setLots={setLots}/>
                {ipo.issueDisclosureUrl && <a className="cd-filing" href={ipo.issueDisclosureUrl} target="_blank" rel="noreferrer">
                  <FileText size={17}/>{ipo.open ? 'Offer filing' : 'Draft offer filing'}
                  {ipo.issueDisclosureDate && ' · ' + dateLabel(ipo.issueDisclosureDate) + ' ' + ipo.issueDisclosureDate.slice(0,4)}
                  <ArrowUpRight size={16}/>
                </a>}
                <SourceChecks ipo={ipo}/>
                {sidebarNews && <NewsFeed company={ipo.name} compact/>}
              </div>
            </div>
            {!sidebarNews && <NewsFeed company={ipo.name} compact/>}
          </>}
          {tab === 'News & updates' && <NewsFeed company={ipo.name}/>}
          {tab === 'Financials & filings' && <Filings ipo={ipo} extra={extra} loading={loading}/>}
          {tab === 'AI research' && <Research ipos={[ipo]} companyId={ipo.id} onSelect={() => {}}/>}
          <p className="fine-print">Public information can change. Check the latest offer document before applying.</p>
        </motion.div>
      </motion.div>
    </div>
  </motion.dialog>;
}
