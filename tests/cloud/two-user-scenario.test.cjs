// /tests/cloud/two-user-scenario.test.cjs
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),{createRequire}=require('node:module'),crypto=require('node:crypto');
const {database,generate}=require('../helpers/cloud-fake.cjs'),S=require('../../src/cloud/schema.cjs'),model=require('../../src/domain/model.cjs');
// The real session (src/cloud/session.cjs) talking to the real v4 server code on the in-memory database, for two people. Only the Firebase client and the clock are replaced.
const OPTIONS={host:'127.0.0.1',email:'x',password:'x',orgId:'org',workspaceId:'main'};
function harness({tasks=12,projects=2}={}){
 const x=database(generate({tasks,objects:3,projects}),{protocol:4});x.grant('bob',{workspaceRole:'manager',projects:{}});
 const listeners=new Set(),headOf=id=>x.rtdb.nodes.get(`heads/org/main/${id}`)||{at:0,n:0};let offset=0;const intervals=[];
 class ClockDate extends Date{static now(){return Date.now()+offset;}constructor(...a){if(a.length)super(...a);else super(ClockDate.now());}}
 const file=path.resolve(__dirname,'../../src/cloud/session.cjs'),actual=createRequire(file),sessions=[];
 const person=uid=>{
  const log=[],storageData=new Map(),storage={getItem:async k=>storageData.get(k)||null,setItem:async(k,v)=>storageData.set(k,v),removeItem:async k=>storageData.delete(k)};
  let workspace=generate({tasks:1,objects:0,seed:1}),revoked=false;
  const client={config:{host:'127.0.0.1'},login:async()=>uid,publish:async()=>{},close:async()=>{},
   request:async body=>{if(body.action==='presenceAuthorize')return {};log.push(body);if(revoked)throw Object.assign(new Error('Revoked'),{code:'permission-denied'});return x.service.execute(uid,JSON.parse(JSON.stringify(body)));},
   projectHeads:(_scope,ids,onHead,onLive)=>{const l={ids,onHead};listeners.add(l);onLive(true);for(const id of ids)onHead(id,headOf(id));return()=>listeners.delete(l);}};
  const module={exports:{}};
  vm.runInNewContext(fs.readFileSync(file,'utf8'),{module,exports:module.exports,require:id=>id==='./client'?{createEmulatorClient:async()=>client}:id==='expo-crypto'?{randomUUID:crypto.randomUUID}:actual(id),setInterval:fn=>{intervals.push(fn);return intervals.length;},clearInterval(){},Date:ClockDate});
  const session=module.exports.createCloudSession({storage,getWorkspace:()=>workspace,getLocalId:()=>'main',applyRemote:async(next)=>{workspace=next;}});
  const me={session,log,storage,storageData,get workspace(){return workspace;},set workspace(v){workspace=v;},set revoked(v){revoked=v;},
   actions:()=>log.map(b=>b.action+(b.projectId?':'+b.projectId:'')),
   edit:async fn=>{const next=structuredClone(workspace);fn(next);workspace=next;await session.capture(next);},
   connect:()=>session.connect({...OPTIONS})};
  sessions.push(me);return me;
 };
 const settle=async()=>{for(let i=0;i<12;i++)await new Promise(r=>setImmediate(r));};
 // A moved signal wakes the listeners; the 5-second poll timer then runs the pull, exactly as on a device.
 const pump=async()=>{for(const l of [...listeners])for(const id of l.ids)l.onHead(id,headOf(id));await settle();for(const fn of intervals.slice())fn();await settle();};
 const advance=async ms=>{offset+=ms;for(const fn of intervals.slice())fn();await settle();};
 const live=()=>new Map([...x.rows.entries()].filter(([k,v])=>k.startsWith(x.root+'/records/')&&!v.deleted).map(([,v])=>[v.key,S.stable(v.data)]));
 const view=ws=>new Map(S.pack(ws).map(r=>[r.key,S.stable(r.data)]));
 return {x,person,pump,advance,settle,live,view,headOf};
}
const firstTask=ws=>ws.projects[0].tasks[0];
const converged=(h,...people)=>{const server=h.live();for(const p of people)assert.deepEqual(h.view(p.workspace),server);};
const {isGone}=require('../../src/cloud/conflictGone.cjs');
const D=require('../../src/cloud/diagnostics.cjs');
// 0.8.30 (audit F2): a conflict on a record that someone else deleted can be cleared with "Keep cloud version". Planner-tested level (fake in-memory cloud).

// --- when does a record count as deleted? ---
const rec=(kind,id,over={})=>({key:kind+'~'+id,kind,id,projectId:'p1',boardId:'',data:{title:id},order:0,revision:3,...over});
const T=rec('tasks','t1'),P=rec('projects','p1',{projectId:'p1'});
const edit=r=>({key:r.key,before:r,after:{...r,data:{...r.data,title:'mine'}},baseRevision:3});
test('deleted: the cloud has no live copy, the project is readable, and there is a marker or a "deleted" refusal',()=>{
 assert.equal(isGone(edit(T),{error:''},[P],[{...T,deleted:true}]),true,'this device holds the deleted marker');
 assert.equal(isGone(edit(T),{error:'Deleted records require an explicit authorized restore'},[P],[]),true,'the server said so');
});
test('not deleted: still in the cloud, a create, no evidence, or the project is no longer readable (access change)',()=>{
 assert.equal(isGone(edit(T),{error:'deleted'},[P,T],[]),false,'a live copy exists');
 assert.equal(isGone({key:T.key,before:null,after:T,baseRevision:0},{error:'deleted'},[P],[{...T,deleted:true}]),false,'a create is never "deleted"');
 assert.equal(isGone(edit(T),{error:'Same field changed'},[P],[]),false,'missing without any evidence of deletion');
 assert.equal(isGone(edit(T),{error:'Deleted records require an explicit authorized restore'},[],[{...T,deleted:true}]),false,'project not readable: that is access, not deletion');
 assert.equal(isGone(edit(T),{error:'Project access was revoked'},[P],[]),false);
});

// --- the real session: Bob deletes a task while Alice has an unsent edit on it ---
const canvasDomain=require('../../src/domain/canvas.cjs'),Diag=require('../../src/cloud/diagnostics.cjs');
// FIX-11 (0.8.36): whole-scenario tests with TWO different users, a fake clock and the real session code, ending with the checks the owner's QA ends with:
// nothing waiting, nothing needing review, Compare says "same records" on both, and both devices show the same tasks and Canvas.
// Planner-tested only: this is still an in-memory server. It does not replace testing on two real devices; it makes the checks the owner makes by hand repeatable.
const stamp=()=>new Date().toISOString();
const canvasEdit=(p,command)=>p.edit(ws=>{const pr=ws.projects[0],b=pr.canvases[0];ws.projects[0]=canvasDomain.saveBoard(pr,canvasDomain.changeBoard(b,command,stamp()),b.revision);});
const view=p=>({tasks:p.workspace.projects[0].tasks.map(t=>[t.id,t.title,t.priority]),objects:p.workspace.projects[0].canvases[0].objects.map(o=>[o.id,o.x,o.y,o.text]).sort(),connectors:p.workspace.projects[0].canvases[0].connectors.map(c=>[c.id,c.from,c.to]).sort()});
async function settle(h,people,{resolve=false}={}){
 // Like a person waiting: let everything send, wait for the safety check to pull, resolve anything left with "Keep cloud version", and only stop after a calm round with nothing new.
 let calm=0;
 for(let round=0;round<16&&calm<2;round++){
  for(let i=0;i<4;i++){await h.advance(2500);await h.pump();}
  for(const p of people){await p.session.syncNow();}
  await h.advance(65000);await h.pump();
  if(resolve)for(const p of people){const r=await p.session.loadConflicts();for(const c of r.conflicts){try{await p.session.resolveConflict(c.id,'remote',r.remote);}catch(e){if(!/not available in the cloud/.test(e.message))throw e;}}}
  const clean=people.every(p=>{const s=p.session.getState();return s.waiting===0&&s.conflicts===0&&s.local===0;});
  calm=clean?calm+1:0;
 }
}
async function assertSettled(h,people,label){
 await settle(h,people,{resolve:true});
 for(const p of people){const s=p.session.getState();assert.equal(s.waiting,0,label+': waiting');assert.equal(s.conflicts,0,label+': conflicts');assert.equal(s.local,0,label+': not shared yet');
  const c=await p.session.compare();assert.equal(c.allSame,true,label+': Compare with cloud says same records\n'+Diag.formatCompare(c));}
 assert.deepEqual(view(people[0]),view(people[1]),label+': both devices show the same tasks and Canvas');
}
test('the owner QA script, two users: rename both ways, reorder, Canvas note + connector + move, delete, then settle',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 const t=alice.workspace.projects[0].tasks.map(x=>x.id);
 await alice.edit(ws=>{ws.projects[0].tasks.find(x=>x.id===t[0]).title='Alice renamed';});await h.advance(3000);await h.pump();
 assert.equal(bob.workspace.projects[0].tasks.find(x=>x.id===t[0]).title,'Alice renamed');
 await bob.edit(ws=>{ws.projects[0].tasks.find(x=>x.id===t[1]).title='Bob renamed';});await h.advance(3000);await h.pump();
 assert.equal(alice.workspace.projects[0].tasks.find(x=>x.id===t[1]).title,'Bob renamed');
 await alice.edit(ws=>{const l=ws.projects[0].tasks,i=l.findIndex(x=>x.id===t[4]),[m]=l.splice(i,1);l.splice(1,0,m);});await h.advance(3000);await h.pump();
 const b=alice.workspace.projects[0].canvases[0],[o1,o2]=b.objects;
 await canvasEdit(alice,{type:'add',objects:[canvasDomain.createObject({id:'n-alice',boardId:b.id,type:'note',x:10,y:20,text:'Alice',now:stamp(),zIndex:50})]});await h.advance(3000);await h.pump();
 await canvasEdit(alice,{type:'connect',edge:{id:'e-alice',from:'n-alice',to:o1.id,label:'',style:'curve',arrow:true}});await h.advance(3000);await h.pump();
 await canvasEdit(bob,{type:'move',ids:[o2.id],dx:30,dy:5});await h.advance(3000);await h.pump();
 await alice.edit(ws=>{ws.projects[0].tasks=ws.projects[0].tasks.filter(x=>x.id!==t[6]);});await h.advance(3000);await h.pump();
 await assertSettled(h,[alice,bob],'QA script');
 assert.ok(!bob.workspace.projects[0].tasks.some(x=>x.id===t[6]),'the deleted task is gone on the other device');
});
// A small seeded random player: both users keep editing, sometimes at the same moment, sometimes with the live signal "silent" (no pump).
function player(seed){let s=seed>>>0;const r=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};return {r,int:n=>Math.floor(r()*n),pick:a=>a[Math.floor(r()*a.length)]};}
for(const seed of [1,2,3,4,5,6,7,8]){
 test('random two-user session, seed '+seed+': whatever they do, both end settled with the same records',async()=>{
  const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
  const P=player(seed),people=[alice,bob];let serial=0;
  for(let step=0;step<40;step++){
   const who=P.pick(people),ws0=who.workspace.projects[0],kind=P.int(7);
   if(kind===0||kind===1){const id=P.pick(ws0.tasks).id;await who.edit(ws=>{ws.projects[0].tasks.find(x=>x.id===id).title='T'+(++serial);});}
   else if(kind===2){const l=ws0.tasks;const id=P.pick(l).id,to=P.int(l.length);await who.edit(ws=>{const a=ws.projects[0].tasks,i=a.findIndex(x=>x.id===id);if(i<0)return;const [m]=a.splice(i,1);a.splice(Math.min(to,a.length),0,m);});}
   else if(kind===3){const o=P.pick(ws0.canvases[0].objects);try{await canvasEdit(who,{type:'move',ids:[o.id],dx:P.int(60)-30,dy:P.int(60)-30});}catch{}}
   else if(kind===4){const b=ws0.canvases[0];try{await canvasEdit(who,{type:'add',objects:[canvasDomain.createObject({id:'n-'+seed+'-'+(++serial),boardId:b.id,type:'note',x:P.int(900),y:P.int(600),text:'N'+serial,now:stamp(),zIndex:60+serial})]});}catch{}}
   else if(kind===5){const ids=ws0.canvases[0].objects.map(o=>o.id);if(ids.length>3){try{await canvasEdit(who,{type:'remove',ids:[P.pick(ids)]});}catch{}}}
   else {const id=P.pick(ws0.tasks).id;await who.edit(ws=>{ws.projects[0].tasks.find(x=>x.id===id).priority=P.pick(['Low','Medium','High','Critical']);});}
   await h.advance(200+P.int(2500));if(P.r()<.6)await h.pump();
  }
  await assertSettled(h,people,'seed '+seed);
 });
}

// --- the three fixes found by the scenarios above (0.8.36) ---
test('a change waiting for review does not stop the other person\'s changes from arriving, and stays safe in the queue',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 const ids=alice.workspace.projects[0].tasks.map(t=>t.id),title=(p,id)=>p.workspace.projects[0].tasks.find(t=>t.id===id).title;
 await alice.edit(ws=>{ws.projects[0].tasks.find(t=>t.id===ids[0]).title='Alice';});await bob.edit(ws=>{ws.projects[0].tasks.find(t=>t.id===ids[0]).title='Bob';});
 await bob.session.syncNow();await alice.session.syncNow();
 assert.equal(alice.session.getState().conflicts,1,'Alice has one conflict to review');
 await bob.edit(ws=>{ws.projects[0].tasks.find(t=>t.id===ids[3]).title='Bob other';});await bob.session.syncNow();
 await h.advance(70000);await h.pump();await alice.session.syncNow();await h.advance(70000);await h.pump();
 assert.equal(title(alice,ids[3]),'Bob other','the other task still arrives');
 assert.equal(alice.session.getState().conflicts,1,'the conflict is still there, waiting for her');
 const r=await alice.session.loadConflicts();assert.equal(r.conflicts[0].changes[0].after.data.title,'Alice','her original edit is intact in the queue');
});
test('two people editing the same Canvas: the board counter is bookkeeping, not a conflict',()=>{
 const board=(rev,extra={})=>({key:'canvases~p~~b',kind:'canvases',projectId:'p',boardId:'',id:'b',order:0,data:{id:'b',title:'T',revision:rev,updatedAt:'a',viewport:{x:0},...extra}});
 const merged=S.mergeChange(board(7),{before:board(5),after:board(6)});
 assert.equal(merged.data.revision,6);
 assert.throws(()=>S.mergeChange(board(7,{title:'Theirs'}),{before:board(5),after:board(6,{title:'Mine'})}),/Concurrent change to title/,'a real field (the title) still conflicts');
});
test('Compare looks at the ORDER of items, not at the position numbers (gaps and fractions are normal in the cloud)',()=>{
 const r=(id,order)=>({key:'tasks~p~~'+id,kind:'tasks',projectId:'p',boardId:'',id,data:{id},order});
 assert.equal(D.compareRecords([r('a',0),r('b',1),r('c',2)],[r('a',1),r('b',1.5),r('c',9)]).allSame,true,'same order, different numbers');
 assert.equal(D.compareRecords([r('a',0),r('b',1),r('c',2)],[r('b',1),r('a',1.5),r('c',9)]).allSame,false,'a real order difference is still reported');
});

// --- 0.8.41: rename and archive a Canvas board (owner approved 2026-11-23). Planner-tested only. ---
const boardRecord=h=>[...h.x.rows.values()].find(r=>r.kind==='canvases'&&!r.deleted);
test('a board rename and an archive reach the cloud and the other person; un-archiving works too; objects are untouched',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 const objects=()=>[...h.x.rows.values()].filter(r=>r.kind==='canvas.objects'&&!r.deleted).length,n=objects();
 await canvasEdit(alice,{type:'rename',title:'Roadmap board'});await h.advance(3000);await h.pump();
 assert.equal(boardRecord(h).data.title,'Roadmap board');assert.equal(alice.session.getState().pending,0);
 await canvasEdit(alice,{type:'archive',archived:true});await h.advance(3000);await h.pump();
 assert.ok(boardRecord(h).data.archivedAt,'archived in the cloud');
 await h.advance(65000);await h.pump();await bob.session.syncNow();await h.advance(65000);await h.pump();
 assert.equal(bob.workspace.projects[0].canvases[0].title,'Roadmap board','Bob sees the new name');assert.ok(bob.workspace.projects[0].canvases[0].archivedAt,'Bob sees it archived');
 await canvasEdit(alice,{type:'archive',archived:false});await h.advance(3000);await h.pump();assert.equal(boardRecord(h).data.archivedAt??null,null);
 assert.equal(objects(),n,'no object was changed');
});
test('two people renaming the same board is an ordinary conflict, and Keep cloud version settles it for both',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 await canvasEdit(alice,{type:'rename',title:'Alice name'});await canvasEdit(bob,{type:'rename',title:'Bob name'});
 await bob.session.syncNow();await alice.session.syncNow();await h.advance(3000);await h.pump();
 await settle(h,[alice,bob],{resolve:true});await assertSettled(h,[alice,bob],'board rename conflict');
 assert.equal(alice.workspace.projects[0].canvases[0].title,bob.workspace.projects[0].canvases[0].title);
});

