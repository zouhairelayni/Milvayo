// /src/cloud/auth/persistence.web.js
import {initializeAuth,browserLocalPersistence,browserPopupRedirectResolver,GoogleAuthProvider,linkWithPopup,OAuthProvider,reauthenticateWithPopup,signInWithPopup} from 'firebase/auth';
export function createAuth(app){return initializeAuth(app,{persistence:browserLocalPersistence,popupRedirectResolver:browserPopupRedirectResolver});}
export const googleAvailable=true;
export function googleSignIn(auth,check,target,user=null,link=false){
  const provider=new GoogleAuthProvider();
  provider.setCustomParameters({prompt:'select_account'});
  check();
  if(link&&user)return linkWithPopup(user,provider);
  return user?reauthenticateWithPopup(user,provider):signInWithPopup(auth,provider);
}
export const appleAvailable=true;
export function appleSignIn(auth,check,target,user=null,link=false){
  const provider=new OAuthProvider("apple.com");
  provider.addScope("email");
  provider.addScope("name");
  check?.();
  if(user)return link?linkWithPopup(user,provider):reauthenticateWithPopup(user,provider);
  return signInWithPopup(auth,provider);
}
export const nativeGoogle=false;
export const clearGoogleState=undefined;
