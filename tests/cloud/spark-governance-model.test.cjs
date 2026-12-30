// /tests/cloud/spark-governance-model.test.cjs
'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {normalizeIntent, validateData, planWrite} = require('../../src/cloud/spark/governanceModel.cjs');
const {pmFields} = require('../../src/cloud/spark/governanceSchemas.cjs');
const {openOutbox} = require('../../src/cloud/spark/outbox.cjs');

const risk = {title: 'Risk', category: '', type: 'Threat', prob: 1, impact: 5, strategy: '',
  response: '', owner: '', status: 'Open'};
const create = {kind: 'governance', projectId: 'p', actor: 'owner', projectEpoch: 0, mutationId: 'create',
  recordKind: 'risk', recordId: 'a', revision: 0, epoch: 0, action: 'create', base: null, desired: risk};
const normalize = extra => normalizeIntent({...create, ...extra});

test('governance data rejects malformed values without truncating original text', () => {
  assert.deepEqual(normalize().desired, risk);
  for (const value of [{...risk,title:' '}, {...risk,title:'\ud800'}, {...risk,title:'\u0000'},
    {...risk,title:'😀'.repeat(151)}, {...risk,impact:2.5}, {...risk,other:true}]) {
    assert.throws(() => validateData('risk', value), {code: 'invalid-argument'});
  }
  const info = {code: '', sponsor: '', manager: '', customer: '', phase: 'Planning', health: 'On track',
    objective: '', start: '2024-02-29', end: '2024-03-05'};
  assert.doesNotThrow(() => validateData('info', info));
  for (const start of ['2023-02-29','2024-04-31','2024-03-06','2024-01-01T00:00Z']) {
    assert.throws(() => validateData('info', {...info,start}));
  }
  const budget = {currency: 'USD', category: 'Services', planned: 100, committed: 0, actual: 0};
  assert.doesNotThrow(() => validateData('budget-line',budget));
  assert.throws(() => validateData('budget-line',{...budget,actual:2.75}));
  assert.throws(() => validateData('budget-line',{...budget,currency:'JPY'}));
});

test('PM fields use a canonical per-section address and exact typed column contract', () => {
  for (const [docKey, sections] of Object.entries(pmFields)) {
    for (const [fieldKey, section] of Object.entries(sections)) {
      const itemId = section.items ? 'row' : '';
      const value = Object.fromEntries(Object.entries(section.columns).map(([key, shape]) => [
        key, shape === 'date' ? '2026-12-29' : typeof shape === 'number' ? 'text' : shape[0],
      ]));
      const data = {docKey, fieldKey, itemId, value};
      const recordId = [docKey, fieldKey, itemId].filter(Boolean).join('-');
      const input = {recordKind:'pm-field',recordId,desired:data,references:{['pm-doc-'+docKey]:0}};
      assert.doesNotThrow(() => normalize(input), recordId);
      assert.throws(() => normalize({...input,recordId:'wrong'}));
      assert.throws(() => normalize({...input,references:{['pm-doc-'+docKey]:1}}));
      assert.throws(() => normalize({...input,desired:{...data,value:{...value,unknown:'extra'}}}));
    }
  }
});

test('governance intents keep the existing project journal key and exact attempted payload after restart', async () => {
  const records = new Map();
  const storage = {getItem: key => records.get(key), setItem: (key, value) => records.set(key,value)};
  const calls = [];
  let cloud;
  const options = {storage,uid:'owner',projectId:'p',transport:{
    async governance(intent,{uncertain}) {
      calls.push({intent,uncertain});
      const result=planWrite(intent,cloud,'stamp');
      if(result.fields)cloud=result.fields;
      if(!uncertain)throw Object.assign(Error('Lost acknowledgment'),{code:'unavailable'});
      return result;
    },
  }};
  const first = await openOutbox(options);
  await first.enqueue(create);
  assert.deepEqual([...records.keys()], ['milvayo-spark-pilot-v1:owner:p']);
  await assert.rejects(first.flushOne(),{code:'unavailable'});
  const restarted = await openOutbox(options);
  assert.deepEqual(restarted.snapshot()[0], {intent:normalize(),state:'attempted'});
  assert.equal((await restarted.flushOne({explicitRetry:true})).outcome,'duplicate');
  assert.deepEqual(calls.map(call=>call.intent),[normalize(),normalize()]);
  assert.deepEqual(restarted.snapshot(),[]);
});

