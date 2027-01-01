// /src/screens/workspace/SparkAccount.js
import {useEffect,useRef,useState} from 'react';
import {KeyboardAvoidingView,Platform,ScrollView,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Svg,{Path} from 'react-native-svg';
import BoardMorph from '../../components/brand/BoardMorph';
import {useTheme} from '../../ui/theme/theme';
import {Button,IconBtn,Input,T} from '../../ui/ui';
import {activateAccount,getSparkAccount,requiresAccount} from '../../cloud/auth/client';
const messages={
 'auth/requires-recent-login':'Confirm your current sign-in method or sign in again before linking.',
 'auth/user-mismatch':'Choose the Google account you used to sign in.',
 'auth/provider-already-linked':'This sign-in method is already linked.',
 'auth/link-unconfirmed':'Sign in again to check your account.',
 'auth/password-mismatch':'Passwords must match.',
 'auth/user-disabled':'This account has been disabled. Contact support.',
 'auth/user-token-expired':'Your session expired. Sign in again.',
 'auth/invalid-user-token':'Your session expired. Sign in again.',
 'auth/credential-already-in-use':'This credential belongs to another account. Accounts cannot be merged.' ,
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
function ProviderMark({apple,color}){
 return <Svg width={19} height={19} viewBox="0 0 24 24">
  {apple?<Path fill={color} d="M17.05 12.54c.03 3.52 3.09 4.69 3.12 4.71-.03.08-.49 1.67-1.61 3.31-1 1.42-2.03 2.84-3.65 2.87-1.6.03-2.12-.94-3.95-.94s-2.4.91-3.91.97c-1.57.06-2.77-1.56-3.78-2.98C1.22 17.57-.25 12.25 1.85 8.6c1.04-1.81 2.9-2.96 4.92-2.99 1.54-.03 3 1.03 3.94 1.03.94 0 2.7-1.27 4.55-1.08 1 .04 3.81.4 5.61 3.02-.14.09-3.85 1.6-3.82 3.96M15.58 3.8C16.42 2.78 17 .38 16.84 0c-1.24.05-2.75.83-3.64 1.87-.8.91-1.51 2.39-1.32 3.8 1.39.1 2.82-.7 3.7-1.87"/>:<>
   <Path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.09-1.92 3.27-4.75 3.27-8.1"/>
   <Path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-1 .66-2.27 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23"/>
   <Path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88Z"/>
   <Path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.2 1.64l3.15-3.15A11 11 0 0 0 2.18 7.06L5.84 9.9C6.71 7.3 9.14 5.38 12 5.38"/>
  </>}
 </Svg>;
}
const fieldStyle={minHeight:48,borderRadius:14,paddingHorizontal:14};
const centered={textAlign:'center'};
function Field({label,children}){return <View style={{gap:4}}><T muted size={12}>{label}</T>{children}</View>;}
function PasswordField({label,value,onChangeText,busy,placeholder}){
 const [shown,setShown]=useState(false);
 return <Field label={label}>
  <View style={{justifyContent:'center'}}>
   <Input style={{...fieldStyle,paddingRight:50}} value={value} onChangeText={onChangeText} editable={!busy}
    secure={!shown} sensitive accessibilityLabel={label} placeholder={placeholder}/>
   <View style={{position:"absolute",right:3}}><IconBtn inset icon={shown?'eye-off':'eye'} label={(shown?'Hide ':'Show ')+label.toLowerCase()} onPress={()=>setShown(!shown)}/></View>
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
 const workspace=scope=>typeof children==='function'?children(Object.freeze(scope)):children;
 if(!required)return workspace({projectId:process.env.EXPO_PUBLIC_MILVAYO_FIREBASE_PROJECT_ID||'local',uid:'guest'});
 const {account,status}=state;
 if(account?.verified&&(status==='offline'||status==='verified')&&!state.offerPassword)
  return <View key={account.uid} style={{flex:1}}>{workspace({projectId:state.projectId,uid:account.uid,private:true})}</View>;
 return <SafeAreaView style={{flex:1,backgroundColor:c.bg}}>
  <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={{flex:1}}>
   <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{flexGrow:1,justifyContent:'center',alignItems:'center',paddingHorizontal:18,paddingVertical:24}}>
    <View style={{width:'100%',maxWidth:420,gap:22}}>
     <View style={{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:10}}>
      <BoardMorph size={44} active={false}/><T weight="600" size={24}>Milvayo</T>
     </View>
     {status==='invalid'?<T>Account configuration unavailable. Contact support.</T>:
      status==='restoring'?<T style={centered} muted>Restoring your session…</T>:
      <SparkAccount key={account?.uid||'signin'} hosted onboarding={state.offerPassword}/>}
    </View>
   </ScrollView>
  </KeyboardAvoidingView>
 </SafeAreaView>;
}

export default function SparkAccount({onContinueLocal,hosted=false,onboarding=false}){
 const {c}=useTheme();
 // Apple consent stays testable until the Services ID is configured.
 const deferApple=process.env.NODE_ENV==='production';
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
  <Button auth={hosted} stretch label="Sign in" onPress={()=>{activateAccount();setActivated(true);}}/>
  <Button auth={hosted} stretch label="Continue locally" variant="ghost" onPress={()=>onContinueLocal?.()}/>
 </View>;
 const creating=mode==='signup'||mode==='link';
 const title=mode==='link'&&account?.verified?'Create a password':account&&!account.verified?'Verify your email':mode==='signup'?'Create account':mode==='reset'?'Reset your password':'Sign in';
 const passwords=<>
  <PasswordField label="Password" value={password} onChangeText={setPassword} busy={busy} placeholder={creating?'At least 8 characters':'Your password'}/>
  {creating?<PasswordField label="Confirm password" value={confirmation} onChangeText={setConfirmation} busy={busy} placeholder="Repeat your password"/>:null}
 </>;
 return <View style={{gap:10,minWidth:0}}>
  {hosted&&(!account?.verified||mode==='link')?<T weight="600" style={centered} size={21}>{title}</T>:null}
  {client?.error?<T muted>{client.error}</T>:state.status==='restoring'?<T style={centered} muted>Restoring account session…</T>:state.status==='unavailable'?<>
   <T muted>Session unavailable. Sign out and try again.</T>
   <Button auth={hosted} stretch label="Sign out" disabled={busy} onPress={()=>run(()=>controller.signOut().then(()=>''))}/>
  </>:account?.verified&&mode==='link'&&state.canAddPassword?<>
   <T style={centered}>{account.email}</T>
   <T style={centered} muted size={13}>Use this password or Google to sign in to the same account.</T>
   {passwords}
   <Button auth={hosted} stretch label={busy?'Please wait…':'Create password'} disabled={busy||!password||!confirmation} onPress={submit}/>
   <Button auth={hosted} stretch label={onboarding?'Continue using Google only':'Cancel'} disabled={busy} variant="ghost" onPress={()=>{choose('signin');if(onboarding)controller.skipPassword();}}/>
  </>:account?<>
   <T style={centered} weight="600">{account.displayName||account.email}</T>
   {account.displayName?<T muted>{account.email}</T>:null}
   <T style={centered} muted size={13}>{state.status==='offline'?'Offline · Local workspace only':account.verified?'Signed in · Email verified':'Verify your email to use shared projects.'}</T>
   {!account.verified?<>
    <Button auth={hosted} stretch label="I’ve verified my email" disabled={busy} onPress={()=>run(async()=>await controller.refreshVerification()?'Email verified.':'Email is not verified yet. Open the link in your inbox first.')}/>
    <Button auth={hosted} stretch label="Resend verification email" variant="secondary" disabled={busy} onPress={()=>run(async()=>{await controller.resendVerification();return 'Verification email requested.';})}/>
   </>:null}
   {state.status==='verified'&&client.target?.live?<View style={{gap:8}}>
    <T weight="600">Sign-in methods</T>
    {state.methods?.includes('password')?<T>Email/password · Linked</T>:null}
    {[['google.com','Google',state.googleAvailable],['apple.com','Apple',state.appleAvailable]].filter(([id])=>id!=='apple.com'||!deferApple||state.methods?.includes(id)).map(([id,label,available])=>
     state.methods?.includes(id)?<T key={id}>{label} · Linked</T>:!available?<T key={id}>{label} · Connect on Web</T>:
     mode===id?<View key={id} style={{gap:8}}>
      <T>Allow {label} to sign in to this account? {id==='apple.com'?'This associates your Apple identity, including a private relay email, with your Milvayo account.':''}</T>
      {state.methods?.includes('password')?<PasswordField label="Current password" value={password} onChangeText={setPassword} busy={busy} placeholder="Only if asked to confirm"/>:null}
      <Button stretch label="Confirm connection" disabled={busy} onPress={()=>run(async()=>{await controller.connectProvider(id,true,password);choose('signin');return label+' linked.';})}/>
      <Button stretch label="Cancel" variant="ghost" disabled={busy} onPress={()=>choose('signin')}/>
     </View>:<Button key={id} stretch label={'Connect '+label} variant="secondary" disabled={busy} onPress={()=>choose(id)}/>)}
   </View>:null}
   {state.canAddPassword?<Button auth={hosted} stretch label="Add password" disabled={busy} onPress={()=>choose('link')}/>:null}
   {state.status==='offline'?<Button auth={hosted} stretch label="Reconnect" disabled={busy} onPress={()=>run(async()=>{await controller.refreshVerification();})}/>:null}
   {!hosted&&account.verified&&client.target?<T muted size={13}>Open Shared tasks in Tasks, or Shared time entries in Team capacity.</T>:null}
   <Button auth={hosted} stretch label={hosted?'Sign out':'Sign out and continue locally'} variant="secondary" disabled={busy} onPress={()=>run(async()=>{const cleared=await controller.signOut();setName('');setEmail('');choose('signin');if(cleared===false)return 'Signed out. Android could not clear the account selection. Check the account next time.';})}/>
  </>:<>
   {!hosted&&<T muted size={13}>{mode==='signup'?'Create an account':mode==='reset'?'Reset your password':'Sign in to your account'}</T>}
   {mode==='signup'?<Field label="Display name"><Input style={fieldStyle} value={name} onChangeText={setName} editable={!busy} accessibilityLabel="Account display name" placeholder="Your name"/></Field>:null}
   <Field label="Email"><Input style={fieldStyle} value={email} onChangeText={setEmail} editable={!busy} keyboardType="email-address" accessibilityLabel="Account email" placeholder="you@example.com"/></Field>
   {mode!=='reset'?passwords:null}
   <Button auth={hosted} stretch label={busy?'Please wait…':mode==='signup'?'Create account':mode==='reset'?'Send reset email':'Sign in'} disabled={busy||!email.trim()||(mode!=='reset'&&!password)} onPress={submit}/>
   {mode!=='reset'?<>
    {state.googleAvailable?<Button auth={hosted} stretch providerMark={<ProviderMark/>} label="Continue with Google" variant="secondary" disabled={busy} onPress={()=>run(()=>controller.google())}/>:<T muted size={12}>Google sign-in is unavailable here. Use the signed Android test build or Web/PWA.</T>}
    {!deferApple&&state.appleAvailable?<Button auth={hosted} stretch providerMark={<ProviderMark apple color={c.ink}/>} label="Continue with Apple" variant="secondary" disabled={busy} onPress={()=>run(()=>controller.apple())}/>:null}
   </>:null}
   {mode==='signin'?<View style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',columnGap:8}}>
    <Button auth={hosted} stretch label="Create account" variant="ghost" disabled={busy} onPress={()=>choose('signup')}/>
    <Button auth={hosted} stretch label="Forgot password?" variant="ghost" disabled={busy} onPress={()=>choose('reset')}/>
   </View>:<Button auth={hosted} stretch label="Back to sign in" variant="ghost" disabled={busy} onPress={()=>choose('signin')}/>}
   {!hosted&&<Button auth={hosted} stretch label="Continue locally without an account" variant="ghost" disabled={busy} onPress={()=>{choose('signin');setName('');setEmail('');onContinueLocal?.();}}/>}
  </>}
  {notice?<T style={centered} accessibilityRole="alert" size={13}>{notice}</T>:null}
  {error?<T style={centered} accessibilityRole="alert" color={c.danger} size={13}>{error}</T>:null}
 </View>;
}
