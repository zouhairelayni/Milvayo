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
  await next.flushOne({explicitRetry:true});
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
test('normal screens reuse one isolated target-bound shared editor instead of dual-writing',()=>{
  const tasks=read('src/screens/tasks/Tasks.js'),resources=read('src/screens/workspace/Workspace.js'),launcher=read('src/screens/workspace/SharedWork.js'),editor=read('src/screens/workspace/SparkCollaboration.js');
  assert.match(tasks,/<SharedWork active=\{screenActive\}/);
  assert.match(resources,/<SharedWork active=\{screenActive\} timeOnly/);
  assert.match(launcher,/!\(client\?\.target\|\|client\?\.emulator\)\|\|!client\.controller/);
  assert.match(launcher,/state\.status==='verified'&&!state\.busy/);
  assert.match(launcher,/if\(!active\|\|!account\)return null/);
  assert.match(launcher,/<SparkCollaboration key=\{account\}/);
  assert.match(editor,/openSparkCollaboration\(uid\)/);
  assert.match(editor,/session\.current\?\.close\(\)/);
  assert.match(editor,/await active\.enqueue\(intent\)/);
  assert.match(editor,/active\.listTime\(task\.id,\{after:timePage\.nextCursor\}\)/);
  assert.doesNotMatch(editor,/useStore|logTime\(|setTimeRate\(/);
  assert.doesNotMatch(read('src/screens/workspace/SparkAccount.js'),/<SparkCollaboration/);
  const {createSparkPilot}=require('../../src/cloud/spark/transport.cjs');
  for(const projectId of ['milvayo','other'])assert.throws(()=>createSparkPilot({projectId,uid:'alice',sdk:{},db:{app:{options:{projectId}}}}),/emulator-only/);
});

for (const kind of ['typed-match', 'legacy-match', 'replacement', 'denied', 'closed']) {
  test('review reapply preserves scoped durability and SDK cost · '+kind, async t=>{
    const {openTaskSync}=require('../../src/cloud/spark/taskSync.cjs');
    const {makeTask,makeIntent}=require('../../src/cloud/spark/model.cjs');
    const projectId='demo-milvayo-spark', pid='review-'+kind, uid='alice';
    const editVersion=kind==='legacy-match'?undefined:1;
    const base={...makeTask(pid,'task',uid,'Original','Medium','create'),...(editVersion?{editVersion}: {})};
    const current={...base,revision:2,title:kind==='replacement'?'Peer value':'Desired'};
    const record=editVersion?{kind:'task',data:current,edit:{revision:2}}:current;
    const files=new Map(), calls=[];
    let failSave=false, closeDuringSave, accountChanged, released=0;
    const storage={
      getItem:key=>files.get(key),
      async setItem(key,value) {
        if(failSave) throw Error('disk full');
        files.set(key,value);
        closeDuringSave?.();
      },
    };
    const sdk={
      doc:(_db,...parts)=>parts.join('/'),
      async getDocFromServer(ref) { calls.push(['preview',ref]);return {data:()=>record}; },
      async runTransaction(_db,fn) {
        calls.push(['transaction']);
        if(kind==='denied') throw Object.assign(Error('Denied'),{code:'permission-denied'});
        return fn({get:async()=>({data:()=>record}),update:()=>assert.fail('Review must not write')});
      },
    };
    const scope={uid,projectId,key:'scope-'+kind,assertCurrent(){}};
    const session=await openTaskSync({
      controller:{captureVerifiedScope:()=>scope,subscribe:fn=>{accountChanged=fn;return ()=>{};}},
      db:{app:{options:{projectId}}},sdk,storage,projectId:pid,editVersion,
      acquireWriter:async()=>()=>{released++;},
    });
    t.after(()=>session.close());
    const intent=makeIntent(base,uid,'initial',{title:'Desired'});
    await session.enqueue(intent);
    assert.equal((await session.flushOne()).outcome,'review');
    const reviewed=session.journal();
    assert.deepEqual(reviewed[0].intent,intent);
    await assert.rejects(session.rebaseReview('initial','new'),/Review the current/);
    await session.previewReview();
    await assert.rejects(session.rebaseReview('wrong','new'),/Review the current/);
    assert.equal(calls.length,2);
    assert.equal(calls[1][0],'preview');
    const measuredCalls=structuredClone(calls);
    if(kind==='denied') {
      await assert.rejects(session.rebaseReview('initial','new'),/cannot be reapplied/);
      assert.deepEqual(session.journal(),reviewed);
    } else if(kind==='closed') {
      closeDuringSave=()=>accountChanged({status:'guest'});
      await assert.rejects(session.rebaseReview('initial','new'),/sync is closed/);
      await session.close();
      assert.equal(released,1);
    } else {
      const persisted=[...files];
      failSave=true;
      await assert.rejects(session.rebaseReview('initial','new'),/disk full/);
      assert.deepEqual(session.journal(),reviewed);
      assert.deepEqual([...files],persisted);
      failSave=false;
      const result=await session.rebaseReview('initial','new');
      if(kind==='replacement') {
        assert.deepEqual(result,{outcome:'queued'});
        assert.deepEqual(session.journal(),[{state:'pending',intent:makeIntent(current,uid,'new',{title:'Desired'})}]);
      } else {
        assert.deepEqual(result,editVersion?{outcome:'matched',taskId:'task',confirmedRevision:2}:{outcome:'matched'});
        assert.deepEqual(session.journal(),[]);
        assert.notDeepEqual([...files],persisted);
      }
    }
    assert.deepEqual(calls,measuredCalls,'Reapply must use the already-read preview');
  });
}
