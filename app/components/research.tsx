'use client';

import {createContext, useContext, useId, useState, type ReactNode} from 'react';
import {ArrowUpRight, Check, ChevronDown, Minus, Search, SlidersHorizontal, Target, X} from 'lucide-react';
import {issueStatus, pastBoard, type IPO} from '../../lib/ipos';
import {defaultCutoff, fundamentalScore, type FundamentalCheck} from '../../lib/fundamental-score';
import type {Comparison, MetricKey, ResearchProfile} from '../../lib/ipo-research';
import researchData from '../../lib/research-snapshots.json';
import CompanyLogo from './company-logo';
import OrbitSelect from './orbit-select';
import './research.css';

const records = new Map(researchData.map(record => [record.id, record]));
const statusOptions = ['All active', 'Open now', 'Upcoming', 'In queue', pastBoard];
const titles: Record<MetricKey, [string, string]> = {
  pe: ['Price to earnings', 'P/E at the offer price'],
  revenue: ['Revenue growth', 'Annualised sales growth'],
  pat: ['Profit growth', 'Annualised profit after tax'],
  roe: ['Return on equity', 'ROE · profit on shareholder funds'],
  roce: ['Return on capital', 'ROCE · return on capital employed'],
  debt: ['Debt to equity', 'Debt per ₹1 of equity'],
  cash: ['Operating cash flow', 'Cash from the core business'],
  margin: ['EBITDA margin', 'Operating earnings as a share of sales'],
  fresh: ['Fresh issue / OFS', 'New capital / shares sold by holders'],
  holding: ['Promoter holding', 'Before → after the IPO'],
  qib: ['QIB subscription', 'Institutional bids ÷ shares reserved'],
  premium: ['Valuation gap', 'P/E premium or discount to peers'],
};
const format = (n: number) => n.toLocaleString('en-IN', {maximumFractionDigits: 2});
const pct = (n: number) => format(n) + '%';

const cutoffKey = 'ipo-orbit-fundamentals-cutoff';
const CutoffContext = createContext<{cutoff: number; update: (value: number) => void}>({cutoff:defaultCutoff, update:() => {}});
const options = Array.from({length:10}, (_, i) => 'Cutoff · ' + (i + 1) + '/10');
export function ResearchSettings({children}: {children: ReactNode}) {
  const [cutoff, setCutoff] = useState(() => {
    try {
      const saved = Number(window.localStorage.getItem(cutoffKey));
      if (Number.isInteger(saved) && saved >= 1 && saved <= 10) return saved;
    } catch { /* Browser storage is optional. */ }
    return defaultCutoff;
  });
  function update(value: number) {
    setCutoff(value);
    try { window.localStorage.setItem(cutoffKey, String(value)); } catch { /* Use the session value. */ }
  }
  return <CutoffContext.Provider value={{cutoff, update}}>{children}</CutoffContext.Provider>;
}

function Cutoff() {
  const {cutoff, update} = useContext(CutoffContext);
  return <OrbitSelect label="Application score cutoff" icon={Target} options={options}
    value={options[cutoff - 1]} onChange={v => update(options.indexOf(v) + 1)}/>;
}

const ratingLabels = {
  pass: ['green', 'Meets cutoff', 'Meets your criteria to apply'],
  review: ['amber', 'Review', 'Review before applying'],
  below: ['red', 'Below cutoff', 'Below your cutoff to apply'],
  pending: ['muted', 'Pending', 'Score pending'],
  unsupported: ['muted', 'Unrated', 'Outside this scoring model'],
} as const;

type Rating = ReturnType<typeof fundamentalScore>;
function Score({rating}: {rating: Rating}) {
  const [tone, label] = ratingLabels[rating.outcome];
  return <span className={'rr-score rr-' + tone}>
    {rating.score != null && <span className="rr-number">{rating.score}<span>/10</span></span>}
    <span>{label}</span>
  </span>;
}

