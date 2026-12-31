// /src/screens/workspace/SharedGovernance.js
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {View} from 'react-native';
import {Button,Card,Input,Segmented,T,downloadText} from '../../ui/ui';
import {openSparkCollaboration} from '../../cloud/spark/client';
import {importBoardFile} from '../../canvas/importBoardFile';
import {DOC_BY_KEY} from '../../governance/pm';
const {id:makeLocalId}=require('../../domain/model.cjs');
const {syncNotice,pausedNotice}=require('../../cloud/spark/outbox.cjs');
const {incarnation,id:documentId}=require('../../cloud/spark/model.cjs');
const {schemas,governanceKey,normalizeIntent,knownStaleGovernance,governanceBudgetSummary,pmFieldId}=require('../../cloud/spark/governanceModel.cjs');
const {initialDelivery,normalizeDeliveryIntent,releaseReady}=require('../../cloud/spark/governanceDelivery.cjs');
const {pmFields}=require('../../cloud/spark/governanceSchemas.cjs');
const {verifyGovernanceBackup,MAX_BYTES}=require('../../cloud/spark/governanceBackup.cjs');
const {sprintHistory}=require('../../cloud/spark/governanceSprint.cjs');

const types={
  projects:['info','risk','wbs','pm-doc','budget-config','budget-line','phase','schema','api','playbook','change'],
  delivery:['sprint','release','phase','reminder'],
  discussion:['message'],
};
const labels={info:'Project information',risk:'Risks',wbs:'Work breakdown','pm-doc':'PMI documents',
  'budget-config':'Budget settings','budget-line':'Budget lines',phase:'Phases',schema:'Schemas',api:'API contracts',
  playbook:'Playbooks',change:'Change log',sprint:'Sprints',release:'Releases',reminder:'Reminders',message:'Discussion'};
const announced=message=><T accessibilityRole="alert" size={13}>{message}</T>;
const roleAllowsEdit=role=>['owner','manager','contributor'].includes(role);
const mergeRows=(previous,current,key)=>[...new Map([...previous,...current].map(row=>[key(row),row])).values()];
const recordKey=(kind,id)=>kind==='task'?'task-'+id:governanceKey(kind,id);
const rowKey=row=>recordKey(row.kind,row.id);
const moderator=role=>['owner','manager'].includes(role);

function defaultValue(shape){
 if(typeof shape==='number'||typeof shape==='string')return shape==='flag'?false:'';
 return shape[0];
}

function Field({name,value,shape,onChange}){
 const numeric=Array.isArray(shape)&&typeof shape[0]==='number';
 if(Array.isArray(shape)&&!numeric)return <View style={{gap:6}}><T muted>{name}</T>
  <Segmented value={value} options={shape.map(option=>({value:option,label:option}))} onChange={onChange}/></View>;
 if(shape==='flag')return <Button label={name+(value?' · Yes':' · No')} variant="secondary" onPress={()=>onChange(!value)}/>;
 return <View style={{gap:6}}><T muted>{name}</T><Input accessibilityLabel={name}
  keyboardType={numeric?'number-pad':'default'} multiline={typeof shape==='number'&&shape>=500}
  value={String(value??'')} onChangeText={next=>onChange(numeric&&/^\d+$/.test(next)?Number(next):next)}/></View>;
}

function newRecord(kind,uid){
 if(kind==='wbs')return {name:'',owner:'',hours:0,note:'',parent:'w0',depth:1,activeChildCount:0};
 if(kind==='sprint')return {name:'',goal:'',start:'',end:'',state:'planned',startedAt:null,completedAt:null,
  members:{},total:0,remaining:0,history:{}};
 if(kind==='release')return {name:'',status:'Planned',repo:'',version:'',mainSha:'',notes:'',members:{},
  total:0,ready:0,lastReleasedAt:null};
 if(kind==='message')return {body:'',taskId:'',taskEpoch:0,mentions:[],actorUid:uid,parentMessageId:'',parentEpoch:0};
 return Object.fromEntries(Object.entries(schemas[kind]).map(([key,shape])=>[key,defaultValue(shape)]));
}
const visibleFields={
 sprint:{name:-100,goal:1200,start:'date',end:'date'},
 release:{name:-180,status:['Planned','Testing','Ready','Released'],repo:120,version:40,mainSha:120,notes:3000},
 wbs:{name:-300,owner:120,hours:[0,10000000],note:2000},
 message:{body:-4000},
 reminder:{date:'date-required',note:500,done:'flag'},
};

