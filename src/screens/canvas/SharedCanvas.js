// /src/screens/canvas/SharedCanvas.js
import {useEffect,useRef,useState} from 'react';
import {View} from 'react-native';
import {useBackDismiss} from '../../app/navigation/useBackNavigation';
import {Button,Card,Input,Page,Sheet,T,downloadText} from '../../ui/ui';
import {getSparkAccount} from '../../cloud/auth/client';
import {openSparkCanvas,openSparkCollaboration} from '../../cloud/spark/client';
import {importBoardFile} from '../../canvas/importBoardFile';
import CanvasEditor from './CanvasEditor';
const {id,iso}=require('../../domain/model.cjs');
const {blocksCanvasDismissal}=require('../../cloud/spark/canvasSync.cjs');
const {syncNotice,pausedNotice}=require('../../cloud/spark/outbox.cjs');
const {incarnation,id:documentId}=require('../../cloud/spark/model.cjs');
const {canvasSourceKey,captureEditBasis,adaptEditorCommand,inverseCommand,planWrites,projectBoard,rowKey,MAX_BOARD_BYTES,MAX_ROW_BYTES,planImport}=require('../../cloud/spark/canvasModel.cjs');

export default function SharedCanvas({onBack,template}) {
 const [uid,setUid]=useState(null);
 const [activation,wake]=useState(0);
 useEffect(()=>{

  const client=getSparkAccount();
  if(client?.inactive)return client.subscribe(()=>wake(n=>n+1));
  if(!(client.target||client.emulator)||!client.controller)return;
  const update=state=>setUid(state.status==='verified'&&!state.busy?state.account?.uid:null);
  const stop=client.controller.subscribe(update);
  update(client.controller.getState());
  return stop;
 },[activation]);
 return uid?<Workspace key={uid} uid={uid} live={getSparkAccount().target?.live===true} onBack={onBack} template={template}/>:
  <Page><T>Shared Canvas requires a verified shared account</T><Button label="Back to Canvas" onPress={onBack}/></Page>;
}

