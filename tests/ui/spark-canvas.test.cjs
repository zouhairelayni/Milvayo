// /tests/ui/spark-canvas.test.cjs
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('../helpers/diagram-harness.cjs');
const {lifecycleHarness}=require('../helpers/lifecycle-harness.cjs');
const {nodes,control}=require('../helpers/screen-harness.cjs');
const stamp='2026-12-28T12:00:00.000Z';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const palette=new Proxy({},{get:(_,key)=>key});
const project={id:'p',name:'Project',role:'owner'};
const header={id:'b',projectId:'p',title:'Board',canvasVersion:1,state:'published',revision:1,
 createdAt:stamp,updatedAt:stamp};
const note={kind:'object',id:'a',projectId:'p',boardId:'b',canvasVersion:1,revision:1,
 createdAt:stamp,updatedAt:stamp,data:{type:'note',x:0,y:0,width:240,height:144,zIndex:0,
  locked:false,text:'Original',color:'',groupId:'',members:[],payload:''}};

function harness(role='owner', options={}){
 const h=lifecycleHarness();
 let onPage,onError,onBack,exits=0,closeCount=0,network=0,stored=[],copy='',beginSave,releaseSave,queue=[];
 const saveStarted=new Promise(resolve=>{beginSave=resolve;});
 const saveGate=new Promise(resolve=>{releaseSave=resolve;});
 const session={
  attach:()=>({project:{...project,role},header}),
  watchPage:(_cursor,onRows,fail)=>{onPage=onRows;onError=fail;},
  snapshot:()=>({journal:queue,awaiting:[]}),
  enqueue:async intent=>{await options.persist?.();stored.push(intent);queue=[{intent,state:'pending'}];},
  flushOne:async()=>{network++;const item=queue.shift();return {outcome:item?'write':'empty'};},
  async retainDraft(intent){beginSave();await saveGate;if(options.failSave)throw Error('Disk full');stored.push(intent);queue=[{intent,state:'review'}];},
  close:async()=>{closeCount++;},
 };
 const api={session:async()=>session,loadViewport:async()=>({x:32,y:32,scale:1}),saveViewport:async()=>{}};
 const shared=load('src/screens/canvas/SharedCanvas.js',{
  react:h.hooks,'react-native':{View:'View'},'../../ui/ui':palette,
  '../../app/navigation/useBackNavigation':{useBackDismiss(visible,fn){onBack=visible?fn:null;}},'../../cloud/auth/client':{},'../../cloud/spark/client':{},
  '../../canvas/importBoardFile':{},'./CanvasEditor':{__esModule:true,default:'CanvasEditor'},
  'expo-clipboard':{async setStringAsync(text){copy=text;}},
 },['SharedEditor']);
 const props={api,uid:'owner',project:{...project,role},header,onClose(){exits++;}};
 return {h,render:()=>h.render(shared.__test.SharedEditor,props),
  page:(rows,options={})=>onPage({rows,complete:true,invalid:[],...options}),
  stored,fail:()=>onError(Error('Access revoked')),back:()=>onBack?.(),get exits(){return exits;},get network(){return network;},get copy(){return copy;},get closed(){return closeCount;},
  saveStarted,releaseSave};
}
function editor(tree){return nodes(tree).find(node=>node.type==='CanvasEditor').props;}

test('shared Canvas retains the exact stale draft before dismissal and account cleanup',async()=>{
 const s=harness();
 s.render();
 await tick();
 s.page([note]);
 const old=editor(s.render());
 s.page([{...note,revision:2,data:{...note.data,text:'Updated elsewhere'}}]);
 const basis=old.shared.capture(old.board,['object-a']);
 let shown=editor(s.render());
 assert.equal(shown.shared.commit({type:'patch',id:'a',patch:{text:'Offline value'}},shown.board,basis),true);
 let tree=s.render();
 assert.equal(await editor(tree).shared.saveViewport({x:0,y:0,scale:1}),false);
 await control(tree,'Copy unsaved draft').props.onPress();
 assert.equal(JSON.parse(s.copy).rows[0].base.text,'Original');
 assert.equal(JSON.parse(s.copy).rows[0].desired.text,'Offline value');
 const saving=control(s.render(),'Save draft for review').props.onPress();
 await s.saveStarted;
 assert.equal(await editor(s.render()).shared.saveViewport({x:0,y:0,scale:1}),false);
 assert.equal(s.stored.length,0);
 s.releaseSave();
 await saving;
 assert.equal(s.network,0);
 assert.equal(s.stored[0].rows[0].revision,1);
 assert.equal(s.stored[0].rows[0].desired.text,'Offline value');
 assert.equal(await editor(s.render()).shared.saveViewport({x:0,y:0,scale:1}),true);
 s.h.unmount();
 assert.equal(s.closed,1);
});