export default function SharedGovernance({uid,mode,dismissalGuard}){
 const api=useMemo(()=>openSparkCollaboration(uid),[uid]);
 const [approvedId,setApprovedId]=useState('');
 const [projects,setProjects]=useState([]),[nextProject,setNextProject]=useState(null),[selected,setSelected]=useState(null);
 const [backup,setBackup]=useState(null),[preference,setPreference]=useState(undefined);
 const [taskMode,setTaskMode]=useState(false),[tasks,setTasks]=useState([]);
 const [family,setFamily]=useState(types[mode][0]),[rows,setRows]=useState([]),[cursor,setCursor]=useState(),
  [taskCursor,setTaskCursor]=useState(),[archivedFields,setArchivedFields]=useState(false),
  [verified,setVerified]=useState(false),[draft,setDraft]=useState(null),[notice,setNotice]=useState(''),
  [busy,setBusy]=useState(false),[journal,setJournal]=useState([]),[pending,setPending]=useState({});
 const mounted=useRef(false), active=useRef(null), running=useRef(false), privateDraft=useRef(null),
  verifiedRows=useRef([]), verifiedTasks=useRef([]), named=useRef(new Map()), fullGovernancePage=useRef(false);
 const authoritative=(kind,id)=>{
  const page=(kind==='task'?verifiedTasks.current:verifiedRows.current).find(row=>row.id===id&&(kind==='task'||row.kind===kind));
  const record=named.current.get(recordKey(kind,id));
  return record&&(!page||record.revision>page.revision)?record:page;
 };
 const waiting=(kind,id)=>!!pending[recordKey(kind,id)];
 const editableRecord=(kind,id)=>verified&&!!authoritative(kind,id)&&!waiting(kind,id);
 const guard=useMemo(()=>({uid,blocks:()=>running.current||!!privateDraft.current}),[uid]);
 useLayoutEffect(()=>{
  dismissalGuard.current=guard;
  return()=>{if(dismissalGuard.current===guard)dismissalGuard.current=null;};
 },[dismissalGuard,guard]);
 function changeDraft(value){privateDraft.current=value;setDraft(value);}
 useEffect(()=>{
  mounted.current=true;
  return()=>{
   mounted.current=false;
   const opened=active.current;
   active.current=null;
   void opened?.session.close();
  };
 },[]);

 async function run(action){
  if(running.current)return;
  running.current=true;setBusy(true);setNotice('');
  try{await action();}
  catch(error){if(mounted.current)setNotice(syncNotice(error));}
  finally{running.current=false;if(mounted.current)setBusy(false);}
 }
 async function list(after=null){
  let namedId;
  if(api.live){
   try{namedId=documentId(approvedId.trim());}
   catch{return setNotice('Enter a valid approved project ID.');}
  }
  const page=await api.listProjects(api.live?{namedId}:{after});
  setProjects(old=>[...(after?old:[]),...page.rows.filter(project=>project.editVersion===1)]);
  setNextProject(api.live?null:page.nextCursor);
 }
 function confirm(records){
  setPending(old=>{
   const next={...old};
   for(const {kind,id,revision} of records){
    const key=recordKey(kind,id);
    if(next[key]!==undefined&&revision>=next[key])delete next[key];
   }
   return next;
  });
 }
 function clearPage(){
  setVerified(false);
  verifiedRows.current=[];verifiedTasks.current=[];
  named.current.clear();
  fullGovernancePage.current=false;
 }
 function accessFailure(value,error){
  if(active.current!==value)return;
  value.session.stopObserving?.();
  clearPage();
  setRows([]);setTasks([]);setProjects([]);setNextProject(null);setCursor(undefined);setTaskCursor(undefined);
  setSelected(null);setPreference(undefined);setNotice(syncNotice(error));
 }
 function watch(value,after){
  clearPage();
  value.session.listenGovernancePage(page=>{
   if(active.current!==value||page.fromCache||page.hasPendingWrites)return;
   verifiedRows.current=page.rows;
   fullGovernancePage.current=after===undefined&&page.complete===true;
   setRows(old=>mergeRows(old,page.rows,rowKey));
   setJournal(value.session.journal());setCursor(page.after);setVerified(true);
   confirm(page.rows);
  },error=>accessFailure(value,error),after);
 }
 async function verifyRecord(kind,id){
  const value=active.current;
  if(!value||!verified)return;
  let row;
  try{row=await value.session.verifyGovernanceRecord(kind,id);}
  catch(error){if(error.code==='permission-denied')accessFailure(value,error);throw error;}
  if(active.current!==value)return;
  const key=recordKey(kind,id);
  named.current.set(key,row);
  if(row){
   if(kind==='task')setTasks(old=>mergeRows(old,[row],item=>item.id));
   else setRows(old=>mergeRows(old,[row],rowKey));
   confirm([{kind,id,revision:row.revision}]);
  }
 }
 async function preferenceAction(action,message){
  const value=active.current;
  if(!value||!verified||value.session.journal().length)return;
  const old=preference??await value.session.readGovernancePreference();
  const base=old?{watching:old.watching,lastReadId:old.lastReadId,lastReadAt:old.lastReadAt}:
   {watching:false,lastReadId:'',lastReadAt:null};
  const desired=action==='watch'?{...base,watching:!base.watching}:{...base,lastReadId:message.id,lastReadAt:message.createdAt};
  const intent={kind:'governance-preference',actor:uid,projectId:value.project.id,action,base,desired,
   revision:old?.revision??0,projectEpoch:incarnation(value.project.lifecycle).epoch,mutationId:makeLocalId('preference')};
  await value.session.enqueue(intent);
  await flush(value);
 }
 async function select(entry){
  if(privateDraft.current)throw Error('Save or discard the current draft before switching projects');
  const previous=active.current;
  active.current=null;
  await previous?.session.close();
  clearPage();setPreference(undefined);setBackup(null);
  setSelected(null);setTaskMode(false);setTasks([]);setRows([]);setPending({});setCursor(undefined);setTaskCursor(undefined);
  setArchivedFields(false);setJournal([]);
  if(!mounted.current||!entry)return;
  const project=await api.openProject(entry.id,{includeMembers:mode==='discussion'});
  if(!mounted.current)return;
  if(project.editVersion!==1)throw Error('This project is no longer an editable shared copy');
  const session=await api.openTaskSync(entry.id,1);
  if(!mounted.current){await session.close();return;}
  try{
   const value={project:{...entry,...project},session};
   session.observeProject(value.project);
   active.current=value;setSelected(value.project);watch(value);
  }catch(error){await session.close();throw error;}
 }

 function watchTasks(value,after=null){
  clearPage();
  value.session.listenPage(page=>{
   if(active.current!==value||page.fromCache||page.hasPendingWrites)return;
   verifiedTasks.current=page.rows;setTasks(old=>mergeRows(old,page.rows,task=>task.id));setVerified(true);
   confirm(page.rows.map(row=>({kind:'task',id:row.id,revision:row.revision})));
   setJournal(value.session.journal());setTaskCursor(page.nextCursor??undefined);
  },error=>accessFailure(value,error),{retainPrivateDraft:true,pageLimit:100,after});
 }
 function switchDelivery(showTasks){
  const value=active.current;
  if(!value||privateDraft.current)return;
  setTaskMode(showTasks);
  if(showTasks)watchTasks(value);
  else watch(value);
 }
 function beginDelivery(task,action='patch'){
  const value=active.current;
  if(!value||task.projectId!==value.project.id||privateDraft.current||value.session.journal().length||!editableRecord('task',task.id))return;
  task=authoritative('task',task.id);
  const base={status:task.status,delivery:task.delivery??initialDelivery};
  const data=action==='patch'?base:{status:'Done',delivery:{...base.delivery,verified:true,merged:action==='merge'}};
  const peerBasis={};
  for(const type of ['phase','sprint','release']){
   const recordId=base.delivery[type+'Id'];
   const row=recordId&&authoritative(type,recordId);
   if(row&&!waiting(type,recordId))peerBasis[type+'-'+recordId]={revision:row.revision,epoch:incarnation(row.lifecycle).epoch};
  }
  changeDraft({kind:'delivery',recordId:task.id,existing:task,base,data,action,peerBasis,
   projectId:value.project.id,projectEpoch:incarnation(value.project.lifecycle).epoch,mutationId:makeLocalId('delivery-op')});
 }
 function makeDelivery(value){
  const data=value.action==='patch'?{...value.data,delivery:{...value.data.delivery,verified:false,merged:false}}:value.data;
  const peers={},releasePeers={};
  for(const type of ['sprint','release']){
   const from=value.base.delivery[type+'Id'],to=data.delivery[type+'Id'];
   const relevant=type==='sprint'?(value.base.status==='Done')!==(data.status==='Done'):
    releaseReady(value.base)!==releaseReady(data);
   if(from===to&&!relevant)continue;
   for(const key of new Set([from,to].filter(Boolean))){
    const basis=value.peerBasis[type+'-'+key];
    if(!basis)throw Error('Load the linked '+type+' before editing its delivery proof');
    (type==='sprint'?peers:releasePeers)[key]=basis;
   }
  }
  return normalizeDeliveryIntent({kind:'delivery',projectId:value.projectId,actor:uid,taskId:value.recordId,
   mutationId:value.mutationId,projectEpoch:value.projectEpoch,taskEpoch:incarnation(value.existing.lifecycle).epoch,
   action:value.action,revision:value.existing.revision,before:value.base,desired:data,peers,releasePeers});
 }
 function begin(kind,existing=null,action='patch',section=null){
  const value=active.current;
  if(!verified||!value||privateDraft.current||value.session.journal().length)return;
  if(existing){
   if(existing.projectId&&existing.projectId!==value.project.id||!editableRecord(kind,existing.id))return;
   existing=authoritative(kind,existing.id);
  }
  const data=existing?.data??(section?section.data:newRecord(kind,uid));
  const recordId=existing?.id??section?.id??(['info','budget-config'].includes(kind)?'main':
   kind==='pm-doc'?'businessCase':makeLocalId('record'));
  const parent=kind==='wbs'&&data.parent!=='w0'?authoritative('wbs',data.parent):null;
  const task=kind==='reminder'?tasks.find(row=>row.id===data.taskId):null;
  const priorRefs=existing&&['message','reminder'].includes(kind)?existing.lastMutation.references:undefined;
  changeDraft({kind,recordId,existing,data,action:existing?action:'create',mutationId:makeLocalId('governance-op'),
   projectId:value.project.id,projectEpoch:incarnation(value.project.lifecycle).epoch,
   references:section?.references??priorRefs??(parent?{['wbs-'+parent.id]:incarnation(parent.lifecycle).epoch}:task?{['task-'+task.id]:incarnation(task.lifecycle).epoch}:{}),
   parents:section?.parents??(parent&&action!=='patch'?{[parent.id]:parent.revision}:{})});
 }
 async function linkTask(value){
  const open=active.current;
  const task=await api.getTask(open.project.id,value.taskLookup,1);
  if(active.current!==open||privateDraft.current!==value)return;
  if(!task||incarnation(task.lifecycle).state!=='active')throw Error('The task is unavailable in this shared project');
  const epoch=incarnation(task.lifecycle).epoch;
  const references={...value.references};
  delete references['task-'+value.data.taskId];
  references['task-'+task.id]=epoch;
  changeDraft({...value,references,data:{...value.data,taskId:task.id,...(value.kind==='message'?{taskEpoch:epoch}:{})}});
 }
 function reply(row){
  const epoch=incarnation(row.lifecycle).epoch;
  const data={...newRecord('message',uid),parentMessageId:row.id,parentEpoch:epoch,
   taskId:row.data.taskId,taskEpoch:row.data.taskEpoch};
  const references={['message-'+row.id]:epoch};
  if(data.taskId)references['task-'+data.taskId]=data.taskEpoch;
  begin('message',null,'create',{id:makeLocalId('record'),data,references});
 }
 function makeIntent(value){
  if(value.kind==='delivery')return makeDelivery(value);
  const {kind,recordId,existing,data,action,mutationId,projectId,projectEpoch,references,parents}=value;
  return normalizeIntent({kind:'governance',projectId,actor:uid,mutationId,projectEpoch,recordKind:kind,recordId,
   revision:existing?.revision??0,epoch:incarnation(existing?.lifecycle).epoch,action,base:existing?.data??null,desired:data,
   references,...(kind==='wbs'?{parents}:{}),...(value.controlRevision!==undefined?{controlRevision:value.controlRevision}:{})});
 }
 function unavailable(value,intent){
  if(!verified||value.project.id!==intent.projectId||incarnation(value.project.lifecycle).epoch!==intent.projectEpoch)return true;
  if(intent.kind==='delivery'){
   const task=authoritative('task',intent.taskId);
   if(!task||waiting('task',intent.taskId)||task.revision!==intent.revision||incarnation(task.lifecycle).epoch!==intent.taskEpoch)return true;
   const phaseId=intent.desired.delivery.phaseId;
   if(phaseId&&phaseId!==intent.before.delivery.phaseId){
    const phase=authoritative('phase',phaseId);
    if(!phase||waiting('phase',phaseId)||incarnation(phase.lifecycle).epoch!==intent.desired.delivery.phaseEpoch)return true;
   }
   return [['sprint',intent.peers],['release',intent.releasePeers]].some(([kind,peers])=>
    Object.entries(peers).some(([key,basis])=>{
     const row=authoritative(kind,key);
     return !row||waiting(kind,key)||row.revision!==basis.revision||incarnation(row.lifecycle).epoch!==basis.epoch;
    }));
  }
  const record=authoritative(intent.recordKind,intent.recordId);
  if(waiting(intent.recordKind,intent.recordId)||intent.action!=='create'&&!record)return true;
  if(intent.recordKind==='wbs'&&Object.keys(intent.parents??{}).some(id=>!editableRecord('wbs',id)))return true;
  if(intent.recordKind==='pm-field'){
   const header=authoritative('pm-doc',intent.desired.docKey);
   if(!header||waiting('pm-doc',header.id)||header.data.status==='Approved'&&!moderator(value.project.role))return true;
  }
  const current=mergeRows([...named.current.values()].filter(row=>row?.kind&&row.kind!=='task'),verifiedRows.current,rowKey);
  return knownStaleGovernance(intent,value.project,current);
 }
 async function flush(value,explicitRetry=false){
  const item=value.session.journal()[0];
  let result,nextJournal;
  try{result=await value.session.flushOne({explicitRetry});}
  finally{
   if(active.current===value){
    nextJournal=value.session.journal();
    setJournal(nextJournal);
   }
  }
  if(active.current!==value)return;
  if(result.outcome==='paused')return setNotice(pausedNotice);
  if(result.outcome==='review'){
   if(nextJournal[0]?.error==='permission-denied'){
    accessFailure(value,Error('Shared access changed. Reopen the project to verify permissions.'));
   }else setNotice('Review the original edit before retrying.');
   return;
  }
  if(!result.revision||!item)return;
  if(item.intent.kind==='governance-preference'){
   setPreference({...item.intent.desired,revision:result.revision});
   return;
  }
  const records=result.revisions??(item.intent.kind==='governance'?
   [{kind:item.intent.recordKind,id:item.intent.recordId,revision:result.revision}]:[]);
  const unconfirmed=records.filter(({kind,id,revision})=>!(authoritative(kind,id)?.revision>=revision));
  setPending(old=>{
   const next={...old};
   for(const {kind,id,revision} of unconfirmed){
    const key=recordKey(kind,id);
    next[key]=Math.max(next[key]??0,revision);
   }
   return next;
  });
 }
 async function save(review=false){
  const value=active.current;
  if(!value||!draft)return;
  const intent=makeIntent(draft);
  if(review||unavailable(value,intent)){
   await value.session.retainDraft([intent]);
   if(active.current===value){changeDraft(null);setJournal(value.session.journal());}
   return;
  }
  await value.session.enqueue(intent);
  if(active.current===value){changeDraft(null);setJournal(value.session.journal());await flush(value);}
 }
 async function transition(row,action){
  const value=active.current;
  if(!value||!moderator(value.project.role)||privateDraft.current||value.session.journal().length||
    !editableRecord('sprint',row.id))return;
  const control=value.session.sprintControlBasis();
  if(control===undefined)return;
  row=authoritative('sprint',row.id);
  if((control?.activeId??'')!==(action==='start'?'':row.id))return;
  const intent=makeIntent({kind:'sprint',recordId:row.id,existing:row,data:row.data,action,
   mutationId:makeLocalId('governance-op'),projectId:value.project.id,projectEpoch:incarnation(value.project.lifecycle).epoch,
   references:{},controlRevision:control?.revision??0});
  await value.session.enqueue(intent);
  await flush(value);
 }
 function pmSection(header,sectionKey,item=null,action='patch'){
  if(!editableRecord('pm-doc',header.id))return;
  header=authoritative('pm-doc',header.id);
  if(incarnation(header.lifecycle).state!=='active'||
    header.data.status==='Approved'&&!moderator(selected.role)||
    action!=='patch'&&!moderator(selected.role))return;
  const section=pmFields[header.id][sectionKey];
  const itemId=item?.data.itemId??(section.items?makeLocalId('pm'): '');
  const data=item?.data??{docKey:header.id,fieldKey:sectionKey,itemId,
   value:Object.fromEntries(Object.entries(section.columns).map(([key,shape])=>[key,defaultValue(shape)]))};
  const id=pmFieldId(data);
  if(!item&&!section.items&&(!canAddScalar(header,sectionKey)||authoritative('pm-field',id)||waiting('pm-field',id)))return;
  begin('pm-field',item,action,{data,id,references:{['pm-doc-'+header.id]:incarnation(header.lifecycle).epoch}});
 }
 const editable=verified&&selected&&incarnation(selected.lifecycle).state==='active'&&roleAllowsEdit(selected.role);
 const visible=rows.filter(row=>row.kind===family);
 const totals=governanceBudgetSummary(verifiedRows.current,false);
 const sprintControl=mode==='delivery'&&verified&&active.current?.session.sprintControlBasis?.();
 const reviewConflict=journal[0]?.state==='review';
 const blocked=busy||!!draft;
 const mutationBlocked=blocked||journal.length>0;
 const needsVerification=(kind,id)=>!authoritative(kind,id)||waiting(kind,id);
 const canAddScalar=(header,key)=>{
  const id=pmFieldId({docKey:header.id,fieldKey:key});
  return named.current.get(recordKey('pm-field',id))===null||
   fullGovernancePage.current;
 };
 const schema=draft?.kind==='pm-field'?pmFields[draft.data.docKey][draft.data.fieldKey].columns:
  visibleFields[draft?.kind]??schemas[draft?.kind];
 return <View style={{gap:12}}>
  {mode==='projects'?<Button label="Inspect governance backup on this device" variant="secondary" disabled={busy||!!draft}
   onPress={()=>run(async()=>{const text=await importBoardFile(MAX_BYTES+512);if(text)setBackup(verifyGovernanceBackup(text));})}/>:null}
  {backup?<Card style={{gap:8}}>
   <T weight="600">{backup.project.name}</T><T muted>Verified local backup · {backup.governanceRecords.length} governance records</T>
   <Button label="Close backup preview" variant="ghost" onPress={()=>setBackup(null)}/>
  </Card>:null}
  {api.live&&selected?<Button label="Change project" variant="secondary" disabled={busy||!!draft}
   onPress={()=>run(async()=>{await select(null);setApprovedId('');setProjects([]);})}/>:<>
  {api.live?<Input accessibilityLabel="Approved project ID" placeholder="Approved project ID"
   autoCapitalize="none" autoCorrect={false} editable={!busy} value={approvedId}
   onChangeText={value=>{if(!running.current){setApprovedId(value);setProjects([]);setNotice('');}}}/>:null}
  <Button label="Load editable shared projects"  variant="secondary" disabled={busy} onPress={()=>run(()=>list())}/>
  {projects.map(project=><Button key={project.id} label={project.name} variant={selected?.id===project.id?'primary':'secondary'}
   disabled={busy} onPress={()=>run(()=>select(project))}/>)}
  {nextProject?<Button label="More shared projects" variant="secondary" disabled={busy} onPress={()=>run(()=>list(nextProject))}/>:null}
  </>}
  {selected&&verified?<View style={{gap:12}}>
   <T muted>{selected.name} · {selected.role}{(taskMode?taskCursor:cursor)?' · More records available':''}</T>
   {mode==='delivery'?<Button label={taskMode?'Show delivery records':'Edit task delivery evidence'}
    variant="secondary" disabled={busy||!!draft} onPress={()=>switchDelivery(!taskMode)}/>:null}
   {taskMode?<>{tasks.filter(task=>incarnation(task.lifecycle).state==='active').map(task=>
    <Card key={task.id} style={{gap:8}}><T weight="600">{task.title}</T><T muted>{task.status}</T>
     {!authoritative('task',task.id)?<T muted>Previously loaded</T>:null}
     {editable&&needsVerification('task',task.id)?<Button label="Verify task revision" variant="ghost"
      disabled={blocked} onPress={()=>run(()=>verifyRecord('task',task.id))}/>:null}
     {editable?<Button label="Edit evidence and assignments" disabled={mutationBlocked||!editableRecord('task',task.id)}
      onPress={()=>beginDelivery(task)}/>:null}
     {editable&&moderator(selected.role)&&task.delivery?.checks.length?<Button label="Record verification" variant="secondary"
      disabled={mutationBlocked||!editableRecord('task',task.id)} onPress={()=>beginDelivery(task,'verify')}/>:null}
     {editable&&moderator(selected.role)&&task.delivery?.verified?<Button label="Record merge evidence" variant="secondary"
      disabled={mutationBlocked||!editableRecord('task',task.id)} onPress={()=>beginDelivery(task,'merge')}/>:null}
    </Card>)}
    {taskCursor?<Button label="Load next task page" variant="secondary" disabled={blocked}
     onPress={()=>watchTasks(active.current,taskCursor)}/>:null}
   </>:<>
   <Segmented options={types[mode].map(value=>({value,label:labels[value]}))} value={family} onChange={setFamily}/>
   {editable&&family==='sprint'&&moderator(selected.role)?
    <Button label={reviewConflict||sprintControl!==undefined?'Refresh sprint control':'Open sprint workflow'} variant="secondary" disabled={blocked}
     onPress={()=>run(async()=>{
      const value=active.current;
      try{await value.session.readSprintControl();}
      catch(error){if(error.code==='permission-denied')accessFailure(value,error);throw error;}
     })}/>:null}
   {family==='pm-doc'?<Button label={archivedFields?'Show active fields':'Show archived fields'} variant="secondary"
    disabled={blocked} onPress={()=>setArchivedFields(!archivedFields)}/>:null}
   {mode!=='discussion'&&editable&&family!=='pm-doc'&&(!['info','budget-config'].includes(family)||!visible.length)?
    <Button label={'Create '+labels[family].toLowerCase()} variant="secondary" disabled={busy||!!draft}
     onPress={()=>begin(family)}/>:null}
   {mode==='discussion'&&incarnation(selected.lifecycle).state==='active'?<>
    <Button label="Read my watch and notification status" variant="ghost" disabled={busy}
     onPress={()=>run(async()=>setPreference(await active.current.session.readGovernancePreference()))}/>
    {preference!==undefined?<><T muted>{preference?.watching?'Watching this project':'Project watch is off'}</T>
     <Button label={preference?.watching?'Stop watching':'Watch project'} variant="secondary" disabled={busy}
      onPress={()=>run(()=>preferenceAction('watch'))}/>
    </>:null}
   </>:null}
   {mode==='discussion'&&selected.role!=='viewer'&&incarnation(selected.lifecycle).state==='active'?
    <Button label="Write message" variant="secondary" disabled={busy||!!draft} onPress={()=>begin('message')}/>:null}
   {family==='budget-line'?<T muted>Verified page subtotal ·
    Planned {totals.planned} · Committed {totals.committed} · Actual {totals.actual} minor units</T>:null}
   {family==='pm-doc'&&editable?Object.keys(pmFields).filter(key=>!visible.some(row=>row.id===key)).map(key=>
    <Button key={key} label={'Create '+DOC_BY_KEY[key].title} variant="secondary" disabled={busy||!!draft}
     onPress={()=>begin('pm-doc',null,'create',{id:key,data:{status:'Draft'}})}/>):null}
   {visible.map(row=>{
    const archived=incarnation(row.lifecycle).state!=='active';
    const frozen=row.kind==='sprint'&&row.data.state==='completed';
    const title=row.data.name||row.data.title||DOC_BY_KEY[row.id]?.title||labels[row.kind];
    const current=editableRecord(row.kind,row.id);
    return <Card key={governanceKey(row.kind,row.id)} style={{gap:8}}>
     <T weight="600">{title}{archived?' · Archived':''}</T>
     {!authoritative(row.kind,row.id)?<T muted>Previously loaded</T>:null}
     {(editable||mode==='discussion'&&selected.role!=='viewer')&&needsVerification(row.kind,row.id)?<Button label="Verify record revision"
      variant="ghost" disabled={blocked} onPress={()=>run(()=>verifyRecord(row.kind,row.id))}/>:null}
     {row.kind==='message'?<><T>{row.data.body}</T>
      {row.data.mentions.includes(uid)?<T muted>You were mentioned</T>:null}
      {row.data.parentMessageId?<T muted>Reply to {row.data.parentMessageId}</T>:null}
      {!archived&&selected.role!=='viewer'&&incarnation(selected.lifecycle).state==='active'?<Button
       label="Reply" variant="ghost" disabled={mutationBlocked||!current} onPress={()=>reply(row)}/>:null}
      {!archived&&row.data.actorUid===uid&&!moderator(selected.role)&&incarnation(selected.lifecycle).state==='active'?
       <Button label="Archive message" variant="ghost" disabled={mutationBlocked||!current} onPress={()=>begin('message',row,'archive')}/>:null}
      {!archived&&preference!==undefined&&preference?.lastReadId!==row.id?<Button label="Mark read" variant="ghost"
       disabled={mutationBlocked||!current} onPress={()=>run(()=>preferenceAction('read',row))}/>:null}</>:null}
     {row.kind==='sprint'?<><T>{row.data.state} · {row.data.remaining} remaining of {row.data.total}</T>
      {frozen?sprintHistory(row.data.history).map((event,i)=><T key={i} muted>
       {new Date(event.at.seconds*1000).toLocaleDateString()} · {event.remaining} of {event.total} remaining
      </T>):null}
      {editable&&!archived&&!frozen&&moderator(selected.role)?
       <Button label={row.data.state==='planned'?'Start sprint':'Finish sprint'} disabled={mutationBlocked||!current||sprintControl===undefined||reviewConflict||
         (sprintControl?.activeId??'')!==(row.data.state==='planned'?'':row.id)}
        onPress={()=>run(()=>transition(row,row.data.state==='planned'?'start':'finish'))}/>:null}
     </>:null}
     {row.kind==='release'||row.kind==='pm-doc'?<T muted>{row.data.status}</T>:null}
     {editable&&!archived&&!frozen&&!['change','message'].includes(row.kind)&&
      (row.kind!=='sprint'||row.data.state==='planned')?
      <Button label="Edit" variant="secondary" disabled={mutationBlocked||!current} onPress={()=>begin(row.kind,row)}/>:null}
     {editable&&!frozen&&moderator(selected.role)&&
      (row.kind!=='sprint'||row.data.state==='planned')&&(!row.data.activeChildCount)&&
      (!(row.kind==='sprint'||row.kind==='release')||row.data.total===0)?
      <Button label={archived?'Restore':'Archive'} variant="ghost" disabled={mutationBlocked||!current}
       onPress={()=>begin(row.kind,row,archived?'restore':'archive')}/>:null}
     {row.kind==='pm-doc'&&!archived&&Object.keys(pmFields[row.id]).map(key=>{
      const section=pmFields[row.id][key];
      const matches=rows.filter(item=>item.kind==='pm-field'&&item.data.docKey===row.id&&item.data.fieldKey===key);
      const archivedScalar=!section.items&&matches.some(item=>incarnation(item.lifecycle).state!=='active');
      const permitted=editable&&(row.data.status!=='Approved'||moderator(selected.role));
      const fieldId=pmFieldId({docKey:row.id,fieldKey:key});
      const scalarVerified=!section.items&&canAddScalar(row,key);
      return <View key={key} style={{gap:6}}>
       <T muted>{DOC_BY_KEY[row.id].sections.find(field=>field.key===key)?.label??key}</T>
       {matches.filter(item=>(incarnation(item.lifecycle).state!=='active')===archivedFields).map(item=>
        <View key={item.id} style={{gap:4}}>
         <T>{Object.values(item.data.value).join(' · ')}</T>
         {!authoritative('pm-field',item.id)?<T muted>Previously loaded</T>:null}
         {permitted&&needsVerification('pm-field',item.id)?<Button label="Verify field revision" variant="ghost"
          disabled={blocked} onPress={()=>run(()=>verifyRecord('pm-field',item.id))}/>:null}
         {permitted&&!archivedFields?<Button label="Edit field" variant="ghost"
          disabled={mutationBlocked||!current||!editableRecord('pm-field',item.id)} onPress={()=>pmSection(row,key,item)}/>:null}
         {permitted&&moderator(selected.role)?<Button label={archivedFields?'Restore field':'Archive field'} variant="ghost"
          disabled={mutationBlocked||!current||!editableRecord('pm-field',item.id)}
          onPress={()=>pmSection(row,key,item,archivedFields?'restore':'archive')}/>:null}
        </View>)}
       {!archivedFields&&archivedScalar?<T muted>Restore this value from archived fields.</T>:null}
       {!archivedFields&&permitted&&!section.items&&!matches.length&&!scalarVerified?
        <Button label="Verify field availability" variant="ghost" disabled={mutationBlocked||!current}
         onPress={()=>run(()=>verifyRecord('pm-field',fieldId))}/>:null}
       {!archivedFields&&permitted&&(section.items||!matches.length&&scalarVerified)?
        <Button label="Add field" variant="ghost" disabled={mutationBlocked||!current||waiting('pm-field',fieldId)}
         onPress={()=>pmSection(row,key)}/>:null}
      </View>;
     })}
    </Card>;
   })}
   {cursor?<Button label="Load next shared page" variant="secondary" disabled={blocked} onPress={()=>watch(active.current,cursor)}/>:null}
   <Button label="Export verified governance backup" variant="secondary" disabled={busy||!!draft} onPress={()=>run(async()=>{
    const value=active.current;
    try{
     const raw=await value.session.exportGovernance();
     if(active.current===value&&!await downloadText(value.project.id+'.governance.json',raw,'application/json'))
      throw Error('Governance backup could not be saved');
    }finally{if(active.current===value)watch(value);}
   })}/>
   </>}
  </View>:null}
  {Object.keys(pending).length?<T muted>Waiting for verified record revisions</T>:null}
  {draft?<Card style={{gap:8}}>
   <T weight="600">{draft.action==='archive'?'Archive record':draft.action==='restore'?'Restore record':'Edit shared record'}</T>
   {verified&&draft.kind==='wbs'&&['patch','create'].includes(draft.action)&&draft.data.activeChildCount===0?
    <Field name="Parent work package" value={draft.data.parent} shape={['w0',...rows.filter(row=>
     row.kind==='wbs'&&editableRecord('wbs',row.id)&&row.id!==draft.recordId&&row.data.depth<3&&incarnation(row.lifecycle).state==='active').map(row=>row.id)]}
     onChange={parentId=>{
      const selected=parentId!=='w0'&&authoritative('wbs',parentId);
      const previous=draft.existing?.data.parent;
      const currentParent=previous&&previous!=='w0'&&authoritative('wbs',previous);
      const references={},parents={};
      const coupled=draft.action==='create'||previous!==parentId;
      for(const row of [selected,currentParent].filter(Boolean)){
       references['wbs-'+row.id]=incarnation(row.lifecycle).epoch;
       if(coupled)parents[row.id]=row.revision;
      }
      changeDraft({...draft,data:{...draft.data,parent:parentId,depth:(selected?.data.depth??0)+1},references,parents});
     }}/>:null}
   {verified&&draft.kind==='delivery'?['phase','sprint','release'].flatMap(kind=>{
    const linked=draft.base.delivery[kind+'Id'];
    const ids=new Set([linked,...(draft.action==='patch'?rows.filter(row=>row.kind===kind).map(row=>row.id):[])].filter(Boolean));
    return [...ids].filter(id=>needsVerification(kind,id)).map(id=><Button key={recordKey(kind,id)}
     label={'Verify '+kind+' '+id} variant="ghost" disabled={busy} onPress={()=>run(async()=>{
      const original=privateDraft.current;
      await verifyRecord(kind,id);
      if(privateDraft.current!==original||id!==linked)return;
      const row=authoritative(kind,id),key=recordKey(kind,id);
      if(row&&!Object.hasOwn(original.peerBasis,key))changeDraft({...original,
       peerBasis:{...original.peerBasis,[key]:{revision:row.revision,epoch:incarnation(row.lifecycle).epoch}}});
     })}/>);
   }):null}
   {verified&&draft.kind==='delivery'&&draft.action==='patch'?<>
    <Field name="Status" value={draft.data.status} shape={['Backlog','In progress','Validation','Done']}
     onChange={status=>changeDraft({...draft,data:{...draft.data,status}})}/>
    {['phase','sprint','release'].map(kind=><Field key={kind} name={labels[kind]} value={draft.data.delivery[kind+'Id']}
     shape={['',...rows.filter(row=>row.kind===kind&&editableRecord(kind,row.id)&&incarnation(row.lifecycle).state==='active'&&row.data.state!=='completed').map(row=>row.id)]}
     onChange={value=>{
      const parent=value&&authoritative(kind,value);
      const epoch=incarnation(parent?.lifecycle).epoch;
      const peerBasis={...draft.peerBasis};
      if(parent&&!Object.hasOwn(peerBasis,kind+'-'+value))peerBasis[kind+'-'+value]={revision:parent.revision,epoch};
      changeDraft({...draft,peerBasis,data:{...draft.data,delivery:{...draft.data.delivery,[kind+'Id']:value,
       [kind+'Epoch']:peerBasis[kind+'-'+value]?.epoch??epoch}}});
     }}/>)}
    {Object.entries({repo:'Repository',branch:'Branch',commit:'Commit',mainSha:'Main SHA',evidence:'Evidence',
      expected:'Expected result',actual:'Actual result',rollback:'Rollback'}).map(([field,label])=><Field key={field}
       name={label} value={draft.data.delivery[field]} shape={field==='mainSha'?120:4000}
       onChange={value=>changeDraft({...draft,data:{...draft.data,delivery:{...draft.data.delivery,[field]:value}}})}/>)}
    {draft.data.delivery.checks.map(check=><View key={check.id} style={{gap:6}}>
     {Object.entries({title:500,result:['pending','passed','failed','blocked'],evidence:2000}).map(([field,shape])=>
      <Field key={field} name={field} shape={shape} value={check[field]} onChange={value=>{
       const checks=draft.data.delivery.checks.map(item=>item.id===check.id?{...item,[field]:value}:item);
       changeDraft({...draft,data:{...draft.data,delivery:{...draft.data.delivery,checks}}});
      }}/>)}
     <Button label="Remove check" variant="ghost" onPress={()=>{
      const checks=draft.data.delivery.checks.filter(item=>item.id!==check.id);
      changeDraft({...draft,data:{...draft.data,delivery:{...draft.data.delivery,checks}}});
     }}/>
    </View>)}
    {draft.data.delivery.checks.length<4?<Button label="Add verification check" variant="secondary" onPress={()=>{
     const checks=[...draft.data.delivery.checks,{id:makeLocalId('check'),title:'',result:'pending',evidence:''}];
     changeDraft({...draft,data:{...draft.data,delivery:{...draft.data.delivery,checks}}});
    }}/>:null}
   </>:null}
   {verified&&['message','reminder'].includes(draft.kind)&&draft.action==='create'&&!draft.data.parentMessageId?
    <View style={{gap:6}}>
     <Field name="Shared task ID" shape="optional-id" value={draft.taskLookup??''}
      onChange={taskLookup=>changeDraft({...draft,taskLookup})}/>
     <Button label="Verify linked task" variant="secondary" disabled={busy||!draft.taskLookup}
      onPress={()=>run(()=>linkTask(draft))}/>
     {draft.data.taskId?<T muted>Linked task · {draft.data.taskId}</T>:null}
    </View>:null}
   {verified&&draft.kind==='message'&&draft.action==='create'&&(selected?.memberUids??[]).filter(member=>member!==uid).length?
    <View style={{gap:6}}><T muted>Mention a project member</T>
     {selected.memberUids.filter(member=>member!==uid).map(member=>{
      const mentions=draft.data.mentions;
      const mentioned=mentions.includes(member);
      return <Button key={member} label={(mentioned?'Remove mention of ':'Mention ')+member} variant="ghost"
       disabled={busy||(!mentioned&&mentions.length===3)} onPress={()=>changeDraft({...draft,data:{...draft.data,
        mentions:mentioned?mentions.filter(value=>value!==member):[...mentions,member]}})}/>;
     })}
    </View>:null}
   {verified&&draft.kind!=='delivery'&&['patch','create'].includes(draft.action)&&Object.entries(schema??{}).map(([name,shape])=>{
    const data=draft.kind==='pm-field'?draft.data.value:draft.data;
    return <Field key={name} name={name} shape={shape} value={data[name]} onChange={value=>{
     const next={...data,[name]:value};
     changeDraft({...draft,data:draft.kind==='pm-field'?{...draft.data,value:next}:next});
    }}/>;
   })}
   {verified?<Button label="Save shared change" disabled={busy||journal.length>0} onPress={()=>run(()=>save())}/>:null}
   <Button label="Copy draft" variant="secondary" disabled={busy} onPress={()=>run(()=>require('expo-clipboard').setStringAsync(JSON.stringify(draft)))}/>
   <Button label="Save draft for review" variant="secondary" disabled={busy} onPress={()=>run(()=>save(true))}/>
   <Button label="Discard draft" variant="ghost" disabled={busy} onPress={()=>changeDraft(null)}/>
  </Card>:null}
  {verified&&journal[0]?.state==='review'?<Card style={{gap:8}}>
   <T>Original edit needs review</T><T muted>{syncNotice({code:journal[0].error})}</T>
   <Button label="Copy reviewed edit" variant="secondary" disabled={busy} onPress={()=>run(()=>require('expo-clipboard')
    .setStringAsync(JSON.stringify(journal[0].intent)))}/>
   <Button label="Discard reviewed edit" variant="ghost" disabled={busy} onPress={()=>run(async()=>{
    const value=active.current;await value.session.discardReview(journal[0].intent.mutationId);setJournal(value.session.journal());
   })}/>
  </Card>:verified&&journal.length?<Button label="Retry durable shared edit" variant="secondary" disabled={busy}
   onPress={()=>run(()=>flush(active.current,true))}/>:null}
  {notice?announced(notice):null}
 </View>;
}
