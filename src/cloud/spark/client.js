// /src/cloud/spark/client.js
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as sdk from 'firebase/firestore';
import {getSparkAccount} from '../auth/client';
import {acquireLocalWriter} from '../localWriter';
const {createSparkPilot}=require('./transport.cjs');
const {openTaskSync}=require('./taskSync.cjs');
const {openMigrationStage,planMigration,migrationSourceFromWorkspace}=require('./migrationStage.cjs');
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

const openPublications=new Set();
export async function prepareSparkPublication(project, expectedUid, {resume=false}={}) {
  const {controller,emulator}=getSparkAccount();
  if(!controller||!emulator) throw Error('Shared publication requires the Spark demo emulators');
  const scope=controller.captureVerifiedScope();
  if(scope.uid!==expectedUid) throw Error('Account changed');
  const api=createPublication({db:getDemoFirestore(emulator),sdk,scope});
  const key='milvayo:spark:publication:'+scope.key+':'+require('./model.cjs').id(project.id);
  if(openPublications.has(key)) throw Error('The publication is already preparing');
  openPublications.add(key);
  let release;
  try {
    release=await acquireLocalWriter(key);
    scope.assertCurrent();
    let saved=await AsyncStorage.getItem(key);
    scope.assertCurrent();
    if(saved&&!resume) throw Error('This project already has a staged copy. Use resume to publish that original copy.');
    if(!saved) {
      if(resume) throw Error('There is no staged publication to resume');
      const backup=migrationSourceFromWorkspace({projects:[project]});
      planPublication(backup);
      const staged=planMigration(backup);
      await openSparkMigrationStage(staged.id).stage(staged);
      scope.assertCurrent();
      await AsyncStorage.setItem(key,staged.id);
      saved=staged.id;
    }
    scope.assertCurrent();
    return await api.prepare(openSparkMigrationStage(saved));
  } finally {
    try { await release?.(); } finally { openPublications.delete(key); }
  }
}