test('viewer and incomplete Canvas views do not enqueue editor mutations',async()=>{
 for(const [role,complete] of [['viewer',true],['owner',false]]){
  const s=harness(role);
  s.render();
  await tick();
  s.page([note],{complete});
  const shown=editor(s.render());
  assert.equal(shown.shared.commit({type:'patch',id:'a',patch:{text:'Denied'}},shown.board),false);
  assert.deepEqual(s.stored,[]);
  assert.equal(s.network,0);
  s.h.unmount();
 }
});

test('listener failure removes board content and guards every fallback dismissal until local review is durable',async()=>{
 const s=harness();
 s.render();
 await tick();
 s.page([note]);
 const old=editor(s.render());
 const basis=old.shared.capture(old.board,['object-a']);
 old.shared.draftReader.current=()=>[{basis,command:{type:'patch',id:'a',patch:{text:'Private unsaved'}}}];
 s.fail();
 let tree=s.render();
 assert.equal(nodes(tree).some(node=>node.type==='CanvasEditor'),false);
 control(tree,'Back to shared boards').props.onPress();
 s.back();
 assert.equal(s.exits,0);
 await control(s.render(),'Copy unsaved draft').props.onPress();
 assert.equal(JSON.parse(s.copy)[0].rows[0].desired.text,'Private unsaved');
 const saving=control(s.render(),'Save draft for review').props.onPress();
 await s.saveStarted;
 s.back();
 assert.equal(s.exits,0);
 s.releaseSave();
 await saving;
 s.render();
 s.back();
 assert.equal(s.exits,1);
 assert.equal(s.network,0);
});

test('listener failure and local storage failure preserve the private draft until explicit discard',async()=>{
 const s=harness('owner',{failSave:true});
 s.render();
 await tick();
 s.page([note]);
 const old=editor(s.render());
 old.shared.draftReader.current=()=>[{basis:old.shared.capture(old.board,['object-a']),
  command:{type:'patch',id:'a',patch:{text:'Still here'}}}];
 s.fail();
 const saving=control(s.render(),'Save draft for review').props.onPress();
 await s.saveStarted;
 s.releaseSave();
 await saving;
 s.render();
 s.back();
 assert.equal(s.exits,0);
 await control(s.render(),'Copy unsaved draft').props.onPress();
 assert.equal(JSON.parse(s.copy)[0].rows[0].desired.text,'Still here');
 control(s.render(),'Discard unsaved draft').props.onPress();
 s.render();
 s.back();
 assert.equal(s.exits,1);
 assert.equal(s.network,0);
});

test('shared transform receipt binds the exact intent to local durability and rejects storage failure',async()=>{
 for(const fail of [false,true]){
  let settle;
  const storage=new Promise((resolve,reject)=>{settle=fail?()=>reject(Error('Disk full')):resolve;});
  const s=harness('owner',{persist:()=>storage});
  s.render();
  await tick();
  s.page([note]);
  const old=editor(s.render());
  const basis=old.shared.capture(old.board,['object-a']);
  const receipt=old.shared.commit({type:'move',ids:['a'],dx:30,dy:0},old.board,basis,true);
  assert.match(receipt.mutationId,/canvas-op/);
  assert.equal(s.network,0);
  assert.equal(s.stored.length,0);
  assert.equal(await old.shared.saveViewport(old.board.viewport),false);
  settle();
  const result=await receipt.persistence;
  assert.equal(result.accepted,!fail);
  if(fail){
   await control(s.render(),'Copy unsaved draft').props.onPress();
   assert.equal(JSON.parse(s.copy).mutationId,receipt.mutationId);
   assert.equal(s.network,0);
  }else{
   assert.equal(s.stored[0].mutationId,receipt.mutationId);
   assert.equal(s.stored[0].rows[0].desired.x,30);
  }
 }
});

