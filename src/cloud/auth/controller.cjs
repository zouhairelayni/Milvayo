// /src/cloud/auth/controller.cjs
'use strict';
const error = (code, message) => Object.assign(Error(message), { code });
function publicAccount(user) {
  return user ? { uid: user.uid, email: user.email || '', displayName: user.displayName || '', verified: user.emailVerified === true } : null;
}
function scopeKey(projectId, uid) {
  if (!projectId || !uid || typeof projectId !== 'string' || typeof uid !== 'string') throw Error('Account scope required');
  return 'milvayo-spark-account-v1:' + encodeURIComponent(projectId) + ':' + encodeURIComponent(uid);
}
function createAccountController({auth, sdk, googleSignIn, googleAvailable, appleSignIn, appleAvailable = false, projectId}) {
  let state = { status: 'restoring', account: null, busy: false, googleAvailable, appleAvailable, projectId };
  let generation = 0, activeUid = null, restoring = true, closed = false;
  const listeners = new Set();
  const publish = next => { if(closed) return; state = {...state,...next}; for(const fn of listeners) fn(state); };
  const observe = user => {
    if ((user?.uid || null) !== (auth.currentUser?.uid || null)) return;
    restoring = false;
    if ((user?.uid || null) !== activeUid) { activeUid = user?.uid || null; generation++; }
    const account = publicAccount(user);
    publish({account,status:account ? (account.verified ? 'verified' : 'unverified') : 'guest'});
  };
  const stop = sdk.onIdTokenChanged(auth, observe, () => {
    generation++; activeUid=null; restoring=true; publish({status:'unavailable',account:null});
  });
  async function run(fn) {
    if(closed || restoring || state.busy) throw error('auth/account-busy','Account is not ready');
    publish({busy:true});
    try { return await fn(); } finally { publish({busy:false}); }
  }
  function requireUser() {
    const user=auth.currentUser;
    if (!user || user.uid!==activeUid) throw error('auth/account-changed','Sign in again');
    return user;
  }
  function requireGuest() {
    if(auth.currentUser) throw error('auth/already-signed-in','Sign out before signing in as another account');
  }
  const emailValue = email => {
    const value = String(email || '').trim();
    if (!value || !value.includes('@')) throw error('auth/invalid-email','Enter a valid email address');
    return value;
  };
  async function federatedSignIn(signIn, available, unavailable) {
    requireGuest();
    if(!available || typeof signIn!=='function') throw unavailable;
    const result=await signIn(auth);
    if(auth.currentUser?.uid!==result.user.uid) throw error('auth/account-changed','Account changed during sign-in');
    observe(result.user);
  }
  // No Firestore reads or writes: Firebase Auth is the identity/profile store.
  return {
    getState: () => state,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    signUp(email,password,name) { return run(async () => {
      requireGuest();
      const displayName=String(name || '').trim();
      if (displayName.length>100) throw error('auth/invalid-display-name','Use at most 100 characters');
      const address=emailValue(email);
      if (typeof password!=='string' || password.length<8) throw error('auth/weak-password','Use at least 8 characters');
      const result=await sdk.createUserWithEmailAndPassword(auth,address,password);
      const user=result.user;
      const stillCurrent=()=>auth.currentUser?.uid===user.uid;
      if (!stillCurrent()) throw error('auth/account-changed','Account changed during signup');
      let profileSaved=true, verificationSent=true;
      try { if(displayName) await sdk.updateProfile(user,{displayName}); } catch { profileSaved=false; }
      if (!stillCurrent()) throw error('auth/account-changed','Account changed during signup');
      try { await sdk.sendEmailVerification(user); } catch { verificationSent=false; }
      if (!stillCurrent()) throw error('auth/account-changed','Account changed during signup');
      observe(user);
      return {profileSaved,verificationSent};
    }); },
    signIn(email,password) { return run(async () => {
      requireGuest();
      const result=await sdk.signInWithEmailAndPassword(auth,emailValue(email),password);
      if(auth.currentUser?.uid!==result.user.uid) throw error('auth/account-changed','Account changed during sign-in');
      observe(result.user);
    }); },
    google() { return run(() => federatedSignIn(googleSignIn,googleAvailable,
      error('auth/native-google-unavailable','Use Milvayo Web/PWA for Google sign-in'))); },
    apple() { return run(() => federatedSignIn(appleSignIn,appleAvailable,
      error('auth/native-apple-unavailable','Use Milvayo Web/PWA for Apple sign-in'))); },
    resetPassword(email) { return run(async () => {
      requireGuest();
      try { await sdk.sendPasswordResetEmail(auth,emailValue(email)); }
      catch(e) { if(e.code!=='auth/user-not-found') throw e; }
    }); },
    resendVerification() { return run(async () => {
      const user=requireUser();
      if(!user.emailVerified) await sdk.sendEmailVerification(user);
    }); },
    refreshVerification() { return run(async () => {
      const user=requireUser(), epoch=generation;
      await sdk.reload(user);
      if (auth.currentUser?.uid!==user.uid || generation!==epoch) throw error('auth/account-changed','Account changed during verification');
      await sdk.getIdToken(user,true);
      if (auth.currentUser?.uid!==user.uid || generation!==epoch) throw error('auth/account-changed','Account changed during verification');
      observe(user);
      return user.emailVerified===true;
    }); },
    signOut() { return run(async () => {
      // Invalidate old handles before calling the SDK, even if sign-out fails.
      generation++;
      await sdk.signOut(auth);
      observe(auth.currentUser);
    }); },
    captureVerifiedScope() {
      const user=requireUser();
      if(!user.emailVerified || state.status!=='verified' || state.busy) throw error('auth/email-not-verified','Verify your email first');
      const epoch=generation, uid=user.uid;
      return {uid,projectId,key:scopeKey(projectId,uid),assertCurrent(){
        if(closed || generation!==epoch || auth.currentUser?.uid!==uid || !auth.currentUser.emailVerified || state.status!=='verified' || state.busy) throw error('auth/account-changed','Account scope expired');
      }};
    },
    close(){closed=true;generation++;stop();listeners.clear();}
  };
}
module.exports={createAccountController,scopeKey,publicAccount};
