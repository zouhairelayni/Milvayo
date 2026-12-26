// /tests/cloud/spark-app-check.test.cjs
'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { randomUUID } = require('node:crypto');
const { webAppCheckConfig, androidAppCheckConfig, exchangeWebDebugToken } = require('../../src/cloud/auth/appCheckConfig.cjs');

test('Web App Check never reads a debug token in a production build or on a non-loopback host', () => {
  let reads = 0;
  const token = randomUUID();
  const config = { mode:'debug', development:true, hostname:'localhost', readDebugToken:()=>{reads++;return token;} };
  assert.equal(webAppCheckConfig({...config,development:false}), null);
  assert.equal(webAppCheckConfig({...config,hostname:'milvayo.web.app'}), null);
  assert.deepEqual(webAppCheckConfig({...config,mode:'recaptcha-v3',siteKey:' site-key '}),{mode:'recaptcha-v3',siteKey:'site-key'});
  assert.equal(reads, 0);
  assert.deepEqual(webAppCheckConfig(config), { mode:'debug', token });
  assert.equal(reads, 1);
  assert.equal(webAppCheckConfig({...config,readDebugToken:()=>true}), null);
});

test('Android permits only an explicitly configured Milvayo app and limits debug mode to development', () => {
  const config = {mode:'debug',development:true,options:{projectId:'milvayo'},appId:'1:743625866918:android:abc',apiKey:'public'};
  assert.equal(androidAppCheckConfig(config).mode, 'debug');
  assert.equal(androidAppCheckConfig({...config,development:false}), null);
  assert.equal(androidAppCheckConfig({...config,appId:'1:5:android:abc'}), null);
  assert.equal(androidAppCheckConfig({...config,options:{projectId:'demo-milvayo-spark'}}), null);
  assert.equal(androidAppCheckConfig({...config,mode:'play-integrity',development:false}).mode,'play-integrity');
});

test('Web debug exchange uses a fixed HTTPS endpoint, no redirects and generic failures', async () => {
  const config = {projectId:'milvayo',appId:'1:743625866918:web:abc',apiKey:'public'};
  const secret = randomUUID();
  const result=await exchangeWebDebugToken(config,secret,async (url,request)=>{
    assert.equal(new URL(url).origin,'https://firebaseappcheck.googleapis.com');
    assert.equal(request.redirect,'error');
    assert.equal(JSON.parse(request.body).debugToken,secret);
    assert.ok(!url.includes(secret));
    return {ok:true,json:async()=>({token:'fixture',ttl:'1800s'})};
  });
  assert.equal(result.token,'fixture');
  assert.ok(result.expireTimeMillis>Date.now());
  await assert.rejects(exchangeWebDebugToken(config,secret,async()=>{throw Error(secret);}),error=>
    error.message==='App Check debug token exchange did not finish' && !error.cause);
});
