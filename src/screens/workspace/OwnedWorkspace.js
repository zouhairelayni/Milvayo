// /src/screens/workspace/OwnedWorkspace.js
import {useEffect,useRef,useState} from 'react';
import {ScrollView,KeyboardAvoidingView,Platform} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Button,T} from '../../ui/ui';
import {useTheme} from '../../ui/theme/theme';
import {getSparkAccount} from '../../cloud/auth/client';
import SparkCollaboration from './SparkCollaboration';

export default function OwnedWorkspace({uid,leave,storage}){
 const {c}=useTheme();
 const [verified,setVerified]=useState(false);
 useEffect(()=>{
  const {controller,target}=getSparkAccount();
  if(!target?.live||!controller)return;
  const update=s=>setVerified(s.status==='verified'&&s.account?.uid===uid&&!s.busy);
  update(controller.getState());
  return controller.subscribe(update);
 },[uid]);
 const guard=useRef(null);
 const [notice,setNotice]=useState('');
 async function local(){
  if(guard.current?.blocks())return setNotice('Save or discard the draft before switching.');
  if(!await leave())setNotice('Could not switch workspace. Try again.');
 }
 return <SafeAreaView style={{flex:1,backgroundColor:c.bg}}>
  <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}>
   <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:16,gap:12,width:'100%',maxWidth:760,alignSelf:'center'}}>
    <T weight="600" size={20}>My cloud workspace</T>
    <Button variant="secondary" label="Return to device workspaces" onPress={local}/>
    {notice?<T accessibilityRole="alert">{notice}</T>:null}
    {verified?<SparkCollaboration uid={uid} personal storage={storage} dismissalGuard={guard}/>:
      <T muted>Waiting for verified access. Pending work stays on this device. If offline, reconnect from Account settings.</T>}
   </ScrollView>
  </KeyboardAvoidingView>
 </SafeAreaView>;
}
