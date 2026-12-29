// /tests/gestures/canvas-transform.test.cjs
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{beginTransform,reconcileGeometry,acknowledgeTransform,cancelTransform}=require('../../src/canvas/transform.cjs'),{previewBox,connectorPath}=require('../../src/canvas/interaction.cjs');
test('drag ledger never adds a delta twice or flashes old coordinates through delayed React commits',()=>{
 for(const type of ['note','shape','card','frame','diagram','linked'])for(const scale of [.18,.4,1,2.5]){
  const a={id:'a',type,x:20,y:40,width:200,height:100},b={...a,id:'b',x:500},objects=[a,b];let state=beginTransform(null,objects,0,'move',['a']);state={...state,dx:80/scale,dy:30/scale};const target=previewBox(a,state),path=connectorPath(a,b,state);
  state=reconcileGeometry(state,[{...a,text:'Unrelated'},b],1);assert.equal(previewBox(a,state).x,target.x);
  state={...state,pending:true};state=acknowledgeTransform(state,state.operation,2,true);assert.equal(previewBox(target,state).x,target.x,'new props with old gesture must not double-apply');
  state=reconcileGeometry(state,[target,b],2);assert.equal(state.kind,'settled');assert.equal(previewBox(a,state).x,target.x,'old native closure reads committed authoritative geometry');assert.equal(connectorPath(a,b,state),path);assert.equal(previewBox(target,state).x,target.x);
  assert.equal(reconcileGeometry(state,objects,0),state,'late revisions cannot overwrite committed positions');
 }
});
test('consecutive release operations, cancellations and an external undo reconcile by operation and revision',()=>{
 const a={id:'a',type:'note',x:0,y:0,width:100,height:80};let first={...beginTransform(null,[a],0,'move',['a']),dx:80,dy:40,pending:true};
 const next=beginTransform(first,[a],0,'move',['a']);assert.equal(next.base['$a'].x,80);assert.equal(next.boxes.length,1);assert.equal(acknowledgeTransform(next,first.operation,1,false),next,'old failure cannot cancel the next drag');
 assert.equal(previewBox(a,cancelTransform(first)).x,80,'starting pinch after release keeps the final position');assert.equal(previewBox(a,cancelTransform(first,true)).x,0,'rejected transform rolls back');
 first=acknowledgeTransform(first,first.operation,1,true);assert.equal(reconcileGeometry(first,[a],2).kind,'settled','newer canonical undo supersedes an accepted pending transform');
});
test('resize preview and commit use identical absolute coordinates for group children and connectors',()=>{
 const frame={id:'f',type:'frame',x:100,y:80,width:200,height:100},note={id:'n',type:'note',groupId:'f',x:120,y:90,width:80,height:40},other={...note,id:'o',x:600,groupId:''};let state={...beginTransform(null,[frame,note,other],0,'resize',['f','n'],'f'),dx:200,dy:100,pending:true};
 const target=previewBox(note,state);assert.deepEqual([target.x,target.y,target.width,target.height],[140,100,160,80]);const path=connectorPath(note,other,state);state=reconcileGeometry(state,[previewBox(frame,state),target,other],1);assert.equal(connectorPath(note,other,state),path);assert.deepEqual(previewBox(note,state),target);
});

test('arbitrary imported IDs are safe geometry keys and release packets contain only affected objects',()=>{
 const {transformCommand}=require('../../src/canvas/transform.cjs'),{movingIds}=require('../../src/canvas/interaction.cjs'),objects=['__proto__','constructor','other'].map((id,i)=>({id,type:'note',x:i*100,y:0,width:80,height:64}));const state=beginTransform(null,objects,0,'move',['__proto__']);assert.deepEqual(movingIds(objects,['constructor']),['constructor']);assert.equal(Object.keys(transformCommand(state).base).length,1);assert.equal(previewBox(objects[0],{...state,dx:10,dy:20}).x,10);
});

test('a pending shared receipt survives listener delivery and ignores an earlier operation result',()=>{
 const a={id:'a',type:'note',x:0,y:0,width:100,height:80};
 const gesture={...beginTransform(null,[a],1,'move',['a']),dx:45,pending:true,persisting:true};
 const projected=previewBox(a,gesture);
 const awaiting=reconcileGeometry(gesture,[projected],2);
 assert.equal(awaiting.kind,'move');
 assert.equal(previewBox(a,awaiting).x,45);
 const rejected=acknowledgeTransform(awaiting,gesture.operation,2,false);
 assert.equal(previewBox(a,rejected).x,0);
 const accepted=acknowledgeTransform(awaiting,gesture.operation,2,true);
 assert.equal(reconcileGeometry(accepted,[projected],2).kind,'settled');
 const next=beginTransform(accepted,[projected],2,'move',['a']);
 assert.equal(acknowledgeTransform(next,gesture.operation,2,false),next);
});

