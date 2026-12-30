'use strict';
// Runs a page handler and builds the locals every view gets (shell, connection badge, API calls panel).
// Framework-neutral: Express and Sails both call run() and then render or redirect.
const mh = require('./meethour');
const pages = require('./pages');
const u = require('./util');

// [label, href, icon]; the icon is the kit's mh-ico-<name>.
const NAV = [
  ['Start', [['Home', '/', 'home'], ['Settings', '/settings', 'settings']]],
  ['Meetings', [['Meetings', '/meetings', 'meetings'], ['Schedule', '/schedule', 'schedule'], ['Join', '/join', 'join']]],
  ['People', [['Contacts', '/contacts', 'contacts'], ['Hosts', '/hosts', 'hosts']]],
  ['Content', [['Recordings', '/recordings', 'recordings'], ['Transcriptions', '/transcriptions', 'transcriptions']]],
  ['Insights', [['Analytics', '/analytics', 'analytics']]],
  ['Webinars', [['Webinars', '/webinars', 'webinars']]],
  ['Account', [['Subscription', '/subscription', 'subscription'], ['Notifications', '/notifications', 'notifications']]],
  ['Developer', [['Webhooks', '/webhooks', 'webhooks'], ['API Explorer', '/explorer', 'explorer']]]
];

function navItem(label) {
  for (const section of NAV) for (const item of section[1]) if (item[0] === label) return item;
  return ['', '/', 'home'];
}

// Breadcrumb after "Meet Hour": Schedule, Join and meeting details sit under Meetings.
function crumbs(pageKey, meta) {
  if (pageKey === 'home') return [{ label: 'Home' }];
  if (['schedule', 'join', 'meeting'].includes(pageKey)) return [{ label: 'Meetings', href: '/meetings' }, { label: meta.title }];
  return [{ label: meta.nav }];
}

async function run(handlerName, ctx, stack) {
  const handler = pages.handlers[handlerName];
  const { result, calls } = await mh.track(() => handler(ctx));
  if (result.redirect) return { redirect: result.redirect };
  if (result.download) return { download: result.download };
  const meta = pages.PAGES[result.page];
  const q = ctx.query || {};
  return {
    view: result.view,
    locals: {
      ...result.locals,
      u,
      stack,
      nav: NAV,
      current: meta.nav,
      icon: navItem(meta.nav)[2],
      crumbs: crumbs(result.page, meta),
      title: meta.title,
      subtitle: meta.subtitle,
      connection: mh.connection(),
      notice: typeof q.notice === 'string' ? q.notice : '',
      problem: typeof q.problem === 'string' ? q.problem : '',
      info: typeof q.info === 'string' ? q.info : '',
      methods: pages.METHODS[result.page] || [],
      calls
    }
  };
}

module.exports = { run, NAV };
