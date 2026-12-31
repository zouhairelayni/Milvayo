// /tests/store/account-isolation.test.cjs
const test=require('node:test'),assert=require('node:assert/strict');
const {screenHarness,nodes}=require('../helpers/screen-harness.cjs');
const {accountStorage,recoverCopy,blank}=require('../../src/store/accountStorage.cjs');
const model=require('../../src/domain/model.cjs'),ws=require('../../src/store/workspaces.cjs');
const {sha256}=require('js-sha256');
const turn=()=>new Promise(resolve=>setImmediate(resolve));
function memory(){
 const disk=new Map([[ws.MAIN_KEY,'private legacy']]);
 return {getItem:async k=>disk.get(k)??null,setItem:async(k,v)=>disk.set(k,v),removeItem:async k=>disk.delete(k),
 getAllKeys:async()=>[...disk.keys()],multiGet:async keys=>keys.map(k=>[k,disk.get(k)]),
 multiSet:async entries=>entries.forEach(([k,v])=>disk.set(k,v)),multiRemove:async keys=>keys.forEach(k=>disk.delete(k))};
}
test('scoped storage translates bulk operations and resumes a verified backup copy without overwriting edits',async()=>{
 const dev=memory(),a=accountStorage(dev,'milvayo','a:b'),b=accountStorage(dev,'milvayo:a','b');
 await a.multiSet([['task','private'],['draft','secret']]);
 assert.deepEqual(await b.getAllKeys(),[]);
 await b.multiRemove(['task']);
 assert.deepEqual(await a.multiGet(['task']),[['task','private']]);
 const text=JSON.stringify({format:'niyarvo.workspace.v1',workspace:blank(model)}),digest=sha256(text);
 const recover=(index,hash,ok)=>recoverCopy(a,index,text,hash,model.normalizeWorkspace,ok);
 const initial=ws.defaultIndex();
 await assert.rejects(recover(initial,digest,false));await assert.rejects(recover(initial,'bad',true));
 const index=await recover(initial,digest,true);
 assert.equal((await recover(initial,digest,true)).items.length,2);
 const key=ws.keyFor(index.items[1].id);
 await a.setItem(key,'later edit');
 assert.equal(await recover(index,digest,true),index);assert.equal(await a.getItem(key),'later edit');
 assert.equal(await dev.getItem(ws.MAIN_KEY),'private legacy');
});
for(const platform of ['android','web'])test(platform+' AccountGate → StoreProvider isolates private records, drafts, leases and late callbacks across restart',async()=>{
 const disk=memory(),leases=[];
 let update;
 const client={target:{live:true},controller:{subscribe(fn){update=fn;return ()=>{};},getState:()=>({status:'guest'})}};
 const gate=screenHarness('src/screens/workspace/SparkAccount.js',{}, {mocks:{'../../cloud/auth/client':{requiresAccount:()=>true,activateAccount:()=>client}}});
 let scope;
 const render=()=>gate.render('AccountGate',{children:value=>{scope=value;return 'workspace';}});
 render();render();assert.equal(scope,undefined);
 const mocks={'@react-native-async-storage/async-storage':disk,'../ui/uiBase':{T:'T'},
 'react-native':{View:'View',Platform:{OS:platform},AppState:{addEventListener:()=>({remove(){}})}},
 '../diagnostics/monitor':{diagnosticMonitor:{measureWork:(_,fn)=>fn(),recordAction(){},recordStartup(){}}},
 '../cloud/localWriter':{acquireLocalWriter:async k=>{leases.push(k);return ()=>{};}},
 './backupJobs':{createBackupJobs:()=>({cancel(){}})}};
 for(const id of require('fs').readFileSync('src/store/store.js','utf8').matchAll(/require\('([^']+\.cjs)'\)/g))mocks[id[1]]=require('../../src/store/'+id[1]);
 const h=screenHarness('src/store/store.js',{}, {trackEffects:true,mocks});
 const mount=async uid=>{
  update({projectId:'milvayo',account:{uid,verified:true},status:'offline'});render();
  assert.ok(Object.isFrozen(scope));
  const tree=()=>h.render('StoreProvider',{scope,loading:null});
  assert.equal(tree(),null);await turn();
  const ctx=nodes(tree()).find(n=>n.props.value?.workspace)?.props.value;
  assert.ok(ctx);return ctx;
 };
 const close=()=>{h.unmount('StoreProvider');update({status:'guest'});scope=null;render();assert.equal(scope,null);};
 let release;const read=disk.getItem;disk.getItem=k=>new Promise(resolve=>{release=()=>resolve(null);});
 update({projectId:'milvayo',account:{uid:'stale',verified:true},status:'verified'});render();h.render('StoreProvider',{scope,loading:null});await turn();close();disk.getItem=read;
 const a=await mount('A');release();await turn();const pid=a.createProject('A private'),tid=a.addTask('A only');assert.ok(pid&&tid);
 const draft=a.createTaskDraft(pid,tid);await draft.open();await draft.stage({description:'A draft'});
 const board=require('../../src/domain/canvas.cjs').createBoard({id:'board-one',projectId:pid,title:'A canvas',now:model.iso()});assert.ok(a.saveCanvas(board,null));
 await a.storage.setItem('draft','A draft');close();
 const b=await mount('B');assert.doesNotMatch(b.backupText(true),/A private|A only|A canvas/);
 assert.equal(await b.storage.getItem('draft'),null);assert.notEqual(leases[1],leases[2]);
 assert.equal(a.addTask('late'),null);assert.ok(b.addTask('B only'));close();
 const restored=await mount('A');
 assert.match(restored.backupText(true),/A canvas/);assert.equal((await restored.createTaskDraft(pid,tid).open()).patch.description,'A draft');assert.match(restored.backupText(true),/A only/);assert.doesNotMatch(restored.backupText(true),/B only|late"/);
 assert.equal(await restored.storage.getItem('draft'),'A draft');close();
});
