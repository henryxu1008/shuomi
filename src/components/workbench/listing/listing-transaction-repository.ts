import type {ShowcaseUploadTask} from "./showcase-upload-tasks";
import {upgradeLegacyListingTask} from "./listing-legacy-upgrade";

/** Candidate repository, not yet wired to the synchronous showcase ledger.
 * No dual writes or deletion of original browser data during migration.
 */
export type ListingScope={organizationId:string;memberId:string};
export type ListingRecord={key:[string,string,string];version:number;task:ShowcaseUploadTask;legacySource?:ShowcaseUploadTask};
export type ListingConflict={key:[string,string,string];candidates:ShowcaseUploadTask[];resolution?:{selectedIndex:number;recordVersion:1;resolvedAt:string}};
export type ListingChange={task:ShowcaseUploadTask;expectedVersion:number|null};
const dbName="shuomi-listing-transaction-v1";
export const listingRepositoryChanged="shuomi:listing-repository-changed";
let notificationSource:string|undefined;
const sourceId=()=>notificationSource??=crypto.randomUUID();
function notifyCommitted(db:IDBDatabase,scope:ListingScope){
 // Notification is advisory: the committed database remains authoritative.
 // Never make a successful transaction appear failed because notification fails.
 try{window.dispatchEvent(new CustomEvent(listingRepositoryChanged,{detail:{database:db.name,...scope}}))}catch{/* non-window runtime */}
 try{
  const channel=new BroadcastChannel(listingRepositoryChanged);
  try{channel.postMessage({database:db.name,...scope,source:sourceId()})}finally{channel.close()}
 }catch{/* Browsers without BroadcastChannel can refresh on focus. */}
}
export function subscribeListingRepository(db:IDBDatabase,scope:ListingScope,onChanged:()=>void):()=>void{
 const matches=(value:unknown)=>{
  if(!value||typeof value!=="object")return false;
  const notice=value as Partial<ListingScope>&{database?:string};
  return notice.database===db.name&&notice.organizationId===scope.organizationId&&notice.memberId===scope.memberId;
 };
 const local=(event:Event)=>{if(matches((event as CustomEvent).detail))onChanged()};
 const focus=()=>onChanged();
 window.addEventListener(listingRepositoryChanged,local);
 window.addEventListener("focus",focus);
 let channel:BroadcastChannel|undefined;
 try{
  channel=new BroadcastChannel(listingRepositoryChanged);
  const ownSource=sourceId();
  channel.onmessage=event=>{if(matches(event.data)&&event.data.source!==ownSource)onChanged()};
 }catch{/* Focus remains available. */}
 return ()=>{channel?.close();window.removeEventListener(listingRepositoryChanged,local);window.removeEventListener("focus",focus)};
}
const scopeKey=(s:ListingScope):[string,string]=>[s.organizationId,s.memberId];
const taskKey=(s:ListingScope,id:string):[string,string,string]=>[...scopeKey(s),id];
const range=(s:ListingScope)=>IDBKeyRange.bound(scopeKey(s),[...scopeKey(s),[]],false,true);
function assertScope(s:ListingScope){
 if(!s.organizationId||!s.memberId)throw Error("缺少刊登账本身份");
}
function assertTask(s:ListingScope,t:ShowcaseUploadTask){
 const nonblank=(value:unknown):value is string=>typeof value==="string"&&Boolean(value.trim());
 const text=(value:unknown)=>typeof value==="string";
 const optionalId=(value:unknown)=>value===null||nonblank(value);
 if(!t||typeof t!=="object"||!nonblank(t.id)||t.organizationId!==s.organizationId||t.memberId!==s.memberId||
  !["采集批次","自有商品库","数据集"].includes(t.source)||!nonblank(t.batchId)||!nonblank(t.batchName)||
  !Array.isArray(t.productIds)||!t.productIds.length||!t.productIds.every(nonblank)||
  new Set(t.productIds).size!==t.productIds.length||t.productCount!==t.productIds.length||
  !Number.isSafeInteger(t.missingCount)||t.missingCount<0||
  !nonblank(t.storeId)||!nonblank(t.storeName)||t.platform!=="SHEIN"||!nonblank(t.region)||!nonblank(t.storeType)||
  !text(t.rule)||!optionalId(t.agentId)||!optionalId(t.agentName)||!optionalId(t.templateId)||
  !["平台草稿","直接上传到平台","定时上传"].includes(t.mode)||
  !["待补全","待执行智能体","待审核","待平台提交","模拟已提交"].includes(t.status)||
  !nonblank(t.createdAt)||!Number.isFinite(Date.parse(t.createdAt))||t.demo!==true)
  throw Error("刊登记录不完整、字段无效或身份不一致");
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
 catch(error){
  try{tx.abort()}catch{/* already finished */}
  await done.catch(()=>{});
  if(error instanceof DOMException&&error.name==="QuotaExceededError")
   throw new Error("浏览器存储空间不足，本次操作未保存。请释放空间后重试。",{cause:error});
  throw error;
 }
}
function canonical(value:unknown):string{
 if(Array.isArray(value))return "["+value.map(canonical).join(",")+"]";
 if(value&&typeof value==="object")return "{"+Object.keys(value).sort().filter(key=>(value as Record<string,unknown>)[key]!==undefined).map(key=>JSON.stringify(key)+":"+canonical((value as Record<string,unknown>)[key])).join(",")+"}";
 return JSON.stringify(value)??"null";
}
/** Keep the raw historical evidence if normalization changes the record. */
function migratedRecord(key:ListingRecord["key"],original:ShowcaseUploadTask):ListingRecord{
 const task=upgradeLegacyListingTask(original);
 return {key,version:1,task,...(canonical(task)!==canonical(original)?{legacySource:original}:{})};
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
 const result=await transaction(db,"readwrite",async tx=>{
  const migrations=tx.objectStore("migrations"),records=tx.objectStore("records"),conflicts=tx.objectStore("conflicts");
  if(await request(migrations.get(scopeKey(scope))))return {alreadyImported:true};
  for(const [id,candidates] of grouped){
   const key=taskKey(scope,id);
   if(await request(records.get(key))||await request(conflicts.get(key)))throw Error("账本存在未完成迁移的记录");
   if(candidates.length===1)await request(records.add(migratedRecord(key,candidates[0])));
   else await request(conflicts.add({key,candidates} satisfies ListingConflict));
  }
  await request(migrations.add({key:scopeKey(scope),completed:true}));
  return {alreadyImported:false};
 });
 if(!result.alreadyImported)notifyCommitted(db,scope);
 return result;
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
 const result=await transaction(db,"readwrite",async tx=>{
  if(!await request(tx.objectStore("migrations").get(scopeKey(scope))))throw Error("刊登账本尚未完成导入");
  const records=tx.objectStore("records"),conflicts=tx.objectStore("conflicts"),next:ListingRecord[]=[];
  for(const change of frozen){
   const key=taskKey(scope,change.task.id);
   const conflict=await request(conflicts.get(key)) as ListingConflict|undefined;
   if(conflict&&!conflict.resolution)throw Error("该任务有待人工处理的历史冲突");
   const prior=await request(records.get(key)) as ListingRecord|undefined;
   if((prior?.version??null)!==change.expectedVersion)throw Error("刊登任务版本冲突，请重新读取");
   const version=(prior?.version??0)+1;
   if(!Number.isSafeInteger(version))throw Error("任务版本超出安全范围");
   next.push({key,version,task:change.task,...(prior?.legacySource?{legacySource:prior.legacySource}:{})});
  }
  for(const row of next)await request(records.put(row));
  return next;
 });
 if(result.length)notifyCommitted(db,scope);
 return result;
}

