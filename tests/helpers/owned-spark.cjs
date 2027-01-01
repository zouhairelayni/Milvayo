// /tests/helpers/owned-spark.cjs
'use strict';
const assert=require('node:assert/strict');
const {hostedConnection,hostedPilot}=require('./named-directory.cjs');
const {discoverOwned}=require('../../src/cloud/spark/ownedWorkspace.cjs');
const {makeIntent}=require('../../src/cloud/spark/model.cjs');
const {meter}=require('../../scripts/moc-scenarios.cjs');
const {assertFails}=require('@firebase/rules-unit-testing');
const sdk=require('firebase/firestore');
function fixture(id){
 const project=require('../../src/domain/model.cjs').makeProject({id,name:'Acceptance',tasks:[{id:'taskA',title:'Release check'}]});
 return require('../../src/cloud/spark/migrationStage.cjs').migrationSourceFromWorkspace({projects:[project]});
}
async function exercise(env,db,opts,backup=fixture(opts.projects[1])){
 const [uid,peer]=opts.uids,[pid,shared]=opts.projects;
 const m=meter(sdk),a=db(uid),b=db(peer),owner=hostedPilot(a,m.sdk,uid);
 const costs=[];
 async function check(name,reads,writes,action){
  m.reset();
  const result=await action(),stats=m.snapshot();
  assert.deepEqual([stats.reads,stats.writes,stats.deletes],[reads,writes,0]);
  assert.ok(stats.peakListeners<=1);
  costs.push({name,...stats});
  return result;
 }
 const discover=client=>discoverOwned({...client,live:true},uid);
 await check('absent denied',0,0,()=>assertFails(discover(owner)));
 await check('workspace',0,1,()=>owner.createProject(pid,'Private'));
 await assertFails(owner.grant(pid,peer,'contributor'));
 await assertFails(hostedPilot(b,sdk,peer).listProjects({namedId:pid}));
 for(const client of [env.unauthenticatedContext().firestore(),db('outsider'),env.authenticatedContext(uid,{email_verified:false}).firestore(),b]){
  await assertFails(sdk.getDocFromServer(sdk.doc(client,'sparkProjects',pid)));
 }
 await assertFails(owner.createProject('notApproved','No'));
 await assertFails(hostedPilot(b,sdk,peer).createProject(shared,'Not allowed'));
 const create=()=>owner.createTask(pid,'taskA','Offline','Medium','createA');
 await check('create',1,1,create);
 assert.equal((await check('duplicate',1,0,create)).outcome,'duplicate');
 const clean=hostedPilot(db(uid),m.sdk,uid);
 assert.equal((await check('clean restore',1,0,()=>discover(clean))).id,pid);
 const base=await check('hydration',0,0,async()=>{
  let stop,timer;
  try{return await new Promise((resolve,reject)=>{
   timer=setTimeout(()=>reject(Error('Hydration timeout')),30000);
   stop=clean.listenTasks(pid,page=>{if(!page.fromCache&&!page.hasPendingWrites)resolve(page.rows[0]);},reject);
  });}finally{clearTimeout(timer);stop?.();}
 });
 assert.equal(base.title,'Offline');
 const patch=makeIntent(base,uid,'patchA',{title:'Online'});
 await check('edit',1,1,()=>clean.patch(patch,{uncertain:false}));
 await check('replay',1,0,()=>clean.patch(patch));
 await check('conflict',1,0,()=>assert.rejects(owner.patch(makeIntent(base,uid,'patchB',{title:'Other'}),{uncertain:false}),{code:'conflict'}));
 const config=hostedConnection(a,m.sdk,uid);
 const api=require('../../src/cloud/spark/publication.cjs').createPublication({...config,scope:{uid,projectId:'milvayo',assertCurrent(){}}});
 const plan=require('../../src/cloud/spark/publicationModel.cjs').planPublication(backup);
 const pub=api.preparePlan({...plan,editVersion:1});
 m.reset();
 await pub.begin();
 for(let i=0;i<pub.total;)i=(await pub.appendChunk(i)).next;
 await pub.publish();
 costs.push({name:'publish fixture',...m.snapshot()});
 await owner.grant(shared,peer,'contributor');
 const member=hostedPilot(b,m.sdk,peer);
 const task=await member.getTask(shared,'taskA',1);
 await check('typed edit',1,1,()=>member.patch(makeIntent(task,peer,'editPeer',{title:'Confirmed'}),{uncertain:false}));
 assert.equal((await owner.getTask(shared,'taskA',1)).title,'Confirmed');
 await owner.grant(shared,peer,null);
 await assertFails(member.getTask(shared,'taskA',1));
 return costs;
}
module.exports={exercise,fixture};
