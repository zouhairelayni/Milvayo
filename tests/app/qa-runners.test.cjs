// /tests/app/qa-runners.test.cjs
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const Q=require('../../scripts/qa-runner-common.cjs'),S=require('../../scripts/moc-scenarios.cjs'),{aggregate,compare}=require('../../scripts/moc-run.cjs');
test('functional inventory includes both Spark emulator suites and recursively discovers source tests',()=>{
 const files=Q.discover();assert.ok(files.includes('tests/cloud/spark-auth.emulator.test.cjs'));assert.ok(files.includes('tests/cloud/spark-pilot.emulator.test.cjs'));assert.ok(files.includes('tests/app/qa-runners.test.cjs'));assert.equal(new Set(files).size,files.length);
});
test('test summary parses TAP and Node spec results without inventing missing counts',()=>{
 assert.deepEqual(Q.counts('# tests 7\n# pass 3\n# fail 2\n# skipped 2\n'),{tests:7,pass:3,fail:2,skipped:2,cancelled:null,todo:null});
 assert.equal(Q.counts('ℹ tests 4\nℹ pass 4\n').pass,4);assert.equal(Q.counts('no result').tests,null);
});
test('runner environment strips live project, credentials and ambient emulator flags',()=>{
 const keys=['GCLOUD_PROJECT','GOOGLE_APPLICATION_CREDENTIALS','MILVAYO_SPARK_EMULATORS','FIRESTORE_EMULATOR_HOST'];
 const old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));try{for(const k of keys)process.env[k]='unsafe';const env=Q.safeEnv();for(const k of keys)assert.equal(env[k],undefined);}finally{for(const k of keys)if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];}
});
test('cost meter separates attempted operations, committed writes and retry callbacks',async()=>{
 const {sdk,db,forceRetry}=S.offlineSdk(),m=S.meter(sdk);
 forceRetry();
 await m.sdk.runTransaction(db,async tx=>{await tx.get('p');tx.set('p',{title:'Fixture'});});
 assert.equal(m.snapshot().reads,2);assert.equal(m.snapshot().writeAttempts,2);assert.equal(m.snapshot().writes,1);
 assert.equal(m.snapshot().retries,1);assert.ok(m.snapshot().uploadPayloadBytes>0);
 const summaries=aggregate([{name:'fixture',mode:'offline-sdk-double',latencyMs:1,...m.snapshot()}]);
 const budget={version:1,budgets:{'offline-sdk-double:fixture':{reads:2,writes:1}}};
 assert.deepEqual(compare(summaries,budget),[]);
 assert.ok(compare(summaries,{version:1,budgets:{'offline-sdk-double:fixture':{reads:1}}}).some(x=>x.includes('exceeds')));
 assert.ok(compare([],budget).some(x=>x.includes('missing')));
});
test('cost gate rejects unknown scenario and invalid metric budget',()=>{
 const summary=[{key:'offline-sdk-double:x',max:{reads:1}}];
 assert.ok(compare(summary,{version:1,budgets:{}}).length);
 assert.throws(()=>compare(summary,{version:1,budgets:{'offline-sdk-double:x':{unknown:1}}}),/Invalid budget/);
});
test('entry points have no archive extraction, global process kill or deployment',()=>{
 for(const name of ['mtest.sh','moctest.sh']){const s=fs.readFileSync(name,'utf8');assert.doesNotMatch(s,/\b(unzip|pkill|killall|deploy)\b/);assert.match(s,/exec node/);}
});
