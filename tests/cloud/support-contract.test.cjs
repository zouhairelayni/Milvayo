// /tests/cloud/support-contract.test.cjs
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
// FIX-11 (0.8.36). The "support contract": for every kind of record and every kind of edit, what a v4 workspace does with it today.
// Three outcomes only: it is sent to the cloud, it is local bookkeeping (nothing to send), or it is "not shared yet" (kept on this device).
// Any other outcome (an unexplained error) fails. When support is added or removed this table must be changed on purpose, so nobody is surprised again by "it passed but did not sync".
// Planner-tested only: this checks the sender's plan, not a server or a device.
const W=require('../../src/cloud/v4Writes.cjs'),S=require('../../src/cloud/schema.cjs');
const rec=(kind,id,data,extra={})=>({key:[kind,extra.projectId??'p1',extra.boardId??'',id].join('~'),kind,id,projectId:extra.projectId??'p1',boardId:extra.boardId??'',data:{id,...data},order:extra.order??1,revision:1,sequence:1});
const chg=(before,after)=>({key:(before||after).key,before,after,baseRevision:before?1:0});
const w=(r,patch)=>({...r,data:{...r.data,...patch}});
const cases={};const add=(name,...changes)=>cases[name]=changes;
const T=rec('tasks','t1',{title:'A',status:'todo',dependsOn:[],parentId:''}),T2=rec('tasks','t2',{title:'B',status:'todo',dependsOn:[],parentId:''});
add('tasks: create',chg(null,T));add('tasks: edit title',chg(T,w(T,{title:'B'})));add('tasks: delete',chg(T,null));
add('tasks: move',chg(T,{...T,order:2}));add('tasks: move and edit together',chg(T,{...w(T,{title:'B'}),order:2}));
add('tasks: remove a field',chg(T,{...T,data:{id:'t1',title:'A',status:'todo',dependsOn:[]}}));
add('tasks: set phase or release',chg(T,w(T,{phaseId:'p1',releaseId:'r1'})));add('tasks: put in a sprint',chg(T,w(T,{sprintId:'s1'})));add('tasks: edit dependencies',chg(T,w(T,{dependsOn:['t2']})));
add('tasks: move two at once',chg(T,{...T,order:3}),chg(T2,{...T2,order:0}));
const C=rec('comments','c1',{taskId:'t1',text:'hi'});add('comments: create',chg(null,C));add('comments: edit',chg(C,w(C,{text:'x'})));add('comments: delete',chg(C,null));
const TE=rec('timeEntries','e1',{taskId:'t1',minutes:5});add('timeEntries: create',chg(null,TE));add('timeEntries: edit',chg(TE,w(TE,{minutes:9})));add('timeEntries: delete',chg(TE,null));
const bx={boardId:'b1'};const O=rec('canvas.objects','o1',{type:'note',x:1,y:2,width:10,height:10,text:'n',color:'',groupId:'',locked:false,zIndex:1,boardId:'b1'},bx);
add('canvas.objects: create',chg(null,O));add('canvas.objects: create linked',chg(null,w(O,{type:'linked'})));add('canvas.objects: create inside a group',chg(null,w(O,{groupId:'g'})));
add('canvas.objects: join a group',chg(O,w(O,{groupId:'g'})));add('canvas.objects: leave a group',chg(w(O,{groupId:'g'}),O));add('canvas.objects: change a linked source',chg(w(O,{type:'linked',sourceLink:{mode:'live'}}),w(O,{type:'linked',sourceLink:{mode:'snapshot'}})));
add('canvas.objects: move',chg(O,w(O,{x:5})));add('canvas.objects: edit text',chg(O,w(O,{text:'m'})));add('canvas.objects: edit unknown property',chg(O,w(O,{mystery:1})));
add('canvas.objects: delete',chg(O,null));add('canvas.objects: reorder',chg(O,{...O,order:4}));
const K=rec('canvas.connectors','k1',{from:'o1',to:'o2',boardId:'b1'},bx);
add('canvas.connectors: create',chg(null,K));add('canvas.connectors: edit label',chg(K,w(K,{label:'x'})));add('canvas.connectors: delete',chg(K,null));
const TH=rec('canvas.threads','th1',{objectId:'o1',x:0,y:0,resolvedAt:null,messages:[{id:'m1',text:'hi'}],boardId:'b1'},bx);add('canvas.threads: create',chg(null,TH));add('canvas.threads: reply',chg(TH,w(TH,{messages:[{id:'m1',text:'hi'},{id:'m2',text:'yo'}]})));add('canvas.threads: resolve',chg(TH,w(TH,{resolvedAt:'2026-11-24T10:00:00.000Z'})));add('canvas.threads: move',chg(TH,w(TH,{x:50})));add('canvas.threads: delete',chg(TH,null));
const B=rec('canvases','b1',{title:'Board',revision:0,updatedAt:'t',viewport:{x:0,y:0,scale:1},archivedAt:null,objects:undefined},{boardId:''});
add('canvases: counter/viewport only (bookkeeping)',chg(B,w(B,{revision:1,viewport:{x:5,y:5,scale:1}})));add('canvases: rename',chg(B,w(B,{title:'New'})));add('canvases: create board',chg(null,B));add('canvases: archive',chg(B,w(B,{archivedAt:'t'})));add('canvases: delete board',chg(B,null));
const P=rec('projects','p1',{name:'Proj',governance:{},scheduling:{}},{projectId:'p1'});const MAIN=rec('boards','board-default',{name:'Main board',lists:[]},{projectId:'p1'}),ROOT=rec('governance.wbs','w0',{parent:null,name:'Project'},{projectId:'p1'}),KID=rec('tasks','t1',{title:'A'},{projectId:'p1'});add('projects: create',chg(null,P),chg(null,MAIN),chg(null,ROOT));add('projects: create without its main board and root',chg(null,P));add('projects: edit',chg(P,w(P,{name:'X'})));add('projects: delete',chg(P,null));add('projects: delete with all its records',chg(P,null),chg(KID,null),chg(MAIN,null),chg(ROOT,null));
// 0.8.48: project settings are shared; the task configuration and unknown properties stay on the device; a change of position alone sends nothing.
add('projects: archive',chg(P,w(P,{archived:true})));add('projects: edit task configuration',chg(P,w(P,{workflow:{enabled:true,transitions:[]}})));add('projects: edit unknown property',chg(P,w(P,{mystery:1})));add('projects: position only',chg(P,{...P,order:2}));
for(const k of ['governance.risks','governance.wbs','governance.budget.lines','governance.docs','phases','releases','schemas','apiContracts','playbooks','changelog','savedViews','resources','reminders','dependencies','portfolios','programs']){const R=rec(k,'r1',{name:'n'});add(k+': create',chg(null,R));add(k+': edit',chg(R,w(R,{name:'m'})));add(k+': delete',chg(R,null));}

