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
    '../../cloud/spark/model.cjs':{makeIntent:(base,uid,id,changes)=>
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
      '../../cloud/spark/model.cjs':{makeIntent:(row,uid,id,changes)=>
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
