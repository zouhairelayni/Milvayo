// /tests/ui/spark-shared-work.test.cjs
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
let harness;
try { harness=require('../helpers/screen-harness.cjs'); }
catch(error) {
  if(error.code!=='MODULE_NOT_FOUND')throw error;
}
const unavailable=!harness?'Screen harness requires installed app dependencies':false;
test('verified demo account launcher opens one shared editor and hides on account change', {skip:unavailable},()=>{
  const {screenHarness,control,nodes}=harness;
  let update;
  const controller={getState:()=>({status:'verified',account:{uid:'alice'}}),subscribe:fn=>{update=fn;return ()=>{};}};
  const h=screenHarness('src/screens/workspace/SharedWork.js',{}, {mocks:{
    '../../cloud/auth/client':{getSparkAccount:()=>({emulator:{},controller})},
    './SparkCollaboration':'SparkCollaboration', './ProjectPublication':'ProjectPublication'
  }});
  h.render();let tree=h.render();
  control(tree,'Shared tasks').props.onPress();
  tree=h.render();
  assert.ok(nodes(tree).some(node=>node.type==='SparkCollaboration'&&node.props.uid==='alice'));
  update({status:'verified',account:{uid:'bob'}});
  tree=h.render();
  assert.equal(nodes(tree).some(node=>node.type==='SparkCollaboration'),false);
  update({status:'guest',account:null});
  assert.equal(h.render(),null);
});
test('time-only screen uses exact journal intent, explicit paging, no automatic reload or legacy write', {skip:unavailable},async()=>{
  const {screenHarness,control,nodes}=harness;
  const calls=[],queue=[];
  const active={
    listenPage:fn=>{fn({rows:[{id:'t1',title:'Work',priority:'Medium'}],nextCursor:null});return ()=>{};},
    journal:()=>queue,close:async()=>{},
    enqueue:async intent=>{calls.push(['enqueue',intent]);queue.push({intent,state:'pending'});},
    flushOne:async()=>{calls.push(['flush']);queue.shift();return {outcome:'write'};},
    listTime:async(id,options)=>{calls.push(['list',id,options]);return {rows:[],nextCursor:null};}
  };
  const api={listProjects:async()=>({rows:[{id:'p1',name:'Demo',role:'contributor'}]}),openTaskSync:async()=>active};
  const h=screenHarness('src/screens/workspace/SparkCollaboration.js',{}, {globals:{process:{env:{}}},mocks:{
    'expo-crypto':{randomUUID:()=> 'mutation-1'},'expo-clipboard':{},
    '../../cloud/spark/client':{openSparkCollaboration:uid=>{assert.equal(uid,'alice');return api;}},
    '../../cloud/spark/lifecycle.cjs':require('../../src/cloud/spark/lifecycle.cjs'),
    '../../cloud/spark/model.cjs':require('../../src/cloud/spark/model.cjs'),
    '../../cloud/spark/taskNotes.cjs':require('../../src/cloud/spark/taskNotes.cjs'),
    '../../cloud/spark/timeInput.cjs':require('../../src/cloud/spark/timeInput.cjs')
  }});
  const render=()=>h.render('default',{uid:'alice',timeOnly:true});
  await control(render(),'Find my demo projects').props.onPress();
  await control(render(),'Demo').props.onPress();
  control(render(),'Work').props.onPress();
  let tree=render();
  assert.equal(control(tree,'Create task'),undefined);
  assert.equal(control(tree,'Post comment'),undefined);
  nodes(tree).find(node=>node.props.accessibilityLabel==='Hours worked').props.onChangeText('1.25');
  await control(render(),'Log my time').props.onPress();
  assert.equal(calls.length,2);
  assert.equal(calls[0][0],'enqueue');
  assert.equal(calls[0][1].desired.hundredths,125);
  assert.equal(calls[0][1].taskId,'t1');
  assert.equal(calls[1][0],'flush');
  await control(render(),'Read time entries').props.onPress();
  assert.equal(calls[2][0],'list');
});
test('project publication preflight makes no upload and explicit resume advances only remaining records', {skip:unavailable},async()=>{
  const {screenHarness,control}=harness;
  const calls=[];
  const session={total:4,
    progress:async()=>{calls.push('progress');return {next:1,state:'importing'};},
    appendChunk:async index=>{calls.push(index);return {next:Math.min(index+2,4)};},
    publish:async()=>{calls.push('publish');},
  };
  const project={id:'supported',name:'Example'};
  const h=screenHarness('src/screens/workspace/ProjectPublication.js',{}, {mocks:{
    '../../store/importFiles.cjs':require('../../src/store/importFiles.cjs'),
    '../../cloud/spark/client':{
      inspectSparkPublication:value=>{assert.equal(value,project);calls.push('preflight');return 4;},
      prepareSparkPublication:async(value,uid,options)=>{
        assert.equal(value,project);assert.equal(uid,'alice');assert.equal(options.resume,true);
        calls.push('prepare');return session;
      }
    }
  }});
  const render=()=>h.render('default',{project,uid:'alice'});
  assert.equal(control(render(),'Publish verified copy'),undefined);
  assert.deepEqual(calls,[]);
  await control(render(),'Check compatibility').props.onPress();
  assert.deepEqual(calls,['preflight']);
  assert.ok(control(render(),'Publish verified copy'));
  await control(render(),'Resume staged publication').props.onPress();
  assert.deepEqual(calls,['preflight','prepare','progress',1,3,'publish']);
});

test('directory snapshots use the recovery selection without opening an editable session', {skip:unavailable},async()=>{
  const {screenHarness,control}=harness;
  const calls=[];
  const snapshot={id:'snapshot',name:'Archive',state:'published',role:'viewer'};
  const h=screenHarness('src/screens/workspace/SparkCollaboration.js',{}, {globals:{process:{env:{}}},mocks:{
    'expo-crypto':{},'expo-clipboard':{},
    '../../cloud/spark/client':{openSparkCollaboration:()=>({
      listProjects:async()=>({rows:[],snapshots:[snapshot],nextCursor:null}),
      openTaskSync:async()=>{calls.push('editor');throw Error('Unexpected editable session');},
    })},
    '../../cloud/spark/lifecycle.cjs':require('../../src/cloud/spark/lifecycle.cjs'),
    '../../cloud/spark/model.cjs':require('../../src/cloud/spark/model.cjs'),
    '../../cloud/spark/taskNotes.cjs':require('../../src/cloud/spark/taskNotes.cjs'),
    '../../cloud/spark/timeInput.cjs':require('../../src/cloud/spark/timeInput.cjs')
  }});
  const render=()=>h.render('default',{uid:'alice',onSnapshot:value=>calls.push(value)});
  await control(render(),'Find my demo projects').props.onPress();
  control(render(),'Archive · Snapshot').props.onPress();
  assert.deepEqual(calls,[snapshot]);
});