test('Canvas input handlers submit original record and header bases after listener updates',()=>{
 const {setup}=require('../helpers/canvas-editor-harness.cjs');
 const {projectBoard,captureEditBasis}=require('../../src/cloud/spark/canvasModel.cjs');
 const second={...note,id:'b',data:{...note.data,x:300}};
 const edge={...note,kind:'connector',id:'edge',data:{from:'a',to:'b',label:'Original label',style:'curve',arrow:false,color:''}};
 const thread={...note,kind:'thread',id:'thread',data:{objectId:'a',x:0,y:0,resolved:false}};
 const original=new Map([['object-a',note],['object-b',second],['connector-edge',edge],['thread-thread',thread]]);
 const board=projectBoard(header,original,{x:32,y:32,scale:1}).board;
 let current=original, parent=header;
 const commands=[];
 const shared={capture:(view,targets)=>captureEditBasis({project,header:parent,records:current,complete:true},view,targets,'owner',{}),
  commit(command,_board,basis,gesture){commands.push({command,basis,gesture});return true;}};
 function inspect(s){
  s.part('Surface').onSelect('a');s.render();
  s.part('CanvasContextToolbar').onMore();s.render();
 }
 const input=(tree,label)=>nodes(tree).find(node=>node.props?.accessibilityLabel===label).props;
 const update=()=>{
  current=new Map([...original].map(([key,row])=>[key,{...row,revision:2}]));
  parent={...header,revision:2};
 };
 function verify(key,run){
  current=original;parent=header;
  const s=setup({initialBoard:board,shared});
  run(s);
  const {basis}=commands.at(-1);
  assert.equal(basis.header.revision,1);
  if(key)assert.equal(basis.records.get(key).revision,1);
 }
 verify('object-a',s=>{
  inspect(s);
  input(s.render(),'Canvas object text').onChangeText('Inspector edit');
  update();s.render();s.press('Save text');
 });
 verify('connector-edge',s=>{
  s.part('Surface').onEditEdge('edge');s.render();
  s.part('CanvasContextToolbar').onStyle();
  input(s.render(),'Connection label').onChangeText('New label');
  update();s.render();s.press('Save');
 });
 verify(null,s=>{
  s.header.chrome.props.onMore();s.render();
  s.press('Board settings');
  input(s.render(),'Canvas title').onChangeText('New board title');
  update();s.render();s.press('Rename canvas');
 });
 verify('object-a',s=>{
  s.part('Surface').onEditObject('a',{x:5,y:5});s.render();
  s.part('CanvasInlineEditor').onChange('Inline draft');
  update();s.render();s.part('CanvasInlineEditor').onDone();
 });
 verify('thread-thread',s=>{
  s.tool('more');s.render();s.press('Comments');
  input(s.render(),'Reply to Canvas thread').onChangeText('Reply draft');
  update();s.render();s.press('Send reply');
 });
 verify('object-a',s=>{
  s.part('Surface').onSelect('a');s.render();
  s.tool('more');s.render();s.press('Comments');
  input(s.render(),'Canvas comment').onChangeText('Comment draft');
  update();s.render();s.press('Add comment');
 });
 for(const type of ['move','resize'])verify('object-a',s=>{
  const surface=s.part('Surface');
  surface.onTransformStart(3,['a']);
  update();s.render();
  const gesture={operation:3,boxes:[{...board.objects[0]}]};
  if(type==='move')s.part('Surface').onMove(['a'],12,14,gesture);
  else s.part('Surface').onResize('a',300,190,gesture);
  assert.equal(commands.at(-1).gesture,true);
 });
});