test('sprint history projects sequential ordinals in numeric order with exact timestamp precision', () => {
  const {sprintHistory,sprintHistoryUpdate} = require('../../src/cloud/spark/governanceSprint.cjs');
  const map = Object.fromEntries(Array.from({length:499}, (_, index) => [
    String(index), {at:{seconds:1740000000,nanoseconds:index+1},total:3,remaining:index%2},
  ]).reverse());
  const ordered = sprintHistory(map);
  assert.deepEqual(ordered.slice(8, 11).map(event=>event.at.nanoseconds), [9,10,11]);
  assert.throws(()=>sprintHistory({'0':map['0'],'2':map['2']}), /ordinal/);
  assert.throws(()=>sprintHistory({'00':map['0']}), /ordinal/);
  assert.throws(()=>sprintHistory({'0':{...map['0'],extra:true}}), /event/);
  assert.equal(sprintHistoryUpdate(map,{total:3,remaining:0},null),map);
  assert.throws(()=>sprintHistoryUpdate(map,{total:3,remaining:1},null), /finish required/);
  const finish = sprintHistoryUpdate(map,{total:3,remaining:1},{seconds:1740000001,nanoseconds:42},{completion:true});
  assert.equal(sprintHistory(finish).length,500);
  assert.deepEqual(finish['499'].at,{seconds:1740000001,nanoseconds:42});
  assert.throws(()=>sprintHistoryUpdate(finish,{total:3,remaining:2},null,{completion:true}), /capacity/);
});

test('verified governance backup preserves WBS relationships and rejects inconsistent child counts', () => {
  const {encodeGovernanceBackup,verifyGovernanceBackup}=require('../../src/cloud/spark/governanceBackup.cjs');
  const {makeProject}=require('../../src/domain/model.cjs');
  const {planPublication,digest}=require('../../src/cloud/spark/publicationModel.cjs');
  const codec=require('../../src/cloud/schema.cjs');
  const local=makeProject({id:'project-proof',name:'Relationships'});
  const records=codec.pack({projects:[local]});
  const plan=planPublication({format:'milvayo.cloud.backup.v1',schema:codec.SCHEMA,records,checksum:digest(records)});
  const project={id:local.id,name:local.name,migrationId:plan.migrationId,protocol:2,editVersion:1,state:'published'};
  const typed=[...plan.rows].sort((a,b)=>a.key.localeCompare(b.key));
  const at={seconds:1740000000,nanoseconds:123456789};
  function wbs(id,parent,depth,activeChildCount){
    return {kind:'wbs',id,projectId:local.id,governanceVersion:1,revision:1,creatorUid:'owner',createdAt:at,
      updatedAt:at,lastMutation:{id:'create-'+id,actor:'owner'},data:{name:id,owner:'',hours:0,note:'',parent,depth,activeChildCount}};
  }
  const rows=[wbs('child','parent',2,0),wbs('parent','w0',1,1)];
  const backup=verifyGovernanceBackup(encodeGovernanceBackup(project,typed,rows,null));
  assert.deepEqual(backup.governanceRecords,rows);
  assert.throws(()=>encodeGovernanceBackup(project,typed,[rows[0],wbs('parent','w0',1,0)],null),/child count/);
  assert.throws(()=>encodeGovernanceBackup(project,typed,[rows[0]],null),/WBS parent/);
});
