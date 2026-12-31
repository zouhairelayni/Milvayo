// /tests/ui/spark-governance.test.cjs
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {screenHarness,nodes,control,text}=require('../helpers/screen-harness.cjs');

test('shared discussion keeps the original reply after listener failure and waits for local retention',async()=>{
  let emit,deny,resolveSave;
  const calls=[];
  const stamp={seconds:1740000000,nanoseconds:12345};
  const parent={kind:'message',id:'parent',revision:1,createdAt:stamp,
    data:{body:'Original discussion',actorUid:'alice',mentions:[],taskId:'',taskEpoch:0,parentMessageId:'',parentEpoch:0}};
  const active={
    observeProject:()=>{},journal:()=>[],
    listenGovernancePage(next,error){calls.push('listen');emit=next;deny=error;},
    async retainDraft(intents){calls.push(intents[0]);await new Promise(resolve=>{resolveSave=resolve;});},
    async close(){calls.push('close');},
    async flushOne(){throw Error('Unexpected network mutation');},
  };
  const guard={current:null};
  const governance=require('../../src/cloud/spark/governanceModel.cjs');
  const h=screenHarness('src/screens/workspace/SharedGovernance.js',{},{
    trackEffects:true,mocks:{
      '../../cloud/spark/client':{openSparkCollaboration(uid){assert.equal(uid,'alice');return {
        listProjects:async()=>({rows:[{id:'project',name:'Demo',editVersion:1}]}),
        openProject:async()=>({role:'commenter',editVersion:1,memberUids:['alice','bob']}),
        openTaskSync:async()=>active,
      };}},
      '../../canvas/importBoardFile':{importBoardFile:async()=>null},
      '../../governance/pm':{DOC_BY_KEY:{}},
      '../../domain/model.cjs':{id:prefix=>prefix+'-uid'},
      '../../cloud/spark/model.cjs':require('../../src/cloud/spark/model.cjs'),
      '../../cloud/spark/governanceDelivery.cjs':require('../../src/cloud/spark/governanceDelivery.cjs'),
      '../../cloud/spark/governanceSchemas.cjs':require('../../src/cloud/spark/governanceSchemas.cjs'),
      '../../cloud/spark/governanceBackup.cjs':require('../../src/cloud/spark/governanceBackup.cjs'),
      '../../cloud/spark/governanceSprint.cjs':require('../../src/cloud/spark/governanceSprint.cjs'),
      '../../cloud/spark/governanceModel.cjs':{...governance,
        normalizeIntent:intent=>governance.normalizeIntent(JSON.parse(JSON.stringify(intent)))},

    },
  });
  const render=()=>h.render('default',{uid:'alice',mode:'discussion',dismissalGuard:guard});
  await control(render(),'Load editable shared projects').props.onPress();
  await control(render(),'Demo').props.onPress();
  emit({rows:[parent]});
  control(render(),'Reply').props.onPress();
  let tree=render();
  const body=nodes(tree).find(node=>node.props.name==='body');
  body.props.onChange('Preserve this reply');
  control(render(),'Mention bob').props.onPress();
  assert.equal(guard.current.blocks(),true);
  deny(Error('Project access ended'));
  tree=render();
  assert.doesNotMatch(text(tree),/Original discussion/);
  assert.equal(control(tree,'Save shared change'),undefined);
  const retaining=control(tree,'Save draft for review').props.onPress();
  assert.equal(guard.current.blocks(),true);
  assert.ok(calls[1],text(render()));
  assert.equal(calls[1].desired.body,'Preserve this reply');
  assert.equal(calls[1].desired.parentMessageId,'parent');
  assert.deepEqual(calls[1].references,{'message-parent':0});
  assert.deepEqual(calls[1].desired.mentions,['bob']);
  resolveSave();
  await retaining;
  assert.equal(guard.current.blocks(),false);
  h.unmount();
  assert.equal(guard.current,null);
  assert.equal(calls.at(-1),'close');
});

