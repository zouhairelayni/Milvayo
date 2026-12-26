// /src/screens/workspace/SparkCollaboration.js
import {useEffect,useRef,useState} from 'react';
import {Share,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import * as Clipboard from 'expo-clipboard';
import {Button,Input,T} from '../../ui/ui';
import {openSparkCollaboration} from '../../cloud/spark/client';
const {makeCreateIntent,makeIntent}=require('../../cloud/spark/model.cjs');
const {makeCommentIntent,makeCommentRemoval}=require('../../cloud/spark/taskNotes.cjs');

const roles=['viewer','commenter','contributor','manager'];
const inviteUrl=process.env.EXPO_PUBLIC_MILVAYO_INVITE_URL;

export default function SparkCollaboration({uid}) {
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
    if(inFlight.current) return;
    inFlight.current=true;
    setBusy(true);
    setNotice('');
    Promise.resolve().then(()=>operation(openSparkCollaboration())).catch(error=>{
      if(!mounted.current) return;
      setNotice(error.code==='workspace-in-use'?'This project is open in another tab.':
        error.code==='workspace-coordination-unavailable'?'This browser cannot coordinate project edits across tabs.':
        error.code==='permission-denied'?'Access was denied. Check the account, invitation and project role.':
        error.code==='unavailable' || error.code==='resource-exhausted'?'Firestore is unavailable. Queued edits remain on this device.':
          'The demo action could not finish. Check the project, account and connection.');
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
      setTask(null);setTitle('');setPage(null);
      setNotice(error.code==='workspace-in-use'?'This project is open in another tab.':
        error.code==='workspace-coordination-unavailable'?'This browser cannot coordinate project edits across tabs.':
        error.code==='permission-denied'?'Project access ended. Your local projects are still available.':'Project records are unavailable.');
    },{after,pageLimit:20});
  }

  async function open(api,id) {
    if(session.current) await session.current.close();
    session.current=null;
    setPage(null);setTask(null);setTitle('');setCommentPage(null);setComment('');setCurrent('');setInvite(null);setIssued(null);setShareUrl('');setPending(0);setReview(null);setShared(null);
    const next=await api.openTaskSync(id);
    if(!mounted.current) {await next.close();return;}
    session.current=next;
    setCurrent(id);setProject(id);
    listen(next);
  }

  const submit=(action)=>run(async api=>{
    if(!session.current || !current) return;
    await action(api,session.current,current);
  });
  return <View style={{gap:12}}>
    <T weight="600">Spark demo collaboration</T>
    <T muted size={13}>Your account ID is {uid}</T>
    <T muted size={13}>Use the local emulators to share demo tasks. Existing local projects stay on this device.</T>
    <Input accessibilityLabel="New demo project name" placeholder="New demo project name" value={name} onChangeText={setName} editable={!busy}/>
    <Button label="Create demo project" disabled={busy||!name.trim()} onPress={()=>run(async api=>{
      const id=Crypto.randomUUID();
      await api.createProject(id,name.trim());
      await open(api,id);
      setName('');
    })}/>
    <Button label="Find my demo projects" variant="secondary" disabled={busy} onPress={()=>run(async api=>{
      setProjects(null);
      setProjects(await api.listProjects());
    })}/>
    {projects?.rows.map(row=><Button key={row.id} label={row.name} variant="ghost" disabled={busy} onPress={()=>run(api=>open(api,row.id))}/>)}
    {projects?.nextCursor?<Button label="Next project page" variant="ghost" disabled={busy} onPress={()=>run(async api=>{
      setProjects(await api.listProjects({after:projects.nextCursor}));
    })}/>:null}
    {projects?.rows.length===0?<T muted size={13}>No projects on this page</T>:null}
    <Input accessibilityLabel="Demo project ID" placeholder="Demo project ID" value={project} onChangeText={setProject} editable={!busy}/>
    <Button label="Open demo project" variant="secondary" disabled={busy||!project.trim()} onPress={()=>run(api=>open(api,project.trim()))}/>
    {inviteUrl?<View style={{gap:8}}>
      <Input accessibilityLabel="Invitation link" placeholder="Invitation link" value={link} onChangeText={setLink} editable={!busy}/>
      <Button label="Accept invitation" variant="secondary" disabled={busy||!link.trim()} onPress={()=>run(async api=>{
        const parsed=api.invitationFromLink(link.trim(),inviteUrl);
        await api.acceptInvitation(parsed.projectId,parsed.invitationId);
        await open(api,parsed.projectId);setLink('');
      })}/>
    </View>:null}
    {current?<View style={{gap:8}}>
      <T muted size={13}>{current}</T>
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
      {!page?<T muted size={13}>Waiting for a verified project snapshot</T>:null}
      {page?.rows.map(row=><Button key={row.id} label={row.title} variant="ghost" disabled={busy} onPress={()=>{setTask(row);setTitle(row.title);setCommentPage(null);setComment('');}}/>)}
      {page?.nextCursor?<Button label="Next task page" variant="ghost" disabled={busy} onPress={()=>{setTask(null);setTitle('');listen(session.current,page.nextCursor);}}/>:null}
      <Input accessibilityLabel={task?'Edit task title':'New task title'} placeholder={task?'Edit task title':'New task title'} value={title} onChangeText={setTitle} editable={!busy}/>
      {task?<Button label="Save task title" disabled={busy||!title.trim()} onPress={()=>submit(async(_api,active)=>{
        const intent=makeIntent(task,uid,Crypto.randomUUID(),{title:title.trim()});
        if(intent) await active.enqueue(intent);
        setTask(null);setTitle('');
        const result=await active.flushOne();
        if(result.outcome==='review') setNotice('A queued edit needs review. The original edit remains on this device.');
      })}/>:<Button label="Create task" disabled={busy||!title.trim()} onPress={()=>submit(async(_api,active,id)=>{
        const intent=makeCreateIntent(id,Crypto.randomUUID(),uid,title.trim(),'Medium',Crypto.randomUUID());
        await active.enqueue(intent);
        setTitle('');
        const result=await active.flushOne();
        if(result.outcome==='review') setNotice('A queued operation needs review. Your task is still saved in the queue.');
      })}/>}
      {task?<View style={{gap:8}}>
        <Button label={commentPage?'Refresh comments':'Read comments'} variant="secondary" disabled={busy} onPress={()=>submit(async(_api,active)=>{
          setCommentPage(await active.listComments(task.id));
        })}/>
        {commentPage?<View style={{gap:8}}>
          {commentPage.rows.map(row=><View style={{gap:4}} key={row.id}>
            <T muted size={12}>{row.actorUid===uid?'You':row.actorUid}</T>
            <T>{row.body}</T>
            <Button label={`Remove comment by ${row.actorUid===uid?'you':row.actorUid}`} variant="ghost" disabled={busy}
              onPress={()=>submit(async(_api,active,id)=>{
                await active.enqueue(makeCommentRemoval(id,task.id,uid,Crypto.randomUUID(),row.id));
                const result=await active.flushOne();
                if(result.outcome==='review') setNotice('The comment change needs review.');
                else if(!active.journal().some(entry=>entry.intent.desired?.commentId===row.id)) {
                  setCommentPage(page=>({...page,rows:page.rows.filter(item=>item.id!==row.id)}));
                }
              })}/>
          </View>)}
          {commentPage.nextCursor?<Button label="Next comment page" variant="ghost" disabled={busy} onPress={()=>submit(async(_api,active)=>{
            setCommentPage(await active.listComments(task.id,{after:commentPage.nextCursor}));
          })}/>:null}
        </View>:null}
        <Input accessibilityLabel="Task comment" placeholder="Write a comment" multiline value={comment} onChangeText={setComment} editable={!busy}/>
        <Button label="Post comment" variant="secondary" disabled={busy||!comment.trim()} onPress={()=>submit(async(_api,active,id)=>{
          await active.enqueue(makeCommentIntent(id,task.id,uid,Crypto.randomUUID(),comment.trim()));
          setComment('');
          const result=await active.flushOne();
          if(result.outcome==='review') setNotice('The comment change needs review.');
          else setNotice('Refresh comments to see the latest shared notes.');
        })}/>
        <Button label="Close task editor" variant="ghost" disabled={busy} onPress={()=>{setTask(null);setTitle('');setCommentPage(null);setComment('');}}/>
      </View>:null}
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
