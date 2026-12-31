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
  async getIdTokenResult(user){return {claims:{email_verified:user.emailVerified,sub:user.uid,aud:'demo-milvayo-spark'}};},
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
 await Promise.resolve();
 const a=c.captureVerifiedScope();a.assertCurrent();
 await c.signOut();assert.equal(c.getState().status,'guest');
 assert.throws(()=>a.assertCurrent(),/expired/);
 emit(user);assert.throws(()=>a.assertCurrent(),/expired/);
 await Promise.resolve();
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

test('C10 hosted client stays lazy until root activation and binds only its own Firebase app',()=>{
 const entry=require.resolve('../../src/cloud/auth/client.js');
 const code=require('@babel/core').transformFileSync(entry,{configFile:false,babelrc:false,plugins:['@babel/plugin-transform-modules-commonjs']}).code;
 const calls=[],api={},local=require('node:module').createRequire(entry);
 const env=Object.fromEntries(Object.entries({
  FIREBASE_PROJECT_ID:'milvayo',FIREBASE_APP_ID:'1:743625866918:web:7cb9defb6c2a3106aa3e67',
  FIREBASE_AUTH_DOMAIN:'milvayo.firebaseapp.com',FIREBASE_API_KEY:'AIza'+'x'.repeat(35),
  SHARED_LIVE_TEST:'true',INVITE_URL:'https://milvayo.web.app/invite'
 }).map(([k,v])=>['EXPO_PUBLIC_MILVAYO_'+k,v]));
 const services={
  'firebase/app':{initializeApp(options){calls.push('app');return {options};}},
  'firebase/auth':{onIdTokenChanged(){calls.push('subscribe');return ()=>{};}},
  './persistence':{createAuth(){calls.push('auth');return {};}},
  './appCheck':{configureAppCheck(){calls.push('check');}}
 };
 new Function('require','exports','process',code)(name=>services[name]||local(name),api,{env});
 assert.equal(api.requiresAccount(),true);
 const profiles=[
  [{},false],
  [{FIREBASE_PROJECT_ID:'demo-milvayo-spark',AUTH_EMULATOR:'true'},false],
  [{SHARED_LIVE_TEST:'true',FIREBASE_PROJECT_ID:'demo-milvayo-spark',AUTH_EMULATOR:'true'},true],
  [{SHARED_LIVE_TEST:'true',AUTH_EMULATOR_HOST:'localhost'},true],
  [{FIREBASE_PROJECT_ID:'wrong'},true]
 ];
 for(const [settings,required] of profiles){
  const instance={};
  const profile=Object.fromEntries(Object.entries(settings).map(([key,v])=>['EXPO_PUBLIC_MILVAYO_'+key,v]));
  new Function('require','exports','process',code)(name=>services[name]||local(name),instance,{env:profile});
  assert.equal(instance.requiresAccount(),required);
  if(required)assert.equal(instance.activateAccount().controller,null);
 }
 let refreshed=0;
 const stop=api.getSparkAccount().subscribe(()=>refreshed++);
 assert.ok(api.sharedAvailable());assert.ok(api.getSparkAccount().inactive);
 assert.deepEqual(calls,[]);
 const {target}=api.activateAccount();stop();
 assert.equal(refreshed,1);
 assert.deepEqual(calls,['app','check','auth','subscribe']);
 const {allowed}=local('../spark/target.cjs');
 assert.ok(allowed({app:target.app},'milvayo',target));
 assert.ok(!allowed({app:{...target.app}},'milvayo',target));
 assert.ok(!allowed({app:target.app},'milvayo',{...target}));
 assert.notEqual(scopeKey('milvayo','same'),scopeKey('demo-milvayo-spark','same'));
});

test('verified account requires the current Firebase claim, subject and audience',async()=>{
 for(const change of [{email_verified:false},{sub:'other'},{aud:'milvayo'}]){
  const {controller,emit,sdk}=fixture();
  sdk.getIdTokenResult=async()=>({claims:{email_verified:true,sub:'a',aud:'demo-milvayo-spark',...change}});
  emit({uid:'a',emailVerified:true});
  await Promise.resolve();
  assert.throws(()=>controller.captureVerifiedScope(),/Verify/);
 }
});
test('disabled and expired users lose access without exposing SDK errors to subscribers',async()=>{
 for(const code of ['auth/user-disabled','auth/user-token-expired']){
  const {controller,sdk}=fixture({user:{uid:'x',emailVerified:true}});
  await Promise.resolve();
  const scope=controller.captureVerifiedScope();
  sdk.reload=async()=>{throw Object.assign(Error('private-marker'),{code});};
  await assert.rejects(controller.refreshVerification(),{code});
  assert.throws(scope.assertCurrent,/expired/);
  assert.equal(controller.getState().status,'guest');
  assert.ok(!JSON.stringify(controller.getState()).includes('private-marker'));
 }
});

