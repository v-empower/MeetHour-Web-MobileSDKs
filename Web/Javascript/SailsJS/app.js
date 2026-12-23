'use strict';
// Meet Hour example: Sails.js. Start with `npm start` (or `node app.js`).
require('dotenv').config({ quiet: true });

process.chdir(__dirname);

const sails = require('sails');
const rc = require('sails/accessible/rc');

sails.lift(rc('sails'), err => {
  if (err) {
    console.error(err);
    process.exit(1);
  }
  console.log(`Meet Hour Sails.js example on http://localhost:${sails.config.port} (Node ${process.versions.node})`);
});
