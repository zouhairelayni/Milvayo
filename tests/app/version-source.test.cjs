// /tests/app/version-source.test.cjs
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const root = path.join(__dirname, '..', '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const { stamp } = require('../../scripts/stamp-sw.cjs');

test('the app version is read from app.json, not typed into diagnostics', () => {
  const src = read('src/diagnostics/monitor.js');
  assert.match(src, /app\.expo\.version/);
  assert.doesNotMatch(src, /VERSION = '\d/);
});
test('service worker cache name gets the app.json version at build time', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sw-'));
  try {
  fs.copyFileSync(path.join(root, 'public/service-worker.js'), path.join(dir, 'service-worker.js'));
  const version = JSON.parse(read('app.json')).expo.version;
  assert.equal(stamp(dir), version);
  const out = fs.readFileSync(path.join(dir, 'service-worker.js'), 'utf8');
  assert.match(out, new RegExp(`milvayo-assets-${version.replace(/\./g, '\\.')}'`));
  assert.doesNotMatch(out, /__APP_VERSION__/);
  assert.throws(() => stamp(dir), /placeholder/); // stamping twice is refused, not silently wrong
  assert.match(read('package.json'), /expo export[^"]*&& node scripts\/stamp-sw\.cjs dist/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('a replacement service worker fetches fresh HTML before activating the authenticated shell',async()=>{
 const handlers={};
 let installed,requests,activated=false;
 const self={addEventListener(name,fn){handlers[name]=fn;},skipWaiting(){activated=true;}};
 const caches={async open(){return {async addAll(entries){requests=entries;}};}};
 class LocalRequest extends Request {
  constructor(url,options){super(new URL(url,'https://milvayo.web.app'),options);}
 }
 require('node:vm').runInNewContext(read('public/service-worker.js'),{self,caches,Request:LocalRequest});
 handlers.install({waitUntil(promise){installed=promise;}});
 await installed;
 assert.equal(requests[0].url,'https://milvayo.web.app/');
 assert.equal(requests[0].cache,'reload');
 assert.equal(activated,true);
});
