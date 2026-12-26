// /src/cloud/auth/persistence.native.js
import AsyncStorage from '@react-native-async-storage/async-storage';
import {initializeAuth,getReactNativePersistence} from 'firebase/auth';
export function createAuth(app){return initializeAuth(app,{persistence:getReactNativePersistence(AsyncStorage)});}
export const googleAvailable=false;
export async function googleSignIn(){throw Object.assign(Error('Use Google sign-in in Milvayo Web/PWA'),{code:'auth/native-google-unavailable'});}
export const appleAvailable=false;
export const appleSignIn=undefined;
