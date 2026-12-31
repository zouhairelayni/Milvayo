// /src/screens/workspace/SparkAccount.js
import {useEffect,useRef,useState} from 'react';
import {KeyboardAvoidingView,Platform,ScrollView,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import BoardMorph from '../../components/brand/BoardMorph';
import {useTheme} from '../../ui/theme/theme';
import {Button,IconBtn,Input,T} from '../../ui/ui';
import {activateAccount,getSparkAccount,requiresAccount} from '../../cloud/auth/client';
const messages={
 'auth/requires-recent-login':'Sign in again with Google before adding a password.',
 'auth/user-mismatch':'Choose the Google account you used to sign in.',
 'auth/provider-already-linked':'This account already has a password.',
 'auth/link-unconfirmed':'Sign in again to check your account.',
 'auth/password-mismatch':'Passwords must match.',
 'auth/user-disabled':'This account has been disabled. Contact support.',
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
 'auth/network-request-failed':'Connection unavailable. Check your connection and try again.',
 'auth/popup-closed-by-user':'Sign-in was cancelled',
 'auth/popup-blocked':'Allow the sign-in popup in your browser and try again',
 'auth/account-exists-with-different-credential':'Sign in with your existing account method first',
 'auth/operation-not-allowed':'This sign-in method has not been enabled in Firebase',
 'auth/unauthorized-domain':'This web address is not authorized in Firebase',
 'auth/account-changed':'Account changed. Try again.',
 'auth/invalid-display-name':'Use at most 100 characters'
};
function Field({label,children}){return <View style={{gap:4}}><T muted size={12}>{label}</T>{children}</View>;}
function PasswordField({label,value,onChangeText,busy,placeholder}){
 const [shown,setShown]=useState(false);
 return <Field label={label}>
  <View style={{flexDirection:'row',alignItems:'center',gap:6}}>
   <Input style={{flex:1,minWidth:0}} value={value} onChangeText={onChangeText} editable={!busy}
    secure={!shown} sensitive accessibilityLabel={label} placeholder={placeholder}/>
   <IconBtn icon={shown?'eye-off':'eye'} label={(shown?'Hide ':'Show ')+label.toLowerCase()} onPress={()=>setShown(!shown)}/>
  </View>
 </Field>;
}

export function AccountGate({children}){
 const {c}=useTheme();
 const [state,setState]=useState({status:'restoring'});
 const required=requiresAccount();
 useEffect(()=>{
  if(!required)return;
  const client=activateAccount();
  if(!client.target?.live||!client.controller){
   setState({status:'invalid'});
   return;
  }
  const stop=client.controller.subscribe(setState);
  setState(client.controller.getState());
  return stop;
 },[required]);
 if(!required)return children;
 const {account,status}=state;
 if(account?.verified&&(status==='offline'||status==='verified')&&!state.offerPassword)
  return <View key={account.uid} style={{flex:1}}>{children}</View>;
 return <SafeAreaView style={{flex:1,backgroundColor:c.bg}}>
  <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={{flex:1}}>
   <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{flexGrow:1,justifyContent:'center',alignItems:'center',paddingHorizontal:18,paddingVertical:24}}>
    <View style={{width:'100%',maxWidth:408,gap:18}}>
     <View style={{flexDirection:'row',alignItems:'center',gap:10}}>
      <BoardMorph size={44} active={false}/><T weight="600" size={24}>Milvayo</T>
     </View>
     {status==='invalid'?<T>Account configuration unavailable. Contact support.</T>:
      status==='restoring'?<T muted>Restoring your session…</T>:
      <SparkAccount key={account?.uid||'signin'} hosted onboarding={state.offerPassword}/>}
    </View>
   </ScrollView>
  </KeyboardAvoidingView>
 </SafeAreaView>;
}

