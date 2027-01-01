// /tests/cloud/spark-c10.emulator.test.cjs
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {overlay}=require('../../scripts/c10-overlay.cjs');
const source=require('fs').readFileSync('spark.firestore.rules','utf8');
const opts={uids:['owner000','member00'],projects:['projectA','projectB'],expires:new Date(Date.now()+3600000).toISOString()};
test('controlled overlay pins every original permission and rejects drift',()=>{
 const rules=overlay(source,opts);
 assert.equal(rules.split('hostedPilotAllowed(pid) && (').length-1,50);
 assert.throws(()=>overlay(source+' ',opts));
 assert.throws(()=>overlay(source,{...opts,projects:['*','projectB']}));
 assert.throws(()=>overlay(source,opts,Date.parse(opts.expires)));
});
test('controlled cohort restricts access independently of the client',{skip:process.env.MILVAYO_SPARK_EMULATORS!=='1'&&'Dedicated Spark emulator required'},async()=>{
 const {initializeTestEnvironment,assertFails}=require('@firebase/rules-unit-testing');
 const {setDoc,getDoc,doc,writeBatch}=require('firebase/firestore');
 const env=await initializeTestEnvironment({projectId:'demo-milvayo-c10',firestore:{host:'127.0.0.1',port:8189,rules:overlay(source,opts)}});
 try{
  const db=(uid,verified=true)=>env.authenticatedContext(uid,{email_verified:verified}).firestore();
  const owner=db('owner000'),member=db('member00'),ref=(d,id='projectA')=>doc(d,'sparkProjects',id);
  const row=(id,ownerUid)=>({id,ownerUid,protocol:1,name:'Synthetic',state:'active',revision:1,memberUids:[ownerUid],roles:{}});
  await setDoc(ref(owner),row('projectA','owner000'));
  const shared={...row('projectA','owner000'),revision:2,memberUids:opts.uids,roles:{member00:'viewer'}};
  await setDoc(ref(owner),shared);
  assert.ok((await getDoc(ref(member))).exists());
  await assertFails(setDoc(ref(member),{...shared,revision:3,roles:{member00:'manager'}}));
  await assertFails(getDoc(ref(db('owner000',false))));
  await assertFails(getDoc(ref(env.unauthenticatedContext().firestore())));
  await assertFails(setDoc(ref(db('outsider'),'projectB'),row('projectB','outsider')));
  await assertFails(setDoc(ref(owner,'projectC'),row('projectC','owner000')));
  const batch=writeBatch(owner);
  for(const id of ['projectB','projectC'])batch.set(ref(owner,id),row(id,'owner000'));
  await assertFails(batch.commit());
  await setDoc(ref(owner,'projectB'),row('projectB','owner000'));
 }finally{await env.cleanup();}
});

const emulator={skip:process.env.MILVAYO_SPARK_EMULATORS!=='1'&&'Dedicated Spark emulator required'};
async function restricted(projectId,rules,run){
 const {initializeTestEnvironment}=require('@firebase/rules-unit-testing');
 const env=await initializeTestEnvironment({projectId,firestore:{host:'127.0.0.1',port:8189,rules}});
 try{await run(env,uid=>env.authenticatedContext(uid,{email_verified:true}).firestore());}
 finally{await env.cleanup();}
}
test('restricted named queries require both cohort and project, then expire and fail closed',emulator,async()=>{
 const sdk=require('firebase/firestore');
 const {assertFails}=require('@firebase/rules-unit-testing');
 const {namedDirectory}=require('../helpers/named-directory.cjs');
 const backend='demo-milvayo-c10-directory';
 const row=id=>({id,ownerUid:'owner000',protocol:1,name:'Synthetic',state:'active',revision:1,memberUids:['owner000'],roles:{}});
 const read=(db,uid,id)=>namedDirectory(db,sdk,uid)({namedId:id});
 const write=db=>sdk.setDoc(sdk.doc(db,'sparkProjects','projectB'),row('projectB'));
 await restricted(backend,overlay(source,opts),async(env,db)=>{
  await env.withSecurityRulesDisabled(async ctx=>{
   const admin=ctx.firestore();
   for(const id of ['projectA','projectC'])await sdk.setDoc(sdk.doc(admin,'sparkProjects',id),
    {...row(id),revision:3,memberUids:[...opts.uids,'outsider'],roles:{member00:'viewer',outsider:'viewer'}});
  });
  for(const uid of opts.uids){
   const result=await read(db(uid),uid,'projectA');
   assert.deepEqual(result.rows.map(p=>[p.id,p.role]),[['projectA',uid==='owner000'?'owner':'viewer']]);
  }
  await assertFails(read(db('outsider'),'outsider','projectA'));
  await assertFails(read(db('owner000'),'owner000','projectC'));
  await assertFails(sdk.getDocsFromServer(sdk.query(sdk.collection(db('owner000'),'sparkProjects'),
   sdk.where('memberUids','array-contains','owner000'),sdk.limit(20))));
 });
 const past=Date.now()-7200000;
 const expired=overlay(source,{...opts,expires:new Date(past+3600000).toISOString()},past);
 const deny=`rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{path=**} { allow read, write: if false; }
  }
}
`;
 for(const rules of [expired,deny])await restricted(backend,rules,async(env,db)=>{
  const owner=db('owner000');
  await assertFails(read(owner,'owner000','projectA'));
  await assertFails(write(owner));
 });
 await restricted(backend,overlay(source,opts),async(env,db)=>{await write(db('owner000'));});
});