function nativeAdapter(bridge,sdk){
 const {load}=require('../helpers/diagram-harness.cjs');
 return load('src/cloud/auth/persistence.native.js',{
  '@react-native-async-storage/async-storage':{},'firebase/auth':sdk,'react-native':{Platform:{OS:'android'}},
  expo:{requireOptionalNativeModule:name=>{assert.equal(name,'MilvayoGoogle');return bridge;}}
 });
}
test('Android Credential Manager adapter uses only bound Firebase Auth, rejects concurrent and stale callbacks and clears selection',async()=>{
 const env={live:'true',projectId:'milvayo',appId:'1:743625866918:web:7cb9defb6c2a3106aa3e67',authDomain:'milvayo.firebaseapp.com',
  apiKey:'AIza'+'x'.repeat(35),invite:'https://milvayo.web.app/invite'};
 const app={options:resolveConfig(env).options},target=require('../../src/cloud/spark/target.cjs').bindLive(app,env);
 const auth={app,currentUser:null};
 let notify,complete,exchange=0,clears=0;
 const sdk={
  onIdTokenChanged(a,fn){notify=user=>{a.currentUser=user;fn(user);};notify(null);return ()=>{};},
  GoogleAuthProvider:{credential(value){assert.equal(value,'temporary-fixture');return {providerId:'google.com'};}},
  async signInWithCredential(a,credential){
   assert.equal(a,auth);assert.equal(credential.providerId,'google.com');exchange++;
   notify({uid:'server-id',emailVerified:true});return {user:a.currentUser};
  },
  async getIdTokenResult(user){return {claims:{sub:user.uid,aud:'milvayo',email_verified:true}};},
  async signOut(){notify(null);}
 };
 const adapter=nativeAdapter({signIn(id){
  assert.equal(id,require('../../src/cloud/auth/config.cjs').googleWebClientId);
  assert.match(id,/^743625866918-[a-z0-9]+\.apps\.googleusercontent\.com$/);
  return new Promise(resolve=>{complete=resolve;});
 },async clear(){clears++;return true;}},sdk);
 assert.equal(nativeAdapter(null,sdk).googleAvailable,false);
 await assert.rejects(adapter.googleSignIn({app:{...app}},()=>{},target),{code:'auth/native-google-unavailable'});
 const c=createAccountController({auth,sdk,projectId:'milvayo',googleAvailable:adapter.googleAvailable,
  googleSignIn:(a,guard)=>adapter.googleSignIn(a,guard,target),clearGoogleState:adapter.clearGoogleState});
 for(const [status,code] of [['cancelled','auth/popup-closed-by-user'],['no-account','auth/google-no-account'],['invalid','auth/google-unavailable'],['unavailable','auth/google-unavailable']]){
  const promise=c.google();complete({status});await assert.rejects(promise,{code});
  assert.equal(exchange,0);
 }
 const request=c.google();await assert.rejects(c.google(),{code:'auth/account-busy'});
 complete({status:'ok',idToken:'temporary-fixture'});await request;
 const scope=c.captureVerifiedScope();assert.equal(scope.uid,'server-id');
 const linked=nativeAdapter({signIn:async()=>({status:'ok',idToken:'temporary-fixture'}),clear:async()=>true},{...sdk,linkWithCredential:async(user,cred)=>{assert.equal(user,auth.currentUser);assert.equal(cred.providerId,'google.com');return {user};}});
 assert.equal((await linked.googleSignIn(auth,scope.assertCurrent,target,auth.currentUser,true)).user,auth.currentUser);assert.equal(exchange,1);
 assert.ok(!JSON.stringify(c.getState()).includes('temporary-fixture'));
 const leaving=c.signOut();assert.throws(scope.assertCurrent);await leaving;assert.equal(clears,1);
 const stale=c.google();notify({uid:'replacement',emailVerified:true});
 complete({status:'ok',idToken:'temporary-fixture'});await assert.rejects(stale,{code:'auth/account-changed'});
 assert.equal(exchange,1);assert.equal(c.captureVerifiedScope().uid,'replacement');
});
test('a late claim response after sign-out cannot restore a shared session',async()=>{
 const {controller,sdk,emit}=fixture();
 let release;
 sdk.getIdTokenResult=()=>new Promise(resolve=>{release=resolve;});
 emit({uid:'previous',emailVerified:true});
 emit(null);
 release({claims:{sub:'previous',aud:'demo-milvayo-spark',email_verified:true}});
 await Promise.resolve();
 assert.equal(controller.getState().status,'guest');
 assert.throws(()=>controller.captureVerifiedScope());
});

