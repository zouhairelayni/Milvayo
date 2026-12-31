// /src/cloud/spark/target.cjs
'use strict';
const demo='demo-milvayo-spark';
const bindings=new WeakMap();
function validateLive(env){
 if(env.live!=='true')return false;
 if(env.projectId!=='milvayo'||env.host||env.emulator||env.appId!=='1:743625866918:web:7cb9defb6c2a3106aa3e67'||
    env.authDomain!=='milvayo.firebaseapp.com'||!/^AIza[\w-]{35}$/.test(env.apiKey)||
    env.invite!=='https://milvayo.web.app/invite')throw Error('Invalid live test profile');
 return true;
}
function bindLive(app,env){
 if(!validateLive(env)||!['projectId','apiKey','appId','authDomain'].every(k=>app.options[k]===env[k]))throw Error('Firebase app mismatch');
 const target=Object.freeze({app,live:true});
 bindings.set(target,app);
 return target;
}
function allowed(db,projectId,target){
 if(!db?.app||db.app.options?.projectId!==projectId)return false;
 return projectId===demo?!target?.live:projectId==='milvayo'&&bindings.get(target)===db.app;
}
module.exports={validateLive,bindLive,allowed};