// --- 0.8.42: create and delete a Canvas board (owner approved 2026-11-23). Planner-tested only. ---
const canvasEditAt=(p,id,command)=>p.edit(ws=>{const pr=ws.projects[0],b=pr.canvases.find(x=>x.id===id);ws.projects[0]=canvasDomain.saveBoard(pr,canvasDomain.changeBoard(b,command,stamp()),b.revision);});
const newBoard=(p,id,title)=>p.edit(ws=>{const pr=ws.projects[0];ws.projects[0]={...pr,canvases:[...pr.canvases,canvasDomain.createBoard({id,projectId:pr.id,title,now:stamp()})]};});
const liveBoards=h=>[...h.x.rows.values()].filter(r=>r.kind==='canvases'&&!r.deleted),liveKids=(h,id)=>[...h.x.rows.values()].filter(r=>r.boardId===id&&r.kind.startsWith('canvas.')&&!r.deleted);
const addNotes=(p,id,n,prefix)=>canvasEditAt(p,id,{type:'add',objects:Array.from({length:n},(_,k)=>canvasDomain.createObject({id:prefix+k,boardId:id,type:'note',x:10*k,y:5*k,text:'N'+k,now:stamp(),zIndex:70+k}))});
test('a new board, then notes and a connector on it, reach the cloud and the other person',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 const before=alice.workspace.projects[0].canvases.length;
 await newBoard(alice,'board-new','Second board');await addNotes(alice,'board-new',2,'nb-');await canvasEditAt(alice,'board-new',{type:'connect',edge:{id:'nb-edge',from:'nb-0',to:'nb-1',label:'',style:'curve',arrow:true}});
 await h.advance(3000);await h.pump();
 assert.ok(liveBoards(h).some(r=>r.id==='board-new'),'the board is in the cloud');assert.equal(liveKids(h,'board-new').length,3,'2 notes and 1 connector');
 assert.equal(alice.session.getState().pending,0,alice.session.getState().error);assert.equal(alice.session.getState().local,0,'nothing is "not shared yet"');
 await settle(h,[alice,bob]);assert.equal(bob.workspace.projects[0].canvases.length,before+1,'Bob sees the new board');
 const nb=bob.workspace.projects[0].canvases.find(b=>b.id==='board-new');assert.equal(nb.objects.length,2);assert.equal(nb.connectors.length,1);assert.equal(nb.title,'Second board');
 await assertSettled(h,[alice,bob],'board create');
});
test('an archived board is deleted for both people with its notes, connectors and comments; the first board is untouched',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 const first=liveKids(h,alice.workspace.projects[0].canvases[0].id).length,before=alice.workspace.projects[0].canvases.length;
 await newBoard(alice,'board-gone','Short lived');await addNotes(alice,'board-gone',3,'g-');await canvasEditAt(alice,'board-gone',{type:'connect',edge:{id:'g-edge',from:'g-0',to:'g-1',label:'',style:'curve',arrow:true}});
 await settle(h,[alice,bob]);assert.equal(bob.workspace.projects[0].canvases.length,before+1);
 await canvasEditAt(alice,'board-gone',{type:'archive',archived:true});await h.advance(3000);await h.pump();
 await alice.edit(ws=>{const pr=ws.projects[0],b=pr.canvases.find(x=>x.id==='board-gone');ws.projects[0]=canvasDomain.deleteBoard(pr,b.id,b.revision);});
 await h.advance(3000);await h.pump();
 assert.equal(alice.session.getState().pending,0,alice.session.getState().error);
 assert.equal(liveKids(h,'board-gone').length,0,'its notes and connector are gone in the cloud');assert.ok(!liveBoards(h).some(r=>r.id==='board-gone'));
 await settle(h,[alice,bob]);assert.equal(bob.workspace.projects[0].canvases.length,before,'Bob no longer has the board');
 assert.equal(liveKids(h,alice.workspace.projects[0].canvases[0].id).length,first,'the first board is untouched');
 await assertSettled(h,[alice,bob],'board delete');
});
test('the server refuses to delete a board that was not archived first, and a stale revision is a conflict, not a delete',async()=>{
 const h=harness(),alice=h.person('alice');await alice.connect();await h.settle();
 await newBoard(alice,'board-keep','Keep me');await h.advance(3000);await h.pump();
 const rec=liveBoards(h).find(r=>r.id==='board-keep'),req={action:'deleteCanvasBoard',projectId:rec.projectId,boardId:'board-keep',baseRevision:rec.revision,opId:'t-1'};
 await assert.rejects(()=>alice.session.request(req),/Archive the Canvas/);
 const stale=await alice.session.request({...req,baseRevision:rec.revision+7,opId:'t-2'});assert.equal(stale.ok,false);assert.equal(stale.code,'conflict');
 assert.ok(liveBoards(h).some(r=>r.id==='board-keep'),'still there');
});
test('a board with more than 99 items is refused whole (nothing half-deleted); deleting items first lets it through',async()=>{
 const h=harness(),alice=h.person('alice');await alice.connect();await h.settle();
 await newBoard(alice,'board-big','Big');await canvasEditAt(alice,'board-big',{type:'archive',archived:true});await h.advance(3000);await h.pump();
 const pid=alice.workspace.projects[0].id,proto=[...h.x.rows.values()].find(r=>r.kind==='canvas.objects'&&r.projectId===pid);
 for(let i=0;i<100;i++){const id='big-'+i,key=S.keyOf('canvas.objects',proto.projectId,id,'board-big'),path='orgs/org/workspaces/main/records/'+key;h.x.rows.set(path,{...proto,key,id,boardId:'board-big',data:{...proto.data,id,boardId:'board-big',text:'x'+i},revision:1,deleted:false});}
 const rec=liveBoards(h).find(r=>r.id==='board-big'),req={action:'deleteCanvasBoard',projectId:rec.projectId,boardId:'board-big',baseRevision:rec.revision,opId:'t-3'};
 await assert.rejects(()=>alice.session.request(req),/more than 99/);
 assert.equal(liveKids(h,'board-big').length,100,'nothing was deleted');assert.ok(liveBoards(h).some(r=>r.id==='board-big'));
 for(let i=0;i<10;i++)h.x.rows.get('orgs/org/workspaces/main/records/'+S.keyOf('canvas.objects',proto.projectId,'big-'+i,'board-big')).deleted=true;
 const ok=await alice.session.request({...req,opId:'t-4'});assert.equal(ok.ok,true);assert.equal(liveKids(h,'board-big').length,0);assert.ok(!liveBoards(h).some(r=>r.id==='board-big'));
 const again=await alice.session.request({...req,opId:'t-5'});assert.equal(again.alreadyApplied,true,'a repeat is harmless');
});
test('permissions: a viewer cannot create a board, a contributor can but cannot delete one, and bad data is refused',async()=>{
 const h=harness(),alice=h.person('alice');h.x.grant('vera',{workspaceRole:'viewer',projects:{}});h.x.grant('carol',{workspaceRole:'contributor',projects:{}});
 await alice.connect();await h.settle();
 await newBoard(alice,'board-perm','Perm');await canvasEditAt(alice,'board-perm',{type:'archive',archived:true});await h.advance(3000);await h.pump();
 const rec=liveBoards(h).find(r=>r.id==='board-perm'),vera=h.person('vera'),carol=h.person('carol');await vera.connect();await carol.connect();
 const mk=over=>({action:'createCanvasBoard',projectId:rec.projectId,boardId:'board-x',order:5,data:{...rec.data,id:'board-x'},opId:'p-1',...over});
 await assert.rejects(()=>vera.session.request(mk({})),/permission|outside the scoped grant|unavailable/i);
 await assert.rejects(()=>alice.session.request(mk({data:{...rec.data,id:'board-x',title:''}})),/canonical board schema/);
 await assert.rejects(()=>alice.session.request(mk({data:{...rec.data,id:'other'},opId:'p-2'})),/own ID/);
 const made=await carol.session.request(mk({boardId:'board-c',data:{...rec.data,id:'board-c',archivedAt:null},opId:'p-3'}));assert.equal(made.ok,true,'a contributor may create');
 await assert.rejects(()=>carol.session.request({action:'deleteCanvasBoard',projectId:rec.projectId,boardId:'board-perm',baseRevision:rec.revision,opId:'p-4'}),/permission|outside the scoped grant|unavailable/i);
 assert.ok(liveBoards(h).some(r=>r.id==='board-perm'),'still there');
 const dup=await carol.session.request(mk({boardId:'board-c',data:{...rec.data,id:'board-c',archivedAt:null},opId:'p-3'}));assert.equal(dup.duplicate,true,'the same request twice is harmless');
});

// --- 0.8.43: group / ungroup and linked objects (owner approved 2026-11-23). Planner-tested only. ---
const frameFor=(id,boardId)=>canvasDomain.createObject({id,boardId,type:'frame',x:0,y:0,width:600,height:400,zIndex:1,text:'Group',now:stamp()});
const cloudObj=(h,id)=>[...h.x.rows.values()].find(r=>r.kind==='canvas.objects'&&r.id===id&&!r.deleted);
test('group two notes, then ungroup: the frame, the group links and the ungroup reach the cloud and the other person',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 await newBoard(alice,'board-grp','Groups');await addNotes(alice,'board-grp',3,'q-');await settle(h,[alice,bob]);
 await canvasEditAt(alice,'board-grp',{type:'group',ids:['q-0','q-1'],frame:frameFor('frame-1','board-grp')});
 await settle(h,[alice,bob]);
 assert.equal(alice.session.getState().local,0,'nothing is "not shared yet"');
 assert.equal(cloudObj(h,'frame-1').data.type,'frame');assert.equal(cloudObj(h,'q-0').data.groupId,'frame-1');assert.equal(cloudObj(h,'q-1').data.groupId,'frame-1');assert.equal(cloudObj(h,'q-2').data.groupId,'');
 const seen=bob.workspace.projects[0].canvases.find(b=>b.id==='board-grp').objects;assert.equal(seen.find(o=>o.id==='q-0').groupId,'frame-1');assert.ok(seen.find(o=>o.id==='frame-1'));
 await assertSettled(h,[alice,bob],'group');
 await canvasEditAt(bob,'board-grp',{type:'ungroup',id:'frame-1'});await settle(h,[alice,bob]);
 assert.equal(cloudObj(h,'q-0').data.groupId,'');assert.equal(cloudObj(h,'q-1').data.groupId,'');assert.ok(cloudObj(h,'frame-1'),'the frame stays');
 assert.equal(alice.workspace.projects[0].canvases.find(b=>b.id==='board-grp').objects.find(o=>o.id==='q-0').groupId,'','Alice sees it ungrouped');
 await assertSettled(h,[alice,bob],'ungroup');
});
test('a linked object (live link and snapshot) is created, its view changed, and shared; a frame deleted at the same moment is refused cleanly',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 const pid=alice.workspace.projects[0].id;await newBoard(alice,'board-lnk','Links');await settle(h,[alice,bob]);
 const live=canvasDomain.createObject({id:'lk-live',boardId:'board-lnk',type:'linked',x:5,y:5,text:'Task',now:stamp(),zIndex:3,sourceLink:{sourceType:'task',sourceId:alice.workspace.projects[0].tasks?.[0]?.id||'t1',projectId:pid,mode:'live',view:'tree',direction:'down',scopeType:'project',scopeId:''}});
 const snap=canvasDomain.createObject({id:'lk-snap',boardId:'board-lnk',type:'linked',x:300,y:5,text:'Card',now:stamp(),zIndex:4,sourceLink:{sourceType:'project',sourceId:pid,projectId:pid,mode:'snapshot',originProjectId:pid,capturedAt:stamp(),revision:'r1',snapshot:{kind:'card',title:'Plan',lines:['a','b']}}});
 await canvasEditAt(alice,'board-lnk',{type:'add',objects:[live,snap]});await settle(h,[alice,bob]);
 assert.equal(alice.session.getState().local,0);assert.equal(cloudObj(h,'lk-live').data.sourceLink.mode,'live');assert.equal(cloudObj(h,'lk-snap').data.sourceLink.snapshot.title,'Plan');
 assert.equal(bob.workspace.projects[0].canvases.find(b=>b.id==='board-lnk').objects.length,2,'Bob sees both linked objects');
 await canvasEditAt(alice,'board-lnk',{type:'patch',id:'lk-live',patch:{sourceLink:{...live.sourceLink,view:'mind',direction:'right'}}});await settle(h,[alice,bob]);
 assert.equal(cloudObj(h,'lk-live').data.sourceLink.view,'mind');assert.equal(bob.workspace.projects[0].canvases.find(b=>b.id==='board-lnk').objects.find(o=>o.id==='lk-live').sourceLink.view,'mind');
 await assertSettled(h,[alice,bob],'linked');
});
test('joining a group is refused by the server when the frame is gone, locked, nested, or the object is already grouped',async()=>{
 const h=harness(),alice=h.person('alice');await alice.connect();await h.settle();
 await newBoard(alice,'board-gr2','G2');await addNotes(alice,'board-gr2',4,'w-');
 await canvasEditAt(alice,'board-gr2',{type:'group',ids:['w-0','w-1'],frame:frameFor('fr-a','board-gr2')});await h.advance(3000);await h.pump();
 const rec=id=>cloudObj(h,id),join=(id,frame,op)=>alice.session.request({action:'patchCanvas',projectId:rec(id).projectId,boardId:'board-gr2',objectId:id,baseRevision:rec(id).revision,set:{groupId:frame},opId:op});
  await assert.rejects(()=>join('w-3','no-such-frame','j1'),/group frame is unavailable/);
 await assert.rejects(()=>join('w-3','w-2','j2'),/group frame is unavailable/);
 const same=await join('w-0','fr-a','j3');assert.equal(same.ok,true,'joining the group it is already in changes nothing');
 await canvasEditAt(alice,'board-gr2',{type:'group',ids:['w-2','w-3'],frame:frameFor('fr-b','board-gr2')});await h.advance(3000);await h.pump();
 await assert.rejects(()=>join('w-0','fr-b','j3b'),/Ungroup first/);
 await addNotes(alice,'board-gr2',1,'x-');await h.advance(3000);await h.pump();
 await assert.rejects(()=>join('fr-a','fr-a','j4'),/nested grouping is unavailable|own frame/);
 await canvasEditAt(alice,'board-gr2',{type:'lock',id:'fr-a',locked:true});await h.advance(3000);await h.pump();
 await assert.rejects(()=>join('x-0','fr-a','j5'),/Unlock the object/);
 const ok=await alice.session.request({action:'patchCanvas',projectId:rec('x-0').projectId,boardId:'board-gr2',objectId:'fr-a',baseRevision:rec('fr-a').revision,set:{locked:false},opId:'j6'});assert.equal(ok.ok,true);
 const joined=await join('x-0','fr-a','j7');assert.equal(joined.ok,true);assert.equal(rec('x-0').data.groupId,'fr-a');
});

