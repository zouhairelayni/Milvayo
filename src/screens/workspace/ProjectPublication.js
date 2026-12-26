// /src/screens/workspace/ProjectPublication.js
import {useEffect,useRef,useState} from 'react';
import {View} from 'react-native';
import {Button,Input,T,downloadText} from '../../ui/ui';
import {inspectSparkPublication,openSparkPublication,prepareSparkPublication} from '../../cloud/spark/client';

export default function ProjectPublication({project,uid}) {
  const [report,setReport]=useState('');
  const [count,setCount]=useState(null);
  const [busy,setBusy]=useState(false);
  const [cancel,setCancel]=useState(false);
  const [target,setTarget]=useState('');
  const [member,setMember]=useState('');
  const [summary,setSummary]=useState(null);
  const active=useRef(true);
  const inFlight=useRef(false);
  useEffect(()=>{active.current=true;return ()=>{active.current=false;};},[]);
  function run(action) {
    if(inFlight.current)return;
    inFlight.current=true;
    setBusy(true);
    return Promise.resolve().then(action).catch(error=>{
      if(active.current)setReport(error.code==='permission-denied'?'Project access was denied.':error.message);
    }).finally(()=>{inFlight.current=false;if(active.current)setBusy(false);});
  }
  function inspect() {
    setCount(null);
    return run(()=>{
      const total=inspectSparkPublication(project);
      setCount(total);
      setReport(`${total} compatible records. The local project will stay on this device.`);
    });
  }
  function publish(resume) {
    return run(async()=>{
      const stage=await prepareSparkPublication(project,uid,{resume});
      if(!active.current)return;
      const {next,state}=await (resume?stage.progress().catch(error=>{
        if(error.code!=='permission-denied')throw error;
        return stage.begin();
      }):stage.begin());
      if(state==='aborting'||state==='aborted') throw Error('This publication was cancelled.');
      for(let index=next;index<stage.total;) {
        if(!active.current)return;
        const result=await stage.appendChunk(index);
        index=result.next;
        if(active.current)setReport(`Private migration: ${result.next} of ${stage.total} records verified.`);
      }
      if(!active.current)return;
      await stage.publish();
      if(active.current){setTarget(project.id);setReport('Shared copy published and verified.');}
    });
  }
  function stopPublication() {
    return run(async()=>{
      const stage=await prepareSparkPublication(project,uid,{resume:true});
      while(active.current) {
        const progress=await stage.abort();
        if(!active.current)return;
        if(progress.state==='aborted'){setCancel(false);setReport('Private migration cancelled. Local project retained.');return;}
        setReport(`Removing staged records: ${progress.next} remaining.`);
      }
    });
  }
  return <View style={{gap:8}}>
    {project?<View style={{gap:8}}>
      <T weight="600">Share {project.name}</T>
      <Button label="Check compatibility" variant="secondary" disabled={busy} onPress={inspect}/>
      {count!==null?<Button label="Publish verified copy" disabled={busy} onPress={()=>publish(false)}/>:null}
      <Button label="Resume staged publication" variant="ghost" disabled={busy} onPress={()=>publish(true)}/>
      {cancel?<Button label="Confirm cancellation" variant="danger" disabled={busy} onPress={stopPublication}/>:
        <Button label="Cancel staged publication" variant="ghost" disabled={busy} onPress={()=>setCancel(true)}/>}
    </View>:null}
    <Input accessibilityLabel="Published project ID" placeholder="Published project ID" value={target} editable={!busy}
      onChangeText={value=>{setTarget(value);setSummary(null);}}/>
    <Button label="Verify published project" variant="secondary" disabled={busy||!target.trim()} onPress={()=>run(async()=>{
      const value=await openSparkPublication(uid).readProject(target.trim());
      if(active.current)setSummary({name:value.project.name, tasks:value.project.tasks.length, own:value.state.ownerUid===uid});
    })}/>
    {summary?<View style={{gap:8}}>
      <T>{summary.name} · {summary.tasks} shared tasks</T>
      <Button label="Export verified JSON" variant="secondary" disabled={busy} onPress={()=>run(async()=>{
        const archive=await openSparkPublication(uid).exportProject(target.trim());
        if(active.current&&await downloadText('milvayo-'+target.trim()+'.json',JSON.stringify(archive),'application/json')) {
          if(active.current)setReport('Verified project exported.');
        }
      })}/>
      {summary.own?<View style={{gap:8}}>
        <Input accessibilityLabel="Verified viewer account ID" placeholder="Viewer account ID" editable={!busy} value={member} onChangeText={setMember}/>
        {[true,false].map(enabled=><Button key={String(enabled)} label={enabled?'Grant viewer access':'Revoke viewer access'}
          variant="ghost" disabled={busy||!member.trim()} onPress={()=>run(async()=>{
            await openSparkPublication(uid).grantViewer(target.trim(),member.trim(),enabled);
            if(active.current)setReport(enabled?'Viewer access granted.':'Viewer access revoked.');
          })}/>)}
      </View>:null}
    </View>:null}
    {report?<T accessibilityRole="alert" size={13}>{report}</T>:null}
  </View>;
}
