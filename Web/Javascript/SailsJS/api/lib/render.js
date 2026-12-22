'use strict';
// Runs a page handler and builds the locals every view gets (shell, connection badge, API calls panel).
// Framework-neutral: Express and Sails both call run() and then render or redirect.
const mh = require('./meethour');
const pages = require('./pages');
const u = require('./util');

const NAV = [
  ['Start', [['Home', '/'], ['Settings', '/settings']]],
  ['Meetings', [['Meetings', '/meetings'], ['Schedule', '/schedule'], ['Join', '/join']]],
  ['People', [['Contacts', '/contacts'], ['Hosts', '/hosts']]],
  ['Content', [['Recordings', '/recordings'], ['Transcriptions', '/transcriptions']]],
  ['Insights', [['Analytics', '/analytics']]],
  ['Webinars', [['Webinars', '/webinars']]],
  ['Account', [['Subscription', '/subscription'], ['Notifications', '/notifications']]],
  ['Developer', [['Webhooks', '/webhooks'], ['API Explorer', '/explorer']]]
];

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
