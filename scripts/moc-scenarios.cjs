// /scripts/moc-scenarios.cjs
'use strict';
const assert=require('node:assert/strict'),{performance}=require('node:perf_hooks');
const {createSparkPilot}=require('../src/cloud/spark/transport.cjs');
const M=require('../src/cloud/spark/model.cjs');
const {createAccountController}=require('../src/cloud/auth/controller.cjs');
const bytes=v=>v==null?0:Buffer.byteLength(JSON.stringify(v));
const fields=['reads','writeAttempts','writes','deletes','transactionAttempts','retries','listenerStarts','listenerStops','peakListeners','listenerEvents','listenerDocs','listenerChanges','uploadPayloadBytes','downloadPayloadBytes','authCalls','queryRequests','queryResultDocs','emptyQueries','deniedRequests','rootPayloadBytes'];
const blank=()=>Object.fromEntries(fields.map(k=>[k,0]));
function meter(sdk){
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
 proxy.setDoc=async(ref,data)=>{counters.writeAttempts++;upload(data);await request(()=>sdk.setDoc(ref,data));counters.writes++;};
 proxy.runTransaction=async(db,fn)=>{
  let attempts=0,lastWrites=0,lastDeletes=0;
  const result=await request(()=>sdk.runTransaction(db,async tx=>{
   counters.transactionAttempts++;if(attempts++)counters.retries++;
   lastWrites=0;lastDeletes=0;
   const wrap={get:async ref=>read(await tx.get(ref)),
    set(ref,data){counters.writeAttempts++;lastWrites++;upload(data);return tx.set(ref,data);},
    update(ref,data){counters.writeAttempts++;lastWrites++;upload(data);return tx.update(ref,data);},
    delete(ref){lastDeletes++;return tx.delete(ref);}};
   return fn(wrap);
  }));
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
  return { measured, pilot: createSparkPilot({ db, sdk: measured.sdk, uid: user, projectId }) };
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
  const request = prepareInvitation(p, email, 'viewer');
  const cancel = prepareInvitation(p, email, 'viewer');
  await measure(issuer, 'invite-send', () => issuer.pilot.sendInvitation(request));
  await measure(issuer, 'invite-owner-page', () => issuer.pilot.listInvitations(p, {pageLimit:1}));
  await measure(recipient, 'invite-accept', () => recipient.pilot.acceptInvitation(p, request.invitationId));
  await measure(recipient, 'project-directory-page', () => recipient.pilot.listProjects({pageLimit:1}));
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
module.exports={fields,blank,bytes,meter,offlineSdk,scenarios,authScenarios,invitationScenarios};