const {governanceScreen,governanceConnection}=require('../helpers/governance-screen.cjs');
const {meter}=require('../../scripts/moc-scenarios.cjs');
const {initialDelivery}=require('../../src/cloud/spark/governanceDelivery.cjs');
const draftSprint={name:'Sprint One',goal:'',start:'2027-01-01',end:'2027-01-10',state:'planned',
  startedAt:null,completedAt:null,members:{},total:0,remaining:0,history:{}};
const project={id:'integration',name:'Integration',role:'owner',editVersion:1};
const db={app:{options:{projectId:'demo-milvayo-spark'}}};
const prefix='sparkProjects/integration/';
const at={seconds:1740000000,nanoseconds:12345};
const risk={title:'Review risk',category:'',type:'Threat',prob:1,impact:2,strategy:'',response:'',owner:'',status:'Open'};
const row=(kind,id,data,revision=1)=>({governanceVersion:1,projectId:project.id,kind,id,data,revision});
const pm=row('pm-doc','scope',{status:'Draft'});
const field=row('pm-field','scope-description',{docKey:'scope',fieldKey:'description',itemId:'',value:{text:'Original scope'}});

function controlledSdk(){
  const data=new Map(),listeners=new Set();
  let lastToken,hold=false;
  const doc=key=>({id:key.split('/').at(-1),exists:()=>data.has(key),data:()=>data.get(key)});
  const listenersFor=collection=>[...listeners].find(listener=>listener.q.path.endsWith(collection));
  function page(listener,metadata={}){
    const {q,next}=listener;
    const paths=[...data.keys()].filter(key=>key.slice(0,key.lastIndexOf('/'))===q.path)
      .sort().filter(key=>q.filters.every(([op,n])=>{
        const id=doc(key).id;
        return op==='startAfter'?id>n:op==='startAt'?id>=n:op==='endAt'?id<=n:true;
      })).slice(0,q.filters.find(([op])=>op==='limit')[1]);
    const docs=paths.map(doc);
    next({docs,size:docs.length,metadata:{fromCache:false,hasPendingWrites:false,...metadata},docChanges:()=>[]});
  }
  const sdk={
    doc:(_, ...parts)=>parts.join('/'),collection:(_, ...parts)=>parts.join('/'),documentId:()=>null,orderBy:()=>['orderBy'],
    startAt:v=>['startAt',v],startAfter:v=>['startAfter',v],endAt:v=>['endAt',v],limit:v=>['limit',v],
    query:(path,...filters)=>({path,filters}),serverTimestamp:()=>at,
    getDocFromServer:async key=>doc(key),
    setDoc:async(key,value)=>{data.set(key,value);},
    async runTransaction(_db,apply){
      const writes=[];
      const receipt=await apply({get:async key=>doc(key),set:(key,value)=>writes.push([key,value]),
        update:(key,value)=>writes.push([key,{...data.get(key),...value}])});
      for(const [key,value] of writes)data.set(key,value);
      return receipt;
    },
    onSnapshot(q,_options,next,error){
      const entry={q,next,error};
      lastToken=entry;
      listeners.add(entry);
      assert.equal(listeners.size,1);
      if(!hold)queueMicrotask(()=>{if(listeners.has(entry))page(entry);});
      return ()=>listeners.delete(entry);
    },
  };
  return {sdk,data,listeners,listenersFor,hold(value){hold=value;},
    emit(metadata){page(lastToken,metadata);},deny(){lastToken.error(Object.assign(Error('Access revoked'),{code:'permission-denied'}));}};
}

async function openScreen(mode,role='owner',existing){
  const fake=existing??controlledSdk(), measured=meter(fake.sdk);
  const projects=[{...project,role},{...project,id:'second',name:'Second',role}];
  const connection=governanceConnection({db,sdk:measured.sdk,uid:'owner',knownProjects:projects});
  const screen=governanceScreen({api:connection.api,mode});
  await screen.press('Load editable shared projects');
  await screen.press('Integration');
  return {fake,measured,connection,screen,async close(){screen.close();await connection.capture().close();}};
}

