// /tests/cloud/spark-canvas-model.test.cjs
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateData, rowKey, stable, validateWorkingSet } = require('../../src/cloud/spark/canvasModel.cjs');

const note = { type: 'note', x: -12.25, y: 10, width: 240, height: 144, zIndex: -2,
  locked: false, groupId: '', members: [], text: 'Review 🗂️\nTomorrow', color: '#B87752', payload: '' };
const root = { id: 'w0', parent: null, name: 'Root', hours: 0 };
const leaf = { id: 'w1', parent: 'w0', name: 'Leaf', hours: 0 };
const diagram = nodes => ({ ...note, type: 'diagram',
  payload: stable({ diagramType: 'fishbone', direction: 'down', nodes }) });

test('shared Canvas canonical object data accepts all eight local kinds', () => {
  for (const data of [
    ...['note', 'text', 'shape', 'card', 'frame'].map(type => ({ ...note, type })),
    diagram([root, leaf]),
    { ...note, type: 'draw', payload: stable({ points: [{ x: 1.25, y: 2 }], strokeWidth: 2 }) },
    { ...note, type: 'linked', sourceType: 'task', sourceMode: 'live', sourceId: 'task-1', payload: '{}' },
  ]) assert.deepEqual(validateData('object', JSON.parse(JSON.stringify(data))), data);
});

test('shared Canvas rejects malformed, lossy or oversized canonical fields', () => {
  for (const patch of [
    { x: Infinity }, { y: NaN }, { width: 39 }, { zIndex: 0.25 }, { color: 'red' },
    { text: '\uD800' }, { text: '\u0000' }, { members: ['child'] }, { groupId: '__proto__' },
    { viewport: {} }, { payload: '{}' }, { text: 'a'.repeat(12001) },
  ]) assert.throws(() => validateData('object', { ...note, ...patch }));
  assert.throws(() => validateData('object', diagram([leaf])));
  assert.throws(() => validateData('object', diagram([root, { ...leaf, parent: leaf.id }])));
  assert.throws(() => validateData('object', { ...note, type: 'draw', payload: '{' }));
  assert.throws(() => validateData('object', { ...note, type: 'linked', sourceType: 'risk',
    sourceMode: 'live', sourceId: 'register', payload: '{}' }));
});

test('shared Canvas accepts live governance rows but excludes synthetic source entries', () => {
  for (const sourceType of ['risk', 'wbs', 'sprint', 'document']) {
    const data = { ...note, type: 'linked', sourceType, sourceMode: 'live', sourceId: 'record', payload: '{}' };
    assert.deepEqual(validateData('object', data), data);
  }
  assert.throws(() => validateData('object', { ...note, type: 'linked', sourceType: 'wbs',
    sourceMode: 'live', sourceId: 'w0', payload: '{}' }));
});

test('shared Canvas checks typed references and refuses duplicate or cross-board rows', () => {
  const row = { kind: 'object', id: 'note', projectId: 'project', boardId: 'board', canvasVersion: 1, data: note };
  assert.equal(validateWorkingSet([row], 'project', 'board').get('object-note'), row);
  assert.throws(() => validateWorkingSet([row, row], 'project', 'board'));
  assert.throws(() => validateWorkingSet([row], 'project', 'different'));
  assert.throws(() => rowKey('message', 'a'.repeat(128)));
  assert.throws(() => validateData('connector', { from: 'a', to: 'a', label: '', style: 'curve', arrow: true, color: '' }));
});

const { projectBoard, planCommand, planWrites } = require('../../src/cloud/spark/canvasModel.cjs');
const stamp = '2026-12-28T10:00:00.000Z';
const header = { id: 'board', projectId: 'project', state: 'published', revision: 1,
  title: 'Board', createdAt: stamp, updatedAt: stamp };
const makeNote = (id, data = note) => ({ id, kind: 'object', projectId: 'project', boardId: 'board',
  canvasVersion: 1, revision: 1, data, createdAt: stamp, updatedAt: stamp });
const command = (records, changes) => planCommand({ project: { id: 'project' }, header, records,
  changes, actor: 'owner', mutationId: 'op-1' });

