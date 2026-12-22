'use strict';
// Meet Hour example: Node.js + Express. Server-rendered pages with the shared UI kit, a webhook receiver,
// and the /api backend the browser examples use.
require('dotenv').config({ quiet: true });

const path = require('node:path');
const express = require('express');
const multer = require('multer');
const pages = require('./lib/pages');
const render = require('./lib/render');
const webhooks = require('./lib/webhooks');
const apiProxy = require('./lib/api-proxy');

const app = express();
app.disable('x-powered-by');
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.set('trust proxy', 'loopback');

// The webhook needs the raw bytes for the signature check, so it is registered before any body parser.
app.post('/webhooks/meethour', express.raw({ type: () => true, limit: '1mb' }), (req, res) => {
  const { status, entry } = webhooks.receive(req.body, req.headers);
  res.status(status).json({ received: status === 200, signature: entry.signature });
});

app.use('/api', apiProxy.router());
app.use('/assets', express.static(path.join(__dirname, 'public', 'assets'), { maxAge: '1h' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
// Multipart forms (the webinar banner upload). Files stay in memory and go to the SDK as File objects.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
app.use((req, res, next) => (req.is('multipart/form-data') ? upload.any()(req, res, next) : next()));

function filesOf(req) {
  const out = {};
  for (const f of req.files || []) out[f.fieldname] = { buffer: f.buffer, name: f.originalname, type: f.mimetype };
  return out;
}

function adapt(handlerName) {
  return async (req, res, next) => {
    try {
      const out = await render.run(handlerName, {
        method: req.method,
        query: req.query,
        body: req.body || {},
        files: filesOf(req),
        origin: `${req.protocol}://${req.get('host')}`
      }, 'Node.js');
      if (out.redirect) return res.redirect(303, out.redirect);
      if (out.download) return res.attachment(out.download.filename).type(out.download.type).send(out.download.body);
      return res.render(out.view, out.locals);
    } catch (err) {
      return next(err);
    }
  };
}

for (const [method, route, handler] of pages.ROUTES) {
  app[method.toLowerCase()](route, adapt(handler));
}

app.use((req, res) => res.status(404).type('text').send('Not found'));

// Never show a stack trace in the page; log it on the server.
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.error(err);
  res.status(500).type('text').send('Something went wrong on the example server. See its console for details.');
});

const port = Number(process.env.PORT) || 3000;
if (require.main === module) {
  app.listen(port, () => {
    console.log(`Meet Hour Node.js example on http://localhost:${port} (Node ${process.versions.node})`);
  });
}

module.exports = app;