for (const delivery of ['before', 'after', 'duplicate']) {
test('editable typed copies persist four field bases and reselect confirmed rows · ' + delivery, {skip:unavailable},async()=>{
  const {screenHarness,control,nodes}=harness;
  const queue=[];
  let deliver, deny;
  const second={id:'t2',title:'Second task'};
  let draftId=0;
  let listenerStarts=0;
  let flushes=0;
  let failSave=false;
  const task={id:'t1',projectId:'typed',editVersion:1,revision:1,title:'Original',description:'Before',status:'Backlog',priority:'Medium'};
  const confirmed={...task,title:'Edited',description:'After',status:'Validation',priority:'Critical',revision:2};
  const session={
    listenPage:(next,error,{after})=>{
      listenerStarts++;
      [deliver,deny]=[next,error];
      next(after?{rows:[{...task,id:'t3',title:'Next page'}],nextCursor:null}:{rows:[task,{...task,...second}],nextCursor:'t2'});
      return ()=>{};
    },
    journal:()=>queue,close:async()=>{},
    enqueue:async intent=>{
      if(failSave) throw Error('Disk unavailable');
      queue.push({state:'pending',intent});
    },
    flushOne:async()=>{
      flushes++;
      if(flushes===2) {
        queue[0].state='review';
        return {outcome:'review'};
      }
      queue.shift();
      if(delivery==='before') deliver({rows:[confirmed,{...task,...second}],nextCursor:'t2'});
      return {outcome:delivery==='duplicate'?'duplicate':'write',confirmedRevision:2};
    }
  };
  const h=screenHarness('src/screens/workspace/SparkCollaboration.js',{}, {globals:{process:{env:{}}},mocks:{
    'expo-crypto':{randomUUID:()=> draftId++ ? 'typed-edit-'+draftId : 'typed-edit'},'expo-clipboard':{},
    '../../cloud/spark/client':{openSparkCollaboration:()=>({
      listProjects:async()=>({rows:[{id:'typed',name:'Editable',editVersion:1,role:'contributor'}]}),
      openProject:()=>assert.fail('Directory selection must not re-read the root'),
      openTaskSync:async(id,version)=>{assert.equal(id,'typed');assert.equal(version,1);return session;}
    })},
    '../../cloud/spark/lifecycle.cjs':require('../../src/cloud/spark/lifecycle.cjs'),
    '../../cloud/spark/model.cjs':{...require('../../src/cloud/spark/model.cjs'),makeIntent:(base,uid,id,changes)=>
      require('../../src/cloud/spark/model.cjs').makeIntent(base,uid,id,{...changes})},
    '../../cloud/spark/taskNotes.cjs':require('../../src/cloud/spark/taskNotes.cjs'),
    '../../cloud/spark/timeInput.cjs':require('../../src/cloud/spark/timeInput.cjs')
  }});
  const render=()=>h.render('default',{uid:'alice'});
  await control(render(),'Find my demo projects').props.onPress();
  await control(render(),'Editable').props.onPress();
  control(render(),'Original').props.onPress();
  const input=label=>nodes(render()).find(node=>node.props.accessibilityLabel===label);
  input('Edit task title').props.onChangeText('Edited');
  input('Task description').props.onChangeText('After');
  control(render(),'Validation').props.onPress();
  control(render(),'Critical').props.onPress();
  await control(render(),'Save task').props.onPress();
  assert.equal(queue.length,1);
  assert.equal(flushes,0);
  assert.deepEqual(queue[0].intent,{actor:'alice',projectId:'typed',taskId:'t1',editVersion:1,baseRevision:1,
    mutationId:'typed-edit',before:{title:'Original',description:'Before',status:'Backlog',priority:'Medium'},
    desired:{title:'Edited',description:'After',status:'Validation',priority:'Critical'}});
  const tree=render();
  assert.ok(control(tree,'Edited'));
  assert.ok(control(tree,'Sync queued edits (1)'));
  assert.equal(control(tree,'Create task'),undefined);
  assert.equal(control(tree,'Post comment'),undefined);
  assert.equal(control(tree,'Log my time'),undefined);
  assert.equal(input('Edit task title'),undefined);
  assert.equal(control(tree,'Edited').props.disabled,true);
  control(tree,'Second task').props.onPress();
  input('Edit task title').props.onChangeText('Second queued');
  await control(render(),'Save task').props.onPress();
  await control(render(),'Sync queued edits (2)').props.onPress();
  assert.equal(queue.length,1);
  assert.equal(queue[0].intent.taskId,'t2');
  assert.equal(control(render(),'Second queued').props.disabled,true);
  assert.equal(flushes,1);
  if(delivery!=='before') {
    assert.equal(control(render(),'Original').props.disabled,true);
    deliver({rows:[confirmed],nextCursor:null,fromCache:true});
    assert.equal(control(render(),'Original').props.disabled,true);
    deliver({rows:[confirmed,{...task,...second}],nextCursor:'t2'});
  }
  assert.equal(control(render(),'Edited').props.disabled,false);
  control(render(),'Edited').props.onPress();
  await control(render(),'Save task').props.onPress();
  assert.equal(queue.length,1);
  input('Task description').props.onChangeText('Next description');
  deliver({rows:[{...confirmed,revision:3,priority:'High'},{...task,...second}],nextCursor:'t2'});
  assert.equal(input('Task description').props.value,'Next description');
  failSave=true;
  await control(render(),'Save task').props.onPress();
  assert.equal(input('Task description').props.value,'Next description');
  assert.equal(queue.length,1);
  failSave=false;
  await control(render(),'Save task').props.onPress();
  assert.deepEqual(queue[1].intent.before,{description:'After'});
  assert.deepEqual(queue[1].intent.desired,{description:'Next description'});
  assert.equal(queue[1].intent.baseRevision,2);
  assert.equal(listenerStarts,1);
  assert.equal(flushes,1);
  await control(render(),'Sync queued edits (2)').props.onPress();
  assert.equal(queue[0].state,'review');
  assert.equal(control(render(),'Second task').props.disabled,true);
  const stale=deliver;
  control(render(),'Next task page').props.onPress();
  assert.equal(listenerStarts,2);
  stale({rows:[confirmed],nextCursor:null});
  assert.equal(control(render(),'Edited'),undefined);
  assert.ok(control(render(),'Next page'));
  deny({code:'permission-denied'});
  assert.equal(control(render(),'Next page'),undefined);
  assert.equal(queue.length,2);
});
}