test('shared Canvas move plans only the object write and preserves derived edges', () => {
  const first = makeNote('a');
  const second = makeNote('b');
  const edge = { kind: 'connector', id: 'edge', projectId: 'project', boardId: 'board', canvasVersion: 1, data: { from: 'a', to: 'b',
    label: '', style: 'curve', arrow: true, color: '' } };
  const rows = new Map([['object-b', second], ['connector-edge', edge], ['object-a', first]]);
  const { board } = projectBoard(header, rows, { x: 0, y: 0, scale: 1 });
  assert.deepEqual(board.objects.map(row => row.id), ['a', 'b']);
  assert.equal(board.connectors.length, 1);
  const intent = command(rows, [{ id: 'a', kind: 'object', action: 'patch', desired: { ...note, x: 25 } }]);
  const firstResult = planWrites(intent, [first]);
  assert.equal(firstResult.writes.length, 1);
  assert.equal(firstResult.writes[0].fields.data.x, 25);
  assert.equal(planWrites(intent, [{ ...first, ...firstResult.writes[0].fields }]).outcome, 'duplicate');
  assert.throws(() => planWrites(intent, [{ ...first, revision: 3 }]), { code: 'conflict' });
});

test('shared Canvas rejects partial replay of a multi-target command', () => {
  const rows = ['a', 'b'].map(id => makeNote(id));
  const intent = command(new Map(rows.map(row => ['object-' + row.id, row])), rows.map(row => ({
    id: row.id, kind: 'object', action: 'patch', desired: { ...note, x: 25 },
  })));
  const written = planWrites(intent, rows).writes;
  assert.throws(() => planWrites(intent, [{ ...rows[0], ...written[0].fields }, rows[1]]), { code: 'conflict' });
});

test('shared Canvas injected transport reads and writes only named content rows', async () => {
  const { createCanvasTransport } = require('../../src/cloud/spark/canvasTransport.cjs');
  const row = makeNote('a');
  const touched = [];
  const path = 'sparkProjects/project/canvasBoards/board/canvasRows/object-a';
  let current = row;
  const sdk = {
    doc: (_db, ...segments) => segments.join('/'),
    serverTimestamp: () => stamp,
    runTransaction: (_db, run) => run({
      get: async ref => {
        touched.push(['read', ref]);
        return { data: () => current };
      },
      update(ref, fields) {
        touched.push(['write', ref]);
        current = { ...current, ...fields };
      },
    }),
  };
  const projectId = 'demo-milvayo-spark';
  const transport = createCanvasTransport({ db: { app: { options: { projectId } } }, sdk,
    scope: { uid: 'owner', projectId, assertCurrent() {} } });
  const intent = command(new Map([['object-a', row]]), [{ id: 'a', kind: 'object',
    action: 'patch', desired: { ...note, x: 25 } }]);
  assert.equal((await transport.apply(intent)).outcome, 'write');
  assert.deepEqual(touched.splice(0), [['read', path], ['write', path]]);
  assert.equal((await transport.apply(intent)).outcome, 'duplicate');
  assert.deepEqual(touched, [['read', path]]);
});

test('shared Canvas backup retains precise lifecycle timestamps and rejects altered records', () => {
  const { encodeBackup, verifyBackup } = require('../../src/cloud/spark/canvasModel.cjs');
  const at = { seconds: 1798452000, nanoseconds: 123456789 };
  const timestamped = { createdAt: at, updatedAt: at, creatorUid: 'owner', projectEpoch: 0, boardEpoch: 0 };
  const receipt = { actor: 'owner', projectEpoch: 0, boardEpoch: 0, rowEpoch: 0, references: {} };
  const a = { ...makeNote('a'), ...timestamped, revision: 2,
    lastMutation: { ...receipt, id: 'archive-a', action: 'archive', baseRevision: 1 },
    lifecycle: { state: 'tombstoned', epoch: 1, operationId: 'archive-a', actorUid: 'owner', revision: 2, changedAt: at } };
  const b = { ...makeNote('b'), ...timestamped, lastMutation: { ...receipt, id: 'create-b', action: 'create', baseRevision: 0 } };
  const board = { ...header, canvasVersion: 1, createdAt: at, updatedAt: at };
  const original = encodeBackup(board, [b, a]);
  const verified = verifyBackup(original);
  assert.deepEqual(verified.rows, [a, b]);
  const altered = JSON.parse(original);
  altered.payload.rows[0].data.text = 'Altered';
  assert.throws(() => verifyBackup(JSON.stringify(altered)), /checksum/);
});

test('local Canvas import assigns deterministic new IDs and preserves the original archive', () => {
  const canvas = require('../../src/domain/canvas.cjs');
  const { planLocalImport } = require('../../src/cloud/spark/canvasModel.cjs');
  const local = canvas.createBoard({ id: 'local-board', projectId: 'local-project', now: stamp });
  const withNote = canvas.changeBoard(local, { type: 'add', objects: [
    canvas.createObject({ boardId: local.id, id: 'note', text: 'Original', now: stamp }),
  ] }, stamp);
  const archive = canvas.exportBoard(withNote);
  const scope = { projectId: 'shared-project', boardId: 'shared-board', actor: 'owner' };
  const imported = planLocalImport(archive, scope);
  assert.deepEqual(planLocalImport(archive, scope), imported);
  assert.notEqual(imported.rows[0].id, 'note');
  assert.equal(imported.rows[0].data.text, 'Original');
  assert.equal(JSON.parse(archive).board.objects[0].id, 'note');
});

