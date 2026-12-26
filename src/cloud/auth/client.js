// /src/cloud/auth/client.js
import {initializeApp} from 'firebase/app';
import * as sdk from 'firebase/auth';
import {createAuth,googleAvailable,googleSignIn,appleAvailable,appleSignIn} from './persistence';
import {configureAppCheck} from './appCheck';
const {resolveConfig}=require('./config.cjs');
const {createAccountController}=require('./controller.cjs');
let client, attempted=false;
export function getSparkAccount(){
  if(attempted) return client;
  attempted=true;
  try{
    const config=resolveConfig({
      projectId:process.env.EXPO_PUBLIC_MILVAYO_FIREBASE_PROJECT_ID,
      apiKey:process.env.EXPO_PUBLIC_MILVAYO_FIREBASE_API_KEY,
      appId:process.env.EXPO_PUBLIC_MILVAYO_FIREBASE_APP_ID,
      authDomain:process.env.EXPO_PUBLIC_MILVAYO_FIREBASE_AUTH_DOMAIN,
      emulator:process.env.EXPO_PUBLIC_MILVAYO_AUTH_EMULATOR,
      host:process.env.EXPO_PUBLIC_MILVAYO_AUTH_EMULATOR_HOST
    });
    if(!config) return client={controller:null,error:'Firebase account setup is not configured. Local work is available.'};
    const app=initializeApp(config.options,'milvayo-spark-account');
    if(!config.emulatorUrl) configureAppCheck(app);
    const auth=createAuth(app);
    if(config.emulatorUrl) sdk.connectAuthEmulator(auth,config.emulatorUrl,{disableWarnings:true});
    const emulator=config.emulatorUrl ? {app,host:new URL(config.emulatorUrl).hostname} : null;
    return client={controller:createAccountController({auth,sdk,googleAvailable,googleSignIn,appleAvailable,appleSignIn,projectId:config.options.projectId}),emulator,error:null};
  }catch{
    return client={controller:null,error:'Firebase account setup could not start. Check the Milvayo Firebase configuration and restart.'};
  }
}
