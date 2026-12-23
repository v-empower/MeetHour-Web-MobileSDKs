'use strict';
// HTTP middleware. Two changes from a default Sails app:
//  - /assets/* is served from ./assets (no Grunt pipeline needed);
//  - the webhook route keeps its raw body for the signature check, every other route uses Skipper.
const path = require('node:path');
const serveStatic = require('serve-static');
const skipper = require('skipper');

const assets = serveStatic(path.join(__dirname, '..', 'assets'), { maxAge: '1h' });
const parse = skipper({ strict: true });

module.exports.port = Number(process.env.PORT) || 1337;

module.exports.http = {
  middleware: {
    order: ['assets', 'cookieParser', 'bodyParser', 'compress', 'poweredBy', 'router', 'favicon'],

    poweredBy: false,

    assets(req, res, next) {
      if (!req.url.startsWith('/assets/')) return next();
      req.url = req.url.slice('/assets'.length);
      return assets(req, res, () => {
        req.url = `/assets${req.url}`;
        next();
      });
    },

    bodyParser(req, res, next) {
      if (req.method === 'POST' && req.url.split('?')[0] === '/webhooks/meethour') {
        const chunks = [];
        req.on('data', c => chunks.push(c));
        req.on('end', () => {
          req.rawBody = Buffer.concat(chunks);
          next();
        });
        req.on('error', next);
        return undefined;
      }
      return parse(req, res, next);
    }
  }
};
