// /src/screens/workspace/SharedWork.js
import {useEffect,useRef,useState} from 'react';
import {Button,Sheet,T} from '../../ui/ui';
import {getSparkAccount} from '../../cloud/auth/client';
import SparkCollaboration from './SparkCollaboration';
import ProjectPublication from './ProjectPublication';

// Only a verified emulator account can mount a shared editor. No Firestore
// call or listener is made by this launcher on local, guest or live screens.
export default function SharedWork({active=true,timeOnly=false,localProject=null}) {
  const [account,setAccount]=useState(null);
  const [open,setOpen]=useState(false);
  const [snapshot,setSnapshot]=useState(null);
  const lastUid=useRef(null);
  useEffect(()=>{
    if(!active){setOpen(false);setAccount(null);return;}
    const client=getSparkAccount();
    if(!client?.emulator||!client.controller){setAccount(null);return;}
    const update=state=>{
      const uid=state.status==='verified'&&!state.busy?state.account?.uid:null;
      if(lastUid.current!==uid||!uid){setOpen(false);setSnapshot(null);}
      lastUid.current=uid;
      setAccount(uid||null);
    };
    const stop=client.controller.subscribe(update);
    update(client.controller.getState());
    return stop;
  },[active]);
  if(!active||!account)return null;
  const label=timeOnly?'Shared time entries':'Shared tasks';
  return <>
    <Button label={label} variant="secondary" onPress={()=>{setSnapshot(null);setOpen(true);}}/>
    {open?<Sheet visible onClose={()=>setOpen(false)} title={label} footer={<Button label="Done" onPress={()=>setOpen(false)}/>}>
      <T muted size={13}>Demo emulator only. Publishing a project requires explicit approval here.</T>
      {!timeOnly?<ProjectPublication key={account+':'+localProject?.id} uid={account} project={localProject} selection={snapshot}/>:null}
      <SparkCollaboration key={account} uid={account} timeOnly={timeOnly} onSnapshot={timeOnly?null:setSnapshot}/>
    </Sheet>:null}
  </>;
}
