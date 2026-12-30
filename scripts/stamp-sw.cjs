// /scripts/stamp-sw.cjs
'use strict';
// Puts the app.json version into the built service worker's cache name. Usage: node scripts/stamp-sw.cjs dist
const fs = require('node:fs');
const path = require('node:path');

function stamp(dir, version = require('../app.json').expo.version) {
  const file = path.join(dir, 'service-worker.js');
  const text = fs.readFileSync(file, 'utf8');
  if (!text.includes('__APP_VERSION__')) throw new Error(`No __APP_VERSION__ placeholder in ${file}`);
  let worker = text.split('__APP_VERSION__').join(version);
  const index = path.join(dir, 'index.html');
  if (fs.existsSync(index)) {
    const html = fs.readFileSync(index, 'utf8');
    const bundles = [...html.matchAll(/src="(\/_expo\/static\/js\/web\/[^"]+\.js)"/g)].map(match => match[1]);
    if (!bundles.length) throw Error('Missing exported Web entry');
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
    const shell = ['/', '/manifest.json', ...bundles, ...manifest.icons.map(icon => icon.src)];
    const output = html.replace('</head>', '<link rel="manifest" href="/manifest.json"></head>')
      .replace('</body>', '<script>if ("serviceWorker" in navigator) navigator.serviceWorker.register("/service-worker.js")</script></body>');
    const hash = require('node:crypto').createHash('sha256').update(output);
    for (const asset of shell.slice(1)) hash.update(fs.readFileSync(path.join(dir, asset.split('?')[0])));
    worker = worker.replace("/* stamped shell */ ['/']", JSON.stringify(shell))
      .replace('__BUILD_ID__', hash.digest('hex'));
    fs.writeFileSync(index, output);
  }
  fs.writeFileSync(file, worker);
  return version;
}

if (require.main === module) console.log(`Service worker cache stamped with ${stamp(process.argv[2] || 'dist')}`);
module.exports = { stamp };
