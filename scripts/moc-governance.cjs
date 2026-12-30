// /scripts/moc-governance.cjs
'use strict';

const assert = require('node:assert/strict');
const {performance} = require('node:perf_hooks');
const {meter,offlineSdk,blank} = require('./moc-scenarios.cjs');
const {openOutbox}=require('../src/cloud/spark/outbox.cjs');
const {createSparkPilot}=require('../src/cloud/spark/transport.cjs');
const {createCanvasTransport}=require('../src/cloud/spark/canvasTransport.cjs');
const {planCommand,rowKey}=require('../src/cloud/spark/canvasModel.cjs');
const {prepareInvitation}=require('../src/cloud/spark/invitations.cjs');
const {initialDelivery}=require('../src/cloud/spark/governanceDelivery.cjs');
const {createGovernanceTransport} = require('../src/cloud/spark/governanceTransport.cjs');

async function governanceOfflineScenarios(samples){
  const {normalizeIntent,knownStaleGovernance,governanceBudgetSummary}=require('../src/cloud/spark/governanceModel.cjs');
  const {verifyGovernanceBackup,encodeGovernanceBackup}=require('../src/cloud/spark/governanceBackup.cjs');
  const {openTaskSync}=require('../src/cloud/spark/taskSync.cjs');
  const {blocksCanvasDismissal}=require('../src/cloud/spark/canvasSync.cjs');
  const {createWorkspace,makeProject}=require('../src/domain/model.cjs');
  const {planPublication,digest}=require('../src/cloud/spark/publicationModel.cjs');
  const recordCodec=require('../src/cloud/schema.cjs');
  const project=makeProject({id:'c7-private-preview',name:'Governance proof'});
  const records=recordCodec.pack({projects:[project]});
  const plan=planPublication({format:'milvayo.cloud.backup.v1',schema:recordCodec.SCHEMA,records,checksum:digest(records)});
  const raw=encodeGovernanceBackup({id:project.id,name:project.name,migrationId:plan.migrationId,
    protocol:2,editVersion:1,state:'published'},[...plan.rows].sort((a,b)=>a.key.localeCompare(b.key)),[],null);
  const output=[];
  for(let i=0;i<samples;i++){
    const sdk=offlineSdk();
    const m=meter(sdk.sdk);
    const data={title:'Review',category:'',type:'Threat',prob:1,impact:2,strategy:'',response:'',owner:'',status:'Open'};
    const item={kind:'governance',projectId:project.id,actor:'owner',recordKind:'risk',recordId:'review',
      mutationId:'create-review',action:'create',base:null,desired:data,projectEpoch:0,epoch:0,revision:0};
    const journal=async(extra={})=>{
      const memory=new Map(),storage={getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value)};
      const options={storage,uid:'owner',projectId:project.id,
        transport:createGovernanceTransport({db:sdk.db,sdk:m.sdk,scope:{uid:'owner',projectId:'demo-milvayo-spark',assertCurrent(){}}}),
        ...extra};
      return {queue:await openOutbox(options),options,memory};
    };
    async function measure(name,run){
      m.reset();
      const start=performance.now();
      await run();
      const seen=m.snapshot();
      assert.deepEqual(seen,blank(),name);
      output.push({mode:'offline-sdk-double',name:'c7-'+name,latencyMs:performance.now()-start,...seen});
    }
    await measure('guest-start',()=>assert.ok(createWorkspace().selectedId));
    await measure('governance-enqueue-restart',async()=>{
      const {queue,options}=await journal();
      await queue.enqueue(item);
      assert.deepEqual((await openOutbox(options)).snapshot()[0].intent,normalizeIntent(item));
    });
    await measure('invalid-schema',()=>assert.throws(()=>normalizeIntent({...item,desired:{...data,impact:7}})));
    const state=(epoch)=>({epoch,state:epoch%2?'tombstoned':'active'});
    const fixtures=[
      ['known-stale-project',item,{lifecycle:state(2)},[]],
      ['known-stale-record',{...item,revision:1,action:'patch',base:data},{},[{id:'review',kind:'risk',revision:2,lifecycle:state(2)}]],
      ['known-stale-peer',{...item,recordKind:'pm-field',recordId:'scope-description',references:{'pm-doc-scope':0},
        desired:{docKey:'scope',fieldKey:'description',itemId:'',value:{text:'Scope'}}},{},
        [{id:'scope',kind:'pm-doc',revision:2,lifecycle:state(2)}]],
    ];
    for(const [name,intent,root,rows] of fixtures)await measure(name,async()=>{
      const {queue}=await journal({transport:{stale:value=>knownStaleGovernance(value,root,rows)}});
      await queue.enqueue(intent);
      assert.equal((await queue.flushOne()).outcome,'review');
      assert.deepEqual(queue.snapshot()[0].intent,normalizeIntent(intent));
    });
    await measure('draft-copy-discard',async()=>{
      const {queue}=await journal();
      const copied=JSON.stringify(item);
      assert.equal(blocksCanvasDismissal({pending:false,draft:item}),true);
      await queue.retainDraft([JSON.parse(copied)]);
      await queue.resolveReview(item.mutationId);
      assert.deepEqual(queue.snapshot(),[]);
    });
    await measure('draft-save-failure-dismissal',async()=>{
      const {queue}=await journal({storage:{getItem:()=>null,setItem:()=>{throw Error('storage unavailable');}}});
      await assert.rejects(queue.retainDraft([item]),/storage unavailable/);
      assert.equal(blocksCanvasDismissal({pending:false,draft:item}),true);
      assert.deepEqual(queue.snapshot(),[]);
    });
    await measure('account-switch',async()=>{
      let user='owner',notify;
      const controller={captureVerifiedScope:()=>({uid:'owner',key:'owner',projectId:'demo-milvayo-spark',
        assertCurrent(){if(user!=='owner')throw Error('Account changed');}}),subscribe(fn){notify=fn;return ()=>{};}};
      const memory=new Map();
      const session=await openTaskSync({controller,db:sdk.db,sdk:m.sdk,projectId:project.id,editVersion:1,
        storage:{getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value)}});
      await session.enqueue(item);
      user='different';notify({status:'verified',account:{uid:user}});
      await session.close();
      assert.throws(()=>session.journal(),/closed/);
    });
    await measure('preflight-unsupported',()=>assert.throws(()=>verifyGovernanceBackup('{"format":"legacy.v1"}')));
    await measure('private-preview-no-upload',()=>assert.equal(verifyGovernanceBackup(raw).project.id,project.id));
    await measure('local-summary-partial',()=>assert.deepEqual(governanceBudgetSummary([{
      kind:'budget-line',data:{planned:100,committed:55,actual:20},
    }],false),{planned:100,committed:55,actual:20,complete:false}));
  }
  return output;
}

