import { accountClient, accountState, subscribeAccount } from './account.js';

const listeners=new Set();
const allowedRecords=new Set([
  '/productivity/planning/to-do-list','/productivity/planning/daily-planner','/productivity/planning/weekly-planner',
  '/productivity/organisation/checklist-maker','/productivity/organisation/simple-notes',
  '/productivity/goals/goal-tracker','/productivity/goals/habit-tracker'
]);
let syncState={status:'local',message:'Saved on this device'};
let scheduled;
let running;
let rerun=false;
function notify() { for (const listener of listeners) listener(); }
function status(value,message) {syncState={status:value,message};notify();}
export function cloudState() {return syncState;}
export function subscribeDocuments(listener) {
  listeners.add(listener);
  return ()=>listeners.delete(listener);
}
function scope() {return accountState().user?.id ?? 'guest';}
function key(collection, user=scope()) {
  if (user === 'guest' && collection.startsWith('records:')) return 'toolbox:'+collection;
  return 'toolbox:data:'+user+':'+collection;
}
function load(collection,user=scope()) {
  const source=JSON.parse(localStorage.getItem(key(collection,user)) ?? '[]');
  if (!Array.isArray(source)) throw new Error('Saved data could not be read.');
  let migrated=false;
  const documents=source.map(record=>{
    if (record.data) return record;
    migrated=true;
    return {id:record.id ?? crypto.randomUUID(),data:{text:record.text,done:Boolean(record.done)},
      deleted:false,created_at:new Date().toISOString()};
  });
  if (migrated) localStorage.setItem(key(collection,user),JSON.stringify(documents));
  return documents;
}
function store(collection,documents,user=scope()) {
  localStorage.setItem(key(collection,user),JSON.stringify(documents));
}
function collections(user=scope()) {
  const prefix='toolbox:data:'+user+':';
  const result=[];
  for(let index=0;index<localStorage.length;index++) {
    const name=localStorage.key(index);
    if (name.startsWith(prefix)) result.push(name.slice(prefix.length));
  }
  return result;
}
export function documents(collection) {
  if(typeof collection!=='string' || !collection.length || collection.length>200)throw new Error('The saved-data collection is invalid.');
  const read=()=>load(collection).filter(record=>!record.deleted).sort((a,b)=>a.created_at.localeCompare(b.created_at));
  function put(id,data,deleted=false) {
    if(typeof id!=='string' || !id.length || id.length>200 || !data || typeof data!=='object' || Array.isArray(data))throw new Error('The saved entry is invalid.');
    if (new TextEncoder().encode(JSON.stringify(data)).length>65536) throw new Error('This saved entry is too large.');
    const all=load(collection);
    const previous=all.find(record=>record.id===id);
    const next={id,data,deleted,created_at:previous?.created_at ?? new Date().toISOString(),
      dirty:scope()!=='guest',change:crypto.randomUUID()};
    store(collection,[...all.filter(record=>record.id!==id),next]);
    notify();
    scheduleSync();
  }
  return {
    read,
    put,
    remove(id) {
      const record=load(collection).find(record=>record.id===id);
      if (record) put(id,record.data,true);
    }
  };
}
function canSync() {
  const state=accountState();
  return state.configured && state.user && state.user.user_metadata?.toolbox_sync !== false && navigator.onLine;
}
function scheduleSync() {
  clearTimeout(scheduled);
  if (!canSync()) {
    const paused=accountState().user?.user_metadata?.toolbox_sync===false;
    status(navigator.onLine?'local':'offline',!navigator.onLine?'Offline · changes kept on this device':paused?'Sync paused · saved on this device':'Saved on this device');
    return;
  }
  scheduled=setTimeout(()=>void syncSavedData(),150);
}
async function syncCollection(api,user,collection) {
  const dirty=load(collection,user).filter(record=>record.dirty);
  if (dirty.length) {
    const rows=dirty.map(record=>({
      user_id:user,collection,id:record.id,data:record.data,deleted:record.deleted,created_at:record.created_at
    }));
    const {error}=await api.from('toolbox_documents').upsert(rows,{onConflict:'user_id,collection,id'});
    if (error) throw error;
    const changes=new Map(dirty.map(record=>[record.id,record.change]));
    store(collection,load(collection,user).map(record=>
      changes.get(record.id)===record.change?{...record,dirty:false}:record),user);
  }
  const data=[];
  for(let offset=0;;offset+=1000) {
    const {data:page,error}=await api.from('toolbox_documents').select('id,data,deleted,created_at,updated_at')
      .eq('user_id',user).eq('collection',collection).order('created_at').order('id').range(offset,offset+999);
    if(error)throw error;
    data.push(...page);
    if(page.length<1000)break;
  }
  const local=load(collection,user);
  const merged=new Map(local.map(record=>[record.id,record]));
  for(const remote of data) {
    if (!merged.get(remote.id)?.dirty) merged.set(remote.id,remote);
  }
  store(collection,[...merged.values()],user);
  if (scope()===user) notify();
}
export async function syncSavedData() {
  if (running) {rerun=true;return running;}
  if (!canSync()) return;
  const user=scope();
  status('syncing','Syncing saved data…');
  running=(async()=>{
    try {
      const api=await accountClient();
      const selected=new Set([...allowedRecords].map(path=>'records:'+path));
      for(const collection of collections(user)) selected.add(collection);
      selected.add('progress');
      for(const collection of selected) {
        if (scope()!==user || !canSync()) return;
        await syncCollection(api,user,collection);
      }
      if (scope()===user) status('synced','Saved to your account');
    } catch(error) {
      if (scope()===user) status('error','Saved on this device · sync needs attention');
      console.warn('Toolbox sync:',error.message);
    }
  })();
  try {await running;}
  finally {
    running=undefined;
    if (rerun) {rerun=false;scheduleSync();}
  }
}
export async function importDeviceEntries() {
  if (!accountState().user) throw new Error('Sign in before importing saved entries.');
  const owner=scope();
  await syncSavedData();
  if(scope()!==owner)throw new Error('Your account changed. Try importing again.');
  if(syncState.status!=='synced')throw new Error('Sync your account successfully before importing device entries.');
  let count=0;
  for(const path of allowedRecords) {
    const collection='records:'+path;
    const current=load(collection);
    const known=new Set(current.map(record=>record.id));
    for(const entry of load(collection,'guest').filter(record=>!record.deleted)) {
      if (!known.has(entry.id)) {
        documents(collection).put(entry.id,entry.data);
        count++;
      }
    }
  }
  await syncSavedData();
  return count;
}
export function progressStore(id) {
  const store=documents('progress');
  return {read:()=>store.read().find(record=>record.id===id)?.data ?? null,save:data=>store.put(id,data)};
}
export async function progressKey(tool,values) {
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(values)));
  return tool+':'+Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
}
subscribeAccount(()=>{
  notify();
  scheduleSync();
});
window.addEventListener('online',scheduleSync);
window.addEventListener('offline',scheduleSync);
window.addEventListener('focus',scheduleSync);
setInterval(()=>{if(canSync())void syncSavedData();},60000);
