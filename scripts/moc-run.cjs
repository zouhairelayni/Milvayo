// /scripts/moc-run.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path');
const Q=require('./qa-runner-common.cjs'),S=require('./moc-scenarios.cjs');
const {estimate,QUOTA}=require('../src/cloud/spark/cost.cjs');
const {canvasOfflineScenarios,canvasEmulatorScenarios}=require('./moc-canvas.cjs');
const {governanceEmulatorScenarios,governanceOfflineScenarios}=require('./moc-governance.cjs');
function aggregate(rows){
 const groups=new Map();
 for(const r of rows){const k=r.mode+':'+r.name;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);}
 return [...groups].map(([key,rs])=>{
  const sorted=rs.map(r=>r.latencyMs).sort((a,b)=>a-b),q=p=>sorted[Math.max(0,Math.ceil(p*sorted.length)-1)];
  const metrics=Object.fromEntries(S.fields.map(f=>[f,rs.some(r=>r[f]==null)?null:Math.max(...rs.map(r=>r[f]))]));
  return {key,samples:rs.length,max:metrics,latencyMs:{median:q(.5),p95:q(.95),p99:q(.99)}};
 });
}
function compare(summary,baseline){
 const failures=[],observed=new Map(summary.map(x=>[x.key,x]));
 if(baseline.version!==1||!baseline.budgets||typeof baseline.budgets!=='object')throw Error('Invalid baseline');
 for(const [key,budget] of Object.entries(baseline.budgets)){
  const r=observed.get(key);if(!r){if(key.startsWith('emulator:')&&!summary.some(x=>x.key.startsWith('emulator:')))continue;failures.push(key+' missing');continue;}
  for(const [metric,limit] of Object.entries(budget)){
   if(!S.fields.includes(metric)||!Number.isFinite(limit)||limit<0)throw Error('Invalid budget '+key+' '+metric);
   if(r.max[metric]===null||!Number.isFinite(r.max[metric])||r.max[metric]>limit)failures.push(key+' '+metric+' = '+r.max[metric]+' exceeds '+limit);
  }
 }
 for(const r of summary)if(!Object.hasOwn(baseline.budgets,r.key))failures.push('Missing baseline: '+r.key);
 return failures;
}
async function emulatorRows(samples){
 // The Firebase CLI supplies both endpoint variables. Never run against an existing or remote project.
 if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8189'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9198')throw Error('Dedicated Spark emulator endpoints required');
 const {initializeTestEnvironment}=require('@firebase/rules-unit-testing');
 const sdk=require('firebase/firestore');
 const {enableCompactDemoRules}=require('./compact-demo-rules.cjs');
 const env=await initializeTestEnvironment({projectId:'demo-milvayo-spark',firestore:{host:'127.0.0.1',port:8189,rules:enableCompactDemoRules(fs.readFileSync(path.join(Q.root,'spark.firestore.rules'),'utf8'))}});
 try{
  const db=env.authenticatedContext('moc-owner',{email_verified:true}).firestore();
  const taskRows=await S.scenarios({db,sdk},samples,'emulator');
  const { sharedScreenScenarios } = require('./moc-shared-screens.cjs');
  const { publicationScenarios } = require('./moc-publication.cjs');
  return [...taskRows,...await S.invitationScenarios(env,sdk,samples),...await sharedScreenScenarios(env,sdk,samples),...await publicationScenarios(env,sdk,samples),...await S.lifecycleScenarios(env,sdk,samples),...await canvasEmulatorScenarios(env,sdk,samples),...await governanceEmulatorScenarios(env,sdk,samples)];
 }
 finally{await env.cleanup();}
}
async function main(){
 const {options,values}=Q.args(process.argv.slice(2));
 if(options.has('--help')){console.log('moctest.sh [--emulator] [--samples N] [--baseline PATH]');return;}
 if([...options].some(x=>!['--emulator','--emulator-child'].includes(x))||options.size>1)throw Error('Invalid cost runner arguments');
 const samples=Number(values['--samples']??10);
 if(!Number.isInteger(samples)||samples<1||samples>100)throw Error('Samples must be 1–100');
 if(options.has('--emulator-child')){
  const rows=await emulatorRows(samples);
  // Cleanup already ran. Flush evidence before exiting the isolated child,
  // since the transport can otherwise keep idle network handles open.
  process.stdout.write('MOC_ROWS '+JSON.stringify(rows)+'\n',error=>process.exit(error?1:0));
  return;
 }
 const e=Q.evidence('operation-cost');
 let rows=[],blocked=null,errors=[];
 try{rows=[...await S.scenarios(S.offlineSdk(),samples,'offline-sdk-double'),...await S.authScenarios(samples),...await require('./moc-gateway.cjs').gatewayScenarios(samples),...await canvasOfflineScenarios(samples),...await governanceOfflineScenarios(samples)];}catch(err){errors.push('Offline measurement failed: '+err.message);}
 if(options.has('--emulator')){
  blocked=await Q.emulatorBlock('spark');
  if(!blocked){
   const r=Q.run(e.out,'spark-emulator-cost','firebase',['emulators:exec','--config','firebase.spark.json','--project','demo-milvayo-spark','--only','auth,firestore','--non-interactive','node scripts/moc-run.cjs --emulator-child --samples '+samples]);
   const log=fs.readFileSync(path.join(e.out,r.log),'utf8'),line=log.split('\n').find(l=>l.startsWith('MOC_ROWS '));
   if(r.code!==0||!line)errors.push('Spark emulator cost instrumentation failed; inspect log');
   else rows.push(...JSON.parse(line.slice(9)));
  }
 }
 const summary=aggregate(rows),baselinePath=values['--baseline']?path.resolve(values['--baseline']):path.join(__dirname,'moc-baseline.json');
 try{
  const baseline=JSON.parse(fs.readFileSync(baselinePath,'utf8'));
  baseline.budgets={...require('./moc-gateway.cjs').budgets,...baseline.budgets};
  errors.push(...compare(summary,baseline));
 }catch(err){errors.push('Baseline: '+err.message);}
 const workloads=[100,1000,100000].map(users=>({users,assumptions:{opensPerUser:1,docsPerOpen:5,editsPerUser:2,watchersPerEdit:1,averageDocBytes:512},estimate:estimate({users,opensPerUser:1,docsPerOpen:5,editsPerUser:2,watchersPerEdit:1,averageDocBytes:512})}));
 const status=errors.length?'FAIL':blocked?'BLOCKED':'PASS';
 const report={status,sourceFingerprint:Q.fingerprint(e.out),samples,emulator:options.has('--emulator')?(blocked||'requested; inspect results'):'not requested',errors,summary,workloads,quotaModel:QUOTA,unsupported:['Unrestricted shared Canvas and governance profiles','Full project synchronization','Native Google device acceptance'],limitations:['SDK-level counts, not invoiced Firestore operations','JSON payload bytes, not wire bandwidth; excludes protocol/auth overhead','Offline latency is local execution only; emulator latency is not production','Auth API call counts are mock-based; Auth network bytes unavailable','Listener callback payloads are not billable reads; Security Rules/index reads estimated only','Shared-screen scenarios drive the session API, with emulator network toggles and a simulated account transition. Browser and native rendering, real provider flows and wire reconnect counts are outside these measurements','Default baseline is a candidate budget, not owner-accepted production baseline']};
 fs.writeFileSync(path.join(e.out,'report.json'),JSON.stringify(report,null,2));fs.writeFileSync(path.join(e.out,'samples.json'),JSON.stringify(rows,null,2));
 const md=['# Milvayo operation-cost report','', 'Result: '+status,'Requested samples for standard scenarios: '+samples,'Emulator: '+report.emulator,'','| Scenario | Reads | Writes | Deletes | Retries | Listener start/stop/peak (max) | JSON up/down bytes (max) | p95 ms |','|---|---:|---:|---:|---:|---:|---:|---:|',...summary.map(r=>'| '+r.key+' | '+r.max.reads+' | '+r.max.writes+' | '+r.max.deletes+' | '+r.max.retries+' | '+r.max.listenerStarts+'/'+r.max.listenerStops+'/'+r.max.peakListeners+' | '+r.max.uploadPayloadBytes+'/'+r.max.downloadPayloadBytes+' | '+r.latencyMs.p95.toFixed(3)+' |'),'','## Regression findings',...(errors.length?errors:['None against the supplied candidate budget']),'','## Limitations',...report.limitations.map(s=>'- '+s),'','Unsupported: '+report.unsupported.join(', '),'','## Scenario estimates (not measured)',...workloads.map(w=>JSON.stringify(w))];
 fs.writeFileSync(path.join(e.out,'EVIDENCE.md'),md.join('\n')+'\n');console.log(md.join('\n'));
 const zipped=Q.zipEvidence(e);process.exitCode=status==='PASS'&&zipped?0:status==='BLOCKED'?2:1;
}
if(require.main===module)main().catch(error=>{
 if(process.argv.includes('--emulator-child')){
  process.stderr.write((error.stack||error.message)+'\n',()=>process.exit(2));
 }else{
  console.error(error.message);
  process.exitCode=2;
 }
});
module.exports={aggregate,compare};
