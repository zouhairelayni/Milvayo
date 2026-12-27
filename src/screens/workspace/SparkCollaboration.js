// /src/screens/workspace/SparkCollaboration.js
import {useEffect,useRef,useState} from 'react';
import {Share,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import * as Clipboard from 'expo-clipboard';
import {Button,Input,T} from '../../ui/ui';
import {openSparkCollaboration} from '../../cloud/spark/client';
const {makeCreateIntent,makeIntent}=require('../../cloud/spark/model.cjs');
const {makeCommentIntent,makeCommentRemoval}=require('../../cloud/spark/taskNotes.cjs');
const {timeIntent,formatDay}=require('../../cloud/spark/timeInput.cjs');
const {localDay}=require('../../utils/localDay.cjs');

const roles=['viewer','commenter','contributor','manager'];
const inviteUrl=process.env.EXPO_PUBLIC_MILVAYO_INVITE_URL;

export default function SparkCollaboration({uid,timeOnly=false,onSnapshot}) {
  const [project,setProject]=useState('');
  const [name,setName]=useState('');
  const [projects,setProjects]=useState(null);
  const [page,setPage]=useState(null);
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
  const [timePage,setTimePage]=useState(null);
  const [workDate,setWorkDate]=useState(localDay);
  const [hours,setHours]=useState('1');
  const [timeNote,setTimeNote]=useState('');
  const [projectRole,setProjectRole]=useState(null);
  const [commentPage,setCommentPage]=useState(null);
  const [comment,setComment]=useState('');
  const [pending,setPending]=useState(0);
  const [review,setReview]=useState(null);
  const [shared,setShared]=useState(null);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const session=useRef(null);
  const inFlight=useRef(false);
  const mounted=useRef(true);
  useEffect(()=>{
    mounted.current=true;
    return ()=>{mounted.current=false;session.current?.close();session.current=null;};
  },[uid]);

  function run(operation) {
    if(!mounted.current||inFlight.current) return;
    inFlight.current=true;
    setBusy(true);
    setNotice('');
    return Promise.resolve().then(()=>{if(mounted.current)return operation(openSparkCollaboration(uid));}).catch(error=>{
      if(!mounted.current) return;
      setNotice(error.code==='workspace-in-use'?'This project is open in another tab.':
        error.code==='workspace-coordination-unavailable'?'This browser cannot coordinate project edits across tabs.':
        error.code==='auth/account-changed'?'Account changed. Reopen shared work.':
        error.code==='permission-denied'?'Access was denied. Check the account, invitation and project role.':
        error.code==='unavailable' || error.code==='resource-exhausted'?'Firestore is unavailable. Queued edits remain on this device.':
          'The shared action could not finish. Check the queue before retrying.');
    }).finally(()=>{
      if(mounted.current) {
        setBusy(false);
        if(session.current) {
          try {
            const journal=session.current.journal();
            setPending(journal.length);
            const head=journal[0];
            setReview(head?.state==='review'?head:null);
            setShared(value=>value?.mutationId===head?.intent.mutationId?value:null);
          } catch {setPending(0);setReview(null);setShared(null);}
        }
      }
      inFlight.current=false;
    });
  }

  function listen(active,after=null) {
    setPage(null);
    active.listenPage(setPage,error=>{
      if(!mounted.current) return;
      resetTask();setPage(null);
      setNotice(error.code==='workspace-in-use'?'This project is open in another tab.':
        error.code==='workspace-coordination-unavailable'?'This browser cannot coordinate project edits across tabs.':
        error.code==='permission-denied'?'Project access ended. Your local projects are still available.':'Project records are unavailable.');
    },{after,pageLimit:20});
  }

  function resetTask(row=null) {
    setTask(row);setTitle(row?.title||'');setPriority(row?.priority||'Medium');
    setCommentPage(null);setComment('');setTimePage(null);setWorkDate(localDay());setHours('1');setTimeNote('');
  }

  async function queueAndSend(active,intent,clear) {
    if(!intent)return;
    await active.enqueue(intent);
    clear?.();
    if(!mounted.current)return;
    setNotice('Saved on this device. Synchronization pending.');
    const result=await active.flushOne();
    if(result.outcome==='review')setNotice('A queued operation needs review. It remains on this device.');
    else if(active.journal().some(row=>row.intent.mutationId===intent.mutationId))setNotice('Saved on this device. Earlier operations must finish first.');
    else setNotice('Shared operation acknowledged. Refresh notes or time to view the current page.');
  }

  async function open(api,id,access=null) {
    if(session.current) await session.current.close();
    session.current=null;
    if(!mounted.current)return;
    setPage(null);resetTask();setProjectRole(null);setCurrent('');setEmail('');setTarget('');setRole('viewer');setInvite(null);setIssued(null);setShareUrl('');setPending(0);setReview(null);setShared(null);
    const next=await api.openTaskSync(id);
    if(!mounted.current) {await next.close();return;}
    session.current=next;
    setCurrent(id);setProject(id);setProjectRole(access);
    listen(next);
  }

  const submit=(action)=>run(async api=>{
    if(!session.current || !current || !mounted.current) return;
    await action(api,session.current,current);
  });
  const mayEdit=projectRole===null||['owner','manager','contributor'].includes(projectRole);
  const mayComment=mayEdit||projectRole==='commenter';
  const mayModerate=projectRole===null||['owner','manager'].includes(projectRole);
  return <View style={{gap:12}}>
    <T muted size={13}>Your account ID is {uid}</T>
    {!timeOnly?<>
    <Input accessibilityLabel="New demo project name" placeholder="New demo project name" value={name} onChangeText={setName} editable={!busy}/>
    <Button label="Create demo project" disabled={busy||!name.trim()} onPress={()=>run(async api=>{
      const id=Crypto.randomUUID();
      await api.createProject(id,name.trim());
      await open(api,id,'owner');
      setName('');
    })}/>
    </>:null}
    <Button label="Find my demo projects" variant="secondary" disabled={busy} onPress={()=>run(async api=>{
      setProjects(null);
      setProjects(await api.listProjects());
    })}/>
    {projects?.rows.map(row=><Button key={row.id} label={row.name} variant="ghost" disabled={busy} onPress={()=>run(api=>open(api,row.id,row.role))}/>)}
    {onSnapshot?projects?.snapshots?.map(row=><Button key={row.id}
      label={`${row.name} · ${{published:'Snapshot',importing:'Pending',aborting:'Cancelling',aborted:'Cancelled'}[row.state]}`}
      variant="ghost" disabled={busy} onPress={()=>onSnapshot(row)}/>):null}
    {projects?.nextCursor?<Button label="Next project page" variant="ghost" disabled={busy} onPress={()=>run(async api=>{
      setProjects(await api.listProjects({after:projects.nextCursor}));
    })}/>:null}
    {projects?.rows.length===0&&(!onSnapshot||!projects.snapshots?.length)?<T muted size={13}>No projects on this page</T>:null}
    <Input accessibilityLabel="Demo project ID" placeholder="Demo project ID" value={project} onChangeText={setProject} editable={!busy}/>
    <Button label="Open demo project" variant="secondary" disabled={busy||!project.trim()} onPress={()=>run(api=>open(api,project.trim()))}/>
    {!timeOnly&&inviteUrl?<View style={{gap:8}}>
      <Input accessibilityLabel="Invitation link" placeholder="Invitation link" value={link} onChangeText={setLink} editable={!busy}/>
      <Button label="Accept invitation" variant="secondary" disabled={busy||!link.trim()} onPress={()=>run(async api=>{
        const parsed=api.invitationFromLink(link.trim(),inviteUrl);
        await api.acceptInvitation(parsed.projectId,parsed.invitationId);
        await open(api,parsed.projectId);setLink('');
      })}/>
    </View>:null}
    {current?<View style={{gap:8}}>
      <T muted size={13}>{current}</T>
      <T muted size={12}>{projectRole?'Role: '+projectRole:'Permissions verified by Firestore on each operation'}</T>
      {!timeOnly&&(projectRole===null||projectRole==='owner')?<>
      {inviteUrl?<Input accessibilityLabel="Invite email" placeholder="Invite email" keyboardType="email-address" value={email} onChangeText={setEmail} editable={!busy}/>:null}
      <Input accessibilityLabel="Member account ID" placeholder="Member account ID" value={target} onChangeText={setTarget} editable={!busy}/>
      <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{roles.map(value=><Button key={value} label={value[0].toUpperCase()+value.slice(1)} variant={value===role?'primary':'secondary'} disabled={busy} onPress={()=>setRole(value)}/>)}</View>
      {inviteUrl?<Button label="Create invitation link" variant="secondary" disabled={busy||!email.trim()} onPress={()=>submit(async(api,_active,id)=>{
        const recipient=email.trim().toLowerCase();
        const draft=invite?.email===recipient && invite.role===role ? invite : api.prepareInvitation(id,recipient,role);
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
      <Button label="Read owner invitations" variant="secondary" disabled={busy} onPress={()=>submit(async(api,_active,id)=>{
        setIssued(null);
        setIssued(await api.listInvitations(id));
      })}/>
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
      <Button label="Set member role" variant="secondary" disabled={busy||!target.trim()} onPress={()=>submit(async(api,_active,id)=>{await api.grant(id,target.trim(),role);setNotice('Member role saved.');})}/>
      <Button label="Remove member" variant="ghost" disabled={busy||!target.trim()} onPress={()=>submit(async(api,_active,id)=>{
        const result=await api.grant(id,target.trim(),null);
        setNotice(result.outcome==='noop'?'This account has no project membership.':'Member access removed. Earlier pending links are invalid.');
      })}/>
      </>:null}
      {!page?<T muted size={13}>Waiting for a verified project snapshot</T>:null}
      {page?.rows.length===0?<T muted>No tasks on this page</T>:null}
      {page?.rows.map(row=><Button key={row.id} label={row.title} variant="ghost" disabled={busy} onPress={()=>resetTask(row)}/>)}
      {page?.nextCursor?<Button label="Next task page" variant="ghost" disabled={busy} onPress={()=>{resetTask();listen(session.current,page.nextCursor);}}/>:null}
      {task?<T weight="600">{task.title} · {task.priority}</T>:null}
      {!timeOnly&&mayEdit&&page?<><Input accessibilityLabel={task?'Edit task title':'New task title'} placeholder={task?'Edit task title':'New task title'} value={title} onChangeText={setTitle} editable={!busy}/>
      <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{['Low','Medium','High','Critical'].map(value=><Button key={value} label={value} variant={priority===value?'primary':'secondary'} disabled={busy} onPress={()=>setPriority(value)}/>)}</View>
      {task?<Button label="Save task" disabled={busy||!title.trim()||title.trim().length>240} onPress={()=>submit(async(_api,active)=>{
        const intent=makeIntent(task,uid,Crypto.randomUUID(),{title:title.trim(),priority});
        await queueAndSend(active,intent,()=>resetTask());
      })}/>:<Button label="Create task" disabled={busy||!title.trim()||title.trim().length>240} onPress={()=>submit(async(_api,active,id)=>{
        const intent=makeCreateIntent(id,Crypto.randomUUID(),uid,title.trim(),priority,Crypto.randomUUID());
        await queueAndSend(active,intent,()=>resetTask());
      })}/>}
      </>:null}
      {task&&!timeOnly?<View style={{gap:8}}>
        <Button label={commentPage?'Refresh comments':'Read comments'} variant="secondary" disabled={busy} onPress={()=>submit(async(_api,active)=>{
          setCommentPage(await active.listComments(task.id));
        })}/>
        {commentPage?<View style={{gap:8}}>
          {commentPage.rows.map(row=><View style={{gap:4}} key={row.id}>
            <T muted size={12}>{row.actorUid===uid?'You':row.actorUid}</T>
            <T>{row.body}</T>
            {mayComment&&(mayModerate||row.actorUid===uid)?<Button label={`Remove comment by ${row.actorUid===uid?'you':row.actorUid}`} variant="ghost" disabled={busy}
              onPress={()=>submit(async(_api,active,id)=>{
                const intent=makeCommentRemoval(id,task.id,uid,Crypto.randomUUID(),row.id);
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
        {mayComment?<><Input accessibilityLabel="Task comment" placeholder="Write a comment" multiline value={comment} onChangeText={setComment} editable={!busy}/>
        <Button label="Post comment" variant="secondary" disabled={busy||!comment.trim()||comment.trim().length>4000} onPress={()=>submit(async(_api,active,id)=>{
          await queueAndSend(active,makeCommentIntent(id,task.id,uid,Crypto.randomUUID(),comment.trim()),()=>setComment(''));
        })}/></>:null}
      </View>:null}
      {task?<View style={{gap:8}}>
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
        {mayEdit?<>
          <T muted size={12}>Work date</T>
          <Input accessibilityLabel="Work date" placeholder="YYYY-MM-DD" value={workDate} onChangeText={setWorkDate} editable={!busy}/>
          <Input accessibilityLabel="Hours worked" placeholder="Hours (0.01–24)" keyboardType="decimal-pad" editable={!busy} value={hours} onChangeText={setHours}/>
          <Input accessibilityLabel="Time entry note" placeholder="Note (optional)" multiline editable={!busy} value={timeNote} onChangeText={setTimeNote}/>
          <Button label="Log my time" variant="secondary" disabled={busy} onPress={()=>submit(async(_api,active,id)=>{
            let intent;
            try{intent=timeIntent(id,task.id,uid,Crypto.randomUUID(),workDate,hours,timeNote);}
            catch(error){setNotice(error.message);return;}
            await queueAndSend(active,intent,()=>{setHours('1');setTimeNote('');});
          })}/>
        </>:null}
        <Button label="Close task editor" variant="ghost" disabled={busy} onPress={()=>resetTask()}/>
      </View>:null}
      {pending>0?<T muted size={13}>{pending} operation(s) saved in the project queue</T>:null}
      {review?<View style={{gap:8}}>
        <T weight="600">Queued edit needs review</T>
        {Object.entries(review.intent.desired).map(([field,value])=><T key={field}>Queued {field} · {value}</T>)}
        {shared?.shared?Object.keys(review.intent.desired).map(field=><T key={field}>Shared {field} · {shared.shared[field]}</T>):null}
        {shared&&!shared.shared?<T muted>The shared task is unavailable.</T>:null}
        {!review.intent.kind||review.intent.kind==='create'?<Button label="Read shared version" variant="secondary" disabled={busy} onPress={()=>submit(async(_api,active)=>{
          setShared(null);
          setShared(await active.previewReview());
        })}/>:null}
        {shared?.shared&&shared.kind!=='create'&&['conflict','needs-review'].includes(shared.error)?<Button label="Reapply queued edit" disabled={busy} onPress={()=>submit(async(_api,active)=>{
          const result=await active.rebaseReview(shared.mutationId,Crypto.randomUUID());
          setShared(null);
          if(result.outcome==='queued') {
            const sent=await active.flushOne();
            if(sent.outcome==='review') setNotice('The task changed again. Review the new shared values.');
          }
        })}/>:null}
        <Button label="Discard queued edit" variant="danger" disabled={busy} onPress={()=>submit(async(_api,active)=>{
          await active.discardReview(review.intent.mutationId);
          setShared(null);
        })}/>
      </View>:null}
      {pending>0&&!review?<Button label={`Retry queued edits (${pending})`} variant="secondary" disabled={busy} onPress={()=>submit(async(_api,active)=>{
        const result=await active.flushOne();
        if(result.outcome==='review') setNotice('A queued edit needs review. The original edit remains on this device.');
      })}/>:null}
    </View>:null}
    {notice?<T accessibilityRole="alert" size={13}>{notice}</T>:null}
  </View>;
}