test('sprint workflow verifies absence once, reuses confirmed receipts, and clears scoped control on project and account changes',async()=>{
  const fake=controlledSdk();
  fake.data.set(prefix+'governanceRecords/sprint-one',row('sprint','one',draftSprint));
  const h=await openScreen('delivery','owner',fake);
  try{
    const {screen,measured,connection}=h;
    assert.equal(screen.get('Start sprint').props.disabled,true);
    measured.reset();
    await screen.press('Open sprint workflow');
    assert.equal(connection.capture().sprintControlBasis(),null);
    assert.equal(measured.snapshot().reads,1);
    measured.reset();
    await screen.press('Start sprint');
    assert.equal(measured.snapshot().reads,2);
    assert.equal(measured.snapshot().writes,2);
    assert.equal(connection.capture().sprintControlBasis().revision,1);
    fake.emit();
    measured.reset();
    connection.loseReceipt(true);
    await screen.press('Finish sprint');
    assert.equal(measured.snapshot().reads,2);
    assert.equal(measured.snapshot().writes,2);
    assert.equal(connection.capture().sprintControlBasis().revision,2);
    assert.equal(connection.capture().journal()[0].state,'attempted');
    connection.loseReceipt(false);
    fake.emit();screen.render();
    assert.equal(measured.snapshot().transactionAttempts,1);
    assert.equal(connection.capture().journal()[0].state,"attempted");
    measured.reset();
    await screen.press('Retry durable shared edit');
    assert.equal(measured.snapshot().reads,2);
    assert.equal(measured.snapshot().writes,0);
    assert.equal(connection.capture().journal().length,0);
    const first=connection.capture();
    await screen.press('Second');
    assert.equal(first.sprintControlBasis(),undefined);
    assert.equal(connection.capture().sprintControlBasis(),undefined);
    await screen.press('Open sprint workflow');
    connection.capture().observeProject({...project,id:'second',lifecycle:{epoch:1,state:'tombstoned'}});
    assert.equal(connection.capture().sprintControlBasis(),undefined);
    connection.switchAccount('another');
    assert.equal(connection.capture().sprintControlBasis(),undefined);
  }finally{await h.close();}
});

test('conflicting singleton revisions retain the original transition and require explicit refresh',async()=>{
  const fake=controlledSdk();
  fake.data.set(prefix+'governanceRecords/sprint-one',row('sprint','one',draftSprint));
  const h=await openScreen('delivery','owner',fake);
  try{
    await h.screen.press('Open sprint workflow');
    fake.data.set(prefix+'governanceControl/sprint',{activeId:'',revision:2,projectEpoch:0});
    h.measured.reset();
    await h.screen.press('Start sprint');
    assert.equal(h.measured.snapshot().reads,2);
    assert.equal(h.measured.snapshot().writes,0);
    const [original]=h.connection.capture().journal();
    assert.equal(original.state,'review');
    assert.equal(original.intent.controlRevision,0);
    assert.equal(h.screen.get('Start sprint').props.disabled,true);
    await h.screen.press('Refresh sprint control');
    assert.equal(h.connection.capture().sprintControlBasis().revision,2);
    assert.deepEqual(h.connection.capture().journal()[0],original);
    assert.equal(h.screen.get('Start sprint').props.disabled,true);
  }finally{await h.close();}
});

test('shared governance tracks independent revisions and ignores provisional snapshots across pages',async()=>{
  const fake=controlledSdk();
  for(let i=0;i<101;i++){
    const id='risk'+String(i).padStart(3,'0');
    fake.data.set(prefix+'governanceRecords/risk-'+id,row('risk',id,{...risk,title:'Risk '+i}));
  }
  const h=await openScreen('projects','owner',fake);
  try{
    const {screen,measured}=h;
    screen.segment('risk');
    for(const index of [0,1]){
      await screen.press('Edit',index);
      await screen.press('Save shared change');
    }
    assert.ok(screen.controls('Edit')[0].props.disabled);
    assert.ok(screen.controls('Edit')[1].props.disabled);
    const second=prefix+'governanceRecords/risk-risk001';
    const updated=fake.data.get(second);
    fake.data.set(second,row('risk','risk001',{...risk,title:'Risk 1'}));
    for(const metadata of [{fromCache:true},{hasPendingWrites:true}]){
      fake.emit(metadata);
      assert.ok(screen.controls('Edit')[0].props.disabled);
    }
    fake.emit();
    assert.ok(!screen.controls('Edit')[0].props.disabled);
    assert.ok(screen.controls('Edit')[1].props.disabled);
    fake.data.set(second,updated);
    fake.hold(true);
    measured.reset();
    await screen.press('Load next shared page');
    assert.equal(screen.controls('Edit').length,0);
    fake.emit();
    assert.match(text(screen.render()),/Previously loaded/);
    assert.equal(screen.controls('Edit').filter(edit=>!edit.props.disabled).length,1);
    assert.equal(measured.snapshot().reads,0);
    assert.equal(measured.snapshot().peakListeners,1);
    const secondCard=nodes(screen.render()).find(node=>node.key==='risk-risk001');
    const verify=control(secondCard,'Verify record revision');
    assert.ok(verify);
    await verify.props.onPress();
    assert.ok(!control(nodes(screen.render()).find(node=>node.key==='risk-risk001'),'Edit').props.disabled);
  }finally{await h.close();}
});