// --- 0.8.44: Canvas comments (owner approved 2026-11-23). Planner-tested only. ---
const threadOf=(h,id)=>[...h.x.rows.values()].find(r=>r.kind==='canvas.threads'&&r.id===id&&!r.deleted);
const newThread=(id,objectId,text)=>({id,objectId,x:0,y:0,resolvedAt:null,messages:[{id:id+'-m1',authorId:'local-device',text,at:stamp()}]});
const reply=(tid,n,text)=>({type:'reply',id:tid,message:{id:tid+'-m'+n,authorId:'local-device',text,at:stamp()}});
test('a comment thread: started by one person, replied to and resolved by the other, both see everything',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 await newBoard(alice,'board-cm','Comments');await addNotes(alice,'board-cm',2,'c-');await settle(h,[alice,bob]);
 await canvasEditAt(alice,'board-cm',{type:'thread',thread:newThread('th-1','c-0','First comment')});await settle(h,[alice,bob]);
 assert.equal(alice.session.getState().local,0,'nothing is "not shared yet"');assert.equal(threadOf(h,'th-1').data.messages.length,1);
 const seen=()=>bob.workspace.projects[0].canvases.find(b=>b.id==='board-cm').threads.find(t=>t.id==='th-1');assert.equal(seen().messages[0].text,'First comment');
 await canvasEditAt(bob,'board-cm',reply('th-1',2,'Second'));await settle(h,[alice,bob]);
 assert.equal(threadOf(h,'th-1').data.messages.length,2);assert.equal(alice.workspace.projects[0].canvases.find(b=>b.id==='board-cm').threads.find(t=>t.id==='th-1').messages[1].text,'Second');
 await canvasEditAt(alice,'board-cm',{type:'resolve',id:'th-1',resolved:true});await settle(h,[alice,bob]);
 assert.ok(threadOf(h,'th-1').data.resolvedAt);assert.ok(seen().resolvedAt,'Bob sees it resolved');
 await assertSettled(h,[alice,bob],'comments');
});
test('two people reply to the same thread at the same moment: both replies are kept, nobody is asked to choose',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 await newBoard(alice,'board-cm2','Comments 2');await addNotes(alice,'board-cm2',1,'d-');await canvasEditAt(alice,'board-cm2',{type:'thread',thread:newThread('th-2','d-0','Start')});await settle(h,[alice,bob]);
 await canvasEditAt(alice,'board-cm2',reply('th-2',2,'From Alice'));await canvasEditAt(bob,'board-cm2',reply('th-2',3,'From Bob'));
 await settle(h,[alice,bob]);
 const texts=threadOf(h,'th-2').data.messages.map(m=>m.text).sort();assert.deepEqual(texts,['From Alice','From Bob','Start']);
 assert.equal(alice.session.getState().conflicts?.length||0,0);assert.equal(bob.session.getState().conflicts?.length||0,0);
 await assertSettled(h,[alice,bob],'simultaneous replies');
});
test('comment permissions and refusals on the server: a commenter may comment but not edit; old replies cannot be rewritten; bad threads are refused',async()=>{
 const h=harness(),alice=h.person('alice');h.x.grant('cora',{workspaceRole:'commenter',projects:{}});h.x.grant('vera',{workspaceRole:'viewer',projects:{}});
 await alice.connect();await h.settle();
 await newBoard(alice,'board-cm3','Comments 3');await addNotes(alice,'board-cm3',1,'e-');await canvasEditAt(alice,'board-cm3',{type:'thread',thread:newThread('th-3','e-0','Start')});await h.advance(3000);await h.pump();
 h.x.rows.get('orgs/org/subscription/current').seats.push('cora');const cora=h.person('cora'),vera=h.person('vera');await cora.connect();await vera.connect();
 const th=threadOf(h,'th-3'),o=[...h.x.rows.values()].find(r=>r.id==='e-0'),pid=th.projectId;
 const create=(id,over={})=>({action:'createCanvasThread',projectId:pid,boardId:'board-cm3',threadId:id,order:3,data:newThread(id,'e-0','hello'),opId:'k-'+id,...over});
 const made=await cora.session.request(create('th-c'));assert.equal(made.ok,true,'a commenter may start a thread');
 await assert.rejects(()=>vera.session.request(create('th-v')),/scoped grant/);
 const patch=(who,set,op,rev=threadOf(h,'th-3').revision)=>who.session.request({action:'patchCanvasThread',projectId:pid,boardId:'board-cm3',threadId:'th-3',baseRevision:rev,set,opId:op});
 const msgs=threadOf(h,'th-3').data.messages;
 const ok=await patch(cora,{messages:[...msgs,{id:'th-3-m9',authorId:'local-device',text:'reply',at:stamp()}]},'k1');assert.equal(ok.ok,true,'a commenter may reply');
 await assert.rejects(()=>patch(cora,{messages:[{...msgs[0],text:'rewritten'}]},'k2'),/only accepts new replies/);
 await assert.rejects(()=>patch(cora,{messages:[]},'k3'),/only accepts new replies/);
 await assert.rejects(()=>patch(cora,{objectId:'e-1'},'k4'),/not patchable/);
 await assert.rejects(()=>cora.session.request({action:'patchCanvas',projectId:pid,boardId:'board-cm3',objectId:'e-0',baseRevision:o.revision,set:{x:99},opId:'k5'}),/scoped grant/);
 await assert.rejects(()=>cora.session.request(create('th-g',{data:newThread('th-g','no-such-object','x')})),/unavailable/);
 await assert.rejects(()=>cora.session.request(create('th-e',{data:{...newThread('th-e','e-0','x'),messages:[]}})),/first comment/);
 await assert.rejects(()=>cora.session.request(create('th-b',{data:{...newThread('th-b','e-0','x'),extra:1}})),/canonical/);
});

// --- 0.8.45: governance records: risks, work breakdown, budget lines, documents (owner approved 2026-11-23). Planner-tested only. ---
const gedit=(p,fn)=>p.edit(ws=>{const pr=ws.projects[0],g=pr.governance;fn(g);});
const gcloud=(h,kind,id)=>[...h.x.rows.values()].find(r=>r.kind===kind&&r.id===id&&!r.deleted),gall=(h,kind)=>[...h.x.rows.values()].filter(r=>r.kind===kind&&!r.deleted);
const risk=(id,title,over={})=>({id,title,category:'Tech',type:'Threat',prob:2,impact:3,strategy:'Mitigate',response:'',owner:'Ana',status:'Open',...over});
const line=(id,category,planned)=>({id,category,planned,committed:0,actual:0});
const wnode=(id,parent,name)=>({id,parent,name,owner:'',hours:0,note:''});
const gview=(p)=>p.workspace.projects[0].governance;
test('risks: added by one person, edited by the other, deleted; both always see the same list',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 await gedit(alice,g=>{g.risks=[...g.risks,risk('r1','Vendor delay'),risk('r2','Key person leaves')];});await settle(h,[alice,bob]);
 assert.equal(alice.session.getState().local,0,'nothing is "not shared yet"');assert.equal(gall(h,'governance.risks').length,2);assert.equal(gview(bob).risks.length,2);
 await gedit(bob,g=>{g.risks=g.risks.map(r=>r.id==='r1'?{...r,prob:5,status:'Mitigating'}:r);});await settle(h,[alice,bob]);
 assert.equal(gcloud(h,'governance.risks','r1').data.prob,5);assert.equal(gview(alice).risks.find(r=>r.id==='r1').status,'Mitigating');
 await gedit(alice,g=>{g.risks=g.risks.filter(r=>r.id!=='r1');});await settle(h,[alice,bob]);
 assert.equal(gall(h,'governance.risks').length,1);assert.equal(gview(bob).risks.length,1,'Bob sees it gone and the other one kept');
 await assertSettled(h,[alice,bob],'risks');
});
test('budget lines: add three, delete the first (everything after shifts position), edit one: all shared, nothing "not shared yet"',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 await gedit(alice,g=>{g.budget={...g.budget,lines:[line('b1','Design',100),line('b2','Build',500),line('b3','Test',200)]};});await settle(h,[alice,bob]);
 await gedit(alice,g=>{g.budget={...g.budget,lines:g.budget.lines.filter(l=>l.id!=='b1')};});await settle(h,[alice,bob]);
 assert.equal(alice.session.getState().local,0);assert.deepEqual(gall(h,'governance.budget.lines').map(r=>r.id).sort(),['b2','b3']);
 await gedit(bob,g=>{g.budget={...g.budget,lines:g.budget.lines.map(l=>l.id==='b2'?{...l,planned:750,actual:300}:l)};});await settle(h,[alice,bob]);
 assert.equal(gcloud(h,'governance.budget.lines','b2').data.planned,750);assert.equal(gview(alice).budget.lines.find(l=>l.id==='b2').actual,300);
 await assertSettled(h,[alice,bob],'budget');
});
test('work breakdown: a branch is added (parent first), then deleted with its sub-elements (deepest first); bad moves are refused by the server',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 await gedit(alice,g=>{g.wbs=[...g.wbs,wnode('w-c','w0','Child'),wnode('w-a','w0','Phase A'),wnode('w-b','w-a','Sub B'),wnode('w-d','w-b','Sub-sub D')];});await settle(h,[alice,bob]);
 assert.equal(alice.session.getState().local,0,alice.session.getState().error);assert.equal(gall(h,'governance.wbs').filter(r=>r.projectId===alice.workspace.projects[0].id).length,5);assert.equal(gview(bob).wbs.length,5);
 const pid=alice.workspace.projects[0].id,rec=id=>gcloud(h,'governance.wbs',id);
 const patch=(id,set,op)=>alice.session.request({action:'patchProjectRecord',projectId:pid,recordKind:'governance.wbs',recordId:id,baseRevision:rec(id).revision,set,opId:op});
 await assert.rejects(()=>patch('w-a',{parent:'w-d'},'x1'),/under itself or its own sub-elements/);
 await assert.rejects(()=>patch('w-a',{parent:'w-a'},'x2'),/under itself/);
 await assert.rejects(()=>patch('w-a',{parent:'nope'},'x3'),/parent work element is unavailable/);
 await assert.rejects(()=>patch('w0',{parent:'w-a'},'x4'),/root cannot have a parent/);
 await assert.rejects(()=>alice.session.request({action:'deleteProjectRecord',projectId:pid,recordKind:'governance.wbs',recordId:'w-a',baseRevision:rec('w-a').revision,opId:'x5'}),/nested work elements first/);
 await assert.rejects(()=>alice.session.request({action:'deleteProjectRecord',projectId:pid,recordKind:'governance.wbs',recordId:'w0',baseRevision:rec('w0').revision,opId:'x6'}),/root cannot be deleted/);
 const moved=await patch('w-d',{parent:'w-c'},'x7');assert.equal(moved.ok,true,'a legal move is accepted');
 await settle(h,[alice,bob]);
 await gedit(alice,g=>{const gone=new Set(['w-a','w-b']);g.wbs=g.wbs.filter(n=>!gone.has(n.id));});await settle(h,[alice,bob]);
 assert.deepEqual(gall(h,'governance.wbs').filter(r=>r.projectId===pid).map(r=>r.id).sort(),['w-c','w-d','w0']);assert.equal(gview(bob).wbs.length,3);
 await assertSettled(h,[alice,bob],'wbs');
});
test('documents: two people fill in different boxes at once and both are kept; only a manager approves',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');h.x.grant('carol',{workspaceRole:'contributor',projects:{}});
 await alice.connect();await bob.connect();await h.settle();
 await gedit(alice,g=>{g.docs={...g.docs,charter:{status:'Draft',values:{purpose:'Ship it',scope:'v1'}}};});await settle(h,[alice,bob]);
 assert.equal(gcloud(h,'governance.docs','charter').data.values.purpose,'Ship it');assert.equal(gview(bob).docs.charter.status,'Draft');
 await gedit(alice,g=>{g.docs={...g.docs,charter:{...g.docs.charter,values:{...g.docs.charter.values,purpose:'Ship it well'}}};});
 await gedit(bob,g=>{g.docs={...g.docs,charter:{...g.docs.charter,values:{...g.docs.charter.values,scope:'v1 and v2'}}};});
 await settle(h,[alice,bob]);
 const v=gcloud(h,'governance.docs','charter').data.values;assert.deepEqual([v.purpose,v.scope],['Ship it well','v1 and v2']);
 assert.equal(alice.session.getState().conflicts||0,0);
 h.x.rows.get('orgs/org/subscription/current').seats.push('carol');const carol=h.person('carol');await carol.connect();
 const pid=alice.workspace.projects[0].id,doc=gcloud(h,'governance.docs','charter');
 await assert.rejects(()=>carol.session.request({action:'patchProjectRecord',projectId:pid,recordKind:'governance.docs',recordId:'charter',baseRevision:doc.revision,set:{status:'Approved'},opId:'d1'}),/manager level/);
 await assert.rejects(()=>carol.session.request({action:'createProjectRecord',projectId:pid,recordKind:'governance.docs',recordId:'plan',order:1,data:{status:'Approved',values:{}},opId:'d2'}),/manager level/);
 const ok=await bob.session.request({action:'patchProjectRecord',projectId:pid,recordKind:'governance.docs',recordId:'charter',baseRevision:doc.revision,set:{status:'Approved'},opId:'d3'});assert.equal(ok.ok,true,'a manager approves');
 await assert.rejects(()=>carol.session.request({action:'patchProjectRecord',projectId:pid,recordKind:'governance.docs',recordId:'charter',baseRevision:gcloud(h,'governance.docs','charter').revision,set:{status:'Draft'},opId:'d4'}),/manager level/);
 await assert.rejects(()=>carol.session.request({action:'createProjectRecord',projectId:pid,recordKind:'governance.docs',recordId:'bad key!',order:1,data:{status:'Draft',values:{}},opId:'d5'}),/Invalid/);
 await assert.rejects(()=>carol.session.request({action:'createProjectRecord',projectId:pid,recordKind:'projects',recordId:'x',order:1,data:{},opId:'d6'}),/createProject, not as a record/);
});
test('a real reorder of risks stays on the device ("not shared yet"); an insert (which joins at the end of the shared list) does not',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 await gedit(alice,g=>{g.risks=[risk('s1','One'),risk('s2','Two'),risk('s3','Three')];});await settle(h,[alice,bob]);
 await gedit(alice,g=>{g.risks=[risk('s0','Zero'),...g.risks];});await settle(h,[alice,bob]);
 assert.equal(alice.session.getState().local,0,'an insert is shared');assert.equal(gall(h,'governance.risks').length,4);assert.deepEqual(gview(bob).risks.map(r=>r.id),['s1','s2','s3','s0'],'a new risk joins the end of the shared list for everyone');
 await gedit(alice,g=>{const [a,b,...rest]=g.risks;g.risks=[b,a,...rest];});await h.advance(3000);await h.pump();
 assert.ok(alice.session.getState().local>0,'a swap cannot be shared yet and is shown as not shared');
});

