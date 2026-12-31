// /src/store/accountStorage.cjs
'use strict';
const {sha256}=require('js-sha256');
const ws=require('./workspaces.cjs');

function accountStorage(base,projectId,uid){
 if(![projectId,uid].every(v=>typeof v==='string'&&v.length))throw Error('Missing workspace scope');
 const prefix='milvayo:account:v1:'+encodeURIComponent(projectId)+':'+encodeURIComponent(uid)+':';
 const key=k=>prefix+k;
 return Object.freeze({
  prefix,getItem:k=>base.getItem(key(k)),setItem:(k,v)=>base.setItem(key(k),v),
  removeItem:k=>base.removeItem(key(k)),
  getAllKeys:async()=> (await base.getAllKeys()).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length)),
  multiGet:async keys=>(await base.multiGet(keys.map(key))).map(([k,v])=>{
   if(!k.startsWith(prefix))throw Error('Unexpected storage scope');
   return [k.slice(prefix.length),v];
  }),
  multiSet:entries=>base.multiSet(entries.map(([k,v])=>[key(k),v])),
  multiRemove:keys=>base.multiRemove(keys.map(key))
 });
}
function blank(model){
 const p=model.makeProject({id:model.id('project'),name:'First project',code:'PROJ'});
 return {schemaVersion:1,selectedId:p.id,projects:[p],portfolios:[],programs:[],backups:[],activity:[],revision:1};
}
module.exports={accountStorage,blank};

// Only an owner-supplied complete backup can cross the unowned storage boundary.
async function recoverCopy(storage,index,text,digest,normalize,confirmed){
 if(confirmed!==true||sha256(text)!==digest)throw Error('Confirm the original backup again.');
 const payload=require('./importFiles.cjs').parseBackupJson(text);
 if(payload.format!=='niyarvo.workspace.v1'||!payload.workspace?.projects?.length)throw Error('Select a workspace backup.');
 const id='copy-'+digest.slice(0,48), key=ws.keyFor(id);
 const existing=await storage.getItem(key);
 if(index.items.some(item=>item.id===id)){
  if(!existing)throw Error('Recovered workspace unavailable.');
  return index;
 }
 const next=ws.addItem(index,'Backup '+digest.slice(0,10),id);
 const raw=JSON.stringify(payload.workspace);
 normalize(payload.workspace);
 if(existing!==null&&existing!==raw)throw Error('Recovery destination changed.');
 if(existing===null)await storage.setItem(key,raw);
 if(sha256(await storage.getItem(key)||'')!==sha256(raw))throw Error('Recovery copy verification failed.');
 return {...next,activeId:index.activeId};
}
module.exports.recoverCopy=recoverCopy;