for (const timing of ['after', 'before', 'denied']) {
  test('typed matched review waits for the existing confirmed listener · '+timing,{skip:unavailable},async()=>{
    const {screenHarness,control,nodes}=harness;
    const base={id:'t1',projectId:'typed',editVersion:1,revision:1,title:'Original',description:'Before',status:'Backlog',priority:'Medium'};
    const confirmed={...base,revision:2,title:'Matched'};
    const second={...base,id:'t2',title:'Second'};
    const third={...base,id:'t3',title:'Third'};
    const queue=[];
    let deliver, deny, finish, mutations=0, listens=0, reads=0, flushes=0;
    const page=(row,metadata={})=>({rows:[row,second,third], ...metadata});
    const session={
      listenPage(next,error){listens++;deliver=next;deny=error;next(page(base));},
      journal:()=>queue,
      close:async()=>{},
      async enqueue(intent){queue.push({intent,state:'pending'});},
      async flushOne(){flushes++;Object.assign(queue[0],{state:'review',error:'conflict'});return {outcome:'review'};},
      async previewReview(){
        reads++;
        return {mutationId:queue[0].intent.mutationId,error:'conflict',shared:{title:confirmed.title}};
      },
      async rebaseReview(id){
        assert.equal(id,queue[0].intent.mutationId);
        await new Promise(resolve=>{finish=resolve;});
        queue.shift();
        return {outcome:'matched',taskId:'t1',confirmedRevision:2};
      },
    };
    const h=screenHarness('src/screens/workspace/SparkCollaboration.js',{}, {globals:{process:{env:{}}},mocks:{
      'expo-crypto':{randomUUID:()=> 'edit-'+(++mutations)},'expo-clipboard':{},
      '../../cloud/spark/client':{openSparkCollaboration:()=>({
        listProjects:async()=>({rows:[{id:'typed',name:'Editable',editVersion:1,role:'contributor'}]}),
        openTaskSync:async()=>session,
      })},
    '../../cloud/spark/lifecycle.cjs':require('../../src/cloud/spark/lifecycle.cjs'),
      '../../cloud/spark/model.cjs':{...require('../../src/cloud/spark/model.cjs'),makeIntent:(row,uid,id,changes)=>
        require('../../src/cloud/spark/model.cjs').makeIntent(row,uid,id,{...changes})},
      '../../cloud/spark/taskNotes.cjs':require('../../src/cloud/spark/taskNotes.cjs'),
      '../../cloud/spark/timeInput.cjs':require('../../src/cloud/spark/timeInput.cjs'),
    }});
    const render=()=>h.render('default',{uid:'alice'});
    const button=label=>control(render(),label);
    const press=label=>button(label).props.onPress();
    const input=label=>nodes(render()).find(node=>node.props.accessibilityLabel===label);
    await press('Find my demo projects');
    await press('Editable');
    for(const [row,title] of [['Original','Matched'],['Second','Second queued']]){
      press(row);
      input('Edit task title').props.onChangeText(title);
      await press('Save task');
    }
    const secondIntent=queue[1].intent;
    await press('Sync queued edits (2)');
    assert.equal(queue[0].state,'review');
    await press('Read shared version');
    press('Third');
    input('Edit task title').props.onChangeText('Unrelated draft');
    const resolving=press('Reapply queued edit');
    await Promise.resolve();
    if(timing==='before') deliver(page(confirmed));
    if(timing==='denied') deny({code:'permission-denied'});
    finish();
    await resolving;
    assert.equal(queue.length,1);
    assert.equal(queue[0].intent,secondIntent);
    assert.deepEqual([listens,reads,flushes],[1,1,1]);
    if(timing==='denied') {
      deliver(page(confirmed));
      assert.equal(button('Matched'),undefined);
      assert.equal(input('Edit task title'),undefined);
      return;
    }
    assert.equal(input('Edit task title').props.value,'Unrelated draft');
    assert.equal(button('Second queued').props.disabled,true);
    if(timing==='after') {
      assert.equal(button('Original').props.disabled,true);
      assert.ok(nodes(render()).some(node=>node.props.children==='Waiting for confirmed task'));
      for(const metadata of [{fromCache:true},{hasPendingWrites:true}]) {
        deliver(page(confirmed,metadata));
        assert.equal(button('Original').props.disabled,true);
      }
      deliver(page(confirmed));
    }
    assert.equal(button('Matched').props.disabled,false);
    press('Matched');
    input('Task description').props.onChangeText('Later edit');
    await press('Save task');
    assert.equal(queue[1].intent.baseRevision,2);
    assert.deepEqual(queue[1].intent.before,{description:'Before'});
    assert.deepEqual(queue[1].intent.desired,{description:'Later edit'});
    assert.deepEqual([listens,reads,flushes],[1,1,1]);
  });
}

test('archived shared task history stays selectable and restore waits for the open listener', {skip:unavailable}, async()=>{
  const {screenHarness,control}=harness;
  const archived={id:'task',projectId:'p',editVersion:1,revision:2,title:'Work',priority:'Low',status:'Backlog',
    lifecycle:{state:'tombstoned',epoch:1}};
  const restored={...archived,revision:3,lifecycle:{state:'active',epoch:2}};
  const queue=[];
  let deliver, listeners=0, intent;
  const session={
    listenPage(next){listeners++;deliver=next;next({rows:[archived]});},
    close:async()=>{}, journal:()=>queue,
    async enqueue(value){intent=value;queue.push({intent,state:'pending'});},
    async flushOne(){queue.shift();return {outcome:'write',confirmedRevision:3};},
  };
  const h=screenHarness('src/screens/workspace/SparkCollaboration.js',{}, {globals:{process:{env:{}}},mocks:{
    'expo-crypto':{randomUUID:()=> 'restore-task'},'expo-clipboard':{},
    '../../cloud/spark/client':{openSparkCollaboration:()=>({
      listProjects:async()=>({rows:[{id:'p',name:'Project',role:'owner',editVersion:1}]}),
      openTaskSync:async()=>session,
    })},
    '../../cloud/spark/lifecycle.cjs':require('../../src/cloud/spark/lifecycle.cjs'),
    '../../cloud/spark/model.cjs':require('../../src/cloud/spark/model.cjs'),
    '../../cloud/spark/taskNotes.cjs':require('../../src/cloud/spark/taskNotes.cjs'),
    '../../cloud/spark/timeInput.cjs':require('../../src/cloud/spark/timeInput.cjs'),
  }});
  const button=label=>control(h.render('default',{uid:'alice'}),label);
  const press=label=>button(label).props.onPress();
  await press('Find my demo projects');
  await press('Project');
  press('Archived task · Work');
  assert.equal(button('Save task'),undefined);
  await press('Restore task');
  assert.equal(intent.kind,'restore');
  assert.equal(intent.epoch,1);
  assert.equal(button('Archived task · Work').props.disabled,true);
  deliver({rows:[restored],fromCache:true});
  assert.equal(button('Work'),undefined);
  deliver({rows:[archived]});
  assert.equal(button('Archived task · Work').props.disabled,true);
  deliver({rows:[restored]});
  press('Work');
  assert.ok(button('Save task'));
  assert.equal(listeners,1);
});