// --- 0.8.46: simple project lists: phases, releases, schemas, API contracts, playbooks, changelog, saved views, resources, reminders, sprints. Planner-tested only. ---
const pedit=(p,fn)=>p.edit(ws=>{fn(ws.projects[0]);});
const pview=(p)=>p.workspace.projects[0];
const lists={
 phases:{add:{id:'ph1',name:'Discovery',stage:'Development',description:'',goal:'',exit:''},change:{name:'Discovery v2',stage:'Testing'}},
 releases:{add:{id:'rl1',name:'Beta',status:'Planned',repo:'',version:'0.1.0',mainSha:'',notes:''},change:{status:'Testing',notes:'first drop'}},
 schemas:{add:{id:'sc1',name:'Orders',description:'',content:'{}'},change:{content:'{"a":1}'}},
 apiContracts:{add:{id:'ap1',name:'GET /x',description:''},change:{description:'returns x'}},
 playbooks:{add:{id:'pb1',name:'Rollback',description:''},change:{description:'steps'}},
 changelog:{add:{id:'cl1',at:'2026-11-25',message:'Started'},change:{message:'Started well'}},
 savedViews:{add:{id:'sv1',name:'Mine',filters:{status:'All',priority:'All',text:'',owner:'All',label:'All'},sort:'position',descending:false},change:{name:'Mine only',descending:true}},
 resources:{add:{id:'rs1',name:'Ana',weeklyHours:30,hourlyRate:40},change:{weeklyHours:20,hourlyRate:55}}
};
for(const [kind,spec] of Object.entries(lists))test('list '+kind+': added by one person, edited by the other, deleted; both see the same list and nothing is "not shared yet"',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 await pedit(alice,p=>{p[kind]=[...p[kind],spec.add];});await settle(h,[alice,bob]);
 assert.equal(alice.session.getState().local,0,alice.session.getState().error);assert.equal(gcloud(h,kind,spec.add.id).data.name??gcloud(h,kind,spec.add.id).data.at,spec.add.name??spec.add.at);
 assert.ok(pview(bob)[kind].some(x=>x.id===spec.add.id),'the other person sees it');
 await pedit(bob,p=>{p[kind]=p[kind].map(x=>x.id===spec.add.id?{...x,...spec.change}:x);});await settle(h,[alice,bob]);
 for(const [k,v] of Object.entries(spec.change))assert.deepEqual(pview(alice)[kind].find(x=>x.id===spec.add.id)[k],v,kind+'.'+k);
 assert.equal(bob.session.getState().local,0,bob.session.getState().error);
 await pedit(alice,p=>{p[kind]=p[kind].filter(x=>x.id!==spec.add.id);});await settle(h,[alice,bob]);
 assert.ok(!gcloud(h,kind,spec.add.id),'deleted in the cloud');assert.ok(!pview(bob)[kind].some(x=>x.id===spec.add.id),'gone for the other person');
 await assertSettled(h,[alice,bob],kind);
});
test('lists: two people edit DIFFERENT fields of the same release at the same moment, both kept',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 await pedit(alice,p=>{p.releases=[...p.releases,lists.releases.add];});await settle(h,[alice,bob]);
 await pedit(alice,p=>{p.releases=p.releases.map(x=>x.id==='rl1'?{...x,version:'0.2.0'}:x);});
 await pedit(bob,p=>{p.releases=p.releases.map(x=>x.id==='rl1'?{...x,notes:'ship it'}:x);});
 await settle(h,[alice,bob]);
 const d=gcloud(h,'releases','rl1').data;assert.deepEqual([d.version,d.notes],['0.2.0','ship it']);
 await assertSettled(h,[alice,bob],'releases');
});
test('reminders: tied to a task that must exist; date, note and done can change; the task being deleted removes its reminders',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 const task=alice.workspace.projects[0].tasks[0],pid=alice.workspace.projects[0].id;
 await pedit(alice,p=>{p.reminders=[...p.reminders,{id:'rm1',taskId:task.id,date:'2026-12-01',note:'call',done:false}];});await settle(h,[alice,bob]);
 assert.equal(alice.session.getState().local,0,alice.session.getState().error);assert.equal(gcloud(h,'reminders','rm1').data.note,'call');
 await pedit(bob,p=>{p.reminders=p.reminders.map(x=>x.id==='rm1'?{...x,done:true,date:'2026-12-03'}:x);});await settle(h,[alice,bob]);
 assert.deepEqual([gcloud(h,'reminders','rm1').data.done,gcloud(h,'reminders','rm1').data.date],[true,'2026-12-03']);
 // server refusals
 await assert.rejects(()=>alice.session.request({action:'createProjectRecord',projectId:pid,recordKind:'reminders',recordId:'rm2',order:1,data:{id:'rm2',taskId:'no-such-task',date:'2026-12-01',note:'',done:false},opId:'rm-a'}),/task for this reminder is unavailable/);
 await assert.rejects(()=>alice.session.request({action:'createProjectRecord',projectId:pid,recordKind:'reminders',recordId:'rm3',order:1,data:{id:'rm3',taskId:task.id,date:'31/12/2026',note:'',done:false},opId:'rm-b'}),/canonical/);
 await assert.rejects(()=>alice.session.request({action:'patchProjectRecord',projectId:pid,recordKind:'reminders',recordId:'rm1',baseRevision:gcloud(h,'reminders','rm1').revision,set:{taskId:'other'},opId:'rm-c'}),/./);
 // deleting the task removes its reminder in the cloud too (the server cascade)
 await pedit(alice,p=>{p.tasks=p.tasks.filter(t=>t.id!==task.id);p.reminders=p.reminders.filter(x=>x.taskId!==task.id);});await settle(h,[alice,bob]);
 assert.ok(!gcloud(h,'reminders','rm1'),'the reminder went with its task');assert.ok(!pview(bob).reminders.some(x=>x.id==='rm1'));
});
test('sprints: created, renamed and deleted while planned are shared; starting one is shared too (0.8.54); the server refuses a started sprint being changed',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 const sp=(id,over={})=>({id,name:'Sprint '+id,goal:'',start:'2026-12-01',end:'2026-12-12',state:'planned',startedAt:'',completedAt:'',taskIds:[],history:[],...over});
 await pedit(alice,p=>{p.sprints=[...p.sprints,sp('s1'),sp('s2')];});await settle(h,[alice,bob]);
 assert.equal(alice.session.getState().local,0,alice.session.getState().error);assert.equal(gall(h,'sprints').length,2);assert.equal(pview(bob).sprints.length,2);
 await pedit(bob,p=>{p.sprints=p.sprints.map(x=>x.id==='s1'?{...x,name:'Alpha',end:'2026-12-15'}:x);});await settle(h,[alice,bob]);
 assert.deepEqual([gcloud(h,'sprints','s1').data.name,gcloud(h,'sprints','s1').data.end],['Alpha','2026-12-15']);
 await pedit(alice,p=>{p.sprints=p.sprints.filter(x=>x.id!=='s2');});await settle(h,[alice,bob]);assert.ok(!gcloud(h,'sprints','s2'));
 // 0.8.54: starting a sprint is shared: the server writes the start time and the first history entry
 await pedit(alice,p=>{p.sprints=p.sprints.map(x=>x.id==='s1'?{...x,state:'active',startedAt:'2026-12-01T09:00:00.000Z',history:[{at:'2026-12-01T09:00:00.000Z',remaining:0,total:0}]}:x);});
 await settle(h,[alice,bob]);
 assert.equal(alice.session.getState().local,0,alice.session.getState().error);assert.equal(gcloud(h,'sprints','s1').data.state,'active');assert.equal(pview(bob).sprints.find(x=>x.id==='s1').state,'active');
 const pid=alice.workspace.projects[0].id;
 // server: a started sprint cannot be edited or deleted, and a new sprint must start planned
 h.x.rows.get('orgs/org/workspaces/main/records/'+gcloud(h,'sprints','s1').key).data={...gcloud(h,'sprints','s1').data,state:'active',startedAt:'2026-12-01T09:00:00.000Z',history:[{at:'2026-12-01T09:00:00.000Z',remaining:0,total:0}]};
 await assert.rejects(()=>bob.session.request({action:'patchProjectRecord',projectId:pid,recordKind:'sprints',recordId:'s1',baseRevision:gcloud(h,'sprints','s1').revision,set:{name:'Nope'},opId:'sp-a'}),/started sprint is fixed/);
 await assert.rejects(()=>bob.session.request({action:'deleteProjectRecord',projectId:pid,recordKind:'sprints',recordId:'s1',baseRevision:gcloud(h,'sprints','s1').revision,opId:'sp-b'}),/Only planned sprints/);
 await assert.rejects(()=>bob.session.request({action:'createProjectRecord',projectId:pid,recordKind:'sprints',recordId:'s9',order:5,data:sp('s9',{state:'active',startedAt:'2026-12-01T09:00:00.000Z',history:[{at:'2026-12-01T09:00:00.000Z',remaining:0,total:0}]}),opId:'sp-c'}),/planned and empty/);
});
test('lists: permissions: a viewer cannot add to a list, a contributor cannot delete, a bad item is refused',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');h.x.grant('carol',{workspaceRole:'contributor',projects:{}});h.x.grant('dave',{workspaceRole:'viewer',projects:{}});
 await alice.connect();await bob.connect();await h.settle();
 h.x.rows.get('orgs/org/subscription/current').seats.push('carol');const carol=h.person('carol');await carol.connect();
 const pid=alice.workspace.projects[0].id,mk=(id,over={})=>({id,name:'P '+id,stage:'Development',description:'',goal:'',exit:'',...over});
 const create=(who,id,data,op)=>who.session.request({action:'createProjectRecord',projectId:pid,recordKind:'phases',recordId:id,order:1,data,opId:op});
 assert.equal((await create(carol,'ph1',mk('ph1'),'pm-a')).ok,true,'a contributor creates');
 await assert.rejects(()=>create(carol,'ph2',mk('ph2',{stage:'Bogus'}),'pm-b'),/canonical/);
 await assert.rejects(()=>create(carol,'ph3',mk('other'),'pm-c'),/canonical/);
 await assert.rejects(()=>carol.session.request({action:'deleteProjectRecord',projectId:pid,recordKind:'phases',recordId:'ph1',baseRevision:gcloud(h,'phases','ph1').revision,opId:'pm-d'}),/./);
 h.x.rows.get('orgs/org/subscription/current').seats.push('dave');const dave=h.person('dave');await dave.connect();
 await assert.rejects(()=>create(dave,'ph4',mk('ph4'),'pm-f'),/./);
 const gone=await bob.session.request({action:'deleteProjectRecord',projectId:pid,recordKind:'phases',recordId:'ph1',baseRevision:gcloud(h,'phases','ph1').revision,opId:'pm-e'});assert.equal(gone.ok,true,'a manager deletes');
});

