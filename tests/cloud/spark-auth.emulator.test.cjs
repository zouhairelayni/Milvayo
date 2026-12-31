// /tests/cloud/spark-auth.emulator.test.cjs
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {createAccountController}=require('../../src/cloud/auth/controller.cjs');
test('Auth emulator: signup, resend, verified token, reset and account switching',{
 skip:process.env.MILVAYO_SPARK_EMULATORS!=='1'?'Requires Spark Auth emulator at 127.0.0.1:9198':false,
 timeout:60000
},async t=>{
 const sdk=require('firebase/auth'),{initializeApp,deleteApp}=require('firebase/app');
 const pid='demo-milvayo-spark',base='http://127.0.0.1:9198';
 const app=initializeApp({apiKey:'milvayo-spark-emulator',projectId:pid},'auth-e2e-'+randomUUID());
 const auth=sdk.initializeAuth(app,{persistence:sdk.inMemoryPersistence});
 sdk.connectAuthEmulator(auth,base,{disableWarnings:true});
 const c=createAccountController({auth,sdk,googleAvailable:false,projectId:pid});
 t.after(async()=>{c.close();await sdk.signOut(auth);await deleteApp(app);});
 await auth.authStateReady();
 const wait=async status=>{
  for(let i=0;i<100&&c.getState().status!==status;i++)await new Promise(r=>setTimeout(r,30));
  assert.equal(c.getState().status,status);
 };
 const email=randomUUID()+'@example.test',old='OldPass123!',next='NewPass123!';
 const readCodes=async type=>{
  const response=await fetch(base+'/emulator/v1/projects/'+pid+'/oobCodes');
  assert.ok(response.ok);
  const data=await response.json();
  const codes=data.oobCodes.filter(x=>x.email===email&&x.requestType===type);
  assert.ok(codes.length,'Expected emulator out-of-band code for '+type);
  return codes.map(code=>code.oobCode);
 };
 await wait('guest');
 await assert.rejects(c.signUp('invalid',old),{code:'auth/invalid-email'});
 await assert.rejects(c.signUp(email,'short'),{code:'auth/weak-password'});
 assert.deepEqual(await c.signUp(email,old,'Milvayo tester'),{profileSaved:true,verificationSent:true});
 await wait('unverified');
 assert.equal((await sdk.getIdTokenResult(auth.currentUser)).claims.email_verified,false);
 const initialCodes=await readCodes('VERIFY_EMAIL');
 await c.resendVerification();
 const resentCodes=await readCodes('VERIFY_EMAIL');
 const resentCode=resentCodes.find(code=>!initialCodes.includes(code));
 assert.ok(resentCode,'Resend must issue a new verification code');
 await sdk.applyActionCode(auth,resentCode);
 assert.equal(await c.refreshVerification(),true);
 assert.equal((await sdk.getIdTokenResult(auth.currentUser)).claims.email_verified,true);
 const before=c.captureVerifiedScope();
 await c.signOut();await wait('guest');
 assert.equal(auth.currentUser,null);
 assert.throws(()=>before.assertCurrent(),/expired/);
 await assert.rejects(c.signUp(email,old),{code:'auth/email-already-in-use'});
 await assert.rejects(c.signIn(email,'incorrect-password'));
 await c.resetPassword(email);
 await sdk.confirmPasswordReset(auth,(await readCodes('PASSWORD_RESET')).at(-1),next);
 await assert.rejects(c.signIn(email,old));
 await wait('guest');
 await c.signIn(email,next);await wait('verified');
 assert.equal(c.captureVerifiedScope().key,before.key);
 assert.throws(()=>before.assertCurrent(),/expired/);
 await c.signOut();await c.signUp(randomUUID()+'@example.test',old,'Second');
 await wait('unverified');
 assert.notEqual(c.getState().account.uid,before.uid);
 assert.throws(()=>c.captureVerifiedScope(),/Verify/);
});

test('Auth emulator: Google identity persists through SDK reinitialization and logout clears it', {
  skip: process.env.MILVAYO_SPARK_EMULATORS !== '1' ? 'Requires Spark Auth emulator' : false,
  timeout: 60000,
}, async t => {
  const path = require('node:path');
  const { initializeApp, deleteApp } = require('firebase/app');
  const metadata = require.resolve('@firebase/auth/package.json');
  const nativeExport = require(metadata).exports['.']['react-native'].default;
  const sdk = require(path.resolve(path.dirname(metadata), nativeExport));
  const projectId = 'demo-milvayo-spark';
  const name = 'persist-' + randomUUID();
  const saved = new Map();
  const storage = {
    getItem: async key => saved.get(key) ?? null,
    setItem: async (key, value) => { saved.set(key, value); },
    removeItem: async key => { saved.delete(key); },
  };
  let app;
  let controller;
  async function close() {
    controller?.close();
    if (app) await deleteApp(app);
    app = null;
  }
  t.after(close);

  async function start() {
    app = initializeApp({ apiKey: 'milvayo-spark-emulator', projectId }, name);
    const auth = sdk.initializeAuth(app, { persistence: sdk.getReactNativePersistence(storage) });
    sdk.connectAuthEmulator(auth, 'http://127.0.0.1:9198', { disableWarnings: true });
    controller = createAccountController({
      auth, sdk, projectId, googleAvailable: true,
      googleSignIn: current => sdk.signInWithCredential(current, sdk.GoogleAuthProvider.credential(
        JSON.stringify({ sub: randomUUID(), email: randomUUID() + '@example.test', email_verified: true }),
      )),
    });
    await auth.authStateReady();
    return auth;
  }
  let auth = await start();
  await controller.google();
  const original = controller.captureVerifiedScope();
  assert.equal((await sdk.getIdTokenResult(auth.currentUser)).signInProvider, 'google.com');
  assert.ok(saved.size > 0);
  await close();

  auth = await start();
  for(let i=0;i<100&&controller.getState().status==='restoring';i++)await new Promise(r=>setTimeout(r,20));
  assert.equal(auth.currentUser.uid, original.uid);
  assert.equal(controller.captureVerifiedScope().key, original.key);
  assert.throws(() => original.assertCurrent(), /expired/);
  await controller.signOut();
  assert.equal(saved.size, 0);
  await close();

  auth = await start();
  assert.equal(auth.currentUser, null);
  await controller.google();
  assert.notEqual(controller.captureVerifiedScope().key, original.key);
  await controller.signOut();
});

