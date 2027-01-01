// /src/cloud/spark/ownedWorkspace.cjs
'use strict';
const {sha256}=require('js-sha256');
const {id,incarnation}=require('./model.cjs');

// The controlled profile reserves one private protocol-1 root per account.
// Its address is not an authorization secret. Rules independently bind the UID.
function ownedId(uid){
 return 'personal-'+sha256(JSON.stringify(['milvayo','v1',id(uid)]));
}
async function discoverOwned(api,uid){
 const pid=ownedId(uid);
 if(api.live!==true)throw Error('Hosted account required');
 const result=await api.listProjects({namedId:pid});
 if(result.snapshots?.length||result.rows.length>1)throw Error('Unexpected workspace profile');
 if(!result.rows.length)return null;
 const row=result.rows[0];
 if(row.id!==pid||row.role!=='owner'||row.editVersion!==undefined||incarnation(row.lifecycle).state!=='active')
  throw Error('Workspace unavailable');
 return row;
}
module.exports={ownedId,discoverOwned};