function CheckLine({item}: {item: FundamentalCheck}) {
  const {label, value, unit, rule, passed} = item;
  const Icon = passed == null ? Minus : passed ? Check : X;
  const actual = value == null ? '—' : unit === 'Cr' ? '₹' + format(value) + ' Cr' : format(value) + unit;
  return <li>
    <span className={'rr-check rr-' + (passed == null ? 'muted' : passed ? 'green' : 'red')}>
      <Icon size={14} aria-hidden="true"/><span className="sr-only">{passed == null ? 'Missing' : passed ? 'Passed' : 'Missed'}</span>
    </span>
    <span>{label}<small>{rule}</small></span>
    <strong>{actual}</strong>
  </li>;
}

function Scorecard({ipo, inDetail}: {ipo: IPO; inDetail: boolean}) {
  const {cutoff} = useContext(CutoffContext);
  const rating = fundamentalScore(ipo.research, cutoff);
  const {score, checks, outcome, message} = rating;
  const [tone, label, title] = ratingLabels[outcome];
  const closed = ['Awaiting listing','Closed'].includes(issueStatus(ipo));
  return <section className="rr-card" aria-label="Fundamentals score">
    <div className="rr-overview">
      {score != null && <div className={'rr-gauge rr-' + tone} aria-label={score + ' out of 10'}>
        <svg viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="29" stroke="var(--rr-line)"/>
          <circle cx="32" cy="32" r="29" stroke="currentColor" pathLength="10" strokeDasharray={score + ' 10'}/>
        </svg>
        <strong>{score}<span>/10</span></strong>
      </div>}
      <div className="rr-verdict" aria-live="polite">
        <small>Fundamentals{score != null && ' · Cutoff ' + cutoff + '/10'}{closed && ' · Applications closed'}</small>
        <strong className={'rr-' + tone}>{closed && score != null ? label : title}</strong>
        <div>{message}</div>
      </div>
      {inDetail && score != null && <Cutoff/>}
    </div>
    {checks.length > 0 && <details className="rr-checks">
      <summary><ChevronDown size={14}/>View 10 checks <span>1 point each · GMP excluded</span></summary>
      <ul>{checks.map(item => <CheckLine key={item.label} item={item}/>)}</ul>
      <p>Each tick earns one point against fixed targets. The table below compares companies with peers separately.
        Growth uses three fiscal years. Cash conversion uses the latest full year.
        The cutoff starts at {defaultCutoff}/10 and is saved in this browser. Changing it leaves the score unchanged.</p>
      <p>At or above the cutoff, non-positive operating cash flow, falling profit or a P/E over 50% above peers triggers a review.
        GMP and subscription demand carry no points. This checklist cannot predict returns.</p>
    </details>}
  </section>;
}

function figure(row: Comparison, industry = false) {
  const n = industry ? row.median : row.value;
  const before = industry ? row.beforeMedian : row.before;
  if (row.key === 'holding' && (n != null || before != null)) {
    return <>{before == null ? '—' : pct(before)} <wbr/>→ {n == null ? '—' : pct(n)}</>;
  }
  if (n == null) return <span className="rr-missing">{industry ? 'Few peers' : row.note || 'Unavailable'}</span>;
  switch (row.key) {
    case 'pe': case 'debt': case 'qib': return format(n) + '×';
    case 'cash': return (n < 0 ? '−' : '') + '₹' + format(Math.abs(n)) + ' Cr';
    case 'fresh': return <>{pct(n)} <wbr/>/ {pct(100 - n)}</>;
    case 'premium': return (n > 0 ? '+' : '') + pct(n);
    default: return pct(n);
  }
}

function direction(row: Comparison) {
  if (!row.trend) return <span className="rr-missing" aria-label="No comparison">—</span>;
  const label = row.trend === 'near' ? 'Near' : row.trend === 'higher' ? 'Higher' : 'Lower';
  return <span className={'rr-indicator rr-' + row.tone}>{label}</span>;
}

function Links({items}: {items: ResearchProfile['sources']}) {
  return <div className="rr-links">{items.map(({name, url}) =>
    <a key={url} href={url} target="_blank" rel="noreferrer">{name}<ArrowUpRight size={12}/></a>
  )}</div>;
}