// --- 0.8.47: Kanban boards and dependency links. Planner-tested only. Which board or column a TASK sits in is not shared yet. ---
const lane=(id,name,status)=>({id,name,status});
const roadmap={id:'board-road',name:'Roadmap',archived:false,lists:[lane('r-0','Ideas','Backlog'),lane('r-1','Doing','In progress'),lane('r-2','Shipped','Done')]};
const boardsOf=p=>pview(p).boards;
test('Kanban boards: created by one person, renamed, archived and un-archived by the other, columns edited, deleted; both always see the same boards',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 await pedit(alice,p=>{p.boards=[...p.boards,roadmap];});await settle(h,[alice,bob]);
 assert.equal(alice.session.getState().local,0,alice.session.getState().error);assert.equal(gcloud(h,'boards','board-road').data.name,'Roadmap');assert.ok(!('archived' in gcloud(h,'boards','board-road').data),'"not archived" is stored by leaving the key out');
 assert.ok(boardsOf(bob).some(b=>b.id==='board-road'));
 await pedit(bob,p=>{p.boards=p.boards.map(b=>b.id==='board-road'?{...b,name:'Product roadmap'}:b);});await settle(h,[alice,bob]);assert.equal(boardsOf(alice).find(b=>b.id==='board-road').name,'Product roadmap');
 await pedit(alice,p=>{p.boards=p.boards.map(b=>b.id==='board-road'?{...b,archived:true}:b);});await settle(h,[alice,bob]);assert.equal(gcloud(h,'boards','board-road').data.archived,true);
 await pedit(bob,p=>{p.boards=p.boards.map(b=>b.id==='board-road'?{...b,archived:false}:b);});await settle(h,[alice,bob]);
 assert.ok(!('archived' in gcloud(h,'boards','board-road').data),'un-archiving removes the key in the cloud');assert.equal(bob.session.getState().local,0,bob.session.getState().error);
 await pedit(alice,p=>{p.boards=p.boards.map(b=>b.id==='board-road'?{...b,lists:[...b.lists,lane('r-3','Parked','Backlog')]}:b);});await settle(h,[alice,bob]);
 assert.equal(gcloud(h,'boards','board-road').data.lists.length,4);assert.equal(boardsOf(bob).find(b=>b.id==='board-road').lists.length,4);
 await pedit(bob,p=>{p.boards=p.boards.map(b=>b.id==='board-road'?{...b,lists:b.lists.filter(l=>l.id!=='r-3')}:b);});await settle(h,[alice,bob]);assert.equal(gcloud(h,'boards','board-road').data.lists.length,3,'an empty column is removed');
 await pedit(alice,p=>{p.boards=p.boards.filter(b=>b.id!=='board-road');});await settle(h,[alice,bob]);
 assert.ok(!gcloud(h,'boards','board-road'));assert.ok(!boardsOf(bob).some(b=>b.id==='board-road'));
 await assertSettled(h,[alice,bob],'boards');
});
test('Kanban boards: the server refuses a duplicate name, the main board being created or deleted, a column or board that cards still sit on, and a bad column',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 const pid=alice.workspace.projects[0].id,mk=(id,name,over={})=>({id,name,lists:[lane(id+'-0','A','Backlog')],...over});
 const create=(id,data,op)=>bob.session.request({action:'createProjectRecord',projectId:pid,recordKind:'boards',recordId:id,order:5,data,opId:op});
 assert.equal((await create('b-x',mk('b-x','Ideas'),'bd-a')).ok,true);
 await assert.rejects(()=>create('b-y',mk('b-y','ideas'),'bd-b'),/already exists/);
 await assert.rejects(()=>create('board-default',{id:'board-default',name:'Main board'},'bd-c'),/already exists|main board is built in/);
 await assert.rejects(()=>create('b-z',mk('b-z','Bad',{lists:[{id:'b-z-0',name:'A',status:'Nope'}]}),'bd-d'),/canonical/);
 await assert.rejects(()=>create('b-w',mk('b-w','Empty',{lists:[]}),'bd-e'),/canonical/);
 const rev=id=>gcloud(h,'boards',id).revision;
 await assert.rejects(()=>bob.session.request({action:'deleteProjectRecord',projectId:pid,recordKind:'boards',recordId:'board-default',baseRevision:1,opId:'bd-f'}),/./);
 // a card sits on the board, and in one of its columns (put there directly: moving a card between boards is not shared yet)
 const task=[...h.x.rows.values()].find(r=>r.kind==='tasks'&&r.projectId===pid&&!r.deleted);task.data={...task.data,boardId:'b-x',listId:'b-x-0'};
 await assert.rejects(()=>bob.session.request({action:'deleteProjectRecord',projectId:pid,recordKind:'boards',recordId:'b-x',baseRevision:rev('b-x'),opId:'bd-g'}),/Move the cards off this board/);
 await assert.rejects(()=>bob.session.request({action:'patchProjectRecord',projectId:pid,recordKind:'boards',recordId:'b-x',baseRevision:rev('b-x'),set:{lists:[lane('b-x-9','New','Done')]},opId:'bd-h'}),/Move the cards out of a column/);
 task.data={...task.data,boardId:'board-default',listId:''};
 assert.equal((await bob.session.request({action:'deleteProjectRecord',projectId:pid,recordKind:'boards',recordId:'b-x',baseRevision:rev('b-x'),opId:'bd-i'})).ok,true,'an empty board is deleted');
});
test('Kanban boards (0.8.51): deleting a board whose cards were moved off it in the same edit is shared, the card moves go first',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 await pedit(alice,p=>{p.boards=[...p.boards,roadmap];});await settle(h,[alice,bob]);
 await pedit(alice,p=>{p.tasks=p.tasks.map((t,i)=>i===0?{...t,boardId:'board-road',listId:'r-0'}:t);});await h.advance(3000);await h.pump();
 const before=alice.session.getState().local;
 await pedit(alice,p=>{p.tasks=p.tasks.map(t=>t.boardId==='board-road'?{...t,boardId:'board-default',listId:''}:t);p.boards=p.boards.filter(b=>b.id!=='board-road');});await h.advance(3000);await h.pump();
 await settle(h,[alice,bob]);assert.ok(!gcloud(h,'boards','board-road'),'the board is gone from the cloud');assert.equal(alice.session.getState().local,0,alice.session.getState().error);
 const first=alice.workspace.projects[0].tasks[0];assert.equal(gcloud(h,'tasks',first.id).data.boardId,'board-default');assert.equal(bob.workspace.projects[0].tasks[0].boardId,'board-default');await assertSettled(h,[alice,bob],'board delete with card moves');
});
test('dependency links: type and lag are edited by either person; a link itself follows the task\'s "depends on"',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 const pid=alice.workspace.projects[0].id,[t0,t1]=alice.workspace.projects[0].tasks;
 const live=id=>[...h.x.rows.values()].find(r=>r.kind==='tasks'&&r.id===id);
 await bob.session.request({action:'patchDependencies',projectId:pid,taskId:t1.id,opId:'dl-1',baseRevision:live(t1.id).revision,dependsOn:[t0.id]});await settle(h,[alice,bob]);
 const lid=t0.id+'>'+t1.id;assert.deepEqual([gcloud(h,'dependencies',lid).data.type,gcloud(h,'dependencies',lid).data.lagDays],['FS',0]);
 const links=p=>pview(p).scheduling.links.find(l=>l.predecessorId===t0.id&&l.successorId===t1.id);
 assert.ok(links(alice),'the link reached the other device');
 await pedit(alice,p=>{p.scheduling={...p.scheduling,links:p.scheduling.links.map(l=>l.predecessorId===t0.id&&l.successorId===t1.id?{...l,type:'SS',lagDays:2}:l)};});await settle(h,[alice,bob]);
 assert.deepEqual([gcloud(h,'dependencies',lid).data.type,gcloud(h,'dependencies',lid).data.lagDays],['SS',2]);assert.equal(alice.session.getState().local,0,alice.session.getState().error);
 assert.deepEqual([links(bob).type,links(bob).lagDays],['SS',2]);
 // simultaneous: one changes the type, the other the lag
 await pedit(alice,p=>{p.scheduling={...p.scheduling,links:p.scheduling.links.map(l=>l.predecessorId===t0.id?{...l,type:'FF'}:l)};});
 await pedit(bob,p=>{p.scheduling={...p.scheduling,links:p.scheduling.links.map(l=>l.predecessorId===t0.id?{...l,lagDays:-1}:l)};});await settle(h,[alice,bob]);
 assert.deepEqual([gcloud(h,'dependencies',lid).data.type,gcloud(h,'dependencies',lid).data.lagDays],['FF',-1],'both changes kept');
 // server: links cannot be created, deleted or retargeted directly, and the lag has a limit
 const rev=()=>gcloud(h,'dependencies',lid).revision;
 await assert.rejects(()=>bob.session.request({action:'patchProjectRecord',projectId:pid,recordKind:'dependencies',recordId:lid,baseRevision:rev(),set:{lagDays:400},opId:'dl-2'}),/canonical/);
 await assert.rejects(()=>bob.session.request({action:'patchProjectRecord',projectId:pid,recordKind:'dependencies',recordId:lid,baseRevision:rev(),set:{successorId:t0.id},opId:'dl-3'}),/not patchable/);
 await assert.rejects(()=>bob.session.request({action:'deleteProjectRecord',projectId:pid,recordKind:'dependencies',recordId:lid,baseRevision:rev(),opId:'dl-4'}),/changing the tasks/);
 await assert.rejects(()=>bob.session.request({action:'createProjectRecord',projectId:pid,recordKind:'dependencies',recordId:t1.id+'>'+t0.id,order:0,data:{predecessorId:t1.id,successorId:t0.id,type:'FS',lagDays:0},opId:'dl-5'}),/changing the tasks/);
});
// ---- 0.8.48: project settings ----
const PU=require('../../src/domain/powerUps.cjs').CATALOG[0].id,SET_VIEW={showDescriptions:true,newTaskAtTop:false};
const projectOf=(h,pid)=>gcloud(h,'projects',pid);
const patchProject=(h,who,pid,set,op,over={})=>who.session.request({action:'patchProjectRecord',projectId:pid,recordKind:'projects',recordId:pid,baseRevision:projectOf(h,pid).revision,set,opId:op,...over});
test('project settings: two people edit different settings at once and both are kept; the other device shows them; Compare says same',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 const pid=pview(alice).id;
 await pedit(alice,p=>{p.name='Apollo';p.description='Moon programme';p.tools={...p.tools,costs:false};});
 await pedit(bob,p=>{p.goal='Land by 2027';p.projectStatus='At risk';p.color='#112233';p.version='2.0';});
 await settle(h,[alice,bob]);
 const d=projectOf(h,pid).data;
 assert.deepEqual([d.name,d.description,d.goal,d.projectStatus,d.color,d.version,d.tools.costs],['Apollo','Moon programme','Land by 2027','At risk','#112233','2.0',false],'both people\'s settings are in the cloud');
 for(const p of [alice,bob]){assert.equal(p.session.getState().local,0,p.session.getState().error);assert.equal(pview(p).name,'Apollo');assert.equal(pview(p).goal,'Land by 2027');assert.equal(pview(p).tools.costs,false);}
 await assertSettled(h,[alice,bob],'project settings');
});
test('project settings: two people rename the same project at the same moment: one name wins on both devices and nothing is lost silently',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 await pedit(alice,p=>{p.name='Alice name';});await pedit(bob,p=>{p.name='Bob name';});
 await assertSettled(h,[alice,bob],'same field');
 assert.equal(pview(alice).name,pview(bob).name);assert.ok(['Alice name','Bob name'].includes(pview(alice).name));
});
test('project settings: the automation rules stay on the device ("not shared yet", by design) and the cloud keeps its own',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 const pid=pview(alice).id,before=S.stable(projectOf(h,pid).data);
 await pedit(alice,p=>{p.automations=[{id:'ar1',name:'Rule',enabled:true,triggerStatus:'Done',action:'priority',value:'High'}];});await h.advance(3000);await h.pump();await alice.session.syncNow();
 assert.equal(alice.session.getState().local,1,'kept on this device');assert.equal(pview(alice).automations.length,1,'still shown here');
 assert.equal(S.stable(projectOf(h,pid).data),before,'the cloud record is untouched');assert.ok(!alice.actions().some(a=>a.startsWith('patchProjectRecord')&&a.endsWith(pid)),'nothing was sent for it');
 assert.equal((pview(bob).automations||[]).length,0,'the other device does not get it');
});
test('project archive: only a manager archives or recovers; the last active project cannot be archived; the other device follows',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 h.x.rows.get('orgs/org/subscription/current').seats.push('carol');h.x.grant('carol',{workspaceRole:'contributor',projects:{}});const carol=h.person('carol');await carol.connect();
 const [p1,p2]=alice.workspace.projects.map(p=>p.id);
 await assert.rejects(()=>patchProject(h,carol,p2,{archived:true},'ar-1'),/./,'a contributor cannot archive');assert.equal(projectOf(h,p2).data.archived,false);
 assert.equal((await patchProject(h,carol,p2,{goal:'A contributor may edit settings'},'ar-2')).ok,true);
 await assert.rejects(()=>patchProject(h,carol,p2,{archived:true,goal:'sneaky'},'ar-2b'),/./,'archived mixed into another edit still needs a manager');assert.equal(projectOf(h,p2).data.goal,'A contributor may edit settings');
 assert.equal((await patchProject(h,bob,p2,{archived:true},'ar-3')).ok,true,'a manager archives');
 await assert.rejects(()=>patchProject(h,bob,p1,{archived:true},'ar-4'),/Cannot archive the last active project/);assert.equal(projectOf(h,p1).data.archived,false);
 await assert.rejects(()=>patchProject(h,carol,p2,{archived:false},'ar-5'),/./,'a contributor cannot recover');assert.equal(projectOf(h,p2).data.archived,true);
 await settle(h,[alice,bob]);assert.equal(alice.workspace.projects.find(p=>p.id===p2).archived,true,'the other device sees the archive');
 assert.equal((await patchProject(h,bob,p2,{archived:false},'ar-6')).ok,true,'a manager recovers');
 assert.equal((await patchProject(h,bob,p1,{archived:true},'ar-7')).ok,true,'with the other project active again, this one may be archived');
 await settle(h,[alice,bob]);assert.equal(alice.workspace.projects.find(p=>p.id===p1).archived,true);assert.equal(alice.workspace.projects.find(p=>p.id===p2).archived,false);
 await assertSettled(h,[alice,bob],'archive');
});
test('project archive: archiving through the app (journal) goes out, a refused "last active" is reported, not lost',async()=>{
 const h=harness({projects:2}),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 const [p1,p2]=alice.workspace.projects.map(p=>p.id);
 await alice.edit(ws=>{ws.projects.find(p=>p.id===p2).archived=true;});await settle(h,[alice,bob]);
 assert.equal(projectOf(h,p2).data.archived,true);assert.equal(bob.workspace.projects.find(p=>p.id===p2).archived,true);
 // Bob archives the other one at the same moment from a copy that still shows p2 active: the server refuses, so the app does not end up with every project archived.
 bob.workspace=structuredClone({...bob.workspace,projects:bob.workspace.projects.map(p=>p.id===p2?{...p,archived:false}:p)});
 await bob.edit(ws=>{ws.projects.find(p=>p.id===p1).archived=true;});await settle(h,[alice,bob]);
 assert.equal(projectOf(h,p1).data.archived,false,'the cloud keeps at least one active project');
});
test('project settings: the server refuses unknown fields, a bad value, a missing board, creating or deleting a project, and a record of another project',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 const pid=pview(alice).id,other=alice.workspace.projects[1].id;let n=0;const op=()=>'pr-'+(++n);
 const bad=(set,re)=>assert.rejects(()=>patchProject(h,bob,pid,set,op()),re,JSON.stringify(set).slice(0,60));
 await bad({id:'x'},/not patchable/);await bad({format:'v9'},/not patchable/);await bad({importedAt:'t'},/not patchable/);
 await bad({automations:[]},/not patchable/);
 await bad({name:''},/name and code are required/);await bad({code:''},/name and code are required/);
 await bad({name:' padded '},/cannot start or end with spaces/);await bad({code:'AB '},/cannot start or end with spaces/);await bad({name:'   '},/name and code are required/);await bad({name:7},/name and code are required/);await bad({description:'x'.repeat(2001)},/canonical/);await bad({projectStatus:'Fine'},/canonical/);await bad({color:'x'.repeat(25)},/canonical/);await bad({version:'v'.repeat(51)},/canonical/);
 await bad({powerUps:{'board-ghost':[PU]}},/canonical/);await bad({kanbanViews:{'board-ghost':SET_VIEW}},/canonical/);await bad({tools:{sprints:'yes'}},/canonical/);
 await assert.rejects(()=>bob.session.request({action:'createProjectRecord',projectId:'p-new',recordKind:'projects',recordId:'p-new',order:3,data:{},opId:op()}),/createProject, not as a record/);
 await assert.rejects(()=>bob.session.request({action:'deleteProjectRecord',projectId:pid,recordKind:'projects',recordId:pid,baseRevision:projectOf(h,pid).revision,opId:op()}),/deleteProject, not as a record/);
 await assert.rejects(()=>bob.session.request({action:'patchProjectRecord',projectId:pid,recordKind:'projects',recordId:other,baseRevision:projectOf(h,other).revision,set:{goal:'x'},opId:op()}),/keyed by its own project/);
 assert.equal(projectOf(h,pid).data.goal,'','nothing was changed by any refused call');
 assert.equal((await patchProject(h,bob,pid,{goal:'ok',powerUps:{'board-default':[PU]},kanbanViews:{'board-default':SET_VIEW}},op())).ok,true,'valid settings, including the built-in main board, are accepted');
});
test('boards: deleting a board also removes its Power-Ups and Kanban view settings from the project, so no device is left with a project that points at a missing board',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 const pid=pview(alice).id;
 await pedit(alice,p=>{p.boards=[...p.boards,roadmap];});await settle(h,[alice,bob]);
 await pedit(alice,p=>{p.powerUps={'board-default':[PU],'board-road':[PU]};p.kanbanViews={'board-default':SET_VIEW,'board-road':SET_VIEW};});await settle(h,[alice,bob]);
 assert.deepEqual(Object.keys(projectOf(h,pid).data.powerUps).sort(),['board-default','board-road']);assert.deepEqual(Object.keys(pview(bob).kanbanViews).sort(),['board-default','board-road']);
 const rev=projectOf(h,pid).revision;
 // the app deletes the board and cleans the project in one edit; the server already did the cleaning, so the second part must settle without a conflict
 await pedit(bob,p=>{p.boards=p.boards.filter(b=>b.id!=='board-road');p.powerUps={'board-default':[PU]};p.kanbanViews={'board-default':SET_VIEW};});await settle(h,[alice,bob]);
 assert.ok(!gcloud(h,'boards','board-road'));assert.deepEqual(Object.keys(projectOf(h,pid).data.powerUps),['board-default']);assert.deepEqual(Object.keys(projectOf(h,pid).data.kanbanViews),['board-default']);
 assert.ok(projectOf(h,pid).revision>rev,'the project record was updated by the delete');
 assert.deepEqual(Object.keys(pview(alice).powerUps),['board-default']);
 await assertSettled(h,[alice,bob],'board delete cascade');
});
test('boards: the server alone cleans up on a board delete, and leaves the project record untouched when the board had no settings',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 const pid=pview(alice).id,mk=id=>({id,name:id,lists:[{id:id+'-0',name:'A',status:'Backlog'}]});
 const make=async(id,op)=>bob.session.request({action:'createProjectRecord',projectId:pid,recordKind:'boards',recordId:id,order:5,data:mk(id),opId:op});
 const drop=(id,op)=>bob.session.request({action:'deleteProjectRecord',projectId:pid,recordKind:'boards',recordId:id,baseRevision:gcloud(h,'boards',id).revision,opId:op});
 await make('b-plain','c-1');await make('b-set','c-2');
 await patchProject(h,bob,pid,{powerUps:{'b-set':[PU]},kanbanViews:{'b-set':SET_VIEW}},'c-3');
 let rev=projectOf(h,pid).revision;await drop('b-plain','c-4');assert.equal(projectOf(h,pid).revision,rev,'no settings: the project record is not rewritten');
 const out=await drop('b-set','c-5');const d=projectOf(h,pid).data;assert.deepEqual([d.powerUps,d.kanbanViews],[{},{}]);assert.ok(out.changed.some(r=>r.kind==='projects'),'the changed project record is returned so devices update');
 assert.equal((await patchProject(h,bob,pid,{goal:'still editable'},'c-6')).ok,true);
});
test('project settings: a stale entry an older build left behind for a deleted board is repaired by the next settings edit; a new entry for a missing board is still refused',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 const pid=pview(alice).id,rec=projectOf(h,pid);rec.data={...rec.data,powerUps:{'board-gone':[PU]},kanbanViews:{'board-gone':SET_VIEW}};
 await assert.rejects(()=>patchProject(h,bob,pid,{powerUps:{'board-gone':[PU],'board-ghost':[PU]}},'st-1'),/canonical/,'a new entry for a missing board is refused');
 await assert.rejects(()=>patchProject(h,bob,pid,{powerUps:{'board-gone':['calendar']}},'st-2'),/canonical/,'a changed entry for a missing board is refused too');
 assert.equal((await patchProject(h,bob,pid,{name:'Repaired'},'st-3')).ok,true,'a settings edit is no longer blocked by the stale entry');
 const d=projectOf(h,pid).data;assert.deepEqual([d.name,d.powerUps,d.kanbanViews],['Repaired',{},{}]);
 await assertSettled(h,[alice,bob],'stale repair');
});
test('boards: deleting a board also switches off the automation commands that name it, so the project still loads on every device',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 const pid=pview(alice).id;await pedit(alice,p=>{p.boards=[...p.boards,roadmap];});await settle(h,[alice,bob]);
 const auto=require('../../src/domain/automation.cjs'),seed=(id,boardId)=>{const data=auto.normalizeCommands([{id,name:'Ship '+id,trigger:'status',status:'Done',boardId,actions:[{type:'priority',value:'High'}]}])[0],key=S.keyOf('automationCommands',pid,id);
  h.x.rows.set('orgs/org/workspaces/main/records/'+key,{...projectOf(h,pid),key,kind:'automationCommands',id,boardId:'',data,order:0,revision:1,deleted:false});};
 seed('cmd-road','board-road');seed('cmd-main','board-default');seed('cmd-any','');
 const out=await bob.session.request({action:'deleteProjectRecord',projectId:pid,recordKind:'boards',recordId:'board-road',baseRevision:gcloud(h,'boards','board-road').revision,opId:'ad-1'});
 assert.ok(out.changed.some(r=>r.kind==='automationCommands'&&r.id==='cmd-road'),'the changed command is returned');
 const road=gcloud(h,'automationCommands','cmd-road').data;assert.deepEqual([road.enabled,road.boardId],[false,''],'switched off and no longer names the board');
 assert.deepEqual([gcloud(h,'automationCommands','cmd-main').data.enabled,gcloud(h,'automationCommands','cmd-main').data.boardId],[true,'board-default'],'a command on another board is untouched');
 assert.equal(gcloud(h,'automationCommands','cmd-any').data.enabled,true);
 await settle(h,[alice,bob]);for(const p of [alice,bob]){assert.ok(!p.session.getState().error,String(p.session.getState().error));assert.equal(p.workspace.projects.find(x=>x.id===pid).automationCommands.find(c=>c.id==='cmd-road').boardId,'','the device loads the project and shows the command switched off');}
});

