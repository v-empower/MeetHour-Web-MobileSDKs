'use strict';
// Every page of the example. The handlers are shared with the Node.js example (api/lib/pages.js);
// this controller only adapts Sails' req/res to them.
const pages = require('../lib/pages');
const render = require('../lib/render');

const actions = {};
for (const name of Object.keys(pages.handlers)) {
  actions[name] = async function (req, res) {
    try {
      const out = await render.run(name, {
        method: req.method,
        query: req.query || {},
        body: req.body || {},
        origin: req.baseUrl
      }, 'Sails.js');
      if (out.redirect) return res.redirect(303, out.redirect);
      return res.view(out.view, out.locals);
    } catch (err) {
      sails.log.error(err);
      return res.status(500).send('Something went wrong on the example server. See its console for details.');
    }
  };
}

module.exports = actions;