test('password linking checks recent Google proof, collisions and account switches',async()=>{
 for(const result of ['ok','collision','switch','cancel']){
  const user={uid:'a',email:'person@example.test',emailVerified:true,providerData:[{providerId:'google.com'}]};
  let recent=false,emit,links=0;
  const auth={currentUser:user};
  const sdk={
   onIdTokenChanged(_,fn){emit=fn;fn(user);return ()=>{};},
   async getIdTokenResult(){return {claims:{sub:'a',aud:'milvayo',email_verified:true,auth_time:recent?Math.floor(Date.now()/1000):1}};},
   EmailAuthProvider:{credential:email=>({email})},
   async linkWithCredential(current,credential){
    links++;
    assert.equal(current,user);assert.equal(credential.email,user.email);assert.ok(recent);
    if(result==='collision')throw Object.assign(Error(),{code:'auth/credential-already-in-use'});
    user.providerData.push({providerId:'password'});
    return {user};
   },
   async reload(){},async getIdToken(_,force){assert.equal(force,true);}
  };
  const c=createAccountController({auth,sdk,projectId:'milvayo',async reauthenticateGoogle(current,check){
   check();assert.equal(current,user);
   if(result==='cancel')throw Object.assign(Error(),{code:'auth/popup-closed-by-user'});
   if(result==='switch')await emit(auth.currentUser={uid:'b'});
   recent=true;
  }});
  await Promise.resolve();
  c.skipPassword();
  assert.equal(c.getState().offerPassword,false);
  assert.equal(c.getState().canAddPassword,true);
  await assert.rejects(c.addPassword('short'),{code:'auth/weak-password'});
  const pending=c.addPassword('fixture-password');
  await assert.rejects(c.addPassword('fixture-password'),{code:'auth/account-busy'});
  if(result==='ok'){
   await pending;
   assert.equal(c.getState().account.uid,'a');
   assert.equal(c.getState().canAddPassword,false);
  }else await assert.rejects(pending,{code:{collision:'auth/credential-already-in-use',switch:'auth/account-changed',cancel:'auth/popup-closed-by-user'}[result]});
  assert.equal(links,['ok','collision'].includes(result)?1:0);
  c.close();
 }
});

test('restored offline verification permits local work only, other restoration errors fail closed',async()=>{
 for(const code of ['auth/network-request-failed','auth/user-disabled','unknown']){
  const user={uid:'a',emailVerified:true};
  const c=createAccountController({auth:{currentUser:user},projectId:'milvayo',sdk:{
   onIdTokenChanged(_,next){next(user);return ()=>{};},
   async getIdTokenResult(){throw Object.assign(Error(),{code});}
  }});
  await Promise.resolve();
  assert.equal(c.getState().status,code==='auth/network-request-failed'?'offline':'unavailable');
  assert.throws(()=>c.captureVerifiedScope());
  c.close();
 }
});

test('hosted legacy session rejects every endpoint before authentication or network access',async()=>{
 const session=require('../../src/cloud/session.cjs').createCloudSession({hosted:true});
 for(const host of ['127.0.0.1','localhost','10.0.2.2','example.test']){
  await assert.rejects(session.connect({host}),/Connection unavailable/);
  assert.equal(session.getState().connected,false);
 }
});

test('explicit provider connections preserve UID and reject stale requests, collisions and unconfirmed results',async()=>{
 const user={uid:'owner',email:'a@example.test',emailVerified:true,providerData:[{providerId:'password'}]};
 const auth={currentUser:user};
 let observe,age=600,behaviour='good',release;
 const sdk={onIdTokenChanged(_,fn){observe=fn;return ()=>{};},
  getIdTokenResult:async u=>({claims:{sub:u.uid,aud:'milvayo',email_verified:true,auth_time:Math.floor(Date.now()/1000)-age}}),
  EmailAuthProvider:{credential:()=>({})},reauthenticateWithCredential:async()=>{age=0;},
  reload:async()=>{},getIdToken:async()=>{}};
 const c=createAccountController({auth,sdk,projectId:'milvayo',googleAvailable:true,appleAvailable:true,
  async providerAction(id,current,check,link){
   assert.equal(current,user);assert.ok(link);
   if(behaviour==='wait')await new Promise(r=>{release=r;});
   check();
   if(behaviour==='wrong')return {user:{uid:'other'}};
   if(behaviour==='missing')return {user};
   if(behaviour!=='good')throw Object.assign(Error(),{code:behaviour});
   current.providerData.push({providerId:id});return {user};
  }});
 await observe(user);
 const link=(id='google.com',yes=true,pw)=>c.connectProvider(id,yes,pw);
 await assert.rejects(link('google.com',false),{code:'auth/operation-not-allowed'});
 await assert.rejects(link(),{code:'auth/requires-recent-login'});
 await link('google.com',true,'fixture');
 await assert.rejects(link(),{code:'auth/provider-already-linked'});
 for(behaviour of ['auth/credential-already-in-use','auth/popup-closed-by-user','wrong','missing'])
  await assert.rejects(link('apple.com'),{code:behaviour.startsWith('auth/')?behaviour:'auth/link-unconfirmed'});
 behaviour='good';await link('apple.com');
 assert.equal(c.getState().account.uid,'owner');
 assert.deepEqual(c.getState().methods,['password','google.com','apple.com']);
 user.providerData.pop();behaviour='wait';
 const op=link('apple.com');await new Promise(r=>setImmediate(r));
 await assert.rejects(link('apple.com'),{code:'auth/account-busy'});
 auth.currentUser=null;await observe(null);release();
 await assert.rejects(op,{code:'auth/account-changed'});assert.equal(c.getState().account,null);
});
