"use client";
import {readShowcaseUploadTasks,persistShowcaseUploadTaskRecords,showcaseUploadTasksEvent,type ShowcaseUploadTask} from "../listing/showcase-upload-tasks";
import type {ListingChange,ListingRecord,ListingScope} from "../listing/listing-transaction-repository";
import {apparelDemoEntries,apparelDemoTime} from "../showcase-apparel-sales-demo";
import {listingDemoArtSet} from "../listing/showcase-listing-ai-images";

/** Browser-only demonstration of the last successfully verified product sync.
 * Production must persist these records server-side per organization and store.
 * Never infer 'published' or 'Shuomi-originated' from a pending upload task.
 */
export type StoreProductSnapshotRow={
 platformProductId:string;
 name:string;
 sku:string;
 imageUrl?:string;
 platformStatus:string;
 price?:string;
 stock?:number;
 demoEditedAt?:string;
 origin:"merchant"|"shuomi"|"unknown";
 demoUploadTaskId?:string;
 demoReceiptId?:string;
};
export type StoreProductSnapshot={
 organizationId:string;
 storeId:string;
 platformStoreId:string;
 syncedAt:string;
 rows:StoreProductSnapshotRow[];
 simulated?:true;
};
const key=(org:string,store:string)=>"shuomi:store-product-snapshot-demo:v1:"+org+":"+store;
export function readStoreProductSnapshot(org:string,store:string,platformStoreId:string):StoreProductSnapshot|null{
 if(typeof window==="undefined"||!org||!store||!platformStoreId)return null;
 try{
  const raw=localStorage.getItem(key(org,store));
  if(!raw)return null;
  const parsed:unknown=JSON.parse(raw);
  if(!parsed||typeof parsed!=="object")return null;
  const v=parsed as Partial<StoreProductSnapshot>;
  if(v.organizationId!==org||v.storeId!==store||v.platformStoreId!==platformStoreId||!v.syncedAt||!Number.isFinite(Date.parse(v.syncedAt))||!Array.isArray(v.rows))return null;
  const rows=v.rows.filter((r):r is StoreProductSnapshotRow=>Boolean(r&&typeof r.platformProductId==="string"&&r.platformProductId&&typeof r.name==="string"&&typeof r.sku==="string"&&typeof r.platformStatus==="string"&&["merchant","shuomi","unknown"].includes(r.origin))).map(r=>({...r}));
  if(rows.length!==v.rows.length)return null;
  return {organizationId:org,storeId:store,platformStoreId,syncedAt:v.syncedAt,rows,...(v.simulated===true?{simulated:true as const}:{})};
 }catch{return null}
}
/** Only call after platform sync finishes and returned records are validated. */
export function saveVerifiedStoreProductSnapshot(snapshot:StoreProductSnapshot):void{
 if(typeof window==="undefined")throw Error("仅支持浏览器演示存储");
 if(!snapshot.organizationId||!snapshot.storeId||!snapshot.platformStoreId||!Number.isFinite(Date.parse(snapshot.syncedAt)))throw Error("同步快照的店铺身份或时间无效");
 if(snapshot.rows.some(r=>!r.platformProductId||!r.name||!r.sku||!r.platformStatus||!["merchant","shuomi","unknown"].includes(r.origin)))throw Error("平台商品数据不完整");
 localStorage.setItem(key(snapshot.organizationId,snapshot.storeId),JSON.stringify(snapshot));
 window.dispatchEvent(new CustomEvent("shuomi:store-product-snapshot-updated",{detail:{organizationId:snapshot.organizationId,storeId:snapshot.storeId}}));
}

/** Two explicitly synthetic marketplace results, scoped to the existing approved and published Kindle task.
 * No external receipt is created or claimed; the simulated receipt is matched by task/store ID.
 * No other product or shop is seeded. Existing successful snapshots are not overwritten on load.
 */
