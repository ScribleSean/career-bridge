// Drafts next month's pulse from free vendor feeds, for a person to review. Nothing here writes the
// "what" line or picks an item: it only collects dated vendor posts and sentences copied from them.
// Run: node tools/pulse-draft.mjs [--from YYYY-MM-DD] [--to YYYY-MM-DD]   -> drafts/pulse-<to>.js (gitignored) and a checklist on stdout
import {mkdirSync, realpathSync, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {PULSE, pulseProblems} from '../web/js/pulse.js';
import {get, plainText, quoteOnPage} from './freshness.mjs';

// Vendor feeds that answer automated requests. `jobs` limits which pulse jobs a feed can feed.
export const FEEDS = [
  {name: 'Google Workspace Updates', url: 'https://workspaceupdates.googleblog.com/feeds/posts/default', jobs: ['43-6014']},
  {name: 'Salesforce News', url: 'https://www.salesforce.com/news/feed/', jobs: ['43-4051', '41-2031']},
  {name: 'Shopify News', url: 'https://news.shopify.com/feed', jobs: ['41-2031']},
  {name: 'OpenAI News', url: 'https://openai.com/news/rss.xml', jobs: ['43-6014', '43-4051', '43-3031', '29-1141']},
  {name: 'Google Blog', url: 'https://blog.google/rss/', jobs: ['43-6014', '43-4051', '29-1141']},
];
// Pages that refuse automated requests; the checklist sends a person to them.
export const BY_HAND = [
  ['Epic newsroom', 'https://www.epic.com/epic/newsroom', '29-1141'],
  ['Microsoft 365 blog', 'https://www.microsoft.com/en-us/microsoft-365/blog/', '43-6014'],
  ['QuickBooks Canada product updates', 'https://quickbooks.intuit.com/ca/resources/product-update/', '43-3031'],
  ['Lightspeed news', 'https://www.lightspeedhq.com/news/', '41-2031'],
  ['QuickBooks blog', 'https://quickbooks.intuit.com/blog/', '43-3031'],
  ['Zendesk newsroom', 'https://www.zendesk.com/newsroom/', '43-4051'],
];
// Words from each job's main O*NET tasks; a post must name one of them and an AI term.
export const TASK_WORDS = {
  '43-6014': ['email', 'calendar', 'schedul', 'meeting', 'document', 'inbox', 'spreadsheet'],
  '43-4051': ['customer service', 'customer support', 'contact center', 'call center', 'support ticket', 'service agent', 'help desk'],
  '41-2031': ['retail', 'store', 'inventory', 'point of sale', 'shopper', 'merchant'],
  '43-3031': ['invoice', 'bookkeep', 'accounting', 'reconcil', 'payroll', 'expense', 'ledger'],
  '29-1141': ['nurse', 'nursing', 'patient', 'clinical', 'clinician', 'bedside'],
};
const AI = /\b(ai|agents?|agentic|gemini|copilot|chatgpt|assistant|automat\w*)\b/i;
const word = (text, w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(text);

const unwrap = (s) => (s || '').replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const tag = (xml, name) => unwrap((xml.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, 'i')) || [])[1]?.trim());

