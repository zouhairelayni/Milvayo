// /src/cloud/auth/client.js
import {initializeApp} from 'firebase/app';
import * as sdk from 'firebase/auth';
import {createAuth,googleAvailable,googleSignIn,nativeGoogle,clearGoogleState,appleAvailable,appleSignIn} from './persistence';
import {configureAppCheck} from './appCheck';
const {resolveConfig}=require('./config.cjs');
const {createAccountController}=require('./controller.cjs');
let client, attempted=false;
function settings(){return {
      live:process.env.EXPO_PUBLIC_MILVAYO_SHARED_LIVE_TEST,
      invite:process.env.EXPO_PUBLIC_MILVAYO_INVITE_URL,
      projectId:process.env.EXPO_PUBLIC_MILVAYO_FIREBASE_PROJECT_ID,
      apiKey:process.env.EXPO_PUBLIC_MILVAYO_FIREBASE_API_KEY,
      appId:process.env.EXPO_PUBLIC_MILVAYO_FIREBASE_APP_ID,
      authDomain:process.env.EXPO_PUBLIC_MILVAYO_FIREBASE_AUTH_DOMAIN,
      emulator:process.env.EXPO_PUBLIC_MILVAYO_AUTH_EMULATOR,
      host:process.env.EXPO_PUBLIC_MILVAYO_AUTH_EMULATOR_HOST
     };}
const subscribers=new Set();
export function sharedAvailable(){
 try{const env=settings();return !!resolveConfig(env)?.emulatorUrl||env.live==='true';}catch{return false;}
}
export function activateAccount(){
 const result=getSparkAccount(true);
 for(const refresh of subscribers)refresh();
 return result;
}
export function getSparkAccount(activate=false){
  if(attempted) return client;
  if(!activate&&settings().projectId&&settings().projectId!=='demo-milvayo-spark')return {inactive:true,subscribe(fn){subscribers.add(fn);return ()=>subscribers.delete(fn);}};
  attempted=true;
  try{
    const env=settings();
    const config=resolveConfig(env);
    if(!config) return client={controller:null,error:'Firebase account setup is not configured. Local work is available.'};
    const app=initializeApp(config.options,'milvayo-spark-account');
    if(!config.emulatorUrl) configureAppCheck(app);
    const auth=createAuth(app);
    if(config.emulatorUrl) sdk.connectAuthEmulator(auth,config.emulatorUrl,{disableWarnings:true});
    const emulator=config.emulatorUrl ? {app,host:new URL(config.emulatorUrl).hostname} : null;
    const target=emulator||(env.live==='true'?require('../spark/target.cjs').bindLive(app,env):null);
    return client={target,controller:createAccountController({auth,sdk,projectId:config.options.projectId,
      googleAvailable:googleAvailable&&(!nativeGoogle||target?.live===true),
      googleSignIn:(current,assertGuest)=>googleSignIn(current,assertGuest,target),
      clearGoogleState:nativeGoogle&&target?.live?clearGoogleState:undefined,
      appleAvailable,appleSignIn}),emulator,error:null};
  }catch{
    return client={controller:null,error:'Firebase account setup could not start. Check the Milvayo Firebase configuration and restart.'};
  }
}