test('Auth emulator: Apple provider signs in under a separate verified account scope', {
  skip: process.env.MILVAYO_SPARK_EMULATORS !== '1' ? 'Requires Spark Auth emulator' : false,
  timeout: 60000,
}, async t => {
  const { initializeApp, deleteApp } = require('firebase/app');
  const sdk = require('firebase/auth');
  const projectId = 'demo-milvayo-spark';
  const app = initializeApp({ apiKey: 'milvayo-spark-emulator', projectId }, 'apple-' + randomUUID());
  const auth = sdk.initializeAuth(app,{persistence:sdk.inMemoryPersistence});
  sdk.connectAuthEmulator(auth,'http://127.0.0.1:9198',{disableWarnings:true});
  const appleSignIn = current => sdk.signInWithCredential(current,new sdk.OAuthProvider('apple.com').credential({
    idToken: JSON.stringify({ sub:randomUUID(),email:randomUUID()+'@example.test',email_verified:true }),
  }));
  const controller = createAccountController({auth,sdk,projectId,appleAvailable:true,appleSignIn});
  t.after(async()=>{controller.close();await deleteApp(app);});
  await auth.authStateReady();
  assert.equal(controller.getState().appleAvailable,true);
  await controller.apple();
  assert.equal((await sdk.getIdTokenResult(auth.currentUser)).signInProvider,'apple.com');
  const original=controller.captureVerifiedScope();
  await controller.signOut();
  assert.throws(()=>original.assertCurrent(),/expired/);
  await controller.apple();
  assert.notEqual(controller.captureVerifiedScope().key,original.key);
});

test('Google-first emulator collision preserves the original UID and both methods retain a linked UID',{
 skip:process.env.MILVAYO_SPARK_EMULATORS!=='1'?'Requires Spark Auth emulator':false
},async t=>{
 const sdk=require('firebase/auth'),{initializeApp,deleteApp}=require('firebase/app');
 const projectId='demo-milvayo-spark';
 const app=initializeApp({apiKey:'milvayo-spark-emulator',projectId},randomUUID());
 const auth=sdk.initializeAuth(app,{persistence:sdk.inMemoryPersistence});
 sdk.connectAuthEmulator(auth,'http://127.0.0.1:9198',{disableWarnings:true});
 let email=randomUUID()+'@example.test',sub=randomUUID();
 const password=randomUUID();
 const controller=createAccountController({auth,sdk,projectId,googleAvailable:true,
  googleSignIn:a=>sdk.signInWithCredential(a,sdk.GoogleAuthProvider.credential(JSON.stringify({sub,email,email_verified:true})))});
 t.after(async()=>{controller.close();await deleteApp(app);});
 await auth.authStateReady();
 await controller.google();
 const original=controller.captureVerifiedScope().uid;
 assert.ok(controller.getState().offerPassword);
 // firebase-tools 15.38.1 checks email uniqueness before resolving the linking ID token.
 // Keep the real collision path, then construct a second linked fixture in the supported order.
 await assert.rejects(controller.addPassword(password),{code:'auth/email-already-in-use'});
 assert.equal(controller.captureVerifiedScope().uid,original);
 assert.equal(controller.getState().canAddPassword,true);
 await controller.signOut();
 email=randomUUID()+'@example.test';
 sub=randomUUID();
 await controller.signUp(email,password);
 const codes=await (await fetch('http://127.0.0.1:9198/emulator/v1/projects/'+projectId+'/oobCodes')).json();
 await sdk.applyActionCode(auth,codes.oobCodes.find(x=>x.email===email).oobCode);
 await controller.refreshVerification();
 const uid=controller.captureVerifiedScope().uid;
 await sdk.linkWithCredential(auth.currentUser,sdk.GoogleAuthProvider.credential(JSON.stringify({sub,email,email_verified:true})));
 await controller.refreshVerification();
 assert.equal(controller.getState().canAddPassword,false);
 for(const login of [()=>controller.signIn(email,password),()=>controller.google()]){
  await controller.signOut();
  await login();
  assert.equal(controller.captureVerifiedScope().uid,uid);
  assert.equal(controller.getState().offerPassword,false);
 }
});
