// /src/cloud/auth/appCheck.native.js
import {Platform} from 'react-native';
import {requireOptionalNativeModule} from 'expo';
import {CustomProvider,initializeAppCheck} from 'firebase/app-check';
const {androidAppCheckConfig}=require('./appCheckConfig.cjs');

export function configureAppCheck(app) {
  if(Platform.OS!=='android') return;
  const config=androidAppCheckConfig({
    mode:process.env.EXPO_PUBLIC_MILVAYO_ANDROID_APP_CHECK,
    development:__DEV__,
    options:app.options,
    appId:process.env.EXPO_PUBLIC_MILVAYO_ANDROID_FIREBASE_APP_ID,
    apiKey:process.env.EXPO_PUBLIC_MILVAYO_ANDROID_FIREBASE_API_KEY,
  });
  if(!config) return;
  const bridge=requireOptionalNativeModule('MilvayoAppCheck');
  if(!bridge) return;
  const {projectId,appId,apiKey}=config;
  const getToken=config.mode==='debug'
    ? ()=>bridge.getDebugToken(projectId,appId,apiKey)
    : ()=>bridge.getPlayIntegrityToken(projectId,appId,apiKey);
  initializeAppCheck(app,{provider:new CustomProvider({getToken}),isTokenAutoRefreshEnabled:true});
}
