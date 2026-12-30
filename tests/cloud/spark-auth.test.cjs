// /tests/cloud/spark-auth.test.cjs
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {resolveConfig}=require('../../src/cloud/auth/config.cjs');
const {createAccountController,scopeKey}=require('../../src/cloud/auth/controller.cjs');
function fixture({user=null, failSend=false, failProfile=false, googleAvailable=true}={}){
 const auth={currentUser:user};let listener;const calls=[];
 const emit=u=>{auth.currentUser=u;listener?.(u);};
 const mk=(email,uid='a')=>({uid,email,emailVerified:false,displayName:''});
 const sdk={
  onIdTokenChanged(_a,fn){listener=fn;fn(auth.currentUser);return ()=>{listener=null;};},
  async createUserWithEmailAndPassword(_a,email){calls.push('signup');emit(mk(email));return {user:auth.currentUser};},
  async signInWithEmailAndPassword(_a,email){calls.push('signin');emit(mk(email,'b'));return {user:auth.currentUser};},
  async updateProfile(u,value){calls.push('profile');if(failProfile)throw Error('profile');Object.assign(u,value);},
  async sendEmailVerification(){calls.push('verify');if(failSend)throw Error('mail');},
  async reload(u){calls.push('reload');u.emailVerified=true;},
  async getIdToken(_u,force){assert.equal(force,true);calls.push('refresh');},
  async sendPasswordResetEmail(_a,email){calls.push('reset:'+email);},
  async signOut(){calls.push('signout');emit(null);}
 };
 const googleSignIn=async()=>{calls.push('google');emit({...mk('google@example.com','g'),emailVerified:true});return {user:auth.currentUser};};
 const controller=createAccountController({auth,sdk,googleAvailable,googleSignIn,projectId:'demo-milvayo-spark'});
 return {auth,sdk,controller,emit,calls};
}
test('missing config preserves guest mode; reject legacy/RIVNA projects and remote emulator hosts',()=>{
 assert.equal(resolveConfig({}),null);
 assert.throws(()=>resolveConfig({projectId:'rivnadev'}),/dedicated/);
 assert.throws(()=>resolveConfig({projectId:'demo-milvayo-083',emulator:'true'}),/dedicated/);
 assert.throws(()=>resolveConfig({projectId:'demo-milvayo-spark'}),/explicit/);
 assert.throws(()=>resolveConfig({projectId:'demo-milvayo-spark',emulator:'true',host:'example.com'}),/private/);
 assert.equal(resolveConfig({projectId:'demo-milvayo-spark',emulator:'true'}).emulatorUrl,'http://127.0.0.1:9198');
 const env={projectId:'milvayo-test',apiKey:'key',appId:'app',authDomain:'milvayo-test.firebaseapp.com'};
 assert.equal(resolveConfig(env).emulatorUrl,null);
 assert.throws(()=>resolveConfig({...env,host:'localhost'}),/dedicated/);
 assert.throws(()=>resolveConfig({...env,projectId:'demo-milvayo-spark',emulator:'true'}),/Mixed/);
 assert.throws(()=>resolveConfig({...env,authDomain:'wrong.firebaseapp.com'}),/domain/);
});
test('signup creates Auth profile and verification without Firestore or local workspace mutation',async()=>{
 const {controller:c,calls}=fixture();
 assert.equal(c.getState().status,'guest');
 assert.deepEqual(await c.signUp(' a@example.com ','password',' Ada '),{profileSaved:true,verificationSent:true});
 assert.deepEqual(calls,['signup','profile','verify']);
 assert.deepEqual(c.getState().account,{uid:'a',email:'a@example.com',displayName:'Ada',verified:false});
 assert.throws(()=>c.captureVerifiedScope(),/Verify/);
 await c.refreshVerification();
 assert.deepEqual(calls.slice(3),['reload','refresh']);
 assert.equal(c.getState().status,'verified');
 c.captureVerifiedScope().assertCurrent();
});
test('partial signup failure remains recoverable instead of creating another account',async()=>{
 const {controller:c}=fixture({failSend:true,failProfile:true});
 assert.deepEqual(await c.signUp('a@example.com','password','Ada'),{profileSaved:false,verificationSent:false});
 assert.equal(c.getState().status,'unverified');
 await assert.rejects(c.signUp('a@example.com','password','Ada'),/Sign out/);
 await assert.rejects(c.resendVerification(),/mail/);
 assert.equal(c.getState().busy,false);
});
test('reject weak credentials, serialize account operations, reset only from guest',async()=>{
 const {controller:c,calls}=fixture();
 await assert.rejects(c.signUp('a@example.com','short','A'),/8 characters/);
 await c.resetPassword(' a@example.com ');
 const first=c.signIn('a@example.com','password');
 await assert.rejects(c.google(),/not ready/);
 await first;
 await assert.rejects(c.resetPassword('a@example.com'),/Sign out/);
 assert.deepEqual(calls,['reset:a@example.com','signin']);
});
test('restored session is scoped, logout and same UID relogin invalidate previous handles',async()=>{
 const user={uid:'a',email:'a@example.com',emailVerified:true};
 const {controller:c,emit}=fixture({user});
 const a=c.captureVerifiedScope();a.assertCurrent();
 await c.signOut();assert.equal(c.getState().status,'guest');
 assert.throws(()=>a.assertCurrent(),/expired/);
 emit(user);assert.throws(()=>a.assertCurrent(),/expired/);
 const b=c.captureVerifiedScope();b.assertCurrent();
 emit({...user,uid:'b'});
 assert.throws(()=>b.assertCurrent(),/expired/);
 assert.notEqual(scopeKey('project-a','a'),scopeKey('project-b','a'));
 assert.notEqual(scopeKey('project-a','a'),scopeKey('project-a','b'));
});
test('Google uses real provider adapter contract; native fails explicitly rather than pretending success',async()=>{
 const {controller:c}=fixture();
 await c.google();assert.equal(c.getState().account.uid,'g');
 assert.equal(c.getState().status,'verified');
 const {controller:n}=fixture({googleAvailable:false});
 await assert.rejects(n.google(),/Web\/PWA/);
 assert.equal(n.getState().status,'guest');
});
test('verification response from old account cannot authorize new account',async()=>{
 const {controller:c,sdk,emit}=fixture({user:{uid:'a',email:'a@example.com',emailVerified:false}});
 sdk.reload=async u=>{u.emailVerified=true;emit({uid:'b',email:'b@example.com',emailVerified:false});};
 await assert.rejects(c.refreshVerification(),/Account changed/);
 assert.equal(c.getState().account.uid,'b');assert.equal(c.getState().status,'unverified');
});
test('signing in never loads cloud SDKs other than auth, and Spark rules require verified claim',()=>{
 const fs=require('node:fs');
 for(const path of ['src/cloud/auth/client.js','src/cloud/auth/controller.cjs','src/cloud/auth/persistence.native.js','src/cloud/auth/persistence.web.js']){
  const s=fs.readFileSync(path,'utf8');
  assert.doesNotMatch(s,/firebase\/(firestore|functions|storage|database)/);
 }
 assert.match(fs.readFileSync('spark.firestore.rules','utf8'),/request\.auth\.token\.email_verified == true/);
});

