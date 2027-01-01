// /src/screens/workspace/SparkCollaboration.js
const {syncNotice,pausedNotice}=require('../../cloud/spark/outbox.cjs');
import {Fragment,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Share,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import * as Clipboard from 'expo-clipboard';
import {Button,Input,T} from '../../ui/ui';
import {lastSharedProject,openSparkCollaboration} from '../../cloud/spark/client';
const {incarnation,makeCreateIntent,makeIntent}=require('../../cloud/spark/model.cjs');
const {makeCommentIntent,makeCommentRemoval}=require('../../cloud/spark/taskNotes.cjs');
const {timeIntent,formatDay}=require('../../cloud/spark/timeInput.cjs');
const {localDay}=require('../../utils/localDay.cjs');
const {projectProjection,referenceState}=require('../../cloud/spark/lifecycle.cjs');

const roles=['viewer','commenter','contributor','manager'];
const inviteUrl=process.env.EXPO_PUBLIC_MILVAYO_INVITE_URL;

export default function SparkCollaboration({uid,personal=false,storage,timeOnly=false,onSnapshot,dismissalGuard}) {
  const live=process.env.EXPO_PUBLIC_MILVAYO_SHARED_LIVE_TEST==='true';
  const [owned,setOwned]=useState(null);
  const [project,setProject]=useState('');
  const [name,setName]=useState('');
  const [projects,setProjects]=useState(null);
  const [page,setPage]=useState(null);
  const [confirmations,setConfirmations]=useState({});
  const confirmedPage=useRef(null);
  const pageToken=useRef(null);
  const [current,setCurrent]=useState('');
  const [email,setEmail]=useState('');
  const [link,setLink]=useState('');
  const [target,setTarget]=useState('');
  const [role,setRole]=useState('viewer');
  const [invite,setInvite]=useState(null);
  const [issued,setIssued]=useState(null);
  const [shareUrl,setShareUrl]=useState('');
  const [task,setTask]=useState(null);
  const [title,setTitle]=useState('');
  const [priority,setPriority]=useState('Medium');
  const [description,setDescription]=useState('');
  const [status,setStatus]=useState('Backlog');
  const [editVersion,setEditVersion]=useState(null);
  const [timePage,setTimePage]=useState(null);
  const [workDate,setWorkDate]=useState(localDay);
  const [hours,setHours]=useState('1');
  const [timeNote,setTimeNote]=useState('');
  const [projectRole,setProjectRole]=useState(null);
  const [projectRecord,setProjectRecord]=useState(null);
  const [commentPage,setCommentPage]=useState(null);
  const [comment,setComment]=useState('');
  const [cached,setCached]=useState(false);
  const offline=useRef(false);
  const [paused,setPaused]=useState(false);
  const autoHead=useRef(null);
  const [pending,setPending]=useState(0);
  const [review,setReview]=useState(null);
  const [shared,setShared]=useState(null);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const session=useRef(null);
  const projection=useRef(null);
  const draft=useRef(null);
  const retainingDraft=useRef(false);
  const liveUid=useRef(uid);
  liveUid.current=uid;
  const inFlight=useRef(false);
  const mounted=useRef(true);
  useEffect(()=>{
    mounted.current=true;
    let valid=true;
    if(!personal&&live&&!timeOnly&&lastSharedProject)lastSharedProject(uid).then(id=>{
      if(valid&&id&&liveUid.current===uid&&!session.current)setProject(value=>value||id);
    }).catch(()=>{});
    return ()=>{valid=false;mounted.current=false;session.current?.close();session.current=null;};
  },[uid]);

  function run(operation) {
    if(!mounted.current||liveUid.current!==uid||inFlight.current) return;
    inFlight.current=true;
    setBusy(true);
    setNotice('');
    return Promise.resolve().then(()=>{if(mounted.current)return operation(openSparkCollaboration(uid));}).catch(error=>{
      if(!mounted.current||liveUid.current!==uid) return;
      setNotice(syncNotice(error));
    }).finally(()=>{
      if(mounted.current&&liveUid.current===uid) {
        setBusy(false);
        if(session.current) {
          try {
            const journal=session.current.journal();
            setPending(journal.length);
            const head=journal[0];
            setPaused(head?.state==='attempted');
            setReview(head?.state==='review'?head:null);
            setShared(value=>value?.mutationId===head?.intent.mutationId?value:null);
          } catch {setPending(0);setReview(null);setShared(null);}
        }
      }
      inFlight.current=false;
    });
  }

  function listen(active,after=null) {
    const token=Symbol();
    pageToken.current=token;
    offline.current=true;
    setCached(false);
    confirmedPage.current=null;
    setConfirmations({});
    setPage(null);
    const isCurrent=()=>isCurrentPage(active,token);
    active.listenPage(next=>{
      if(!isCurrent()||next.fromCache||next.hasPendingWrites) return;
      try { for(const row of next.rows)incarnation(row.lifecycle); }
      catch {
        confirmedPage.current=null;
        setPage(null);
        setNotice('The shared task page has invalid lifecycle data. Reopen this project.');
        return;
      }
      offline.current=false;
      setCached(false);
      confirmedPage.current=next;
      setPage(next);
      setConfirmations(previous=>Object.fromEntries(Object.entries(previous).filter(([id,revision])=>
        next.rows.some(row=>row.id===id&&row.revision<revision))));
    },error=>{
      if(!isCurrent()) return;
      pageToken.current=null;
      confirmedPage.current=null;
      setConfirmations({});
      if(!draft.current)resetTask();
      setProjectRecord(null);setProjectRole(null);setPage(null);
      if(personal){
        setOwned(null);
        if(error?.code==='permission-denied')storage.removeItem('personal-root-v1').catch(()=>{});
      }
      setNotice(error?.code==='workspace-in-use'?'This project is open in another tab.':
        error?.code==='workspace-coordination-unavailable'?'This browser cannot coordinate project edits across tabs.':
        error?.code==='permission-denied'?'Project access ended. Your local projects are still available.':'Project records are unavailable.');
    },{after,pageLimit:20,onCache:()=>{
      if(!isCurrent())return;
      offline.current=true;
      setCached(true);
    }});
  }

  function resetTask(row=null) {
    draft.current=null;
    setTask(row);setTitle(row?.title||'');setPriority(row?.priority||'Medium');
    setDescription(row?.description??'');setStatus(row?.status??'Backlog');
    setCommentPage(null);setComment('');setTimePage(null);setWorkDate(localDay());setHours('1');setTimeNote('');
  }

  async function queueAndSend(active,intent,clear) {
    if(!intent)return;
    await active.enqueue(intent);
    if(!mounted.current||session.current!==active||liveUid.current!==uid)return;
    clear?.();
    setPending(active.journal().length);
    setNotice('Saved on this device. Synchronization pending.');
    if(live&&offline.current)return;
    const result=await active.flushOne({explicitRetry:false});
    if(result.outcome==='paused')return setNotice(pausedNotice);
    if(result.outcome==='review')setNotice('A queued operation needs review. It remains on this device.');
    else if(active.journal().some(row=>row.intent.mutationId===intent.mutationId))setNotice('Saved on this device. Earlier operations must finish first.');
    else setNotice('Shared operation acknowledged. Refresh notes or time to view the current page.');
  }

  function isCurrentPage(active,token) {
    return mounted.current&&liveUid.current===uid&&session.current===active&&pageToken.current===token;
  }

  function confirmTaskRevision(taskId,revision) {
    if(!Number.isSafeInteger(revision)||revision<1) return;
    if(task?.id===taskId&&!draft.current) resetTask();
    const row=confirmedPage.current?.rows.find(item=>item.id===taskId);
    if(row&&row.revision<revision) {
      setConfirmations(previous=>({...previous,[taskId]:Math.max(previous[taskId]??0,revision)}));
    }
  }

  function applyProject(active,id,record,{cache=false}={}) {
    if(!mounted.current||liveUid.current!==uid||session.current!==active)return false;
    const previous=projection.current;
    const next=projectProjection(id,record);
    const observedEpoch=next?incarnation(next.lifecycle).epoch:null;
    if(next&&previous?.active===active&&(observedEpoch<previous.epoch||
        (observedEpoch===previous.epoch&&next.revision<previous.known?.revision)))return false;
    if(next)active.observeProject?.(next);
    projection.current={active,uid,record:next,known:next??previous?.known,epoch:observedEpoch??previous?.epoch??0};
    setProjectRecord(next);
    setProjectRole(next?.role??null);
    if(cache)setProjects(list=>list&&({...list,rows:list.rows.map(row=>row.id===id?
      next?{...row,...next,unknown:false}:{...row,unknown:true}:row)}));
    return Boolean(next);
  }

  function invalidateRevision(active,id) {
    const record=projection.current?.record;
    if(record&&!record.editVersion)applyProject(active,id,{...record,revisionUnknown:true},{cache:true});
  }

  async function flushQueued(active,explicitRetry=false) {
    const token=pageToken.current;
    const intent=active.journal()[0]?.intent;
    let result;
    try {result=await active.flushOne({explicitRetry});}
    catch(error) {
      if(intent&&!intent.taskId&&isCurrentPage(active,token))applyProject(active,intent.projectId,null,{cache:true});
      throw error;
    }
    if(!isCurrentPage(active,token)) return null;
    if(result.outcome==='paused')setNotice(pausedNotice);
    if(intent&&['write','duplicate'].includes(result.outcome)) {
      if (intent.taskId && (editVersion || ['tombstone','restore'].includes(intent.kind))) confirmTaskRevision(intent.taskId,result.confirmedRevision);
      else if (!intent.taskId && ['tombstone','restore'].includes(intent.kind)) {
        const previous=projection.current?.known;
        const record={...previous,revision:result.confirmedRevision,revisionUnknown:false,lifecycle:{
          state:intent.kind==='tombstone'?'tombstoned':'active',epoch:intent.epoch+1,
        }};
        applyProject(active,intent.projectId,record,{cache:true});
      }
    }
    return result;
  }

  async function open(api,id,version,record) {
    if(staleDraft)return;
    if(session.current) await session.current.close();
    session.current=null;projection.current=null;
    if(!mounted.current||liveUid.current!==uid)return;
    setPage(null);resetTask();setProjectRole(null);setCurrent('');setEmail('');setTarget('');setRole('viewer');setInvite(null);setIssued(null);setShareUrl('');setPending(0);setReview(null);setShared(null);
    const next=await api.openTaskSync(id,version);
    if(!mounted.current||liveUid.current!==uid) {await next.close();return;}
    session.current=next;
    autoHead.current=null;
    setPaused(false);
    setCurrent(id);setProject(id);setEditVersion(version??null);
    applyProject(next,id,record);
    listen(next);
    if(!personal&&live&&!timeOnly&&api.live)await lastSharedProject(uid,id).catch(()=>{});
  }

  async function enterOwned(api,row){
    await open(api,row.id,undefined,row);
    if(!mounted.current||liveUid.current!==uid)return;
    setOwned(row);
    // Only the shortcut is cached. Task access still needs a server snapshot.
    await storage.setItem('personal-root-v1',JSON.stringify({id:row.id,name:row.name})).catch(()=>{});
  }
  function restoreOwned(resume=false){
    return run(async api=>{
      const {ownedId,discoverOwned}=require('../../cloud/spark/ownedWorkspace.cjs');
      if(resume&&api.live){
        let saved;
        try{saved=JSON.parse(await storage.getItem('personal-root-v1'));}catch{}
        if(!mounted.current||liveUid.current!==uid)return;
        if(saved?.id===ownedId(uid)&&typeof saved.name==='string'){
          const row={id:saved.id,name:saved.name,role:'owner'};
          await open(api,row.id,undefined,row);
          setOwned(row);
          return;
        }
      }
      let row;
      try{row=await discoverOwned(api,uid);}
      catch(error){
        // Canonical membership checks also deny a missing named root. Only
        // explicit creation is permitted and a revision-one set cannot replace it.
        if(error?.code!=='permission-denied'||current)throw error;
        if(mounted.current&&liveUid.current===uid){
          setOwned(false);
          setNotice('No accessible workspace. Creation also requires approval.');
        }
        return;
      }
      if(!mounted.current||liveUid.current!==uid)return;
      if(row)await enterOwned(api,row);
      else setOwned(false);
    });
  }
  useEffect(()=>{
    if(personal&&live)restoreOwned(true);
  },[personal,live,uid]);

  const submit=(action)=>run(async api=>{
    if(!session.current || !current || !mounted.current || liveUid.current!==uid) return;
    await action(api,session.current,current);
  });
  function pendingFields(row) {
    if (!row || (!editVersion&&!personal) || !pending || !session.current) return null;
    try {
      return session.current.journal().reduce((fields, entry) =>
        entry.intent.taskId === row.id && entry.state !== 'review'
          ? {...fields,...entry.intent.desired} : fields, null);
    } catch { return null; }
  }
  function waitingForTask(row) {
    if (!row) return false;
    if (row.revision < confirmations[row.id]) return true;
    if (!pending || !session.current || (!editVersion&&!personal)) return false;
    try { return session.current.journal().some(entry=>entry.intent.taskId===row.id); }
    catch { return true; }
  }
  const rootLife=projectRecord?incarnation(projectRecord.lifecycle):{state:'unknown',epoch:null};
  const selectedRow=page?.rows.find(row=>row.id===task?.id);
  const taskLife=incarnation(selectedRow?.lifecycle);
  const activeTask=!task||(selectedRow&&taskLife.state==='active'&&
    incarnation(task.lifecycle).epoch===taskLife.epoch&&!waitingForTask(selectedRow));
  const parentState=task?.parentId?referenceState(new Map(page?.rows.map(row=>[row.id,row])),task.parentId):null;
  const childEpochs=()=>({
    projectEpoch:rootLife.epoch, parentEpoch:taskLife.epoch,
  });
  const archive=(row=null)=>submit(async(_api,active,id)=>{
    if(!projectRecord||(!row&&projectRecord.revisionUnknown))return;
    const life=incarnation(row?.lifecycle??(!row?projectRecord?.lifecycle:undefined));
    await active.enqueue({
      kind:life.state==='active'?'tombstone':'restore', projectId:id, actor:uid, mutationId:Crypto.randomUUID(),
      revision:(row??projectRecord)?.revision??(row??projectRecord)?.lifecycle?.revision??1, epoch:life.epoch,
      ...(row?{taskId:row.id,projectEpoch:rootLife.epoch,...(editVersion?{editVersion}:{})}:{}),
    });
    const result=await flushQueued(active);
    if(result?.outcome==='review')setNotice('The archive or restore operation needs review.');
  });
  const mayEdit=rootLife.state==='active'&&activeTask&&['owner','manager','contributor'].includes(projectRole);
  // Only a server-confirmed page may resume unsent task work. A failed
  // attempt, including a failed local save, needs a deliberate user action.
  useEffect(()=>{
    if(!live||timeOnly||busy||cached||paused||review||!pending||!page||
       rootLife.state!=='active'||!['owner','manager','contributor'].includes(projectRole))return;
    const active=session.current,token=pageToken.current;
    if(!active||!token||!isCurrentPage(active,token)||offline.current)return;
    let head;
    try {head=active.journal()[0];} catch {return;}
    if(head?.state!=='pending'||head.intent.actor!==uid||head.intent.projectId!==current||
       !head.intent.taskId||![undefined,'create'].includes(head.intent.kind)||
       autoHead.current===head.intent.mutationId)return;
    autoHead.current=head.intent.mutationId;
    run(async()=>{
      if(!isCurrentPage(active,token)||offline.current){autoHead.current=null;return;}
      const result=await flushQueued(active);
      if(result?.outcome==='review')setNotice('Conflict · Review the saved task change.');
    });
  },[live,timeOnly,busy,cached,paused,review,pending,page,projectRole,current,uid,rootLife.state]);
  const mayComment=mayEdit||(rootLife.state==='active'&&activeTask&&projectRole==='commenter');
  const mayModerate=['owner','manager'].includes(projectRole);
  const original=draft.current;
  const sameDraft=original&&original.uid===uid&&original.projectId===current&&
    original.active===session.current&&original.version===editVersion;
  const staleDraft=Boolean(sameDraft&&(!mayEdit&&(!mayComment||original.fields.has('task')||original.fields.has('time'))||
    original.projectEpoch!==rootLife.epoch||original.taskEpoch!==(task?taskLife.epoch:null)));
  useLayoutEffect(()=>{
    if(!dismissalGuard)return;
    const guard={uid,blocks:()=>retainingDraft.current||(staleDraft&&draft.current!==null)};
    dismissalGuard.current=guard;
    return ()=>{if(dismissalGuard.current===guard)dismissalGuard.current=null;};
  },[dismissalGuard,uid,staleDraft]);
  function changeDraft(group,set,value) {
    if(staleDraft||!session.current||!(group==='comment'?mayComment:mayEdit))return;
    if(!draft.current)draft.current={
      uid,projectId:current,active:session.current,version:editVersion,base:task,
      projectEpoch:rootLife.epoch,taskEpoch:task?taskLife.epoch:null,fields:new Set(),
    };
    draft.current.fields.add(group);
    set(value);
  }
  function clearDraftGroup(group) {
    draft.current?.fields.delete(group);
    if(!draft.current?.fields.size)draft.current=null;
  }
  function draftIntent(group,active,forReview=false) {
    const context=draft.current;
    if(!context||context.uid!==uid||context.projectId!==current||context.active!==active||
        liveUid.current!==uid||context.version!==editVersion)throw Error('Draft scope changed');
    const {base,projectEpoch,taskEpoch}=context;
    if(!forReview) {
      const observed=projection.current?.record;
      const root=observed&&incarnation(observed.lifecycle);
      const row=base&&confirmedPage.current?.rows.find(item=>item.id===base.id);
      const parent=row&&incarnation(row.lifecycle);
      const allowed=['owner','manager','contributor',...(group==='comment'?['commenter']:[])];
      if(!root||root.state!=='active'||root.epoch!==projectEpoch||!allowed.includes(observed.role)||
          (base&&(!parent||parent.state!=='active'||parent.epoch!==taskEpoch)))throw Error('Draft generation changed');
    }
    const epochs={projectEpoch,parentEpoch:taskEpoch};
    const mutationId=Crypto.randomUUID();
    if(group==='comment')return makeCommentIntent(current,base.id,uid,mutationId,comment,epochs);
    if(group==='time')return {...timeIntent(current,base.id,uid,mutationId,workDate,hours,timeNote),...epochs};
    const savedTitle=editVersion&&title===base?.title?title:title.trim();
    const intent=base?makeIntent(base,uid,mutationId,{title:savedTitle,priority,...(editVersion?{description,status}:{})}):
      makeCreateIntent(current,Crypto.randomUUID(),uid,savedTitle,priority,mutationId);
    if(intent&&projectEpoch)intent.projectEpoch=projectEpoch;
    return intent;
  }
  const keepDraft=()=>submit(async(_api,active)=>{
    const intents=[...draft.current.fields].map(group=>draftIntent(group,active,true)).filter(Boolean);
    retainingDraft.current=true;
    try {await active.retainDraft(intents);}
    finally {retainingDraft.current=false;}
    if(!mounted.current||session.current!==active||liveUid.current!==uid)return;
    resetTask();
    setNotice('Original draft saved on this device for review.');
  });
  const copyDraft=()=>run(async()=>{
    const payload={projectId:original.projectId,taskId:original.base?.id,projectEpoch:original.projectEpoch,taskEpoch:original.taskEpoch};
    if(original.fields.has('task'))payload.task={title,priority,description,status};
    if(original.fields.has('comment'))payload.comment=comment;
    if(original.fields.has('time'))payload.time={workDate,hours,timeNote};
    if(await Clipboard.setStringAsync(JSON.stringify(payload)))setNotice('Original draft copied.');
  });
  function pendingCreates(){
    try{return session.current?.journal().filter(item=>item.intent.kind==='create'&&!page.rows.some(row=>row.id===item.intent.taskId))??[];}
    catch{return [];}
  }
  if((original&&original.uid!==uid)||(projection.current&&projection.current.uid!==uid))return null;
  return <View style={{gap:12}}>
    {personal?<View style={{gap:8}}>
      {owned===false?<Fragment>
        <T muted size={13}>Create a private task project for this account. Device-only projects stay on this device.</T>
        <Input accessibilityLabel="Cloud workspace name" placeholder="Workspace name" value={name} onChangeText={setName} editable={!busy} maxLength={60}/>
        <Button label="Create cloud workspace" disabled={busy||!name.trim()} onPress={()=>run(async api=>{
          if(!api.live)throw Error('Hosted account required');
          const id=require('../../cloud/spark/ownedWorkspace.cjs').ownedId(uid);
          setOwned(null);
          const record=await api.createProject(id,name.trim());
          const row={...record,role:'owner'};
          await enterOwned(api,row);
        })}/>
      </Fragment>:owned?<T weight="600">{owned.name}</T>:<T muted>{busy?'Finding your workspace…':'Cloud workspace unavailable'}</T>}
      {!projectRecord&&!busy?<Button label="Retry discovery" onPress={()=>restoreOwned()}/>:null}
    </View>:<Fragment>
    <T muted size={13}>Your account ID is {uid}</T>
    {!timeOnly?<>
    <Input accessibilityLabel={live?'New live test project name':'New demo project name'} placeholder={live?'New live test project name':'New demo project name'} value={name} onChangeText={setName} editable={!busy}/>
    <Button label={live?'Create live test project':'Create demo project'} disabled={busy||staleDraft||!name.trim()} onPress={()=>run(async api=>{
      const id=live?project.trim():Crypto.randomUUID();
      const created=await api.createProject(id,name.trim());
      await open(api,id,undefined,created&&{...created,role:'owner'});
      setName('');
    })}/>
    </>:null}
    <Button label={live?'Find approved project by ID':'Find my demo projects'} variant="secondary" disabled={busy} onPress={()=>run(async api=>{
      setProjects(null);
      setProjects(await api.listProjects(live?{namedId:project.trim()}:{}));
    })}/>
    {projects?.rows.filter(row=>!timeOnly||!row.editVersion).map(row=><Button key={row.id} label={row.name+(row.lifecycle?.state==='tombstoned'?' · Archived':'')} variant="ghost" disabled={busy||staleDraft} onPress={()=>run(api=>open(api,row.id,row.editVersion,row))}/>)}
    {onSnapshot?projects?.snapshots?.map(row=><Button key={row.id}
      label={`${row.name} · ${{published:'Snapshot',importing:'Pending',aborting:'Cancelling',aborted:'Cancelled'}[row.state]}`}
      variant="ghost" disabled={busy} onPress={()=>onSnapshot(row)}/>):null}
    {projects?.nextCursor?<Button label="Next project page" variant="ghost" disabled={busy} onPress={()=>run(async api=>{
      setProjects(await api.listProjects({after:projects.nextCursor}));
    })}/>:null}
    {projects?.rows.length===0&&(!onSnapshot||!projects.snapshots?.length)?<T muted size={13}>No projects on this page</T>:null}
    <Input accessibilityLabel={live?'Approved test project ID':'Demo project ID'} placeholder={live?'Approved test project ID':'Demo project ID'} value={project} onChangeText={setProject} editable={!busy}/>
    <Button label={live?'Open live test project':'Open demo project'} variant="secondary" disabled={busy||staleDraft||!project.trim()} onPress={()=>run(async api=>{
      const id=project.trim();
      const row=projects?.rows.find(row=>row.id===id&&!row.unknown)??await api.openProject(id);
      if(timeOnly&&row.editVersion)throw Error('Time accounting is unavailable for editable task copies');
      await open(api,id,row.editVersion,row);
    })}/>
    {!timeOnly&&inviteUrl?<View style={{gap:8}}>
      <Input accessibilityLabel="Invitation link" placeholder="Invitation link" value={link} onChangeText={setLink} editable={!busy}/>
      <Button label="Accept invitation" variant="secondary" disabled={busy||staleDraft||!link.trim()} onPress={()=>run(async api=>{
        const parsed=api.invitationFromLink(link.trim(),inviteUrl);
        await api.acceptInvitation(parsed.projectId,parsed.invitationId);
        const info=await api.openProject(parsed.projectId);
        await open(api,parsed.projectId,info.editVersion,info);setLink('');
      })}/>
    </View>:null}
    </Fragment>}
    {current?<View style={{gap:8}}>
      {!personal?<T muted size={13}>{current}</T>:null}
      <T muted size={12}>{projectRole?'Role: '+projectRole:'Permissions verified by Firestore on each operation'}</T>
      {rootLife.state==='unknown'?<T muted>Refresh project access before editing.</T>:null}
      {rootLife.state==='tombstoned'?<T muted>Archived project · read-only history</T>:null}
      <Button label="Refresh project access" variant="ghost" disabled={busy} onPress={()=>submit(async(api,active,id)=>{
        try {
          const info=await api.openProject(id);
          if(info?.editVersion!==(editVersion??undefined))throw Error('Project editing profile changed');
          applyProject(active,id,{...info,revisionUnknown:false},{cache:true});
        } catch(error) {
          applyProject(active,id,null,{cache:true});
          throw error;
        }
      })}/>
      {!personal&&!timeOnly&&projectRole==='owner'?<Button label={rootLife.state==='active'?'Archive project':'Restore project'} variant="secondary" disabled={busy||!projectRecord||projectRecord.revisionUnknown} onPress={()=>archive()}/>:null}
      {!personal&&!timeOnly&&projectRole==='owner'?<>
      {inviteUrl&&rootLife.state==='active'?<Input accessibilityLabel="Invite email" placeholder="Invite email" keyboardType="email-address" value={email} onChangeText={setEmail} editable={!busy}/>:null}
      <Input accessibilityLabel="Member account ID" placeholder="Member account ID" value={target} onChangeText={setTarget} editable={!busy}/>
      <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{roles.map(value=><Button key={value} label={value[0].toUpperCase()+value.slice(1)} variant={value===role?'primary':'secondary'} disabled={busy} onPress={()=>setRole(value)}/>)}</View>
      {inviteUrl&&rootLife.state==='active'?<Button label="Create invitation link" variant="secondary" disabled={busy||!email.trim()} onPress={()=>submit(async(api,_active,id)=>{
        const recipient=email.trim().toLowerCase();
        const draft=invite?.email===recipient && invite.role===role && (invite.projectEpoch??0)===rootLife.epoch ? invite : api.prepareInvitation(id,recipient,role,rootLife.epoch);
        const shareUrl=api.invitationLink(inviteUrl,id,draft.invitationId);
        setInvite(draft);setShareUrl('');
        await api.sendInvitation(draft);
        setShareUrl(shareUrl);
      })}/>:null}
      {shareUrl?<View style={{gap:8}}>
        <Button label="Share invitation link" variant="secondary" disabled={busy} onPress={()=>run(()=>Share.share({message:shareUrl}))}/>
        <Button label="Copy invitation link" variant="ghost" disabled={busy} onPress={()=>run(async()=>{
          if(!await Clipboard.setStringAsync(shareUrl)) throw Error('Clipboard unavailable');
          setNotice('Invitation link copied.');
        })}/>
      </View>:null}
      {invite?<Button label="Revoke last invitation" variant="ghost" disabled={busy} onPress={()=>submit(async(api,_active,id)=>{
        await api.revokeInvitation(id,invite.invitationId);setInvite(null);setShareUrl('');
      })}/>:null}
      {rootLife.state==='active'?<Button label="Read owner invitations" variant="secondary" disabled={busy} onPress={()=>submit(async(api,_active,id)=>{
        setIssued(null);
        setIssued(await api.listInvitations(id));
      })}/>:null}
      {issued?<View style={{gap:8}}>
        {issued.rows.length===0?<T muted size={13}>No invitations on this page</T>:null}
        {issued.rows.map(row=><View key={row.id} style={{gap:4}}>
          <T>{row.email}</T>
          <T muted size={12}>{row.role} · {row.state==='pending'&&row.expiryMs<=Date.now()?'expired':row.state}</T>
          {row.state==='pending'?<Button label={`Revoke invitation for ${row.email}`} variant="ghost" disabled={busy} onPress={()=>submit(async(api,_active,id)=>{
            await api.revokeInvitation(id,row.id);
            if(invite?.invitationId===row.id) {setInvite(null);setShareUrl('');}
            setIssued(page=>({...page,rows:page.rows.map(item=>item.id===row.id?{...item,state:'revoked'}:item)}));
          })}/>:null}
        </View>)}
        {issued.nextCursor?<Button label="Next invitation page" variant="ghost" disabled={busy} onPress={()=>submit(async(api,_active,id)=>{
          setIssued(await api.listInvitations(id,{after:issued.nextCursor}));
        })}/>:null}
      </View>:null}
      <Button label="Set member role" variant="secondary" disabled={busy||!target.trim()} onPress={()=>submit(async(api,active,id)=>{invalidateRevision(active,id);await api.grant(id,target.trim(),role);setNotice('Member role saved. Refresh project access before archiving.');})}/>
      <Button label="Remove member" variant="ghost" disabled={busy||!target.trim()} onPress={()=>submit(async(api,_active,id)=>{
        invalidateRevision(_active,id);
        const result=await api.grant(id,target.trim(),null);
        setNotice(result.outcome==='noop'?'This account has no project membership.':editVersion?'Member access removed.':'Member access removed. Earlier pending links are invalid.');
      })}/>
      </>:null}
      {!page?<T muted size={13}>Waiting for a verified project snapshot</T>:null}
      {page?.rows.length===0?<T muted>No tasks on this page</T>:null}
      {personal&&pending>0&&page?pendingCreates().map(item=>
        <T key={item.intent.mutationId} muted>{item.intent.desired.title} · {item.state==='review'?'Review required':'Pending'}</T>):null}
      {page?.rows.map(row=><Fragment key={row.id}>
        <Button label={incarnation(row.lifecycle).state==='tombstoned'?'Archived task · '+row.title:pendingFields(row)?.title??row.title} variant="ghost" disabled={busy||staleDraft||waitingForTask(row)} onPress={()=>resetTask(row)}/>
        {!timeOnly&&rootLife.state==='active'&&['owner','manager'].includes(projectRole)?<Button
          label={incarnation(row.lifecycle).state==='tombstoned'?'Restore task':'Archive task'} variant="ghost"
          disabled={busy||waitingForTask(row)} onPress={()=>archive(row)}/>:null}
        {row.revision<confirmations[row.id]?<T muted size={13}>Waiting for confirmed task</T>:null}
      </Fragment>)}
      {page?.nextCursor?<Button label="Next task page" variant="ghost" disabled={busy||staleDraft} onPress={()=>{resetTask();listen(session.current,page.nextCursor);}}/>:null}
      {parentState && parentState!=='active'?<T muted size={12}>{parentState==='archived'?'Parent task archived':'Parent task unavailable on this page'}</T>:null}
      {task?<T weight="600">{task.title} · {task.priority}</T>:null}
      {staleDraft?<View style={{gap:8}}>
        <T>Project or task access changed. Your original draft remains on this device.</T>
        <Button label="Save original draft for review" variant="secondary" disabled={busy} onPress={keepDraft}/>
        <Button label="Copy original draft" variant="ghost" disabled={busy} onPress={copyDraft}/>
        <Button label="Discard original draft" variant="ghost" disabled={busy} onPress={()=>resetTask()}/>
      </View>:null}
      {!timeOnly&&((mayEdit&&page&&(!editVersion||(task&&!waitingForTask(task))))||(projectRecord&&staleDraft&&original.fields.has('task')))?<><Input accessibilityLabel={task?'Edit task title':'New task title'} placeholder={task?'Edit task title':'New task title'} value={title} onChangeText={value=>changeDraft('task',setTitle,value)} editable={!busy&&!staleDraft}/>
      <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{['Low','Medium','High','Critical'].map(value=><Button key={value} label={value} variant={priority===value?'primary':'secondary'} disabled={busy||staleDraft} onPress={()=>changeDraft('task',setPriority,value)}/>)}</View>
      {task&&editVersion?<><Input accessibilityLabel="Task description" placeholder="Task description" multiline
        value={description} onChangeText={value=>changeDraft('task',setDescription,value)} maxLength={12000} editable={!busy&&!staleDraft}/>
      <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{['Backlog','In progress','Validation','Done'].map(value=><Button
        key={value} label={value} variant={status===value?'primary':'secondary'} disabled={busy||staleDraft} onPress={()=>changeDraft('task',setStatus,value)}/>)}</View></>:null}
      {task?<Button label="Save task" disabled={busy||staleDraft||!title.trim()||title.trim().length>240} onPress={()=>submit(async(_api,active)=>{
        if(!draft.current||staleDraft)return;
        const intent=draftIntent('task',active);
        if(!intent)return;
        if(editVersion) {
          await active.enqueue(intent);
          if(!mounted.current||session.current!==active||liveUid.current!==uid) return;
          resetTask();
          setNotice(live?'Saved on this device.':'Saved on this device. Sync the queued edit when ready.');
        } else await queueAndSend(active,intent,()=>resetTask());
      })}/>:<Button label="Create task" disabled={busy||staleDraft||!title.trim()||title.trim().length>240} onPress={()=>submit(async(_api,active,id)=>{
        if(!draft.current||staleDraft)return;
        const intent=draftIntent('task',active);
        await queueAndSend(active,intent,()=>resetTask());
      })}/>}
      </>:null}
      {!personal&&task&&!timeOnly&&!editVersion?<View style={{gap:8}}>
        <Button label={commentPage?'Refresh comments':'Read comments'} variant="secondary" disabled={busy} onPress={()=>submit(async(_api,active)=>{
          setCommentPage(await active.listComments(task.id));
        })}/>
        {commentPage?<View style={{gap:8}}>
          {commentPage.rows.map(row=><View style={{gap:4}} key={row.id}>
            <T muted size={12}>{row.actorUid===uid?'You':row.actorUid}</T>
            <T>{row.body}</T>
            {mayComment&&!staleDraft&&(mayModerate||row.actorUid===uid)?<Button label={`Remove comment by ${row.actorUid===uid?'you':row.actorUid}`} variant="ghost" disabled={busy}
              onPress={()=>submit(async(_api,active,id)=>{
                const intent=makeCommentRemoval(id,task.id,uid,Crypto.randomUUID(),row.id,childEpochs());
                await queueAndSend(active,intent);
                if(!active.journal().some(entry=>entry.intent.mutationId===intent.mutationId)) {
                  setCommentPage(page=>({...page,rows:page.rows.filter(item=>item.id!==row.id)}));
                }
              })}/>:null}
          </View>)}
          {commentPage.nextCursor?<Button label="Next comment page" variant="ghost" disabled={busy} onPress={()=>submit(async(_api,active)=>{
            setCommentPage(await active.listComments(task.id,{after:commentPage.nextCursor}));
          })}/>:null}
        </View>:null}
        {(mayComment||(staleDraft&&original.fields.has('comment')))?<><Input accessibilityLabel="Task comment" placeholder="Write a comment" multiline value={comment} onChangeText={value=>changeDraft('comment',setComment,value)} editable={!busy&&!staleDraft}/>
        <Button label="Post comment" variant="secondary" disabled={busy||staleDraft||!comment.trim()||comment.trim().length>4000} onPress={()=>submit(async(_api,active,id)=>{
          if(!staleDraft)await queueAndSend(active,draftIntent('comment',active),()=>{clearDraftGroup('comment');setComment('');});
        })}/></>:null}
      </View>:null}
      {personal&&task?<Button label="Close task editor" variant="ghost" disabled={busy||staleDraft} onPress={()=>resetTask()}/>:task&&!editVersion?<View style={{gap:8}}>
        <T weight="600">Shared time entries</T>
        <T muted size={12}>Only this task’s loaded page is shown. Rates are captured at first successful synchronization and are readable by project members. Local cost totals are unchanged.</T>
        <Button label={timePage?'Refresh time entries':'Read time entries'} variant="secondary" disabled={busy} onPress={()=>submit(async(_api,active)=>{
          setTimePage(await active.listTime(task.id));
        })}/>
        {timePage?<View style={{gap:8}}>
          {!timePage.rows.length?<T muted>No time entries on this page</T>:null}
          {timePage.rows.map(row=><View key={row.id} style={{gap:4}}>
            <T>{(row.hundredths/100).toFixed(2)} h · {formatDay(row.day)}</T>
            <T muted size={12}>{row.actorUid===uid?'You':row.actorUid}</T>
            {row.note?<T>{row.note}</T>:null}
          </View>)}
          {timePage.nextCursor?<Button label="Next time page" variant="ghost" disabled={busy} onPress={()=>submit(async(_api,active)=>{
            setTimePage(await active.listTime(task.id,{after:timePage.nextCursor}));
          })}/>:null}
        </View>:null}
        {(mayEdit||(staleDraft&&original.fields.has('time')))?<>
          <T muted size={12}>Work date</T>
          <Input accessibilityLabel="Work date" placeholder="YYYY-MM-DD" value={workDate} onChangeText={value=>changeDraft('time',setWorkDate,value)} editable={!busy&&!staleDraft}/>
          <Input accessibilityLabel="Hours worked" placeholder="Hours (0.01–24)" keyboardType="decimal-pad" editable={!busy&&!staleDraft} value={hours} onChangeText={value=>changeDraft('time',setHours,value)}/>
          <Input accessibilityLabel="Time entry note" placeholder="Note (optional)" multiline editable={!busy&&!staleDraft} value={timeNote} onChangeText={value=>changeDraft('time',setTimeNote,value)}/>
          <Button label="Log my time" variant="secondary" disabled={busy||staleDraft} onPress={()=>submit(async(_api,active,id)=>{
            let intent;
            try{
              if(staleDraft)return;
              if(!draft.current)changeDraft('time',setHours,hours);
              intent=draftIntent('time',active);
            }
            catch(error){setNotice(syncNotice(error));return;}
            await queueAndSend(active,intent,()=>{clearDraftGroup('time');setHours('1');setTimeNote('');});
          })}/>
        </>:null}
        <Button label="Close task editor" variant="ghost" disabled={busy||staleDraft} onPress={()=>resetTask()}/>
      </View>:null}
      <T muted size={12}>{personal?'Cloud workspace':'Shared project'} · {!projectRecord?'Synchronization unavailable':review?'Review required · Conflict or denied access':paused?'Sync paused · Retry required':
        cached?'Offline or reconnecting · Last confirmed page':pending?busy?'Synchronizing':'Changes saved locally · Sync or retry to send':!page?'Waiting for server':Object.keys(confirmations).length?'Waiting for confirmation':'Current page synchronized'}</T>
      {pending>0?<T muted size={13}>{pending} operation(s) saved in the project queue</T>:null}
      {review?<View style={{gap:8}}>
        <T weight="600">Queued edit needs review</T>
        {Object.entries(review.intent.desired??{action:review.intent.kind}).map(([field,value])=><T key={field}>Queued {field} · {value}</T>)}
        {shared?.shared?Object.keys(review.intent.desired).map(field=><T key={field}>Shared {field} · {shared.shared[field]}</T>):null}
        {shared&&!shared.shared?<T muted>The shared task is unavailable.</T>:null}
        {!review.intent.kind||review.intent.kind==='create'?<Button label="Read shared version" variant="secondary" disabled={busy} onPress={()=>submit(async(_api,active)=>{
          setShared(null);
          setShared(await active.previewReview());
        })}/>:null}
        {shared?.shared&&shared.kind!=='create'&&['conflict','needs-review'].includes(shared.error)?<Button label="Reapply queued edit" disabled={busy} onPress={()=>submit(async(_api,active)=>{
          const token=pageToken.current;
          const {mutationId,taskId}=review.intent;
          if(shared.mutationId!==mutationId) return;
          const result=await active.rebaseReview(mutationId,Crypto.randomUUID());
          if(!isCurrentPage(active,token)) return;
          setShared(null);
          if(editVersion&&result.outcome==='matched'&&result.taskId===taskId) {
            confirmTaskRevision(taskId,result.confirmedRevision);
          }
          if(result.outcome==='queued') {
            const sent=await flushQueued(active);
            if(sent?.outcome==='review') setNotice('The task changed again. Review the new shared values.');
          }
        })}/>:null}
        <Button label="Copy queued operation" variant="ghost" disabled={busy} onPress={()=>run(async()=>{
          if(!await Clipboard.setStringAsync(JSON.stringify(review.intent)))throw Error('Clipboard unavailable');
          setNotice('Queued operation copied.');
        })}/>
        <Button label="Discard queued edit" variant="danger" disabled={busy} onPress={()=>submit(async(_api,active)=>{
          await active.discardReview(review.intent.mutationId);
          setShared(null);
        })}/>
      </View>:null}
      {pending>0&&!review?<Button label={`${editVersion?'Sync':'Retry'} queued edits (${pending})`} variant="secondary" disabled={busy} onPress={()=>submit(async(_api,active)=>{
        const result=await flushQueued(active,true);
        if(result?.outcome==='review') setNotice('A queued edit needs review. The original edit remains on this device.');
      })}/>:null}
    </View>:null}
    {notice?<T accessibilityRole="alert" size={13}>{notice}</T>:null}
  </View>;
}
