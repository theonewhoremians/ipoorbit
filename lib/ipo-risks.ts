import type {CheerioAPI} from 'cheerio';
import {factorPoints} from './company-text';
import type {IPO} from './ipos';

export function addFilingRisks(ipo: IPO) {
  if (ipo.id !== 'maharaja-polyfab' || ipo.open !== '2026-12-22' || ipo.supplement?.risks?.length) return;
  // Final prospectus dated 16 December 2026, section II, pages 27–32.
  const supplement = ipo.supplement ??= {};
  const url = 'https://shcapl.com/wp-content/uploads/2026/12/Prospectus-_Maharaja-Polyfab-Limited.pdf';
  supplement.documents = [{title:'Final prospectus · pp. 27–32',url}, ...(supplement.documents ?? []).filter(d => d.url !== url)];
  supplement.risks = [
    'Odisha and Chhattisgarh accounted for 93.48% of operating revenue in FY26. Disruptions in either state could affect sales.',
    'A fall in demand for printed and coloured polypropylene woven bags could reduce revenue.',
    'The top 5 suppliers accounted for 54.17% of purchases in FY26. Without long-term contracts, costs and supply may fluctuate.',
    'The top 10 customers generated 54.63% of operating revenue in FY26. Losing a large customer could reduce orders.',
    'Equipment failures or delays in maintaining the manufacturing facilities could interrupt production.',
  ];
}

// Match section titles only, never the shared "Strengths and risks" heading
// or editorial headlines. A list may be nested inside a collapsible panel.
export function readCompanyFactors($: CheerioAPI, source: string) {
  const headings = 'h2,h3,h4,h5,h6';
  const positives: string[] = [], risks: string[] = [];
  $(headings).each((_, node) => {
    const heading = $(node);
    const title = heading.text().trim().replace(/\s*(?:\(\d+\))?\s*:?$/, '');
    const points = /^(?:key\s+|competitive\s+|business\s+)?strengths?$/i.test(title) ? positives :
      /^(?:key\s+)?risks?(?:\s+factors?)?$/i.test(title) ? risks : null;
    if (!points) return;
    const section = heading.nextUntil(headings).filter((_, el) => !$(el).find(headings).length);
    const items = section.find('li').filter((_, el) => !$(el).find('li').length);
    const lines = items.length ? items : section.filter('p').add(section.find('p'));
    lines.each((_, el) => {
      const line = $(el).clone();
      line.find('br').replaceWith(' • ');
      points.push(line.text().replace(/\s+/g,' ').trim());
    });
  });
  const strengths = factorPoints(positives);
  return {strengths, strengthsUrl: strengths.length ? source : undefined, risks: factorPoints(risks)};
}