test('service failures redact SDK details and distinguish explicit retry from permission loss',()=>{
 const {syncNotice}=require('../../src/cloud/spark/outbox.cjs');
 for(const code of ['resource-exhausted','unavailable','deadline-exceeded','permission-denied','unknown']){
  const notice=syncNotice({code,message:'sensitive payload',name:'FirebaseError'});
  assert.doesNotMatch(notice,/sensitive/);
  if(code==='permission-denied')assert.match(notice,/Access denied/);
  else if(code!=='unknown')assert.match(notice,/Retry/);
 }
});

test('shared notices reject raw payloads and keep exact recovery guidance',()=>{
 const {syncNotice}=require('../../src/cloud/spark/outbox.cjs');
 const secret='private@example.invalid/token/synthetic';
 for(const error of [null,undefined,secret,Error(secret),{code:'other',message:secret},
   {get code(){throw Error(secret);}}, {message:{toString(){throw Error(secret);}}}]){
   assert.equal(syncNotice(error),'Sync failed. Review your queued changes.');
 }
 for(const code of ['conflict','needs-review','permission-denied','unavailable','deadline-exceeded','resource-exhausted','auth/account-changed','workspace-in-use']){
   const notice=syncNotice({name:'FirebaseError',message:secret,code});
   assert.ok(!notice.includes(secret));
   assert.match(notice,/Review your queued edit|permissions|Sync paused|Account changed|another tab/);
 }
 assert.equal(syncNotice(Error('Enter between 0.01 and 24 hours')),'Enter between 0.01 and 24 hours');
});