/** Resolve only the exact candidate set inspected by the operator. Archive all
 * original alternatives in the conflict store, including the rejected ones.
 * A second operator cannot replace the first decision or overwrite a task. */
export async function resolveListingConflict(
 db:IDBDatabase,scope:ListingScope,observed:ListingConflict,selectedIndex:number
):Promise<ListingRecord>{
 assertScope(scope);
 const key=taskKey(scope,observed.key[2]);
 if(canonical(observed.key)!==canonical(key)||observed.resolution||
    !Number.isSafeInteger(selectedIndex)||selectedIndex<0||selectedIndex>=observed.candidates.length)
  throw Error("历史冲突选择无效");
 const expected=structuredClone(observed);
 const resolvedAt=new Date().toISOString();
 const result=await transaction(db,"readwrite",async tx=>{
  if(!await request(tx.objectStore("migrations").get(key.slice(0,2))))throw Error("刊登账本尚未完成导入");
  const records=tx.objectStore("records"),conflicts=tx.objectStore("conflicts");
  const current=await request(conflicts.get(key)) as ListingConflict|undefined;
  if(!current||current.resolution||canonical(current)!==canonical(expected)||await request(records.get(key)))
   throw Error("历史冲突已变化，请重新读取");
  const task=current.candidates[selectedIndex];
  assertTask({organizationId:key[0],memberId:key[1]},task);
  if(task.id!==key[2])throw Error("历史冲突任务身份不一致");
  const record=migratedRecord(key,task);
  await request(records.add(record));
  await request(conflicts.put({...current,resolution:{selectedIndex,recordVersion:1,resolvedAt}} satisfies ListingConflict));
  return record;
 });
 notifyCommitted(db,scope);
 return result;
}

/** Capture both legacy sources without treating malformed/inaccessible data
 * as an empty ledger. Call only after all legacy writers have been stopped.
 * No storage mutation here, even after a successful migration. */
export function captureLegacyListingSnapshots(scope:ListingScope,session:Pick<Storage,"getItem">,durable:Pick<Storage,"getItem">):ShowcaseUploadTask[][]{
 assertScope(scope);
 const key="shuomi:listing-upload-tasks-v1:"+scope.organizationId+":"+scope.memberId;
 return [session,durable].map(store=>{
  const raw=store.getItem(key);
  if(raw===null)return [];
  let parsed:unknown;
  try{parsed=JSON.parse(raw)}catch{throw Error("旧刊登账本无法解析，保留原数据并停止导入");}
  if(!Array.isArray(parsed))throw Error("旧刊登账本格式不正确，保留原数据并停止导入");
  // Do not silently drop foreign or malformed rows from a scoped legacy key.
  for(const task of parsed)assertTask(scope,task);
  return parsed as ShowcaseUploadTask[];
 });
}
