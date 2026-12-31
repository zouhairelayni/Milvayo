// /scripts/moc-scenarios.cjs
'use strict';
const assert=require('node:assert/strict'),{performance}=require('node:perf_hooks');
const {createSparkPilot}=require('../src/cloud/spark/transport.cjs');
const M=require('../src/cloud/spark/model.cjs');
const {openOutbox}=require('../src/cloud/spark/outbox.cjs');
const {capturedEpochs,matchesEpochs,referenceState,projectProjection}=require('../src/cloud/spark/lifecycle.cjs');
const {createAccountController}=require('../src/cloud/auth/controller.cjs');
const bytes=v=>v==null?0:Buffer.byteLength(JSON.stringify(v));
const fields=['reads','writeAttempts','writes','deletes','transactionAttempts','retries','listenerStarts','listenerStops','peakListeners','listenerEvents','listenerDocs','listenerChanges','uploadPayloadBytes','downloadPayloadBytes','authCalls','queryRequests','queryResultDocs','emptyQueries','deniedRequests','rootPayloadBytes'];
const blank=()=>Object.fromEntries(fields.map(k=>[k,0]));
function meter(sdk,{recordWrite}={}){
 let counters=blank(), activeListeners=0;
 async function request(run){
  try{return await run();}
  catch(error){if(error.code==='permission-denied')counters.deniedRequests++;throw error;}
 }
 function rootBytes(data){
  if([2,3].includes(data?.protocol)&&data.ownerUid) {
   counters.rootPayloadBytes=Math.max(counters.rootPayloadBytes,bytes(data));
  }
 }
 // Fail closed if the pilot starts using an unmetered SDK operation.
 const proxy=Object.fromEntries(['doc','collection','documentId','orderBy','limit','query','serverTimestamp','Timestamp','arrayUnion','increment','startAt','startAfter','endAt','where'].map(k=>[k,sdk[k]]));
 const upload=v=>{counters.uploadPayloadBytes+=bytes(v);rootBytes(v);};
 const read=s=>{counters.reads++;if(s.exists()){const data=s.data();counters.downloadPayloadBytes+=bytes(data);rootBytes(data);}return s;};
 proxy.getDocFromServer=async ref=>read(await request(()=>sdk.getDocFromServer(ref)));
 proxy.getDocsFromServer=async query=>{
  counters.queryRequests++;
  const result=await request(()=>sdk.getDocsFromServer(query));
  counters.queryResultDocs+=result.docs.length;
  if(!result.docs.length)counters.emptyQueries++;
  for(const doc of result.docs)read(doc);
  return result;
 };
 proxy.setDoc=async(ref,data)=>{recordWrite?.(ref);counters.writeAttempts++;upload(data);await request(()=>sdk.setDoc(ref,data));counters.writes++;};
 proxy.runTransaction=async(db,fn,options)=>{
  let attempts=0,lastWrites=0,lastDeletes=0;
  const result=await request(()=>sdk.runTransaction(db,async tx=>{
   counters.transactionAttempts++;if(attempts++)counters.retries++;
   lastWrites=0;lastDeletes=0;
   const wrap={get:async ref=>read(await tx.get(ref)),
    set(ref,data){recordWrite?.(ref);counters.writeAttempts++;lastWrites++;upload(data);return tx.set(ref,data);},
    update(ref,data){recordWrite?.(ref);counters.writeAttempts++;lastWrites++;upload(data);return tx.update(ref,data);},
    delete(ref){recordWrite?.(ref);lastDeletes++;return tx.delete(ref);}};
   return fn(wrap);
  },options));
  counters.writes+=lastWrites;counters.deletes+=lastDeletes;
  return result;
 };
 proxy.onSnapshot=(q,opts,next,error)=>{
  counters.listenerStarts++;
  counters.peakListeners=Math.max(counters.peakListeners,++activeListeners);
  const stop=sdk.onSnapshot(q,opts,s=>{
   counters.listenerEvents++;counters.listenerDocs+=s.docs.length;
   const changes=s.docChanges();counters.listenerChanges+=changes.length;
   counters.downloadPayloadBytes+=bytes(s.docs.map(d=>d.data()));next(s);
  },error);
  return ()=>{
   activeListeners--;
   counters.listenerStops++;
   stop();
  };
 };
 return {sdk:proxy,reset(){counters=blank();counters.peakListeners=activeListeners;},snapshot(){return {...counters};}};
}
function offlineSdk(){
 const docs=new Map(),listeners=new Set();
 const snapshot=key=>({exists:()=>docs.has(key),data:()=>structuredClone(docs.get(key))});
 const rows=q=>[...docs.keys()].filter(k=>k.startsWith(q.prefix+'/')&&k.split('/').length===q.prefix.split('/').length+1).sort().slice(0,q.limit).map(snapshot);
 const publish=(changed)=>{for(const l of listeners){if(changed&&!changed.some(k=>k.startsWith(l.q.prefix+'/')))continue;const ds=rows(l.q);l.next({docs:ds,metadata:{fromCache:false,hasPendingWrites:false},docChanges:()=>changed?changed.filter(k=>k.startsWith(l.q.prefix+'/')).map(k=>({doc:snapshot(k)})):ds.map(doc=>({doc}))});}};
 let retry=false;
 const sdk={
  getDocFromServer:async key=>snapshot(key),
  doc:(_db,...parts)=>parts.join('/'),collection:(_db,...p)=>p.join('/'),documentId:()=> 'id',orderBy:v=>v,limit:v=>v,
  query:(prefix,_order,limit)=>({prefix,limit}),serverTimestamp:()=>({seconds:0,nanoseconds:0}),
  async setDoc(ref,data){docs.set(ref,structuredClone(data));publish([ref]);},
  async runTransaction(_db,fn){
   const count=retry?2:1;retry=false;let r;
   for(let i=0;i<count;i++){const staged=new Map();r=await fn({get:async key=>snapshot(key),set:(k,v)=>staged.set(k,v),update:(k,v)=>staged.set(k,{...docs.get(k),...v}),delete:k=>staged.set(k,null)});if(i===count-1){for(const [k,v] of staged){if(v===null)docs.delete(k);else docs.set(k,structuredClone(v));}if(staged.size)publish([...staged.keys()]);}}
   return r;
  },
  onSnapshot(q,_opts,next){const l={q,next};listeners.add(l);queueMicrotask(()=>{if(listeners.has(l)){const ds=rows(q);next({docs:ds,docChanges:()=>ds.map(doc=>({doc})),metadata:{fromCache:false,hasPendingWrites:false}});}});return ()=>listeners.delete(l); }
 };
 return {sdk,db:{app:{options:{projectId:'demo-milvayo-spark'}}},forceRetry(){retry=true;}};
}
function waitFor(subscribe,predicate){
 let stop,timer;
 return new Promise((resolve,reject)=>{
  timer=setTimeout(()=>reject(Error('Listener timed out')),15000);
  stop=subscribe(v=>{if(predicate(v))resolve(v);},reject);
 }).finally(()=>{clearTimeout(timer);stop?.();});
}
async function scenarios({sdk,db,forceRetry},samples,mode){
 const rows=[],m=meter(sdk),pid='demo-milvayo-spark',uid='moc-owner';
 const pilot=createSparkPilot({db,sdk:m.sdk,uid,projectId:pid});
 async function measure(name,fn){
  m.reset();const start=performance.now();const result=await fn();
  rows.push({name,mode,latencyMs:performance.now()-start,...m.snapshot()});return result;
 }
 for(let i=0;i<samples;i++){
  const p='moc-'+i,t='task',base=M.makeTask(p,t,uid,'Initial','Medium','create-1');
  await measure('project-create',()=>pilot.createProject(p,'Project'));
  await measure('member-grant',()=>pilot.grant(p,'moc-member','viewer'));
  await measure('member-grant-noop',()=>pilot.grant(p,'moc-member','viewer'));
  await measure('task-create',()=>pilot.createTask(p,t,'Initial','Medium','create-1'));
  await measure('task-create-duplicate',()=>pilot.createTask(p,t,'Initial','Medium','create-1'));
  const intent=M.makeIntent(base,uid,'edit-1',{title:'Renamed'});
  await measure('task-rename',()=>pilot.patch(intent));
  await measure('task-rename-duplicate',()=>pilot.patch(intent));
  const updated={...base,...M.planPatch(base,intent).data};
  if(forceRetry){
   const priority=M.makeIntent(updated,uid,'edit-2',{priority:'High'});
   forceRetry();await measure('task-retry-simulated',()=>pilot.patch(priority));
  }
  const listen=(cb,err)=>pilot.listenTasks(p,cb,err);
  await measure('task-listener-initial',()=>waitFor(listen,v=>!v.fromCache&&!v.hasPendingWrites&&v.rows.length===1));
  // Reopen instead of treating a reconnect as a billable network read.
  await measure('task-listener-reopen',()=>waitFor(listen,v=>!v.fromCache&&!v.hasPendingWrites&&v.rows.length===1));
  let stop,notify,fail;
  try{
   const initial=new Promise((resolve,reject)=>{
    fail=reject;notify=v=>{if(!v.fromCache&&!v.hasPendingWrites&&v.rows.length===1)resolve(v);};
    stop=listen(v=>notify(v),err=>fail(err));
   });
   let timer;const started=await Promise.race([initial,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Initial listener timed out')),15000);})]).finally(()=>clearTimeout(timer));
   const edit=M.makeIntent(started.rows[0],uid,'edit-listener',{title:'Listener update'});
   await measure('task-edit-with-listener',async()=>{
    let timer;const observed=new Promise((resolve,reject)=>{fail=reject;notify=v=>{if(!v.fromCache&&!v.hasPendingWrites&&v.rows[0]?.title==='Listener update')resolve();};timer=setTimeout(()=>reject(Error('Listener update timed out')),15000);});
    try{await Promise.all([pilot.patch(edit),observed]);}finally{clearTimeout(timer);}
   });
  }finally{stop?.();}
  await measure('local-intent-no-network',()=>{assert.ok(M.makeIntent(updated,uid,'edit-3',{title:'Local draft'}));});
  if (mode === 'offline-sdk-double') {
   const {resolveConfig}=require('../src/cloud/auth/config.cjs');
   await measure('c8-invalid-config-local',async()=>{
    const env={live:'true',projectId:'milvayo',appId:'1:743625866918:web:7cb9defb6c2a3106aa3e67',apiKey:'AIza'+'x'.repeat(35),authDomain:'milvayo.firebaseapp.com',invite:'https://milvayo.web.app/invite'};
    assert.throws(()=>resolveConfig({...env,host:'localhost'}));
    const app={options:resolveConfig(env).options},target=require('../src/cloud/spark/target.cjs').bindLive(app,env);
    const scope={projectId:'milvayo',uid,assertCurrent(){}};
    assert.throws(()=>createSparkPilot({...scope,db,sdk:m.sdk,target}));
    const hosted=createSparkPilot({...scope,db:{app},sdk:m.sdk,target});
    for(const namedId of [undefined,'','bad/id','__reserved__'])
     await assert.rejects(hosted.listProjects({namedId}),/Invalid document ID/);
    const api=require('../src/cloud/spark/publication.cjs').createPublication({db:{app},scope,sdk:m.sdk,target,enableCompact:true});
    await assert.rejects(api.prepareCompact({},'wrong'),/disabled/);
    assert.equal(resolveConfig({}),null);
    assert.throws(()=>resolveConfig({projectId:pid}));
    assert.throws(()=>resolveConfig({projectId:'milvayo',emulator:'true'}));
    assert.throws(()=>resolveConfig({projectId:pid,emulator:'true',host:'example.org'}));
    assert.ok(M.makeIntent(updated,uid,'guest-edit',{title:'Local'}));
   });
   const disk=new Map();
   let full=true;
   const open=()=>openOutbox({uid,projectId:p,transport:pilot,storage:{
    getItem:key=>disk.get(key),setItem(key,value){
     if(full) throw Error('Storage full');
     disk.set(key,value);
    }
   }});
   const pending=await open();
   await pilot.createTask(p,'quota','Original','Medium','quota-create');
   const draft=M.makeIntent(M.makeTask(p,'quota',uid,'Original','Medium','quota-create'),uid,'quota-edit',{title:'Recover'});
   const original=JSON.stringify(draft);
   await measure('c8-failed-persist-no-send',async()=>{
    await assert.rejects(pending.enqueue(draft),/Storage full/);
    assert.equal(JSON.stringify(draft),original);
    assert.equal((await pending.flushOne()).outcome,'empty');
   });
   full=false;
   await pending.enqueue(draft);
   const tx=sdk.runTransaction;
   sdk.runTransaction=(db,fn)=>tx(db,async transaction=>{
    await fn(transaction);
    throw Object.assign(Error('Quota'),{code:'resource-exhausted'});
   });
   m.reset();
   try {await assert.rejects(pending.flushOne(),{code:'resource-exhausted'});}
   finally {sdk.runTransaction=tx;}
   const firstAttempt=m.snapshot();
   assert.equal(firstAttempt.transactionAttempts,1);
   const saved=[...disk];
   const head=JSON.stringify(pending.snapshot()[0]);
   await pilot.createTask(p,'second','Waiting','Medium','create-second');
   const second=M.makeIntent(M.makeTask(p,'second',uid,'Waiting','Medium','create-second'),uid,'edit-second',{title:'Later'});
   const reopened=await measure('c8-quota-paused-no-loop',async()=>{
    const recovered=await open();
    assert.deepEqual([...disk],saved);
    await recovered.enqueue(second);
    for(let n=0;n<2;n++)assert.deepEqual(await recovered.flushOne(),{outcome:'paused'});
    await new Promise(resolve=>setImmediate(resolve));
    const queue=recovered.snapshot();
    assert.equal(queue[0].state,'attempted');
    assert.equal(JSON.stringify(queue[0]),head);
    assert.deepEqual(queue.slice(1),[{intent:second,state:'pending'}]);
    assert.deepEqual(JSON.parse(disk.get(saved[0][0])),queue);
    assert.deepEqual(m.snapshot(),blank());
    return recovered;
   });
   const sample=rows.at(-1);
   sample.firstAttempt=firstAttempt;
   m.reset();
   assert.equal((await reopened.flushOne({explicitRetry:true})).outcome,'write');
   sample.explicitRetry=m.snapshot();
   assert.equal(sample.explicitRetry.transactionAttempts,1);
   assert.equal((await pilot.getTask(p,'quota')).title,'Recover');
   assert.equal((await pilot.getTask(p,'second')).title,'Waiting');
   assert.deepEqual(reopened.snapshot(),[{intent:second,state:'pending'}]);
   m.reset();
   assert.equal((await reopened.flushOne()).outcome,'write');
   sample.nextPending=m.snapshot();
   assert.equal((await pilot.getTask(p,'second')).title,'Later');
   assert.equal(reopened.snapshot().length,0);
   disk.set(saved[0][0],'{broken');
   await measure('c8-corrupt-journal-no-send',async()=>{
    await assert.rejects(open());
    assert.equal(disk.get(saved[0][0]),'{broken');
   });
   const storage=new Map();
   const queue=await openOutbox({uid,projectId:p,transport:pilot,storage:{
    getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value),
   }});
   await measure('lifecycle-cached-enqueue', async()=>{
    const restored={...updated,revision:updated.revision+2,lifecycle:{state:'active',epoch:2}};
    const intent=M.makeIntent(restored,uid,'restored-draft',{title:'Offline draft'});
    await queue.enqueue(intent);
    assert.equal(queue.snapshot()[0].intent.taskEpoch,2);
   });
   await measure('lifecycle-local-reference-projection',()=>{
    const root={};
    const captured=capturedEpochs(root,updated);
    const archived={...updated,lifecycle:{state:'tombstoned',epoch:1}};
    const restored={...updated,lifecycle:{state:'active',epoch:2}};
    assert.equal(referenceState(new Map([[t,archived]]),t),'archived');
    assert.equal(matchesEpochs(root,restored,captured),false);
   });
   await measure('lifecycle-directory-open-metadata',()=>{
    const row={id:p,role:'owner',name:'Fixture',lifecycle:{state:'tombstoned',epoch:1,revision:2}};
    const projection=projectProjection(p,row);
    assert.equal(projection.lifecycle.epoch,1);
    assert.equal(projection.revision,2);
   });
   const {openTaskSync}=require('../src/cloud/spark/taskSync.cjs');
   const journal=await openTaskSync({
    controller:{captureVerifiedScope:()=>({uid,key:uid,projectId:pid,assertCurrent(){}}),subscribe:()=>()=>{}},
    db,sdk:m.sdk,storage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)},projectId:p,
   });
   try {
    const stale=M.makeIntent(updated,uid,'stale-draft',{title:'Original draft'});
    journal.observeProject({id:p,lifecycle:{state:'active',epoch:2}});
    await measure('lifecycle-stale-draft-review',async()=>{
     await journal.retainDraft([stale]);
     assert.deepEqual(journal.journal().at(-1),{intent:stale,state:'review',error:'stale-lifecycle'});
    });
   } finally {await journal.close();}
   const {makeProject}=require('../src/domain/model.cjs');
   const {migrationSourceFromWorkspace}=require('../src/cloud/spark/migrationStage.cjs');
   const {digest,verifyLifecycleBackup}=require('../src/cloud/spark/publicationModel.cjs');
   const backup=migrationSourceFromWorkspace({projects:[makeProject({
    id:p,importedAt:'2026-01-01',tasks:[{id:t,title:'Archive example'}],
   })]});
   const lifecycle={provenance:digest(backup.records),project:null,tasks:{[t]:{
    state:'tombstoned',epoch:1,revision:2,operationId:'archive',actorUid:uid,
    changedAt:{seconds:1767225600,nanoseconds:123456000},
   }}};
   const envelope={format:'milvayo.spark.lifecycle.v1',backup,lifecycle,checksum:digest({backup,lifecycle})};
   await measure('lifecycle-envelope-verify',()=>{
    assert.equal(verifyLifecycleBackup(envelope).lifecycle.tasks[t].epoch,1);
   });
  }
 }
 return rows;
}
async function authScenarios(samples){
 const rows=[];
 for(let i=0;i<samples;i++){
  const auth={currentUser:null};let cb,authCalls=0;
  const publish=u=>{auth.currentUser=u;cb(u);};
  const sdk={
   onIdTokenChanged(_a,fn){cb=fn;fn(null);return ()=>{};},
   async createUserWithEmailAndPassword(_a,email){authCalls++;const u={uid:'moc',email,emailVerified:false};publish(u);return {user:u};},
   async updateProfile(u,v){authCalls++;Object.assign(u,v);},
   async sendEmailVerification(){authCalls++;},
   async signOut(){authCalls++;publish(null);},
   // Cached claim inspection is separate from provider requests.
   async getIdTokenResult(user){return {claims:{sub:user.uid,aud:'demo-milvayo-spark',email_verified:user.emailVerified}};},
   async signInWithEmailAndPassword(_a,email){authCalls++;const u={uid:'moc',email,emailVerified:true};publish(u);return {user:u};},
   async sendPasswordResetEmail(){authCalls++;},async reload(u){authCalls++;u.emailVerified=true;},async getIdToken(){authCalls++;return 'synthetic';}
  };
  const c=createAccountController({auth,sdk,projectId:'demo-milvayo-spark',googleAvailable:false});
  const measure=async(name,fn)=>{authCalls=0;const start=performance.now();await fn();rows.push({name,mode:'offline-auth-sdk-double',...blank(),authCalls,latencyMs:performance.now()-start,uploadPayloadBytes:null,downloadPayloadBytes:null});};
  await measure('auth-signup',()=>c.signUp('moc@example.test','synthetic-password','Test'));
  await measure('auth-verify-refresh',()=>c.refreshVerification());
  await measure('auth-logout',()=>c.signOut());
  await measure('auth-login',()=>c.signIn('moc@example.test','synthetic-password'));
  await c.signOut();
  await measure('auth-password-reset',()=>c.resetPassword('moc@example.test'));c.close();
 }
 return rows;
}
async function invitationScenarios(env, sdk, samples) {
 const { makeTimeIntent } = require('../src/cloud/spark/taskTime.cjs');
 const { prepareInvitation } = require('../src/cloud/spark/invitations.cjs');
 const { makeCommentIntent, makeCommentRemoval } = require('../src/cloud/spark/taskNotes.cjs');
 const projectId = 'demo-milvayo-spark';
 const email = 'moc-recipient@example.test';
 const owner = 'moc-owner';
 const uid = 'moc-recipient';
 const actor = (user, token) => {
  const db = env.authenticatedContext(user, token).firestore();
  const measured = meter(sdk);
  return { db, measured, pilot: createSparkPilot({ db, sdk: measured.sdk, uid: user, projectId }) };
 };
 const issuer = actor(owner, { email_verified: true });
 const recipient = actor(uid, { email, email_verified: true });
 const rows = [];
 async function measure(actor, name, execute) {
  actor.measured.reset();
  const start = performance.now();
  await execute();
  rows.push({ name, mode: 'emulator', latencyMs: performance.now() - start, ...actor.measured.snapshot() });
 }
 for (let i = 0; i < samples; i++) {
  const p = 'moc-invite-' + i;
  await issuer.pilot.createProject(p, 'Invitations');
  await issuer.pilot.createTask(p, 'task', 'Review target', 'Medium', 'create-1');
  const root=sdk.doc(recipient.db,'sparkProjects',p);
  const target=sdk.doc(root,'tasks','foreign');
  let before;
  await env.withSecurityRulesDisabled(async ctx=>{
   before=(await sdk.getDocFromServer(sdk.doc(ctx.firestore(),root.path))).data();
  });
  const victim=recipient.measured.sdk;
  async function deny(name,action){
   await measure(recipient,name,()=>assert.rejects(action,{code:'permission-denied'}));
   assert.equal(rows.at(-1).deniedRequests,1);
  }
  await deny('c8-cross-tenant-get-denied',()=>victim.getDocFromServer(sdk.doc(root,'tasks','task')));
  rows.at(-1).attemptedGets=1;
  await deny('c8-cross-tenant-write-denied',()=>victim.setDoc(target,{...M.makeTask(p,'foreign',uid,'Draft','Medium','create-foreign'),updatedAt:sdk.serverTimestamp()}));
  await deny('c8-role-escalation-denied',()=>victim.setDoc(root,{...before,ownerUid:uid,roles:{[owner]:'viewer'},memberUids:[uid,owner],revision:before.revision+1}));
  await env.withSecurityRulesDisabled(async ctx=>{
   const admin=ctx.firestore();
   assert.deepEqual((await sdk.getDocFromServer(sdk.doc(admin,root.path))).data(),before);
   assert.equal((await sdk.getDocFromServer(sdk.doc(admin,target.path))).exists(),false);
  });
  const request = prepareInvitation(p, email, 'viewer');
  const cancel = prepareInvitation(p, email, 'viewer');
  await measure(issuer, 'invite-send', () => issuer.pilot.sendInvitation(request));
  await measure(issuer, 'invite-owner-page', () => issuer.pilot.listInvitations(p, {pageLimit:1}));
  await measure(recipient, 'invite-accept', () => recipient.pilot.acceptInvitation(p, request.invitationId));
  const named=require('../tests/helpers/named-directory.cjs').namedDirectory(recipient.db,victim,uid);
  await measure(recipient, 'project-directory-page', async()=>{
   const page=await (i%2?named({namedId:p}):recipient.pilot.listProjects({pageLimit:1}));
   assert.equal(page.rows.length,1);
   if(i%2)assert.equal(page.rows[0].id,p);
   assert.equal(recipient.measured.snapshot().queryRequests,1);
  });
  await measure(recipient, 'task-review-read', () => recipient.pilot.getTask(p, 'task'));
  await measure(recipient, 'invite-accept-duplicate', () => recipient.pilot.acceptInvitation(p, request.invitationId));
  await issuer.pilot.sendInvitation(cancel);
  await measure(issuer, 'invite-revoke', () => issuer.pilot.revokeInvitation(p, cancel.invitationId));
  const comment = makeCommentIntent(p, 'task', owner, 'comment-1', 'Demo comment');
  await measure(issuer, 'comment-create', () => issuer.pilot.addComment(comment));
  await measure(issuer, 'comment-create-duplicate', () => issuer.pilot.addComment(comment));
  await measure(recipient, 'comment-list-page', () => recipient.pilot.listComments(p, 'task', {pageLimit:1}));
  const remove = makeCommentRemoval(p, 'task', owner, 'remove-comment-1', 'comment-1');
  await measure(issuer, 'comment-remove', () => issuer.pilot.removeComment(remove));
  await measure(issuer, 'comment-remove-duplicate', () => issuer.pilot.removeComment(remove));
  const time = makeTimeIntent(p, 'task', owner, 'time-1', { day: 20100, hundredths: 125, note: 'Planning' });
  await measure(issuer, 'time-rate-update', () => issuer.pilot.setTimeRate(p, owner, 1250, 0));
  await measure(issuer, 'time-entry-create', () => issuer.pilot.addTime(time));
  await measure(issuer, 'time-entry-duplicate', () => issuer.pilot.addTime(time));
  await measure(recipient, 'time-entry-page', () => recipient.pilot.listTime(p, 'task', { pageLimit: 1 }));
  await measure(issuer, 'member-revoke', () => issuer.pilot.grant(p, uid, null));
 }
 return rows;
}
async function lifecycleScenarios(env, sdk, samples) {
 const rows=[], uid='moc-lifecycle-owner', projectId='demo-milvayo-spark';
 const db=env.authenticatedContext(uid,{email_verified:true}).firestore();
 const m=meter(sdk), pilot=createSparkPilot({db,sdk:m.sdk,uid,projectId});
 async function measure(name, fn) {
  m.reset();
  const start=performance.now();
  const result=await fn();
  rows.push({name,mode:'emulator',latencyMs:performance.now()-start,...m.snapshot()});
  return result;
 }
 for(const history of [1,64,1000]){
  const p='moc-lifecycle-'+history, taskId='task';
  await pilot.createProject(p,'Lifecycle costs');
  await pilot.createTask(p,taskId,'Task','Low','created');
  await env.withSecurityRulesDisabled(async context=>{
   const setup=context.firestore();
   for(let offset=0;offset<history;offset+=400){
    const batch=sdk.writeBatch(setup);
    for(let i=offset;i<Math.min(history,offset+400);i++){
     batch.set(sdk.doc(setup,'sparkProjects',p,'tasks',taskId,'notes','fixture-'+i),
      {id:'fixture-'+i,actorUid:uid,body:'History',removed:false,createdAt:sdk.serverTimestamp()});
    }
    await batch.commit();
   }
  });
  const taskIntent={projectId:p,taskId,actor:uid,projectEpoch:0};
  const rootIntent={projectId:p,actor:uid};
  for(let i=0;i<samples;i++){
   const tombstone={...taskIntent,kind:'tombstone',epoch:i*2,revision:i*2+1,mutationId:'archive-'+i};
   const restore={...taskIntent,kind:'restore',epoch:i*2+1,revision:i*2+2,mutationId:'restore-'+i};
   const deleted=await measure('lifecycle-task-archive-'+history,()=>pilot.transition(tombstone));
   assert.equal(deleted.outcome,'write');
   const restored=await measure('lifecycle-task-restore-'+history,()=>pilot.transition(restore));
   assert.equal(restored.outcome,'write');
   if(history!==1)continue;
   if(i===0){
    assert.equal((await measure('lifecycle-cold-project',()=>pilot.openProject(p))).role,'owner');
    const {openTaskSync}=require('../src/cloud/spark/taskSync.cjs');
    const files=new Map();
    const journal=await openTaskSync({
     controller:{captureVerifiedScope:()=>({uid,key:uid,projectId,assertCurrent(){}}),subscribe:()=>()=>{}},
     db,sdk:m.sdk,storage:{getItem:key=>files.get(key),setItem:(key,value)=>files.set(key,value)},projectId:p,
    });
    try{
     await journal.enqueue({kind:'comment-add',projectId:p,taskId,actor:uid,mutationId:'offline-stale',desired:{body:'Draft'}});
     journal.observeProject({lifecycle:{state:'active',epoch:2}});
     assert.equal((await measure('lifecycle-observed-stale',()=>journal.flushOne())).outcome,'review');
    }finally{await journal.close();}
   }
   assert.equal((await measure('lifecycle-exact-replay',()=>pilot.transition(restore))).outcome,'duplicate');
   await measure('lifecycle-obsolete-transition',()=>assert.rejects(pilot.transition(tombstone),{code:'conflict'}));
   await measure('lifecycle-stale-linked-create',()=>assert.rejects(pilot.addComment({
    kind:'comment-add',projectId:p,taskId,actor:uid,mutationId:'stale-'+i,desired:{body:'Stale'},
   }),{code:'permission-denied'}));
  }
  if(history===1){
   for(let i=0;i<samples;i++){
    const archive={...rootIntent,kind:'tombstone',epoch:i*2,revision:i*2+1,mutationId:'root-archive-'+i};
    const restore={...rootIntent,kind:'restore',epoch:i*2+1,revision:i*2+2,mutationId:'root-restore-'+i};
    assert.equal((await measure('lifecycle-root-archive',()=>pilot.transition(archive))).outcome,'write');
    assert.equal((await measure('lifecycle-root-restore',()=>pilot.transition(restore))).outcome,'write');
   }
   const contenders={...taskIntent,projectEpoch:samples*2,kind:'tombstone',epoch:samples*2,revision:samples*2+1};
   const race=await measure('lifecycle-contention',()=>Promise.allSettled([
    pilot.transition({...contenders,mutationId:'competing-first'}),
    pilot.transition({...contenders,mutationId:'competing-second'}),
   ]));
   assert.equal(race.filter(item=>item.status==='fulfilled').length,1);
   const archived=await measure('lifecycle-archived-comment-page',()=>pilot.listComments(p,taskId,{pageLimit:1}));
   assert.equal(archived.rows.length,1);
  }
 }
 return rows;
}
module.exports={fields,blank,bytes,meter,offlineSdk,scenarios,authScenarios,invitationScenarios,lifecycleScenarios};
