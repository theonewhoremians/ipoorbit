import type {IPO} from './ipos';
import type {MetricKey, ResearchProfile} from './ipo-research';

// Some queued entries only have a directory link. Keep each issuer's
// operating disclosures with its source until a dedicated offer is available.
const profiles: Record<string, {strengthsUrl:string; strengths:string[]}> = {
  'zepto': {
    strengthsUrl:'https://investors.zepto.com/documents/Zepto%20Limited%20-%20UDRHP-I.pdf#page=150',
    strengths:[
      'Zepto expanded its delivery network from 337 dark stores in 11 cities in March 2024 to 1,139 dark stores in 66 cities by March 2026.',
      'In the quarter ending March 2026, the average local catalogue offered 49,602 products across categories including food, electronics and cosmetics.',
    ],
  },
  'hero-fincorp': {
    strengthsUrl:'https://www.herofincorp.com/about-us',
    strengths:[
      'Hero FinCorp reports that assets under management grew from ₹57,720 crore in 2025 to ₹58,663 crore in 2026.',
      'Its loan portfolio spans two-wheelers, business borrowing and corporate finance. Its housing subsidiary also serves home buyers.',
    ],
  },
  'boat-imagine-marketing': {
    strengthsUrl:'https://www.boat-lifestyle.com/pages/who-are-we',
    strengths:[
      'boAt cites Redseer research ranking it first in India’s personal audio market from 2020 to 2024.',
      'It expanded beyond personal audio into smartwatches, reaching second place in India within a year of launch, according to the same research.',
    ],
  },
  'razorpay-software': {
    strengthsUrl:'https://razorpay.com/meta/',
    strengths:[
      'Razorpay supports over 100 payment methods, including UPI, bank transfers, cards and digital wallets.',
      'Merchants can accept international payments through the checkout gateway, payment links and hosted payment pages.',
    ],
  },
  'chandan-steel': {
    strengthsUrl:'https://www.chandansteel.net/about/',
    strengths:[
      'Chandan Steel supplies stainless steel and nickel alloy products to 54 countries.',
      'It handles production from melting to finishing at one site, with quality testing in each unit and traceability back to the original melt.',
    ],
  },
  'prasaditya-arc': {
    strengthsUrl:'https://prasadityaarc.co.in/',
    strengths:[
      'Prasaditya ARC has worked with banks and financial institutions to resolve distressed loans since 2008.',
      'Its managing director has led recovery and legal work at Andhra Bank and served as a presiding officer at a debt recovery tribunal.',
    ],
  },
  'navi': {
    strengthsUrl:'https://navi.com/investor-relations',
    strengths:[
      'Navi reported 1.14 billion transactions in September 2026.',
      'Customers can access payments, loans, investments and insurance through a single app developed in-house.',
    ],
  },
  'baanganga-gold-diamond-i': {
    strengthsUrl:'https://www.baangangagold.com/',
    strengths:[
      'Baanganga supplies major jewellery retailers in India and reports exports to 7 countries.',
      'It offers BIS-hallmarked gold and IGI-certified diamonds, giving buyers independent checks on quality.',
    ],
  },
  'laser-technologies': {
    strengthsUrl:'https://lasertechnologies.co.in/',
    strengths:[
      'Laser Technologies reports over 5,500 machines installed, spanning applications such as cutting, welding and marking.',
      'Its in-house teams provide training, software support and laser source repairs after installation.',
    ],
  },
};

// Only use operating metrics that are positive and above the peer benchmark.
// A favourable comparison alone can still mean a loss or a decline.
export function financialStrengths(report?: ResearchProfile) {
  if (!report?.year || !report.sources.length) return [];
  const year = 'FY' + report.year;
  const period = 'FY' + (report.year - 2) + ' to ' + year;
  const sentences: Partial<Record<MetricKey,string>> = {
    revenue: 'Revenue grew at an annualised rate of',
    pat: 'Profit after tax grew at an annualised rate of',
    roe: 'Return on equity reached',
    roce: 'Return on capital employed reached',
    margin: 'The EBITDA margin was',
  };
  return report.metrics.flatMap(({key, tone, value, median, count}) => {
    if (!sentences[key] || tone !== 'green' || count < 3 || value == null || median == null ||
        !Number.isFinite(value) || !Number.isFinite(median) || value <= 0 || value <= median) return [];
    const when = key === 'revenue' || key === 'pat' ? 'from ' + period : 'in ' + year;
    return [sentences[key] + ' ' + value + '% ' + when + ', above the industry median.'];
  }).slice(0,3);
}

export function addStrengths(ipo: IPO) {
  if (ipo.supplement?.strengths?.length) return;
  const profile = !ipo.open && profiles[ipo.id];
  if (profile) {
    ipo.supplement = {...ipo.supplement, ...profile};
    return;
  }
  const strengths = financialStrengths(ipo.research);
  if (strengths.length) ipo.supplement = {...ipo.supplement, strengths};
}