test('Canvas import persists the exact archive before reservation and recovers by scoped board ID', async () => {
  const { openCanvasStage } = require('../../src/cloud/spark/canvasStage.cjs');
  const canvas = require('../../src/domain/canvas.cjs');
  const archive = canvas.exportBoard(canvas.createBoard({ id: 'local', projectId: 'private', now: stamp }));
  const files = new Map();
  let reservations = 0;
  const options = {
    scope: { uid: 'owner', key: 'demo:owner', assertCurrent() {} },
    projectId: 'shared', boardId: 'attempt',
    storage: { getItem: key => files.get(key), setItem: (key, value) => files.set(key, value) },
    acquireWriter: async () => async () => {},
    transport: {
      beginImport(plan) {
        assert.equal(JSON.parse([...files.values()][0]).checksum, plan.checksum);
        reservations++;
      },
    },
  };
  const first = await openCanvasStage({ ...options, archive });
  await assert.rejects(openCanvasStage(options), /already open/);
  await first.close();
  const reopened = await openCanvasStage(options);
  await reopened.reserve();
  assert.equal(reservations, 1);
  await reopened.close();
  await assert.rejects(openCanvasStage({ ...options, archive: archive + '\n' }), /original Canvas import archive/);
  assert.equal(JSON.parse([...files.values()][0]).archive, archive);
});

test('Canvas writer lease drains an in-flight local save before account release', async () => {
  const { openCanvasSync } = require('../../src/cloud/spark/canvasSync.cjs');
  const projectId = 'demo-milvayo-spark';
  let uid = 'owner', accountChanged, resolveSave, saveEntered, releases = 0;
  const starting = new Promise(resolve => { saveEntered = resolve; });
  const blocked = new Promise(resolve => { resolveSave = resolve; });
  const controller = {
    captureVerifiedScope: () => ({
      uid, projectId, key: projectId + ':' + uid,
      assertCurrent() { if (this.uid !== uid) throw Error('Account changed'); },
    }),
    subscribe(fn) { accountChanged = fn; return () => { accountChanged = undefined; }; },
  };
  const files = new Map();
  const options = {
    controller, db: { app: { options: { projectId } } }, sdk: {},
    storage: { getItem: key => files.get(key), async setItem(key, value) {
      saveEntered();
      await blocked;
      files.set(key, value);
    } },
    projectId: 'project', boardId: 'board',
    acquireWriter: async () => async () => { releases++; },
  };
  const session = await openCanvasSync(options);
  const first = makeNote('a');
  const queued = command(new Map([['object-a', first]]), [
    { id: 'a', kind: 'object', action: 'patch', desired: { ...note, x: 20 } },
  ]);
  const pending = session.enqueue(queued);
  await starting;
  uid = 'next';
  accountChanged({ status: 'verified', account: { uid } });
  const closing = session.close();
  assert.equal(releases, 0);
  assert.throws(() => session.snapshot(), /closed/);
  resolveSave();
  await pending;
  await closing;
  assert.equal(releases, 1);
  assert.deepEqual(JSON.parse([...files.values()][0])[0].intent, queued);
  const nextSession = await openCanvasSync(options);
  assert.deepEqual(nextSession.snapshot().journal, []);
  await nextSession.close();
});

test('verified shared diagram snapshots retain direction and source scope',()=>{
 const { adaptEditorCommand }=require('../../src/cloud/spark/canvasModel.cjs');
 const linked={...note,type:'linked',sourceType:'wbs',sourceMode:'snapshot',sourceId:'w0',
  payload:stable({kind:'diagram',title:'Delivery map',lines:[],nodes:[root,leaf],view:'fishbone',direction:'right',
   originProjectId:'old-project',capturedAt:stamp,layout:{view:'fishbone',direction:'right',scopeType:'phase',scopeId:'p1'}})};
 const record=makeNote('diagram',linked);
 const context={project:{id:'project'},header,records:new Map([['object-diagram',record]]),
  actor:'owner',mutationId:'move-snapshot'};
 const projected=projectBoard(header,context.records,{x:0,y:0,scale:1});
 const object=projected.board.objects[0];
 assert.equal(object.sourceLink.view,'fishbone');
 assert.equal(object.sourceLink.direction,'right');
 assert.equal(object.sourceLink.scopeId,'p1');
 const command=adaptEditorCommand(context,{type:'move',ids:['diagram'],dx:5,dy:5},
  {...projected,complete:true,now:stamp});
 assert.equal(command.rows[0].desired.payload,linked.payload);
});