// ---- 0.8.49: create a project and delete a project (planner + server + two devices; in-memory cloud, not a real Firebase run) ----
const newProject=(id,over={})=>model.makeProject({id,name:'Fresh '+id,code:'FR'+id.slice(-2).toUpperCase(),...over});
const addProject=(p,id,over)=>p.edit(ws=>{ws.projects=[...ws.projects,newProject(id,over)];});
const live=(h,pid)=>[...h.x.rows.values()].filter(r=>r.projectId===pid&&!r.deleted);
test('create project: a manager adds one; the cloud holds the project, its main board and its work breakdown root; the other device gets it; nothing is left waiting',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 await addProject(alice,'zproject-new');await settle(h,[alice,bob]);
 assert.ok(alice.actions().includes('createProject:zproject-new'),alice.actions().join());
 assert.ok(projectOf(h,'zproject-new')&&gcloud(h,'boards','board-default'),'project and main board exist');
 assert.ok([...h.x.rows.values()].some(r=>r.projectId==='zproject-new'&&r.kind==='governance.wbs'&&!r.deleted),'work breakdown root exists');
 assert.ok(bob.workspace.projects.some(p=>p.id==='zproject-new'),'the other device sees the new project');
 await assertSettled(h,[alice,bob],'create project');
});
test('create project: a contributor is refused and the change shows as needing review, not silently lost; a repeat with the same operation id changes nothing',async()=>{
 const h=harness(),alice=h.person('alice');h.x.grant('carol',{workspaceRole:'contributor',projects:{}});const carol=h.person('carol');await alice.connect();await carol.connect();await h.settle();
 const packed=S.pack(model.normalizeWorkspace({...model.createWorkspace(),projects:[...model.createWorkspace().projects,model.makeProject({id:'project-c',name:'N c',code:'CC'})]})).filter(r=>r.projectId==='project-c');
 const body=(id,op)=>({action:'createProject',projectId:id,recordKind:'projects',recordId:id,baseRevision:0,opId:op,
  data:packed.find(r=>r.kind==='projects').data,defaults:packed.filter(r=>r.kind!=='projects').map(r=>({kind:r.kind,id:r.id,data:r.kind==='boards'?Object.fromEntries(Object.entries(r.data).filter(([k])=>k!=='archived')):r.data,order:r.order}))});
 await assert.rejects(()=>carol.session.request({...body('project-c','c-1')}),e=>e.code==='permission-denied'||/permission|manager|not allowed/i.test(e.message));
 assert.ok(!projectOf(h,'project-c'),'nothing was created');
 const mine=await alice.session.request(body('project-c','c-2'));assert.equal(mine.ok,true);const dup=await alice.session.request(body('project-c','c-2'));assert.equal(dup.ok,true);assert.equal(live(h,'project-c').length,3,'a repeat with the same operation id adds nothing');
 await assert.rejects(()=>alice.session.request(body('project-c','c-3')),e=>e.code==='already-exists'||/exists/i.test(e.message));
 await assert.rejects(()=>alice.session.request({...body('project-d','c-4'),data:{...body('project-d','x').data,id:'project-d',name:' '}}),/name and code|canonical|invalid/i);
});
test('delete project: refused while not archived and for a contributor; after archiving, a manager deletes a small project in one call and the other device drops it',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');h.x.grant('carol',{workspaceRole:'contributor',projects:{}});const carol=h.person('carol');
 await alice.connect();await bob.connect();await carol.connect();await h.settle();
 await addProject(alice,'project-del');await settle(h,[alice,bob]);
 const del=(who,op)=>who.session.request({action:'deleteProject',projectId:'project-del',baseRevision:projectOf(h,'project-del').revision,opId:op});
 await assert.rejects(()=>del(bob,'d-1'),/Archive the project before deleting it/);
 await alice.edit(ws=>{ws.projects=ws.projects.map(p=>p.id==='project-del'?{...p,archived:true}:p);});await settle(h,[alice,bob]);
 assert.equal(projectOf(h,'project-del').data.archived,true);
 await assert.rejects(()=>del(carol,'d-2'),e=>e.code==='permission-denied'||/permission|manager|not allowed/i.test(e.message));
 assert.ok(projectOf(h,'project-del'),'a refused delete changed nothing');
 await alice.edit(ws=>{ws.projects=ws.projects.filter(p=>p.id!=='project-del');});await settle(h,[alice,bob]);
 assert.ok(!projectOf(h,'project-del'),'the project record is deleted');assert.equal(live(h,'project-del').length,0,'no live record is left');
 assert.ok(!bob.workspace.projects.some(p=>p.id==='project-del'),'the other device dropped it');
 assert.ok(alice.log.filter(b=>b.action==='deleteProject').length>=1);
 await assertSettled(h,[alice,bob],'delete project');
});
test('delete project: a large project is removed in several safe chunks, nobody sees it deleted until the last chunk, a repeat of an interrupted delete continues, and settings edits are blocked meanwhile',async()=>{
 const h=harness({tasks:12,projects:3}),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 const big=h.person('alice').workspace; // keep helper reference unused
 const pid=alice.workspace.projects[1].id;
 await alice.edit(ws=>{ws.projects=ws.projects.map(p=>p.id===pid?{...p,archived:true}:p);});await settle(h,[alice,bob]);
 // add many records straight to the cloud so the delete needs more than one chunk
 const have=live(h,pid).length,tmpl=live(h,pid).find(r=>r.kind==='tasks');
 for(let i=0;i<200;i++){const id='bulk-'+i,key=S.keyOf('tasks',pid,id);h.x.rows.set(h.x.root+'/records/'+key,{...tmpl,key,id,data:{...tmpl.data,id},revision:1,deleted:false});}
 assert.equal(live(h,pid).length,have+200);
 const call=(op,cursor)=>alice.session.request({action:'deleteProject',projectId:pid,baseRevision:projectOf(h,pid).revision,opId:op,...(cursor?{cursor}:{})});
 const first=await call('big-1');
 assert.equal(first.done,false);assert.equal(first.quiet,true);assert.ok(first.cursor);assert.deepEqual(first.changed,[]);
 assert.ok(projectOf(h,pid),'the project record still exists after the first chunk');
 assert.ok(live(h,pid).length<have+200,'some records are already tombstoned');
 await assert.rejects(()=>patchProject(h,alice,pid,{goal:'edit during delete'},'big-p'),/being deleted/);
 await h.advance(3000);await h.pump();assert.ok(bob.workspace.projects.some(p=>p.id===pid),'the other device still shows the project mid-delete');
 let out=first,n=0;while(!out.done&&n++<20)out=await call('big-1.c'+n,out.cursor);
 assert.equal(out.done,true);assert.deepEqual(out.deleted,[pid]);
 assert.equal(live(h,pid).length,0);assert.ok(!projectOf(h,pid));
 const again=await alice.session.request({action:'deleteProject',projectId:pid,baseRevision:1,opId:'big-2'});assert.equal(again.alreadyApplied,true,'deleting again is harmless');
 await assert.rejects(()=>alice.session.request({action:'createTask',projectId:pid,taskId:'late',order:1,data:model.defaultTask({id:'late',title:'x'}),opId:'late-1'}),/was deleted|deleted/);
 await settle(h,[alice,bob]);assert.ok(!bob.workspace.projects.some(p=>p.id===pid),'the other device dropped it at the end');
});
test('delete project: the app deletes a project with more than 100 records through the journal without a size error and both devices agree',async()=>{
 const h=harness({tasks:12,projects:2}),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 const pid=alice.workspace.projects[1].id;
 await alice.edit(ws=>{ws.projects=ws.projects.map(p=>p.id===pid?{...p,archived:true}:p);});await settle(h,[alice,bob]);
 await alice.edit(ws=>{ws.projects=ws.projects.filter(p=>p.id!==pid);});await settle(h,[alice,bob]);
 assert.ok(!projectOf(h,pid));assert.equal(live(h,pid).length,0);
 assert.ok(!alice.session.getState().error,String(alice.session.getState().error));
 await assertSettled(h,[alice,bob],'journal delete');
});

// ---- 0.8.50: portfolios and programs (workspace-level records; managers only; in-memory cloud, planner/server tested only) ----
const ops=require('../../src/domain/operations.cjs'),progs=require('../../src/domain/programs.cjs'),rel=require('../../src/domain/projectRelations.cjs');
const wedit=(p,fn)=>p.edit(ws=>{Object.assign(ws,fn(structuredClone(ws)));});
const pids=p=>p.workspace.projects.map(x=>x.id);
const savePf=(p,raw)=>wedit(p,ws=>ops.savePortfolio(ws,raw));
const saveProg=(p,raw)=>wedit(p,ws=>progs.save(ws,raw));
const wsRaw=(who,kind,id,data,op,baseRevision=0)=>who.session.request({action:'saveWorkspaceRecord',recordKind:kind,recordId:id,baseRevision,order:0,data,opId:op});
test('portfolios and programs: a manager creates and edits them; the other manager sees them; nothing is left waiting',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 const [p0,p1]=pids(alice);
 await savePf(alice,{id:'pf-1',name:'Growth',projectIds:[p0]});await savePf(alice,{id:'pf-2',name:'Platform',projectIds:[p1]});await settle(h,[alice,bob]);
 assert.ok(alice.actions().includes('saveWorkspaceRecord'),alice.actions().join());
 assert.deepEqual(gcloud(h,'portfolios','pf-1').data.projectIds,[p0]);assert.equal(bob.workspace.portfolios.length,2);
 await saveProg(alice,{id:'prog-1',name:'Launch',portfolioIds:['pf-1']});await settle(h,[alice,bob]);
 assert.deepEqual(bob.workspace.programs[0].portfolioIds,['pf-1']);
 // two managers edit different fields of one portfolio: both kept
 await wedit(alice,ws=>ops.savePortfolio(ws,{...ws.portfolios.find(x=>x.id==='pf-1'),objective:'Grow'}));
 await wedit(bob,ws=>ops.savePortfolio(ws,{...ws.portfolios.find(x=>x.id==='pf-1'),manager:'Sam'}));await settle(h,[alice,bob]);
  const d=gcloud(h,'portfolios','pf-1').data;assert.deepEqual([d.objective,d.manager],['Grow','Sam']);
 await assertSettled(h,[alice,bob],'portfolios');
});
test('portfolios and programs: a contributor and a viewer are refused and nothing changes; a duplicate operation changes nothing',async()=>{
 const h=harness(),alice=h.person('alice');h.x.grant('carol',{workspaceRole:'contributor',projects:{}});h.x.grant('vera',{workspaceRole:'viewer',projects:{}});const carol=h.person('carol'),vera=h.person('vera');
 await alice.connect();await carol.connect();await vera.connect();await h.settle();const p0=pids(alice)[0],data={id:'pf-c',name:'C',description:'',projectIds:[p0],objective:'',manager:'',status:'Active'};
 for(const who of [carol,vera])await assert.rejects(()=>wsRaw(who,'portfolios','pf-c',data,'w-'+who.log.length),e=>e.code==='permission-denied'||/scoped grant|permission|manager/i.test(e.message));
 assert.ok(!gcloud(h,'portfolios','pf-c'));
 const one=await wsRaw(alice,'portfolios','pf-c',data,'w-1'),two=await wsRaw(alice,'portfolios','pf-c',data,'w-1');assert.equal(one.ok,true);assert.equal(two.duplicate,true);assert.equal(gcloud(h,'portfolios','pf-c').revision,1);
 await assert.rejects(()=>wsRaw(alice,'portfolios','pf-c',{...data,name:'Other'},'w-1'),/reused/);
 await assert.rejects(()=>wsRaw(alice,'portfolios','pf-c',data,'w-2'),/already exists/);
 assert.equal((await alice.session.request({action:'saveWorkspaceRecord',recordKind:'portfolios',recordId:'pf-c',baseRevision:7,order:0,data:{...data,name:'N'},opId:'w-3'})).code,'conflict');
 const gone=await alice.session.request({action:'saveWorkspaceRecord',recordKind:'portfolios',recordId:'pf-nope',baseRevision:2,order:0,data:{...data,id:'pf-nope'},opId:'w-4'}).catch(e=>e);assert.ok(gone.code==='failed-precondition'||/unavailable/.test(gone.message));
});
test('portfolios and programs: the server refuses what the app would reshape (unknown project or portfolio, empty name, wrong ID or kind, extra fields, a second program for one portfolio or project, the 51st portfolio)',async()=>{
 const h=harness(),alice=h.person('alice');await alice.connect();await h.settle();const [p0,p1]=pids(alice),pf=(id,over={})=>({id,name:'P '+id,description:'',projectIds:[p0],objective:'',manager:'',status:'Active',...over}),pg=(id,over={})=>({id,name:'G '+id,description:'',status:'Planned',projectIds:[],portfolioIds:[],manager:'',sponsor:'',phase:'Definition',start:'',end:'',objective:'',governance:'',benefits:[],...over});
 let n=0;const op=()=>'v-'+(++n),bad=(kind,id,data,re)=>assert.rejects(()=>wsRaw(alice,kind,id,data,op()),re,JSON.stringify(data).slice(0,70));
 await bad('portfolios','a',pf('a',{projectIds:['ghost']}),/does not exist/);await bad('portfolios','a',pf('a',{name:'  '}),/name required/);await bad('portfolios','a',pf('b'),/own ID/);
 await bad('portfolios','a',pf('a',{extra:1}),/canonical/);await bad('portfolios','a',pf('a',{status:'Odd'}),/canonical/);await bad('tasks','a',pf('a'),/Only portfolios and programs/);
 await bad('programs','g',pg('g',{portfolioIds:['pf-ghost']}),/does not exist/);await bad('programs','g',pg('g',{projectIds:['ghost']}),/does not exist/);await bad('programs','g',pg('g',{name:''}),/name required/);
 assert.equal((await wsRaw(alice,'portfolios','pf-a',pf('pf-a'),op())).ok,true);assert.equal((await wsRaw(alice,'programs','g1',pg('g1',{portfolioIds:['pf-a']}),op())).ok,true);
 await bad('programs','g2',pg('g2',{portfolioIds:['pf-a']}),/already belongs/);await bad('programs','g2',pg('g2',{projectIds:[p0]}),/already belongs/);
 assert.equal((await wsRaw(alice,'programs','g2',pg('g2',{projectIds:[p1]}),op())).ok,true);
 for(let i=0;i<49;i++)await wsRaw(alice,'portfolios','x'+i,pf('x'+i),op());
 await bad('portfolios','x49',pf('x49'),/Invalid portfolio list|50/);
 assert.ok(!gcloud(h,'portfolios','x49'));
});
test('portfolios and programs: deleting a portfolio clears it from its program, deleting a program and deleting twice are safe, and the other manager follows',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();const [p0]=pids(alice);
 await savePf(alice,{id:'pf-1',name:'A',projectIds:[p0]});await saveProg(alice,{id:'prog-1',name:'G',portfolioIds:['pf-1']});await settle(h,[alice,bob]);
 await wedit(alice,ws=>({...rel.removePortfolioLinks(ops.deletePortfolio(ws,'pf-1'),'pf-1')}));await settle(h,[alice,bob]);
 assert.ok(!gcloud(h,'portfolios','pf-1'));assert.deepEqual(gcloud(h,'programs','prog-1').data.portfolioIds,[]);assert.equal(bob.workspace.portfolios.length,0);assert.deepEqual(bob.workspace.programs[0].portfolioIds,[]);
 await wedit(bob,ws=>progs.remove(ws,'prog-1'));await settle(h,[alice,bob]);assert.ok(!gcloud(h,'programs','prog-1'));assert.equal(alice.workspace.programs.length,0);
 const again=await alice.session.request({action:'deleteWorkspaceRecord',recordKind:'programs',recordId:'prog-1',baseRevision:1,opId:'dd-1'});assert.equal(again.alreadyApplied,true);
 await assertSettled(h,[alice,bob],'portfolio delete');
});
test('portfolios and programs: deleting a project removes it from every portfolio and program in the cloud, whether the app sends the edits or only the delete, so no device rejects the data',async()=>{
 const h=harness({tasks:6,projects:3}),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();const [p0,p1,p2]=pids(alice);
 await savePf(alice,{id:'pf-1',name:'A',projectIds:[p1,p2]});await saveProg(alice,{id:'prog-1',name:'G',projectIds:[p0]});await settle(h,[alice,bob]);
 await alice.edit(ws=>{ws.projects=ws.projects.map(p=>p.id===p1?{...p,archived:true}:p);});await settle(h,[alice,bob]);
 // the app edit: project removed AND links cleaned in one edit
 await wedit(alice,ws=>({...rel.removeProjectLinks(ws,p1),projects:ws.projects.filter(p=>p.id!==p1)}));await settle(h,[alice,bob]);
 assert.ok(!projectOf(h,p1));assert.deepEqual(gcloud(h,'portfolios','pf-1').data.projectIds,[p2]);assert.deepEqual(bob.workspace.portfolios[0].projectIds,[p2]);
 await assertSettled(h,[alice,bob],'project delete with links');
 // only the delete reaches the server (an older build, or another person's view): the server cleans up itself
 await alice.edit(ws=>{ws.projects=ws.projects.map(p=>p.id===p0?{...p,archived:true}:p);});await settle(h,[alice,bob]);
 const out=await alice.session.request({action:'deleteProject',projectId:p0,baseRevision:projectOf(h,p0).revision,opId:'pd-1'});
 let n=0,r=out;while(!r.done&&n++<5)r=await alice.session.request({action:'deleteProject',projectId:p0,baseRevision:out.revision||projectOf(h,p0).revision,opId:'pd-1.c'+n,cursor:r.cursor});
 assert.equal(r.done,true);assert.deepEqual(gcloud(h,'programs','prog-1').data.projectIds,[],'the program no longer names the deleted project');assert.ok(r.changed.some(x=>x.kind==='programs'),'the changed program is returned');
 await settle(h,[alice,bob]);assert.deepEqual(bob.workspace.programs[0].projectIds,[]);
 await assertSettled(h,[alice,bob],'server-side link cleanup');
});