export default function SparkAccount({onContinueLocal,hosted=false,onboarding=false}){
 const {c}=useTheme();
 const [confirmation,setConfirmation]=useState('');
 const [client,setClient]=useState(null),[state,setState]=useState({status:'restoring',busy:false});
 const [mode,setMode]=useState(onboarding?'link':'signin'),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[name,setName]=useState(''),[notice,setNotice]=useState(''),[error,setError]=useState('');
 const [activated,setActivated]=useState(false);
 const pending=useRef(false);
 useEffect(()=>{
  const next=getSparkAccount();setClient(next);
  if(!next.controller)return;
  const update=value=>setState(value);
  const stop=next.controller.subscribe(update);update(next.controller.getState());return stop;
 },[activated]);
 const controller=client?.controller,account=state.account,busy=state.busy;
 const choose=next=>{setMode(next);setConfirmation('');setPassword('');setNotice('');setError('');};
 const run=async fn=>{
  if(pending.current)return;pending.current=true;setNotice('');setError('');
  try{const message=await fn();if(message)setNotice(message);}
  catch(e){setError(mode==='link'&&e?.code==='auth/email-already-in-use'?'Unable to link this email. Continue with the original sign-in method.':Object.hasOwn(messages,e?.code)?messages[e.code]:'Account operation failed. Try again.');}
  finally{setConfirmation('');setPassword('');pending.current=false;}
 };
 const submit=()=>run(async()=>{
  if((mode==='signup'||mode==='link')&&password!==confirmation)
   throw Object.assign(Error(),{code:'auth/password-mismatch'});
  if(mode==='link'){
   await controller.addPassword(password);
   choose('signin');
   return 'Password added.';
  }
  if(mode==='reset'){await controller.resetPassword(email);choose('signin');return 'If an account exists, Firebase will send password reset instructions.';}
  if(mode==='signup'){
   const result=await controller.signUp(email,password,name);setName('');
   return (result.verificationSent?'Verification email sent.':'Account created, but verification email could not be sent. Use Resend below.')+(!result.profileSaved?' Display name could not be saved.':'');
  }
  await controller.signIn(email,password);return '';
 });
 if(!hosted&&client?.inactive)return <View style={{gap:12}}>
  <Button label="Sign in" onPress={()=>{activateAccount();setActivated(true);}}/>
  <Button label="Continue locally" variant="ghost" onPress={()=>onContinueLocal?.()}/>
 </View>;
 const creating=mode==='signup'||mode==='link';
 const title=mode==='link'&&account?.verified?'Create a password':account&&!account.verified?'Verify your email':mode==='signup'?'Create account':mode==='reset'?'Reset your password':'Sign in';
 const passwords=<>
  <PasswordField label="Password" value={password} onChangeText={setPassword} busy={busy} placeholder={creating?'At least 8 characters':'Your password'}/>
  {creating?<PasswordField label="Confirm password" value={confirmation} onChangeText={setConfirmation} busy={busy} placeholder="Repeat your password"/>:null}
 </>;
 return <View style={{gap:10,minWidth:0}}>
  {hosted&&(!account?.verified||mode==='link')?<T weight="600" color={c.accentText} size={24}>{title}</T>:null}
  {client?.error?<T muted>{client.error}</T>:state.status==='restoring'?<T muted>Restoring account session…</T>:state.status==='unavailable'?<>
   <T muted>Session unavailable. Sign out and try again.</T>
   <Button label="Sign out" disabled={busy} onPress={()=>run(()=>controller.signOut().then(()=>''))}/>
  </>:account?.verified&&mode==='link'&&state.canAddPassword?<>
   <T>{account.email}</T>
   <T muted size={13}>Use this password or Google to sign in to the same account.</T>
   {passwords}
   <Button stretch label={busy?'Please wait…':'Create password'} disabled={busy||!password||!confirmation} onPress={submit}/>
   <Button label={onboarding?'Continue using Google only':'Cancel'} disabled={busy} variant="ghost" onPress={()=>{choose('signin');if(onboarding)controller.skipPassword();}}/>
  </>:account?<>
   <T weight="600">{account.displayName||account.email}</T>
   {account.displayName?<T muted>{account.email}</T>:null}
   <T muted size={13}>{state.status==='offline'?'Offline · Local workspace only':account.verified?'Signed in · Email verified':'Verify your email to use shared projects.'}</T>
   {!account.verified?<>
    <Button label="I’ve verified my email" disabled={busy} onPress={()=>run(async()=>await controller.refreshVerification()?'Email verified.':'Email is not verified yet. Open the link in your inbox first.')}/>
    <Button label="Resend verification email" variant="secondary" disabled={busy} onPress={()=>run(async()=>{await controller.resendVerification();return 'Verification email requested.';})}/>
   </>:null}
   {state.canAddPassword?<Button label="Add password" disabled={busy} onPress={()=>choose('link')}/>:null}
   {state.status==='offline'?<Button label="Reconnect" disabled={busy} onPress={()=>run(async()=>{await controller.refreshVerification();})}/>:null}
   {!hosted&&account.verified&&client.target?<T muted size={13}>Open Shared tasks in Tasks, or Shared time entries in Team capacity.</T>:null}
   <Button label={hosted?'Sign out':'Sign out and continue locally'} variant="secondary" disabled={busy} onPress={()=>run(async()=>{const cleared=await controller.signOut();setName('');setEmail('');choose('signin');if(cleared===false)return 'Signed out. Android could not clear the account selection. Check the account next time.';})}/>
  </>:<>
   {!hosted&&<T muted size={13}>{mode==='signup'?'Create an account':mode==='reset'?'Reset your password':'Sign in to your account'}</T>}
   {mode==='signup'?<Field label="Display name"><Input value={name} onChangeText={setName} editable={!busy} accessibilityLabel="Account display name" placeholder="Your name"/></Field>:null}
   <Field label="Email"><Input value={email} onChangeText={setEmail} editable={!busy} keyboardType="email-address" accessibilityLabel="Account email" placeholder="you@example.com"/></Field>
   {mode!=='reset'?passwords:null}
   <Button stretch label={busy?'Please wait…':mode==='signup'?'Create account':mode==='reset'?'Send reset email':'Sign in'} disabled={busy||!email.trim()||(mode!=='reset'&&!password)} onPress={submit}/>
   {mode!=='reset'?<>
    {state.googleAvailable?<Button stretch label="Continue with Google" variant="secondary" disabled={busy} onPress={()=>run(()=>controller.google())}/>:<T muted size={12}>Google sign-in is unavailable here. Use the signed Android test build or Web/PWA.</T>}
    {state.appleAvailable?<Button stretch label="Continue with Apple" variant="secondary" disabled={busy} onPress={()=>run(()=>controller.apple())}/>:null}
   </>:null}
   {mode==='signin'?<View style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between'}}>
    <Button label="Create account" variant="ghost" disabled={busy} onPress={()=>choose('signup')}/>
    <Button label="Forgot password?" variant="ghost" disabled={busy} onPress={()=>choose('reset')}/>
   </View>:<Button label="Back to sign in" variant="ghost" disabled={busy} onPress={()=>choose('signin')}/>}
   {!hosted&&<Button label="Continue locally without an account" variant="ghost" disabled={busy} onPress={()=>{choose('signin');setName('');setEmail('');onContinueLocal?.();}}/>}
  </>}
  {notice?<T accessibilityRole="alert" size={13}>{notice}</T>:null}
  {error?<T accessibilityRole="alert" size={13}>{error}</T>:null}
 </View>;
}
