// Saved tools stay in this browser. No network requests or identity required.
const listeners=new Set();
export function subscribeDocuments(listener){listeners.add(listener);return ()=>listeners.delete(listener);}
function notify(){for(const listener of listeners)listener();}
function key(collection){return collection.startsWith('records:')?'toolbox:'+collection:'toolbox:data:guest:'+collection;}
function load(collection){
 const records=JSON.parse(localStorage.getItem(key(collection))??'[]');
 if(!Array.isArray(records))throw new Error('Saved data could not be read.');
 return records.map(record=>record.data?record:{id:record.id??crypto.randomUUID(),data:{text:record.text,done:Boolean(record.done)},deleted:false,created_at:new Date().toISOString()});
}
export function documents(collection){
 const read=()=>load(collection).filter(record=>!record.deleted).sort((a,b)=>a.created_at.localeCompare(b.created_at));
 return {read,put(id,data){
  const records=load(collection),previous=records.find(record=>record.id===id);
  localStorage.setItem(key(collection),JSON.stringify([...records.filter(record=>record.id!==id),{id,data,created_at:previous?.created_at??new Date().toISOString()}]));notify();
 },remove(id){localStorage.setItem(key(collection),JSON.stringify(load(collection).filter(record=>record.id!==id)));notify();}};
}
export function progressStore(id){const store=documents('progress');return {read:()=>store.read().find(record=>record.id===id)?.data??null,save:data=>store.put(id,data)};}
export async function progressKey(tool,values){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(values)));return tool+':'+Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');}
window.addEventListener('storage',notify);