test('task pagination is independent and keeps cached tasks out of edit bases',async()=>{
  const fake=controlledSdk();
  for(let i=0;i<101;i++){
    const id='task'+String(i).padStart(3,'0');
    fake.data.set(prefix+'projectRecords/task-'+id,{kind:'task',data:{id,title:'Task '+i,status:'Backlog'}});
  }
  const h=await openScreen('delivery','owner',fake);
  try{
    const {screen,measured}=h;
    await screen.press('Edit task delivery evidence');
    assert.equal(screen.controls('Edit evidence and assignments').length,100);
    measured.reset();
    await screen.press('Load next task page');
    assert.equal(screen.controls('Edit evidence and assignments').length,101);
    assert.equal(screen.controls('Edit evidence and assignments').filter(node=>!node.props.disabled).length,1);
    assert.equal(measured.snapshot().reads,0);
    assert.equal(measured.snapshot().peakListeners,1);
    await screen.press('Show delivery records');
    assert.equal(screen.get('Load next task page'),undefined);
  }finally{await h.close();}
});

test('PMI field actions preserve canonical scalar identity and block pending and unauthorized operations',async()=>{
  for(const role of ['owner','contributor','viewer']){
    const fake=controlledSdk();
    fake.data.set(prefix+'governanceRecords/pm-doc-scope',role==='owner'?pm:{...pm,data:{status:'Approved'}});
    fake.data.set(prefix+'governanceRecords/pm-field-scope-description',field);
    const h=await openScreen('projects',role,fake);
    try{
      const {screen,measured}=h;
      screen.segment('pm-doc');
      if(role!=='owner'){
        assert.equal(screen.get('Edit field'),undefined);
        assert.equal(screen.get('Archive field'),undefined);
        continue;
      }
      await screen.press('Archive field');
      measured.reset();
      await screen.press('Save shared change');
      assert.equal(measured.snapshot().writes,1);
      assert.equal(screen.get('Archive field').props.disabled,true);
      fake.emit({hasPendingWrites:true});
      assert.equal(screen.get('Archive field').props.disabled,true);
      fake.emit();
      await screen.press('Show archived fields');
      await screen.press('Restore field');
      measured.reset();
      await screen.press('Save shared change');
      assert.equal(measured.snapshot().reads,1);
      assert.equal(measured.snapshot().writes,1);
      const restored=fake.data.get(prefix+'governanceRecords/pm-field-scope-description');
      assert.equal(restored.id,field.id);
      assert.deepEqual(restored.data,field.data);
      assert.equal(restored.lifecycle.epoch,2);
      assert.equal(screen.get('Restore field').props.disabled,true);
      fake.emit();
      await screen.press('Show active fields');
      assert.ok(screen.get('Edit field'));
    }finally{await h.close();}
  }
});