function buildOriginalAdminStoreSyncDemo(org:string,store:string,platformStoreId:string,observedTasks?:readonly ShowcaseUploadTask[]):StoreProductSnapshot|null{
 if(org!=="SM-ENT-000001")return null;
 if(["SIM-ADMIN-02","SIM-ADMIN-03"].includes(store)&&platformStoreId==="SIM-SHEIN-ADMIN-"+store.slice(-2)){
 const second=store.endsWith("02"),base=typeof window!=="undefined"&&window.location.pathname.startsWith("/shuomi")?"/shuomi":"";
 return {organizationId:org,storeId:store,platformStoreId,syncedAt:"2026-11-27T08:00:00Z",simulated:true,rows:[{platformProductId:platformStoreId+"-MERCHANT-0001",sku:second?"CA-CLOG-BLK":"UK-CLOG-NAVY",name:second?"Black Classic Clogs":"Navy Classic Clogs",imageUrl:base+"/assets/store-sync-demo/"+(second?"merchant-ca-clogs.jpg":"merchant-uk-clogs.jpg"),platformStatus:"模拟已上架",price:second?"CA$39.99":"£29.99",stock:second?48:3,origin:"merchant"}]};
 }
 if(store!=="SIM-ADMIN-01"||platformStoreId!=="SIM-SHEIN-ADMIN-01")return null;
 const task=(observedTasks??readShowcaseUploadTasks(org,"admin")).find(t=>t.organizationId===org&&t.memberId==="admin"&&t.storeId===store&&t.id.startsWith("SHUOMI-AMZ-AI-5:")&&t.id.endsWith(":B0CFPJYX7P")&&t.productIds.length===1&&t.status==="模拟已提交"&&t.demoSubmission?.storeId===store&&t.demoSubmission.externalReceiptId===null&&(t.demoSubmission.listingStatus==="已上架"||t.demoSubmission.listingStatus==="已下架")&&t.demoSubmission.simulatedPlatformProductId&&t.demoSubmission.simulatedReceiptId&&t.demoProduct);
 if(!task?.demoProduct||!task.demoSubmission)return null;
 const base=typeof window!=="undefined"&&window.location.pathname.startsWith("/shuomi")?"/shuomi":"";
 const photo=task.imageEdits?.default?.main?.[0]||task.demoProduct.optimizedImages[0];
 const imageUrl=photo&&/^(https?:\/\/|\/)/.test(photo)?photo:listingDemoArtSet("ereader")[0];
 const simulatedReceipt={storeId:task.storeId,platformProductId:task.demoSubmission.simulatedPlatformProductId!,taskId:task.id,id:task.demoSubmission.simulatedReceiptId!};
 const platformRows:StoreProductSnapshotRow[]=[
  {platformProductId:simulatedReceipt.platformProductId,sku:"B0CFPJYX7P",name:task.textEdits?.title||task.demoProduct.optimizedName,imageUrl,platformStatus:task.demoSubmission.listingStatus==="已下架"?"模拟已下架":"模拟已上架",price:"US$129.99",stock:36,origin:"unknown"},
  {platformProductId:"SIM-SHEIN-ADMIN-01-MERCHANT-0001",sku:"MERCHANT-TEE-BLK-M",name:"Classic Black Cotton Crew Neck T-Shirt",imageUrl:base+"/assets/store-sync-demo/merchant-black-cotton-tee.webp",platformStatus:"模拟已上架",price:"US$12.99",stock:143,origin:"unknown"}
 ];
 return {organizationId:org,storeId:store,platformStoreId,syncedAt:task.demoSubmission.publishedAt||task.demoSubmission.submittedAt,simulated:true,rows:platformRows.map(row=>row.platformProductId===simulatedReceipt.platformProductId&&simulatedReceipt.storeId===store?{...row,origin:"shuomi",demoUploadTaskId:simulatedReceipt.taskId,demoReceiptId:simulatedReceipt.id}:{...row,origin:"merchant"})};
}

export function buildAdminStoreSyncDemo(org:string,store:string,platformStoreId:string,observedTasks?:readonly ShowcaseUploadTask[]):StoreProductSnapshot|null{
 const previous=readStoreProductSnapshot(org,store,platformStoreId);
 const base=previous??buildOriginalAdminStoreSyncDemo(org,store,platformStoreId,observedTasks);
 if(base&&!base.simulated)return base;
 const rows=[...(base?.rows??[])];
 for(const e of apparelDemoEntries(org).filter(x=>x.store.id===store&&x.store.platformStoreId===platformStoreId)){
  const task=(observedTasks??readShowcaseUploadTasks(org,"admin")).find(t=>t.organizationId===org&&t.memberId==="admin"&&t.id===e.taskId&&t.status==="模拟已提交"&&t.demoSubmission?.simulatedPlatformProductId===e.platformProductId);
  if(!task||!task.demoSubmission)continue;
  if(!rows.some(r=>r.platformProductId===e.platformProductId))rows.push({platformProductId:e.platformProductId,name:e.product.name,sku:e.product.skus[0].id,imageUrl:e.product.images[0],platformStatus:task.demoSubmission.listingStatus==="已下架"?"模拟已下架":"模拟已上架",price:e.plan.price,stock:e.product.stock,origin:"shuomi",demoUploadTaskId:e.taskId,demoReceiptId:e.receiptId});
 }
 const snapshot:StoreProductSnapshot|null=rows.length?{organizationId:org,storeId:store,platformStoreId,syncedAt:base?.syncedAt??apparelDemoTime,rows,simulated:true}:base;
 return snapshot&&observedTasks!==undefined?projectStoreListingStatus(snapshot,observedTasks):snapshot;
}

