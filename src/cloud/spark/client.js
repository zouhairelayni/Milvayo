// /src/cloud/spark/client.js
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as sdk from 'firebase/firestore';
import {getSparkAccount} from '../auth/client';
import {acquireLocalWriter} from '../localWriter';
const {createSparkPilot}=require('./transport.cjs');
const {openTaskSync}=require('./taskSync.cjs');
const {openMigrationStage,migrationSourceFromWorkspace}=require('./migrationStage.cjs');
const {planPublication}=require('./publicationModel.cjs');
const {createPublication}=require('./publication.cjs');
const {prepareInvitation,invitationFromLink,invitationLink}=require('./invitations.cjs');

const databases=new WeakMap();
function getTargetFirestore(target) {
  let db=databases.get(target.app);
  if(!db) {
    db=sdk.getFirestore(target.app);
    if(!target.live)sdk.connectFirestoreEmulator(db, target.host, 8189);
    databases.set(target.app,db);
  }
  return db;
}
// A local shortcut only. Opening still fetches the authorized project root.
export async function lastSharedProject(uid, id) {
  const {controller,target}=getSparkAccount();
  if(!target?.live)return null;
  const scope=controller.captureVerifiedScope();
  if(scope.uid!==uid)return null;
  const key=scope.key+':last-shared-task-project:v1';
  if(id)await AsyncStorage.setItem(key,id);
  const value=id||await AsyncStorage.getItem(key);
  scope.assertCurrent();
  return value;
}
export function openSparkCollaboration(expectedUid) {
  const {controller, target}=getSparkAccount();
  if(!target || !controller) throw Error('Spark collaboration requires a verified shared account');
  const scope=controller.captureVerifiedScope();
  if(expectedUid!==undefined && scope.uid!==expectedUid) throw Object.assign(Error('Account changed'),{code:'auth/account-changed'});
  const firestore=getTargetFirestore(target);
  const pilot=createSparkPilot({target,db:firestore,sdk,uid:scope.uid,projectId:scope.projectId});
  const bind=operation=>async(...args)=>{
    scope.assertCurrent();
    const result=await operation(...args);
    scope.assertCurrent();
    return result;
  };
  return {
    live:target.live===true,
    createProject:bind(pilot.createProject),
    listProjects:bind(pilot.listProjects),
    openProject:bind(pilot.openProject),
    getTask:bind(pilot.getTask),
    grant:bind(pilot.grant),
    sendInvitation:bind(pilot.sendInvitation),
    acceptInvitation:bind(pilot.acceptInvitation),
    revokeInvitation:bind(pilot.revokeInvitation),
    listInvitations:bind(pilot.listInvitations),
    prepareInvitation:(pid,email,role,projectEpoch)=>{
      scope.assertCurrent();
      return prepareInvitation(pid,email,role,{crypto:Crypto,projectEpoch});
    },
    openTaskSync:async (pid,editVersion)=>{
      scope.assertCurrent();
      const session=await openTaskSync({target,controller,db:firestore,sdk,storage:AsyncStorage,projectId:pid,acquireWriter:acquireLocalWriter,editVersion});
      try{scope.assertCurrent();return session;}
      catch(error){await session.close();throw error;}
    },
    invitationFromLink,
    invitationLink,
  };
}

// Explicit callers can verify a local staging archive without opening Firestore.
export function openSparkMigrationStage(id) {
  const {controller}=getSparkAccount();
  if(!controller) throw Error('A verified Milvayo account is required');
  return openMigrationStage({controller,storage:AsyncStorage,acquireWriter:acquireLocalWriter,id});
}

export function openSparkPublication(expectedUid) {
  const {controller,target}=getSparkAccount();
  if(!controller||!target) throw Error('Shared publication requires a verified shared account');
  const scope=controller.captureVerifiedScope();
  if(scope.uid!==expectedUid) throw Error('Account changed');
  return createPublication({target,db:getTargetFirestore(target),sdk,scope});
}

export function inspectSparkPublication(project) {
  return planPublication(migrationSourceFromWorkspace({projects:[project]})).rows.length;
}

const {openPublicationSession}=require('./publicationStage.cjs');

export async function prepareSparkPublication(project, expectedUid, {resume=false,recovery,archive,editable=false}={}) {
  const {controller,target}=getSparkAccount();
  if(!controller||!target) throw Error('Shared publication requires a verified shared account');
  const scope=controller.captureVerifiedScope();
  if(scope.uid!==expectedUid) throw Error('Account changed');
  const api=createPublication({target,db:getTargetFirestore(target),sdk,scope});
  return openPublicationSession({
    api, scope, storage:AsyncStorage, acquireWriter:acquireLocalWriter,
    openStage:id=>openMigrationStage({controller,storage:AsyncStorage,acquireWriter:acquireLocalWriter,id}),
    projectId:project?.id??recovery?.projectId, resume, recovery, editable,
    source:()=>archive??migrationSourceFromWorkspace({projects:[project]}),
  });
}

const {createCanvasTransport}=require('./canvasTransport.cjs');
const {openCanvasSync}=require('./canvasSync.cjs');
const {openCanvasStage}=require('./canvasStage.cjs');

export function openSparkCanvas(expectedUid) {
  const {controller,target}=getSparkAccount();
  if(!controller||!target)throw Error('Shared Canvas requires a verified shared account');
  const scope=controller.captureVerifiedScope();
  if(scope.uid!==expectedUid)throw Error('Account changed');
  const db=getTargetFirestore(target);
  const transport=createCanvasTransport({target,db,sdk,scope});
  return {
    ...transport,
    async session(projectId,boardId) {
      scope.assertCurrent();
      const session=await openCanvasSync({target,controller,db,sdk,storage:AsyncStorage,projectId,boardId,acquireWriter:acquireLocalWriter});
      try {scope.assertCurrent();return session;}
      catch(error){await session.close();throw error;}
    },
    async pendingHeaders(projectId) {
      scope.assertCurrent();
      const prefix=scope.key+':canvas:';
      const suffix=':milvayo-spark-pilot-v1:'+scope.uid+':'+projectId+':canvas-v1';
      const keys=(await AsyncStorage.getAllKeys()).filter(key=>key.startsWith(prefix)&&key.endsWith(suffix));
      const entries=keys.length?await AsyncStorage.multiGet(keys):[];
      scope.assertCurrent();
      return entries.flatMap(([,raw])=>{
        const item=JSON.parse(raw??'[]')[0];
        return item?.intent?.kind==='canvas-header'?[item]:[];
      });
    },
    stage:(projectId,boardId,archive,projectEpoch)=>openCanvasStage({scope,projectId,boardId,archive,projectEpoch,storage:AsyncStorage,
      acquireWriter:acquireLocalWriter,transport}),
    async loadViewport(projectId,boardId) {
      scope.assertCurrent();
      const raw=await AsyncStorage.getItem(scope.key+':canvas-viewport:'+projectId+':'+boardId);
      scope.assertCurrent();
      return raw ? require('../../domain/canvas.cjs').viewport(JSON.parse(raw)) : {x:32,y:32,scale:1};
    },
    async saveViewport(projectId,boardId,value) {
      scope.assertCurrent();
      const pose=require('../../domain/canvas.cjs').viewport(value);
      await AsyncStorage.setItem(scope.key+':canvas-viewport:'+projectId+':'+boardId,JSON.stringify(pose));
      scope.assertCurrent();
    },
  };
}