test('a coupled delivery assertion waits independently for task, sprint and release revisions',async()=>{
  const fake=controlledSdk();
  const records=prefix+'governanceRecords/';
  const sprintRow=row('sprint','one',{...draftSprint,state:'active',startedAt:at,members:{card:true},total:1,remaining:0,
    history:{'0':{at,total:1,remaining:0}}});
  const releaseRow=row('release','one',{name:'Release',status:'Testing',repo:'',version:'',mainSha:'',notes:'',
    members:{card:true},total:1,ready:1,lastReleasedAt:null});
  const card={key:'task-card',kind:'task',data:{id:'card',title:'Coupled task',status:'Done'},delivery:{
    ...initialDelivery,sprintId:'one',releaseId:'one',evidence:'Output',actual:'Delivered',mainSha:'abcdef1',verified:true,merged:true,
    checks:[{id:'check',title:'Regression',result:'passed',evidence:'Output'}],
  }};
  fake.data.set(records+'sprint-one',sprintRow);
  fake.data.set(records+'release-one',releaseRow);
  fake.data.set(prefix+'projectRecords/task-card',card);
  const h=await openScreen('delivery','owner',fake);
  try{
    const {screen,measured}=h;
    await screen.press('Edit task delivery evidence');
    await screen.press('Edit evidence and assignments');
    nodes(screen.render()).find(node=>node.props.name==='Status').props.onChange('Validation');
    await screen.press('Verify sprint one');
    await screen.press('Verify release one');
    measured.reset();
    await screen.press('Save shared change');
    assert.equal(measured.snapshot().reads,3);
    assert.equal(measured.snapshot().writes,3);
    assert.ok(screen.get('Edit evidence and assignments').props.disabled);
    const releaseNext=fake.data.get(records+'release-one');
    fake.data.set(records+'release-one',releaseRow);
    await screen.press('Show delivery records');
    assert.ok(!screen.get('Finish sprint')||screen.get('Finish sprint').props.disabled);
    screen.segment('release');
    assert.ok(screen.get('Edit').props.disabled);
    fake.emit({fromCache:true});
    assert.ok(screen.get('Edit').props.disabled);
    fake.data.set(records+'release-one',releaseNext);
    await screen.press('Verify record revision');
    assert.equal(screen.get('Edit').props.disabled,false);
    await screen.press('Edit task delivery evidence');
    assert.equal(screen.get('Edit evidence and assignments').props.disabled,false);
  }finally{await h.close();}
});

test('listener loss hides shared data and failed private retention keeps the original scoped draft',async()=>{
  const fake=controlledSdk();
  const recordPath=prefix+'governanceRecords/pm-field-scope-description';
  fake.data.set(prefix+'governanceRecords/pm-doc-scope',pm);
  fake.data.set(recordPath,field);
  const h=await openScreen('projects','owner',fake);
  try{
    const {screen,connection,measured}=h;
    screen.segment('pm-doc');
    await screen.press('Archive field');
    fake.deny();
    assert.doesNotMatch(text(screen.render()),/Original scope/);
    assert.equal(screen.get('Save shared change'),undefined);
    connection.failSave(true);
    measured.reset();
    await screen.press('Save draft for review');
    assert.match(text(screen.render()),/Local storage unavailable/);
    assert.equal(screen.guard.current.blocks(),true);
    connection.failSave(false);
    await screen.press('Save draft for review');
    const [original]=connection.capture().journal();
    assert.equal(original.intent.recordId,field.id);
    assert.equal(original.intent.base.value.text,'Original scope');
    assert.deepEqual(original.intent.references,{'pm-doc-scope':0});
    assert.equal(original.state,'review');
    assert.equal(measured.snapshot().reads,0);
    assert.equal(measured.snapshot().writes,0);
    connection.switchAccount('another');
    screen.close();
    assert.equal(screen.guard.current,null);
    assert.throws(()=>connection.capture().journal(),/closed/);
  }finally{await h.close();}
});

test('stale PMI parent generation retains lifecycle intent without a transaction',async()=>{
  const fake=controlledSdk();
  const records=prefix+'governanceRecords/';
  fake.data.set(records+'pm-doc-scope',pm);
  fake.data.set(records+'pm-field-scope-description',field);
  const h=await openScreen('projects','owner',fake);
  try{
    h.screen.segment('pm-doc');
    await h.screen.press('Archive field');
    fake.data.set(records+'pm-doc-scope',{...pm,revision:3,lifecycle:{state:'active',epoch:2}});
    fake.emit();
    h.measured.reset();
    await h.screen.press('Save shared change');
    assert.equal(h.measured.snapshot().reads,0);
    assert.equal(h.measured.snapshot().writes,0);
    const [original]=h.connection.capture().journal();
    assert.equal(original.state,'review');
    assert.deepEqual(original.intent.references,{'pm-doc-scope':0});
  }finally{await h.close();}
});

