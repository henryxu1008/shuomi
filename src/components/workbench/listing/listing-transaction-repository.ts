import type {ShowcaseUploadTask} from "./showcase-upload-tasks";

/** Candidate repository, not yet wired to the synchronous showcase ledger.
 * No dual writes or deletion of original browser data during migration.
 */
export type ListingScope={organizationId:string;memberId:string};
export type ListingRecord={key:[string,string,string];version:number;task:ShowcaseUploadTask};
export type ListingConflict={key:[string,string,string];candidates:ShowcaseUploadTask[]};
export type ListingChange={task:ShowcaseUploadTask;expectedVersion:number|null};
const dbName="shuomi-listing-transaction-v1";
const scopeKey=(s:ListingScope):[string,string]=>[s.organizationId,s.memberId];
const taskKey=(s:ListingScope,id:string):[string,string,string]=>[...scopeKey(s),id];
const range=(s:ListingScope)=>IDBKeyRange.bound(scopeKey(s),[...scopeKey(s),[]],false,true);
function assertScope(s:ListingScope){
 if(!s.organizationId||!s.memberId)throw Error("缺少刊登账本身份");
}
function assertTask(s:ListingScope,t:ShowcaseUploadTask){
 if(!t||typeof t.id!=="string"||!t.id||t.organizationId!==s.organizationId||t.memberId!==s.memberId||
  !Array.isArray(t.productIds)||!t.productIds.length||t.productCount!==t.productIds.length||typeof t.status!=="string")
  throw Error("刊登记录不完整或身份不一致");
}
const request=<T>(r:IDBRequest<T>)=>new Promise<T>((resolve,reject)=>{
 r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error??Error("IndexedDB request failed"));
});
export async function openListingRepository(name=dbName):Promise<IDBDatabase>{
 const r=indexedDB.open(name,1);
 r.onupgradeneeded=()=>{
  const db=r.result;
  db.createObjectStore("records",{keyPath:"key"});
  db.createObjectStore("conflicts",{keyPath:"key"});
  db.createObjectStore("migrations",{keyPath:"key"});
 };
 return new Promise((resolve,reject)=>{
  let blocked=false;
  r.onblocked=()=>{blocked=true;reject(Error("刊登账本升级被其他页面阻塞，请关闭旧页面后重试"))};
  r.onerror=()=>reject(r.error??Error("无法打开刊登账本"));
  r.onsuccess=()=>{const db=r.result;if(blocked){db.close();return;}db.onversionchange=()=>db.close();resolve(db)};
 });
}
async function transaction<T>(db:IDBDatabase,mode:IDBTransactionMode,work:(tx:IDBTransaction)=>Promise<T>):Promise<T>{
 const tx=db.transaction(["records","conflicts","migrations"],mode);
 const done=new Promise<void>((resolve,reject)=>{
  tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error??Error("刊登事务已回滚"));
 });
 // Observe an abort even if work is still awaiting a failed IDB request.
 void done.catch(()=>{});
 try{const result=await work(tx);await done;return result;}
 catch(error){try{tx.abort()}catch{/* already finished */}await done.catch(()=>{});throw error;}
}
function canonical(value:unknown):string{
 if(Array.isArray(value))return "["+value.map(canonical).join(",")+"]";
 if(value&&typeof value==="object")return "{"+Object.keys(value).sort().filter(key=>(value as Record<string,unknown>)[key]!==undefined).map(key=>JSON.stringify(key)+":"+canonical((value as Record<string,unknown>)[key])).join(",")+"}";
 return JSON.stringify(value)??"null";
}
/** Import only explicitly provided complete legacy snapshots. Invalid records
 * abort import; divergent IDs are preserved in a separate conflict store.
 * This is a one-time, offline cutover primitive; callers must stop legacy writers
 * before invoking it. The original legacy snapshots are never changed here.
 */
export async function importLegacyListingRecords(db:IDBDatabase,scope:ListingScope,snapshots:readonly (readonly ShowcaseUploadTask[])[]){
 assertScope(scope);
 const grouped=new Map<string,ShowcaseUploadTask[]>();
 for(const snapshot of snapshots)for(const task of snapshot){
  assertTask(scope,task);
  const candidates=grouped.get(task.id)??[];
  if(!candidates.some(row=>canonical(row)===canonical(task)))candidates.push(structuredClone(task));
  grouped.set(task.id,candidates);
 }
 return transaction(db,"readwrite",async tx=>{
  const migrations=tx.objectStore("migrations"),records=tx.objectStore("records"),conflicts=tx.objectStore("conflicts");
  if(await request(migrations.get(scopeKey(scope))))return {alreadyImported:true};
  for(const [id,candidates] of grouped){
   const key=taskKey(scope,id);
   if(await request(records.get(key))||await request(conflicts.get(key)))throw Error("账本存在未完成迁移的记录");
   if(candidates.length===1)await request(records.add({key,version:1,task:candidates[0]} satisfies ListingRecord));
   else await request(conflicts.add({key,candidates} satisfies ListingConflict));
  }
  await request(migrations.add({key:scopeKey(scope),completed:true}));
  return {alreadyImported:false};
 });
}
export async function readListingRecords(db:IDBDatabase,scope:ListingScope){
 assertScope(scope);
 return transaction(db,"readonly",async tx=>{
  const migrated=Boolean(await request(tx.objectStore("migrations").get(scopeKey(scope))));
  const records=await request(tx.objectStore("records").getAll(range(scope))) as ListingRecord[];
  const conflicts=await request(tx.objectStore("conflicts").getAll(range(scope))) as ListingConflict[];
  return {migrated,records,conflicts};
 });
}
/** All changes commit together, or none commit. Expected version null means
 * create only. Callers must carry versions from the actual snapshot they edited.
 */
export async function commitListingChanges(db:IDBDatabase,scope:ListingScope,changes:readonly ListingChange[]):Promise<ListingRecord[]>{
 assertScope(scope);
 const ids=new Set<string>();
 for(const change of changes){
  assertTask(scope,change.task);
  if(ids.has(change.task.id))throw Error("同一事务包含重复任务");
  ids.add(change.task.id);
  if(change.expectedVersion!==null&&(!Number.isSafeInteger(change.expectedVersion)||change.expectedVersion<1))throw Error("非法任务版本");
 }
 const frozen=structuredClone([...changes]);
 return transaction(db,"readwrite",async tx=>{
  if(!await request(tx.objectStore("migrations").get(scopeKey(scope))))throw Error("刊登账本尚未完成导入");
  const records=tx.objectStore("records"),conflicts=tx.objectStore("conflicts"),next:ListingRecord[]=[];
  for(const change of frozen){
   const key=taskKey(scope,change.task.id);
   if(await request(conflicts.get(key)))throw Error("该任务有待人工处理的历史冲突");
   const prior=await request(records.get(key)) as ListingRecord|undefined;
   if((prior?.version??null)!==change.expectedVersion)throw Error("刊登任务版本冲突，请重新读取");
   const version=(prior?.version??0)+1;
   if(!Number.isSafeInteger(version))throw Error("任务版本超出安全范围");
   next.push({key,version,task:change.task});
  }
  for(const row of next)await request(records.put(row));
  return next;
 });
}
