'use strict';
// Webhook receiver: config/http.js keeps the raw body on req.rawBody for the signature check.
const webhooks = require('../lib/webhooks');

module.exports = {
  receive(req, res) {
    const { status, entry } = webhooks.receive(req.rawBody || Buffer.alloc(0), req.headers);
    return res.status(status).json({ received: status === 200, signature: entry.signature });
  }
};