function correctionScreen({live=false,personal=false,storage,cloud,project, row, refresh, timeOnly=false, retainDraft, flushOne, grant, outbox}) {
  const {screenHarness,control,nodes}=harness;
  const observed=[], queue=[], enqueued=[];
  let opens=0, listens=0, mutations=0, deliver, cache;
  const active={
    observeProject: value=>observed.push(value),
    listenPage(next,error,options){cache=options.onCache;listens++;deliver=next;next({rows:row?[row]:[]});},
    close:async()=>{},journal:()=>queue,
    async enqueue(intent){enqueued.push(intent);queue.push({intent,state:'pending'});},
    async flushOne(){
      const next=queue[0];
      next.state='attempted';
      const result=await flushOne?.(next.intent)??{outcome:'write'};
      queue.shift();
      return result;
    },
    retainDraft, listTime:async()=>({rows:[]}),listComments:async()=>({rows:[]}),
  };
  if(outbox)Object.assign(active,{journal:outbox.snapshot,enqueue:outbox.enqueue,flushOne:outbox.flushOne});
  const api={
    listProjects:async()=>({rows:[project,{id:'other',name:'Other',role:'viewer'}]}),
    openProject:async()=>{opens++;return refresh?.();},
    openTaskSync:async()=>active, grant,...cloud,
  };
  const h=screenHarness('src/screens/workspace/SparkCollaboration.js',{}, {globals:{process:{env:{EXPO_PUBLIC_MILVAYO_SHARED_LIVE_TEST:String(live)}}},mocks:{
    'expo-crypto':{randomUUID:()=> 'correction-'+(++mutations)},'expo-clipboard':{setStringAsync:async()=>true},
    '../../cloud/spark/client':{openSparkCollaboration:()=>api},
    '../../cloud/spark/ownedWorkspace.cjs':require('../../src/cloud/spark/ownedWorkspace.cjs'),
    '../../cloud/spark/lifecycle.cjs':require('../../src/cloud/spark/lifecycle.cjs'),
    '../../cloud/spark/model.cjs':{...require('../../src/cloud/spark/model.cjs'),makeIntent:(base,uid,id,changes)=>
      require('../../src/cloud/spark/model.cjs').makeIntent(base,uid,id,{...changes})},
    '../../cloud/spark/taskNotes.cjs':require('../../src/cloud/spark/taskNotes.cjs'),
    '../../cloud/spark/timeInput.cjs':require('../../src/cloud/spark/timeInput.cjs'),
  }});
  const render=(uid='alice')=>h.render('default',{uid,timeOnly,personal,storage});
  const button=label=>control(render(),label);
  const press=label=>button(label).props.onPress();
  const input=label=>nodes(render()).find(node=>node.props.accessibilityLabel===label);
  return {button,press,input,render,observed,enqueued,cache:()=>cache(),deliver:page=>deliver(page),counts:()=>[opens,listens]};
}

for(const editVersion of [undefined,1]) {
  test('directory observes the archived root and caches exact restore and archive receipts · '+editVersion,{skip:unavailable},async()=>{
    const project={id:'p',name:'Fixture',role:'owner',editVersion,lifecycle:{state:'tombstoned',epoch:1,revision:2}};
    const ui=correctionScreen({project,flushOne:intent=>({outcome:intent.kind==='restore'?'duplicate':'write',confirmedRevision:intent.revision+1})});
    await ui.press('Find my demo projects');
    await ui.press('Fixture · Archived');
    assert.equal(ui.observed[0].lifecycle.epoch,1);
    assert.equal(ui.button('Create task'),undefined);
    await ui.press('Restore project');
    assert.equal(ui.enqueued[0].epoch,1);
    assert.equal(ui.enqueued[0].revision,2);
    await ui.press('Fixture');
    assert.equal(ui.observed.at(-1).lifecycle.epoch,2);
    await ui.press('Archive project');
    assert.equal(ui.enqueued[1].epoch,2);
    assert.equal(ui.enqueued[1].revision,3);
    assert.ok(ui.button('Other'));
    assert.deepEqual(ui.counts(),[0,2]);
  });
}

for(const group of ['typed','edit','create','comment','time']) {
  for(const start of [0,2]) {
    test('draft cannot cross a root generation · '+group+' from '+start,{skip:unavailable},async()=>{
      const editVersion=group==='typed'?1:undefined;
      const project={id:'p',name:'Fixture',role:'owner',editVersion,...(start?{lifecycle:{state:'active',epoch:start,revision:start+1}}:{})};
      const row={protocol:1,id:'task',projectId:'p',revision:1,title:'Base',priority:'Low',status:'Backlog',description:'Base description',editVersion};
      const saved=[];
      let epoch=start, rejectSave=true;
      const ui=correctionScreen({project,row,refresh:async()=>({role:'owner',editVersion,lifecycle:{state:epoch%2?'tombstoned':'active',epoch,revision:epoch+1}}),
        async retainDraft(items){if(rejectSave)throw Error('Disk full');saved.push(...items);}});
      const fields={typed:'Task description',edit:'Edit task title',create:'New task title',comment:'Task comment',time:'Time entry note'};
      const send={typed:'Save task',edit:'Save task',create:'Create task',comment:'Post comment',time:'Log my time'};
      await ui.press('Find my demo projects');
      await ui.press('Fixture');
      if(group!=='create')ui.press('Base');
      ui.input(fields[group]).props.onChangeText('Original draft');
      if(group==='typed'){ui.input('Edit task title').props.onChangeText('Edited title');ui.press('High');ui.press('Done');}
      if(start===0){epoch=1;await ui.press('Refresh project access');}
      epoch=start+2;
      await ui.press('Refresh project access');
      assert.equal(ui.input(fields[group]).props.value,'Original draft');
      assert.equal(ui.button(send[group]).props.disabled,true);
      assert.equal(ui.button('Other').props.disabled,true);
      await ui.press('Save original draft for review');
      assert.ok(ui.button('Discard original draft'));
      rejectSave=false;
      await ui.press('Save original draft for review');
      assert.equal(saved.length,1);
      assert.equal(saved[0].projectEpoch??0,start);
      assert.equal(ui.enqueued.length,0);
      assert.deepEqual(ui.counts(),[start===0?2:1,1]);
    });
  }
}