function Workspace({uid,onBack,template,live}) {
 const [approvedId,setApprovedId]=useState('');
 const [projects,setProjects]=useState([]),[projectCursor,setProjectCursor]=useState(null);
 const [project,setProject]=useState(null),[boards,setBoards]=useState([]),[boardCursor,setBoardCursor]=useState();
 const [imports,setImports]=useState([]),[importCursor,setImportCursor]=useState();
 const [chosen,setChosen]=useState(null),[title,setTitle]=useState(''),[notice,setNotice]=useState('');
 const [busy,setBusy]=useState(false),[recoveryId,setRecoveryId]=useState(''),[preflight,setPreflight]=useState(null);
 const apis=useRef(null),[headers,setHeaders]=useState([]);
 function api() {
  if(!apis.current)apis.current={canvas:openSparkCanvas(uid),projects:openSparkCollaboration(uid)};
  return apis.current;
 }
 const acting=useRef(false);
 async function act(run) {
  if(acting.current)return;
  acting.current=true;
  setBusy(true);
  setNotice('');
  try{await run();}
  catch(error){setNotice(syncNotice(error));}
  finally{acting.current=false;setBusy(false);}
 }
 function listProjects(after=null) {
  return act(async()=>{
   let namedId;
   if(live){
    try{namedId=documentId(approvedId.trim());}
    catch{return setNotice('Enter a valid approved project ID.');}
   }
   const result=await api().projects.listProjects(live?{namedId}:{after});
   setProjects(old=>after?[...old,...result.rows]:result.rows);
   setProjectCursor(live?null:result.nextCursor);
  });
 }
 async function listBoards(next,cursor) {
  const page=await api().canvas.listBoards(next.id,cursor);
  setBoards(old=>cursor?[...old,...page.docs.map(doc=>doc.data())]:page.docs.map(doc=>doc.data()));
  setBoardCursor(page.size===100?page.docs.at(-1).id:undefined);
  setProject(next);
  setHeaders(await api().canvas.pendingHeaders?.(next.id)??[]);
 }
 function boardInput(board,action) {
  return {projectId:project.id,boardId:board.id,projectEpoch:incarnation(project.lifecycle).epoch,
   revision:board.revision,epoch:incarnation(board.lifecycle).epoch,action,mutationId:id('canvas-op')};
 }
 async function sendHeader(intent, board, enqueue = true, discard = false) {
  const canvas=api().canvas;
  const session=await canvas.session(project.id,intent.boardId);
  try{
   if(discard){await session.discardReview(intent.mutationId);return;}
   if(intent.action==='create')session.attachCreation(project);
   else session.attach(project,board);
   if(enqueue)await session.enqueue(intent);
   const result=await session.flushOne({explicitRetry:!enqueue});
   if(result.outcome==='paused')setNotice(pausedNotice);
   if(result.outcome==='review')setNotice('The board change needs review.');
   return result;
  }finally{
   await session.close();
   setHeaders(await canvas.pendingHeaders(project.id));
  }
 }
 function headerIntent(board,action,desired=null) {
  const {epoch,revision,...input}=boardInput(board,action);
  return {...input,kind:'canvas-header',actor:uid,revision:revision??0,boardEpoch:epoch,title:desired};
 }
 function prepareImport(archive,resume=false) {
  const bid=resume?recoveryId.trim():id('canvas');
  const plan=planImport(archive,{projectId:project.id,boardId:bid,actor:uid});
  setPreflight({archive,bid,resume,rows:plan.rows.length,archived:plan.omittedArchivedRows??0,title:plan.title});
 }
 async function importLocal(resume) {
  const archive=await importBoardFile(MAX_BOARD_BYTES+MAX_ROW_BYTES);
  if(archive!=null)prepareImport(archive,resume);
 }
 async function confirmImport() {
  const {archive,bid,resume}=preflight;
  const session=await api().canvas.stage(project.id,bid,archive,incarnation(project.lifecycle).epoch);
  try{
   setRecoveryId(bid);
   if(!resume)await session.reserve();
   let header;
   try{header=await session.attach();}
   catch(error){
    if(!resume||error.code!=='permission-denied')throw error;
    // An interrupted local stage may never have reached reservation. The
    // existing ID and original epoch are reused through create-only Rules.
    await session.reserve();
    header=await session.attach();
   }
   while(header.state==='staging'&&header.manifest.next<session.summary.records){
    const result=await session.append(header.manifest.next);
    header={...header,revision:header.revision+1,manifest:{...header.manifest,next:result.next}};
   }
   await session.finish(header);
   setRecoveryId('');
   setPreflight(null);
   await listBoards(project);
  }finally{await session.close();}
 }
 async function cancelImport() {
  const bid=recoveryId.trim();
  await api().canvas.cancelImport(project.id,bid,'cancel',id('cancel'));
  for(;;){
   const batch=await api().canvas.cleanupPage(project.id,bid);
   if(!batch.size)break;
   await api().canvas.cancelImport(project.id,bid,'cleanup',id('cleanup'),batch.docs.map(doc=>doc.id).reverse());
  }
  await api().canvas.cancelImport(project.id,bid,'cancelled',id('cancelled'));
  setRecoveryId('');
 }
 if(chosen)return <SharedEditor key={chosen.id} api={api().canvas} uid={uid} project={project} header={chosen}
  onClose={lostAccess=>{
   setChosen(null);
   if(lostAccess){setProject(null);setBoards([]);setHeaders([]);setProjects([]);setProjectCursor(null);}
  }}/>;
 const editor=project&&['owner','manager','contributor'].includes(project.role)&&incarnation(project.lifecycle).state==='active';
 return <Page>
  {live&&!project?<Input accessibilityLabel="Approved project ID" placeholder="Approved project ID"
   autoCapitalize="none" autoCorrect={false} editable={!busy} value={approvedId}
   onChangeText={value=>{if(!acting.current){setApprovedId(value);setProjects([]);setNotice('');}}}/>:null}
  <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
   <Button label="Back to Canvas" variant="secondary" onPress={onBack}/>
   {!project?<Button label="Find shared projects" onPress={()=>listProjects()} disabled={busy}/>:null}
   {project?<Button label="Change project" variant="secondary" disabled={busy} onPress={()=>{if(live){setApprovedId('');setProjects([]);}setProject(null);setHeaders([]);setBoardCursor(undefined);setTitle('');setRecoveryId('');setBoards([]);setPreflight(null);setImports([]);setImportCursor(undefined);}}/>:null}
  </View>
  {notice?<T accessibilityRole="alert">{notice}</T>:null}
  {!project?projects.map(item=><Button key={item.id} label={item.name} variant="secondary"
   onPress={()=>act(()=>listBoards(item))} disabled={busy}/>):null}
  {!project&&projectCursor?<Button label="More projects" variant="secondary" onPress={()=>listProjects(projectCursor)} disabled={busy}/>:null}
  {project?<T weight="600">{project.name} · {project.role}</T>:null}
  {editor?<Card style={{gap:8}}>
   <Input accessibilityLabel="Shared Canvas title" value={title} onChangeText={setTitle} placeholder="Canvas name"/>
   <Button label="Create shared canvas" disabled={busy||!title.trim()||headers.some(entry=>entry.intent.action==='create')} onPress={()=>act(async()=>{
    const result=await sendHeader(headerIntent({id:id('canvas')},'create',title.trim()));
    if(result.outcome==='paused')return;
    setTitle('');
    await listBoards(project);
   })}/>
   {project.role==='owner'?<View style={{gap:8}}>
    <Button label="Import a Canvas backup" variant="secondary"
     disabled={busy} onPress={()=>act(()=>importLocal(false))}/>
    <Button label="Create from brainstorm template" variant="secondary"
     disabled={busy} onPress={()=>act(()=>prepareImport(template('brainstorm',title.trim()||'Brainstorm')))}/>
   </View>:null}
  </Card>:null}
  {preflight?<Card style={{gap:8}}>
   <T weight="600">{preflight.title}</T>
   <T>{preflight.rows} records will be shared with this project's members. Original author labels are historical.</T>
   {preflight.archived?<T>{preflight.archived} archived records and their linked history stay in the original backup</T>:null}
   <Button label={preflight.resume?'Resume publication':'Publish shared copy'} disabled={busy} onPress={()=>act(confirmImport)}/>
   <Button label="Close import preview" variant="secondary" disabled={busy} onPress={()=>setPreflight(null)}/>
  </Card>:null}
  {project?.role==='owner'?<Card style={{gap:8}}>
   <Button label={importCursor?'More hidden imports':'Find hidden imports'} variant="secondary" disabled={busy}
    onPress={()=>act(async()=>{
     const result=await api().canvas.listImports(project.id,importCursor);
     setImports(old=>importCursor?[...old,...result.docs.map(doc=>doc.data())]:result.docs.map(doc=>doc.data()));
     setImportCursor(result.size===100?result.docs.at(-1).id:undefined);
    })}/>
   {imports.map(attempt=><Button key={attempt.id} label={attempt.title+' · '+attempt.state}
    variant="secondary" onPress={()=>setRecoveryId(attempt.id)}/>)}
   <Input accessibilityLabel="Canvas import attempt ID" value={recoveryId} onChangeText={setRecoveryId} placeholder="Import attempt ID"/>
   <Button label="Resume from original file" disabled={busy||!recoveryId.trim()} variant="secondary" onPress={()=>act(()=>importLocal(true))}/>
   <Button label="Cancel hidden import" disabled={busy||!recoveryId.trim()} variant="secondary" onPress={()=>act(cancelImport)}/>
  </Card>:null}
  {headers.map(({intent,state})=><Card key={intent.mutationId}>
   <T>{intent.title??intent.boardId} · {state==='review'?'Needs review':'Pending board change'}</T>
   <Button label={state==='review'?'Discard reviewed board change':'Resume board change'} disabled={busy}
    onPress={()=>act(async()=>{
     const board=boards.find(item=>item.id===intent.boardId);
     if(state!=='review'&&intent.action!=='create'&&!board)throw Error('Load this board before resuming its change');
     await sendHeader(intent,board,false,state==='review');
     await listBoards(project);
    })}/>
  </Card>)}
  {boards.map(board=><Card key={board.id} style={{gap:8}}>
   <T weight="600">{board.title}</T>
   <Button label={incarnation(board.lifecycle).state==='active'?'Open shared canvas':'View archived canvas'}
    variant="secondary" onPress={()=>setChosen(board)} disabled={busy}/>
   <Button label="Export verified backup" variant="secondary" disabled={busy} onPress={()=>act(async()=>{
    const raw=await api().canvas.exportBoard(project.id,board.id);
    if(!await downloadText(board.id+'.canvas.json',raw,'application/json'))throw Error('Canvas backup could not be saved');
   })}/>
   {editor&&project.role==='owner'?<Button label="Duplicate shared canvas" variant="secondary" disabled={busy}
    onPress={()=>act(async()=>prepareImport(await api().canvas.exportBoard(project.id,board.id)))}/>:null}
   {editor&&['owner','manager'].includes(project.role)?<Button variant="secondary"
    label={incarnation(board.lifecycle).state==='active'?'Archive shared canvas':'Restore shared canvas'}
    disabled={busy} onPress={()=>act(async()=>{
     const action=incarnation(board.lifecycle).state==='active'?'archive':'restore';
     const intent=headerIntent(board,action);
     const result=await sendHeader(intent,board);
     if(['write','duplicate'].includes(result.outcome))setBoards(old=>old.map(item=>item.id!==board.id?item:{
      ...item,revision:result.revision,lifecycle:{state:action==='archive'?'tombstoned':'active',epoch:intent.boardEpoch+1},
     }));
    })}/>:null}
  </Card>)}
  {boardCursor?<Button label="More boards" variant="secondary" onPress={()=>act(()=>listBoards(project,boardCursor))} disabled={busy}/>:null}
 </Page>;
}

