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
    grant:bind(pilot.grant),
    sendInvitation:bind(pilot.sendInvitation),
    acceptInvitation:bind(pilot.acceptInvitation),
    revokeInvitation:bind(pilot.revokeInvitation),
    listInvitations:bind(pilot.listInvitations),
    prepareInvitation:(pid,email,role)=>{
      scope.assertCurrent();
      return prepareInvitation(pid,email,role,{crypto:Crypto});
    },
    openTaskSync:async pid=>{
      scope.assertCurrent();
      const session=await openTaskSync({controller,db:firestore,sdk,storage:AsyncStorage,projectId:pid,acquireWriter:acquireLocalWriter});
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

const {preparePublicationStage}=require('./publicationStage.cjs');

export async function prepareSparkPublication(project, expectedUid, {resume=false,recovery,archive}={}) {
  const {controller,emulator}=getSparkAccount();
  if(!controller||!emulator) throw Error('Shared publication requires the Spark demo emulators');
  const scope=controller.captureVerifiedScope();
  if(scope.uid!==expectedUid) throw Error('Account changed');
  const draft=await preparePublicationStage({
    scope, storage:AsyncStorage, acquireWriter:acquireLocalWriter,
    openStage:id=>openMigrationStage({controller,storage:AsyncStorage,acquireWriter:acquireLocalWriter,id}),
    projectId:recovery?.projectId??project.id, resume, recovery,
    source:()=>archive??migrationSourceFromWorkspace({projects:[project]}),
  });
  try {
    scope.assertCurrent();
    const api=createPublication({db:getDemoFirestore(emulator),sdk,scope});
    return {...api.preparePlan(draft.plan),close:draft.close};
  } catch(error) {
    await draft.close();
    throw error;
  }
}
