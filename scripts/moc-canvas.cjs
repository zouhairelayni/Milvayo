// /scripts/moc-canvas.cjs
'use strict';

const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const { blank, meter, offlineSdk } = require('./moc-scenarios.cjs');
const { createCanvasTransport } = require('../src/cloud/spark/canvasTransport.cjs');
const { openCanvasSync, blocksCanvasDismissal } = require('../src/cloud/spark/canvasSync.cjs');
const { createSparkPilot } = require('../src/cloud/spark/transport.cjs');
const { adaptEditorCommand, inverseCommand, planCommand, planWrites, planLocalImport, projectBoard, rowKey, stable } = require('../src/cloud/spark/canvasModel.cjs');
const { openOutbox } = require('../src/cloud/spark/outbox.cjs');
const { normalizeIntent } = require('../src/cloud/spark/canvasModel.cjs');
const { previewBox, zoomAt } = require('../src/canvas/interaction.cjs');
const { beginTransform } = require('../src/canvas/transform.cjs');
const { createBoard, createObject, changeBoard, exportBoard, viewport } = require('../src/domain/canvas.cjs');

const backend = 'demo-milvayo-spark';
const time = '2026-12-28T12:00:00.000Z';
const pose = { x: 32, y: 32, scale: 1 };
const note = { type: 'note', x: 0, y: 0, width: 240, height: 144, zIndex: 0, locked: false,
  groupId: '', members: [], text: 'A'.repeat(100), color: '#A5735B', payload: '' };
