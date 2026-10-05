'use strict';
// Demo script of the synthetic flow.
const fs = require('fs-extra');
module.exports = function run(path) {
  return fs.pathExistsSync(path);
};