async function governanceEmulatorScenarios(env, sdk, samples) {
  const rows = [];
  const uid = 'moc-governance-owner';
  const db = env.authenticatedContext(uid, {email_verified: true}).firestore();
  const paths = [];
  const measured = meter(sdk, {recordWrite: ref => paths.push(ref.path)});
  const api = createGovernanceTransport({db, sdk: measured.sdk,
    scope: {projectId: 'demo-milvayo-spark', uid, assertCurrent() {}}});
  const apply = async (intent, options) => {
    try { return await api.apply(intent, options); }
    catch (error) {
      if (error.code === 'conflict') throw error;
      throw Object.assign(Error(intent.mutationId + ': ' + error.message, {cause:error}), {code:error.code});
    }
  };
  for (let i = 0; i < samples; i++) {
    const projectId = 'moc-c7-record-' + i;
    await env.withSecurityRulesDisabled(async admin => {
      await sdk.setDoc(sdk.doc(admin.firestore(), 'sparkProjects', projectId), {
        id: projectId, protocol: 2, state: 'published', editVersion: 1, ownerUid: uid,
        roles: {}, memberUids: [uid],
      });
    });
    const risk = {title: 'Review delivery', category: 'Delivery', type: 'Threat', prob: 2, impact: 3,
      strategy: 'Mitigate', response: 'Review release evidence', owner: '', status: 'Open'};
    const create = {kind: 'governance', projectId, actor: uid, mutationId: 'risk-create', projectEpoch: 0,
      recordKind: 'risk', recordId: 'risk', action: 'create', revision: 0, epoch: 0, base: null, desired: risk};
    const edit = {...create, mutationId: 'risk-edit', action: 'patch', revision: 1,
      base: risk, desired: {...risk, impact: 4, status: 'Review'}};
    for (const [name, intent] of [['record-create', create], ['record-edit', edit]]) {
      paths.length = 0;
      measured.reset();
      const start = performance.now();
      assert.equal((await apply(intent)).outcome, 'write');
      assert.deepEqual(paths, ['sparkProjects/' + projectId + '/governanceRecords/risk-risk']);
      rows.push({mode: 'emulator', name: 'c7-' + name, latencyMs: performance.now() - start, ...measured.snapshot()});
    }
    const sprintData = {name:'Delivery',goal:'Verify release',start:'2026-12-29',end:'2027-01-12',
      state:'planned',startedAt:null,completedAt:null,members:{},total:0,remaining:0,history:{}};
    const plan = {...create,recordKind:'sprint',recordId:'delivery',mutationId:'sprint-plan',desired:sprintData};
    const start = {...plan,action:'start',revision:1,base:sprintData,mutationId:'sprint-start',controlRevision:0};
    const sprintPath = 'sparkProjects/' + projectId + '/governanceRecords/sprint-delivery';
    const controlPath = 'sparkProjects/' + projectId + '/governanceControl/sprint';
    async function observe(name, operation, outcome, expectedPaths) {
      paths.length = 0;
      measured.reset();
      const began = performance.now();
      try { assert.equal((await operation()).outcome,outcome); }
      catch(error) { throw Error(name+': '+error.message,{cause:error}); }
      assert.deepEqual(paths,expectedPaths);
      rows.push({mode:'emulator',name:'c7-'+name,latencyMs:performance.now()-began,...measured.snapshot()});
    }
    const measure=(name,intent,outcome,expectedPaths)=>observe(name,
      ()=>apply(intent,{uncertain:outcome==='duplicate'}),outcome,expectedPaths);
    const rootPath='sparkProjects/'+projectId;
    const rowPath=(kind,key)=>rootPath+'/governanceRecords/'+kind+'-'+key;
    const slot=(kind,key,data)=>({...create,recordKind:kind,recordId:key,mutationId:'create-'+kind+'-'+key,desired:data});
    const patch=(record,desired,extra={})=>({...record,mutationId:'edit-'+record.recordKind+'-'+record.recordId,
      action:'patch',revision:1,base:record.desired,desired,...extra});
    const taskId='delivery-proof';
    const typedTaskPath=rootPath+'/projectRecords/task-'+taskId;
    await env.withSecurityRulesDisabled(async context=>{
      const admin=context.firestore();
      await sdk.setDoc(sdk.doc(admin,typedTaskPath),{key:'task-'+taskId,kind:'task',order:0,
        data:{id:taskId,title:'Verify release',status:'Backlog',priority:'Low'}});
      await sdk.setDoc(sdk.doc(admin,rootPath+'/projectRecords/settings'),{key:'settings',kind:'settings',order:0,
        data:{budget:{currency:'USD',amount:0}}});
    });
    const delivery={kind:'delivery',projectId,taskId,actor:uid,projectEpoch:0,taskEpoch:0,action:'patch'};
    await measure('record-replay',edit,'duplicate',[]);
    paths.length=0;measured.reset();
    const clash=performance.now();
    await assert.rejects(apply({...edit,mutationId:'risk-overlap'}),{code:'conflict'});
    assert.deepEqual(paths,[]);
    rows.push({mode:'emulator',name:'c7-record-overlap',latencyMs:performance.now()-clash,...measured.snapshot()});
    const replayRecord=slot('risk','retry',risk);
    const local=new Map(),storage={getItem:key=>local.get(key),setItem:(key,value)=>local.set(key,value)};
    let fail=true;
    const journalOptions={storage,uid,projectId,transport:{async governance(intent,options){
      const result=await apply(intent,options);
      if(fail)throw Object.assign(Error('Lost acknowledgement'),{code:'unavailable'});
      return result;
    }}};
    const journal=await openOutbox(journalOptions);
    await journal.enqueue(replayRecord);
    await assert.rejects(journal.flushOne(),{code:'unavailable'});
    fail=false;
    paths.length=0;measured.reset();
    const replayStart=performance.now();
    assert.equal((await (await openOutbox(journalOptions)).flushOne({explicitRetry:true})).outcome,'duplicate');
    assert.deepEqual(paths,[]);
    rows.push({mode:'emulator',name:'c7-record-create-replay',latencyMs:performance.now()-replayStart,...measured.snapshot()});
    for(const [name,kind,key,data,changes,extra] of [
      ['info-edit','info','main',{code:'DEL',sponsor:'',manager:'',customer:'',phase:'Planning',health:'On track',
        objective:'Plan delivery',start:'2026-12-29',end:'2027-01-12'},{objective:'Verify release evidence'}],
      ['budget-edit','budget-line','services',{category:'Services',currency:'USD',planned:10000,committed:1000,actual:500},{actual:700}],
      ['phase-edit','phase','review',{name:'Evidence review',stage:'Testing',description:'',goal:'Review',exit:''},{goal:'Complete review'}],
      ['schema-edit','schema','contract',{name:'Record shape',description:'Fields',content:'{id: string}'},{content:'{id: string, active: boolean}'}],
      ['reminder-edit','reminder','review-task',{taskId,date:'2027-01-02',note:'Review',done:false},{done:true},
        {references:{['task-'+taskId]:0}}],
    ]){
      const initial={...slot(kind,key,data),...extra};
      await apply(initial);
      await measure(name,patch(initial,{...data,...changes}), 'write',[rowPath(kind,key)]);
    }
    const doc=slot('pm-doc','scope',{status:'Draft'});
    await measure('pm-header-create',doc,'write',[rowPath('pm-doc','scope')]);
    const field={...slot('pm-field','scope-description',{docKey:'scope',fieldKey:'description',itemId:'',
      value:{text:'Scope summary'}}),references:{'pm-doc-scope':0}};
    await measure('pm-field-create',field,'write',[rowPath('pm-field','scope-description')]);
    await measure('pm-field-edit',patch(field,{...field.desired,value:{text:'Revised scope'}}),
      'write',[rowPath('pm-field','scope-description')]);
    await measure('pm-approve',patch(doc,{status:'Approved'}),'write',[rowPath('pm-doc','scope')]);
    const work={name:'Package',owner:'',note:'',hours:100,parent:'w0',depth:1,activeChildCount:0};
    const wbsRoot=slot('wbs','root',work);
    await measure('wbs-root-child-create',wbsRoot,'write',[rowPath('wbs','root')]);
    const nested={...slot('wbs','leaf',{...work,parent:'root',depth:2}),
      references:{'wbs-root':0},parents:{root:1}};
    await measure('wbs-nested-create',nested,'write',[rowPath('wbs','leaf'),rowPath('wbs','root')]);
    await measure('wbs-nested-replay',nested,'duplicate',[]);
    const archived={...nested,action:'archive',revision:1,base:nested.desired,mutationId:'archive-wbs',parents:{root:2}};
    await measure('wbs-leaf-archive',archived,'write',[rowPath('wbs','leaf'),rowPath('wbs','root')]);
    const restored={...archived,action:'restore',epoch:1,revision:2,mutationId:'restore-wbs',parents:{root:3}};
    await measure('wbs-leaf-restore',restored,'write',[rowPath('wbs','leaf'),rowPath('wbs','root')]);
    await apply(slot('wbs','new-parent',work));
    const reparent={...restored,action:'patch',epoch:2,revision:3,mutationId:'move-wbs',
      desired:{...restored.desired,parent:'new-parent'},references:{'wbs-root':0,'wbs-new-parent':0},
      parents:{root:4,'new-parent':1}};
    await measure('wbs-leaf-reparent',reparent,'write',[rowPath('wbs','leaf'),rowPath('wbs','new-parent'),rowPath('wbs','root')]);
    const note=slot('message','project-message',{body:'Prepare release',taskId:'',taskEpoch:0,
      mentions:[],actorUid:uid,parentMessageId:'',parentEpoch:0});
    await measure('discussion-post',note,'write',[rowPath('message','project-message')]);
    await measure('discussion-replay',note,'duplicate',[]);
    const posted=(await sdk.getDocFromServer(sdk.doc(db,rowPath('message','project-message')))).data();
    const preferencePath=rootPath+'/governancePreferences/'+uid;
    const initialPreference={watching:false,lastReadId:'',lastReadAt:null};
    const watch={kind:'governance-preference',projectId,actor:uid,projectEpoch:0,revision:0,
      mutationId:'watch-project',action:'watch',base:initialPreference,desired:{...initialPreference,watching:true}};
    await measure('watch-toggle',watch,'write',[preferencePath]);
    await measure('notification-read',{...watch,action:'read',revision:1,mutationId:'read-post',base:watch.desired,
      desired:{...watch.desired,lastReadAt:posted.createdAt,lastReadId:note.recordId}},'write',[preferencePath]);
    await measure('discussion-archive',{...note,action:'archive',revision:1,mutationId:'archive-message',
      base:note.desired},'write',[rowPath('message','project-message')]);
    const unassigned={status:'Backlog',delivery:initialDelivery};
    const phase={status:'Backlog',delivery:{...initialDelivery,phaseId:'review'}};
    await measure('task-phase-link',{...delivery,revision:1,mutationId:'task-phase',before:unassigned,desired:phase},
      'write',[typedTaskPath]);
    const evidence={...phase,delivery:{...phase.delivery,actual:'All checks passed',evidence:'QA archive',mainSha:'reviewed',
      checks:[{id:'mtest',title:'MTEST',result:'passed',evidence:'Raw results'}]}};
    await apply({...delivery,revision:2,mutationId:'task-evidence',before:phase,desired:evidence});
    const verified={status:'Done',delivery:{...evidence.delivery,verified:true}};
    await measure('task-verify',{...delivery,action:'verify',revision:3,mutationId:'task-verify',before:evidence,desired:verified},
      'write',[typedTaskPath]);
    const merged={...verified,delivery:{...verified.delivery,merged:true}};
    await measure('task-merge',{...delivery,action:'merge',revision:4,mutationId:'task-merge',before:verified,desired:merged},
      'write',[typedTaskPath]);
    const invalidated={...merged,delivery:{...merged.delivery,evidence:'Updated evidence',verified:false,merged:false}};
    await measure('task-gate-invalidate',{...delivery,revision:5,mutationId:'task-invalidate',before:merged,desired:invalidated},
      'write',[typedTaskPath]);
    await measure('sprint-plan',plan,'write',[sprintPath]);
    const second={...plan,recordId:'alternate',mutationId:'plan-alternate'};
    const alternatePath=rowPath('sprint','alternate');
    await apply(second);
    const assigned={...invalidated,delivery:{...invalidated.delivery,sprintId:'delivery'}};
    await measure('sprint-assign',{...delivery,revision:6,mutationId:'assign-sprint',before:invalidated,desired:assigned,
      peers:{delivery:{revision:1,epoch:0}}},'write',[typedTaskPath,sprintPath]);
    const moved={...assigned,delivery:{...assigned.delivery,sprintId:'alternate'}};
    await measure('sprint-reassign',{...delivery,revision:7,mutationId:'reassign-sprint',before:assigned,desired:moved,
      peers:{delivery:{revision:2,epoch:0},alternate:{revision:1,epoch:0}}},'write',[typedTaskPath,alternatePath,sprintPath]);
    // Exact named peer writes are checked in their canonical intent order.
    const planned=(await sdk.getDocFromServer(sdk.doc(db,alternatePath))).data().data;
    const alternateStart={...start,recordId:'alternate',revision:2,base:planned,desired:planned};
    await measure('sprint-start',alternateStart,'write',[controlPath,alternatePath]);
    const verifiedSprint={...moved,delivery:{...moved.delivery,verified:true}};
    await apply({...delivery,action:'verify',revision:8,mutationId:'verify-sprint-member',before:moved,desired:verifiedSprint});
    const gated={...verifiedSprint,delivery:{...verifiedSprint.delivery,merged:true}};
    await apply({...delivery,action:'merge',revision:9,mutationId:'merge-sprint-member',before:verifiedSprint,desired:gated});
    const release=slot('release','delivery',{name:'Delivery gate',status:'Planned',repo:'',version:'1.0',mainSha:'reviewed',
      notes:'',members:{},total:0,ready:0,lastReleasedAt:null});
    const releasePath=rowPath('release','delivery');
    await apply(release);
    const linked={...gated,delivery:{...gated.delivery,releaseId:'delivery',verified:false,merged:false}};
    await measure('release-assign',{...delivery,revision:10,mutationId:'assign-release',before:gated,desired:linked,
      releasePeers:{delivery:{revision:1,epoch:0}}},'write',[typedTaskPath,releasePath]);
    const behind={status:'Backlog',delivery:linked.delivery};
    await measure('sprint-progress',{...delivery,revision:11,mutationId:'sprint-progress',
      before:linked,desired:behind,peers:{alternate:{revision:3,epoch:0}}},'write',[typedTaskPath,alternatePath]);
    const proof={status:'Done',delivery:{...behind.delivery,verified:true}};
    await apply({...delivery,action:'verify',revision:12,mutationId:'verify-active',before:behind,desired:proof,
      peers:{alternate:{revision:4,epoch:0}}});
    const ready={...proof,delivery:{...proof.delivery,merged:true}};
    await apply({...delivery,action:'merge',revision:13,mutationId:'merge-active',before:proof,desired:ready,
      releasePeers:{delivery:{revision:2,epoch:0}}});
    const validatedRelease=(await sdk.getDocFromServer(sdk.doc(db,releasePath))).data().data;
    await measure('release-ready',patch(release,{...validatedRelease,status:'Ready'},
      {revision:3,base:validatedRelease}),'write',[releasePath]);
    const invalidatedAgain={status:'Backlog',delivery:{...ready.delivery,verified:false,merged:false}};
    await measure('task-sprint-release',{...delivery,revision:14,mutationId:'invalidate-active-gates',
      before:ready,desired:invalidatedAgain,peers:{alternate:{revision:5,epoch:0}},
      releasePeers:{delivery:{revision:4,epoch:0}}},'write',[typedTaskPath,alternatePath,releasePath]);
    // A gate-relevant evidence edit with unchanged sprint status needs only
    // the task and the affected release proof.
    const verifiedAgain={status:'Done',delivery:{...invalidatedAgain.delivery,verified:true}};
    await apply({...delivery,action:'verify',revision:15,mutationId:'verify-again',before:invalidatedAgain,
      desired:verifiedAgain,peers:{alternate:{revision:6,epoch:0}}});
    const readyAgain={...verifiedAgain,delivery:{...verifiedAgain.delivery,merged:true}};
    await apply({...delivery,action:'merge',revision:16,mutationId:'merge-again',before:verifiedAgain,
      desired:readyAgain,releasePeers:{delivery:{revision:5,epoch:0}}});
    const readyData=(await sdk.getDocFromServer(sdk.doc(db,releasePath))).data().data;
    await apply(patch(release,{...readyData,status:'Ready'},{revision:6,base:readyData,mutationId:'ready-again'}));
    await measure('release-status-invalidate',{...delivery,revision:17,mutationId:'evidence-changed',
      before:readyAgain,desired:{...readyAgain,delivery:{...readyAgain.delivery,verified:false,merged:false,evidence:'Updated QA'}},
      releasePeers:{delivery:{revision:7,epoch:0}}},'write',[typedTaskPath,releasePath]);

    const active=(await sdk.getDocFromServer(sdk.doc(db,alternatePath))).data();
    await env.withSecurityRulesDisabled(async context=>{
      const admin=context.firestore();
      const batch=sdk.writeBatch(admin);
      const members={...active.data.members};
      for(let index=0;index<99;index++){
        const key='fixture-task-'+index;
        members[key]=false;
        batch.set(sdk.doc(admin,rootPath+'/projectRecords/task-'+key),{key:'task-'+key,kind:'task',order:index+1,
          data:{id:key,title:'Sprint fixture '+index,status:'Backlog',priority:'Low'},
          delivery:{...initialDelivery,sprintId:'alternate'}});
      }
      batch.update(sdk.doc(admin,alternatePath),{data:{...active.data,members,total:100,remaining:99}});
      await batch.commit();
    });
    const full=(await sdk.getDocFromServer(sdk.doc(db,alternatePath))).data();
    const finish={...alternateStart,action:'finish',revision:full.revision,controlRevision:1,
      base:full.data,desired:full.data,mutationId:'sprint-finish'};
    await measure('sprint-finish',finish,'write',[controlPath,alternatePath]);
    await measure('sprint-finish-replay',finish,'duplicate',[]);

    const archive={...edit,action:'archive',revision:2,base:edit.desired,mutationId:'archive-risk'};
    await env.withSecurityRulesDisabled(async context=>{
      const admin=context.firestore();
      for(let start=0;start<1000;start+=250){
        const batch=sdk.writeBatch(admin);
        for(let j=start;j<start+250;j++){
          const key='unrelated-'+j;
          batch.set(sdk.doc(admin,rowPath('risk',key)),{governanceVersion:1,projectId,kind:'risk',id:key,data:risk,
            revision:1,creatorUid:uid,projectEpoch:0,createdAt:sdk.Timestamp.fromMillis(0),updatedAt:sdk.Timestamp.fromMillis(0),
            lastMutation:{id:key,actor:uid,baseRevision:0,projectEpoch:0,rowEpoch:0,action:'create',references:{}}});
        }
        await batch.commit();
      }
    });
    await measure('record-archive',archive,'write',[rowPath('risk','risk')]);
    await measure('record-restore',{...archive,action:'restore',mutationId:'restore-risk',revision:3,epoch:1},
      'write',[rowPath('risk','risk')]);

    const pilot=createSparkPilot({db,sdk:measured.sdk,uid,projectId:'demo-milvayo-spark'});
    const reviewer='moc-c7-reviewer';
    await observe('typed-grant-revoke',()=>pilot.grant(projectId,reviewer,'contributor'),'write',[rootPath]);
    const contributor=createGovernanceTransport({db:env.authenticatedContext(reviewer,{email_verified:true}).firestore(),
      sdk:measured.sdk,scope:{projectId:'demo-milvayo-spark',uid:reviewer,assertCurrent(){}}});
    const denied={...patch(field,{...field.desired,value:{text:'Invalid edit'}}),
      actor:reviewer,mutationId:'edit-approved-denied',revision:2,base:{...field.desired,value:{text:'Revised scope'}}};
    paths.length=0;measured.reset();
    const deniedStart=performance.now();
    await assert.rejects(contributor.apply(denied),{code:'permission-denied'});
    assert.equal(measured.snapshot().deniedRequests,1);
    assert.deepEqual(paths,[rowPath('pm-field','scope-description')]);
    rows.push({mode:'emulator',name:'c7-pm-approved-denial',latencyMs:performance.now()-deniedStart,...measured.snapshot()});
    await observe('typed-grant-revoke',()=>pilot.grant(projectId,reviewer,null),'write',[rootPath]);
    const recipient='moc-c7-recipient';
    const email='recipient@example.test';
    const invitation=prepareInvitation(projectId,email,'commenter');
    const invitePath=rootPath+'/invitations/'+invitation.invitationId;
    await observe('typed-invite-send',()=>pilot.sendInvitation(invitation),'write',[invitePath]);
    const recipientApi=createSparkPilot({db:env.authenticatedContext(recipient,{email_verified:true,email}).firestore(),
      sdk:measured.sdk,uid:recipient,projectId:'demo-milvayo-spark'});
    await observe('typed-invite-accept',()=>recipientApi.acceptInvitation(projectId,invitation.invitationId),
      'write',[rootPath,rootPath+'/inviteClaims/'+recipient,invitePath]);

    const canvas=createCanvasTransport({db,sdk:measured.sdk,scope:{uid,projectId:'demo-milvayo-spark',assertCurrent(){}}});
    const bid='governance-board';
    const boardPath=rootPath+'/canvasBoards/'+bid;
    await canvas.createBoard({projectId,boardId:bid,projectEpoch:0,mutationId:'board-create',title:'Governance evidence'});
    const board=await canvas.openBoard(projectId,bid);
    const context={project:{id:projectId},header:board,records:new Map(),actor:uid,sourceEpochs:{'risk-risk':2,
      'risk-retry':0,'phase-review':0,'risk-unrelated-0':0}};
    const base={type:'linked',x:0,y:0,width:240,height:144,zIndex:1,color:'',locked:false,
      groupId:'',members:[],text:'Governance source',sourceType:'risk',sourceMode:'live',sourceId:'risk',payload:'{}'};
    const planCanvas=(changes,mutationId)=>planCommand({...context,changes,mutationId});
    const canvasKey=key=>boardPath+'/canvasRows/'+key;
    const adopt=async keys=>{
      for(const key of keys)context.records.set(key,await canvas.readRow(projectId,bid,key));
    };
    const links=['risk','retry','unrelated-0'];
    for(const key of links){
      try { await canvas.apply(planCanvas([{kind:'object',id:key,action:'create',desired:{...base,sourceId:key}}],'link-'+key)); }
      catch(error) { throw Error('Create Canvas link '+key+': '+error.message,{cause:error}); }
      await adopt(['object-'+key]);
    }
    const move=planCanvas([{kind:'object',id:'risk',action:'patch',desired:{...base,x:20}}],'move-risk');
    await observe('canvas-governance-source-edit',()=>canvas.apply(move),'write',[canvasKey('object-risk')]);
    await adopt(['object-risk']);
    const frame={type:'frame',x:0,y:0,width:300,height:200,zIndex:0,color:'',locked:false,
      groupId:'',members:links,text:'Review sources',payload:''};
    const join=planCanvas([{kind:'object',id:'frame',action:'create',desired:frame},...links.map(key=>({
      kind:'object',id:key,action:'patch',desired:{...context.records.get('object-'+key).data,groupId:'frame'},
    }))],'group-governance');
    await observe('canvas-live-governance-frame',()=>canvas.apply(join),'write',
      join.rows.map(row=>canvasKey(rowKey(row.kind,row.id))));

  }
  const {makeProject}=require('../src/domain/model.cjs');
  const recordCodec=require('../src/cloud/schema.cjs');
  const {planPublication,digest}=require('../src/cloud/spark/publicationModel.cjs');
  const {verifyGovernanceBackup}=require('../src/cloud/spark/governanceBackup.cjs');
  for(const [name,projectId,count] of [
    ['page-1000','moc-c7-bounded-page',1000],['export-1000','moc-c7-verified-export',998],
  ]){
    const project=makeProject({id:projectId,name:'Governance capacity fixture'});
    const original=recordCodec.pack({projects:[project]});
    const plan=planPublication({format:'milvayo.cloud.backup.v1',schema:recordCodec.SCHEMA,
      records:original,checksum:digest(original)});
    const rootPath='sparkProjects/'+projectId;
    await env.withSecurityRulesDisabled(async context=>{
      const admin=context.firestore();
      await sdk.setDoc(sdk.doc(admin,rootPath),{id:projectId,protocol:2,state:'published',editVersion:1,
        name:project.name,migrationId:plan.migrationId,ownerUid:uid,roles:{},memberUids:[uid]});
      for(const row of plan.rows)await sdk.setDoc(sdk.doc(admin,rootPath+'/projectRecords/'+row.key),row);
      const stamp=sdk.Timestamp.fromMillis(0);
      for(let start=0;start<count;start+=250){
        const batch=sdk.writeBatch(admin);
        for(let j=start;j<Math.min(count,start+250);j++){
          const id='entry-'+String(j).padStart(4,'0');
          batch.set(sdk.doc(admin,rootPath+'/governanceRecords/risk-'+id),{
            governanceVersion:1,id,projectId,kind:'risk',revision:1,creatorUid:uid,projectEpoch:0,createdAt:stamp,updatedAt:stamp,
            lastMutation:{id,actor:uid,baseRevision:0,projectEpoch:0,rowEpoch:0,action:'create',references:{}},
            data:{title:'Risk '+j,category:'',type:'Threat',prob:1,impact:2,strategy:'',response:'',owner:'',status:'Open'},
          });
        }
        await batch.commit();
      }
    });
    paths.length=0;measured.reset();
    const start=performance.now();
    if(name==='page-1000'){
      let count=0,after;
      do {
        let unsubscribe;
        try{
          const page=await new Promise((resolve,reject)=>{unsubscribe=api.listenPage(projectId,after,resolve,reject);});
          count+=page.rows.length;
          assert.ok(page.rows.length<=100);
          after=page.after;
        }finally{unsubscribe?.();}
      }while(after);
      assert.equal(count,1000);
      assert.equal(measured.snapshot().listenerStarts,11);
      assert.equal(measured.snapshot().peakListeners,1);
    }else{
      const backup=verifyGovernanceBackup(await api.exportBackup(projectId));
      assert.equal(backup.typedRecords.length+backup.governanceRecords.length,1000);
      assert.equal(measured.snapshot().reads,2004);
    }
    assert.deepEqual(paths,[]);
    rows.push({mode:'emulator',name:'c7-'+name,latencyMs:performance.now()-start,...measured.snapshot()});
  }
  return [...rows,...await governanceScreenCosts(env,sdk,samples)];
}

