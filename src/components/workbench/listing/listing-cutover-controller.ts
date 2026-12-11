import {listingCutoverKey} from "./listing-cutover-guard";
import {captureLegacyListingSnapshots,importLegacyListingRecords,openListingRepository,readListingRecords,type ListingScope} from "./listing-transaction-repository";
import {createListingRepositorySession,type ListingRepositorySession} from "./listing-repository-session";

type Fence={state:"pending"|"ready";digest:string};
function readFence(key:string):Fence|undefined{
 const raw=localStorage.getItem(key);
 if(raw===null)return;
 const value=JSON.parse(raw) as Fence;
 if(!value||!["pending","ready"].includes(value.state)||!/^[a-f0-9]{64}$/.test(value.digest))throw Error("刊登迁移标记异常，请保留原数据并核查");
 return value;
}
function snapshotRaw(scope:ListingScope){
 const key="shuomi:listing-upload-tasks-v1:"+scope.organizationId+":"+scope.memberId;
 return JSON.stringify([sessionStorage.getItem(key),localStorage.getItem(key)]);
}
async function snapshotDigest(raw:string){
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw));
 return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,"0")).join("");
}

/** Explicit, offline first import. Do not call automatically until the shell
 * stops legacy writers, and the operator has closed older deployed tabs.
 * The fence is never removed by failure or teardown. A pending import can
 * resume only from identical original snapshots; otherwise require review. */
export async function openCutoverListingSession(scope:ListingScope,options:{legacyTabsClosed:boolean;databaseName?:string;signal?:AbortSignal}):Promise<ListingRepositorySession>{
 if(!scope.organizationId||!scope.memberId)throw Error("缺少刊登账本身份");
 const identity={...scope},key=listingCutoverKey(identity);
 if(!navigator.locks?.request)throw Error("浏览器不支持迁移锁，不能切换刊登账本");
 const check=()=>{if(options.signal?.aborted)throw Error("刊登账本切换已取消")};
 await navigator.locks.request(key,{mode:"exclusive",signal:options.signal},async()=>{
  check();
  let fence=readFence(key);
  const db=await openListingRepository(options.databaseName);
  try{
   check();
   const existing=await readListingRecords(db,identity);
   if(fence?.state==="ready"){
    if(!existing.migrated)throw Error("迁移标记与账本不一致，禁止重新导入");
    return;
   }
   if(!options.legacyTabsClosed)throw Error("首次切换前须关闭所有旧版页面并停止旧写入");
   if(!fence&&existing.migrated)throw Error("发现无迁移标记的已导入账本，请人工核查");
   if(!fence){
    // Compute the digest before fencing; cancellation here leaves no partial marker.
    const raw=snapshotRaw(identity),digest=await snapshotDigest(raw);
    check();
    if(snapshotRaw(identity)!==raw)throw Error("旧刊登数据在捕获期间发生变化，请重新核查");
    fence={state:"pending",digest};
    localStorage.setItem(key,JSON.stringify(fence));
   }
   const raw=snapshotRaw(identity),before=await snapshotDigest(raw);
   if(before!==fence.digest||snapshotRaw(identity)!==raw)throw Error("旧刊登数据在迁移期间发生变化，须人工核查");
   const snapshots=captureLegacyListingSnapshots(identity,sessionStorage,localStorage);
   if(!existing.migrated)await importLegacyListingRecords(db,identity,snapshots);
   if(await snapshotDigest(snapshotRaw(identity))!==fence.digest||snapshotRaw(identity)!==raw)throw Error("旧刊登数据在导入期间发生变化，须人工核查");
   const verified=await readListingRecords(db,identity);
   if(!verified.migrated)throw Error("刊登账本导入未完成");
   localStorage.setItem(key,JSON.stringify({...fence,state:"ready"}));
  }finally{db.close()}
 });
 check();
 const session=await createListingRepositorySession(identity,options.databaseName);
 if(options.signal?.aborted||session.getSnapshot().status!=="ready"){
  session.dispose();
  throw Error("刊登账本会话未就绪或身份已切换");
 }
 return session;
}