// ---- 0.8.51: which board and column a card sits in (in-memory cloud; planner and server tested only) ----
test('cards (0.8.51): a card moves to another board and column and back; the other device follows; a column removal after the cards left is shared',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 await pedit(alice,p=>{p.boards=[...p.boards,roadmap];});await settle(h,[alice,bob]);const first=()=>pview(alice).tasks[0].id,tid=first();
 await pedit(alice,p=>{p.tasks=p.tasks.map(t=>t.id===tid?{...t,boardId:'board-road',listId:'r-0'}:t);});await settle(h,[alice,bob]);
 assert.deepEqual([gcloud(h,'tasks',tid).data.boardId,gcloud(h,'tasks',tid).data.listId],['board-road','r-0']);
 assert.deepEqual(pview(bob).tasks.filter(t=>t.id===tid).map(t=>[t.boardId,t.listId]),[['board-road','r-0']]);
 await pedit(bob,p=>{p.tasks=p.tasks.map(t=>t.id===tid?{...t,listId:'r-1'}:t);});await settle(h,[alice,bob]);assert.equal(gcloud(h,'tasks',tid).data.listId,'r-1');
 await pedit(alice,p=>{p.tasks=p.tasks.map(t=>t.id===tid?{...t,boardId:'board-default',listId:''}:t);p.boards=p.boards.map(b=>b.id==='board-road'?{...b,lists:b.lists.filter(l=>l.id!=='r-1')}:b);});await settle(h,[alice,bob]);
 assert.equal(gcloud(h,'boards','board-road').data.lists.some(l=>l.id==='r-1'),false);assert.equal(alice.session.getState().local,0,alice.session.getState().error);
 await assertSettled(h,[alice,bob],'card moves');
});
test('cards (0.8.51): the server refuses a missing board or column, a deleted board and a column that was removed meanwhile; a new card can be created in a column; a viewer cannot move a card',async()=>{
 const h=harness(),alice=h.person('alice');h.x.grant('vera',{workspaceRole:'viewer',projects:{}});const vera=h.person('vera');await alice.connect();await vera.connect();await h.settle();
 await pedit(alice,p=>{p.boards=[...p.boards,roadmap];});await settle(h,[alice]);
 const pid=alice.workspace.projects[0].id,tid=pview(alice).tasks[0].id,rev=()=>gcloud(h,'tasks',tid).revision;let n=0;
 const patch=(who,set)=>who.session.request({action:'patch',projectId:pid,taskId:tid,baseRevision:rev(),opId:'cp-'+(++n),set});
 await assert.rejects(()=>patch(alice,{boardId:'board-ghost'}),/board for this card does not exist/);
 await assert.rejects(()=>patch(alice,{boardId:'board-road',listId:'nope'}),/column for this card does not exist/);
 await assert.rejects(()=>patch(alice,{listId:'board-default-lane-9'}),/column for this card does not exist/);
 await assert.rejects(()=>patch(vera,{boardId:'board-road',listId:'r-0'}),e=>e.code==='permission-denied'||/scoped grant|permission/i.test(e.message));
 assert.equal((await patch(alice,{listId:'board-default-lane-1'})).ok,true,'a built-in column of a board without stored columns is accepted');
 const made=await alice.session.request({action:'createTask',projectId:pid,taskId:'card-new',order:50,data:model.defaultTask({id:'card-new',title:'In column',boardId:'board-road',listId:'r-0'}),opId:'cn-1'});assert.equal(made.ok,true);
 await assert.rejects(()=>alice.session.request({action:'createTask',projectId:pid,taskId:'card-bad',order:51,data:model.defaultTask({id:'card-bad',title:'x',boardId:'board-road',listId:'zzz'}),opId:'cn-2'}),/column for this card does not exist/);
 await assert.rejects(()=>alice.session.request({action:'createTask',projectId:pid,taskId:'card-spr',order:52,data:model.defaultTask({id:'card-spr',title:'x',phaseId:'p1'}),opId:'cn-3'}),/phase for this card does not exist/);
 // the board is deleted while a card still names it: refused; after the card left, accepted
 await assert.rejects(()=>alice.session.request({action:'deleteProjectRecord',projectId:pid,recordKind:'boards',recordId:'board-road',baseRevision:gcloud(h,'boards','board-road').revision,opId:'bd-1'}),/cards|Move/i);
});

// ---- 0.8.52: the project task configuration (workflow, task types, custom fields) (in-memory cloud; planner and server tested only) ----
const TS=require('../../src/domain/taskSchema.cjs');
const cfg=(h,pid)=>projectOf(h,pid).data;
const field=(id,over={})=>({id,name:'F '+id,type:'number',required:false,options:[],...over});
test('task configuration (0.8.52): a manager adds a field, a type and a workflow; the other device gets them and can fill the field in; nothing is left waiting',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();const pid=pview(alice).id;
 await pedit(alice,p=>{p.customFields=[field('est'),field('area',{type:'select',options:['UI','API']})];p.taskTypes=[...p.taskTypes,{id:'bug',name:'Bug',description:''}];p.workflow={enabled:true,transitions:[{from:'Backlog',to:'In progress',typeId:''},{from:'In progress',to:'Done',typeId:'bug'}]};});await settle(h,[alice,bob]);
 assert.deepEqual(cfg(h,pid).customFields.map(f=>f.id),['est','area']);assert.ok(cfg(h,pid).taskTypes.some(t=>t.id==='bug'));assert.equal(cfg(h,pid).workflow.enabled,true);
 assert.deepEqual(pview(bob).customFields.map(f=>f.id),['est','area']);assert.equal(alice.session.getState().local,0,alice.session.getState().error);
 const tid=pview(bob).tasks[0].id;await pedit(bob,p=>{Object.assign(p,TS.updateValue(p,tid,'est',3));});await settle(h,[alice,bob]);
 assert.equal(gcloud(h,'tasks',tid).data.customValues.est,3);assert.equal(pview(alice).tasks.find(t=>t.id===tid).customValues.est,3);
 await assertSettled(h,[alice,bob],'task configuration');
});
test('task configuration (0.8.52): removing a field that tasks carry sends the task edits first and the configuration after; an unused type is removed too',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();const pid=pview(alice).id;
 await pedit(alice,p=>{p.customFields=[field('est')];p.taskTypes=[...p.taskTypes,{id:'bug',name:'Bug',description:''}];});await settle(h,[alice,bob]);
 const tid=pview(alice).tasks[0].id;await pedit(alice,p=>{Object.assign(p,TS.updateValue(p,tid,'est',5));});await settle(h,[alice,bob]);assert.equal(gcloud(h,'tasks',tid).data.customValues.est,5);
 await pedit(alice,p=>{Object.assign(p,TS.removeType(TS.removeField(p,'est'),'bug'));});await settle(h,[alice,bob]);
 assert.deepEqual(cfg(h,pid).customFields,[]);assert.equal(cfg(h,pid).taskTypes.some(t=>t.id==='bug'),false);assert.equal(gcloud(h,'tasks',tid).data.customValues.est,undefined);
 assert.equal(alice.session.getState().local,0,alice.session.getState().error);assert.deepEqual(pview(bob).customFields,[]);
 await assertSettled(h,[alice,bob],'field removal');
});
test('task configuration (0.8.52): the server refuses what would break tasks or the schema, and a contributor; loosening needs no task check',async()=>{
 const h=harness(),alice=h.person('alice');h.x.grant('carol',{workspaceRole:'contributor',projects:{}});const carol=h.person('carol');await alice.connect();await carol.connect();await h.settle();const pid=pview(alice).id;let n=0;const op=()=>'tc-'+(++n);
 const set=(who,s)=>patchProject(h,who,pid,s,op()),bad=(s,re)=>assert.rejects(()=>set(alice,s),re,JSON.stringify(s).slice(0,80));
 await set(alice,{customFields:[field('est'),field('area',{type:'select',options:['UI','API']})],taskTypes:[{id:'task',name:'Task',description:'General work item'},{id:'bug',name:'Bug',description:''}]});
 await settle(h,[alice]);const tid=pview(alice).tasks[0].id;await alice.edit(ws=>{ws.projects[0]=TS.updateValue(TS.updateValue(ws.projects[0],tid,'est',2),tid,'area','UI');});await settle(h,[alice]);
 assert.equal(gcloud(h,'tasks',tid).data.customValues.area,'UI');
 await bad({customFields:[field('est',{required:true}),field('area',{type:'select',options:['UI','API']})]},/no longer fit/);
 await bad({customFields:[field('est',{type:'text'}),field('area',{type:'select',options:['UI','API']})]},/no longer fit/);
 await bad({customFields:[field('est'),field('area',{type:'select',options:['API']})]},/no longer fit/);
 await bad({customFields:[field('area',{type:'select',options:['UI','API']})]},/no longer fit/);
 await bad({taskTypes:[{id:'bug',name:'Bug',description:''}]},/canonical|Built-in/);
 await bad({customFields:[field('est'),field('est')]},/canonical|Duplicate/);
 await bad({workflow:{enabled:true,transitions:[{from:'Backlog',to:'Done',typeId:'ghost'}]}},/canonical|unknown type/i);
 await bad({customFields:[field('est',{name:' '})]},/canonical|valid ID and name/i);
 await assert.rejects(()=>set(carol,{workflow:{enabled:true,transitions:[]}}),e=>e.code==='permission-denied'||/scoped grant|permission/i.test(e.message));
 const rev=projectOf(h,pid).revision;
 await set(alice,{customFields:[field('est',{name:'Estimate'}),field('area',{type:'select',options:['UI','API','Ops']})],workflow:{enabled:false,transitions:[]}});assert.equal(projectOf(h,pid).revision,rev+1,'renaming and adding an option is accepted');
 await set(alice,{taskTypes:[{id:'task',name:'Task',description:'General work item'}]});assert.equal(cfg(h,pid).taskTypes.length,1,'an unused type is removed');
});

// ---- 0.8.53: putting a card in a PLANNED sprint (in-memory cloud; planner and server tested only) ----
const AG=require('../../src/domain/agile.cjs');
const spr=(id,over={})=>({id,name:'Sprint '+id,goal:'',start:'2026-01-05',end:'2026-01-16',...over});
test('sprint cards (0.8.53): a card is put in a planned sprint, moved to another, taken out; the other device follows and nothing is left waiting',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 await pedit(alice,p=>{Object.assign(p,AG.createSprint(AG.createSprint(p,spr('s1')),spr('s2')));});await settle(h,[alice,bob]);
 const tid=pview(alice).tasks[0].id;
 await pedit(alice,p=>{Object.assign(p,AG.assign(p,tid,'s1'));});await settle(h,[alice,bob]);
 assert.equal(gcloud(h,'tasks',tid).data.sprintId,'s1');assert.equal(pview(bob).tasks.find(t=>t.id===tid).sprintId,'s1');
 await pedit(bob,p=>{Object.assign(p,AG.assign(p,tid,'s2'));});await settle(h,[alice,bob]);assert.equal(gcloud(h,'tasks',tid).data.sprintId,'s2');
 await pedit(alice,p=>{Object.assign(p,AG.assign(p,tid,''));});await settle(h,[alice,bob]);assert.equal(gcloud(h,'tasks',tid).data.sprintId||'','');
 assert.equal(alice.session.getState().local,0,alice.session.getState().error);assert.equal(bob.session.getState().local,0,bob.session.getState().error);
 await assertSettled(h,[alice,bob],'sprint cards');
});
test('sprint cards (0.8.53): deleting a planned sprint that still has cards sends the cards out first; the sprint then goes',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 await pedit(alice,p=>{Object.assign(p,AG.createSprint(p,spr('s1')));});await settle(h,[alice,bob]);const tid=pview(alice).tasks[0].id;
 await pedit(alice,p=>{Object.assign(p,AG.assign(p,tid,'s1'));});await settle(h,[alice,bob]);
 await pedit(alice,p=>{Object.assign(p,AG.deleteSprint(p,'s1'));});await settle(h,[alice,bob]);
 assert.equal(gcloud(h,'sprints','s1')?.deleted===true||!gcloud(h,'sprints','s1'),true);assert.equal(gcloud(h,'tasks',tid).data.sprintId||'','');assert.equal(pview(bob).sprints.length,0);
 assert.equal(alice.session.getState().local,0,alice.session.getState().error);await assertSettled(h,[alice,bob],'sprint delete');
});
test('sprint cards (0.8.53): the server refuses a missing or finished sprint, a delete while cards remain, and a viewer; a new card can be created in a planned sprint',async()=>{
 const h=harness(),alice=h.person('alice');h.x.grant('vera',{workspaceRole:'viewer',projects:{}});const vera=h.person('vera');await alice.connect();await vera.connect();await h.settle();
 await pedit(alice,p=>{Object.assign(p,AG.createSprint(AG.createSprint(p,spr('s1')),spr('s2')));});await settle(h,[alice]);
 const pid=pview(alice).id,tid=pview(alice).tasks[0].id,rev=()=>gcloud(h,'tasks',tid).revision;let n=0;
 const patch=(who,set)=>who.session.request({action:'patch',projectId:pid,taskId:tid,baseRevision:rev(),opId:'sp-'+(++n),set});
 await assert.rejects(()=>patch(alice,{sprintId:'ghost'}),/sprint for this card does not exist/);
 await assert.rejects(()=>patch(vera,{sprintId:'s1'}),e=>e.code==='permission-denied'||/scoped grant|permission/i.test(e.message));
 assert.equal((await patch(alice,{sprintId:'s1'})).ok,true);
 await assert.rejects(()=>alice.session.request({action:'deleteProjectRecord',projectId:pid,recordKind:'sprints',recordId:'s1',baseRevision:gcloud(h,'sprints','s1').revision,opId:'sp-d'}),/Move the tasks/);
 const made=await alice.session.request({action:'createTask',projectId:pid,taskId:'card-in-sprint',order:60,data:model.defaultTask({id:'card-in-sprint',title:'In sprint',sprintId:'s2'}),opId:'sp-c1'});assert.equal(made.ok,true);
 await assert.rejects(()=>alice.session.request({action:'createTask',projectId:pid,taskId:'card-ghost',order:61,data:model.defaultTask({id:'card-ghost',title:'x',sprintId:'ghost'}),opId:'sp-c2'}),/sprint for this card does not exist/);
 // a finished sprint is closed (planted straight into the fake cloud)
 await pedit(alice,p=>{Object.assign(p,AG.assign(p,tid,''));});await settle(h,[alice]);
 const k=gcloud(h,'sprints','s2');k.data.state='completed';
 await assert.rejects(()=>patch(alice,{sprintId:'s2'}),/finished sprint is closed/);
});