async function governanceScreenCosts(env,sdk,samples){
  const {governanceScreen,governanceConnection,waitFor}=require('../tests/helpers/governance-screen.cjs');
  const uid='moc-c7-screen-owner',db=env.authenticatedContext(uid,{email_verified:true}).firestore();
  const output=[];
  const risk={title:'Delivery risk',category:'',type:'Threat',prob:1,impact:1,strategy:'',response:'',owner:'',status:'Open'};
  const sprint={name:'Sprint workflow',goal:'',start:'2027-01-01',end:'2027-01-12',state:'planned',
    startedAt:null,completedAt:null,members:{},total:0,remaining:0,history:{}};

  async function fixture(projectId,mode){
    const root='sparkProjects/'+projectId;
    const project={id:projectId,name:projectId,role:'owner',editVersion:1};
    const seed=async action=>env.withSecurityRulesDisabled(async context=>{
      const admin=context.firestore(),batch=sdk.writeBatch(admin);
      action((path,data)=>batch.set(sdk.doc(admin,root+path),data));
      await batch.commit();
    });
    await seed(write=>write('',{id:projectId,name:projectId,protocol:2,state:'published',editVersion:1,
      ownerUid:uid,roles:{},memberUids:[uid]}));
    const stamp=sdk.Timestamp.fromMillis(0);
    const row=(kind,id,data)=>({governanceVersion:1,projectId,kind,id,data,revision:1,creatorUid:uid,projectEpoch:0,
      createdAt:stamp,updatedAt:stamp,lastMutation:{id:'seed-'+id,actor:uid,baseRevision:0,projectEpoch:0,rowEpoch:0,
        action:'create',references:kind==='pm-field'?{'pm-doc-scope':0}:{}}});
    const writes=[], measured=meter(sdk,{recordWrite:ref=>writes.push(ref.path)});
    const memory=new Map();
    let loseAck=false, holdSnapshots=false, held;
    const storage={getItem:key=>memory.get(key),setItem(key,raw){
      // Lose the local completion acknowledgement after the real transaction.
      if(loseAck&&JSON.parse(raw).length===0)throw Error('Simulated lost acknowledgement');
      memory.set(key,raw);
    }};
    const connection=governanceConnection({uid,db,knownProjects:[project],storage,realProject:true,sdk:{...measured.sdk,
      onSnapshot(query,options,next,error){
        return measured.sdk.onSnapshot(query,options,snapshot=>{
          if(!holdSnapshots)next(snapshot);
          else if(!snapshot.metadata.fromCache&&!snapshot.metadata.hasPendingWrites)held={next,snapshot};
        },error);
      },
    }});
    const screen=governanceScreen({api:connection.api,mode,uid});
    const openProject=async()=>{
      await screen.press(projectId);
      await waitFor(()=>screen.get(mode==='delivery'?'Edit task delivery evidence':'Export verified governance backup'));
    };
    return {screen,row,seed,connection,lose(value){loseAck=value;},hold(){holdSnapshots=true;},
      heldRevisions(count){return held?.snapshot.docs.slice(0,count).every(doc=>doc.data().revision>=2);},
      deliver(){holdSnapshots=false;held.next(held.snapshot);held=undefined;},
      async open(costName){
        await screen.press('Load editable shared projects');
        if(costName)await this.measure(costName,[1,0,0],openProject);
        else await openProject();
      },
      async close(){screen.close();await connection.capture()?.close();},
      async measure(name,expected,action,targets=[]){
        writes.length=0;measured.reset();
        const start=performance.now();
        await action();
        const sample=measured.snapshot();
        assert.deepEqual([sample.reads,sample.writes,sample.deletes],expected,name);
        assert.deepEqual(writes,targets.map(path=>root+path),name);
        assert.ok(sample.peakListeners<=1,name);
        output.push({mode:'emulator',name:'c7-'+name,latencyMs:performance.now()-start,...sample});
      },
    };
  }

  for(let i=0;i<samples;i++){
    const delivery=await fixture('moc-c7-ui-sprint-'+i,'delivery');
    try{
      const sprintPath='/governanceRecords/sprint-delivery',controlPath='/governanceControl/sprint';
      await delivery.seed(write=>write(sprintPath,delivery.row('sprint','delivery',sprint)));
      await delivery.open('ui-sprint-project-open');
      const {screen,measure,connection}=delivery;
      await measure('ui-sprint-control-verify',[1,0,0],()=>screen.press('Open sprint workflow'));
      assert.equal(connection.capture().sprintControlBasis(),null);
      await measure('ui-sprint-start',[2,2,0],()=>screen.press('Start sprint'),[controlPath,sprintPath]);
      await waitFor(()=>screen.get('Finish sprint')&&!screen.get('Finish sprint').props.disabled);
      delivery.lose(true);
      await measure('ui-sprint-finish',[2,2,0],()=>screen.press('Finish sprint'),[controlPath,sprintPath]);
      assert.equal(connection.capture().journal()[0]?.state,'attempted');
      delivery.lose(false);
      await measure('ui-sprint-finish-replay',[2,0,0],()=>screen.press('Retry durable shared edit'));
      assert.equal(connection.capture().journal().length,0);
    }finally{await delivery.close();}

    const conflict=await fixture('moc-c7-ui-conflict-'+i,'delivery');
    try{
      const {seed,row,screen,connection,measure}=conflict;
      await seed(write=>write('/governanceRecords/sprint-delivery',row('sprint','delivery',sprint)));
      await conflict.open();
      await screen.press('Open sprint workflow');
      // Seed an intervening singleton revision after verification to model a completed competing sprint.
      await seed(write=>write('/governanceControl/sprint',{activeId:'',revision:2,projectEpoch:0,
        lastMutation:{id:'other-finish',actor:uid,sprintId:'other-sprint',action:'finish'}}));
      await measure('ui-sprint-control-conflict',[2,0,0],()=>screen.press('Start sprint'));
      assert.equal(connection.capture().journal()[0].intent.controlRevision,0);
      assert.equal(connection.capture().sprintControlBasis(),undefined);
    }finally{await conflict.close();}

    const pm=await fixture('moc-c7-ui-pmi-'+i,'projects');
    try{
      const {seed,row,screen,connection,measure}=pm;
      const fieldPath='/governanceRecords/pm-field-scope-description';
      await seed(write=>{
        write('/governanceRecords/pm-doc-scope',row('pm-doc','scope',{status:'Draft'}));
        write(fieldPath,row('pm-field','scope-description',{docKey:'scope',fieldKey:'description',itemId:'',value:{text:'Scope'}}));
      });
      await pm.open();
      screen.segment('pm-doc');
      await screen.press('Archive field');
      await measure('ui-pmi-field-archive',[1,1,0],()=>screen.press('Save shared change'),[fieldPath]);
      await waitFor(()=>!screen.get('Archive field'));
      await screen.press('Show archived fields');
      await waitFor(()=>screen.get('Restore field')&&!screen.get('Restore field').props.disabled);
      await screen.press('Restore field');
      pm.lose(true);
      await measure('ui-pmi-field-restore',[1,1,0],()=>screen.press('Save shared change'),[fieldPath]);
      assert.equal(connection.capture().journal()[0]?.state,'attempted');
      pm.lose(false);
      await measure('ui-pmi-lifecycle-replay',[1,0,0],()=>screen.press('Retry durable shared edit'));
      assert.equal(connection.capture().journal().length,0);
    }finally{await pm.close();}
  }

  const tasks=await fixture('moc-c7-ui-1000-tasks','delivery');
  try{
    for(let start=0;start<1000;start+=250)await tasks.seed(write=>{
      for(let index=start;index<start+250;index++){
        const id='task-'+String(index).padStart(4,'0'),key='task-'+id;
        write('/projectRecords/'+key,{key,kind:'task',order:index,data:{id,title:'Task '+index,status:'Backlog',priority:'Low'}});
      }
    });
    await tasks.open();
    await tasks.measure('ui-task-page-1000',[0,0,0],async()=>{
      const {screen}=tasks;
      await screen.press('Edit task delivery evidence');
      for(let count=100;count<=1000;count+=100){
        await waitFor(()=>screen.controls('Edit evidence and assignments').length===count&&!!screen.get('Load next task page'));
        assert.equal(screen.controls('Edit evidence and assignments').filter(node=>!node.props.disabled).length,100);
        await screen.press('Load next task page');
      }
      await waitFor(()=>screen.get('Show delivery records')&&!screen.get('Load next task page'));
      assert.equal(screen.controls('Edit evidence and assignments').every(node=>node.props.disabled),true);
    });
  }finally{await tasks.close();}

  const pages=await fixture('moc-c7-ui-pending','projects');
  try{
    await pages.seed(write=>{
      for(let index=0;index<101;index++){
        const id='risk-'+String(index).padStart(3,'0');
        write('/governanceRecords/risk-'+id,pages.row('risk',id,{...risk,title:'Risk '+index}));
      }
    });
    await pages.open();
    pages.screen.segment('risk');
    pages.hold();
    for(const index of [0,1]){
      await pages.screen.press('Edit',index);
      if(index===0)await pages.measure('ui-ordinary-edit',[1,1,0],()=>pages.screen.press('Save shared change'),
        ['/governanceRecords/risk-risk-000']);
      else await pages.screen.press('Save shared change');
    }
    await waitFor(()=>pages.heldRevisions(2));
    await pages.measure('ui-revision-bookkeeping',[0,0,0],()=>{
      const edits=pages.screen.controls('Edit');
      assert.equal(edits.length,100);
      assert.deepEqual(edits.slice(0,3).map(node=>node.props.disabled),[true,true,false]);
      pages.deliver();
      assert.deepEqual(pages.screen.controls('Edit').slice(0,3).map(node=>node.props.disabled),[false,false,false]);
    });
    await pages.measure('ui-cached-page-block',[0,0,0],async()=>{
      await pages.screen.press('Load next shared page');
      await waitFor(()=>pages.screen.controls('Edit').length===101);
      const edits=pages.screen.controls('Edit');
      assert.equal(edits.filter(node=>!node.props.disabled).length,1);
      // Exercise the guard even if a platform somehow invokes a disabled control.
      await edits[0].props.onPress();
      assert.equal(pages.screen.get('Save shared change'),undefined);
    });
  }finally{await pages.close();}
  return output;
}

module.exports = {governanceEmulatorScenarios,governanceOfflineScenarios};
