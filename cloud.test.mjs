import assert from 'node:assert/strict';
import {contentSnapshot,createCloud} from './cloud.js';
import {createChild,fresh} from './model.js';

function installBrowser(remote){
 remote=remote?structuredClone(remote):null;
 const values=new Map();
 const url='https://test.supabase.co';
 values.set(`fwb.auth.${url}`,JSON.stringify({
  access_token:'access-token',
  refresh_token:'refresh-token',
  user:{id:'test-user',email:'test@example.com'},
  expiresAt:Date.now()+3600000
 }));
 const storage={
  getItem:key=>values.get(key)??null,
  setItem:(key,value)=>values.set(key,String(value)),
  removeItem:key=>values.delete(key)
 };
 const ids=['cloudStatus','syncBadge','loginForm','accountLive','historyBlock','emailLabel','unconfigured','historySelect','restoreVersion','previewVersion','historyPreview','email','password','register','logout','refreshHistory','saveChanges'];
 const elements=Object.fromEntries(ids.map(id=>[id,{hidden:false,textContent:'',value:'',disabled:false,append(){},replaceChildren(){}}]));
 const listeners={};
 globalThis.localStorage=storage;
 Object.defineProperty(globalThis,'navigator',{value:{onLine:true},configurable:true});
 globalThis.window={FWB_CONFIG:{url,publishableKey:'test-publishable-key'},addEventListener:(name,fn)=>{listeners[name]=fn;}};
 globalThis.document={getElementById:id=>elements[id],createElement:()=>({})};
 globalThis.confirm=()=>true;
 let writes=0,version=remote?.backup_version??0;
 globalThis.fetch=async(address,options={})=>{
  const parsed=new URL(address);
  if(parsed.pathname==='/rest/v1/family_backups')return reply(remote?[remote]:[]);
  if(parsed.pathname==='/rest/v1/family_backup_versions')return reply([]);
  if(parsed.pathname==='/rest/v1/rpc/save_family_backup'){
   writes++;
   const body=JSON.parse(options.body);
   version=body.p_expected_version===null?1:body.p_expected_version+1;
   remote={payload:body.p_payload,backup_version:version};
   return reply(version);
  }
  throw Error(`Unexpected request: ${parsed.pathname}`);
 };
 function reply(data){return{ok:true,status:200,text:async()=>JSON.stringify(data)};}
 return{elements,listeners,getWrites:()=>writes,getRemote:()=>remote};
}

const tick=()=>new Promise(resolve=>setTimeout(resolve,0));

{
 const state=fresh();
 state.children.push(createChild('Second child'));
 state.children[0].scenarios.push({...state.children[0].scenarios[0],id:'second-plan',name:'Second plan'});
 const before=contentSnapshot(state);
 state.activeChild=state.children[1].id;
 state.children[0].activeScenario='second-plan';
 assert.equal(contentSnapshot(state),before,'profile and scenario selection are not backup content');
 state.children[0].name='Updated name';
 assert.notEqual(contentSnapshot(state),before,'substantive profile edits are backup content');
}

{
 const data=fresh();
 data.children.push(createChild('Second child'));
 data.activeChild=data.children[0].id;
 const env=installBrowser({payload:{...data,activeChild:data.children[1].id},backup_version:4});
 let savedLocally=0;
 const app={get:()=>data,replace:()=>assert.fail('identical plan content should not be replaced'),saveLocal:()=>{savedLocally++;return true;},isDirty:()=>false,isDefault:()=>false};
 const cloud=createCloud(app);
 cloud.init();
 await tick();
 assert.equal(env.getWrites(),0,'sign-in must not create a cloud version');
 assert.match(env.elements.cloudStatus.textContent,/up to date/);
 env.listeners['fwb:changed']();
 await tick();
 assert.equal(env.getWrites(),0,'editing notifications must not upload automatically');
 await cloud.save();
 assert.equal(env.getWrites(),0,'saving only a profile selection must not create a cloud version');
 assert.equal(savedLocally,1,'an explicit save should persist the device copy');
 data.children[0].name='Edited name';
 await cloud.save();
 assert.equal(env.getWrites(),1,`a substantive plan change is uploaded only after the explicit save (${env.elements.cloudStatus.textContent})`);
 await cloud.save();
 assert.equal(env.getWrites(),1,'saving the same plan again must not create a duplicate version');
}

{
 const data=fresh();
 const env=installBrowser(null);
 const app={get:()=>data,replace:()=>assert.fail('no cloud payload should be loaded'),saveLocal:()=>true,isDirty:()=>false,isDefault:()=>true};
 const cloud=createCloud(app);
 cloud.init();
 await tick();
 assert.equal(env.getWrites(),0,'sign-in without a cloud backup must not create one');
 await cloud.save();
 assert.equal(env.getWrites(),1,'the explicit save creates the initial cloud backup');
}

console.log('PASS: manual cloud saves, no-op profile changes, and sign-in without automatic backups');
