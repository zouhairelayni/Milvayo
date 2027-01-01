// /tests/helpers/named-directory.cjs
'use strict';
// Bind a synthetic hosted identity without initializing any hosted Firebase app.
// All collection references use the caller's authenticated emulator connection.
function hostedConnection(db,sdk,uid){
 const env={live:'true',projectId:'milvayo',appId:'1:743625866918:web:7cb9defb6c2a3106aa3e67',
  apiKey:'AIza'+'x'.repeat(35),authDomain:'milvayo.firebaseapp.com',invite:'https://milvayo.web.app/invite'};
 const app={options:require('../../src/cloud/auth/config.cjs').resolveConfig(env).options};
 const target=require('../../src/cloud/spark/target.cjs').bindLive(app,env);
 return {
  uid,db:{app},projectId:env.projectId,target,sdk:{...sdk,collection:(_,...path)=>sdk.collection(db,...path),
   doc:(_,...path)=>sdk.doc(db,...path),runTransaction:(_,fn)=>sdk.runTransaction(db,fn)}
 };
}
function hostedPilot(...args){return require('../../src/cloud/spark/transport.cjs').createSparkPilot(hostedConnection(...args));}
const namedDirectory=(...args)=>hostedPilot(...args).listProjects;
module.exports={namedDirectory,hostedPilot,hostedConnection};