// ---- 0.8.54: start and finish a sprint; the server writes the burndown history (in-memory cloud; planner and server tested only) ----
const hist=(h,id)=>gcloud(h,'sprints',id).data.history.map(e=>e.remaining+'/'+e.total);
test('sprint lifecycle (0.8.54): start, card changes add history on the server, finish freezes the cards; both people end equal',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 await pedit(alice,p=>{Object.assign(p,AG.createSprint(p,spr('s1')));});await settle(h,[alice,bob]);
 const ids=pview(alice).tasks.filter(t=>t.status!=='Done').slice(0,3).map(t=>t.id);assert.equal(ids.length,3,'fixture needs three open cards');
 await pedit(alice,p=>{for(const id of ids.slice(0,2))Object.assign(p,AG.assign(p,id,'s1'));});await settle(h,[alice,bob]);
 await pedit(alice,p=>{Object.assign(p,AG.startSprint(p,'s1'));});await settle(h,[alice,bob]);
 assert.equal(alice.session.getState().local,0,alice.session.getState().error);assert.equal(gcloud(h,'sprints','s1').data.state,'active');assert.deepEqual(hist(h,'s1'),['2/2']);
 assert.equal(pview(bob).sprints[0].state,'active');
 // the other person finishes a card: the server adds the entry
 await pedit(bob,p=>{Object.assign(p,{tasks:p.tasks.map(t=>t.id===ids[0]?{...t,status:'Done'}:t)});});await settle(h,[alice,bob]);
 assert.deepEqual(hist(h,'s1'),['2/2','1/2']);
 // a third card joins, then a card leaves: totals follow
 await pedit(alice,p=>{Object.assign(p,AG.assign(p,ids[2],'s1'));});await settle(h,[alice,bob]);assert.deepEqual(hist(h,'s1'),['2/2','1/2','2/3']);
 await pedit(alice,p=>{Object.assign(p,AG.assign(p,ids[2],''));});await settle(h,[alice,bob]);assert.deepEqual(hist(h,'s1'),['2/2','1/2','2/3','1/2']);
 assert.equal(bob.session.getState().local,0,bob.session.getState().error);
 await pedit(bob,p=>{Object.assign(p,AG.finishSprint(p,'s1'));});await settle(h,[alice,bob]);
 const sp=gcloud(h,'sprints','s1').data;assert.equal(sp.state,'completed');assert.deepEqual([...sp.taskIds].sort(),ids.slice(0,2).sort());assert.ok(sp.completedAt);
 for(const id of ids)assert.equal(gcloud(h,'tasks',id).data.sprintId||'','');
 assert.equal(pview(alice).sprints[0].state,'completed');assert.equal(alice.session.getState().local,0,alice.session.getState().error);assert.equal(bob.session.getState().local,0,bob.session.getState().error);
 await assertSettled(h,[alice,bob],'sprint lifecycle');
});
test('sprint lifecycle (0.8.54): a card created in, or deleted from, the active sprint adds history',async()=>{
 const h=harness(),alice=h.person('alice');await alice.connect();await h.settle();const pid=pview(alice).id;
 await pedit(alice,p=>{Object.assign(p,AG.createSprint(p,spr('s1')));});await settle(h,[alice]);
 const t0=pview(alice).tasks.find(t=>t.status!=='Done').id;await pedit(alice,p=>{Object.assign(p,AG.assign(p,t0,'s1'));});await settle(h,[alice]);
 await pedit(alice,p=>{Object.assign(p,AG.startSprint(p,'s1'));});await settle(h,[alice]);assert.deepEqual(hist(h,'s1'),['1/1']);
 await alice.session.request({action:'createTask',projectId:pid,taskId:'in-sprint',order:70,data:model.defaultTask({id:'in-sprint',title:'New',sprintId:'s1'}),opId:'sl-c'});assert.deepEqual(hist(h,'s1'),['1/1','2/2']);
 await alice.session.request({action:'deleteTask',projectId:pid,taskId:'in-sprint',baseRevision:gcloud(h,'tasks','in-sprint').revision,opId:'sl-d'});assert.deepEqual(hist(h,'s1'),['1/1','2/2','1/1']);
 // no change in the counts: no new entry
 const rev=gcloud(h,'tasks',t0).revision;await alice.session.request({action:'patch',projectId:pid,taskId:t0,baseRevision:rev,opId:'sl-p',set:{title:'Renamed'}});assert.deepEqual(hist(h,'s1'),['1/1','2/2','1/1']);
});
test('sprint lifecycle (0.8.54): the server refuses a second active sprint, a start of a started sprint, a finish of a planned one, a contributor, and cards in a sprint being finished',async()=>{
 const h=harness(),alice=h.person('alice');h.x.grant('carol',{workspaceRole:'contributor',projects:{}});h.x.rows.get('orgs/org/subscription/current').seats.push('carol');const carol=h.person('carol');await alice.connect();await carol.connect();await h.settle();
 await pedit(alice,p=>{Object.assign(p,AG.createSprint(AG.createSprint(p,spr('s1')),spr('s2')));});await settle(h,[alice,carol]);
 const pid=pview(alice).id;let n=0;const call=(who,action,id)=>who.session.request({action,projectId:pid,recordId:id,baseRevision:gcloud(h,'sprints',id).revision,opId:'sl-'+(++n)});
 await assert.rejects(()=>call(carol,'startSprint','s1'),e=>e.code==='permission-denied'||/scoped grant|permission/i.test(e.message));
 await assert.rejects(()=>call(alice,'finishSprint','s1'),/Only an active sprint/);
 assert.equal((await call(alice,'startSprint','s1')).ok,true);
 await assert.rejects(()=>call(alice,'startSprint','s1'),/Only planned sprints/);
 await assert.rejects(()=>call(alice,'startSprint','s2'),/Finish the active sprint first/);
 await assert.rejects(()=>alice.session.request({action:'startSprint',projectId:pid,recordId:'ghost',baseRevision:1,opId:'sl-g'}),/unavailable/i);
});
test('sprint lifecycle (0.8.54): finishing a sprint of more than 90 cards runs in steps; every card is cleared, the sprint finishes once',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();const pid=pview(alice).id;
 await pedit(alice,p=>{Object.assign(p,AG.createSprint(p,spr('s1')));});await settle(h,[alice,bob]);
 for(let i=0;i<95;i++)await alice.session.request({action:'createTask',projectId:pid,taskId:'bulk-'+i,order:100+i,data:model.defaultTask({id:'bulk-'+i,title:'B'+i,sprintId:'s1',status:i<10?'Done':'Backlog'}),opId:'bk-'+i});
 await settle(h,[alice,bob]);
 await pedit(alice,p=>{Object.assign(p,AG.startSprint(p,'s1'));});await settle(h,[alice,bob]);assert.deepEqual(hist(h,'s1'),['85/95']);
 await pedit(alice,p=>{Object.assign(p,AG.finishSprint(p,'s1'));});await settle(h,[alice,bob]);
 const sp=gcloud(h,'sprints','s1');assert.equal(sp.data.state,'completed');assert.equal(sp.data.taskIds.length,95);assert.equal(sp.finishing??null,null);
 for(let i=0;i<95;i++)assert.equal(gcloud(h,'tasks','bulk-'+i).data.sprintId||'','');
 assert.equal(alice.session.getState().local,0,alice.session.getState().error);assert.equal(bob.session.getState().local,0,bob.session.getState().error);
 await assertSettled(h,[alice,bob],'sprint finish in steps');
});

// ---- 0.8.55: deleting a comment or a time entry of a card (in-memory cloud; planner and server tested only) ----
test('card notes (0.8.55): a comment and a time entry are written, then deleted; the other person follows and nothing waits',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 const tid=pview(alice).tasks[0].id;
 await pedit(alice,p=>{Object.assign(p,ops.postComment(p,{taskId:tid,body:'First',author:'Alice'}));Object.assign(p,ops.logTime(p,{taskId:tid,date:'2026-12-01',hours:2,owner:'Alice',note:'x'}));});await settle(h,[alice,bob]);
 assert.equal(pview(bob).comments.length,1);assert.equal(pview(bob).timeEntries.length,1);
 const cid=pview(alice).comments[0].id,eid=pview(alice).timeEntries[0].id;
 await pedit(alice,p=>{Object.assign(p,ops.deleteComment(p,cid));Object.assign(p,ops.removeTime(p,eid));});await settle(h,[alice,bob]);
 assert.ok(!gcloud(h,'comments',cid)||gcloud(h,'comments',cid).deleted);assert.ok(!gcloud(h,'timeEntries',eid)||gcloud(h,'timeEntries',eid).deleted);
 assert.equal(pview(bob).comments.length,0);assert.equal(pview(bob).timeEntries.length,0);
 assert.equal(alice.session.getState().local,0,alice.session.getState().error);await assertSettled(h,[alice,bob],'card notes');
});
test('card notes (0.8.55): a contributor may delete only their own; a manager may delete any; an unknown record or kind is refused',async()=>{
 const h=harness(),alice=h.person('alice');h.x.grant('carol',{workspaceRole:'contributor',projects:{}});h.x.rows.get('orgs/org/subscription/current').seats.push('carol');const carol=h.person('carol');await alice.connect();await carol.connect();await h.settle();
 const pid=pview(alice).id,tid=pview(alice).tasks[0].id;
 await pedit(alice,p=>{Object.assign(p,ops.postComment(p,{taskId:tid,body:'Alice says',author:'Alice'}));});await settle(h,[alice,carol]);
 await pedit(carol,p=>{Object.assign(p,ops.postComment(p,{taskId:tid,body:'Carol says',author:'Carol'}));});await settle(h,[alice,carol]);
 const mine=pview(carol).comments.find(c=>c.body==='Carol says').id,theirs=pview(carol).comments.find(c=>c.body==='Alice says').id;let n=0;
 const del=(who,id,kind='comments')=>who.session.request({action:'deleteTaskNote',projectId:pid,recordKind:kind,recordId:id,baseRevision:gcloud(h,kind,id).revision,opId:'dn-'+(++n)});
 await assert.rejects(()=>del(carol,theirs),/author or a manager/);
 assert.equal((await del(carol,mine)).ok,true);
 assert.equal((await del(alice,theirs)).ok,true);
 await assert.rejects(()=>alice.session.request({action:'deleteTaskNote',projectId:pid,recordKind:'tasks',recordId:tid,baseRevision:1,opId:'dn-x'}),/Only comments and time entries/);
 await assert.rejects(()=>alice.session.request({action:'deleteTaskNote',projectId:pid,recordKind:'comments',recordId:'ghost',baseRevision:1,opId:'dn-y'}),/unavailable/);
 // deleting again is harmless
 assert.equal((await alice.session.request({action:'deleteTaskNote',projectId:pid,recordKind:'comments',recordId:mine,baseRevision:1,opId:'dn-z'})).alreadyApplied,true);
});

// ---- 0.8.56: moving and deleting a Canvas comment thread on its own (the app does it through undo/redo "restore"; in-memory cloud) ----
test('canvas comments (0.8.56): undo-style restore moves a thread, then removes it; the other person follows, nothing waits',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 await newBoard(alice,'board-cd','Comments');await addNotes(alice,'board-cd',2,'d-');await settle(h,[alice,bob]);
 await canvasEditAt(alice,'board-cd',{type:'thread',thread:newThread('th-d','d-0','Hello')});await settle(h,[alice,bob]);
 const board=()=>alice.workspace.projects[0].canvases.find(b=>b.id==='board-cd');
 const content=threads=>({title:board().title,objects:board().objects,connectors:board().connectors,threads});
 await canvasEditAt(alice,'board-cd',{type:'restore',content:content(board().threads.map(t=>({...t,x:40,y:50})))});await settle(h,[alice,bob]);
 assert.equal(threadOf(h,'th-d').data.x,40);assert.equal(bob.workspace.projects[0].canvases.find(b=>b.id==='board-cd').threads[0].y,50);
 await canvasEditAt(alice,'board-cd',{type:'restore',content:content([])});await settle(h,[alice,bob]);
 assert.equal(threadOf(h,'th-d'),undefined);assert.equal(bob.workspace.projects[0].canvases.find(b=>b.id==='board-cd').threads.length,0);
 assert.equal(alice.session.getState().local,0,alice.session.getState().error);await assertSettled(h,[alice,bob],'thread restore');
});
test('canvas comments (0.8.56): a contributor cannot delete a thread on its own; unknown thread refused; repeat is harmless',async()=>{
 const h=harness(),alice=h.person('alice');h.x.grant('carol',{workspaceRole:'contributor',projects:{}});h.x.rows.get('orgs/org/subscription/current').seats.push('carol');const carol=h.person('carol');await alice.connect();await carol.connect();await h.settle();
 await newBoard(alice,'board-ce','C');await addNotes(alice,'board-ce',1,'e-');await settle(h,[alice,carol]);
 await canvasEditAt(alice,'board-ce',{type:'thread',thread:newThread('th-e','e-0','Hi')});await settle(h,[alice,carol]);
 const pid=alice.workspace.projects[0].id,rec=()=>threadOf(h,'th-e');
 const del=(who,id='th-e',rev=rec()?.revision)=>who.session.request({action:'deleteCanvasThread',projectId:pid,boardId:'board-ce',threadId:id,baseRevision:rev,opId:'dt-'+Math.random()});
 await assert.rejects(()=>del(carol),/scoped grant|permission/i);
 await assert.rejects(()=>del(alice,'ghost',1),/unavailable/);
 const first=rec().revision;assert.equal((await del(alice)).ok,true);assert.equal((await del(alice,'th-e',first)).alreadyApplied,true);
});

// ---- 0.8.57: an empty frame can be grouped into another frame (the only nesting the app itself can make; in-memory cloud) ----
test('nested groups (0.8.57): an empty frame grouped with a note ends up inside the new frame on both devices; the server keeps the app\'s own limits',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 await newBoard(alice,'board-ng','NG');await addNotes(alice,'board-ng',3,'n-');
 await canvasEditAt(alice,'board-ng',{type:'add',objects:[frameFor('fr-empty','board-ng')]});await settle(h,[alice,bob]);
 await canvasEditAt(alice,'board-ng',{type:'group',ids:['fr-empty','n-0'],frame:frameFor('fr-outer','board-ng')});await settle(h,[alice,bob]);
 assert.equal(alice.session.getState().local,0,alice.session.getState().error);
 assert.equal(cloudObj(h,'fr-empty').data.groupId,'fr-outer');assert.equal(cloudObj(h,'n-0').data.groupId,'fr-outer');
 assert.equal(bob.workspace.projects[0].canvases.find(b=>b.id==='board-ng').objects.find(o=>o.id==='fr-empty').groupId,'fr-outer');
 await assertSettled(h,[alice,bob],'nested groups');
 // limits: a frame that holds members cannot be grouped; a frame inside a group cannot become a frame for others (depth stays two)
 const rec=id=>cloudObj(h,id),join=(id,frame,op)=>alice.session.request({action:'patchCanvas',projectId:rec(id).projectId,boardId:'board-ng',objectId:id,baseRevision:rec(id).revision,set:{groupId:frame},opId:op});
 await canvasEditAt(alice,'board-ng',{type:'add',objects:[frameFor('fr-other','board-ng')]});await settle(h,[alice,bob]);
 await assert.rejects(()=>join('fr-outer','fr-other','ng1'),/nested grouping is unavailable/);
 await assert.rejects(()=>join('n-1','fr-empty','ng2'),/Nested groups need the full editor/);
});

// ---- 0.8.58: the phase and the release of a card (in-memory cloud; planner and server tested only) ----
const specs=require('../../src/domain/specifications.cjs');
test('phase and release on a card (0.8.58): set, change and clear on one device show on the other; deleting a phase or a release sends the cards out first',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 const tid=pview(alice).tasks[0].id;
 await pedit(alice,p=>{p.phases=[...p.phases,model.LIST_ITEMS.phases({id:'ph-1',name:'Build',stage:'Development'})];p.releases=[...p.releases,model.LIST_ITEMS.releases({id:'rl-1',name:'v1',status:'Planned'})];});await settle(h,[alice,bob]);
 await pedit(alice,p=>{p.tasks=p.tasks.map(t=>t.id===tid?{...t,phaseId:'ph-1',releaseId:'rl-1'}:t);});await settle(h,[alice,bob]);
 assert.equal(alice.session.getState().local,0,alice.session.getState().error);
 assert.equal(gcloud(h,'tasks',tid).data.phaseId,'ph-1');assert.equal(gcloud(h,'tasks',tid).data.releaseId,'rl-1');
 assert.equal(pview(bob).tasks.find(t=>t.id===tid).releaseId,'rl-1');
 // the phase and the release are deleted together with the card's reference, in one app edit
 await pedit(bob,p=>{Object.assign(p,specs.remove(p,'phases','ph-1'));p.releases=p.releases.filter(r=>r.id!=='rl-1');p.tasks=p.tasks.map(t=>t.releaseId==='rl-1'?{...t,releaseId:''}:t);});await settle(h,[alice,bob]);
 assert.equal(gcloud(h,'tasks',tid).data.phaseId||'','');assert.equal(gcloud(h,'tasks',tid).data.releaseId||'','');
 assert.ok(!gcloud(h,'phases','ph-1')||gcloud(h,'phases','ph-1').deleted);assert.ok(!gcloud(h,'releases','rl-1')||gcloud(h,'releases','rl-1').deleted);
 assert.equal(alice.session.getState().local,0,alice.session.getState().error);assert.equal(bob.session.getState().local,0,bob.session.getState().error);
 await assertSettled(h,[alice,bob],'phase and release');
});
test('phase and release on a card (0.8.58): the server refuses a missing phase or release, and a delete while cards still name it; a new card can be created with both',async()=>{
 const h=harness(),alice=h.person('alice');await alice.connect();await h.settle();
 await pedit(alice,p=>{p.phases=[...p.phases,model.LIST_ITEMS.phases({id:'ph-1',name:'Build',stage:'Development'})];p.releases=[...p.releases,model.LIST_ITEMS.releases({id:'rl-1',name:'v1',status:'Planned'})];});await settle(h,[alice]);
 const pid=pview(alice).id,tid=pview(alice).tasks[0].id;let n=0;
 const patch=set=>alice.session.request({action:'patch',projectId:pid,taskId:tid,baseRevision:gcloud(h,'tasks',tid).revision,opId:'pr-'+(++n),set});
 await assert.rejects(()=>patch({phaseId:'ghost'}),/phase for this card does not exist/);
 await assert.rejects(()=>patch({releaseId:'ghost'}),/release for this card does not exist/);
 assert.equal((await patch({phaseId:'ph-1',releaseId:'rl-1'})).ok,true);
 const del=(kind,id)=>alice.session.request({action:'deleteProjectRecord',projectId:pid,recordKind:kind,recordId:id,baseRevision:gcloud(h,kind,id).revision,opId:'pr-d'+(++n)});
 await assert.rejects(()=>del('phases','ph-1'),/Move the tasks out of this phase/);
 await assert.rejects(()=>del('releases','rl-1'),/Move the tasks out of this release/);
 assert.equal((await alice.session.request({action:'createTask',projectId:pid,taskId:'card-pr',order:80,data:model.defaultTask({id:'card-pr',title:'New',phaseId:'ph-1',releaseId:'rl-1'}),opId:'pr-c'})).ok,true);
 await assert.rejects(()=>alice.session.request({action:'createTask',projectId:pid,taskId:'card-pr2',order:81,data:model.defaultTask({id:'card-pr2',title:'x',releaseId:'ghost'}),opId:'pr-c2'}),/release for this card does not exist/);
});

// ---- 0.8.59: the old whole-workspace pull is refused on a protocol-4 workspace (in-memory cloud) ----
test('legacy pull guard (0.8.59): an old app that calls the v3 pull on a protocol-4 workspace is told to update; the v4 feed still works',async()=>{
 const h=harness(),alice=h.person('alice'),bob=h.person('bob');await alice.connect();await bob.connect();await h.settle();
 await assert.rejects(()=>alice.session.request({action:'pull',cursor:0,accessVersion:''}),e=>e.code==='failed-precondition'||/Update the app/.test(e.message));
 assert.equal(alice.session.getState().local,0);await assertSettled(h,[alice,bob],'after refused legacy pull');
});
