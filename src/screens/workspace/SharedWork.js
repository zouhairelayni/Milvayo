// /src/screens/workspace/SharedWork.js
import {useEffect,useRef,useState} from 'react';
import {Button,Sheet,T} from '../../ui/ui';
import {getSparkAccount} from '../../cloud/auth/client';
import SparkCollaboration from './SparkCollaboration';
import ProjectPublication from './ProjectPublication';

// Only a verified shared account can mount a shared editor. No Firestore
// call or listener is made by this launcher on local or guest screens.
export default function SharedWork({active=true,timeOnly=false,localProject=null,governanceMode=null}) {
  const [account,setAccount]=useState(null);
  const [open,setOpen]=useState(false);
  const [snapshot,setSnapshot]=useState(null);
  const [closeBlocked,setCloseBlocked]=useState(false);
  const dismissalGuard=useRef(null);
  const lastUid=useRef(null);
  const [activation,wake]=useState(0);
 useEffect(()=>{
    if(!active){dismissalGuard.current=null;setCloseBlocked(false);setOpen(false);setAccount(null);return;}

  const client=getSparkAccount();
  if(client?.inactive)return client.subscribe(()=>wake(n=>n+1));
    if(!(client?.target||client?.emulator)||!client.controller){setAccount(null);return;}
    const update=state=>{
      const uid=state.status==='verified'&&!state.busy?state.account?.uid:null;
      if(lastUid.current!==uid||!uid){
        dismissalGuard.current=null;setCloseBlocked(false);setOpen(false);setSnapshot(null);
      }
      lastUid.current=uid;
      setAccount(uid||null);
    };
    const stop=client.controller.subscribe(update);
    update(client.controller.getState());
    return stop;
  },[active,activation]);
  function requestClose() {
    if(lastUid.current!==account)return;
    const guard=dismissalGuard.current;
    if(guard?.uid===account&&guard.blocks()) {
      setCloseBlocked(true);
      return;
    }
    setCloseBlocked(false);
    setOpen(false);
  }
  if(!active||!account)return null;
  const label=governanceMode?{projects:'Shared governance',delivery:'Shared delivery',discussion:'Shared discussion'}[governanceMode]:
    timeOnly?'Shared time entries':'Shared tasks';
  const Governance=open&&governanceMode?require('./SharedGovernance').default:null;
  return <>
    <Button label={label} variant="secondary" onPress={()=>{setSnapshot(null);setOpen(true);}}/>
    {open?<Sheet visible onClose={requestClose} title={label} footer={<>
      {closeBlocked?<T accessibilityRole="alert" size={13}>Save the draft for review or discard it. You can copy it first.</T>:null}
      <Button label="Done" onPress={requestClose}/>
    </>}>
      <T muted size={13}>{getSparkAccount().target?.live?'Live test':'Demo emulator'}. Local projects stay on this device. Publish explicitly, then edit the shared copy here to sync between devices.</T>
      {Governance?<Governance key={account} uid={account} mode={governanceMode} dismissalGuard={dismissalGuard}/>:<>
      {!timeOnly?<ProjectPublication key={account+':'+localProject?.id} uid={account} project={localProject} selection={snapshot}/>:null}
      <SparkCollaboration key={account} uid={account} dismissalGuard={dismissalGuard} timeOnly={timeOnly} onSnapshot={timeOnly?null:setSnapshot}/>
      </>}
    </Sheet>:null}
  </>;
}
