import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {latestOnet, plainText, quoteOnPage, pulseAge, sourceStatus, PULSE_DUE_DAYS} from '../tools/freshness.mjs';
import {ONET_VERSION} from '../web/js/util.js';
import {PULSE} from '../web/js/pulse.js';

test('reads the newest O*NET release from the database page', () => {
  const html = '<a>O*NET 30.2 Database, CSV</a><h2>O*NET&nbsp;31.0 Database</h2><a>O*NET 31.1 Database, Excel version</a><p>O*NET 9.0 Database</p>';
  assert.equal(latestOnet(html), '31.1');
  assert.equal(latestOnet('<p>O*NET <b>32.0</b>&nbsp;Database</p>'), '32.0');
  assert.equal(latestOnet('<p>maintenance</p>'), null);
});

test('a quote is found the way a reader would Ctrl-F it', () => {
  const html = '<script>var q="prepare purchase orders"</script><p>We help nurses by <b>drafting replies</b> for nurses to review,\n edit, and send.</p><p>It&rsquo;s here &amp; now</p>';
  assert.ok(quoteOnPage(html, 'drafting replies for nurses to review, edit, and send'));
  assert.ok(quoteOnPage(html, 'It’s here & now'));
  assert.ok(!quoteOnPage(html, 'prepare purchase orders'), 'script text is not page text');
  assert.ok(!quoteOnPage(html, 'drafting replies for doctors'));
});

test('the next pulse issue is due after five weeks', () => {
  const p = {to: '2026-11-13'};
  assert.deepEqual(pulseAge(p, '2026-11-15'), {days: 2, due: false});
  assert.equal(pulseAge(p, '2026-12-18').due, false);
  assert.equal(pulseAge(p, '2026-12-19').due, true);
  assert.equal(PULSE_DUE_DAYS, 35);
});

test('every O*NET version the app shows matches ONET_VERSION', () => {
  const files = execFileSync('git', ['ls-files'], {encoding: 'utf8'}).split('\n').filter((f) => /\.(js|mjs|py|html|md|sh)$/.test(f) && !f.startsWith('tests/'));
  assert.ok(files.includes('web/index.html') && files.includes('README.md'));
  for (const f of files) {
    for (const [, v] of readFileSync(f, 'utf8').matchAll(/O\\?\*NET[\s\u00a0]+(\d+\.\d+)(?![\d-])/g)) assert.equal(v, ONET_VERSION, `${f} says O*NET ${v}`);
  }
});

test('pulse issue window ends on or after the day it was checked', () => {
  assert.ok(PULSE.checked >= PULSE.to && PULSE.from < PULSE.to);
});

test('a site that refuses robots goes to a person; a missing page or quote fails', () => {
  for (const s of [401, 403, 429]) assert.equal(sourceStatus(s, '', 'x'), 'by hand');
  assert.equal(sourceStatus(404, '', 'x'), 'returned 404');
  assert.equal(sourceStatus(200, '<p>drafts invoices</p>', 'drafts invoices'), 'ok');
  assert.equal(sourceStatus(200, '<p>new logo</p>', 'drafts invoices'), 'quote gone');
});

test('an out-of-range numeric entity is left as written', () => {
  assert.equal(plainText('a &#99999999; b &#xFFFFFFFF; c &#65;'), 'a &#99999999; b &#xFFFFFFFF; c A');
});

test('the scheduled check runs at least as often as the due window is long', () => {
  const yml = readFileSync(new URL('../.github/workflows/freshness.yml', import.meta.url), 'utf8');
  const [, , dom, mon, dow] = yml.match(/cron:\s*"([^"]+)"/)[1].split(' ');
  assert.ok(PULSE_DUE_DAYS >= 7 && dom === '*' && mon === '*' && /^\d$/.test(dow), 'runs once a week');
});
