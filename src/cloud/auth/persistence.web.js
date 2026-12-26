// /src/cloud/auth/persistence.web.js
import {initializeAuth,browserLocalPersistence,browserPopupRedirectResolver,GoogleAuthProvider,signInWithPopup} from 'firebase/auth';
export function createAuth(app){return initializeAuth(app,{persistence:browserLocalPersistence,popupRedirectResolver:browserPopupRedirectResolver});}
export const googleAvailable=true;
export function googleSignIn(auth){const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});return signInWithPopup(auth,provider);}
