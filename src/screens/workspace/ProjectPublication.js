// /src/screens/workspace/ProjectPublication.js
const {syncNotice}=require('../../cloud/spark/outbox.cjs');
import {useEffect,useRef,useState} from 'react';
import {View} from 'react-native';
import {Button,Input,T,downloadText} from '../../ui/ui';
const {parseBackupJson,tooBig}=require('../../store/importFiles.cjs');
import {inspectSparkPublication,openSparkPublication,prepareSparkPublication} from '../../cloud/spark/client';

export default function ProjectPublication({project,uid,selection}) {
  const [report,setReport]=useState('');
  const [checked,setChecked]=useState(null);
  const [busy,setBusy]=useState(false);
  const [cancel,setCancel]=useState(false);
  const [target,setTarget]=useState(project?.id??'');
  const [member,setMember]=useState('');
  const [summary,setSummary]=useState(null);
  const [recovery,setRecovery]=useState(null);
  const [archiveText,setArchiveText]=useState('');
  const active=useRef(true);
  const inFlight=useRef(false);
  useEffect(()=>{active.current=true;return ()=>{active.current=false;};},[]);
  useEffect(()=>{
    if(!selection)return;
    setTarget(selection.id);
    setSummary(null);
    setRecovery(null);
    setCancel(false);
    setArchiveText('');
    setReport(selection.state==='published'?'Selected published snapshot. Verify it to open or export.'
      :'Selected private publication. Check recovery to see its status.');
  },[selection]);
  function run(action) {
    if(inFlight.current)return;
    inFlight.current=true;
    setBusy(true);
    return Promise.resolve().then(action).catch(error=>{
      if(!active.current)return;
      const code=error?.code;
      if(code==='permission-denied')setReport('Project access was denied.');
      else if(['unavailable','deadline-exceeded','resource-exhausted'].includes(code)) {
        setReport('Publication status is uncertain. Reconnect and check recovery before resuming.');
      } else setReport(syncNotice(error));
    }).finally(()=>{inFlight.current=false;if(active.current)setBusy(false);});
  }
  function inspect() {
    setChecked(null);
    return run(()=>{
      const total=inspectSparkPublication(project);
      setChecked(project);
      setReport(`${total} compatible records. The local project will stay on this device.`);
    });
  }
  function publish(resume, attach=false, editable=false) {
    return run(async()=>{
      if(attach&&tooBig(archiveText))throw Error('The recovery archive exceeds the 5 MB import limit.');
      const api=attach?openSparkPublication(uid):null;
      const current=attach?await api.recovery(target.trim()):null;
      if(current && current.state!=='importing') throw Error('Only a pending publication can be resumed.');
      if(!active.current)return;
      const stage=await prepareSparkPublication(project,uid,attach
        ? {resume:true,recovery:current,archive:parseBackupJson(archiveText)} : {resume,editable});
      try {
        if(!active.current)return;
        const {next,state}=await (resume?stage.progress().catch(error=>{
          if(attach||error?.code!=='permission-denied')throw error;
          return stage.begin();
        }):stage.begin());
        if(state==='aborted') throw Error('This publication was cancelled.');
        if(state==='aborting') throw Error('Cancellation is pending. Continue recovery by shared project ID.');
        for(let index=next;index<stage.total;) {
          if(!active.current)return;
          const result=await stage.appendChunk(index);
          index=result.next;
          if(active.current)setReport(`Private migration: ${index} of ${stage.total} records accepted.`);
        }
        if(!active.current)return;
        await stage.publish();
        if(active.current){
          setTarget(stage.projectId??project.id);
          setArchiveText('');
          setRecovery(null);
          setReport('Shared copy published and verified.');
        }
      } finally { await stage.close?.(); }
    });
  }
  function inspectRecovery() {
    return run(async()=>{
      const result=await openSparkPublication(uid).recovery(target.trim());
      if(!active.current)return;
      setRecovery(result);
      const messages={importing:`Pending publication. ${result.next} of ${result.total} records accepted.`,
        aborting:`Cancellation pending. ${result.next} records remain.`,
        aborted:'Publication cancelled. The local project and backup are retained.',
        published:'Publication is already shared.'};
      setReport(messages[result.state]);
    });
  }
  function stopPublication() {
    return run(async()=>{
      const api=openSparkPublication(uid);
      const current=await api.recovery(target.trim());
      if(current.migrationId!==recovery.migrationId)throw Error('Publication changed. Check its status again.');
      while(active.current) {
        const progress=await api.abortById(current.projectId,current.migrationId,{chunk:true});
        if(!active.current)return;
        if(progress.state==='aborted'){
          setCancel(false);
          setRecovery({...current,...progress});
          setReport('Private migration cancelled. Local project retained.');
          return;
        }
        setReport(`Removing staged records: ${progress.next} remaining.`);
      }
    });
  }
  function exportCopy(recover=false) {
    return run(async()=>{
      const archive=await openSparkPublication(uid).exportProject(target.trim(),{recover});
      if(active.current&&await downloadText('milvayo-'+target.trim()+'.json',JSON.stringify(archive),'application/json')) {
        if(active.current)setReport('Verified project exported.');
      }
    });
  }
  return <View style={{gap:8}}>
    {project?<View style={{gap:8}}>
      <T weight="600">Share {project.name}</T>
      <Button label="Check compatibility" variant="secondary" disabled={busy} onPress={inspect}/>
      {checked===project?<><Button label="Publish verified copy" disabled={busy} onPress={()=>publish(false)}/>
      <Button label="Publish editable task copy" variant="secondary" disabled={busy} onPress={()=>publish(false,false,true)}/></>:null}
      <Button label="Resume staged publication" variant="ghost" disabled={busy} onPress={()=>publish(true)}/>
    </View>:null}
    <Input accessibilityLabel="Shared project ID" placeholder="Shared project ID" value={target} editable={!busy}
      onChangeText={value=>{setTarget(value);setSummary(null);setRecovery(null);setCancel(false);setArchiveText('');}}/>
    <Button label="Check publication recovery" variant="secondary" disabled={busy||!target.trim()} onPress={inspectRecovery}/>
    {recovery?.state==='importing'?<View style={{gap:8}}>
      <Input accessibilityLabel="Original archive JSON" placeholder="Paste the original archive JSON" multiline
        value={archiveText} editable={!busy} onChangeText={setArchiveText}/>
      <Button label="Attach and resume original archive" disabled={busy||!archiveText.trim()} onPress={()=>publish(true,true)}/>
      {recovery.next===recovery.total?<Button label="Export verified private copy" variant="secondary"
        disabled={busy} onPress={()=>exportCopy(true)}/>:null}
    </View>:null}
    {recovery?.state==='importing'||recovery?.state==='aborting'?(
      cancel?<Button label="Confirm cancellation" variant="danger" disabled={busy} onPress={stopPublication}/>:
        <Button label="Cancel staged publication" variant="ghost" disabled={busy} onPress={()=>setCancel(true)}/>
    ):null}
    <Button label="Verify published project" variant="secondary" disabled={busy||!target.trim()} onPress={()=>run(async()=>{
      const value=await openSparkPublication(uid).readProject(target.trim());
      if(active.current)setSummary({name:value.project.name, tasks:value.project.tasks.length, own:value.state.ownerUid===uid});
    })}/>
    {!summary?<Button label="Verify and export shared project" variant="ghost" disabled={busy||!target.trim()} onPress={()=>exportCopy()}/>:null}
    {summary?<View style={{gap:8}}>
      <T>{summary.name} · {summary.tasks} shared tasks</T>
      <Button label="Export verified JSON" variant="secondary" disabled={busy} onPress={()=>exportCopy()}/>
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
