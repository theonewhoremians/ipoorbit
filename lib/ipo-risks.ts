import type {CheerioAPI} from 'cheerio';
import {riskPoints} from './company-text';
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

// Scope each list to its heading so a neighbouring "Strengths" list cannot
// become part of the risk section. Some publishers wrap the list in a div.
export function readRiskList($: CheerioAPI) {
  const headings = 'h2,h3,h4';
  const points: string[] = [];
  $(headings).each((_, node) => {
    const heading = $(node);
    if (!/^(?:key\s+)?risks?(?:\s+factors?)?\s*(?:\(\d+\))?\s*:?$/i.test(heading.text().trim())) return;
    const section = heading.nextUntil(headings).filter((_, el) => !$(el).find(headings).length);
    const items = section.find('li').filter((_, el) => !$(el).find('li').length);
    const lines = items.length ? items : section.filter('p').add(section.find('p'));
    lines.each((_, el) => {
      const line = $(el).clone();
      line.find('br').replaceWith(' • ');
      points.push(line.text().replace(/\s+/g,' ').trim());
    });
  });
  return riskPoints(points);
}
