import {h, ONET_VERSION} from '../util.js';
import {PULSE, ISSUES, issueKey} from '../pulse.js';

const day = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'});
const out = (href, cls, ...kids) => h('a', {class: cls, href, target: '_blank', rel: 'noopener'}, ...kids, h('span', {class: 'sr'}, ' (opens in a new tab)'));

const items = (j) => j.items.length
  ? h('ul', {class: 'pulseitems'}, j.items.map((i) => h('li', {},
    h('p', {}, i.what),
    h('div', {class: 'srcs'}, h('span', {class: 'sr'}, 'Source: '),
      out(i.url, 'src', `${i.product} · ${day(i.date)}`),
      (i.flags || []).map((f) => h('span', {class: 'flag'}, f))))))
  : h('p', {class: 'empty'}, 'Nothing confirmed in this issue');

const learn = (j, title) => h('div', {class: 'learn'}, h('span', {}, 'Learn next'),
  h('span', {class: 'tag'}, j.learn.name, h('em', {}, `${j.learn.im.toFixed(2)} of 5`)),
  h('span', {class: 'srcs'}, h('span', {class: 'sr'}, 'Source: '), out(`https://www.onetonline.org/link/summary/${j.soc}.00`, 'src onet', `O*NET ${ONET_VERSION}`, h('span', {class: 'sr'}, ` for ${title || j.soc}`))));

// Job page: this month's items for the job, or nothing when the job isn't in the issue.
export function pulsePanel(ctx, soc, p = PULSE) {
  const j = p.jobs.find((x) => x.soc === soc);
  if (!j) return null;
  return h('section', {class: 'panel pulsepanel'},
    h('h3', {}, `New for AI at work · ${p.issue}`), items(j), learn(j, ctx.model.bySoc.get(soc)?.title),
    h('p', {}, h('a', {href: '#/pulse'}, 'All jobs this month')));
}

export function renderPulse(root, ctx, params = {}, issues = ISSUES) {
  const {model} = ctx;
  const p = issues.find((x) => issueKey(x) === params.issue) || issues[0];
  const card = (j) => {
    const o = model.bySoc.get(j.soc);
    return h('li', {class: 'pulsecard'}, h('h3', {}, o ? h('a', {href: ctx.hrefJob(j.soc)}, o.title) : j.soc), items(j), learn(j, o?.title));
  };
  root.replaceChildren(h('div', {class: 'pulseview'},
    h('header', {class: 'viewhead'}, h('h2', {id: 'view-title', tabindex: '-1'}, `New for AI at work · ${p.issue}`),
      h('p', {class: 'meta'}, `${day(p.from)} to ${day(p.to)} · `, h('a', {href: '#/about?at=pulse'}, 'How we check'))),
    h('ul', {class: 'pulsecards'}, p.jobs.map(card)),
    issues.length > 1 ? h('nav', {class: 'issues', 'aria-label': 'Issues'}, h('h3', {}, 'Issues'), h('ul', {}, issues.map((x, i) =>
      h('li', {}, h('a', {href: i ? `#/pulse?issue=${issueKey(x)}` : '#/pulse', 'aria-current': x === p ? 'page' : null}, x.issue))))) : null));
}