test('Web and native surfaces hold shared release previews until the journal receipt settles',async()=>{
 const {load}=require('../helpers/diagram-harness.cjs');
 const {lifecycleHarness}=require('../helpers/lifecycle-harness.cjs');
 const svg=new Proxy({},{get:(_,key)=>key==='__esModule'?true:key});
 const cell=value=>({value,get(){return this.value;},set(next){this.value=next;}});
 for(const platform of ['web','native'])for(const accepted of [true,false]){
  const h=lifecycleHarness(),events=new Map();
  const object={id:'a',type:'note',x:0,y:0,width:180,height:120,zIndex:0};
  const initialPose={x:0,y:0,scale:1},drag={current:null,...cell(null)};
  const node={getBoundingClientRect:()=>({left:0,top:0}),querySelector:()=>null,
   addEventListener:(name,fn)=>events.set(name,fn),removeEventListener:name=>events.delete(name)};
  const hooks={...h.hooks,useLayoutEffect:(fn,deps)=>h.hooks.useLayoutEffect(fn,deps)};
  const mock={
   react:hooks,'react-native':{View:'View'},'react-native-svg':svg,
   './CanvasDrawing':{__esModule:true,default:'Drawing'},
   '../ui/theme/theme':{useTheme:()=>({c:{}})},
   '../diagnostics/monitor':{diagnosticMonitor:{recordAction(){}}},
   '../governance/DiagramSvg':{__esModule:true,default:'DiagramSvg'},
   'react-native-reanimated':{__esModule:true,default:{createAnimatedComponent:value=>value},
    useAnimatedProps:fn=>fn,useAnimatedReaction(){},useFrameCallback(){},useSharedValue:value=>hooks.useRef(cell(value)).current},
   'react-native-worklets':{scheduleOnRN:(fn,...args)=>fn(...args),scheduleOnUI:fn=>fn()},
   'react-native-gesture-handler':{GestureDetector:'Detector',usePanGesture:config=>{events.set('pan',config);return config;},
    useTapGesture:config=>config,usePinchGesture:config=>config,useExclusiveGestures:()=>null,useSimultaneousGestures:()=>null},
  };
  const Surface=load('src/canvas/CanvasSurface.'+platform+'.js',mock,[],{CSS:{escape:value=>value},setTimeout,clearTimeout}).default;
  let resolve,started,submissions=0;
  const persistence=new Promise(done=>{resolve=done;});
  const props={board:{id:'b',revision:1,objects:[object],connectors:[]},mode:'select',
   camera:{pose:cell(initialPose),drag},initialPose,request:0,selected:[],viewport:{width:400,height:300},
   onSelect(){},onPose(){},onTransformStart(operation){started=operation;},
   onMove(_ids,_dx,_dy,gesture){assert.equal(gesture.operation,started);submissions++;return {mutationId:'move',persistence};}};
  function render(board=props.board){
   if(platform==='native')return h.render(Surface,{...props,board});
   return h.render(value=>{
    const tree=Surface(value);
    function bind(element){
     if(!element?.props)return;
     const ref=element.props.ref;
     if(ref&&element.type==='View')ref.current=node;
     for(const child of [element.props.children].flat(Infinity))bind(child);
    }
    bind(tree);
    return tree;
   },{...props,board});
  }
  render();
  if(platform==='native'){
   const pan=events.get('pan');
   pan.onActivate({x:40,y:40,translationX:0,translationY:0});
   pan.onUpdate({translationX:25,translationY:10,numberOfPointers:1});
   assert.equal(submissions,0);
   pan.onFinalize({});
  }else{
   const pointer=(type,x,y)=>events.get(type)({type,clientX:x,clientY:y,pointerId:1,button:0,pointerType:'mouse',preventDefault(){}});
   pointer('pointerdown',40,40);
   pointer('pointermove',65,50);
   assert.equal(submissions,0);
   pointer('pointerup',65,50);
  }
  const state=()=>platform==='native'?drag.value:drag.current;
  assert.equal(submissions,1,platform);
  assert.equal(state().persisting,true);
  assert.equal(previewBox(object,state()).x,25);
  resolve({accepted,revision:2});
  await persistence;
  assert.equal(state().persisting??false,false);
  const canonical={...object,x:accepted?25:0,y:accepted?10:0};
  render({...props.board,revision:2,objects:[canonical]});
  assert.equal(state().kind,'settled');
  assert.equal(previewBox(canonical,state()).x,canonical.x);
  h.unmount();
 }
});
