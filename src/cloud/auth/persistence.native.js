// /src/cloud/auth/persistence.native.js
import AsyncStorage from '@react-native-async-storage/async-storage';
import {Platform} from 'react-native';
import {requireOptionalNativeModule} from 'expo';
import {initializeAuth,getReactNativePersistence,GoogleAuthProvider,linkWithCredential,reauthenticateWithCredential,signInWithCredential} from 'firebase/auth';
const {googleWebClientId}=require('./config.cjs');
const {allowed}=require('../spark/target.cjs');

export function createAuth(app){return initializeAuth(app,{persistence:getReactNativePersistence(AsyncStorage)});}
const bridge=Platform.OS==='android'?requireOptionalNativeModule('MilvayoGoogle'):null;
export const googleAvailable=!!bridge?.signIn && !!bridge?.clear;
export const nativeGoogle=true;
const failure=code=>Object.assign(Error('Google sign-in did not finish'),{code});

export async function googleSignIn(auth,assertGuest,target,user=null,link=false){
  if(!googleAvailable||!target?.live||!allowed(auth,'milvayo',target))throw failure('auth/native-google-unavailable');
  assertGuest();
  let result;
  try{result=await bridge.signIn(googleWebClientId);}
  catch{throw failure('auth/google-unavailable');}
  assertGuest();
  if(result?.status==='cancelled')throw failure('auth/popup-closed-by-user');
  if(result?.status==='no-account')throw failure('auth/google-no-account');
  if(result?.status!=='ok'||typeof result.idToken!=='string'||!result.idToken)throw failure('auth/google-unavailable');
  const credential=GoogleAuthProvider.credential(result.idToken);
  if(link&&user)return linkWithCredential(user,credential);
  return user?reauthenticateWithCredential(user,credential):signInWithCredential(auth,credential);
}
export async function clearGoogleState(){
  return bridge?.clear ? bridge.clear() : true;
}
export const appleAvailable=false;
export const appleSignIn=undefined;
