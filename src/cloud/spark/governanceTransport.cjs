// /src/cloud/spark/governanceTransport.cjs
'use strict';

const {id} = require('./model.cjs');
const {normalizeDeliveryIntent,planDelivery,planSprintPeer,planReleasePeer} = require('./governanceDelivery.cjs');
const {stable} = require('./canvasModel.cjs');
const {encodeGovernanceBackup,MAX_ROWS,MAX_BYTES} = require('./governanceBackup.cjs');
const {utf8Bytes}=require('../../store/importFiles.cjs');
const {governanceKey, normalizeIntent, planWrite, planWbsParent, validateData, normalizePreferenceIntent} = require('./governanceModel.cjs');

function createGovernanceTransport({db, sdk, scope}) {
  if (scope.projectId !== 'demo-milvayo-spark' || db?.app?.options?.projectId !== scope.projectId) {
    throw Error('Shared governance requires the Milvayo demo emulator');
  }

  async function apply(input, {uncertain = false} = {}) {
    scope.assertCurrent();
    const intent = input.kind === 'delivery' ? normalizeDeliveryIntent(input) :
      input.kind === 'governance-preference' ? normalizePreferenceIntent(input) : normalizeIntent(input);
    if (intent.actor !== scope.uid) throw Error('Governance intent account changed');
    if(intent.kind==='governance-preference'){
      const ref=sdk.doc(db,'sparkProjects',intent.projectId,'governancePreferences',scope.uid);
      const result=await sdk.runTransaction(db,async tx=>{
        scope.assertCurrent();
        const old=(await tx.get(ref)).data();
        scope.assertCurrent();
        const before=old?{watching:old.watching,lastReadId:old.lastReadId,lastReadAt:old.lastReadAt}:
          {watching:false,lastReadId:'',lastReadAt:null};
        const conflict=()=>{throw Object.assign(Error('Review the original preference change'),{code:'conflict'});};
        const {revision,projectEpoch,desired,action}=intent;
        const lastMutation={id:intent.mutationId,actor:scope.uid,action,baseRevision:revision};
        if(old?.lastMutation?.id===intent.mutationId){
          if(old.revision!==revision+1||old.projectEpoch!==projectEpoch||stable(old.lastMutation)!==stable(lastMutation)||
            stable(before)!==stable(desired))conflict();
          return {outcome:'duplicate',revision:old.revision};
        }
        if((old?.revision??0)!==revision||stable(before)!==stable(intent.base))conflict();
        const stamp=desired.lastReadAt;
        tx.set(ref,{...desired,lastReadAt:stamp?new sdk.Timestamp(stamp.seconds,stamp.nanoseconds):null,
          projectEpoch,revision:revision+1,lastMutation});
        return {outcome:'write',revision:revision+1};
      },{maxAttempts:2});
      scope.assertCurrent();
      return result;
    }
    if (intent.kind === 'delivery') {
      const ref = sdk.doc(db,'sparkProjects',intent.projectId,'projectRecords','task-'+intent.taskId);
      const result = await sdk.runTransaction(db, async tx=>{
        scope.assertCurrent();
        const current = (await tx.get(ref)).data();
        scope.assertCurrent();
        const refs=[...Object.keys(intent.peers).map(key=>({kind:'sprint',key})),
          ...Object.keys(intent.releasePeers).map(key=>({kind:'release',key}))];
        const peers=await Promise.all(refs.map(async ({kind,key})=>{
          const target=sdk.doc(db,'sparkProjects',intent.projectId,'governanceRecords',kind+'-'+key);
          return {kind,key,target,current:(await tx.get(target)).data()};
        }));
        scope.assertCurrent();
        const {fields,...receipt}=planDelivery(intent,current);
        const stamp=sdk.serverTimestamp();
        const replay=receipt.outcome==='duplicate';
        const updates=peers.map(peer=>({...peer,fields:peer.kind==='sprint' ?
          planSprintPeer(intent,peer.key,peer.current,stamp,replay) : planReleasePeer(intent,peer.key,peer.current,replay)}));
        if(fields)tx.update(ref,fields);
        for(const peer of updates)if(peer.fields)tx.update(peer.target,{...peer.fields,updatedAt:stamp});
        return {...receipt, revisions: [
          {kind:'task', id:intent.taskId, revision:receipt.revision},
          ...updates.filter(peer=>peer.fields || replay && !(peer.kind==='sprint' && peer.current.data.state==='completed'))
            .map(peer=>({kind:peer.kind,id:peer.key,revision:peer.fields?.revision??peer.current.revision})),
        ]};
      },{maxAttempts:2});
      scope.assertCurrent();
      return result;
    }
    const target = sdk.doc(db, 'sparkProjects', intent.projectId, 'governanceRecords',
      governanceKey(intent.recordKind, intent.recordId));

    async function create() {
      const {fields, ...result} = planWrite(intent, undefined, sdk.serverTimestamp());
      await sdk.setDoc(target, fields);
      scope.assertCurrent();
      return result;
    }

    const hasWbsParents=Object.keys(intent.parents??{}).length>0;
    if (intent.action === 'create' && !hasWbsParents) {
      if (!uncertain) return create();
      const existing = await sdk.getDocFromServer(target);
      scope.assertCurrent();
      if (!existing.exists()) return create();
      return planWrite(intent, existing.data());
    }

    const isSprintTransition = ['start','finish'].includes(intent.action);
    const result = await sdk.runTransaction(db, async tx => {
      scope.assertCurrent();
      const control = isSprintTransition ? sdk.doc(db, 'sparkProjects', intent.projectId, 'governanceControl', 'sprint') : null;
      const existing = hasWbsParents && intent.action==='create' && !uncertain ? null : await tx.get(target);
      const parents=await Promise.all(Object.keys(intent.parents??{}).map(async key=>{
        const ref=sdk.doc(db,'sparkProjects',intent.projectId,'governanceRecords','wbs-'+key);
        return {key,ref,row:(await tx.get(ref)).data()};
      }));
      const pointer = control ? (await tx.get(control)).data() : null;
      scope.assertCurrent();
      const stamp=sdk.serverTimestamp();
      const {fields, ...receipt} = planWrite(intent, existing?.data(), stamp);
      const updates=parents.map(parent=>({...parent,fields:planWbsParent(intent,parent.key,parent.row,stamp,receipt.outcome==='duplicate')}));
      let sprintControl;
      if (control) {
        const starting = intent.action === 'start';
        const expected = {activeId: starting ? intent.recordId : '', revision: intent.controlRevision + 1,
          projectEpoch: intent.projectEpoch,
          lastMutation: {id: intent.mutationId, actor: intent.actor, sprintId: intent.recordId, action: intent.action}};
        const matches = receipt.outcome === 'duplicate' ?
          stable(pointer) === stable(expected) :
          (pointer?.revision ?? 0) === intent.controlRevision &&
            (pointer?.activeId ?? '') === (starting ? '' : intent.recordId);
        if (!matches) throw Object.assign(Error('Sprint control changed; review the original intent'), {code:'conflict'});
        if (fields) tx.set(control, expected);
        sprintControl = expected;
      }
      if (fields) {
        if(intent.action==='create')tx.set(target,fields);
        else tx.update(target, fields);
      }
      for(const parent of updates)if(parent.fields)tx.update(parent.ref,parent.fields);
      return {...receipt, ...(sprintControl ? {sprintControl} : {}),
        revisions: [{kind:intent.recordKind,id:intent.recordId,revision:receipt.revision},
          ...updates.map(parent=>({kind:'wbs',id:parent.key,revision:parent.fields?.revision??parent.row.revision}))]};
    }, {maxAttempts: 2});
    scope.assertCurrent();
    return result;
  }

  function listenPage(projectId, after, onPage, onError) {
    scope.assertCurrent();
    const collection = sdk.collection(db, 'sparkProjects', id(projectId), 'governanceRecords');
    const query = sdk.query(collection, sdk.orderBy(sdk.documentId()),
      ...(after === undefined ? [] : [sdk.startAfter(id(after))]), sdk.limit(100));
    return sdk.onSnapshot(query, {includeMetadataChanges: true}, snapshot => {
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
      try {
        scope.assertCurrent();
        const rows = snapshot.docs.map(doc => {
          const row = doc.data();
          if (row.governanceVersion !== 1 || row.projectId !== projectId ||
            governanceKey(row.kind, row.id) !== doc.id) throw Error('Invalid governance record scope');
          validateData(row.kind, row.data);
          return row;
        });
        onPage({rows, after: snapshot.size === 100 ? snapshot.docs.at(-1).id : undefined,
          complete: snapshot.size < 100});
      } catch (error) { onError(error); }
    }, onError);
  }

  async function readRecord(projectId, kind, recordId) {
    scope.assertCurrent();
    const key = governanceKey(kind, recordId);
    const snapshot = await sdk.getDocFromServer(sdk.doc(db,'sparkProjects',id(projectId),'governanceRecords',key));
    scope.assertCurrent();
    if(snapshot.metadata?.fromCache||snapshot.metadata?.hasPendingWrites)throw Error('Record revision is not server confirmed');
    const row = snapshot.data();
    if (!row) return null;
    if (row.governanceVersion !== 1 || row.projectId !== projectId || row.kind !== kind || row.id !== recordId)
      throw Error('Invalid governance record scope');
    validateData(row.kind, row.data);
    return row;
  }

  async function readSprintControl(projectId) {
    scope.assertCurrent();
    const ref=sdk.doc(db,'sparkProjects',id(projectId),'governanceControl','sprint');
    const snapshot=await sdk.getDocFromServer(ref);
    scope.assertCurrent();
    if(snapshot.metadata?.fromCache||snapshot.metadata?.hasPendingWrites)throw Error('Sprint control is not server confirmed');
    return snapshot.data()??null;
  }

  async function readPreference(projectId) {
    scope.assertCurrent();
    const ref=sdk.doc(db,'sparkProjects',id(projectId),'governancePreferences',scope.uid);
    const result=(await sdk.getDocFromServer(ref)).data();
    scope.assertCurrent();
    return result??null;
  }

  async function exportBackup(projectId) {
    id(projectId);
    async function scan() {
      scope.assertCurrent();
      const [root,control]=await Promise.all([
        sdk.getDocFromServer(sdk.doc(db,'sparkProjects',projectId)),
        sdk.getDocFromServer(sdk.doc(db,'sparkProjects',projectId,'governanceControl','sprint')),
      ]);
      scope.assertCurrent();
      let count=0, bytes=0;
      const families=[];
      for(const family of ['projectRecords','governanceRecords']){
        const collection=sdk.collection(db,'sparkProjects',projectId,family);
        const rows=[];
        let after;
        do{
          const page=await sdk.getDocsFromServer(sdk.query(collection,sdk.orderBy(sdk.documentId()),
            ...(after?[sdk.startAfter(after)]:[]),sdk.limit(100)));
          scope.assertCurrent();
          for(const entry of page.docs){
            const row=entry.data();
            const key=family==='projectRecords'?row.key:governanceKey(row.kind,row.id);
            if(key!==entry.id)throw Error('Shared governance archive contains a mismatched record address');
            bytes+=utf8Bytes(stable(row));
            if(++count>MAX_ROWS||bytes>MAX_BYTES)throw Error('Governance export exceeds the supported archive size');
            rows.push(row);
          }
          after=page.size===100?page.docs.at(-1).id:undefined;
        }while(after);
        families.push(rows);
      }
      const project=root.data();
      return {root:stable(project),archive:encodeGovernanceBackup(project,...families,control.data())};
    }
    const before=await scan();
    const after=await scan();
    if(after.root!==before.root||after.archive!==before.archive)throw Object.assign(Error('Shared governance changed during export'),{code:'conflict'});
    scope.assertCurrent();
    return before.archive;
  }

  return {apply, listenPage, exportBackup, readPreference, readSprintControl, readRecord};

}

module.exports = {createGovernanceTransport};