test('task-only generation changes block saved draft without using cached frames, and a fresh draft uses restored epoch', {skip:unavailable},async()=>{
  const row={protocol:1,id:'task',projectId:'p',revision:1,title:'Base',priority:'Low'};
  const ui=correctionScreen({project:{id:'p',name:'Fixture',role:'owner'},row});
  await ui.press('Find my demo projects');
  await ui.press('Fixture');
  ui.press('Base');
  ui.input('Edit task title').props.onChangeText('Old draft');
  const changed={...row,revision:3,lifecycle:{state:'active',epoch:2}};
  ui.deliver({rows:[changed],fromCache:true});
  assert.equal(ui.button('Save task').props.disabled,false);
  ui.deliver({rows:[changed]});
  assert.equal(ui.button('Save task').props.disabled,true);
  assert.equal(ui.input('Edit task title').props.value,'Old draft');
  ui.press('Discard original draft');
  ui.press('Base');
  ui.input('Edit task title').props.onChangeText('Fresh draft');
  await ui.press('Save task');
  assert.equal(ui.enqueued[0].taskEpoch,2);
  assert.equal(ui.enqueued[0].desired.title,'Fresh draft');
});

test('manual cold and cached opens, unknown refresh and account switch preserve project scope', {skip:unavailable},async()=>{
  let result={role:'owner',lifecycle:{state:'active',epoch:2,revision:3}};
  const ui=correctionScreen({project:{id:'p',name:'Fixture',...result},refresh:async()=>{
    if(!result)throw Error('Unavailable');
    return result;
  }});
  ui.input('Demo project ID').props.onChangeText('p');
  await ui.press('Open demo project');
  assert.equal(ui.observed.at(-1).lifecycle.epoch,2);
  assert.deepEqual(ui.counts(),[1,1]);
  await ui.press('Find my demo projects');
  await ui.press('Open demo project');
  assert.deepEqual(ui.counts(),[1,2]);
  result={role:'owner',lifecycle:{state:'tombstoned',epoch:1,revision:2}};
  await ui.press('Refresh project access');
  assert.equal(ui.observed.at(-1).lifecycle.epoch,2);
  result=null;
  await ui.press('Refresh project access');
  assert.equal(ui.button('Archive project'),undefined);
  assert.equal(ui.button('Create task'),undefined);
  assert.equal(ui.render('other-owner'),null);
});

test('membership changes require explicit refresh for the next root transition revision', {skip:unavailable},async()=>{
  const ui=correctionScreen({
    project:{id:'p',name:'Fixture',role:'owner',revision:2},
    grant:async()=>({outcome:'write'}),
    refresh:async()=>({role:'owner',revision:3}),
    flushOne:()=>({outcome:'write',confirmedRevision:4}),
  });
  await ui.press('Find my demo projects');
  await ui.press('Fixture');
  ui.input('Member account ID').props.onChangeText('peer');
  await ui.press('Set member role');
  assert.equal(ui.button('Archive project').props.disabled,true);
  await ui.press('Refresh project access');
  await ui.press('Archive project');
  assert.equal(ui.enqueued[0].revision,3);
  assert.deepEqual(ui.counts(),[1,1]);
});

test('ambiguous root acknowledgement blocks active commands until exact replay restores projection', {skip:unavailable},async()=>{
  let first=true;
  const ui=correctionScreen({
    project:{id:'p',name:'Fixture',role:'owner'},
    flushOne(intent){
      if(first){first=false;throw Error('Acknowledgment unknown');}
      assert.equal(intent.kind,'tombstone');
      return {outcome:'duplicate',confirmedRevision:2};
    },
  });
  await ui.press('Find my demo projects');
  await ui.press('Fixture');
  await ui.press('Archive project');
  assert.equal(ui.button('Archive project'),undefined);
  assert.equal(ui.button('Create task'),undefined);
  assert.equal(ui.enqueued[0].epoch,0);
  await ui.press('Retry queued edits (1)');
  assert.ok(ui.button('Restore project'));
  assert.equal(ui.observed.at(-1).lifecycle.epoch,1);
  assert.equal(ui.enqueued.length,1);
});

async function dismissalScreen({timeOnly=false}={}) {
  const {screenHarness,control,nodes,text}=harness;
  const {openTaskSync}=require('../../src/cloud/spark/taskSync.cjs');
  const {createBackEvents}=require('../../src/app/navigation/backEvents.cjs');
  const model=require('../../src/cloud/spark/model.cjs');
  const projectId='demo-milvayo-spark', pid='dismissal-project';
  const root={id:pid,role:'owner',name:'Shared project'};
  let auth={status:'verified',account:{uid:'alice'}}, rootRecord=root;
  const authListeners=new Set(), files=new Map(), copied=[];
  const calls={reads:0,transactions:0,writes:0,deletes:0,listeners:0,stops:0,rootBack:0,localSaves:0};
  let saveHook, mutation=0, editorNode, editorTree, tree, backCleanup, sheetClose;
  const controller={
    getState:()=>auth,
    subscribe(fn){authListeners.add(fn);return ()=>authListeners.delete(fn);},
    captureVerifiedScope(){
      const uid=auth.account.uid;
      return {uid,projectId,key:uid,assertCurrent(){
        if(auth.status!=='verified'||uid!==auth.account?.uid)throw Error('Account changed');
      }};
    },
  };
  const sdk={
    doc:(_, ...parts)=>parts.join('/'), collection:(_, ...parts)=>parts.join('/'),
    documentId:()=> '__name__', orderBy:()=>null, query:()=>null, limit:()=>null,
    async getDocFromServer(){calls.reads++;return {data:()=>({...rootRecord,protocol:1,ownerUid:auth.account.uid})};},
    onSnapshot(_query,_opts,next){
      calls.listeners++;
      const data=model.makeTask(pid,'task','alice','Original task','Low','created');
      next({metadata:{fromCache:false,hasPendingWrites:false},docs:[{data:()=>data}]});
      return ()=>{calls.stops++;};
    },
    runTransaction(){calls.transactions++;throw Error('Unexpected transaction');},
    setDoc(){calls.writes++;throw Error('Unexpected write');},
    deleteDoc(){calls.deletes++;throw Error('Unexpected delete');},
  };
  const db={app:{options:{projectId}}};
  const storage={
    getItem:key=>files.get(key),
    async setItem(key,value){
      calls.localSaves++;
      await saveHook?.();
      files.set(key,value);
    },
  };
  const makePilot=()=>require('../../src/cloud/spark/transport.cjs').createSparkPilot({db,sdk,uid:auth.account.uid,projectId});
  const api={
    listProjects:async()=>({rows:[root]}),
    openProject:pid=>makePilot().openProject(pid),
    openTaskSync:(pid,editVersion)=>openTaskSync({controller,db,sdk,storage,projectId:pid,editVersion}),
  };
  const launcher=screenHarness('src/screens/workspace/SharedWork.js',{}, {trackEffects:true,mocks:{
    '../../cloud/auth/client':{getSparkAccount:()=>({emulator:true,controller})},
    './SparkCollaboration':'SparkCollaboration','./ProjectPublication':'ProjectPublication',
  }});
  const editor=screenHarness('src/screens/workspace/SparkCollaboration.js',{}, {trackEffects:true,globals:{process:{env:{}}},mocks:{
    'expo-crypto':{randomUUID:()=> 'dismissal-'+(++mutation)},
    'expo-clipboard':{setStringAsync:async payload=>{copied.push(JSON.parse(payload));return true;}},
    '../../cloud/spark/client':{openSparkCollaboration:()=>api},
    '../../cloud/spark/lifecycle.cjs':require('../../src/cloud/spark/lifecycle.cjs'),
    '../../cloud/spark/model.cjs':{...model,makeIntent:(base,uid,id,fields)=>model.makeIntent(base,uid,id,{...fields})},
    '../../cloud/spark/taskNotes.cjs':require('../../src/cloud/spark/taskNotes.cjs'),
    '../../cloud/spark/timeInput.cjs':require('../../src/cloud/spark/timeInput.cjs'),
  }});
  const back=createBackEvents();
  back.setRoot(()=>{calls.rootBack++;return true;});
  const sheetRenderer=screenHarness('src/ui/uiLayout.js',{}, {mocks:{
    '../components/notice/InlineNotice':'InlineNotice',
    '../app/navigation/useBackNavigation':{useBackDismiss(visible,onClose){sheetClose=visible?onClose:null;}},
  }});
  function render(){
    tree=launcher.render('default',{timeOnly});
    const next=nodes(tree).find(node=>node.type==='SparkCollaboration');
    if(editorNode&&(!next||next.key!==editorNode.key))editor.unmount();
    editorNode=next;
    editorTree=next?editor.render('default',next.props):null;
    const sheet=nodes(tree).find(node=>node.type==='Sheet');
    if(sheet){
      const content=sheetRenderer.render('Sheet',sheet.props);
      if(!backCleanup)backCleanup=back.add(()=>sheetClose());
      return {sheet,content};
    }
    backCleanup?.();
    backCleanup=null;
    return {};
  }
  async function press(label){
    render();
    return (control(editorTree,label)??control(tree,label)).props.onPress();
  }
  function input(label){
    render();
    return nodes(editorTree).find(node=>node.props.accessibilityLabel===label);
  }
  render();
  await press(timeOnly?'Shared time entries':'Shared tasks');
  await press('Find my demo projects');
  await press('Shared project');
  return {
    render,press,input,calls,copied,back,
    display:()=>{render();return text(tree);},
    async stale(){
      rootRecord={...root,revision:3,lifecycle:{state:'active',epoch:2}};
      await press('Refresh project access');
    },
    switchAccount(uid){
      auth=uid?{status:'verified',account:{uid}}:{status:'guest'};
      for(const fn of [...authListeners])fn(auth);
      render();
    },
    setSaveHook(fn){saveHook=fn;},
    journal:()=>[...files.values()].flatMap(value=>JSON.parse(value)),
    guard:()=>editorNode?.props.dismissalGuard,
  };
}