function Sources({report}: {report: ResearchProfile}) {
  const date = new Date(report.date + 'T00:00:00').toLocaleDateString('en-IN', {day:'numeric',month:'short',year:'numeric'});
  return <details className="rr-notes">
    <summary>Sources and calculations</summary>
    <div>
      <p>Peer sample as of {date}. Each median is the middle value of at least three available peers. A dash means there isn’t enough comparable data. Colours compare figures and do not predict returns.</p>
      <p>Within 10% of the median is near. Lower P/E, lower debt and a lower valuation gap are green. For the other rows, higher values are green. The reverse is red.</p>
      <p>Growth is compounded across two intervals using three fiscal years. A loss or zero starting profit has no meaningful growth rate. Cash flow is in crores and depends on company size. Listed peers use operating margin as an EBITDA margin proxy.</p>
      <p>P/E uses pre-issue earnings. The gap is the IPO’s P/E divided by the peer median, minus one. Zero is the benchmark. Positive means a premium and negative means a discount.</p>
      <p>Fresh issue share, post-IPO promoter holding and institutional demand use earlier IPOs in {report.offerIndustry}. Each colour compares the fresh share, the after figure or the bid multiple. Bids can change until closing.</p>
      {report.sources.length > 0 && <><h4>IPO data</h4><Links items={report.sources}/></>}
      {report.peGroup && <><h4>P/E peers from the offer comparison</h4><p>{report.peGroup.join(' · ')}</p></>}
      {report.peers.length > 0 && <><h4>{report.industry} · listed companies</h4><Links items={report.peers}/></>}
      {report.offers.length > 0 && <><h4>{report.offerIndustry} · earlier IPOs</h4><Links items={report.offers}/></>}
    </div>
  </details>;
}

function SavedAssessment({id}: {id: string}) {
  const record = records.get(id);
  if (!record) return null;
  return <details className="rr-notes">
    <summary>Saved assessment · {record.date}</summary>
    <div>
      <h4>{record.verdict}</h4><p>{record.summary}</p>
      <p>{record.metrics.map(m => m.label + ' ' + m.value).join(' · ')}</p>
      <h4>Strengths</h4>{record.strengths.map(s => <p key={s}>{s}</p>)}
      <h4>Risks</h4>{record.risks.map(s => <p key={s}>{s}</p>)}
      <h4>Next step</h4><p>{record.nextStep}</p><p>{record.coverage}</p>
      <Links items={[{name:'Review source', url:record.source}]}/>
    </div>
  </details>;
}

function Report({ipo, onSelect}: {ipo: IPO; onSelect?: (p: IPO) => void}) {
  const report = ipo.research;
  return <div className="rr-report">
    {report ? <>
      <Scorecard ipo={ipo} inDetail={!onSelect}/>
      <div className="rr-top">
        <strong>{report.industry}{report.year ? ' · FY' + report.year : ''}</strong>
        <div className="rr-legend">
          <span className="rr-green">Favourable</span><span className="rr-amber">Near median</span><span className="rr-red">Caution</span>
        </div>
      </div>
      <table aria-label={ipo.name + ' compared with industry medians'}>
        <thead><tr><th scope="col">Metric</th><th scope="col">IPO</th><th scope="col">Industry median</th><th scope="col">Vs peers</th></tr></thead>
        <tbody>{report.metrics.map(row => {
          const [name, help] = titles[row.key];
          const growth = row.key === 'revenue' || row.key === 'pat';
          const note = growth && report.year ? 'FY' + (report.year - 2) + '–' + report.year + ' · annualised' : help;
          return <tr key={row.key} data-metric={row.key}>
            <th scope="row">{name}<small>{note}{row.key === 'qib' && report.provisional && ' · live'}</small></th>
            <td>{figure(row)}</td>
            <td>{figure(row, true)}{row.median != null && <small>{row.count} peers</small>}</td>
            <td>{direction(row)}</td>
          </tr>;
        })}</tbody>
      </table>
      <div className="rr-bottom">
        <Sources report={report}/>
        {onSelect && <button onClick={() => onSelect(ipo)}>Company details <ArrowUpRight size={15}/></button>}
      </div>
    </> : <p className="rr-empty">Peer figures are unavailable for this snapshot.</p>}
    <SavedAssessment id={ipo.id}/>
  </div>;
}

