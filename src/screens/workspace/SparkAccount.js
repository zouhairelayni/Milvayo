// /src/screens/workspace/SparkAccount.js
import {useEffect,useRef,useState} from 'react';
import {View} from 'react-native';
import {Button,Input,T} from '../../ui/ui';
import {activateAccount,getSparkAccount} from '../../cloud/auth/client';
const messages={
 'auth/user-disabled':'This account has been disabled. Continue locally or contact support.',
 'auth/user-token-expired':'Your session expired. Sign in again.',
 'auth/invalid-user-token':'Your session expired. Sign in again.',
 'auth/credential-already-in-use':'Use the original sign-in method for this account.',
 'auth/google-no-account':'Add a Google account on this device and try again.',
 'auth/google-unavailable':'Check your connection and Google Play services, then try again.',
 'auth/native-google-unavailable':'Google sign-in requires the signed Android build or Web/PWA.',
 'auth/invalid-email':'Enter a valid email address',
 'auth/weak-password':'Use a stronger password (at least 8 characters)',
 'auth/email-already-in-use':'This email already has an account. Sign in or reset your password.',
 'auth/invalid-credential':'Email or password is incorrect',
 'auth/wrong-password':'Email or password is incorrect',
 'auth/user-not-found':'Email or password is incorrect',
 'auth/too-many-requests':'Too many attempts. Try again later.',
 'auth/network-request-failed':'Connection unavailable. Your local work is still available.',
 'auth/popup-closed-by-user':'Sign-in was cancelled',
 'auth/popup-blocked':'Allow the sign-in popup in your browser and try again',
 'auth/account-exists-with-different-credential':'Sign in with your existing account method first',
 'auth/operation-not-allowed':'This sign-in method has not been enabled in Firebase',
 'auth/unauthorized-domain':'This web address is not authorized in Firebase',
 'auth/account-changed':'Account changed. Try again.',
 'auth/invalid-display-name':'Use at most 100 characters'
};
function Field({label,children}){return <View style={{gap:4}}><T muted size={12}>{label}</T>{children}</View>;}
export default function SparkAccount({onContinueLocal}){
 const [client,setClient]=useState(null),[state,setState]=useState({status:'restoring',busy:false});
 const [mode,setMode]=useState('signin'),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[name,setName]=useState(''),[notice,setNotice]=useState(''),[error,setError]=useState('');
 const [activated,setActivated]=useState(false);
 const pending=useRef(false);
 useEffect(()=>{
  const next=getSparkAccount();setClient(next);
  if(!next.controller)return;
  const update=value=>setState(value);
  const stop=next.controller.subscribe(update);update(next.controller.getState());return stop;
 },[activated]);
 const controller=client?.controller,account=state.account,busy=state.busy;
 const choose=next=>{setMode(next);setPassword('');setNotice('');setError('');};
 const run=async fn=>{
  if(pending.current)return;pending.current=true;setNotice('');setError('');
  try{const message=await fn();if(message)setNotice(message);}
  catch(e){setError(Object.hasOwn(messages,e?.code)?messages[e.code]:'Account operation failed. Try again or continue locally.');}
  finally{setPassword('');pending.current=false;}
 };
 const submit=()=>run(async()=>{
  if(mode==='reset'){await controller.resetPassword(email);choose('signin');return 'If an account exists, Firebase will send password reset instructions.';}
  if(mode==='signup'){
   const result=await controller.signUp(email,password,name);setName('');
   return (result.verificationSent?'Verification email sent.':'Account created, but verification email could not be sent. Use Resend below.')+(!result.profileSaved?' Display name could not be saved.':'');
  }
  await controller.signIn(email,password);return '';
 });
 if(client?.inactive)return <View style={{gap:12}}>
  <Button label="Sign in" onPress={()=>{activateAccount();setActivated(true);}}/>
  <Button label="Continue locally" variant="ghost" onPress={()=>onContinueLocal?.()}/>
 </View>;
 return <View style={{gap:12}}>
  <T muted size={13}>Local projects stay on this device. Signing in does not upload them or enable project sync.</T>
  {client?.error?<T muted>{client.error}</T>:state.status==='restoring'?<T muted>Restoring account session…</T>:state.status==='unavailable'?<T muted>Account session unavailable. Restart to retry, or keep working locally.</T>:account?<>
   <T weight="600">{account.displayName||account.email}</T>
   {account.displayName?<T muted>{account.email}</T>:null}
   <T muted size={13}>{account.verified?'Signed in · Email verified':'Verify your email to use shared projects.'}</T>
   {!account.verified?<>
    <Button label="I’ve verified my email" disabled={busy} onPress={()=>run(async()=>await controller.refreshVerification()?'Email verified.':'Email is not verified yet. Open the link in your inbox first.')}/>
    <Button label="Resend verification email" variant="secondary" disabled={busy} onPress={()=>run(async()=>{await controller.resendVerification();return 'Verification email requested.';})}/>
   </>:null}
   {account.verified&&client.target?<T muted size={13}>Open Shared tasks in Tasks, or Shared time entries in Team capacity.</T>:null}
   <Button label="Sign out and continue locally" variant="secondary" disabled={busy} onPress={()=>run(async()=>{const cleared=await controller.signOut();setName('');setEmail('');choose('signin');if(cleared===false)return 'Signed out. Android could not clear the account selection. Check the account next time.';})}/>
  </>:<>
   <T muted size={13}>{mode==='signup'?'Create an account':mode==='reset'?'Reset your password':'Sign in to your account'}</T>
   {mode==='signup'?<Field label="Display name"><Input value={name} onChangeText={setName} editable={!busy} accessibilityLabel="Account display name" placeholder="Your name"/></Field>:null}
   <Field label="Email"><Input value={email} onChangeText={setEmail} editable={!busy} keyboardType="email-address" accessibilityLabel="Account email" placeholder="you@example.com"/></Field>
   {mode!=='reset'?<Field label="Password"><Input value={password} onChangeText={setPassword} editable={!busy} secure accessibilityLabel="Account password" placeholder={mode==='signup'?'At least 8 characters':'Your password'}/></Field>:null}
   <Button label={busy?'Please wait…':mode==='signup'?'Create account':mode==='reset'?'Send reset email':'Sign in'} disabled={busy||!email.trim()||(mode!=='reset'&&!password)} onPress={submit}/>
   {mode!=='reset'?<>
    {state.googleAvailable?<Button label="Continue with Google" variant="secondary" disabled={busy} onPress={()=>run(()=>controller.google())}/>:<T muted size={12}>Google sign-in is unavailable here. Use the signed Android test build or Web/PWA.</T>}
    {state.appleAvailable?<Button label="Continue with Apple" variant="secondary" disabled={busy} onPress={()=>run(()=>controller.apple())}/>:null}
   </>:null}
   {mode==='signin'?<>
    <Button label="Create account" variant="ghost" disabled={busy} onPress={()=>choose('signup')}/>
    <Button label="Forgot password?" variant="ghost" disabled={busy} onPress={()=>choose('reset')}/>
   </>:<Button label="Back to sign in" variant="ghost" disabled={busy} onPress={()=>choose('signin')}/>}
   <Button label="Continue locally without an account" variant="ghost" disabled={busy} onPress={()=>{choose('signin');setName('');setEmail('');onContinueLocal?.();}}/>
  </>}
  {notice?<T accessibilityRole="alert" size={13}>{notice}</T>:null}
  {error?<T accessibilityRole="alert" size={13}>{error}</T>:null}
 </View>;
}