test('shared sheet closes normally and a stale draft blocks every ordinary dismissal path', {skip:unavailable}, async()=>{
  const ui=await dismissalScreen();
  await ui.press('Done');
  assert.equal(ui.render().sheet,undefined);
  await ui.press('Shared tasks');
  await ui.press('Find my demo projects');
  await ui.press('Shared project');
  await ui.press('Original task');
  ui.input('Edit task title').props.onChangeText('Unsaved task draft');
  await ui.stale();
  const before={...ui.calls};
  for(let repeat=0;repeat<2;repeat++){
    await ui.press('Done');
    const {sheet,content}=ui.render();
    assert.ok(sheet);
    sheet.props.onClose();
    const {nodes,control}=harness;
    control(content,'Close Shared tasks').props.onPress();
    control(content,'Dismiss Shared tasks').props.onPress();
    nodes(content).find(node=>node.type==='Modal').props.onRequestClose();
    const surface=nodes(content).find(node=>node.props.onAccessibilityEscape);
    surface.props.onAccessibilityEscape();
    surface.props.onTouchStart({nativeEvent:{touches:[{pageX:10,pageY:10}]}});
    surface.props.onTouchEnd({nativeEvent:{changedTouches:[{pageX:10,pageY:150}]}});
    assert.equal(ui.back.dispatch(),true);
    assert.equal(ui.input('Edit task title').props.value,'Unsaved task draft');
  }
  assert.match(ui.display(),/Save the draft for review or discard it/);
  assert.deepEqual(ui.calls,before);
  assert.deepEqual(ui.journal(),[]);
  await ui.press('Copy original draft');
  assert.equal(ui.copied[0].task.title,'Unsaved task draft');
  assert.equal(ui.copied[0].projectEpoch,0);
  assert.equal(ui.copied[0].taskEpoch,0);
  assert.equal(ui.copied[0].projectId,"dismissal-project");
  assert.equal(ui.copied[0].taskId,"task");
  await ui.press('Done');
  assert.ok(ui.render().sheet);
  await ui.press('Discard original draft');
  ui.render().sheet.props.onClose();
  assert.equal(ui.render().sheet,undefined);
});

test('stale retention keeps dismissal blocked during storage and after failure, then releases after exact journal save', {skip:unavailable}, async()=>{
  const ui=await dismissalScreen();
  await ui.press('Original task');
  ui.input('Edit task title').props.onChangeText('Original intent');
  await ui.stale();
  const before={...ui.calls};
  ui.setSaveHook(()=>{throw Error('Disk full');});
  await ui.press('Save original draft for review');
  await ui.press('Done');
  assert.equal(ui.input('Edit task title').props.value,'Original intent');
  assert.deepEqual(ui.journal(),[]);
  let release,started;
  const saving=new Promise(resolve=>{started=resolve;});
  ui.setSaveHook(()=>new Promise(resolve=>{release=resolve;started();}));
  const commit=ui.press('Save original draft for review');
  await saving;
  ui.render().sheet.props.onClose();
  assert.ok(ui.render().sheet);
  assert.deepEqual(ui.journal(),[]);
  release();
  await commit;
  const [row]=ui.journal();
  assert.deepEqual(row.intent,{projectId:'dismissal-project',taskId:'task',actor:'alice',
    mutationId:'dismissal-2',baseRevision:1,before:{title:'Original task'},desired:{title:'Original intent'}});
  assert.equal(row.state,'review');
  assert.equal(row.error,'stale-lifecycle');
  assert.deepEqual(ui.calls,{...before,localSaves:before.localSaves+2});
  await ui.press('Done');
  assert.equal(ui.render().sheet,undefined);
});