// 0.8.46: a sprint may be created, renamed, re-dated and deleted while planned; starting or finishing one stays on the device.
const SP=rec('sprints','s1',{name:'Sprint 1',goal:'',start:'2026-01-05',end:'2026-01-16',state:'planned',startedAt:'',completedAt:'',taskIds:[],history:[]});
add('sprints: create',chg(null,SP));add('sprints: create already started',chg(null,w(SP,{state:'active',startedAt:'2026-01-05T09:00:00.000Z'})));
add('sprints: edit name and dates',chg(SP,w(SP,{name:'Sprint A',end:'2026-01-20'})));add('sprints: start',chg(SP,w(SP,{state:'active',startedAt:'2026-01-05T09:00:00.000Z'})));const SA=w(SP,{state:'active',startedAt:'2026-01-05T09:00:00.000Z',history:[{at:'2026-01-05T09:00:00.000Z',remaining:0,total:0}]});add('sprints: finish',chg(SA,w(SA,{state:'completed',completedAt:'2026-01-16T09:00:00.000Z'})));add('sprints: history grows while active',chg(SA,w(SA,{history:[...SA.data.history,{at:'2026-01-06T09:00:00.000Z',remaining:0,total:0}]})));add('sprints: rename a started sprint',chg(SA,w(SA,{name:'Other'})));add('sprints: delete',chg(SP,null));

