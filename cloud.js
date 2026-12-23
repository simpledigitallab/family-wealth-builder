import {createSupabaseRest} from './supabase-rest.js';
import {saveFamilyBackup,restoreFamilyBackup,getCurrentFamilyBackup,getFamilyBackupHistory,getFamilyBackupVersion} from './Services/FamilyBackupService.js';
import {normalize} from './model.js';

const $=id=>document.getElementById(id);

export function contentSnapshot(raw){
 const data=normalize(raw);
 data.activeChild=data.children[0].id;
 data.comparisonId='';
 data.children.forEach(c=>{c.activeScenario=c.scenarios[0].id;});
 return JSON.stringify(data);
}

export function createCloud(app){
 const settings=window.FWB_CONFIG||{};
 const base=String(settings.url||'').replace(/\/+$/,'');
 const key=String(settings.publishableKey||'');
 const configured=/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base)&&key.length>15;
 const client=configured?createSupabaseRest(base,key):null;
 let user=null,running=false,baseline=null;
 const status=(text,badge)=>{$('cloudStatus').textContent=text;if(badge)$('syncBadge').textContent=badge;};
 const metaKey=()=>user?'fwb.baseline.v4.'+base+'.'+user.id:null;
 const legacyMetaKey=()=>user?'fwb.baseline.v3.'+base+'.'+user.id:null;
 const snapshot=()=>JSON.stringify(app.get());
 const content=()=>contentSnapshot(app.get());
 function storeBaseline(version,cloudPayload,localCopy=contentSnapshot(cloudPayload)){
  baseline={version,cloud:contentSnapshot(cloudPayload),local:localCopy};
  try{localStorage.setItem(metaKey(),JSON.stringify(baseline));}catch{}
 }
 function loadBaseline(){
  try{
   const current=JSON.parse(localStorage.getItem(metaKey()));
   if(current&&Number.isSafeInteger(current.version)&&current.version>0&&typeof current.local==='string'&&typeof current.cloud==='string')return current;
   const legacy=JSON.parse(localStorage.getItem(legacyMetaKey()));
   if(!legacy||!Number.isSafeInteger(legacy.version)||legacy.version<1||typeof legacy.local!=='string'||typeof legacy.cloud!=='string')return null;
   return{version:legacy.version,local:contentSnapshot(JSON.parse(legacy.local)),cloud:contentSnapshot(JSON.parse(legacy.cloud))};
  }
  catch{return null;}
 }
 function show(){
  const active=!!user;
  $('loginForm').hidden=active||!configured;
  $('accountLive').hidden=!active;
  $('historyBlock').hidden=!active;
  $('emailLabel').textContent=user?.email||'';
  $('syncLatest').disabled=!active||!configured;
 }
 async function history(){
  if(!user||!navigator.onLine)return;
  try{
   const records=await getFamilyBackupHistory(client);
   const select=$('historySelect');
   select.replaceChildren();
   records.forEach(r=>{
    const opt=document.createElement('option');
    opt.value=String(r.backup_version);
    opt.textContent=`v${r.backup_version} · ${r.operation} · ${new Date(r.saved_at).toLocaleString()}`;
    select.append(opt);
   });
   $('restoreVersion').disabled=!records.length;
   $('previewVersion').disabled=!records.length;
   $('historyPreview').textContent=records.length?`${records.length} versions available.`:'No versions yet.';
  }catch(e){status('History error: '+e.message,'Error');}
 }
 async function loadRemote(){return await getCurrentFamilyBackup(client);}
 function showConflict(version,remoteData){
  if(confirm('Cloud and this device have different saved plans. Press OK to DOWNLOAD the cloud copy and replace this device’s plans. Cancel to keep this device’s copy for now.')){
   app.replace(remoteData);
   storeBaseline(version,remoteData);
   status(`Downloaded cloud version ${version}.`,'Synced');
   return;
  }
  storeBaseline(version,remoteData,contentSnapshot(remoteData));
  status('Keeping this device’s copy. Click Save changes when you want to upload it.','Unsaved');
 }
 async function connect(){
  if(!user||!configured)return;
  if(!navigator.onLine){status('Offline. Sign in again while online to load cloud data.','Offline');return;}
  const remote=await loadRemote();
  if(!remote){
   baseline=null;
   try{localStorage.removeItem(metaKey());}catch{}
   status('No cloud backup yet. Click Save changes when you want to create one.','Not saved');
   await history();
   return;
  }
  const remoteData=normalize(remote.payload);
  const remoteContent=contentSnapshot(remoteData);
  const version=Number(remote.backup_version);
  if(!Number.isSafeInteger(version)||version<1)throw Error('Unexpected cloud backup version.');
  const currentContent=content();
  baseline=loadBaseline();
  if(currentContent===remoteContent){
   storeBaseline(version,remoteData,currentContent);
   status(`Cloud backup v${version} is up to date. No new version created.`,'Synced');
  }else if(baseline){
   const localChanged=currentContent!==baseline.local;
   const remoteChanged=version!==baseline.version||remoteContent!==baseline.cloud;
   if(!localChanged){
    app.replace(remoteData);
    storeBaseline(version,remoteData);
    status(`Downloaded newer cloud version ${version}.`,'Synced');
   }else if(remoteChanged){
    showConflict(version,remoteData);
   }else{
    status('This device has unsaved changes. Click Save changes when ready.','Unsaved');
   }
  }else if(app.isDefault()){
   app.replace(remoteData);
   storeBaseline(version,remoteData);
   status(`Downloaded cloud version ${version}.`,'Synced');
  }else{
   storeBaseline(version,remoteData,remoteContent);
   status('This device and cloud have different plans. Click Save changes to keep this device’s copy, or sign in on a clean device to download the cloud copy.','Conflict');
  }
  await history();
 }
 async function save(){
  if(running){status('A save is already in progress.','Saving');return;}
  if(!app.saveLocal()){status('Could not save on this device. Export your data before continuing.','Error');return;}
  const sending=app.get();
  const sendingSnapshot=JSON.stringify(sending);
  const sendingContent=contentSnapshot(sending);
  if(!user||!configured){
   status('Saved on this device. Sign in to save a cloud backup.','Local only');
   return;
  }
  if(!navigator.onLine){
   status('Saved on this device. You are offline, so the cloud backup was not changed.','Offline');
   return;
  }
  running=true;
  status('Checking cloud backup…','Saving');
  try{
   const remote=await loadRemote();
   if(!remote){
    const version=await saveFamilyBackup(client,sending,null);
    storeBaseline(version,sending,sendingContent);
    status(`Saved the first cloud backup, version ${version}.`,'Synced');
    await history();
    return;
   }
   const remoteData=normalize(remote.payload);
   const remoteContent=contentSnapshot(remoteData);
   const version=Number(remote.backup_version);
   if(!Number.isSafeInteger(version)||version<1)throw Error('Unexpected cloud backup version.');
   if(sendingContent===remoteContent){
    storeBaseline(version,remoteData,sendingContent);
    status('Saved on this device. Cloud data is unchanged, so no new backup version was created.','Synced');
    await history();
    return;
   }
   const remoteChanged=baseline&&(version!==baseline.version||remoteContent!==baseline.cloud);
   if(remoteChanged){
    if(sendingContent===baseline.local){
     app.replace(remoteData);
     storeBaseline(version,remoteData);
     status(`Downloaded newer cloud version ${version}; no new version created.`,'Synced');
     await history();
     return;
    }
    if(confirm('Cloud changed since the last time this device checked. Press OK to DOWNLOAD the latest cloud copy. Cancel to continue and review saving this device’s copy.')){
     app.replace(remoteData);
     storeBaseline(version,remoteData);
     status(`Downloaded newer cloud version ${version}.`,'Synced');
     await history();
     return;
    }
    if(!confirm('Save this device’s plans over the latest cloud backup? This creates a new version and keeps the previous history.')){
     status('No cloud changes were made. Your device copy is preserved.','Unsaved');
     return;
    }
   }else if(!baseline&&!confirm('A cloud backup already exists and differs from this device. Save this device over it? The previous cloud version will remain in history.')){
    status('No cloud changes were made. Your device copy is preserved.','Unsaved');
    return;
   }
   const next=await saveFamilyBackup(client,sending,version);
   storeBaseline(next,sending,sendingContent);
   if(content()!==sendingContent||snapshot()!==sendingSnapshot){
    status(`Cloud backup v${next} saved. Newer device changes remain unsaved; click Save changes again. `,'Unsaved');
   }else{
    status(`Cloud backup version ${next} saved.`,'Synced');
   }
   await history();
  }catch(e){
   status('Save failed: '+e.message+'. Your previously saved device and cloud data were not replaced.','Error');
  }finally{running=false;}
 }
 async function syncLatest(){
  if(!user||!configured){status('Sign in before syncing the latest cloud backup.','Local only');return;}
  if(!navigator.onLine){status('Offline. Connect to the internet before syncing the latest backup.','Offline');return;}
  if(running){status('Another cloud operation is in progress. Try again when it finishes.','Busy');return;}
  running=true;
  status('Checking for the latest cloud backup…','Syncing');
  try{
   const remote=await loadRemote();
   if(!remote){baseline=null;status('No cloud backup exists yet.','Not saved');await history();return;}
   const remoteData=normalize(remote.payload);
   const version=Number(remote.backup_version);
   if(!Number.isSafeInteger(version)||version<1)throw Error('Unexpected cloud backup version.');
   const unsaved=baseline?content()!==baseline.local:app.isDirty()&&!app.isDefault();
   if(unsaved&&!confirm('This device has unsaved plan changes. Syncing latest will replace them with the current cloud backup. Continue?')){
    status('Sync cancelled. Your device changes were kept.','Unsaved');
    return;
   }
   if(snapshot()!==JSON.stringify(remoteData))app.replace(remoteData);
   storeBaseline(version,remoteData);
   status(`Synced the latest cloud backup, version ${version}.`,'Synced');
   await history();
  }catch(e){status('Sync failed: '+e.message+'. Your current device copy was kept.','Error');}
  finally{running=false;}
 }
 async function login(kind){
  if(!configured)return;
  const email=$('email').value.trim(),password=$('password').value;
  if(!email.includes('@')||password.length<8){status('Enter a valid email and password (at least 8 characters).','Local');return;}
  status('Contacting sign-in service…','Signing in');
  try{
   const answer=kind==='signup'?await client.auth.signUp({email,password}):await client.auth.signInWithPassword({email,password});
   if(answer.error)throw answer.error;
   if(!answer.data?.session){status('Account created. Check your email for confirmation, then sign in.','Confirm email');return;}
   user=answer.data.user;
   baseline=loadBaseline();
   $('password').value='';
   show();
   await connect();
  }catch(err){status('Sign-in failed: '+err.message,'Error');}
 }
 async function logout(){
  if(!confirm('Sign out? Unsaved edits are not saved and will be lost if you reload this page.'))return;
  try{
   await client.auth.signOut();
   user=null;
   baseline=null;
   show();
   status('Signed out. Click Save changes to keep the current plans on this device.','Local only');
  }catch(err){status('Sign-out failed: '+err.message,'Error');}
 }
 async function preview(){
  const version=Number($('historySelect').value);if(!version)return;
  try{
   const doc=await getFamilyBackupVersion(client,version);
   if(!doc)throw Error('Version not found');
   const safe=normalize(doc.payload);
   $('historyPreview').textContent=`Version ${version}: ${safe.children.length} children, ${safe.children.reduce((n,c)=>n+c.scenarios.length,0)} scenarios. Saved ${new Date(doc.saved_at).toLocaleString()}.`;
  }catch(e){status('Preview error: '+e.message,'Error');}
 }
 async function restore(){
  if(!user||!navigator.onLine)return;
  if(running){status('A save is in progress; restore again when it finishes.','Busy');return;}
  const requested=Number($('historySelect').value);if(!requested)return;
  running=true;
  try{
   const current=await loadRemote();if(!current)throw Error('No current backup');
   const expected=Number(current.backup_version);
   if(!confirm(`Restore version ${requested} as a NEW version after v${expected}? Current cloud plans and this device’s plans will be replaced, but historical versions remain.`))return;
   const unsaved=app.isDirty()||(baseline&&content()!==baseline.local);
   if(unsaved&&!confirm('This device has unsaved changes. Export a JSON backup first. Discard these changes and restore anyway?'))return;
   const newVersion=await restoreFamilyBackup(client,requested,expected);
   const result=await loadRemote();
   if(Number(result.backup_version)!==newVersion)throw Error('Cloud changed after restore; try again.');
   const parsed=normalize(result.payload);
   app.replace(parsed);
   storeBaseline(newVersion,parsed);
   status(`Restored historical v${requested} as current v${newVersion}.`,'Synced');
   await history();
  }catch(e){status('Restore stopped: '+e.message+'. No cloud data was replaced.','Error');}
  finally{running=false;}
 }
 function init(){
  show();
  $('unconfigured').hidden=configured;
  window.addEventListener('fwb:changed',()=>{
   status('Unsaved changes. Click Save changes to keep them.','Unsaved');
  });
  if(!configured){
   status('Local use is ready. Click Save changes to keep edits on this device.','Local only');
   return;
  }
  $('loginForm').onsubmit=e=>{e.preventDefault();login('login');};
  $('register').onclick=()=>login('signup');
  $('logout').onclick=logout;
  $('syncLatest').onclick=syncLatest;
  $('previewVersion').onclick=preview;
  $('restoreVersion').onclick=restore;
  client.auth.getSession().then(async({data,error})=>{
   if(error){status('Sign-in session error: '+error.message,'Error');return;}
   if(data?.session?.user?.id){
    user=data.session.user;
    baseline=loadBaseline();
    show();
    try{await connect();}catch(e){status('Could not load cloud data: '+e.message+'. No cloud data was changed.','Error');}
   }else show();
  });
 }
 return{init,save,syncLatest};
}