for(const [label,value,timeOnly] of [
  ['New task title','Unsaved new task',false],
  ['Task comment','Unsaved comment',false],
  ['Time entry note','Unsaved time note',true],
]) {
  test('dismissal keeps '+label+' until explicitly discarded', {skip:unavailable}, async()=>{
    const ui=await dismissalScreen({timeOnly});
    if(label!=='New task title')await ui.press('Original task');
    ui.input(label).props.onChangeText(value);
    await ui.stale();
    const before={...ui.calls};
    await ui.press('Done');
    ui.render().sheet.props.onClose();
    assert.equal(ui.input(label).props.value,value);
    assert.deepEqual(ui.calls,before);
    assert.deepEqual(ui.journal(),[]);
    await ui.press('Discard original draft');
    await ui.press('Done');
    assert.equal(ui.render().sheet,undefined);
  });
}

test('account replacement closes the guarded editor and releases its session', {skip:unavailable}, async()=>{
  const ui=await dismissalScreen();
  await ui.press('Original task');
  ui.input('Edit task title').props.onChangeText('Private draft');
  await ui.stale();
  const guard=ui.guard();
  const oldClose=ui.render().sheet.props.onClose;
  await ui.press('Done');
  assert.ok(guard.current.blocks());
  ui.switchAccount('bob');
  assert.equal(guard.current,null);
  assert.equal(ui.render().sheet,undefined);
  await Promise.resolve();
  assert.equal(ui.calls.stops,1);
  assert.deepEqual(ui.journal(),[]);
  await ui.press('Shared tasks');
  oldClose();
  assert.ok(ui.render().sheet);
  assert.equal(ui.input('Edit task title'),undefined);
  await ui.press('Done');
  assert.equal(ui.render().sheet,undefined);
  ui.switchAccount(null);
  assert.equal(ui.render().sheet,undefined);
});

test('another task save pauses behind a failed send until one deliberate Retry', {skip:unavailable},async()=>{
  const sent=[];
  const outbox=await require('../../src/cloud/spark/outbox.cjs').openOutbox({
    uid:'alice',projectId:'p',storage:{getItem:()=>null,setItem:()=>{}},
    transport:{create(intent){
      sent.push(intent);
      if(sent.length===1)throw Object.assign(Error('synthetic-token'),{code:'resource-exhausted'});
      return {outcome:'duplicate'};
    }}
  });
  const ui=correctionScreen({project:{id:'p',name:'Fixture',role:'owner'},outbox});
  await ui.press('Find my demo projects');await ui.press('Fixture');
  for(const title of ['First','Second']){
    ui.input('New task title').props.onChangeText(title);
    await ui.press('Create task');
    const message=harness.text(ui.render());
    assert.match(message,/Sync paused/);
    assert.doesNotMatch(message,/synthetic-token|acknowledged/);
  }
  ui.deliver({rows:[]});ui.render();
  assert.equal(sent.length,1);
  assert.deepEqual(outbox.snapshot().map(row=>row.state),['attempted','pending']);
  const retry=ui.button('Retry queued edits (2)').props.onPress;
  await Promise.all([retry(),retry()]);
  assert.deepEqual(sent,[sent[0],sent[0]]);
  assert.equal(outbox.snapshot()[0].intent.desired.title,'Second');
});

test('C10 account sheet defers activation, preserves local access and sanitizes provider conflicts', {skip:unavailable},async()=>{
 const {screenHarness,control,text}=harness;
 let active=false,local=0,notify,providerCode='auth/account-exists-with-different-credential';
 const calls=[];
 const controller={
  subscribe(fn){notify=fn;return ()=>{};},
  getState:()=>({status:'guest',googleAvailable:true,appleAvailable:true}),
  async google(){calls.push('google');throw Object.assign(Error('private-provider-payload'),{code:providerCode});},
  async apple(){calls.push('apple');throw Error('private-apple-payload');},
  async resendVerification(){calls.push('resend');},
  async refreshVerification(){calls.push('refresh');notify({status:'verified',account:{uid:'a',verified:true}});return true;},
  async signOut(){calls.push('logout');notify(controller.getState());return true;}
 };
 const h=screenHarness('src/screens/workspace/SparkAccount.js',{}, {trackEffects:true,mocks:{
  '../../cloud/auth/client':{getSparkAccount:()=>active?{controller,target:{live:true}}:{inactive:true},activateAccount(){active=true;}}
 }});
 const render=()=>h.render('default',{onContinueLocal:()=>local++});
 const press=label=>control(render(),label).props.onPress();
 render();await press('Continue locally');assert.equal(local,1);assert.equal(active,false);
 await press('Sign in');render();
 await press('Create account');await press('Continue with Google');
 assert.match(text(render()),/existing account method/);
 assert.doesNotMatch(text(render()),/private-provider/);
 providerCode='auth/popup-closed-by-user';await press('Continue with Google');
 assert.match(text(render()),/cancelled/);
 await press('Continue with Apple');assert.doesNotMatch(text(render()),/private-apple/);
 notify({status:'unverified',account:{uid:'a',verified:false}});
 assert.match(text(render()),/Verify your email/);
 await press('Resend verification email');await press('I’ve verified my email');
 assert.match(text(render()),/Signed in/);
 await press('Sign out and continue locally');
 assert.deepEqual(calls,['google','google','apple','resend','refresh','logout']);
 notify({status:'guest',googleAvailable:false});
 assert.ok(!control(render(),'Continue with Google'));
 assert.match(text(render()),/unavailable here/);
 h.unmount();
});

test('hosted root blocks protected children through restoration, history and verification until verified',{skip:unavailable},()=>{
 const {screenHarness,text,nodes}=harness;
 for(const platform of ['android','web']){
  let state={status:'restoring'},notify;
  const client={target:{live:true},controller:{getState:()=>state,subscribe(fn){notify=fn;return ()=>{};}}};
  const h=screenHarness('src/screens/workspace/SparkAccount.js',{}, {platform,trackEffects:true,mocks:{
   '../../cloud/auth/client':{requiresAccount:()=>true,activateAccount:()=>client}
  }});
  const render=()=>h.render('AccountGate',{children:'private workspace'});
  assert.match(text(render()),/Restoring/);
  assert.ok(nodes(render()).some(n=>n.props.style?.maxWidth===420&&n.props.style.width==="100%"));
  assert.ok(nodes(render()).some(n=>n.props.style?.justifyContent==="center"&&n.props.style.flexDirection==="row"));
  for(const status of ['guest','unavailable','unverified','guest']){
   notify({status,account:status==='unverified'?{uid:'a',verified:false}:null});
   const tree=render();
   assert.ok(nodes(tree).some(n=>n.type==='SafeAreaView'));
   assert.ok(nodes(tree).some(n=>n.type==='KeyboardAvoidingView'));
   assert.doesNotMatch(text(tree),/private workspace/);
  }
  state={status:'verified',account:{uid:'a',verified:true}};
  notify({...state,offerPassword:true});
  assert.doesNotMatch(text(render()),/private workspace/);
  notify(state);
  assert.match(text(render()),/private workspace/);
  notify({...state,status:'offline'});
  assert.match(text(render()),/private workspace/);
  notify({status:'guest'});
  assert.doesNotMatch(text(render()),/private workspace/);
  h.unmount('AccountGate');
 }
});

