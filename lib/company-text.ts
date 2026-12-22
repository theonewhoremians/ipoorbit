/** Preserve each source's disclosures. Only separate explicit list markers. */
export function factorPoints(items: readonly string[]) {
  const points = new Map<string, string>();
  for (const item of items) {
    const lines = item.replace(/\r\n?/g, '\n').split(
      /\s*[•●▪◦‣]\s*|\n+|(?<=\S)\s+(?=\d{1,2}\)\s+\p{Lu})|(?<=[.!?])\s+(?=\d{1,2}\.\s+\p{Lu})/u
    );
    for (const line of lines) {
      const point = line.trim().replace(/^(?:[-–—*]|\d{1,2}[.)]|\(\d{1,2}\))\s+/, '').replace(/\s+/g, ' ').trim();
      if (!point || /^(?:n\/?a|none|[-–—]|not (?:available|disclosed)|(?:key )?(?:strengths?|risks?|risk factors?):?|show (?:more|less)\s*[↑↓]?)$/i.test(point)) continue;
      const key = point.toLowerCase().replace(/[.\s]+$/g, '');
      if (!points.has(key)) points.set(key, point);
    }
  }
  return [...points.values()];
}

// Highlight figures with financial or operating context. Bare dates, section
// numbers, issue identifiers and fiscal years remain ordinary text.
const amount = String.raw`[+−-]?\d+(?:,\d+)*(?:\.\d+)?`;
const range = String.raw`${amount}(?:\s*%?\s*(?:[-–—]|to)\s*${amount})?`;
const moneyUnit = String.raw`(?:crores?|cr|lakhs?|lacs?|million|billion|mn|bn|rupees?)\b`;
const quantities = /(?:shares?|units?|customers?|clients?|suppliers?|tenants?|facilities|plants?|factories|states?|contracts?|projects?|litigations?|cases?|employees?|countries|cities|districts?|union territories|markets?|sectors?|branches|divisions?|stores?|outlets?|hotels?|breweries|products?|machines?|dealers?|payment methods?|companies|decades?|months?|days?|years?|minutes?|tonnes?|MT|MTPA|MW|GW|kV|sq\.?\s*ft\.?)\b/.source;
const qualifier = /(?:(?:licensed|dark|owned|integrated|Indian|manufacturing|third-party|co-manufacturing|speciality|chemical|additional|complex|multi-step|unit)\s+){0,3}/.source;
const calendarYear = /\b(?:19|20)\d\d\s*(?:[-–—]|to)\s*\d/.source;
const highlight = new RegExp([
  String.raw`(?:[−-]?₹|\b(?:Rs\.?|INR|USD)|\$)\s*${range}(?:\s*${moneyUnit})?`,
  String.raw`(?<![\p{L}\d])(?!${calendarYear})${range}\+?\s*(?:%\+?|percent(?:age points?)?\b|per cent\b|×|x\b|bps\b|${moneyUnit}|[-–]?${qualifier}(?:${quantities}|reaction chemistries\b|operations\b))`,
  String.raw`\btop\s+${amount}\b`,
  /(?<!ISO\s)\b\d+(?:\.\d+)?:\d+(?:\.\d+)?\b/.source,
].join('|'), 'giu');

export function factorFragments(text: string) {
  const parts: {text: string; marked: boolean}[] = [];
  let start = 0;
  for (const match of text.matchAll(highlight)) {
    const offset = match.index!;
    if (offset > start) parts.push({text:text.slice(start, offset), marked:false});
    parts.push({text:match[0], marked:true});
    start = offset + match[0].length;
  }
  if (start < text.length) parts.push({text:text.slice(start), marked:false});
  return parts;
}

export function summaryText(raw: string) {
  const text = raw.replace(/\s+/g, ' ').trim();
  if (text.length <= 650) return text;
  const excerpt = text.slice(0, 650);
  const end = excerpt.lastIndexOf('. ');
  return end > 160 ? excerpt.slice(0, end + 1) : excerpt.slice(0, excerpt.lastIndexOf(' ')).trimEnd() + '…';
}