/** Editable local demonstration only: a simulated change is not an update to SHEIN. */
export function saveSimulatedStorePriceStock(snapshot:StoreProductSnapshot,platformProductId:string,sku:string,price:string,stock:number):StoreProductSnapshot{
 if(snapshot.simulated!==true)throw Error("真实平台价格与库存修改接口尚未接入");
 if(!platformProductId||!sku)throw Error("缺少商品或SKU标识");
 if(!Number.isSafeInteger(stock)||stock<0||stock>999999999)throw Error("库存须为0至999999999的整数");
 const value=price.trim();
 if(!/^(US\$|CA\$|£|€|¥)\d+(?:\.\d{1,2})?$/.test(value))throw Error("请保留原售价币种，并输入有效的非负金额（最多两位小数）");
 const source=readStoreProductSnapshot(snapshot.organizationId,snapshot.storeId,snapshot.platformStoreId)??snapshot;
 if(source.simulated!==true)throw Error("不能修改真实平台快照");
 const row=source.rows.find(r=>r.platformProductId===platformProductId&&r.sku===sku);
 if(!row)throw Error("商品已变化或SKU不存在，请刷新并重新选择");
 const prefix=(row.price??"").match(/^(US\$|CA\$|£|€|¥)/)?.[0];
 if(!prefix)throw Error("原始售价币种未知，请先核对商品信息");
 if(!value.startsWith(prefix))throw Error("售价币种必须与当前商品一致");
 const amount=Number(value.slice(prefix.length));
 if(!Number.isFinite(amount)||amount>999999999)throw Error("售价超出可用范围");
 if(row.price===value&&row.stock===stock)return source;
 const next:StoreProductSnapshot={...source,rows:source.rows.map(r=>r.platformProductId===platformProductId&&r.sku===sku?{...r,price:value,stock,demoEditedAt:new Date().toISOString()}:r)};
 saveVerifiedStoreProductSnapshot(next);
 return next;
}

/** Explicit local demo action; keep the last sync timestamp and all unrelated rows. */
export function saveSimulatedStoreDelisting(snapshot:StoreProductSnapshot,ids:string[]):void{
 if(snapshot.simulated!==true)throw Error("真实平台下架接口未接入");
 const current=readStoreProductSnapshot(snapshot.organizationId,snapshot.storeId,snapshot.platformStoreId)??snapshot;
 if(current.simulated!==true)throw Error("不能修改真实快照");
 const targets=new Set(ids);
 const rows=current.rows.map(r=>targets.has(r.platformProductId)&&r.platformStatus==="模拟已上架"?{...r,platformStatus:"模拟已下架"}:r);
 saveVerifiedStoreProductSnapshot({...current,rows});
 const tasks=readShowcaseUploadTasks(snapshot.organizationId,"admin");
 const taskIds=new Set(rows.filter(r=>targets.has(r.platformProductId)&&r.platformStatus==="模拟已下架"&&r.demoUploadTaskId).map(r=>r.demoUploadTaskId));
 if(snapshot.organizationId==="SM-ENT-000001"&&taskIds.size){
 const next=tasks.map(t=>taskIds.has(t.id)&&t.storeId===snapshot.storeId&&t.demoSubmission?.listingStatus==="已上架"?{...t,demoSubmission:{...t.demoSubmission,listingStatus:"已下架" as const}}:t);
 persistShowcaseUploadTaskRecords(snapshot.organizationId,"admin",next);
 window.dispatchEvent(new CustomEvent(showcaseUploadTasksEvent,{detail:{organizationId:snapshot.organizationId,memberId:"admin"}}));
 }
}

/** The last sync is a snapshot, not authority for a Shuomi-owned listing state.
 * Project only a matching local receipt; never infer state from a pending task,
 * another store, or an unmatched historical snapshot. */
