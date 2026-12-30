// /tests/helpers/governance-screen.cjs
'use strict';

const assert=require('node:assert/strict');
const {screenHarness,control,nodes,text}=require('./screen-harness.cjs');
const {openTaskSync}=require('../../src/cloud/spark/taskSync.cjs');
const {createSparkPilot}=require('../../src/cloud/spark/transport.cjs');
const {pmFields}=require('../../src/cloud/spark/governanceSchemas.cjs');

const DOC_BY_KEY=Object.fromEntries(Object.entries(pmFields).map(([key,sections])=>[key,{
  title:key,sections:Object.keys(sections).map(key=>({key,label:key})),
}]));
const sparkModules={
  '../../cloud/spark/model.cjs':require('../../src/cloud/spark/model.cjs'),
  '../../cloud/spark/governanceDelivery.cjs':require('../../src/cloud/spark/governanceDelivery.cjs'),
  '../../cloud/spark/governanceSchemas.cjs':require('../../src/cloud/spark/governanceSchemas.cjs'),
  '../../cloud/spark/governanceBackup.cjs':require('../../src/cloud/spark/governanceBackup.cjs'),
  '../../cloud/spark/governanceSprint.cjs':require('../../src/cloud/spark/governanceSprint.cjs'),
  '../../cloud/spark/governanceModel.cjs':require('../../src/cloud/spark/governanceModel.cjs'),
};
const governance=sparkModules['../../cloud/spark/governanceModel.cjs'];

function governanceScreen({api,mode,uid='owner'}){
  let serial=0;
  const guard={current:null};
  const h=screenHarness('src/screens/workspace/SharedGovernance.js',{},{
    trackEffects:true,mocks:{
      ...sparkModules,
      '../../cloud/spark/client':{openSparkCollaboration:()=>api},
      '../../canvas/importBoardFile':{importBoardFile:async()=>null},
      '../../governance/pm':{DOC_BY_KEY},
      '../../domain/model.cjs':{id:prefix=>prefix+'-screen-'+(++serial)},
      '../../cloud/spark/governanceModel.cjs':{...governance,
        normalizeIntent:intent=>governance.normalizeIntent(structuredClone(intent))},
      '../../cloud/spark/governanceDelivery.cjs':{...sparkModules['../../cloud/spark/governanceDelivery.cjs'],
        normalizeDeliveryIntent:intent=>sparkModules['../../cloud/spark/governanceDelivery.cjs']
          .normalizeDeliveryIntent(structuredClone(intent))},
    },
  });
  const render=()=>h.render('default',{uid,mode,dismissalGuard:guard});
  const get=label=>control(render(),label);
  const controls=label=>nodes(render()).filter(node=>node.props.label===label&&node.props.onPress);
  const press=async(label,index=0)=>{
    const node=controls(label)[index];
    assert.ok(node,'Missing '+label+' in '+text(render()).slice(0,450));
    assert.equal(!!node.props.disabled,false,'Disabled '+label);
    await node.props.onPress();
  };
  const segment=value=>{
    const node=nodes(render()).find(node=>node.type==='Segmented'&&node.props.options.some(option=>option.value===value));
    assert.ok(node,'Missing segment '+value);
    node.props.onChange(value);
  };
  return {render,get,controls,press,segment,guard,close:()=>h.unmount()};
}

function governanceConnection({sdk,db,uid,knownProjects=[],storage:providedStorage,realProject=false}){
  let user=uid, notify;
  const controller={captureVerifiedScope:()=>({uid,key:'test-'+uid,projectId:'demo-milvayo-spark',
    assertCurrent(){if(user!==uid)throw Error('Account changed');}}),
  subscribe(fn){notify=fn;return ()=>{};}};
  const memory=new Map();
  let failSave=false, loseReceipt=false;
  const storage=providedStorage??{
    getItem:key=>memory.get(key),
    setItem(key,value){
      if(failSave||loseReceipt&&JSON.parse(value).length===0)throw Error('Local storage unavailable');
      memory.set(key,value);
    },
  };
  const pilot=createSparkPilot({db,sdk,uid,projectId:'demo-milvayo-spark'});
  let session;
  return {
    capture:()=>session,
    failSave(value){failSave=value;},
    loseReceipt(value){loseReceipt=value;},
    switchAccount(next){user=next;notify?.({status:'verified',account:{uid:next}});},
    api:{
      listProjects:async()=>({rows:knownProjects}),
      openProject:async id=>realProject?pilot.openProject(id):knownProjects.find(project=>project.id===id),
      async openTaskSync(id,editVersion){
        session=await openTaskSync({controller,db,sdk,storage,projectId:id,editVersion});
        return session;
      },
      getTask:pilot.getTask,
    },
  };
}

async function waitFor(check){
  const deadline=Date.now()+15000;
  do{
    if(check())return;
    await new Promise(resolve=>setTimeout(resolve,25));
  }while(Date.now()<deadline);
  assert.fail('Timed out waiting for a verified screen page or revision');
}

module.exports={governanceScreen,governanceConnection,waitFor};
