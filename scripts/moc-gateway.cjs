// /scripts/moc-gateway.cjs
'use strict';
const assert=require('node:assert/strict');
const {screenHarness,text,control}=require('../tests/helpers/screen-harness.cjs');
const {createAccountController}=require('../src/cloud/auth/controller.cjs');
const {resolveConfig}=require('../src/cloud/auth/config.cjs');
const {meter,offlineSdk}=require('./moc-scenarios.cjs');

const limits={
 'signed-out':0,restoring:0,'protected-route':0,unverified:0,google:1,
 'link-failed':1,link:3,security:0,logout:1,'reject-emulator':0,'invalid-host':0
};
const mode='offline-auth-sdk-double';
const budgets=Object.fromEntries(Object.entries(limits).map(([name,authCalls])=>[
 mode+':gateway-'+name,{reads:0,writes:0,writeAttempts:0,deletes:0,queryRequests:0,listenerStarts:0,transactionAttempts:0,authCalls}
]));
async function gatewayScenarios(samples){
 const rows=[];
 for(let i=0;i<samples;i++){
  const m=meter(offlineSdk().sdk);
  let notify,calls=0,collision=true;
  const auth={currentUser:null};
  const emit=user=>{auth.currentUser=user;return notify(user);};
  const user={uid:'test',email:'a@example.test',emailVerified:true,providerData:[{providerId:'google.com'}]};
  const sdk={
   onIdTokenChanged(_,cb){notify=cb;return ()=>{};},
   getIdTokenResult:async u=>({claims:{sub:u.uid,aud:'milvayo',email_verified:u.emailVerified,auth_time:Math.floor(Date.now()/1000)}}),
   EmailAuthProvider:{credential:()=>({providerId:'password'})},
   async linkWithCredential(current,credential){
    calls++;
    if(collision)throw Object.assign(Error(),{code:'auth/credential-already-in-use'});
    current.providerData.push(credential);
    return {user:current};
   },
   async reload(){calls++;},async getIdToken(){calls++;},
   async signOut(){calls++;await emit(null);}
  };
  const controller=createAccountController({auth,sdk,projectId:'milvayo',googleAvailable:true,
   async googleSignIn(){calls++;await emit(user);return {user};}});
  const client={controller,target:{live:true}};
  const h=screenHarness('src/screens/workspace/SparkAccount.js',{}, {trackEffects:true,mocks:{
   'firebase/firestore':m.sdk,
   '../../cloud/auth/client':{requiresAccount:()=>true,activateAccount:()=>client,getSparkAccount:()=>client}
  }});
  const gate=()=>h.render('AccountGate',{children:'private workspace'});
  const blocked=()=>assert.doesNotMatch(text(gate()),/private workspace/);
  async function measure(name,action){
   m.reset();calls=0;
   const start=performance.now();
   await action();
   rows.push({name:'gateway-'+name,mode,...m.snapshot(),authCalls:calls,latencyMs:performance.now()-start});
  }
  await measure('restoring',blocked);
  await measure('signed-out',async()=>{await emit(null);blocked();});
  await measure('protected-route',blocked);
  await measure('unverified',async()=>{await emit({...user,emailVerified:false});blocked();await emit(null);});
  await measure('google',async()=>{await controller.google();blocked();assert.ok(controller.getState().offerPassword);});
  await measure('link-failed',()=>assert.rejects(controller.addPassword('fixture-only'),{code:'auth/credential-already-in-use'}));
  collision=false;
  await measure('link',async()=>{await controller.addPassword('fixture-only');assert.match(text(gate()),/private workspace/);});
  await measure('security',()=>{
   const render=()=>h.render('default',{hosted:true});
   render();
   assert.ok(control(render(),'Sign out'));
  });
  await measure('logout',async()=>{await controller.signOut();blocked();});
  await measure('reject-emulator',()=>assert.throws(()=>resolveConfig({live:'true',projectId:'demo-milvayo-spark',emulator:'true'})));
  await measure('invalid-host',()=>assert.throws(()=>resolveConfig({live:'true',projectId:'milvayo',host:'localhost'})));
  h.unmount('AccountGate');h.unmount();controller.close();
 }
 return rows;
}
module.exports={gatewayScenarios,budgets};
