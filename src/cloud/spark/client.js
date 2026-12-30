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

let db;
function getDemoFirestore(emulator) {
  if(!db) {
    db=sdk.getFirestore(emulator.app);
    sdk.connectFirestoreEmulator(db, emulator.host, 8189);
  }
  return db;
}
export function openSparkCollaboration(expectedUid) {
  const {controller, emulator}=getSparkAccount();
  if(!emulator || !controller) throw Error('Spark collaboration requires the Milvayo demo emulator');
  const scope=controller.captureVerifiedScope();
  if(expectedUid!==undefined && scope.uid!==expectedUid) throw Object.assign(Error('Account changed'),{code:'auth/account-changed'});
  const firestore=getDemoFirestore(emulator);
  const pilot=createSparkPilot({db:firestore,sdk,uid:scope.uid,projectId:scope.projectId});
  const bind=operation=>async(...args)=>{
    scope.assertCurrent();
    const result=await operation(...args);
    scope.assertCurrent();
    return result;
  };
  return {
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
      const session=await openTaskSync({controller,db:firestore,sdk,storage:AsyncStorage,projectId:pid,acquireWriter:acquireLocalWriter,editVersion});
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
  const {controller,emulator}=getSparkAccount();
  if(!controller||!emulator) throw Error('Shared publication requires the Spark demo emulators');
  const scope=controller.captureVerifiedScope();
  if(scope.uid!==expectedUid) throw Error('Account changed');
  return createPublication({db:getDemoFirestore(emulator),sdk,scope});
}

export function inspectSparkPublication(project) {
  return planPublication(migrationSourceFromWorkspace({projects:[project]})).rows.length;
}

const {openPublicationSession}=require('./publicationStage.cjs');

export async function prepareSparkPublication(project, expectedUid, {resume=false,recovery,archive,editable=false}={}) {
  const {controller,emulator}=getSparkAccount();
  if(!controller||!emulator) throw Error('Shared publication requires the Spark demo emulators');
  const scope=controller.captureVerifiedScope();
  if(scope.uid!==expectedUid) throw Error('Account changed');
  const api=createPublication({db:getDemoFirestore(emulator),sdk,scope});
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
  const {controller,emulator}=getSparkAccount();
  if(!controller||!emulator)throw Error('Shared Canvas requires the Spark demo emulators');
  const scope=controller.captureVerifiedScope();
  if(scope.uid!==expectedUid)throw Error('Account changed');
  const db=getDemoFirestore(emulator);
  const transport=createCanvasTransport({db,sdk,scope});
  return {
    ...transport,
    async session(projectId,boardId) {
      scope.assertCurrent();
      const session=await openCanvasSync({controller,db,sdk,storage:AsyncStorage,projectId,boardId,acquireWriter:acquireLocalWriter});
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
