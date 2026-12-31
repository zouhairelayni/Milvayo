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
function createAccountController({auth, sdk, providerAction, reauthenticateGoogle, googleSignIn, googleAvailable, clearGoogleState, appleSignIn, appleAvailable = false, projectId}) {
  let state = { status: 'restoring', account: null, busy: false, googleAvailable, appleAvailable, projectId };
  let generation = 0, activeUid = null, restoring = true, closed = false;
  const listeners = new Set();
  const publish = next => { if(closed) return; state = {...state,...next}; for(const fn of listeners) fn(state); };
  let skippedUid=null;
  let observation=0, signingOut=false;
  const expired=code=>['auth/user-disabled','auth/user-token-expired','auth/invalid-user-token','auth/user-signed-out'].includes(code);
  const invalidate=()=>{
    generation++; observation++; activeUid=null;
    skippedUid=null;
    publish({status:'unavailable',account:null,offerPassword:false,canAddPassword:false});
  };
  const observe = async user => {
    if(closed || (signingOut&&user))return;
    if(user!==auth.currentUser)return;
    const ticket=++observation;
    const initial=restoring;
    restoring = false;
    if ((user?.uid || null) !== activeUid) { skippedUid=null; activeUid = user?.uid || null; generation++; }
    const account = publicAccount(user);
    if(account?.verified){
      // Read the SDK's cached token result. Only the verification button forces refresh.
      if(state.account?.uid!==account.uid)publish({account:null,status:'restoring'});
      try{
        const {claims}=await sdk.getIdTokenResult(user);
        if(ticket!==observation||closed||auth.currentUser!==user)return;
        account.verified=claims.email_verified===true && claims.sub===user.uid && claims.aud===projectId;
      }catch(e){
        if(ticket!==observation||closed||auth.currentUser!==user)return;
        if((initial||state.account?.verified&&state.account.uid===user.uid)&&e?.code==='auth/network-request-failed'){
          publish({account,status:'offline',canAddPassword:false,offerPassword:false});
        }else invalidate();
        return;
      }
    }
    if(state.status==='verified'&&!account?.verified)generation++;
    const providers=user?.providerData||[];
    const canAddPassword=!!account?.verified && !!account.email &&
      providers.some(p=>p.providerId==='google.com')&&!providers.some(p=>p.providerId==='password');
    publish({account,methods:providers.map(p=>p.providerId),canAddPassword,offerPassword:canAddPassword&&skippedUid!==account?.uid,status:account ? (account.verified ? 'verified' : 'unverified') : 'guest'});
  };
  const stop = sdk.onIdTokenChanged(auth, observe, () => {
    invalidate();
  });
  async function run(fn) {
    if(closed || restoring || state.status==='restoring' || state.busy) throw error('auth/account-busy','Account is not ready');
    publish({busy:true});
    const original=auth.currentUser;
    try { return await fn(); }
    catch(e){
      if(expired(e?.code)&&original&&auth.currentUser===original){
        invalidate();
        try{await sdk.signOut(auth);}catch{}
      }
      throw e;
    } finally { publish({busy:false}); }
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
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw error('auth/invalid-email','Enter a valid email address');
    return value;
  };
  async function federatedSignIn(signIn, available, unavailable) {
    requireGuest();
    if(!available || typeof signIn!=='function') throw unavailable;
    const epoch=generation;
    const assertGuest=()=>{
      if(closed||generation!==epoch||auth.currentUser)throw error('auth/account-changed','Account changed during sign-in');
    };
    const result=await signIn(auth,assertGuest);
    if(closed||auth.currentUser!==result.user) throw error('auth/account-changed','Account changed during sign-in');
    await observe(result.user);
    if(closed||auth.currentUser!==result.user)throw error('auth/account-changed','Account changed during sign-in');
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
      const stillCurrent=()=>!closed&&auth.currentUser===user;
      if (!stillCurrent()) throw error('auth/account-changed','Account changed during signup');
      let profileSaved=true, verificationSent=true;
      try { if(displayName) await sdk.updateProfile(user,{displayName}); } catch { profileSaved=false; }
      if (!stillCurrent()) throw error('auth/account-changed','Account changed during signup');
      try { await sdk.sendEmailVerification(user); } catch { verificationSent=false; }
      if (!stillCurrent()) throw error('auth/account-changed','Account changed during signup');
      await observe(user);
      return {profileSaved,verificationSent};
    }); },
    signIn(email,password) { return run(async () => {
      requireGuest();
      const result=await sdk.signInWithEmailAndPassword(auth,emailValue(email),password);
      if(closed||auth.currentUser!==result.user) throw error('auth/account-changed','Account changed during sign-in');
      await observe(result.user);
      if(closed||auth.currentUser!==result.user)throw error('auth/account-changed','Account changed during sign-in');
    }); },
    google() { return run(() => federatedSignIn(googleSignIn,googleAvailable,
      error('auth/native-google-unavailable','Use Milvayo Web/PWA for Google sign-in'))); },
    apple() { return run(() => federatedSignIn(appleSignIn,appleAvailable,
      error('auth/native-apple-unavailable','Use Milvayo Web/PWA for Apple sign-in'))); },
    skipPassword(){
      const user=requireUser();
      if(state.busy||!state.canAddPassword)return;
      skippedUid=user.uid;
      publish({offerPassword:false});
    },
    connectProvider(id,consent,currentPassword){return run(async()=>{
      const user=requireUser(),epoch=generation,uid=user.uid;
      const check=()=>{
        if(closed||generation!==epoch||auth.currentUser!==user||user.uid!==uid||
          state.status!=='verified'||!user.emailVerified)throw error('auth/account-changed','Sign in again');
      };
      const has=method=>user.providerData?.some(p=>p.providerId===method);
      check();
      if(consent!==true||!providerAction||!(id==='google.com'?googleAvailable:id==='apple.com'&&appleAvailable))
        throw error('auth/operation-not-allowed','Unavailable');
      if(has(id))throw error('auth/provider-already-linked','Already linked');
      const recent=async()=>{
        const {claims}=await sdk.getIdTokenResult(user);
        check();
        const age=Date.now()/1000-claims.auth_time;
        return claims.sub===uid&&claims.aud===projectId&&claims.email_verified===true&&age>=0&&age<300;
      };
      if(!await recent()){
        const method=googleAvailable&&has('google.com')?'google.com':appleAvailable&&has('apple.com')?'apple.com':null;
        if(method)await providerAction(method,user,check,false);
        else if(has('password')&&currentPassword)await sdk.reauthenticateWithCredential(user,sdk.EmailAuthProvider.credential(user.email,currentPassword));
        else throw error('auth/requires-recent-login','Sign in again');
        check();
        if(!await recent())throw error('auth/requires-recent-login','Sign in again');
      }
      check();
      const result=await providerAction(id,user,check,true);
      check();
      if(result?.user?.uid!==uid)throw error('auth/link-unconfirmed','Check account');
      await sdk.reload(user);check();
      await sdk.getIdToken(user,true);check();
      if(!has(id))throw error('auth/link-unconfirmed','Check account');
      await observe(user);check();
    });},
    addPassword(password){return run(async()=>{
      const user=requireUser(),epoch=generation,uid=user.uid,email=user.email;
      const check=()=>{
        if(closed||generation!==epoch||auth.currentUser!==user||user.uid!==uid||
           !user.emailVerified||!email||user.email!==email||state.status!=='verified'||
           !user.providerData?.some(p=>p.providerId==='google.com'))
          throw error('auth/account-changed','Sign in again');
      };
      check();
      if(!state.canAddPassword||user.providerData.some(p=>p.providerId==='password'))
        throw error('auth/provider-already-linked','Already linked');
      if(typeof password!=='string'||password.length<8)throw error('auth/weak-password','Use eight characters');
      const recent=async()=>{
        const {claims}=await sdk.getIdTokenResult(user);
        check();
        const age=Date.now()/1000-claims.auth_time;
        return claims.sub===uid&&claims.aud===projectId&&claims.email_verified===true&&age>=0&&age<300;
      };
      if(!await recent()){
        if(!reauthenticateGoogle)throw error('auth/requires-recent-login','Sign in again');
        check();
        await reauthenticateGoogle(user,check);
        check();
        if(!await recent())throw error('auth/requires-recent-login','Sign in again');
      }
      check();
      if(user.providerData.some(p=>p.providerId==='password'))
        throw error('auth/provider-already-linked','Already linked');
      const result=await sdk.linkWithCredential(user,sdk.EmailAuthProvider.credential(email,password));
      check();
      if(result.user.uid!==uid)throw error('auth/account-changed','Sign in again');
      await sdk.reload(user);
      check();
      await sdk.getIdToken(user,true);
      check();
      await observe(user);
      check();
      if(!user.providerData.some(p=>p.providerId==='password'))throw error('auth/link-unconfirmed','Check account');
    });},
    resetPassword(email) { return run(async () => {
      requireGuest();
      try { await sdk.sendPasswordResetEmail(auth,emailValue(email)); }
      catch(e) { if(e?.code!=='auth/user-not-found') throw e; }
    }); },
    resendVerification() { return run(async () => {
      const user=requireUser();
      if(!user.emailVerified) await sdk.sendEmailVerification(user);
      if(closed||auth.currentUser!==user)throw error('auth/account-changed','Account changed during verification');
    }); },
    refreshVerification() { return run(async () => {
      const user=requireUser(), epoch=generation;
      await sdk.reload(user);
      if (auth.currentUser!==user || generation!==epoch) throw error('auth/account-changed','Account changed during verification');
      await sdk.getIdToken(user,true);
      if (auth.currentUser!==user || generation!==epoch) throw error('auth/account-changed','Account changed during verification');
      await observe(user);
      if(auth.currentUser!==user||closed)throw error('auth/account-changed','Account changed during verification');
      return state.status==='verified';
    }); },
    signOut() { return run(async () => {
      // Invalidate old handles before calling the SDK, even if sign-out fails.
      signingOut=true;
      invalidate();
      try{
        await sdk.signOut(auth);
        if(clearGoogleState){
          try{if(!await clearGoogleState())return false;}catch{return false;}
        }
        return true;
      }finally{
        signingOut=false;
        if(auth.currentUser)invalidate();
        else await observe(null);
      }
    }); },
    captureVerifiedScope() {
      const user=requireUser();
      if(!user.emailVerified || state.status!=='verified' || state.busy) throw error('auth/email-not-verified','Verify your email first');
      const epoch=generation, uid=user.uid;
      return {uid,projectId,key:scopeKey(projectId,uid),assertCurrent(){
        if(closed || generation!==epoch || auth.currentUser!==user || !auth.currentUser.emailVerified || state.status!=='verified' || state.busy) throw error('auth/account-changed','Account scope expired');
      }};
    },
    close(){closed=true;generation++;stop();listeners.clear();}
  };
}
module.exports={createAccountController,scopeKey,publicAccount};