function Row({ipo, onSelect}: {ipo: IPO; onSelect: (p: IPO) => void}) {
  const [expanded, setExpanded] = useState(false);
  const {cutoff} = useContext(CutoffContext);
  const id = useId();
  const metrics = ipo.research?.metrics;
  const pe = metrics?.find(m => m.key === 'pe');
  const growth = metrics?.find(m => m.key === 'revenue');
  const premium = metrics?.find(m => m.key === 'premium');
  const status = issueStatus(ipo);
  const industry = ipo.research?.industry || ipo.sector;
  return <article className="rr-item">
    <button className="rr-grid rr-trigger" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(!expanded)}>
      <span className="rr-company">
        <CompanyLogo id={ipo.id} name={ipo.name} source={ipo.source} logoUrls={ipo.logoUrls}/>
        <span><strong>{ipo.name}</strong><small>{ipo.board} · {industry}</small></span>
      </span>
      <span className="rr-wide">{pe?.value == null ? '—' : figure(pe)}</span>
      <span className="rr-wide">{growth?.value == null ? '—' : figure(growth)}</span>
      <span className={'rr-gap rr-' + (premium?.tone || 'muted')}>
        {premium?.value == null ? <span className="rr-missing">View metrics</span> :
          <>{pct(Math.abs(premium.value))}<small>{premium.value > 0 ? 'Premium' : premium.value < 0 ? 'Discount' : 'At median'}</small></>}
      </span>
      <span className="rr-wide rr-status">{status === 'Pipeline' ? 'In queue' : status}</span>
      <Score rating={fundamentalScore(ipo.research, cutoff)}/>
      <ChevronDown size={17} aria-hidden="true"/>
    </button>
    <div hidden={!expanded} id={id}>{expanded && <Report ipo={ipo} onSelect={onSelect}/>}</div>
  </article>;
}

export default function Research({ipos, onSelect, companyId}: {ipos: IPO[]; onSelect: (p: IPO) => void; companyId?: string}) {
  const [filter, setFilter] = useState(statusOptions[0]);
  const [verdict, setVerdict] = useState('All assessments');
  const [query, setQuery] = useState('');
  if (companyId) {
    const ipo = ipos.find(p => p.id === companyId);
    return ipo ? <section className="ipo-research rr-detail"><Report ipo={ipo}/></section> : null;
  }
  const hasSaved = ipos.some(p => records.has(p.id));
  const matches = ipos.filter(p => {
    const status = issueStatus(p);
    if (status === 'Closed' || (status === 'Awaiting listing') !== (filter === pastBoard)) return false;
    if (filter !== pastBoard && filter !== statusOptions[0] && filter !== (status === 'Pipeline' ? 'In queue' : status)) return false;
    if (hasSaved && verdict !== 'All assessments' && records.get(p.id)?.verdict !== verdict) return false;
    return [p.name, p.sector, p.research?.industry].join(' ').toLowerCase().includes(query.trim().toLowerCase());
  }).sort((a,b) => {
    const rank = (p: IPO) => p.open ? issueStatus(p) === 'Open now' ? 0 : 1 : 2;
    return rank(a) - rank(b) || (a.open || '').localeCompare(b.open || '') || a.name.localeCompare(b.name);
  });
  return <section className="ipo-research">
    <div className="rr-controls">
      <label><Search size={17}/><input aria-label="Search research" type="search" value={query} placeholder="Search company or sector" onChange={e => setQuery(e.target.value)}/></label>
      {hasSaved && <OrbitSelect label="Filter saved assessments" icon={SlidersHorizontal} options={['All assessments','Worth researching','Valuation caution','Wait for disclosures']} value={verdict} onChange={setVerdict}/>}
      <OrbitSelect label="Filter research by status" icon={SlidersHorizontal} options={statusOptions} value={filter} onChange={setFilter}/>
      <Cutoff/>
    </div>
    <div className="rr-list">
      <div className="rr-grid rr-head">
        <span>Company · {matches.length}</span><span className="rr-wide">IPO P/E</span><span className="rr-wide">Revenue growth</span><span>Vs peer P/E</span><span className="rr-wide rr-status">Status</span>
        <span className="rr-score-head">Fundamentals</span>
      </div>
      {matches.map(ipo => <Row key={ipo.id} ipo={ipo} onSelect={onSelect}/>)}
      {!matches.length && <div className="rr-empty">No IPOs match this search or filter.</div>}
    </div>
  </section>;
}
