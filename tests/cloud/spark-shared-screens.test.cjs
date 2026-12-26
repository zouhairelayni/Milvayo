// /tests/cloud/spark-shared-screens.test.cjs
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {timeDraft,timeIntent,formatDay}=require('../../src/cloud/spark/timeInput.cjs');
const {openOutbox}=require('../../src/cloud/spark/outbox.cjs');
const {readFileSync}=require('node:fs');
const read=f=>readFileSync(require('node:path').join(__dirname,'../..',f),'utf8');

test('work date and decimal hours preserve calendar date and exact hundredths',()=>{
  assert.deepEqual(timeDraft('2024-02-29','1.09',' note '),{day:19782,hundredths:109,note:'note'});
  assert.equal(formatDay(timeDraft('2026-12-26','0.01','').day),'2026-12-26');
  assert.equal(timeDraft('2026-12-26','24.00','').hundredths,2400);
  assert.equal(timeDraft('2026-12-26',' 2.5 ','').hundredths,250);
});
test('work date rejects rollover, invalid durations, excess note and non-decimal numbers',()=>{
  for(const date of ['2026-02-29','2026-02-30','2026-13-01','1969-12-31','2026-1-1','2026-12-26T00:00:00Z']) assert.throws(()=>timeDraft(date,'1',''));
  for(const hours of ['0','24.01','1.001','1e1','Infinity','-2','a','', '2,5'])assert.throws(()=>timeDraft('2026-12-26',hours,''));
  assert.throws(()=>timeDraft('2026-12-26','1','x'.repeat(1001)));
});
test('screen time intent persists before network and retries identical payload after lost acknowledgment',async()=>{
  const data=new Map(),calls=[];
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  const intent=timeIntent('p','t','alice','mutation','2026-12-26','1.25','work');
  const first=await openOutbox({uid:'alice',projectId:'p',storage,transport:{addTime:async row=>{calls.push(row);throw Error('lost acknowledgment');}}});
  await first.enqueue(intent);
  assert.deepEqual(first.snapshot()[0],{intent,state:'pending'});
  await assert.rejects(first.flushOne(),/lost acknowledgment/);
  const next=await openOutbox({uid:'alice',projectId:'p',storage,transport:{addTime:async row=>{calls.push(row);return {outcome:'duplicate'};}}});
  assert.equal(next.snapshot()[0].state,'attempted');
  await next.flushOne();
  assert.deepEqual(calls,[intent,intent]);assert.deepEqual(next.snapshot(),[]);
  const other=await openOutbox({uid:'bob',projectId:'p',storage,transport:{}});
  assert.deepEqual(other.snapshot(),[]);await assert.rejects(other.enqueue(intent),/scope mismatch/);
});
test('screen time intent cannot send when the journal cannot persist',async()=>{
  let sends=0;
  const queue=await openOutbox({uid:'alice',projectId:'p',storage:{getItem:async()=>null,setItem:async()=>{throw Error('disk full');}},transport:{addTime:async()=>{sends++;}}});
  await assert.rejects(queue.enqueue(timeIntent('p','t','alice','m','2026-12-26','1','')),/disk full/);
  assert.equal(sends,0);assert.deepEqual(queue.snapshot(),[]);
});
test('normal screens reuse one isolated emulator-only shared editor instead of dual-writing',()=>{
  const tasks=read('src/screens/tasks/Tasks.js'),resources=read('src/screens/workspace/Workspace.js'),launcher=read('src/screens/workspace/SharedWork.js'),editor=read('src/screens/workspace/SparkCollaboration.js');
  assert.match(tasks,/<SharedWork active=\{screenActive\}/);
  assert.match(resources,/<SharedWork active=\{screenActive\} timeOnly/);
  assert.match(launcher,/!client\?\.emulator\|\|!client\.controller/);
  assert.match(launcher,/state\.status==='verified'&&!state\.busy/);
  assert.match(launcher,/if\(!active\|\|!account\)return null/);
  assert.match(launcher,/<SparkCollaboration key=\{account\}/);
  assert.match(editor,/openSparkCollaboration\(uid\)/);
  assert.match(editor,/session\.current\?\.close\(\)/);
  assert.match(editor,/await active\.enqueue\(intent\)/);
  assert.match(editor,/active\.listTime\(task\.id,\{after:timePage\.nextCursor\}\)/);
  assert.doesNotMatch(editor,/useStore|logTime\(|setTimeRate\(/);
  assert.doesNotMatch(read('src/screens/workspace/SparkAccount.js'),/<SparkCollaboration/);
  assert.match(read('src/cloud/spark/transport.cjs'),/projectId !== 'demo-milvayo-spark'/);
});
