'use strict';
// Same routes as the Node.js example. The pages come from api/lib/pages.js.
const { ROUTES } = require('../api/lib/pages');

const routes = {
  'POST /webhooks/meethour': 'WebhooksController.receive'
};
for (const [method, path, handler] of ROUTES) {
  routes[`${method} ${path}`] = `PagesController.${handler}`;
}

module.exports.routes = routes;
