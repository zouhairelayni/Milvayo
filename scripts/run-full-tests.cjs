// /scripts/run-full-tests.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path');
const Q=require('./qa-runner-common.cjs');
async function main(){
 const {options,values}=Q.args(process.argv.slice(2));
 if(options.has('--help')){console.log('mtest.sh [--skip-cloud | --spark-only | --legacy-only]');return;}
 if(Object.keys(values).some(k=>k!=='--root')||[...options].some(x=>!['--skip-cloud','--spark-only','--legacy-only','--spark-child'].includes(x))||options.size>1)throw Error('Invalid functional runner arguments');
 const inventory=Q.discover(),spark=inventory.filter(p=>/^spark-.*\.emulator\.test\.cjs$/.test(path.basename(p)));
 if(options.has('--spark-child')){
  if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8189'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9198'||!spark.length)throw Error('Dedicated Spark emulators required');
  const r=require('node:child_process').spawnSync(process.execPath,['--test','--test-concurrency=1',...spark],{cwd:Q.root,stdio:'inherit',env:{...Q.safeEnv(),MILVAYO_SPARK_EMULATORS:'1',FIRESTORE_EMULATOR_HOST:'127.0.0.1:8189',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9198',GCLOUD_PROJECT:'demo-milvayo-spark'}});
  process.exitCode=r.status??1;return;
 }
 const e=Q.evidence('functional'),results=[];
 const onlySpark=options.has('--spark-only'),onlyLegacy=options.has('--legacy-only'),skipCloud=options.has('--skip-cloud');
 fs.writeFileSync(path.join(e.out,'inventory.json'),JSON.stringify({all:inventory,sparkEmulator:spark,legacyCloud:inventory.filter(p=>p.startsWith('tests/cloud/')&&!spark.includes(p))},null,2));
 function add(label,cmd,argv,env){const r=Q.run(e.out,label,cmd,argv,env);const count=r.counts;const clean=count.fail===0&&count.cancelled===0&&count.todo===0;
  const exercised=label!=='spark-emulator-tests'||(count.pass>=8&&count.skipped===0&&count.pass===count.tests);
  r.status=r.code===0&&count.pass>0&&clean&&exercised?'PASS':'FAIL';if(r.code===0&&!(r.counts.tests>0))r.reason='No test count reported';results.push(r);}
 function blocked(label,reason){results.push({label,status:'BLOCKED',reason});}
 if(!onlySpark&&!onlyLegacy)add('app-tests','npm',['test']);
 else results.push({label:'app-tests',status:'SKIPPED',reason:'Explicit suite selection'});
 for(const kind of ['legacy','spark']){
  const label=kind+'-emulator-tests';
  if(skipCloud||(onlySpark&&kind==='legacy')||(onlyLegacy&&kind==='spark')){results.push({label,status:'SKIPPED',reason:'Explicit suite selection'});continue;}
  const reason=await Q.emulatorBlock(kind);
  if(reason){blocked(label,reason);continue;}
  if(kind==='legacy')add(label,'npm',['run','test:cloud']);
  else if(!spark.length)blocked(label,'No Spark emulator tests discovered');
  else add(label,'firebase',['emulators:exec','--config','firebase.spark.json','--project','demo-milvayo-spark','--only','auth,firestore','--non-interactive','node scripts/run-full-tests.cjs --spark-child']);
 }
 const status=results.some(r=>r.status==='FAIL')?'FAIL':results.some(r=>r.status==='BLOCKED')?'BLOCKED':'PASS';
 const report={status,version:JSON.parse(fs.readFileSync(path.join(Q.root,'package.json'),'utf8')).version,scope:options.size?[...options][0]:'full',sourceFingerprint:Q.fingerprint(e.out),node:process.version,results};
 fs.writeFileSync(path.join(e.out,'report.json'),JSON.stringify(report,null,2));
 const md=['# Milvayo functional test evidence','', 'Result: '+status,'Scope: '+report.scope,'Package version: '+report.version,'Node: '+report.node,'Fingerprint: '+report.sourceFingerprint,'','Counts are per suite; legacy suite repeats some app tests. No aggregate double counting.',''];
 for(const r of results){md.push('## '+r.label,r.status+(r.reason?' — '+r.reason:''),r.counts?JSON.stringify(r.counts):'',r.log?'Log: '+r.log:'','');for(const f of r.failedNames||[])md.push('- '+f);}
 md.push('## Manual acceptance (not covered by automated tests)','- Two-device Settings > Sync > Diagnostics and Compare with cloud.','- Capture the sync banner and time for any abnormal behavior.','- Review the applicable device QA checklist.','');
 fs.writeFileSync(path.join(e.out,'EVIDENCE.md'),md.join('\n')+'\n');
 console.log(md.join('\n'));const zipped=Q.zipEvidence(e);
 process.exitCode=status==='PASS'&&zipped?0:status==='BLOCKED'?2:1;
}
main().catch(e=>{console.error(e.message);process.exitCode=2;});
