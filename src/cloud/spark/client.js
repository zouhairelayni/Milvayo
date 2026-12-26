// /src/cloud/spark/client.js
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as sdk from 'firebase/firestore';
import {getSparkAccount} from '../auth/client';
import {acquireLocalWriter} from '../localWriter';
const {createSparkPilot}=require('./transport.cjs');
const {openTaskSync}=require('./taskSync.cjs');
const {openMigrationStage}=require('./migrationStage.cjs');
const {prepareInvitation,invitationFromLink,invitationLink}=require('./invitations.cjs');

let db;
export function openSparkCollaboration(expectedUid) {
  const {controller, emulator}=getSparkAccount();
  if(!emulator || !controller) throw Error('Spark collaboration requires the Milvayo demo emulator');
  const scope=controller.captureVerifiedScope();
  if(expectedUid!==undefined && scope.uid!==expectedUid) throw Object.assign(Error('Account changed'),{code:'auth/account-changed'});
  if(!db) {
    db=sdk.getFirestore(emulator.app);
    sdk.connectFirestoreEmulator(db, emulator.host, 8189);
  }
  const pilot=createSparkPilot({db,sdk,uid:scope.uid,projectId:scope.projectId});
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
      const session=await openTaskSync({controller,db,sdk,storage:AsyncStorage,projectId:pid,acquireWriter:acquireLocalWriter});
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