// RSS <item> and Atom <entry> -> {title, url, date (YYYY-MM-DD), text}
export function parseFeed(xml) {
  const blocks = [...xml.matchAll(/<(item|entry)\b[\s\S]*?<\/\1>/gi)].map((m) => m[0]);
  return blocks.map((b) => {
    const links = [...b.matchAll(/<link\b[^>]*>/gi)].map((m) => ({rel: (m[0].match(/rel=["']([^"']+)/i) || [])[1] || 'alternate', href: (m[0].match(/href=["']([^"']+)/i) || [])[1]}));
    const href = links.find((l) => l.href && l.rel === 'alternate')?.href;
    const when = tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated') || tag(b, 'dc:date');
    const d = when ? new Date(when) : null;
    // ISO dates keep the day the vendor wrote; RFC 822 dates go through UTC.
    const day = /^\d{4}-\d\d-\d\d/.test(when || '') ? when.slice(0, 10) : d && !isNaN(d) ? d.toISOString().slice(0, 10) : '';
    return {title: plainText(tag(b, 'title')), url: (href || tag(b, 'link') || '').trim().replace(/^http:\/\//, 'https://'),
      date: day,
      text: plainText(tag(b, 'description') || tag(b, 'summary') || tag(b, 'content') || '')};
  }).filter((i) => /^https:\/\//.test(i.url) && i.date);
}

// Which of the feed's jobs a post touches: dated in the window, names an AI term and a task word.
export function jobsFor(item, feed, from, to) {
  if (item.date < from || item.date > to) return [];
  const text = `${item.title} ${item.text}`;
  if (!AI.test(text)) return [];
  return feed.jobs.filter((soc) => TASK_WORDS[soc].some((w) => word(text, w)));
}

// Sentences on the page that name a task word, copied as they are, with a quote under 15 words.
const CHROME = /<(head|nav|header|footer|aside|form)\b[\s\S]*?<\/\1>/gi;
export function excerpts(html, soc, max = 3) {
  const text = plainText(html.replace(CHROME, ' '));
  const out = [];
  for (const s of text.split(/(?<=[.!?])\s+(?=[A-Z"])/)) {
    const n = s.split(' ').length;
    if (n < 6 || n > 60 || !TASK_WORDS[soc].some((w) => word(s, w)) || !AI.test(s)) continue;
    const quote = s.replace(/[.!?]+$/, '').split(' ').slice(0, 14).join(' ');
    if (quoteOnPage(html, quote)) out.push({sentence: s, quote});
    if (out.length >= max) break;
  }
  return out;
}

const nextDay = (iso) => new Date(Date.parse(iso) + 86400000).toISOString().slice(0, 10);
const monthName = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', {month: 'long', year: 'numeric', timeZone: 'UTC'});

// The draft issue: same jobs and Learn next skills, empty "what" lines a person writes from the excerpts.
export function draftIssue(prev, to, found, from = nextDay(prev.to)) {
  return {issue: monthName(to), from, to, checked: to,
    jobs: prev.jobs.map((j) => ({soc: j.soc, learn: j.learn,
      items: (found[j.soc] || []).filter((c) => c.excerpts.length || c.fetched === false).map((c) => ({
        what: '', product: '', date: c.date, flags: [], url: c.url, quote: c.excerpts[0]?.quote || '',
        _feed: c.feed, _title: c.title, _excerpts: c.excerpts.map((e) => e.sentence),
        ...(c.fetched === false ? {_unfetched: true} : {})}))}))};
}

export function render(issue, byHand) {
  const lines = [
    '// DRAFT for review. Every item needs a person to: open the link, confirm the product does this',
    '// (not a plan or a partner; items with _unfetched had no page text, so find the quote yourself), write `what` in plain words from the page, set `product` and `flags`',
    '// (Beta, a country), cut items that are not about the job\'s main tasks, and delete the _ fields.',
    '// In web/js/pulse.js, move the current PULSE to the front of PAST, then paste this as PULSE and run: node tools/freshness.mjs && node --test tests/*.test.mjs',
    ...byHand.map(([name, url, soc]) => `// Check by hand (${soc}): ${name} ${url}`),
    `export const PULSE = ${JSON.stringify(issue, null, 2)};`, ''];
  return lines.join('\n');
}

async function main() {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
  const to = arg('--to') || new Date().toISOString().slice(0, 10);
  const from = arg('--from') || nextDay(PULSE.to);
  const found = {}, log = [];
  for (const feed of FEEDS) {
    let items = [];
    try { const r = await get(feed.url); items = r.status === 200 ? parseFeed(r.html) : []; log.push(`${feed.name}: ${r.status}, ${items.length} posts`); }
    catch (e) { log.push(`${feed.name}: couldn't reach (${e.message})`); continue; }
    for (const item of items) {
      const socs = jobsFor(item, feed, from, to);
      if (!socs.length) continue;
      let html = '';
      try { const r = await get(item.url); html = r.status === 200 ? r.html : ''; } catch {}
      const fetched = Boolean(html);
      for (const soc of socs) {
        const ex = html ? excerpts(html, soc) : [];
        (found[soc] ||= []).push({feed: feed.name, title: item.title, url: item.url, date: item.date, fetched, excerpts: ex});
        log.push(`  ${soc} ${item.date} ${item.title}: ${ex.length} excerpts${html ? '' : ' (page not fetched)'}`);
      }
    }
  }
  const issue = draftIssue(PULSE, to, found, from);
  mkdirSync('drafts', {recursive: true});
  const out = `drafts/pulse-${to}.js`;
  writeFileSync(out, render(issue, BY_HAND));
  console.log(log.join('\n'));
  console.log(`\nWrote ${out}: ${issue.jobs.reduce((n, j) => n + j.items.length, 0)} candidates for ${issue.from} to ${issue.to}.`);
  const left = pulseProblems(issue).length;
  if (left) console.log(`${left} items still need a person to write the description and product; the tests fail until then.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
