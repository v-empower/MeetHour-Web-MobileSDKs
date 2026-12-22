'use strict';
// Every page of the example. The handlers are shared with the Node.js example (api/lib/pages.js);
// this controller only adapts Sails' req/res to them.
const fs = require('node:fs/promises');
const os = require('node:os');
const pages = require('../lib/pages');
const render = require('../lib/render');

// Multipart forms (the webinar banner): Skipper streams the file to a temp folder; the page gets its bytes.
function readFiles(req) {
  if (!req.is('multipart/form-data')) return Promise.resolve({});
  return new Promise((resolve, reject) => {
    req.file('banner').upload({ dirname: os.tmpdir(), maxBytes: 10 * 1024 * 1024 }, async (err, uploaded) => {
      if (err) return reject(err);
      const files = {};
      for (const f of uploaded || []) {
        if (f.size > 0) files.banner = { buffer: await fs.readFile(f.fd), name: f.filename, type: f.type };
        await fs.rm(f.fd, { force: true });
      }
      return resolve(files);
    });
  });
}

const actions = {};
for (const name of Object.keys(pages.handlers)) {
  actions[name] = async function (req, res) {
    try {
      const out = await render.run(name, {
        method: req.method,
        query: req.query || {},
        body: req.body || {},
        files: await readFiles(req),
        origin: req.baseUrl
      }, 'Sails.js');
      if (out.redirect) return res.redirect(303, out.redirect);
      if (out.download) {
        res.attachment(out.download.filename);
        res.type(out.download.type);
        return res.send(out.download.body);
      }
      return res.view(out.view, out.locals);
    } catch (err) {
      sails.log.error(err);
      return res.status(500).send('Something went wrong on the example server. See its console for details.');
    }
  };
}

module.exports = actions;
