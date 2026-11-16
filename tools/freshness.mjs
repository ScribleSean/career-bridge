// Is anything stale? Checks the O*NET release, the pulse issue's age and every pulse source.
// Run: node tools/freshness.mjs   (needs the network; free public pages only; exit 1 if something needs work)
import {realpathSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {PULSE} from '../web/js/pulse.js';
import {ONET_VERSION} from '../web/js/util.js';

export const ONET_PAGE = 'https://www.onetcenter.org/database.html';
export const PULSE_DUE_DAYS = 35;

// Highest "O*NET NN.N Database" version named on the release page.
export function latestOnet(html) {
  const found = [...pageText(html).matchAll(/o\*net (\d+)\.(\d+) database/g)].map((m) => [+m[1], +m[2]]);
  if (!found.length) return null;
  found.sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  return found[0].join('.');
}

const ENT = {amp: '&', quot: '"', apos: "'", nbsp: ' ', rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', ndash: '-', mdash: '-', hellip: '...'};
const codePoint = (entity, n) => (n <= 0x10ffff ? String.fromCodePoint(n) : entity);
// Visible text: no tags or scripts, entities decoded, quotes, dashes and spaces folded; case kept.
export function plainText(html) {
  return html.replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (m, n) => codePoint(m, +n)).replace(/&#x([0-9a-f]+);/gi, (m, n) => codePoint(m, parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m)
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/ /g, ' ')
    .replace(/\s+/g, ' ').trim();
}
// Page text as a reader would Ctrl-F it.
export const pageText = (html) => plainText(html).toLowerCase();
export const quoteOnPage = (html, quote) => pageText(html).includes(pageText(quote).trim());

// Days from the issue's end date to today; the next issue is due after PULSE_DUE_DAYS.
export function pulseAge(p, today) {
  const days = Math.floor((Date.parse(today) - Date.parse(p.to)) / 86400000);
  return {days, due: days > PULSE_DUE_DAYS};
}

// One pulse source: still says it, refuses robots (a person checks it), gone, or no longer says it.
export function sourceStatus(status, html, quote) {
  if ([401, 403, 429].includes(status)) return 'by hand';
  if (status !== 200) return `returned ${status}`;
  return quoteOnPage(html, quote) ? 'ok' : 'quote gone';
}

export async function get(url) {
  const r = await fetch(url, {headers: {'user-agent': 'Mozilla/5.0 (career-bridge freshness check)'}, redirect: 'follow', signal: AbortSignal.timeout(20000)});
  return {status: r.status, html: r.ok ? await r.text() : ''};
}

async function main() {
  const lines = [], problems = [], hand = [];
  try {
    const latest = latestOnet((await get(ONET_PAGE)).html);
    if (!latest) problems.push(`O*NET: couldn't read the release from ${ONET_PAGE}`);
    else if (latest !== ONET_VERSION) problems.push(`O*NET: ${latest} is out; the app uses ${ONET_VERSION}. Rebuild moves.json from the new files.`);
    else lines.push(`O*NET: ${ONET_VERSION} is current`);
  } catch (e) { problems.push(`O*NET: couldn't reach ${ONET_PAGE} (${e.message})`); }

  const age = pulseAge(PULSE, new Date().toISOString().slice(0, 10));
  (age.due ? problems : lines).push(`Pulse: ${PULSE.issue} ended ${age.days} days ago${age.due ? '; the next issue is due' : ''}`);

  for (const j of PULSE.jobs) for (const i of j.items) {
    const tag = `${j.soc} ${i.product}`;
    try {
      const {status, html} = await get(i.url);
      const st = sourceStatus(status, html, i.quote);
      if (st === 'ok') lines.push(`${tag}: source still says it`);
      else if (st === 'by hand') hand.push(`${tag}: the site refuses automated checks; open ${i.url} and find “${i.quote}”`);
      else if (st === 'quote gone') problems.push(`${tag}: source no longer says “${i.quote}”`);
      else problems.push(`${tag}: source ${st}`);
    } catch (e) { problems.push(`${tag}: couldn't reach the source (${e.message})`); }
  }
  for (const l of lines) console.log('ok    ' + l);
  for (const h of hand) console.log('hand  ' + h);
  for (const p of problems) console.log('check ' + p);
  process.exitCode = problems.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