test('restricted overlay refuses a valid compact reservation and premature publication',emulator,async()=>{
 const sdk=require('firebase/firestore');
 const {assertFails}=require('@firebase/rules-unit-testing');
 const id='p3-12345678-1234-4123-8123-123456789abc';
 await restricted('demo-milvayo-c10-import',overlay(source,{...opts,projects:[id,'projectB']}),async(env,db)=>{
  const owner=db('owner000'),ref=pid=>sdk.doc(owner,'sparkProjects',pid);
  const base={name:'Import',ownerUid:'owner000',memberUids:['owner000'],roles:{},state:'importing',migrationId:'a'.repeat(64),next:0};
  const head='b'.repeat(64);
  await assertFails(sdk.setDoc(ref(id),{...base,protocol:3,id,sourceId:'source',total:2,head,cursor:head,keys:[]}));
  await sdk.setDoc(ref('projectB'),{...base,id:'projectB',protocol:2,manifest:['settings','board-board-default']});
  await assertFails(sdk.updateDoc(ref('projectB'),{state:'published'}));
 });
});

test('restricted Rules retain linked frame atomicity, stale lifecycle fences and paired sprint transitions',emulator,async t=>{
 const sdk=require('firebase/firestore'),{assertFails}=require('@firebase/rules-unit-testing');
 const {linkedFrame,sprintLifecycle}=require('../helpers/restricted-transactions.cjs');
 const backend='demo-milvayo-spark',uid='owner000',managerUid='member00';
 const projects=['overlay-canvas','overlay-sprint'];
 await restricted(backend,overlay(source,{...opts,projects}),async(env,db)=>{
  await t.test('three live links and stale task generations',async()=>{
   const scope={projectId:projects[0],boardId:'board',projectEpoch:0};
   const connection=db(uid),identity={uid,projectId:backend,assertCurrent(){}};
   const owner={uid,db:connection,
    pilot:require('../../src/cloud/spark/transport.cjs').createSparkPilot({db:connection,sdk,...identity}),
    canvas:require('../../src/cloud/spark/canvasTransport.cjs').createCanvasTransport({db:connection,sdk,scope:identity})};
   await owner.pilot.createProject(scope.projectId,'Overlay');
   await owner.canvas.createBoard({...scope,title:'Board',mutationId:'create-board'});
   const note={type:'note',x:0,y:0,width:240,height:144,zIndex:1,color:'',locked:false,groupId:'',members:[],text:'Note',payload:''};
   await linkedFrame({sdk,assertFails,owner,scope,note,frame:{...note,type:'frame'}});
  });
  await t.test('manager sprint start, progress and finish',async()=>{
   const projectId=projects[1];
   await env.withSecurityRulesDisabled(ctx=>sdk.setDoc(sdk.doc(ctx.firestore(),'sparkProjects',projectId),
    {id:projectId,protocol:2,state:'published',editVersion:1,ownerUid:uid,roles:{[managerUid]:'manager'},memberUids:opts.uids}));
   function actor(uid){
    const connection=db(uid);
    return {db:connection,api:require('../../src/cloud/spark/governanceTransport.cjs').createGovernanceTransport({
     db:connection,sdk,scope:{uid,projectId:backend,assertCurrent(){}}})};
   }
   const creation={kind:'governance',projectId,projectEpoch:0,action:'create',revision:0,epoch:0,base:null};
   await sprintLifecycle({sdk,assertFails,env,projectId,actor,creation,managerUid});
  });
 });
});

test('restricted named restoration and bidirectional task delivery across independent clients',emulator,async()=>{
 const sdk=require('firebase/firestore');
 const {hostedPilot}=require('../helpers/named-directory.cjs');
 await restricted('demo-milvayo-c10-restore',overlay(source,opts),async(env,db)=>{
  const [owner,member]=opts.uids.map(uid=>hostedPilot(db(uid),sdk,uid));
  const pid=opts.projects[0];
  await owner.createProject(pid,'Recovery');
  await owner.grant(pid,opts.uids[1],'contributor');
  for(const [writer,reader,id] of [[owner,member,'androidTask'],[member,owner,'webTask']]){
   const directory=await reader.listProjects({namedId:pid});
   assert.deepEqual(directory.rows.map(row=>row.id),[pid]);
   let stop,timer;
   try{
    const delivered=new Promise((resolve,reject)=>{
     timer=setTimeout(()=>reject(Error('No verified task delivery')),15000);
     stop=reader.listenTasks(pid,page=>{
      if(!page.fromCache&&!page.hasPendingWrites&&page.rows.some(row=>row.id===id))resolve(page);
     },reject);
    });
    const create=()=>writer.createTask(pid,id,id,'Medium','mutation-'+id);
    assert.equal((await create()).outcome,'write');
    assert.equal((await create()).outcome,'duplicate');
    assert.equal((await delivered).rows.filter(row=>row.id===id).length,1);
   }finally{clearTimeout(timer);stop?.();}
  }
  const clean=hostedPilot(db(opts.uids[0]),sdk,opts.uids[0]);
  assert.equal((await clean.getTask(pid,'webTask')).title,'webTask');
 });
});

test('personal profile confines the owner root and supports isolated restore and editable publication',emulator,async()=>{
 const personal={...opts,personal:true,projects:[require('../../src/cloud/spark/ownedWorkspace.cjs').ownedId(opts.uids[0]),'editableTest']};
 const rules=overlay(source,personal);
 await restricted('demo-milvayo-c10-personal',rules,(env,db)=>require('../helpers/owned-spark.cjs').exercise(env,db,personal));
});