function SharedEditor({api,uid,project,header,onClose}) {
 const [view,setView]=useState(null),[notice,setNotice]=useState(''),[cursor,setCursor]=useState();
 const state=useRef(null),[journal,setJournal]=useState(null);
 const pending=useRef(false),persisting=useRef(false),[retained,setRetained]=useState(null);
 const failed=useRef(null),draftReader=useRef(null);
 const history=useRef({undo:[],redo:[],direction:new Map()});
 const [sourceTasks,setSourceTasks]=useState([]),[sourceCursor,setSourceCursor]=useState();
 const [sources,setSources]=useState([]),[governanceCursor,setGovernanceCursor]=useState();
 const [readonly,setReadonly]=useState(false),[review,setReview]=useState(null),[historyOpen,setHistoryOpen]=useState(false);
 function renderRecords(value) {
  if(value.inaccessible)return;
  const journalState=value.session.snapshot();
  const display=new Map(value.records);
  for(const [mutation,receipt] of value.accepted){
   if(Object.entries(receipt.revisions).every(([key,revision])=>(display.get(key)?.revision??0)>=revision))
    value.accepted.delete(mutation);
  }
  const projectedIntents=[...Array.from(value.accepted.values(),receipt=>receipt.intent),
   ...journalState.journal.filter(entry=>entry.state==='pending'||entry.state==='attempted').map(entry=>entry.intent)];
  for(const intent of projectedIntents){
   if(intent.kind==='canvas-header')continue;
   const keys=intent.rows.map(row=>rowKey(row.kind,row.id));
   try{
    const output=planWrites(intent,keys.map(key=>display.get(key)));
    for(const update of output.writes){
     const key=keys[update.index],previous=display.get(key),now=iso();
     const {kind}=intent.rows[update.index];
     const next={...previous,...update.fields,updatedAt:now,createdAt:previous?.createdAt??now};
     if(kind==='thread')next.resolvedAt=next.data.resolved?previous?.resolvedAt??now:null;
     display.set(key,next);
    }
   }catch{break;}
  }
  const projected=projectBoard({...value.header,revision:++value.revision},display,value.pose);
  setView({...projected,basis:{project:value.project,header:value.header,records:value.records,complete:value.complete}});
  setJournal(journalState);
 }
 function reconcile(value,rows,complete) {
  value.records=new Map(rows.map(row=>[rowKey(row.kind,row.id),row]));
  value.complete=complete;
  renderRecords(value);
 }
 function watch(value,after) {
  value.session.watchPage(after,result=>{
   if(state.current!==value)return;
   setCursor(result.cursor);
   reconcile(value,result.rows,result.complete);
   if(result.invalid.length)setNotice('Invalid records were hidden. Refresh the board after repair.');
  },error=>{
   if(state.current!==value)return;
   loseAccess(value,error);
  });
 }
 useEffect(()=>{
  let alive=true,opened;
  (async()=>{
   opened=await api.session(project.id,header.id);
   if(!alive){await opened.close();return;}
   const current=opened.attach(project,header);
   const pose=await api.loadViewport(project.id,header.id);
   if(!alive)return;
   const role=current.project.role;
   const value={...current,role,pose,session:opened,revision:current.header.revision,accepted:new Map()};
   state.current=value;
   setReadonly(incarnation(current.project.lifecycle).state!=='active'||
    incarnation(current.header.lifecycle).state!=='active'||role==='viewer');
   watch(value,undefined);
  })().catch(error=>{if(alive)setNotice(syncNotice(error));});
  return ()=>{alive=false;state.current=null;void opened?.close();};
 },[api,project.id,header.id,uid]);
 const retry=()=>synchronize(true);
 async function synchronize(explicitRetry) {
  const value=state.current;
  if(!value||value.inaccessible||pending.current)return false;
  pending.current=true;
  try{
   if(failed.current){
    persisting.current=true;
    try{await value.session.retainDraft(failed.current);}
    finally{persisting.current=false;}
    failed.current=null;
    setRetained(null);
   }
   const head=value.session.snapshot().journal[0]?.intent;
   const result=await value.session.flushOne({explicitRetry});
   if(state.current!==value||value.inaccessible)return false;
   if(result.outcome==='paused'){setNotice(pausedNotice);return false;}
   if(result.outcome==='review'&&value.session.snapshot().journal[0]?.error==='permission-denied'){
    loseAccess(value,Error('Canvas access could not be verified.'));
    return false;
   }
   if(head?.kind==='canvas-header'&&['write','duplicate'].includes(result.outcome)){
    value.header={...value.header,title:head.title,revision:result.revision};
   }
   if(head?.kind==='canvas'&&['write','duplicate'].includes(result.outcome)){
    if(result.revisions)value.accepted.set(head.mutationId,{intent:head,revisions:result.revisions});
    const trail=history.current;
    const direction=trail.direction.get(head.mutationId);
    trail.direction.delete(head.mutationId);
    if(direction==='undo')trail.redo=[...trail.redo,head].slice(-30);
    else{
     trail.undo=[...trail.undo,head].slice(-30);
     if(direction!=='redo')trail.redo=[];
    }
   }
   renderRecords(value);
   setNotice(result.outcome==='review'?'This edit needs review':'');
   return result.outcome!=='review';
  }catch(error){
   if(state.current===value)setNotice(syncNotice(error));
   return false;
  }finally{pending.current=false;}
 }
 function taskEpochs() {
  return Object.fromEntries([...sourceTasks.map(task=>['task-'+task.id,task.epoch]),
   ...sources.map(row=>[canvasSourceKey(row.kind==='pm-doc'?'document':row.kind,row.id),incarnation(row.lifecycle).epoch])]);
 }
 function makeIntent(command,original,board) {
  const mutationId=id('canvas-op');
  if(command.type==='rename')return {kind:'canvas-header',actor:uid,projectId:project.id,boardId:header.id,
   projectEpoch:incarnation(original.project.lifecycle).epoch,boardEpoch:incarnation(original.header.lifecycle).epoch,
   revision:original.header.revision,action:'patch',mutationId,title:command.title};
  return adaptEditorCommand({...original,actor:uid,mutationId,sourceEpochs:original.sourceEpochs??taskEpochs()},
   command,{board:original.board??board,complete:original.complete,now:iso()});
 }
 function loseAccess(value,error) {
  value.inaccessible=true;
  const drafts=[];
  for(const {command,basis} of draftReader.current?.()??[]){
   try{
    const intent=makeIntent(command,basis);
    if(intent)drafts.push(intent);
   }catch{
    drafts.push({command,projectId:project.id,boardId:header.id,actor:uid});
   }
  }
  if(drafts.length){
   const prior=failed.current;
   failed.current=[...(prior?Array.isArray(prior)?prior:[prior]:[]),...drafts];
   setRetained(failed.current);
  }
  value.records?.clear();
  value.accepted.clear();
  setView(null);
  setCursor(undefined);
  setJournal(null);
  setSourceTasks([]);
  setSources([]);
  setNotice(syncNotice(error));
 }
 function requestClose() {
  if(blocksCanvasDismissal({pending:persisting.current,draft:failed.current})){
   setNotice('Save the draft for review or discard it. You can copy it first.');
   return false;
  }
  onClose(!!state.current?.inaccessible);
  return true;
 }
 useBackDismiss(!view,requestClose,20);
 function commit(command,board,basis,gesture=false) {
  const value=state.current;
  if(!value||value.inaccessible||pending.current||failed.current)return false;
  if(basis&&(basis.actor!==uid||basis.project.id!==project.id||basis.header.id!==header.id))return false;
  if(readonly&&!basis){setNotice('This board is read only');return false;}
  try{
   if(!value.complete&&!basis)throw Error('Load all board pages before editing');
   const commentOnly=value.role==='commenter'&&!['thread','reply','resolve','archiveThread'].includes(command.type)&&
    !(command.type==='restoreRow'&&command.kind==='thread');
   if(commentOnly&&!basis)throw Error('You can comment on this board');
   if(command.type==='rename'){
    const intent=makeIntent(command,basis??value,board);
    if(readonly||commentOnly||value.header.revision!==intent.revision||
     incarnation(value.header.lifecycle).epoch!==intent.boardEpoch||
     incarnation(value.project.lifecycle).epoch!==intent.projectEpoch){
     failed.current=intent;
     setRetained(intent);
     setNotice('The board changed while you were editing. Save the draft for review or discard it.');
     return true;
    }
    return enqueue(value,intent);
   }
   const sourceEpochs=taskEpochs();
   const intent=makeIntent(command,basis??value,board);
   if(!intent)return !gesture;
   if(basis&&(readonly||commentOnly||incarnation(value.header.lifecycle).epoch!==intent.boardEpoch||
    incarnation(value.project.lifecycle).epoch!==intent.projectEpoch||
    [...basis.records].some(([key,row])=>{
     const latest=value.records.get(key);
     return latest?.revision!==row.revision||incarnation(latest?.lifecycle).epoch!==incarnation(row.lifecycle).epoch;
    })||
    Object.entries(basis.sourceEpochs??{}).some(([key,epoch])=>sourceEpochs[key]!==epoch))){
    failed.current=intent;
    setRetained(intent);
    setNotice('The board changed while you were editing. Save the draft for review or discard it.');
    return !gesture;
   }
   const blocked=value.session.snapshot().awaiting;
   if(intent.rows.some(item=>blocked.includes(rowKey(item.kind,item.id))))throw Error('Wait for the verified record update');
   return enqueue(value,intent,gesture);
  }catch(error){setNotice(syncNotice(error));return false;}
 }
 function enqueue(value,intent,gesture=false) {
  pending.current=true;
  persisting.current=true;
  const persistence=value.session.enqueue(intent).then(()=>{
   if(state.current!==value||value.inaccessible)return {accepted:false};
   renderRecords(value);
   return {accepted:true,revision:value.revision};
  },error=>{
   if(state.current===value){failed.current=intent;setRetained(intent);setNotice(syncNotice(error));}
   return {accepted:false};
  }).finally(()=>{
   pending.current=false;
   persisting.current=false;
   if(state.current===value&&!failed.current)void synchronize(false);
  });
  return gesture?{mutationId:intent.mutationId,persistence}:true;
 }
 function travel(direction) {
  const value=state.current, stack=history.current[direction], original=stack.at(-1);
  if(!value||!original||readonly||pending.current||failed.current)return;
  try{
   const intent=inverseCommand({...value,actor:uid,mutationId:id('canvas-op')},original);
   const blocked=value.session.snapshot().awaiting;
   if(intent.rows.some(item=>blocked.includes(rowKey(item.kind,item.id))))throw Error('Wait for the verified record update');
   history.current.direction.set(intent.mutationId,direction);
   stack.pop();
   enqueue(value,intent);
  }catch(error){setNotice(syncNotice(error));}
 }
 async function exportBackup() {
  const raw=await api.exportBoard(project.id,header.id);
  if(!await downloadText(header.id+'.canvas.json',raw,'application/json'))throw Error('Canvas backup could not be saved');
 }
 async function saveViewport(pose) {
  if(blocksCanvasDismissal({pending:persisting.current,draft:failed.current})){setNotice('Save the draft for review or discard it. You can copy it first.');return false;}
  try{await api.saveViewport(project.id,header.id,pose);return true;}
  catch(error){setNotice(syncNotice(error));return false;}
 }
 const draftControls=<>
  {retained?<Button label="Copy unsaved draft" variant="secondary" onPress={async()=>{
   try{await require('expo-clipboard').setStringAsync(JSON.stringify(retained));}
   catch(error){setNotice(syncNotice(error));}
  }}/>:null}
  {retained?<Button label="Save draft for review" variant="secondary" onPress={async()=>{
   const value=state.current;
   if(!value||pending.current)return;
   pending.current=true;
   persisting.current=true;
   try {
    await value.session.retainDraft(retained);
    if(state.current===value){failed.current=null;setRetained(null);setJournal(value.session.snapshot());}
   }catch(error){if(state.current===value)setNotice(syncNotice(error));}
   finally{pending.current=false;persisting.current=false;}
  }}/>:null}
  {retained?<Button label="Discard unsaved draft" variant="secondary" disabled={persisting.current} onPress={()=>{if(persisting.current)return;failed.current=null;setRetained(null);setNotice('');}}/>:null}
 </>;
 if(!view)return <Page><T>{notice||'Opening shared canvas'}</T>{draftControls}
  <Button label="Back to shared boards" onPress={requestClose}/></Page>;

 const phase=readonly?'Read only':!state.current?.complete?'Partial board':journal?.awaiting.length?'Awaiting verification':
  journal?.journal.length?'Local changes pending':state.current.records.size>=100?'All pages loaded · earlier pages cached':'Verified board';
 const fromSources=kind=>sources.filter(row=>row.kind===kind).map(row=>({...row.data,id:row.id}));
 const scopedProject={id:project.id,name:project.name,description:'',sharedGovernanceSources:state.current?.project.editVersion===1,tasks:sourceTasks,phases:[],
  governance:{risks:fromSources('risk'),wbs:fromSources('wbs').map(row=>({...row,hours:row.hours/100})),
   docs:Object.fromEntries(fromSources('pm-doc').map(row=>[row.id,{status:row.status,values:{}}]))},
  sprints:fromSources('sprint')};
 return <View style={{flex:1}}>
  {notice?<T accessibilityRole="alert">{notice}</T>:null}
  {!readonly?<Button label={sourceCursor?'Load more task sources':'Refresh task sources'} variant="secondary" onPress={async()=>{
   const value=state.current;
   if(!value)return;
   try{
    const result=await api.sourceTasks(project.id,value.project.editVersion===1,sourceCursor);
    if(state.current===value){
     setSourceTasks(old=>sourceCursor?[...old,...result.rows]:result.rows);
     setSourceCursor(result.next);
    }
   }catch(error){if(state.current===value)setNotice(syncNotice(error));}
  }}/>:null}
  {state.current?.project.editVersion===1?<Button label={governanceCursor?'Load more governance sources':'Refresh governance sources'}
   variant="secondary" onPress={async()=>{
    const value=state.current;
    if(!value||value.inaccessible)return;
    try{
     const page=await api.sourceGovernance(project.id,governanceCursor);
     if(state.current===value&&!value.inaccessible){
      setSources(previous=>governanceCursor?[...previous,...page.rows]:page.rows);
      setGovernanceCursor(page.next);
     }
    }catch(error){if(state.current===value)setNotice(syncNotice(error));}
   }}/>:null}
  {cursor?<Button label="Load next page" variant="secondary" onPress={()=>watch(state.current,cursor)}/>:null}
  {view.unavailable.length?<Button label="Archived and unavailable records" variant="secondary" onPress={()=>setHistoryOpen(true)}/>:null}
  {historyOpen?<Sheet visible title="Canvas history" onClose={()=>setHistoryOpen(false)}>
   {view.unavailable.map(row=><Card key={rowKey(row.kind,row.id)} style={{gap:8}}>
    <T>{row.data.text||row.data.label||row.id}</T>
    <T muted>{incarnation(row.lifecycle).state==='active'?'Reference unavailable':'Archived'}</T>
    {!readonly&&incarnation(row.lifecycle).state==='tombstoned'?
     <Button label="Restore record" variant="secondary" onPress={()=>{
      if(commit({type:'restoreRow',kind:row.kind,id:row.id},view.board))setHistoryOpen(false);
     }}/>:null}
   </Card>)}
  </Sheet>:null}
  <Button label="Refresh access and page" variant="secondary" onPress={async()=>{
   const value=state.current;
   if(!value||pending.current)return;
   pending.current=true;
   try {
    const next=await value.session.refresh();
    if(state.current!==value)return;
    Object.assign(value,next);
    value.role=next.project.ownerUid===uid?'owner':next.project.roles[uid];
    setReadonly(incarnation(next.project.lifecycle).state!=='active'||
     incarnation(next.header.lifecycle).state!=='active'||value.role==='viewer');
    watch(value,undefined);
   }catch(error){if(state.current===value)loseAccess(value,error);}
   finally{pending.current=false;}
  }}/>
  {journal?.awaiting.length?<Button label="Verify pending revisions" variant="secondary" onPress={async()=>{
   const value=state.current;
   if(!value)return;
   try{
    for(const key of journal.awaiting){
     const row=await value.session.confirmRow(key);
     if(state.current!==value)return;
     value.records.set(key,row);
    }
    if(state.current===value)renderRecords(value);
   }catch(error){if(state.current===value)setNotice(syncNotice(error));}
  }}/>:null}
  {journal?.journal.length||retained?<Button label="Retry pending edits" variant="secondary" onPress={retry}/>:null}
  {draftControls}
  {journal?.journal[0]?.state==='review'&&journal.journal[0].intent.kind==='canvas'?<Button label="Preview current server records" variant="secondary" onPress={async()=>{
   const value=state.current;
   if(!value)return;
   try{
    const result=await value.session.previewReview(journal.journal[0].intent.mutationId);
    if(state.current===value){setReview(result);setNotice(result.matches?'The server has the same edit':'The server differs from this draft');}
   }catch(error){setNotice(syncNotice(error));}
  }}/>:null}
  {review?.matches&&journal?.journal[0]?.state==='review'?<Button label="Keep the matching server edit" variant="secondary" onPress={async()=>{
   const value=state.current;
   if(!value)return;
   try{
    await value.session.acceptReviewMatch(journal.journal[0].intent.mutationId);
    if(state.current===value){setReview(null);setJournal(value.session.snapshot());}
   }catch(error){setNotice(syncNotice(error));}
  }}/>:null}
  {journal?.journal[0]?.state==='review'?<Button label="Discard reviewed edit" variant="secondary" onPress={async()=>{
   const value=state.current;
   if(!value)return;
   try{await value.session.discardReview(journal.journal[0].intent.mutationId);
    if(state.current===value){setReview(null);setJournal(value.session.snapshot());}
   }catch(error){setNotice(syncNotice(error));}
  }}/>:null}
  <CanvasEditor board={view.board} project={scopedProject} scope={uid+':'+project.id+':'+header.id}
   onClose={requestClose} shared={{governanceSources:state.current?.project.editVersion===1,draftReader,commit,retry,saveViewport,travel,exportBackup,status:phase,sourceComplete:!sourceCursor&&sourceTasks.length>0,
    capture:(board,targets)=>captureEditBasis(view.basis,board,targets,uid,taskEpochs()),
    canUndo:history.current.undo.length>0,canRedo:history.current.redo.length>0}}/>
 </View>;
}