export function projectStoreListingStatus(snapshot:StoreProductSnapshot,tasks:readonly ShowcaseUploadTask[]):StoreProductSnapshot{
 if(snapshot.simulated!==true)return snapshot;
 return {...snapshot,rows:snapshot.rows.map(row=>{
  if(row.origin!=="shuomi")return row;
  const matches=tasks.filter(task=>task.organizationId===snapshot.organizationId&&task.storeId===snapshot.storeId&&
   task.id===row.demoUploadTaskId&&task.status==="模拟已提交"&&task.demoSubmission?.storeId===snapshot.storeId&&
   task.demoSubmission.externalReceiptId===null&&Boolean(row.demoReceiptId)&&
   task.demoSubmission.simulatedReceiptId===row.demoReceiptId&&task.demoSubmission.simulatedPlatformProductId===row.platformProductId);
  const status=matches.length===1?matches[0].demoSubmission?.listingStatus:undefined;
  return {...row,platformStatus:status==="已上架"?"模拟已上架":status==="已下架"?"模拟已下架":"模拟状态待核实"};
 })};
}

/** Prepare a repository-only delisting. The caller retains the observed version
 * from the confirmation dialog; the ledger rejects stale or partial batches. */
export function prepareRepositoryStoreDelisting(snapshot:StoreProductSnapshot,ids:readonly string[],scope:ListingScope,records:readonly ListingRecord[]):ListingChange[]{
 if(snapshot.simulated!==true||snapshot.organizationId!==scope.organizationId)throw Error("店铺快照与刊登账本身份不一致");
 const targets=[...new Set(ids)];
 if(!targets.length)throw Error("没有可下架的演示商品");
 const changes=new Map<string,ListingChange>();
 for(const id of targets){
  const rows=snapshot.rows.filter(row=>row.platformProductId===id);
  if(!rows.length||rows.some(row=>row.origin!=="shuomi"||row.platformStatus!=="模拟已上架"||!row.demoUploadTaskId||!row.demoReceiptId))throw Error("商品状态或回执已变化，请刷新并重新选择");
  for(const row of rows){
   const matches=records.filter(record=>record.key[0]===scope.organizationId&&record.key[1]===scope.memberId&&record.key[2]===row.demoUploadTaskId&&record.task.id===record.key[2]&&record.task.organizationId===scope.organizationId&&record.task.memberId===scope.memberId&&record.task.storeId===snapshot.storeId&&record.task.status==="模拟已提交"&&record.task.demoSubmission?.storeId===snapshot.storeId&&record.task.demoSubmission.externalReceiptId===null&&record.task.demoSubmission.simulatedReceiptId===row.demoReceiptId&&record.task.demoSubmission.simulatedPlatformProductId===row.platformProductId&&record.task.demoSubmission.listingStatus==="已上架");
   if(matches.length!==1||!Number.isSafeInteger(matches[0].version)||matches[0].version<1)throw Error("找不到唯一有效的刊登回执，请刷新后重试");
   const record=matches[0];
   changes.set(record.task.id,{expectedVersion:record.version,task:{...record.task,demoSubmission:{...record.task.demoSubmission!,listingStatus:"已下架"}}});
  }
 }
 return [...changes.values()];
}

/** Merchant-owned products have no Shuomi receipt. Keep their local demo
 * operation separate from repository transactions and never touch the ledger. */
export function saveSimulatedMerchantDelisting(snapshot:StoreProductSnapshot,ids:readonly string[]):void{
 if(snapshot.simulated!==true)throw Error("真实平台下架接口未接入");
 const current=readStoreProductSnapshot(snapshot.organizationId,snapshot.storeId,snapshot.platformStoreId)??snapshot;
 if(current.simulated!==true)throw Error("不能修改真实快照");
 const targets=new Set(ids);
 if(!targets.size)throw Error("没有可下架的演示商品");
 for(const id of targets){
  const rows=current.rows.filter(row=>row.platformProductId===id);
  if(!rows.length||rows.some(row=>row.origin!=="merchant"||row.platformStatus!=="模拟已上架"||row.demoUploadTaskId||row.demoReceiptId))throw Error("商品来源或状态已变化，请刷新并重新选择");
 }
 saveVerifiedStoreProductSnapshot({...current,rows:current.rows.map(row=>targets.has(row.platformProductId)?{...row,platformStatus:"模拟已下架"}:row)});
}