test('hosted onboarding confirms password, preserves provider choice and security settings',{skip:unavailable},async()=>{
 const {screenHarness,text,nodes,control}=harness;
 let calls=0,skip=0;
 const controller={getState:()=>({status:'verified',account:{verified:true,email:'a@example.test'},canAddPassword:true}),
  subscribe:()=>()=>{},skipPassword(){skip++;},async addPassword(){calls++;}};
 const h=screenHarness('src/screens/workspace/SparkAccount.js',{}, {trackEffects:true,mocks:{
  '../../cloud/auth/client':{getSparkAccount:()=>({controller,target:{live:true}})}
 }});
 const render=()=>h.render('default',{hosted:true,onboarding:true});
 render();
 assert.match(text(render()),/a@example.test/);
 assert.equal(control(render(),'Create password').props.auth,true);
 const fields=nodes(render()).filter(n=>typeof n.type==='function'&&n.type.name==='PasswordField');
 assert.equal(fields.length,2);
 fields[0].props.onChangeText('password-one');
 fields[1].props.onChangeText('password-two');
 await control(render(),'Create password').props.onPress();
 assert.equal(calls,0);assert.match(text(render()),/must match/);
 control(render(),'Continue using Google only').props.onPress();
 assert.equal(skip,1);
 control(render(),'Add password').props.onPress();
 for(const field of fields)field.props.onChangeText('password-one');
 await control(render(),'Create password').props.onPress();
 assert.equal(calls,1);
 assert.ok(control(render(),'Sign out'));
 assert.ok(!control(render(),'Continue locally without an account'));
 h.unmount();
});

test('hosted task creation survives offline restart and resumes only pending work on a verified page',{skip:unavailable},async()=>{
  let saved=null;
  const sent=[], project={id:'p',name:'Fixture',role:'owner'};
  const open=async()=>{
    const outbox=await require('../../src/cloud/spark/outbox.cjs').openOutbox({
      uid:'alice',projectId:'p',storage:{getItem:()=>saved,setItem:(_,raw)=>{saved=raw;}},
      transport:{create(intent){
        sent.push(intent);
        if(sent.length===1)throw Object.assign(Error(),{code:'unavailable'});
        return {outcome:'duplicate'};
      }}
    });
    const ui=correctionScreen({live:true,project,outbox});
    await ui.press('Find approved project by ID');
    await ui.press('Fixture');
    return {ui,outbox};
  };
  const first=await open();
  first.ui.cache();
  first.ui.input('New task title').props.onChangeText('Offline task');
  await first.ui.press('Create task');
  assert.match(harness.text(first.ui.render()),/Offline or reconnecting/);
  const original=first.outbox.snapshot()[0];
  assert.equal(original.state,'pending');
  assert.equal(sent.length,0);
  const {ui,outbox}=await open();
  ui.render();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(sent,[original.intent]);
  ui.cache();ui.render();ui.deliver({rows:[]});
  assert.match(harness.text(ui.render()),/Retry required/);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(sent.length,1);
  await ui.press('Retry queued edits (1)');
  assert.deepEqual(sent,[original.intent,original.intent]);
  assert.equal(outbox.snapshot().length,0);
  assert.deepEqual(ui.counts(),[0,1]);
});

test('production defers Apple entry points without hiding linked status or Google', {skip:unavailable},()=>{
 const {screenHarness,control,text}=harness;
 let emit;
 const controller={subscribe(fn){emit=fn;return ()=>{};},getState:()=>({status:'guest',appleAvailable:true,googleAvailable:true})};
 const h=screenHarness('src/screens/workspace/SparkAccount.js',{},{
  globals:{process:{env:{NODE_ENV:'production'}}},
  mocks:{'../../cloud/auth/client':{getSparkAccount:()=>({controller,target:{live:true}})}}});
 const render=()=>h.render('default',{hosted:true});
 render();
 assert.ok(control(render(),'Continue with Google'));
 assert.equal(control(render(),'Continue with Apple'),undefined);
 const state={...controller.getState(),status:'verified',account:{verified:true,uid:'a'},methods:['password']};
 emit(state);
 assert.ok(control(render(),'Connect Google'));
 assert.equal(control(render(),'Connect Apple'),undefined);
 emit({...state,methods:['password','apple.com']});
 assert.match(text(render()),/Apple\s+· Linked/);
});

test('personal workspace creates once, resumes offline work without reopening sync and restores from a clean device',{skip:unavailable},async()=>{
 const {ownedId}=require('../../src/cloud/spark/ownedWorkspace.cjs');
 const pid=ownedId('alice');
 assert.notEqual(pid,ownedId('bob'));
 const turn=()=>new Promise(resolve=>setImmediate(resolve));
 let root,lookups=0,writes=0;
 const cloud={live:true,async listProjects({namedId}){
   assert.equal(namedId,pid);lookups++;
   if(!root)throw Object.assign(Error(),{code:'permission-denied'});
   return {rows:[root]};
 },async createProject(id,name){
   assert.equal(id,pid);assert.equal(root,undefined);
   root={id,name,role:'owner'};return root;
 }};
 const boot=async disk=>{
   const storage={getItem:key=>disk.get(key)??null,async setItem(key,v){disk.set(key,v);}};
   const outbox=await require('../../src/cloud/spark/outbox.cjs').openOutbox({
     storage,projectId:pid,uid:'alice',transport:{create(){writes++;return {outcome:'write'};}}
   });
   const ui=correctionScreen({live:true,personal:true,storage,cloud,outbox});
   ui.render();await turn();ui.render();await turn();
   return ui;
 };
 const disk=new Map();
 const ui=await boot(disk);
 ui.input('Cloud workspace name').props.onChangeText('My tasks');
 await ui.press('Create cloud workspace');
 assert.deepEqual(ui.counts(),[0,1]);
 assert.equal(ui.button('Set member role'),undefined);
 ui.cache();
 ui.input('New task title').props.onChangeText('Offline creation');
 await ui.press('Create task');
 assert.match(harness.text(ui.render()),/Offline creation/);
 assert.equal(writes,0);
 const resumed=await boot(disk);
 assert.deepEqual(resumed.counts(),[0,1]);
 assert.equal(writes,1);assert.equal(lookups,1);
 const fresh=await boot(new Map());
 assert.match(harness.text(fresh.render()),/My tasks/);
 assert.deepEqual(fresh.counts(),[0,1]);
 assert.equal(writes,1);assert.equal(lookups,2);
});