test('a scalar PMI field on another page is verified before offering restoration',async()=>{
  const fake=controlledSdk();
  const records=prefix+'governanceRecords/';
  fake.data.set(records+'pm-doc-scope',pm);
  for(let i=0;i<100;i++){
    const key='businessCase-objectives-item'+i;
    fake.data.set(records+'pm-field-'+key,row('pm-field',key,{docKey:'businessCase',fieldKey:'objectives',
      itemId:'item'+i,value:{text:'Objective'}}));
  }
  fake.data.set(records+'pm-field-scope-description',{...field,revision:2,lifecycle:{epoch:1,state:'tombstoned'}});
  const h=await openScreen('projects','owner',fake);
  try{
    h.screen.segment('pm-doc');
    const description=()=>nodes(h.screen.render()).find(node=>node.key==='description');
    assert.equal(control(description(),'Add field'),undefined);
    await control(description(),'Verify field availability').props.onPress();
    assert.match(text(description()),/Restore this value/);
    assert.equal(control(description(),'Add field'),undefined);
    await h.screen.press('Show archived fields');
    assert.equal(control(description(),'Restore field').props.disabled,false);
  }finally{await h.close();}
});

for(const mode of ['projects','delivery','discussion'])test(mode+' bounds hosted discovery to the entered ID and filters immutable results',async()=>{
 const calls=[];
 const screen=governanceScreen({mode,api:{live:true,listProjects:async options=>{
  calls.push({...options});
  return {rows:[{id:'projectA',name:'Editable',editVersion:1,role:'manager',lifecycle:{epoch:2}},
   {id:'legacy',name:'Immutable'}],nextCursor:'projectA'};
 }}});
 const enter=value=>nodes(screen.render()).find(n=>n.props.accessibilityLabel==='Approved project ID').props.onChangeText(value);
 const load=()=>screen.press('Load editable shared projects');
 try{
  await load();enter('bad/id');await load();assert.deepEqual(calls,[]);
  enter(' projectA ');await load();
  assert.deepEqual(calls,[{namedId:'projectA'}]);
  assert.equal(screen.controls('Editable').length,1);
  assert.equal(screen.controls('Immutable').length,0);
  assert.equal(screen.controls('More shared projects').length,0);
  enter('projectB');assert.equal(screen.controls('Editable').length,0);
 }finally{screen.close();}
});
test('demo governance still continues discovery after the previous cursor',async()=>{
 const calls=[];
 const screen=governanceScreen({mode:'projects',api:{listProjects:async options=>{
  calls.push({...options});return {rows:[],nextCursor:'last'};
 }}});
 try{
  await screen.press('Load editable shared projects');
  await screen.press('More shared projects');
  assert.deepEqual(calls,[{after:null},{after:'last'}]);
 }finally{screen.close();}
});
test('hosted account changes close the governance picker before another account opens it',()=>{
 const {screenHarness}=require('../helpers/screen-harness.cjs');
 let notify;
 const controller={getState:()=>({status:'verified',account:{uid:'alice'}}),subscribe(fn){notify=fn;return ()=>{};}};
 const h=screenHarness('src/screens/workspace/SharedWork.js',{}, {mocks:{
  '../../cloud/auth/client':{getSparkAccount:()=>({target:{live:true},controller})},
  './SparkCollaboration':'SparkCollaboration','./ProjectPublication':'ProjectPublication',
  './SharedGovernance':{default:'Governance'}
 }});
 const render=()=>h.render('default',{governanceMode:'projects'});
 const picker=()=>nodes(render()).find(n=>n.type==='Governance');
 render();control(render(),'Shared governance').props.onPress();
 assert.equal(picker().props.uid,'alice');
 notify({status:'verified',account:{uid:'bob'}});
 assert.ok(!picker());
 control(render(),'Shared governance').props.onPress();
 assert.equal(picker().props.uid,'bob');
});
