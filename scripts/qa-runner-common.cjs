// /scripts/qa-runner-common.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),net=require('node:net'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
function args(argv){
 const options=new Set(),values={};
 for(let i=0;i<argv.length;i++){
  if(['--root','--samples','--baseline'].includes(argv[i])){if(!argv[i+1]||argv[i+1].startsWith('--'))throw Error('Missing value: '+argv[i]);values[argv[i]]=argv[++i];}
  else options.add(argv[i]);
 }
 if(values['--root']&&fs.realpathSync(values['--root'])!==fs.realpathSync(root))throw Error('Runner must belong to the selected project root');
 return {options,values};
}
function safeEnv(){
 const env={...process.env};
 for(const key of Object.keys(env))if(/^(FIREBASE_|FIRESTORE_|GCLOUD_PROJECT$|GOOGLE_CLOUD_PROJECT$|GOOGLE_APPLICATION_CREDENTIALS$|MILVAYO_.*EMULATOR|EXPO_PUBLIC_MILVAYO_)/.test(key))delete env[key];
 env.JAVA_TOOL_OPTIONS=process.env.JAVA_TOOL_OPTIONS||'-Xms32m -Xmx192m -XX:ActiveProcessorCount=2';
 return env;
}
function discover(dir='tests'){
 return fs.readdirSync(path.join(root,dir),{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)).flatMap(e=>{
  const p=path.join(dir,e.name);
  return e.isDirectory()?discover(p):e.isFile()&&e.name.endsWith('.test.cjs')?[p]:[];
 });
}
function evidence(kind){
 const stamp=new Date().toISOString().replace(/[:.]/g,'-')+'-'+process.pid+'-'+crypto.randomBytes(3).toString('hex');
 const parent=path.join(root,'qa-evidence',kind),out=path.join(parent,stamp);
 fs.mkdirSync(out,{recursive:true,mode:0o700});
 return {out,stamp,parent};
}
function fingerprint(out){
 // Explicit source inventory only; no .env, emulator data, user exports or credentials.
 const files=[];
 const walk=p=>{
  const full=path.join(root,p),s=fs.lstatSync(full);
  if(s.isSymbolicLink())return;
  if(s.isDirectory()){for(const n of fs.readdirSync(full).sort())if(!['node_modules','.git','.expo','credentials'].includes(n)&&!n.startsWith('.'))walk(path.join(p,n));}
  else if(/\.(cjs|mjs|js|json|rules|sh|py)$/.test(p)&&!/(credential|secret|service.account|\.env|\.log)/i.test(p))files.push(p+'  '+s.size+'  '+crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex'));
 };
 for(const p of ['src','scripts','tests','package.json','package-lock.json','app.json','firebase.json','firebase.spark.json','firestore.rules','spark.firestore.rules','spark.firestore.indexes.json','mtest.sh','moctest.sh'])if(fs.existsSync(path.join(root,p)))walk(p);
 fs.writeFileSync(path.join(out,'project-files.txt'),files.join('\n')+'\n');
 const expanded=[...files];
 const append=input=>{
  const full=path.join(root,input);
  if(!fs.existsSync(full))return;
  const stat=fs.lstatSync(full);
  if(stat.isSymbolicLink())return;
  if(stat.isDirectory()){
   for(const name of fs.readdirSync(full).sort()) if(!name.startsWith('.'))append(path.join(input,name));
  }else if(stat.isFile()){
   expanded.push(input+'  '+stat.size+'  '+crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex'));
  }
 };
 for(const file of ['App.js','metro.config.js','firestore.indexes.json','storage.rules','database.rules.json',
  'src/platform/modules/milvayo-app-check/android/build.gradle','src/platform/modules/milvayo-app-check/android/src','assets','public','.github/workflows/android-apk.yml','docs/MILVAYO_892c191_SOURCE_AUDIT_AND_CODEX_PLAN.md',
  'docs/MILVAYO_C3_C4_CORRECTIONS_AND_MOCTEST_PLAN.md','docs/MILVAYO_C4_FINAL_CLOSURE.md',
  'docs/MILVAYO_C5_LINKED_RECORD_LIFECYCLE_PLAN.md','docs/MILVAYO_C5_FINAL_CORRECTIONS.md',
  'docs/MILVAYO_C6_CANVAS_PARITY_IMPLEMENTATION.md','docs/MILVAYO_C7_GOVERNANCE_IMPLEMENTATION.md','docs/MILVAYO_C8_SECURITY_DEVICE_ACCEPTANCE.md','docs/MILVAYO_C10_CONTROLLED_LIVE_TESTING.md'])append(file);
 const inventory=expanded.join('\n');
 fs.writeFileSync(path.join(out,'project-files-v2.txt'),inventory+'\n');
 fs.writeFileSync(path.join(out,'source-fingerprint-v2.txt'),crypto.createHash('sha256').update(inventory).digest('hex')+'\n');
 return crypto.createHash('sha256').update(files.join('\n')).digest('hex');
}
function run(out,label,cmd,argv,env=safeEnv()){
 const log=path.join(out,label+'.log'),fd=fs.openSync(log,'w',0o600),start=Date.now();
 console.log('== '+label+' ==');
 let result;
 try{result=cp.spawnSync(cmd,argv,{cwd:root,env,stdio:['ignore',fd,fd]});}finally{fs.closeSync(fd);}
 if(result.error)fs.appendFileSync(log,'\n'+result.error.message+'\n');
 const text=fs.readFileSync(log,'utf8');
 return {label,code:result.status??1,signal:result.signal??null,durationMs:Date.now()-start,log:path.basename(log),counts:counts(text),failedNames:[...new Set([...text.matchAll(/^\s*not ok \d+ - (.+)$/gm),...text.matchAll(/^✖ (.+?) \(\d[\d.]*ms\)\s*$/gm)].map(m=>m[1]))]};
}
function counts(text){
 const pick=key=>{const m=[...text.matchAll(new RegExp('^[#ℹ]?\\s*'+key+'\\s+(\\d+)','gim'))].pop();return m?Number(m[1]):null;};
 return Object.fromEntries(['tests','pass','fail','skipped','cancelled','todo'].map(k=>[k,pick(k)]));
}
function commandExists(cmd){return (process.env.PATH||'').split(path.delimiter).some(p=>{try{fs.accessSync(path.join(p,cmd),fs.constants.X_OK);return true;}catch{return false;}});}
async function occupied(port){
 return await new Promise(resolve=>{const s=net.createConnection({host:'127.0.0.1',port});let done=false;const finish=v=>{if(done)return;done=true;s.destroy();resolve(v);};s.setTimeout(800);s.once('connect',()=>finish(true));s.once('error',e=>finish(e.code!=='ECONNREFUSED'));s.once('timeout',()=>finish(true));});
}
async function emulatorBlock(kind){
 if(!commandExists('firebase')||!commandExists('java'))return 'Firebase CLI or Java missing';
 const spark=kind==='spark',cfg=JSON.parse(fs.readFileSync(path.join(root,spark?'firebase.spark.json':'firebase.json'),'utf8'));
 const expected=spark?{auth:9198,firestore:8189}:{auth:9099,firestore:8080,database:9000,functions:5001,storage:9199,hosting:5000,hub:4400,ui:4000};
 for(const [name,port] of Object.entries(expected))if(cfg.emulators?.[name]?.host!=='127.0.0.1'||cfg.emulators[name].port!==port)return 'Unexpected emulator config: '+name;
 for(const [name,item] of Object.entries(cfg.emulators||{}))if(item&&typeof item==='object'&&item.host&&item.host!=='127.0.0.1')return 'Non-loopback emulator configuration: '+name;
 const ports=new Set([...Object.values(expected),4400,4500]);
 for(const port of ports)if(await occupied(port))return 'Port '+port+' occupied; no existing emulator will be reused or stopped';
 return null;
}
function zipEvidence(e){
 const file=e.out+'.zip';
 const r=cp.spawnSync('zip',['-q','-r',file,e.stamp],{cwd:e.parent,stdio:'inherit'});
 if(r.status!==0){console.error('Evidence ZIP unavailable; folder retained: '+e.out);return false;}
 console.log('Evidence ZIP: '+file);return true;
}
module.exports={root,args,safeEnv,discover,evidence,fingerprint,run,counts,emulatorBlock,zipEvidence};
