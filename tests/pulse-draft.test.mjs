import test from 'node:test';
import assert from 'node:assert/strict';
import {parseFeed, jobsFor, excerpts, draftIssue, render, FEEDS, TASK_WORDS} from '../tools/pulse-draft.mjs';
import {PULSE, pulseProblems} from '../web/js/pulse.js';
import {quoteOnPage} from '../tools/freshness.mjs';

const RSS = `<rss><channel><item><title>New AI agent drafts invoices</title><link>https://example.com/a</link>
<pubDate>Tue, 18 Nov 2026 14:00:00 +0000</pubDate><description><![CDATA[<p>The assistant drafts <b>invoices</b> for review.</p>]]></description></item>
<item><title>Old news</title><link>https://example.com/b</link><pubDate>Mon, 01 Sep 2026 10:00:00 GMT</pubDate></item>
<item><title>No link</title><pubDate>Tue, 18 Nov 2026 14:00:00 GMT</pubDate></item></channel></rss>`;
const ATOM = `<feed><entry><title type="html">Gemini in Gmail schedules meetings</title><published>2026-11-20T09:00:00-08:00</published>
<link rel="replies" href="https://example.com/comments"/><link rel='alternate' type='text/html' href='http://example.com/c'/>
<content type="html">&lt;p&gt;Gemini can now find a time on your calendar.&lt;/p&gt;</content></entry></feed>`;

test('reads RSS items and Atom entries with their page link and date', () => {
  const r = parseFeed(RSS);
  assert.deepEqual(r.map((i) => [i.url, i.date]), [['https://example.com/a', '2026-11-18'], ['https://example.com/b', '2026-09-01']]);
  assert.equal(r[0].text, 'The assistant drafts invoices for review.');
  const a = parseFeed(ATOM);
  assert.equal(a[0].url, 'https://example.com/c');
  assert.equal(a[0].date, '2026-11-20');
  assert.equal(a[0].text, 'Gemini can now find a time on your calendar.');
});

test('a post counts for a job only inside the window, with an AI term and one of the job’s task words', () => {
  const [inv, old] = parseFeed(RSS);
  const feed = {jobs: ['43-3031', '43-6014']};
  assert.deepEqual(jobsFor(inv, feed, '2026-11-14', '2026-12-15'), ['43-3031']);
  assert.deepEqual(jobsFor(old, feed, '2026-11-14', '2026-12-15'), []);
  assert.deepEqual(jobsFor(inv, feed, '2026-11-19', '2026-12-15'), []);
  assert.deepEqual(jobsFor({...inv, title: 'Invoices drafted faster', text: ''}, feed, '2026-11-14', '2026-12-15'), [], 'no AI term');
});

test('excerpts are copied sentences whose short quote is findable on the page', () => {
  const html = `<head><title>AI agent drafts invoices for every small business today</title></head><nav>Our AI agent for invoices and payroll menu link here</nav><article><p>Our AI agent now drafts invoices from receipts and flags anything that needs a second look before sending.</p>
    <p>We also redesigned the logo.</p><p>The assistant reconciles bank feeds every night.</p><script>AI invoices are great.</script></article>`;
  const ex = excerpts(html, '43-3031');
  assert.equal(ex.length, 2);
  assert.ok(ex[0].sentence.startsWith('Our AI agent now drafts invoices'));
  for (const e of ex) { assert.ok(e.quote.split(' ').length < 15); assert.ok(quoteOnPage(html, e.quote)); }
});

test('the draft keeps the jobs and skills, starts the day after the last issue, and fails review until a person writes it', () => {
  const found = {'43-3031': [{feed: 'QuickBooks Blog', title: 't', url: 'https://example.com/a', date: '2026-11-18', excerpts: [{sentence: 's', quote: 'drafts invoices'}]},
    {feed: 'x', title: 'no excerpt', url: 'https://example.com/z', date: '2026-11-19', excerpts: []}]};
  const d = draftIssue(PULSE, '2026-12-15', found);
  assert.equal(d.issue, 'December 2026');
  assert.equal(d.from, '2026-11-14');
  assert.deepEqual(d.jobs.map((j) => [j.soc, j.learn]), PULSE.jobs.map((j) => [j.soc, j.learn]));
  const items = d.jobs.find((j) => j.soc === '43-3031').items;
  assert.equal(items.length, 1);
  assert.equal(items[0].what, '');
  assert.deepEqual(pulseProblems(d), ['43-3031: needs what and product']);
  assert.ok(render(d, [['Epic', 'https://e', '29-1141']]).includes('// Check by hand (29-1141): Epic https://e'));
});

test('every feed is https and only feeds jobs the pulse covers', () => {
  const socs = new Set(PULSE.jobs.map((j) => j.soc));
  for (const f of FEEDS) {
    assert.match(f.url, /^https:\/\//);
    for (const s of f.jobs) { assert.ok(socs.has(s), `${f.name}: ${s}`); assert.ok(TASK_WORDS[s]); }
  }
});

test('feed edge cases: CDATA titles, link order, reply links, dates as the vendor wrote them, window edges', () => {
  const [a] = parseFeed(`<feed><entry><title><![CDATA[AI & invoices]]></title><published>2026-11-30T22:00:00-08:00</published>
    <link href="https://x.com/edit/1" rel="edit"/><link href="https://x.com/replies" rel="replies"/><link type="text/html" href="https://x.com/post" rel="alternate"/></entry></feed>`);
  assert.deepEqual([a.title, a.url, a.date], ['AI & invoices', 'https://x.com/post', '2026-11-30']);
  assert.equal(parseFeed('<feed><entry><title>t</title><published>2026-11-30</published><link rel="self" href="https://x.com/self"/></entry></feed>').length, 0);
  const item = {title: 'AI agent for invoices', text: '', date: '2026-12-31'};
  assert.deepEqual(jobsFor(item, {jobs: ['43-3031']}, '2026-12-01', '2026-12-31'), ['43-3031']);
  assert.deepEqual(jobsFor(item, {jobs: ['43-3031']}, '2026-12-01', '2026-12-30'), []);
  assert.equal(draftIssue({...PULSE, to: '2026-12-31'}, '2027-01-31', {}).from, '2027-01-01');
  assert.equal(draftIssue(PULSE, '2027-01-31', {}).issue, 'January 2027');
});

test('a drafted item leaves the description and product for a person', () => {
  const d = draftIssue(PULSE, '2026-12-15', {'43-3031': [{feed: 'Feed', title: 't', url: 'https://e.com/a', date: '2026-11-20', excerpts: [{sentence: 's', quote: 'q'}]}]});
  const [i] = d.jobs.find((j) => j.soc === '43-3031').items;
  assert.equal(i.what, ''); assert.equal(i.product, ''); assert.equal(i._feed, 'Feed');
});

test('a post whose page could not be fetched stays in the draft, marked for a person to open', () => {
  const found = {'43-3031': [
    {feed: 'Feed', title: 'blocked', url: 'https://e.com/b', date: '2026-11-20', fetched: false, excerpts: []},
    {feed: 'Feed', title: 'no match', url: 'https://e.com/c', date: '2026-11-21', fetched: true, excerpts: []}]};
  const items = draftIssue(PULSE, '2026-12-15', found).jobs.find((j) => j.soc === '43-3031').items;
  assert.equal(items.length, 1);
  assert.equal(items[0].url, 'https://e.com/b');
  assert.equal(items[0]._unfetched, true);
  assert.equal(items[0].quote, '');
});
