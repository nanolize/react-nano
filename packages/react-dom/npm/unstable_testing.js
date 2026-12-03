'use strict';

// DevTools takes the thrown message in this function's source for a sign of missing dead
// code elimination: write it nowhere else in here.
function checkDCE() {
  /* global __REACT_DEVTOOLS_GLOBAL_HOOK__ */
  var hook = typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ === 'undefined' ? null : __REACT_DEVTOOLS_GLOBAL_HOOK__;
  if (!hook || typeof hook.checkDCE !== 'function') {
    return;
  }
  if (process.env.NODE_ENV !== 'production') {
    throw new Error('^_^');
  }
  try {
    hook.checkDCE(checkDCE);
  } catch (err) {
    console.error(err);
  }
}

if (process.env.NODE_ENV === 'production') {
  checkDCE();
  module.exports = require('./cjs/react-dom-unstable_testing.production.js');
} else {
  module.exports = require('./cjs/react-dom-unstable_testing.development.js');
}