// 0.8.47: Kanban boards and dependency links.
const BD=rec('boards','b1',{id:'b1',name:'Sprint board',lists:[{id:'b1-lane-0',name:'Backlog',status:'Backlog'},{id:'b1-lane-1',name:'Done',status:'Done'}]});
const DL=rec('dependencies','a>b',{predecessorId:'a',successorId:'b',type:'FS',lagDays:0});
add('boards: create',chg(null,BD));add('boards: rename',chg(BD,w(BD,{name:'Renamed'})));add('boards: archive',chg(BD,w(BD,{archived:true})));add('boards: delete',chg(BD,null));
add('boards: unarchive',chg(w(BD,{archived:true}),w(BD,{archived:false})));add('boards: edit columns',chg(BD,w(BD,{lists:[{id:'b1-lane-0',name:'Todo',status:'Backlog'}]})));
add('dependencies: edit type and lag',chg(DL,w(DL,{type:'SS',lagDays:2})));add('dependencies: change tasks',chg(DL,w(DL,{successorId:'z'})));

const outcomeOf=changes=>{try{const steps=W.plan(changes,'op');return steps.length?'sent: '+steps.map(s=>s.request.action).join('+'):'nothing to send (local bookkeeping or unchanged)';}catch(e){return e.local?'not shared yet':'ERROR '+e.code+' '+String(e.message).slice(0,60);}};
const EXPECTED={
 "tasks: create":"sent: createTask",
 "tasks: edit title":"sent: patch",
 "tasks: delete":"sent: deleteTask",
 "tasks: move":"sent: moveTask",
 "tasks: move and edit together":"sent: patch+moveTask",
 "tasks: remove a field":"not shared yet",
 "tasks: set phase or release":"sent: patch",
 "tasks: put in a sprint":"sent: patch",
 "tasks: edit dependencies":"sent: patchDependencies",
 "tasks: move two at once":"not shared yet",
 "comments: create":"sent: addComment",
 "comments: edit":"not shared yet",
 "comments: delete":"sent: deleteTaskNote",
 "timeEntries: create":"sent: logTime",
 "timeEntries: edit":"not shared yet",
 "timeEntries: delete":"sent: deleteTaskNote",
 "canvas.objects: create":"sent: createCanvasObject",
 "canvas.objects: create linked":"sent: createCanvasObject",
 "canvas.objects: create inside a group":"sent: createCanvasObject",
 "canvas.objects: join a group":"sent: patchCanvas",
 "canvas.objects: leave a group":"sent: patchCanvas",
 "canvas.objects: change a linked source":"sent: patchCanvas",
 "canvas.objects: move":"sent: patchCanvas",
 "canvas.objects: edit text":"sent: patchCanvas",
 "canvas.objects: edit unknown property":"not shared yet",
 "canvas.objects: delete":"sent: deleteCanvasObjects",
 "canvas.objects: reorder":"not shared yet",
 "canvas.connectors: create":"sent: createCanvasConnector",
 "canvas.connectors: edit label":"sent: patchCanvasConnector",
 "canvas.connectors: delete":"sent: deleteCanvasConnector",
 "canvas.threads: create":"sent: createCanvasThread",
 "canvas.threads: reply":"sent: patchCanvasThread",
 "canvas.threads: resolve":"sent: patchCanvasThread",
 "canvas.threads: move":"sent: patchCanvasThread",
 "canvas.threads: delete":"sent: deleteCanvasThread",
 "canvases: counter/viewport only (bookkeeping)":"nothing to send (local bookkeeping or unchanged)",
 "canvases: rename":"sent: patchCanvasBoard",
 "canvases: create board":"sent: createCanvasBoard",
 "canvases: archive":"sent: patchCanvasBoard",
 "canvases: delete board":"sent: deleteCanvasBoard",
 "projects: create":"sent: createProject",
 "projects: create without its main board and root":"not shared yet",
 "projects: edit":"sent: patchProjectRecord",
 "projects: archive":"sent: patchProjectRecord",
 "projects: edit task configuration":"sent: patchProjectRecord",
 "projects: edit unknown property":"not shared yet",
 "projects: position only":"nothing to send (local bookkeeping or unchanged)",
 "projects: delete":"sent: deleteProject",
 "projects: delete with all its records":"sent: deleteProject",
 "governance.risks: create":"sent: createProjectRecord",
 "governance.risks: edit":"sent: patchProjectRecord",
 "governance.risks: delete":"sent: deleteProjectRecord",
 "governance.wbs: create":"sent: createProjectRecord",
 "governance.wbs: edit":"sent: patchProjectRecord",
 "governance.wbs: delete":"sent: deleteProjectRecord",
 "governance.budget.lines: create":"sent: createProjectRecord",
 "governance.budget.lines: edit":"sent: patchProjectRecord",
 "governance.budget.lines: delete":"sent: deleteProjectRecord",
 "governance.docs: create":"sent: createProjectRecord",
 "governance.docs: edit":"sent: patchProjectRecord",
 "governance.docs: delete":"sent: deleteProjectRecord",
 "phases: create":"sent: createProjectRecord",
 "phases: edit":"sent: patchProjectRecord",
 "phases: delete":"sent: deleteProjectRecord",
 "releases: create":"sent: createProjectRecord",
 "releases: edit":"sent: patchProjectRecord",
 "releases: delete":"sent: deleteProjectRecord",
 "schemas: create":"sent: createProjectRecord",
 "schemas: edit":"sent: patchProjectRecord",
 "schemas: delete":"sent: deleteProjectRecord",
 "apiContracts: create":"sent: createProjectRecord",
 "apiContracts: edit":"sent: patchProjectRecord",
 "apiContracts: delete":"sent: deleteProjectRecord",
 "playbooks: create":"sent: createProjectRecord",
 "playbooks: edit":"sent: patchProjectRecord",
 "playbooks: delete":"sent: deleteProjectRecord",
 "changelog: create":"sent: createProjectRecord",
 "changelog: edit":"sent: patchProjectRecord",
 "changelog: delete":"sent: deleteProjectRecord",
 "savedViews: create":"sent: createProjectRecord",
 "savedViews: edit":"sent: patchProjectRecord",
 "savedViews: delete":"sent: deleteProjectRecord",
 "resources: create":"sent: createProjectRecord",
 "resources: edit":"sent: patchProjectRecord",
 "resources: delete":"sent: deleteProjectRecord",
 "reminders: create":"sent: createProjectRecord",
 "reminders: edit":"sent: patchProjectRecord",
 "reminders: delete":"sent: deleteProjectRecord",
 "sprints: create":"sent: createProjectRecord",
 "sprints: create already started":"not shared yet",
 "sprints: edit name and dates":"sent: patchProjectRecord",
 "sprints: start":"sent: startSprint",
 "sprints: finish":"sent: finishSprint",
 "sprints: history grows while active":"nothing to send (local bookkeeping or unchanged)",
 "sprints: rename a started sprint":"not shared yet",
 "sprints: delete":"sent: deleteProjectRecord",
 "boards: create":"sent: createProjectRecord",
 "boards: rename":"sent: patchProjectRecord",
 "boards: archive":"sent: patchProjectRecord",
 "boards: delete":"sent: deleteProjectRecord",
 "boards: unarchive":"sent: patchProjectRecord",
 "boards: edit columns":"sent: patchProjectRecord",
 "dependencies: edit":"not shared yet",
 "dependencies: edit type and lag":"sent: patchProjectRecord",
 "dependencies: change tasks":"not shared yet",
 "dependencies: create":"not shared yet",
 "dependencies: delete":"not shared yet",
 "portfolios: create":"sent: saveWorkspaceRecord",
 "portfolios: edit":"sent: saveWorkspaceRecord",
 "portfolios: delete":"sent: deleteWorkspaceRecord",
 "programs: create":"sent: saveWorkspaceRecord",
 "programs: edit":"sent: saveWorkspaceRecord",
 "programs: delete":"sent: deleteWorkspaceRecord"
};
test('support contract: every kind of edit is sent, is local bookkeeping, or is kept as "not shared yet" - exactly as the table says',()=>{
 const actual=Object.fromEntries(Object.entries(cases).map(([name,changes])=>[name,outcomeOf(changes)]));
 assert.deepEqual(Object.keys(actual).sort(),Object.keys(EXPECTED).sort(),'the list of cases and the table must match');
 assert.deepEqual(actual,EXPECTED);
 for(const [name,v] of Object.entries(actual))assert.ok(/^(sent: |nothing to send|not shared yet$)/.test(v),name+' ended with an unexplained outcome: '+v);
});
test('support contract: what the owner uses every day is sent (tasks, Canvas objects and connectors)',()=>{
 for(const name of ['tasks: create','tasks: edit title','tasks: delete','tasks: move','canvas.objects: create','canvas.objects: move','canvas.objects: edit text','canvas.objects: delete','canvas.connectors: create','canvas.connectors: edit label','canvas.connectors: delete'])assert.match(EXPECTED[name],/^sent: /,name);
});
