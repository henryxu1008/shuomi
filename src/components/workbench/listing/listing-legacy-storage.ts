/** Compatibility only: preserve original divergent snapshots for the explicit
 * IndexedDB cutover. A durable save must succeed before reporting success.
 * No full-copy recovery receipt, last-synced duplicate, or in-memory proof
 * survives as an additional storage requirement. */
export type LegacyListingSnapshot<T>={available:boolean;raw:string|null;rows:T[]|null};
export function readLegacyListingSnapshot<T>(storage:()=>Storage,key:string):LegacyListingSnapshot<T>{
 let raw:string|null;
 try{raw=storage().getItem(key)}catch{return {available:false,raw:null,rows:null}}
 try{const value:unknown=raw===null?null:JSON.parse(raw);return {available:true,raw,rows:Array.isArray(value)?value as T[]:null}}catch{return {available:true,raw,rows:null}}
}
export function observeLegacyListing<T>(key:string){
 const session=readLegacyListingSnapshot<T>(()=>sessionStorage,key);
 const durable=readLegacyListingSnapshot<T>(()=>localStorage,key);
 const invalid=(s:LegacyListingSnapshot<T>)=>s.available&&s.raw!==null&&!s.rows;
 const divergent=session.raw!==null&&durable.raw!==null&&session.raw!==durable.raw;
 return {session,durable,rows:session.rows??durable.rows??[],writable:session.available&&durable.available&&!invalid(session)&&!invalid(durable)&&!divergent};
}
/** Populate only an empty cache. Never replace corrupt or divergent evidence. */
export function hydrateEmptyLegacyListingCache(key:string,raw:string){
 try{if(sessionStorage.getItem(key)===null)sessionStorage.setItem(key,raw)}catch{/* Durable remains the readable source. */}
}
export function saveLegacyListing<T>(key:string,rows:T[]){
 const before=observeLegacyListing<T>(key);
 if(!before.writable)throw Error("旧刊登账本存在不同版本、损坏记录或存储不可用；已保留原数据，请核对后切换新版账本。");
 const serialized=JSON.stringify(rows);
 // A synchronized session cache has an exact durable copy, so it can be
 // invalidated before replacing durable bytes. A session-only historical
 // snapshot must remain untouched until the new durable commit succeeds.
 if(before.session.raw!==null&&before.session.raw===before.durable.raw)sessionStorage.removeItem(key);
 try{localStorage.setItem(key,serialized)}catch{throw Error("刊登账本持久保存失败，原记录仍可读取。");}
 if(before.session.raw!==null&&before.durable.raw===null){
  try{sessionStorage.removeItem(key)}catch{throw Error("持久保存已完成，但历史会话缓存无法清理，请核对原数据后切换新版账本。");}
 }
 // If a quota-limited cache write fails, an absent session cache cannot
 // shadow the successful durable commit, even after a reload or later save.
 hydrateEmptyLegacyListingCache(key,serialized);
}
