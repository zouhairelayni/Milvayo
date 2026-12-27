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