function scopedRow(projectId, boardId) {
  return { projectId, boardId, id: 'note', kind: 'object', canvasVersion: 1,
    revision: 1, createdAt: time, updatedAt: time, data: note };
}
function projectContext(projectId, boardId, actor) {
  const project = { id: projectId };
  const header = { id: boardId, projectId, title: 'Canvas operations benchmark 01',
    state: 'published', createdAt: time, updatedAt: time, revision: 1 };
  const records = new Map([['object-note', scopedRow(projectId, boardId)]]);
  return { project, header, records, actor, mutationId: 'move' };
}
function editorIntent(context) {
  const view = projectBoard(context.header, context.records, pose);
  return adaptEditorCommand(context, { type: 'move', ids: ['note'], dx: 8, dy: 4 },
    { ...view, complete: true, now: time });
}
function gesturePreview(context) {
  const { board } = projectBoard(context.header, context.records, pose);
  const object = board.objects[0];
  const start = beginTransform(null, board.objects, board.revision, 'move', [object.id], object.id);
  let frame;
  for (let index = 1; index <= 200; index++) {
    frame = previewBox(object, { ...start, dx: 8 * index / 200, dy: 4 * index / 200 });
  }
  assert.equal(frame.x, object.x + 8);
  assert.equal(frame.y, object.y + 4);
  assert.equal(board.objects[0].x, object.x);
  return editorIntent(context);
}
async function canvasOfflineScenarios(samples) {
  const result = [];
  const mode = 'offline-sdk-double';
  for (let index = 0; index < samples; index++) {
    const stub = offlineSdk();
    const m = meter(stub.sdk);
    const ctx = projectContext('canvas-offline', 'board', 'owner');
    const row = async (name, run) => {
      m.reset();
      const started = performance.now();
      await run();
      const seen = m.snapshot();
      assert.deepEqual(seen, blank());
      result.push({ name: 'canvas-' + name, mode, latencyMs: performance.now() - started, ...seen });
    };
    await row('gesture-preview', () => {
      assert.equal(gesturePreview(ctx).rows.length, 1);
    });
    await row('local-mode', () => {
      const board = createBoard({ id: 'local-board', projectId: 'local-project', now: time });
      const object = createObject({ id: 'test-note', boardId: board.id, now: time });
      const next = changeBoard(board, { type: 'add', objects: [object] }, time);
      assert.equal(JSON.parse(exportBoard(next)).board.objects[0].id, object.id);
    });
    await row('viewport-export-local', () => {
      const { board } = projectBoard(ctx.header, ctx.records, pose);
      const camera = viewport(zoomAt(board.viewport, 1.2, { x: 100, y: 100 }));
      assert.equal(JSON.parse(exportBoard({ ...board, viewport: camera })).board.viewport.scale, 1.2);
    });
    await row('enqueue', async () => {
      const values = new Map();
      const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
      const transport = createCanvasTransport({ db: stub.db, sdk: m.sdk,
        scope: { uid: ctx.actor, projectId: backend, assertCurrent() {} } });
      const queue = await openOutbox({ storage, uid: ctx.actor, projectId: ctx.project.id,
        codec: { namespace: 'canvas-v1', normalize: normalizeIntent }, transport });
      const intent = editorIntent(ctx);
      await queue.enqueue(intent);
      assert.deepEqual(JSON.parse([...values.values()][0])[0].intent, intent);
      assert.equal(queue.snapshot()[0].state, 'pending');
    });
    await row('header-enqueue-restart', async () => {
      const values = new Map();
      const storage = { getItem:key=>values.get(key), setItem:(key,value)=>values.set(key,value) };
      const bridge = { storage, uid:ctx.actor, projectId:ctx.project.id,
        codec:{namespace:'canvas-v1',normalize:normalizeIntent},
        transport:createCanvasTransport({db:stub.db,sdk:m.sdk,scope:{uid:ctx.actor,projectId:backend,assertCurrent(){}}}) };
      const intent = { kind:'canvas-header', projectId:ctx.project.id, boardId:'reserved', projectEpoch:0,
        boardEpoch:0, actor:ctx.actor, mutationId:'create-reserved', revision:0, action:'create', title:'Reserved' };
      await (await openOutbox(bridge)).enqueue(intent);
      assert.deepEqual((await openOutbox(bridge)).snapshot()[0],{intent,state:'pending'});
    });
    await row('invalid', () => {
      const origin = ctx.records.get('object-note');
      ctx.records.set('object-note', { ...origin, data: { ...note, locked: true } });
      assert.throws(() => editorIntent(ctx), /Unlock/);
      ctx.records.set('object-note', origin);
    });
    await row('preflight-invalid-import', () => {
      const original = exportBoard(createBoard({ id: 'local-board', projectId: 'local-project', now: time }));
      const options = { projectId: 'shared-project', boardId: 'new-board', actor: ctx.actor };
      assert.equal(planLocalImport(original, options).rows.length, 0);
      assert.throws(() => planLocalImport('{"format":"milvayo.canvas.v1","board":null}', options));
    });
    await row('dismiss-draft',async()=>{
      const original=editorIntent(ctx);
      let draft=original,pending=true,record;
      const queue=await openOutbox({storage:{getItem:()=>null,setItem:(_key,value)=>{record=JSON.parse(value);}},
        uid:ctx.actor,projectId:ctx.project.id,codec:{namespace:'canvas-v1',normalize:normalizeIntent},transport:{}});
      assert.equal(blocksCanvasDismissal({pending,draft}),true);
      const copied=JSON.stringify(draft);
      assert.deepEqual(JSON.parse(copied),original);
      assert.equal(blocksCanvasDismissal({pending:false,draft}),true);
      await queue.retainDraft([draft]);
      draft=null;
      assert.equal(blocksCanvasDismissal({pending,draft}),true);
      pending=false;
      assert.equal(blocksCanvasDismissal({pending,draft}),false);
      assert.deepEqual(record[0].intent,original);
    });
    await row('offline-undo-review',()=>{
      const intent=editorIntent(ctx);
      const current=ctx.records.get('object-note');
      const saved={...current,...planWrites(intent,[current]).writes[0].fields};
      const accepted={...ctx,mutationId:'undo',records:new Map([['object-note',saved]])};
      assert.equal(inverseCommand(accepted,intent).rows[0].desired.x,note.x);
      accepted.records.set('object-note',{...saved,revision:3});
      assert.throws(()=>inverseCommand(accepted,intent),/undo basis changed/);
    });
    await row('account-switch',async()=>{
      let uid='owner',listener,releases=0;
      const scope={uid,projectId:backend,key:'offline:'+uid,assertCurrent(){if(uid!==this.uid)throw Error('Account changed');}};
      const controller={captureVerifiedScope:()=>scope,subscribe:fn=>{listener=fn;return ()=>{listener=null;};}};
      const values=new Map();
      const storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)};
      const session=await openCanvasSync({controller,db:stub.db,sdk:m.sdk,storage,
        projectId:ctx.project.id,boardId:ctx.header.id,acquireWriter:async()=>async()=>{releases++;}});
      await session.enqueue(editorIntent(ctx));
      uid='other';
      listener({status:'verified',account:{uid}});
      assert.throws(()=>session.snapshot(),/closed/);
      await session.close();
      assert.equal(releases,1);
      assert.equal(values.size,1);
    });
    await row('stale-generation', async () => {
      const values = new Map();
      const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
      const transport = createCanvasTransport({ db: stub.db, sdk: m.sdk,
        scope: { uid: ctx.actor, projectId: backend, assertCurrent() {} } });
      const changedEpoch = 2;
      const queue = await openOutbox({ storage, uid: ctx.actor, projectId: ctx.project.id,
        codec: { namespace: 'canvas-v1', normalize: normalizeIntent },
        transport: { ...transport, stale: intent => intent.boardEpoch !== changedEpoch } });
      const intent = editorIntent(ctx);
      await queue.enqueue(intent);
      assert.equal((await queue.flushOne()).outcome, 'review');
      assert.deepEqual(queue.snapshot()[0].intent, intent);
    });
  }
  return result;
}
function nextVerified(subscribe) {
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Canvas listener did not verify the page')),15000);
    subscribe(value=>{clearTimeout(timer);resolve(value);},error=>{clearTimeout(timer);reject(error);});
  });
}
async function canvasEmulatorScenarios(env, sdk, samples) {
  const result = [];
  const mode = 'emulator';
  const uid = 'moc-canvas-owner';
  const db = env.authenticatedContext(uid, { email_verified: true }).firestore();
  const scope = { uid, projectId: backend, assertCurrent() {} };
  const pilot = createSparkPilot({ db, sdk, uid, projectId: backend });
  const paths = [];
  const m = meter(sdk, { recordWrite: ref => paths.push(ref.path) });
  const api = createCanvasTransport({ db, sdk: m.sdk, scope });
  for (let index = 0; index < samples; index++) {
    const projectId = 'moc-canvas-' + index;
    const boardId = 'board';
    const rootPath = 'sparkProjects/' + projectId;
    const boardPath = rootPath + '/canvasBoards/' + boardId;
    const context = projectContext(projectId, boardId, uid);
    const input = { projectId, boardId, projectEpoch: 0 };
    await pilot.createProject(projectId, 'Canvas benchmark');
    async function sample(name, run, expectedPaths = []) {
      paths.length = 0;
      m.reset();
      const start = performance.now();
      let value;
      try{value=await run();assert.deepEqual(paths,expectedPaths);}
      catch(error){throw new Error('Canvas cost scenario '+name+': '+error.message,{cause:error});}
      result.push({ mode, name: 'canvas-' + name, latencyMs: performance.now() - start, ...m.snapshot() });
      return value;
    }
    const headerCreate = { ...input, kind: 'canvas-header', actor: uid, boardEpoch: 0,
      revision: 0, action: 'create', mutationId: 'create-board', title: context.header.title };
    await sample('board-create', () => api.apply(headerCreate), [boardPath]);
    assert.equal((await sample('board-create-replay', () => api.apply(headerCreate, { uncertain: true }))).outcome, 'duplicate');
    const rename = { ...headerCreate, title: 'Canvas operations benchmark 02',
      mutationId: 'rename-board', revision: 1, action: 'patch' };
    await sample('board-rename', () => api.apply(rename), [boardPath]);
    assert.equal((await sample('board-header-replay', () => api.apply(rename, { uncertain: true }))).outcome, 'duplicate');
    await sample('board-header-conflict', () => assert.rejects(api.apply({ ...rename, title: 'Conflict' }), { code: 'conflict' }));
    const liveIds = ['link-a','link-b','link-c'];
    const liveBoardId = 'live-board';
    const livePath = rootPath + '/canvasBoards/' + liveBoardId;
    await api.createBoard({ ...input, boardId: liveBoardId, title: 'Live task frame', mutationId: 'create-live-board' });
    const live = { ...projectContext(projectId, liveBoardId, uid), records: new Map(), sourceEpochs: {} };
    const linkedFrame = 'linked-frame';
    async function adopt(intent) {
      for (const row of intent.rows) {
        const key = rowKey(row.kind, row.id);
        live.records.set(key, await api.readRow(projectId, liveBoardId, key));
      }
    }
    for (const id of liveIds) {
      await pilot.createTask(projectId, id, id, 'Low', 'seed-'+id);
      live.sourceEpochs['task-'+id]=0;
      const intent=planCommand({ ...live, mutationId: 'place-'+id, changes: [{ kind:'object', id, action:'create',
        desired: { ...note, type:'linked', sourceMode:'live', sourceType:'task', sourceId:id, payload:'{}' } }] });
      await api.apply(intent);
      await adopt(intent);
    }
    const patchLinked=(id,patch)=>({kind:'object', id, action:'patch',
      desired:{...live.records.get('object-'+id).data,...patch}});
    const join=planCommand({...live, mutationId:'join-linked', changes:[
      {kind:'object', id:linkedFrame, action:'create', desired:{...note,type:'frame',members:liveIds}},
      ...liveIds.map(id=>patchLinked(id,{groupId:linkedFrame})),
    ]});
    const named=intent=>intent.rows.map(row=>livePath+'/canvasRows/'+rowKey(row.kind,row.id));
    await sample('live-frame-join',()=>api.apply(join),named(join));
    await adopt(join);
    const transform=planCommand({...live, mutationId:'move-linked', changes:
      [linkedFrame,...liveIds].map(id=>patchLinked(id,{x:33}))});
    await sample('live-frame-transform',()=>api.apply(transform),named(transform));
    await adopt(transform);
    const detach=planCommand({...live, mutationId:'detach-linked', changes:[
      patchLinked(linkedFrame,{members:liveIds.slice(1)}),patchLinked(liveIds[0],{groupId:''}),
    ]});
    await sample('live-frame-detach',()=>api.apply(detach),named(detach));
    const rowPath = boardPath + '/canvasRows/object-note';
    const create = { ...input, kind: 'canvas', actor: uid, boardEpoch: 0, mutationId: 'create-note',
      rows: [{ id: 'note', kind: 'object', revision: 0, epoch: 0, action: 'create', base: null,
        desired: note, references: {} }] };
    assert.equal((await sample('object-create', () => api.apply(create), [rowPath])).outcome, 'write');
    const move = editorIntent(context);
    assert.equal((await sample('move', () => {
      const committed = gesturePreview(context);
      assert.deepEqual(committed, move);
      return api.apply(committed);
    }, [rowPath])).outcome, 'write');
    assert.equal((await sample('exact-replay', () => api.apply(move))).outcome, 'duplicate');
    await sample('overlap', () => assert.rejects(api.apply({ ...move, mutationId: 'another' }), { code: 'conflict' }));
    function patch(name, from, revision, next) {
      const intent = { ...move, mutationId: name,
        rows: [{ ...move.rows[0], revision, base: from, desired: next }] };
      return sample(name, () => api.apply(intent), [rowPath]);
    }
    const moved = move.rows[0].desired;
    const sized = { ...moved, width: 300, height: 200 };
    assert.equal((await patch('resize', moved, 2, sized)).outcome, 'write');
    const multi = { ...sized, text: 'Changed note', color: '#4D6671', x: 15 };
    assert.equal((await patch('multi-field', sized, 3, multi)).outcome, 'write');
    assert.equal((await patch('lock', multi, 4, { ...multi, locked: true })).outcome, 'write');
    const drawData = { ...note, type: 'draw', payload: stable({ strokeWidth: 2,
      points: Array.from({ length: 10 }, (_, i) => ({ x: i, y: i })) }) };
    await sample('draw', () => api.apply({ ...create, mutationId: 'draw', rows: [{ ...create.rows[0],
      id: 'stroke', desired: drawData }] }), [boardPath + '/canvasRows/object-stroke']);
    const graph = { ...note, type: 'diagram', payload: stable({
      diagramType: 'tree', direction: 'down', nodes: [
        { id: 'w0', parent: null, name: 'Root', hours: 0 },
        ...Array.from({ length: 4 }, (_, i) => ({ id: 'w' + (i + 1), parent: 'w0', name: 'Node ' + i, hours: 0 })),
      ],
    }) };
    await sample('diagram', () => api.apply({ ...create, mutationId: 'diagram', rows: [{ ...create.rows[0],
      id: 'tree', desired: graph }] }), [boardPath + '/canvasRows/object-tree']);
    const edge = { from: 'note', to: 'tree', style: 'curve', arrow: true, label: 'Bound', color: '' };
    const connector = { id: 'edge', kind: 'connector', revision: 0, epoch: 0, action: 'create',
      desired: edge, base: null, references: { 'object-note': 0, 'object-tree': 0 } };
    const edgePath = boardPath + '/canvasRows/connector-edge';
    await sample('connector-create', () => api.apply({ ...create, mutationId: 'connector', rows: [connector] }), [edgePath]);
    await sample('connector-edit', () => api.apply({ ...create, mutationId: 'connector-edit', rows: [
      { ...connector, revision: 1, action: 'patch', base: edge, desired: { ...edge, style: 'elbow' } },
    ] }), [edgePath]);
    const edited = { ...edge, style: 'elbow' };
    await sample('connector-archive', () => api.apply({ ...create, mutationId: 'connector-archive', rows: [
      { ...connector, revision: 2, action: 'archive', base: edited, desired: edited },
    ] }), [edgePath]);
    await sample('connector-restore', () => api.apply({ ...create, mutationId: 'connector-restore', rows: [
      { ...connector, revision: 3, epoch: 1, action: 'restore', base: edited, desired: edited },
    ] }), [edgePath]);
    await sample('direct-open', async () => {
      const root = await api.openProject(projectId);
      const header = await api.openBoard(projectId, boardId);
      assert.equal(root.id, projectId);
      assert.equal(header.id, boardId);
    });
    await sample('board-lifecycle-confirm', async () => {
      const header = await api.openBoard(projectId, boardId);
      assert.equal(header.revision, 2);
    });
    await patch('unlock', { ...multi, locked: true }, 5, multi);
    const target = { ...create.rows[0], id: 'tree', revision: 1, base: graph, desired: graph, action: 'archive' };
    await sample('object-archive', () => api.apply({ ...create, mutationId: 'archive-tree', rows: [target] }),
      [boardPath + '/canvasRows/object-tree']);
    await sample('object-restore', () => api.apply({ ...create, mutationId: 'restore-tree', rows: [
      { ...target, action: 'restore', revision: 2, epoch: 1 },
    ] }), [boardPath + '/canvasRows/object-tree']);
    const threadData = { objectId: '', x: 0, y: 10, resolved: false };
    const thread = { kind: 'thread', id: 'thread', revision: 0, epoch: 0, action: 'create', base: null,
      desired: threadData, references: { 'message-first': 0 } };
    const message = { kind: 'message', id: 'first', revision: 0, epoch: 0, action: 'create', base: null,
      desired: { authorUid: uid, threadId: 'thread', text: 'Comment '.repeat(12) }, references: { 'thread-thread': 0 } };
    const threadPath = boardPath + '/canvasRows/thread-thread';
    const threadCommand = (name, rows) => api.apply({ ...create, mutationId: name, rows });
    await sample('thread-create', () => threadCommand('thread-create', [thread,message]),
      [threadPath,boardPath + '/canvasRows/message-first']);
    await sample('thread-reply', () => threadCommand('thread-reply', [{ ...message,id:'reply' }]),
      [boardPath + '/canvasRows/message-reply']);
    const resolved = { ...threadData, resolved: true };
    const updateThread = { ...thread, references: {}, action: 'patch', revision: 1, base: threadData, desired: resolved };
    await sample('thread-resolve', () => threadCommand('thread-resolve',[updateThread]), [threadPath]);
    await sample('thread-reopen', () => threadCommand('thread-reopen',[
      { ...updateThread,revision:2,base:resolved,desired:threadData },
    ]), [threadPath]);
    await sample('thread-archive', () => threadCommand('thread-archive',[
      { ...updateThread,revision:3,action:'archive',base:threadData,desired:threadData },
    ]), [threadPath]);
    await sample('thread-restore', () => threadCommand('thread-restore',[
      { ...updateThread,revision:4,epoch:1,action:'restore',base:threadData,desired:threadData },
    ]), [threadPath]);
    await sample('ack-offpage', async () => {
      const confirmed=await api.readRow(projectId,boardId,'object-note');
      assert.equal(confirmed.revision,6);
    });
    const reviewer=await openCanvasSync({controller:{captureVerifiedScope:()=>({...scope,key:'moc-review:'+uid}),subscribe:()=>()=>{}},
      db,sdk:m.sdk,storage:{getItem:async()=>null,setItem:async()=>{}},projectId,boardId,acquireWriter:async()=>async()=>{}});
    try{
      await reviewer.refresh();
      const draft={...move,mutationId:'review-match',rows:[{...move.rows[0],desired:multi}]};
      await reviewer.retainDraft(draft);
      await sample('review-match',async()=>{
        assert.equal((await reviewer.previewReview(draft.mutationId)).matches,true);
        await reviewer.acceptReviewMatch(draft.mutationId);
        assert.deepEqual(reviewer.snapshot().awaiting,['object-note']);
      });
    }finally{await reviewer.close();}
    await pilot.createTask(projectId,'task','Canvas source','Low','create-task');
    const linkData={...note,type:'linked',sourceType:'task',sourceMode:'live',sourceId:'task',payload:'{}'};
    await sample('source-link',()=>api.apply({...create,mutationId:'source-link',rows:[
      {...create.rows[0],id:'link',desired:linkData,references:{'task-task':0}},
    ]}),[boardPath+'/canvasRows/object-link']);
    const rootNote=await api.readRow(projectId,boardId,'object-note');
    const undoable={...move,mutationId:'undo-basis',rows:[{...move.rows[0],revision:rootNote.revision,
      base:rootNote.data,desired:{...rootNote.data,x:rootNote.data.x+1}}]};
    await api.apply(undoable);
    const applied=await api.readRow(projectId,boardId,'object-note');
    const undo=inverseCommand({...context,mutationId:'undo',records:new Map([['object-note',applied]])},undoable);
    await sample('undo-single',()=>api.apply(undo),[rowPath]);
    const baseObjects=[];
    for(let i=0;i<4;i++){
      const id='group-child-'+i;
      await api.apply({...create,mutationId:'create-'+id,rows:[{...create.rows[0],id}]});
      baseObjects.push({id,kind:'object',revision:1,epoch:0,base:note,desired:{...note,x:10},action:'patch',references:{}});
    }
    const pathsFor=rows=>rows.map(item=>boardPath+'/canvasRows/'+rowKey(item.kind,item.id));
    async function groupSample(name,rows,write=true) {
      return sample(name,()=>api.apply({...create,mutationId:name,rows}),write?pathsFor(rows):[]);
    }
    await groupSample('multi-select-4',baseObjects);
    const frameId='frame';
    const frameData={...note,type:'frame',members:baseObjects.slice(0,3).map(item=>item.id)};
    const frame={...create.rows[0],id:frameId,desired:frameData};
    const children=baseObjects.slice(0,3).map(item=>({
      ...item,revision:2,base:item.desired,desired:{...item.desired,groupId:frameId},
      references:{'object-frame':0},
    }));
    const grouped=[frame,...children];
    await groupSample('group-create-3',grouped);
    await sample('group-conflict',()=>assert.rejects(api.apply({...create,mutationId:'group-stale',rows:grouped}),{code:'conflict'}));
    assert.equal((await sample('group-replay',()=>api.apply({...create,mutationId:'group-create-3',rows:grouped}))).outcome,'duplicate');
    const translated=grouped.map(item=>({...item,revision:item.revision+1,action:'patch',
      base:item.desired,desired:{...item.desired,y:16}}));
    await groupSample('group-transform-3',translated);
    const resized=translated.map(item=>({...item,revision:item.revision+1,base:item.desired,
      desired:{...item.desired,width:item.desired.width+12,height:item.desired.height+6}}));
    await groupSample('group-resize-3',resized);
    const detached=resized[3];
    const frameAfter=resized[0];
    const detachFrame={...frameAfter,revision:frameAfter.revision+1,base:frameAfter.desired,
      desired:{...frameAfter.desired,members:frameAfter.desired.members.slice(0,2)}};
    await groupSample('group-detach',[detachFrame,{...detached,revision:detached.revision+1,base:detached.desired,
      desired:{...detached.desired,groupId:''},references:{'object-frame':0}}]);
    // Re-attach before measuring archival of the full three-member frame.
    await api.apply({...create,mutationId:'reattach',rows:[
      {...detachFrame,revision:detachFrame.revision+1,base:detachFrame.desired,desired:frameAfter.desired},
      {...detached,revision:detached.revision+2,base:{...detached.desired,groupId:''}},
    ]});
    await groupSample('group-archive-frame',[
      {...frameAfter,revision:frameAfter.revision+3,action:'archive',base:frameAfter.desired,desired:{...frameAfter.desired,members:[]}},
      ...resized.slice(1).map((item,i)=>({...item,revision:item.revision+(i===2?3:1),base:item.desired,
        desired:{...item.desired,groupId:''},references:{'object-frame':0}})),
    ]);
    const changes=event=>event.docs.some(doc=>doc.id==='object-note'&&doc.data().data.x===12);
    let stop;
    try {
      const old=await api.readRow(projectId,boardId,'object-note');
      const unmetered=createCanvasTransport({db,sdk,scope});
      let notify;
      await nextVerified((resolve,reject)=>{
        notify=resolve;
        stop=api.watchPage(projectId,boardId,undefined,value=>notify(value),reject);
      });
      await sample('ack-confirmed',async()=>{
        const verified=nextVerified((resolve)=>{notify=snapshot=>{if(changes(snapshot))resolve(snapshot);};});
        await unmetered.apply({...move,mutationId:'ack',rows:[{...move.rows[0],revision:old.revision,
          base:old.data,desired:{...old.data,x:12}}]});
        await verified;
      });
    }finally{stop?.();}
    const freshSession=await openCanvasSync({controller:{captureVerifiedScope:()=>({...scope,key:'moc:'+uid}),subscribe:()=>()=>{}},
      db,sdk:m.sdk,storage:{getItem:async()=>null,setItem:async()=>{}},projectId,boardId,acquireWriter:async()=>async()=>{}});
    try{
      await freshSession.refresh();
      await nextVerified((resolve,reject)=>freshSession.watchPage(undefined,resolve,reject));
      await sample('reconnect',async()=>{
        await sdk.disableNetwork(db);
        try{await sdk.enableNetwork(db);}catch(error){await sdk.enableNetwork(db);throw error;}
        const refreshed=await freshSession.refresh();
        assert.equal(refreshed.header.id,boardId);
      });
    }finally{await freshSession.close();}
    const versioned = { ...input, mutationId:'archive-board',revision:2,epoch:0,action:'archive' };
    await api.editBoard(versioned);
    const stale = { ...create,mutationId:'stale',rows:[{...create.rows[0],id:'stale'}] };
    await sample('stale-generation-denial', () => assert.rejects(api.apply(stale), {code:'permission-denied'}),
      [boardPath+'/canvasRows/object-stale']);

  }
  for (const size of [20,100,1000]) {
    const count = size === 1000 ? 1 : samples;
    for (let index = 0; index < count; index++) {
      const projectId = 'moc-canvas-export-' + size + '-' + index;
      const boardId = 'board';
      const boardPath = 'sparkProjects/' + projectId + '/canvasBoards/' + boardId;
      const input = { projectId, boardId, projectEpoch: 0 };
      await pilot.createProject(projectId,'Export benchmark');
      await api.createBoard({ ...input,title:'Verified export benchmark',mutationId:'board' });
      await env.withSecurityRulesDisabled(async context => {
        const admin = context.firestore();
        for (let start = 0; start < size; start += 250) {
          const batch = sdk.writeBatch(admin);
          for (let i = start; i < Math.min(start+250,size);i++) {
            const id='n'+String(i).padStart(4,'0');
            const stamp=sdk.Timestamp.fromMillis(1798452000000);
            batch.set(sdk.doc(admin,boardPath+'/canvasRows/object-'+id),
              { ...scopedRow(projectId,boardId),id,creatorUid:uid,createdAt:stamp,updatedAt:stamp,
                projectEpoch:0,boardEpoch:0,lastMutation:{id:'seed-'+id,action:'create',actor:uid,
                  baseRevision:0,projectEpoch:0,boardEpoch:0,rowEpoch:0,references:{}} });
          }
          await batch.commit();
        }
      });
      paths.length=0;
      m.reset();
      const start=performance.now();
      const archive=await api.exportBoard(projectId,boardId);
      assert.equal(JSON.parse(archive).payload.rows.length,size);
      assert.deepEqual(paths,[]);
      result.push({mode,name:'canvas-verified-export-'+size,latencyMs:performance.now()-start,...m.snapshot()});
      if(size===20){
        const unmetered=createCanvasTransport({db,sdk,scope});
        const old=await unmetered.readRow(projectId,boardId,'object-n0000');
        const change={...input,kind:'canvas',actor:uid,boardEpoch:0,mutationId:'concurrent-export',rows:[
          {id:old.id,kind:'object',action:'patch',revision:old.revision,epoch:0,base:old.data,
            desired:{...old.data,x:1},references:{}},
        ]};
        let query=0;
        const conflict=createCanvasTransport({db,scope,sdk:{...m.sdk,async getDocsFromServer(request){
          if(++query===2)await unmetered.apply(change);
          return m.sdk.getDocsFromServer(request);
        }}});
        m.reset();
        paths.length=0;
        const started=performance.now();
        await assert.rejects(conflict.exportBoard(projectId,boardId),{code:'conflict'});
        assert.deepEqual(paths,[]);
        result.push({mode,name:'canvas-export-conflict-20',latencyMs:performance.now()-started,...m.snapshot()});
      }
      if(size===1000){
        const session=await openCanvasSync({controller:{captureVerifiedScope:()=>({...scope,key:'moc:'+uid}),subscribe:()=>()=>{}},
          db,sdk:m.sdk,storage:{getItem:async()=>null,setItem:async()=>{}},projectId,boardId,acquireWriter:async()=>async()=>{}});
        try{
          await session.refresh();
          let started;
          for(let repeat=0;repeat<samples;repeat++){
            const first=await nextVerified((resolve,reject)=>session.watchPage(undefined,resolve,reject));
            m.reset();
            started=performance.now();
            const second=await nextVerified((resolve,reject)=>session.watchPage(first.cursor,resolve,reject));
            assert.equal(second.rows.length,200);
            result.push({mode,name:'canvas-page-switch',latencyMs:performance.now()-started,...m.snapshot()});
          }
          m.reset();
          started=performance.now();
          let cursor,loaded;
          do{
            loaded=await nextVerified((resolve,reject)=>session.watchPage(cursor,resolve,reject));
            cursor=loaded.cursor;
          }while(cursor);
          assert.equal(loaded.rows.length,1000);
          assert.equal(loaded.complete,true);
          result.push({mode,name:'canvas-page-1000',latencyMs:performance.now()-started,...m.snapshot()});
        }finally{await session.close();}
        const old=await api.readRow(projectId,boardId,'object-n0000');
        let layer={...input,kind:'canvas',actor:uid,boardEpoch:0,mutationId:'layer',rows:[
          {id:old.id,kind:'object',action:'patch',revision:old.revision,epoch:0,base:old.data,
           desired:{...old.data,zIndex:1000},references:{}},
        ]};
        let started;
        for(let repeat=0;repeat<samples;repeat++){
          paths.length=0;
          m.reset();
          started=performance.now();
          await api.apply(layer);
          assert.deepEqual(paths,[boardPath+'/canvasRows/object-n0000']);
          result.push({mode,name:'canvas-layer',latencyMs:performance.now()-started,...m.snapshot()});
          const prior=layer.rows[0];
          layer={...layer,mutationId:'layer-'+repeat,rows:[{...prior,revision:prior.revision+1,base:prior.desired,
            desired:{...prior.desired,zIndex:prior.desired.zIndex+1}}]};
        }
        for(let repeat=0;repeat<samples;repeat++){
          for (const action of ['archive','restore']) {
            paths.length=0;
            m.reset();
            started=performance.now();
            const restoring=action==='restore',epoch=repeat*2+Number(restoring);
            const ack=await api.apply({...input,kind:'canvas-header',actor:uid,action,boardEpoch:epoch,
             revision:epoch+1,mutationId:action+'-'+repeat,title:null});
            assert.equal(ack.outcome,'write');
            assert.deepEqual(paths,[boardPath]);
            result.push({mode,name:'canvas-board-'+action+'-1000',latencyMs:performance.now()-started,...m.snapshot()});
          }
        }
        await env.withSecurityRulesDisabled(async context=>{
          const admin=context.firestore();
          for(let start=0;start<1000;start+=250){
            const batch=sdk.writeBatch(admin);
            for(let i=start;i<start+250;i++){
              const kind=i%2===0?'connector':'thread',id='link'+i;
              const stamp=sdk.Timestamp.fromMillis(1798452000000);
              const data=kind==='connector'?{from:'n0000',to:'n0001',label:'Retained',style:'curve',arrow:true,color:''}:
                {objectId:'n0000',x:0,y:0,resolved:false};
              batch.set(sdk.doc(admin,boardPath+'/canvasRows/'+kind+'-'+id),
                {...scopedRow(projectId,boardId),id,kind,data,creatorUid:uid,createdAt:stamp,updatedAt:stamp,
                  ...(kind==='thread'?{resolvedAt:null}:{}),projectEpoch:0,boardEpoch:0,
                  lastMutation:{id:'seed-'+id,action:'create',actor:uid,baseRevision:0,projectEpoch:0,boardEpoch:0,rowEpoch:0,references:{}}});
            }
            await batch.commit();
          }
        });
        paths.length=0;
        m.reset();
        started=performance.now();
        await api.apply({...layer,boardEpoch:samples*2,mutationId:'archive-object',rows:[{
          ...layer.rows[0],action:'archive',desired:layer.rows[0].base,
        }]});
        assert.deepEqual(paths,[boardPath+'/canvasRows/object-n0000']);
        result.push({mode,name:'canvas-object-archive-1000-links',latencyMs:performance.now()-started,...m.snapshot()});

      }
    }
  }
  function importFixture(size, grouped) {
    const blank = createBoard({id:'source',projectId:'local',now:time});
    const objects = Array.from({length:size},(_,i)=>createObject({
      id:'o'+i,boardId:blank.id,now:time,type:grouped&&i===0?'frame':'note',
      groupId:grouped&&i>0?'o0':'',x:i*5,text:'A'.repeat(100),
    }));
    return exportBoard(changeBoard(blank,{type:'add',objects},time));
  }
  for(const [size,suffix] of [[12,'12'],[4,'group-4'],[100,'100'],[1000,'1000']]){
    const repeats=size===1000?1:samples;
    for(let index=0;index<repeats;index++){
      const projectId='moc-canvas-import-'+suffix+'-'+index,boardId='board';
      const boardPath='sparkProjects/'+projectId+'/canvasBoards/'+boardId;
      const plan=planLocalImport(importFixture(size,size===4),{projectId,boardId,actor:uid});
      await pilot.createProject(projectId,'Canvas import benchmark');
      paths.length=0;
      m.reset();
      const started=performance.now();
      await api.beginImport(plan,0,'reserve');
      for(const chunk of plan.chunks)assert.equal((await api.appendImport(plan,chunk,'chunk-'+chunk[0].importOrdinal)).outcome,'write');
      // Build the expected checkpoint without rereading the header. The
      // transaction independently verifies the state before publishing.
      const manifest={count:size,next:size,checksum:plan.checksum};
      const checkpoint={id:boardId,projectId,creatorUid:uid,state:'staging',revision:1+plan.chunks.length,manifest};
      assert.equal((await api.finishImport(plan,checkpoint,'finish')).outcome,'write');
      assert.equal(paths.filter(path=>path===boardPath).length,plan.chunks.length+2);
      assert.equal(paths.filter(path=>path.startsWith(boardPath+'/canvasRows/')).length,size);
      assert.equal(paths.length,size+plan.chunks.length+2);
      result.push({mode,name:'canvas-import-'+suffix,latencyMs:performance.now()-started,...m.snapshot()});
      if(size===12){
        m.reset();
        const start=performance.now();
        assert.equal((await api.finishImport(plan,{...checkpoint,state:'published'},'finish')).outcome,'duplicate');
        result.push({mode,name:'canvas-finalize-replay',latencyMs:performance.now()-start,...m.snapshot()});
      }
    }
  }
  for(let index=0;index<samples;index++){
    const projectId='moc-canvas-recovery-'+index,boardId='board';
    const plan=planLocalImport(importFixture(12,false),{projectId,boardId,actor:uid});
    await pilot.createProject(projectId,'Canvas recovery benchmark');
    await api.beginImport(plan,0,'reserve');
    const first=plan.chunks[0];
    await api.appendImport(plan,first,'first');
    paths.length=0;
    m.reset();
    let start=performance.now();
    assert.equal((await api.appendImport(plan,first,'first')).outcome,'duplicate');
    assert.deepEqual(paths,[]);
    result.push({mode,name:'canvas-chunk-replay-3',latencyMs:performance.now()-start,...m.snapshot()});
    for(const chunk of plan.chunks.slice(1))await api.appendImport(plan,chunk,'chunk-'+chunk[0].importOrdinal);
    paths.length=0;
    m.reset();
    start=performance.now();
    const root=await api.openProject(projectId);
    const header=await api.openBoard(projectId,boardId);
    assert.equal(root.id,projectId);
    assert.equal(await api.verifyImport(plan,header),12);
    assert.deepEqual(paths,[]);
    result.push({mode,name:'canvas-resume-12',latencyMs:performance.now()-start,...m.snapshot()});
    const cancelId='cancel-board';
    const cancelled=planLocalImport(importFixture(3,false),{projectId,boardId:cancelId,actor:uid});
    await api.beginImport(cancelled,0,'reserve');
    await api.appendImport(cancelled,cancelled.chunks[0],'first');
    paths.length=0;
    m.reset();
    start=performance.now();
    await api.cancelImport(projectId,cancelId,'cancel','cancel');
    const tail=await api.cleanupPage(projectId,cancelId);
    assert.equal(tail.size,3);
    await api.cancelImport(projectId,cancelId,'cleanup','cleanup',tail.docs.map(doc=>doc.id).reverse());
    await api.cancelImport(projectId,cancelId,'cancelled','cancelled');
    assert.equal(paths.filter(path=>path.endsWith('/canvasBoards/'+cancelId)).length,3);
    result.push({mode,name:'canvas-source-free-cancel-3',latencyMs:performance.now()-start,...m.snapshot()});
    m.reset();
    start=performance.now();
    assert.equal((await api.cancelImport(projectId,cancelId,'cancel','cancel')).outcome,'duplicate');
    result.push({mode,name:'canvas-cancel-replay',latencyMs:performance.now()-start,...m.snapshot()});
  }
  return result;
}
module.exports = { canvasOfflineScenarios, canvasEmulatorScenarios };
