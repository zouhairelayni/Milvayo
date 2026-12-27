// /scripts/compact-demo-rules.cjs
'use strict';

function enableCompactDemoRules(rules) {
  if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8189' ||
      process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9198') {
    throw Error('Compact candidate requires the dedicated demo emulator endpoints');
  }
  const flag = 'function compactWritesEnabled() { return false; }';
  if (rules.split(flag).length !== 2) throw Error('Missing disabled compact Rules flag');
  return rules.replace(flag, 'function compactWritesEnabled() { return true; }');
}

module.exports = { enableCompactDemoRules };
