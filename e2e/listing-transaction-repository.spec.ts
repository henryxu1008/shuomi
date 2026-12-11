import {test,expect,type Page} from "@playwright/test";
import {readFileSync} from "node:fs";
import ts from "typescript";
import type {ShowcaseUploadTask} from "../src/components/workbench/listing/showcase-upload-tasks";

const source=readFileSync("src/components/workbench/listing/listing-transaction-repository.ts","utf8");
const moduleCode=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const legacyCode=ts.transpileModule(readFileSync("src/components/workbench/listing/listing-legacy-upgrade.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const sessionCode=ts.transpileModule(readFileSync("src/components/workbench/listing/listing-repository-session.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
type RepositorySession=typeof import("../src/components/workbench/listing/listing-repository-session");
const cutoverCode=ts.transpileModule(readFileSync("src/components/workbench/listing/listing-cutover-controller.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const guardCode=ts.transpileModule(readFileSync("src/components/workbench/listing/listing-cutover-guard.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
type Cutover=typeof import("../src/components/workbench/listing/listing-cutover-controller");
type Guard=typeof import("../src/components/workbench/listing/listing-cutover-guard");

const photoCode=ts.transpileModule(readFileSync("src/components/workbench/listing/showcase-variant-bundle-import.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
type PhotoModule=typeof import("../src/components/workbench/listing/showcase-variant-bundle-import");
const rolesSource=readFileSync("src/components/workbench/listing/showcase-upload-tasks.ts","utf8").match(/export const listingVariantPhotoRoles=\[[\s\S]*?\] as const;/)?.[0];
if(!rolesSource)throw Error("Missing real photo roles");
const forbiddenLegacy=ts.transpileModule(rolesSource+`
export const readShowcaseUploadTasks=()=>{throw Error("legacy read forbidden")};
export const persistShowcaseUploadTaskRecords=()=>{throw Error("legacy write forbidden")};
export const showcaseUploadTasksEvent="legacy";
`,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const origin="https://listing-repository.test";
const scope={organizationId:"org-a",memberId:"member-a"};
const task=(id:string,overrides:Partial<ShowcaseUploadTask>={}):ShowcaseUploadTask=>({
 id,...scope,source:"采集批次",batchId:"batch",batchName:"batch",productIds:[id],productCount:1,missingCount:0,
 storeId:"store",storeName:"store",platform:"SHEIN",region:"US",storeType:"全托管",rule:"demo",
 agentId:null,agentName:null,templateId:null,mode:"平台草稿",status:"待审核",createdAt:"2026-12-11T00:00:00Z",demo:true,...overrides
});
type Repository=typeof import("../src/components/workbench/listing/listing-transaction-repository");
test.beforeEach(async({context})=>{
 await context.route(origin+"/**",route=>{
  const url=route.request().url();
  if(url.endsWith("/photo-import.js"))return route.fulfill({status:200,contentType:"text/javascript",body:photoCode});
  if(url.endsWith("/showcase-upload-tasks"))return route.fulfill({status:200,contentType:"text/javascript",body:forbiddenLegacy});
  if(url.endsWith("/listing-cutover-controller"))return route.fulfill({status:200,contentType:"text/javascript",body:cutoverCode});
  if(url.endsWith("/listing-cutover-guard"))return route.fulfill({status:200,contentType:"text/javascript",body:guardCode});
  const isSession=url.endsWith("/repository-session.js")||url.endsWith("/listing-repository-session");
  const isLegacy=url.endsWith("/listing-legacy-upgrade");
  const isModule=url.endsWith("/repository.js")||url.endsWith("/listing-transaction-repository");
  return route.fulfill({status:200,contentType:isModule||isSession||isLegacy?"text/javascript":"text/html",body:isLegacy?legacyCode:isSession?sessionCode:isModule?moduleCode:"<!doctype html><title>IndexedDB test harness</title>"});
 });
});
async function read(page:Page){
 return page.evaluate(async scope=>{
  const url="/repository.js";const repo=await import(url) as Repository;const db=await repo.openListingRepository();
  try{return await repo.readListingRecords(db,scope)}finally{db.close()}
 },scope);
}
test("real concurrent pages preserve independent records and reject stale same-task writes",async({page,context})=>{
 await page.goto(origin);
 const second=await context.newPage();await second.goto(origin);
 await page.evaluate(async({scope,task})=>{
  const url="/repository.js";const repo=await import(url) as Repository;const db=await repo.openListingRepository();
  try{await repo.importLegacyListingRecords(db,scope,[[task]])}finally{db.close()}
 },{scope,task:task("same")});
 const commit=(p:Page,changes:{task:ShowcaseUploadTask;expectedVersion:number|null}[])=>p.evaluate(async({scope,changes})=>{
  const url="/repository.js";const repo=await import(url) as Repository;const db=await repo.openListingRepository();
  try{await repo.commitListingChanges(db,scope,changes);return {ok:true}}catch(error){return {ok:false,message:String(error)}}finally{db.close()}
 },{scope,changes});
 const independent=await Promise.all([commit(page,[{task:task("A"),expectedVersion:null}]),commit(second,[{task:task("B"),expectedVersion:null}])]);
 expect(independent.every(r=>r.ok)).toBe(true);
 const competing=await Promise.all([
  commit(page,[{task:task("same",{rule:"edit A"}),expectedVersion:1}]),
  commit(second,[{task:task("same",{rule:"edit B"}),expectedVersion:1}])
 ]);
 expect(competing.filter(r=>r.ok)).toHaveLength(1);
 expect(competing.find(r=>!r.ok)?.message).toContain("版本冲突");
 const failed=await commit(page,[{task:task("must-not-exist"),expectedVersion:null},{task:task("same"),expectedVersion:1}]);
 expect(failed.ok).toBe(false);
 await second.reload();
 const state=await read(second);
 expect(state.records.map(row=>row.task.id).sort()).toEqual(["A","B","same"]);
 expect(state.records.find(row=>row.task.id==="same")?.version).toBe(2);
});
test("a storage quota failure rolls back an earlier write and leaves both tabs able to recover",async({page,context})=>{
 await page.goto(origin);
 const second=await context.newPage();
 await second.goto(origin);
 const changes=[{task:task("existing",{rule:"updated"}),expectedVersion:1},{task:task("new"),expectedVersion:null}];
 const failed=await page.evaluate(async({scope,initial,changes})=>{
  const url="/repository.js";const repo=await import(url) as Repository;const db=await repo.openListingRepository();
  const original=IDBObjectStore.prototype.put;
  let successfulRequests=0;
  try{
   await repo.importLegacyListingRecords(db,scope,[[initial]]);
   IDBObjectStore.prototype.put=function(value,key){
    if(this.name==="records"&&value.task.id==="new")throw new DOMException("quota","QuotaExceededError");
    const request=original.call(this,value,key);
    if(this.name==="records")request.addEventListener("success",()=>{successfulRequests++});
    return request;
   };
   try{await repo.commitListingChanges(db,scope,changes);return {error:null,successfulRequests}}
   catch(error){return {message:error instanceof Error?error.message:String(error),cause:error instanceof Error&&error.cause instanceof DOMException?error.cause.name:null,successfulRequests}}
  }finally{IDBObjectStore.prototype.put=original;db.close()}
 },{scope,initial:task("existing"),changes});
 expect(failed).toEqual({message:"浏览器存储空间不足，本次操作未保存。请释放空间后重试。",cause:"QuotaExceededError",successfulRequests:1});
 await page.close();
 await second.reload();
 expect((await read(second)).records.map(row=>[row.task.id,row.version,row.task.rule])).toEqual([["existing",1,"demo"]]);
 await second.evaluate(async({scope,changes})=>{
  const url="/repository.js";const repo=await import(url) as Repository;const db=await repo.openListingRepository();
  try{await repo.commitListingChanges(db,scope,changes)}finally{db.close()}
 },{scope,changes});
 const reopened=await context.newPage();
 await reopened.goto(origin);
 expect((await read(reopened)).records.map(row=>[row.task.id,row.version,row.task.rule])).toEqual([["existing",2,"updated"],["new",1,"demo"]]);
});
test("migration preserves conflicts, isolates scopes, and cannot overwrite committed records on retry",async({page})=>{
 await page.goto(origin);
 const result=await page.evaluate(async({scope,a,b,c,conflict})=>{
  const url="/repository.js";const repo=await import(url) as Repository;const db=await repo.openListingRepository();
  try{
   await repo.importLegacyListingRecords(db,scope,[[a,b],[a,c,conflict]]);
   const first=await repo.readListingRecords(db,scope);
   const retry=await repo.importLegacyListingRecords(db,scope,[[a]]);
   let rejected=false;
   try{await repo.commitListingChanges(db,scope,[{task:b,expectedVersion:null}])}catch{rejected=true}
   const other=await repo.readListingRecords(db,{...scope,memberId:"another"});
   const after=await repo.readListingRecords(db,scope);
   return {first,retry,rejected,other,after};
  }finally{db.close()}
 },{scope,a:task("A"),b:task("B"),c:task("C"),conflict:task("B",{rule:"conflicting edit"})});
 expect(result.first.records.map(r=>r.task.id).sort()).toEqual(["A","C"]);
 expect(result.first.conflicts[0].candidates.map(t=>t.rule)).toEqual(["demo","conflicting edit"]);
 expect(result.retry.alreadyImported).toBe(true);
 expect(result.rejected).toBe(true);
 expect(result.other).toEqual({migrated:false,records:[],conflicts:[]});
 expect(result.after).toEqual(result.first);
});

test("explicit resolution keeps all original candidates and rejects a stale concurrent decision",async({page,context})=>{
 await page.goto(origin);
 const second=await context.newPage();await second.goto(origin);
 await page.evaluate(async({scope,a,b})=>{
  const url="/repository.js";const repo=await import(url) as Repository;const db=await repo.openListingRepository();
  try{await repo.importLegacyListingRecords(db,scope,[[a],[b]])}finally{db.close()}
 },{scope,a:task("conflict",{rule:"original A"}),b:task("conflict",{rule:"original B"})});
 const observed=(await read(page)).conflicts[0];
 const resolve=(p:Page,selectedIndex:number)=>p.evaluate(async({scope,observed,selectedIndex})=>{
  const url="/repository.js";const repo=await import(url) as Repository;const db=await repo.openListingRepository();
  try{const record=await repo.resolveListingConflict(db,scope,observed,selectedIndex);return {ok:true,record}}
  catch(error){return {ok:false,message:String(error)}}finally{db.close()}
 },{scope,observed,selectedIndex});
 expect((await resolve(page,99)).ok).toBe(false);
 const competing=await Promise.all([resolve(page,0),resolve(second,1)]);
 expect(competing.filter(r=>r.ok)).toHaveLength(1);
 expect(competing.find(r=>!r.ok)?.message).toContain("历史冲突已变化");
 await second.reload();
 const state=await read(second);
 expect(state.records).toHaveLength(1);
 expect(state.conflicts[0].candidates.map(t=>t.rule)).toEqual(["original A","original B"]);
 expect(state.records[0].task).toEqual(state.conflicts[0].candidates[state.conflicts[0].resolution!.selectedIndex]);
 const updated=await second.evaluate(async({scope,task})=>{
  const url="/repository.js";const repo=await import(url) as Repository;const db=await repo.openListingRepository();
  try{return await repo.commitListingChanges(db,scope,[{task,expectedVersion:1}])}finally{db.close()}
 },{scope,task:{...state.records[0].task,rule:"new reviewed rule"}});
 expect(updated[0].version).toBe(2);
 expect((await read(second)).conflicts[0]).toEqual(state.conflicts[0]);
});

test("capture refuses unreadable, malformed and foreign legacy data without modifying either source",async({page})=>{
 await page.goto(origin);
 const result=await page.evaluate(async({scope,a,b})=>{
  const url="/repository.js";const repo=await import(url) as Repository;
  const key="shuomi:listing-upload-tasks-v1:"+scope.organizationId+":"+scope.memberId;
  sessionStorage.setItem(key,JSON.stringify([a]));
  localStorage.setItem(key,JSON.stringify([b]));
  const before=[sessionStorage.getItem(key),localStorage.getItem(key)];
  const snapshots=repo.captureLegacyListingSnapshots(scope,sessionStorage,localStorage);
  const db=await repo.openListingRepository();
  try{await repo.importLegacyListingRecords(db,scope,snapshots)}finally{db.close()}
  const unchanged=before.every((value,i)=>value===[sessionStorage.getItem(key),localStorage.getItem(key)][i]);
  const cases=["{broken","{}",JSON.stringify([{...a,memberId:"foreign"}])];
  const rejected=cases.map(raw=>{
   sessionStorage.setItem(key,raw);
   try{repo.captureLegacyListingSnapshots(scope,sessionStorage,localStorage);return false}
   catch{return sessionStorage.getItem(key)===raw&&localStorage.getItem(key)===before[1]}
  });
  let denied=false;
  try{repo.captureLegacyListingSnapshots(scope,{getItem(){throw Error("storage denied")}},localStorage)}
  catch{denied=true}
  return {unchanged,rejected,denied};
 },{scope,a:task("A"),b:task("B")});
 expect(result).toEqual({unchanged:true,rejected:[true,true,true],denied:true});
 expect((await read(page)).records.map(row=>row.task.id).sort()).toEqual(["A","B"]);
});

test("another tab refreshes committed records through scoped notifications",async({page,context})=>{
 await page.goto(origin);
 const second=await context.newPage();await second.goto(origin);
 await page.evaluate(async scope=>{
  const url="/repository.js";const repo=await import(url) as Repository;const db=await repo.openListingRepository();
  try{await repo.importLegacyListingRecords(db,scope,[[]])}finally{db.close()}
 },scope);
 await second.evaluate(async scope=>{
  const url="/repository.js";const repo=await import(url) as Repository;const db=await repo.openListingRepository();
  repo.subscribeListingRepository(db,scope,()=>{
   void repo.readListingRecords(db,scope).then(state=>{
    document.body.dataset.committedIds=state.records.map(row=>row.task.id).sort().join(",");
   });
  });
 },scope);
 await page.bringToFront();
 const result=await page.evaluate(async({scope,task})=>{
  const url="/repository.js";const repo=await import(url) as Repository;const db=await repo.openListingRepository();
  let local=0,foreign=0;
  const off=repo.subscribeListingRepository(db,scope,()=>{local++});
  const offForeign=repo.subscribeListingRepository(db,{...scope,memberId:"other"},()=>{foreign++});
  try{
   await repo.commitListingChanges(db,scope,[{task,expectedVersion:null}]);
   const before=local;
   let rejected=false;
   try{await repo.commitListingChanges(db,scope,[{task,expectedVersion:null}])}catch{rejected=true}
   return {notified:before>0,noFailureNotification:local===before,foreign,rejected};
  }finally{off();offForeign();db.close()}
 },{scope,task:task("notified")});
 expect(result).toEqual({notified:true,noFailureNotification:true,foreign:0,rejected:true});
 await expect(second.locator("body")).toHaveAttribute("data-committed-ids","notified");
});

test("malformed legacy records abort migration and allow a corrected import",async({page})=>{
 await page.goto(origin);
 const result=await page.evaluate(async({scope,valid})=>{
  const url="/repository.js";const repo=await import(url) as Repository;const db=await repo.openListingRepository();
  const key="shuomi:listing-upload-tasks-v1:"+scope.organizationId+":"+scope.memberId;
  const invalid=[
   {id:"bad",...scope,productIds:[null],productCount:1,status:"not-a-status"},
   {...valid,status:"not-a-status"},
   {...valid,productIds:[null]},
   {...valid,storeId:undefined},
   {...valid,source:"unknown"},
   {...valid,createdAt:"invalid"},
   {...valid,missingCount:-1},
   {...valid,demo:false}
  ];
  try{
   const checks=[];
   for(const row of invalid){
    const raw=JSON.stringify([row]);sessionStorage.setItem(key,raw);
    let captureRejected=false,importRejected=false;
    try{repo.captureLegacyListingSnapshots(scope,sessionStorage,localStorage)}catch{captureRejected=true}
    try{await repo.importLegacyListingRecords(db,scope,[[valid,row as ShowcaseUploadTask]])}catch{importRejected=true}
    checks.push({captureRejected,importRejected,unchanged:sessionStorage.getItem(key)===raw});
   }
   const before=await repo.readListingRecords(db,scope);
   const retry=await repo.importLegacyListingRecords(db,scope,[[valid]]);
   const after=await repo.readListingRecords(db,scope);
   return {checks,before,retry,after};
  }finally{db.close()}
 },{scope,valid:task("valid")});
 expect(result.checks).toEqual(Array.from({length:8},()=>({captureRejected:true,importRejected:true,unchanged:true})));
 expect(result.before).toEqual({migrated:false,records:[],conflicts:[]});
 expect(result.retry.alreadyImported).toBe(false);
 expect(result.after.records.map(r=>r.task.id)).toEqual(["valid"]);
});

test("async page session blocks uninitialized writes and preserves the captured edit version after refresh",async({page})=>{
 await page.goto(origin);
 const result=await page.evaluate(async({scope,task})=>{
  const url="/listing-transaction-repository",sessionUrl="/repository-session.js";
  const repo=await import(url) as Repository;
  const sessions=await import(sessionUrl) as RepositorySession;
  const db=await repo.openListingRepository();
  const session=await sessions.createListingRepositorySession(scope);
  const initial=session.getSnapshot().status;
  const states:string[]=[];
  const off=session.subscribe(()=>{const current=session.getSnapshot();states.push(current.status+":"+current.writing)});
  try{
   let blocked=false;
   try{await session.commit([{task,expectedVersion:null}])}catch{blocked=true}
   await repo.importLegacyListingRecords(db,scope,[[task]]);
   await session.refresh();
   const ready=session.getSnapshot();
   if(ready.status!=="ready")throw Error("expected migrated repository");
   const observed=ready.data.records[0];
   await repo.commitListingChanges(db,scope,[{task:{...task,rule:"other writer"},expectedVersion:observed.version}]);
   await session.refresh();
   let staleRejected=false;
   try{await session.commit([{task:{...task,rule:"stale editor"},expectedVersion:observed.version}])}catch{staleRejected=true}
   const fresh=session.getSnapshot();
   if(fresh.status!=="ready")throw Error("expected fresh repository");
   const committed=await session.commit([{task:{...fresh.data.records[0].task,rule:"approved fresh edit"},expectedVersion:fresh.data.records[0].version}]);
   const final=session.getSnapshot();
   session.dispose();
   let disposedRejected=false;
   try{await session.commit([{task,expectedVersion:committed[0].version}])}catch{disposedRejected=true}
   return {initial,blocked,staleRejected,disposedRejected,committed,final,states};
  }finally{off();session.dispose();db.close()}
 },{scope,task:task("session-task")});
 expect(result.initial).toBe("unmigrated");
 expect(result.blocked).toBe(true);
 expect(result.staleRejected).toBe(true);
 expect(result.disposedRejected).toBe(true);
 expect(result.committed[0]).toMatchObject({version:3,task:{rule:"approved fresh edit"}});
 expect(result.final).toMatchObject({status:"ready",writing:false,data:{records:[{version:3}]}});
 expect(result.states).toContain("ready:true");
});

test("a single product with multiple missing fields remains importable",async({page})=>{
 await page.goto(origin);
 const result=await page.evaluate(async({scope,task})=>{
  const url="/repository.js";const repo=await import(url) as Repository;
  const key="shuomi:listing-upload-tasks-v1:"+scope.organizationId+":"+scope.memberId;
  sessionStorage.setItem(key,JSON.stringify([task]));
  const db=await repo.openListingRepository();
  try{
   await repo.importLegacyListingRecords(db,scope,repo.captureLegacyListingSnapshots(scope,sessionStorage,localStorage));
   return await repo.readListingRecords(db,scope);
  }finally{db.close()}
 },{scope,task:task("incomplete",{status:"待补全",missingCount:2})});
 expect(result.migrated).toBe(true);
 expect(result.records[0].task).toMatchObject({productCount:1,missingCount:2,status:"待补全"});
});

test("legacy multi-variant import and conflict resolution rebuild color groups without discarding raw evidence",async({page})=>{
 await page.goto(origin);
 const original=task("SHUOMI-AMZ-AI-MULTI:legacy",{
  demoProduct:{sourceName:"Original",sourceDescription:"Original",sourceImages:["/assets/old.png"],optimizedName:"Draft",optimizedDescription:"Draft",optimizedImages:["/assets/old.png"],missingFields:[],agentRun:"模拟已优化",
   variantDetails:[{sku:"sku-a",label:"A",color:"Blue",size:"S",image:"/assets/old.png"}]}
 });
 const result=await page.evaluate(async({scope,original})=>{
  const url="/repository.js";const repo=await import(url) as Repository;
  const db=await repo.openListingRepository();
  const other={...scope,memberId:"other"};
  try{
   await repo.importLegacyListingRecords(db,scope,[[original]]);
   const imported=(await repo.readListingRecords(db,scope)).records[0];
   const change=await repo.commitListingChanges(db,scope,[{task:{...imported.task,rule:"updated"},expectedVersion:1}]);
   const candidate={...original,memberId:"other"};
   await repo.importLegacyListingRecords(db,other,[[candidate],[{...candidate,rule:"alternative"}]]);
   const conflict=(await repo.readListingRecords(db,other)).conflicts[0];
   const resolved=await repo.resolveListingConflict(db,other,conflict,0);
   return {imported,updated:change[0],resolved,conflict:(await repo.readListingRecords(db,other)).conflicts[0]};
  }finally{db.close()}
 },{scope,original});
 expect(result.imported.task.demoProduct).toMatchObject({optimizedImages:[],variantImageGroups:[{id:"blue",skuIds:["sku-a"],originalImages:["/assets/old.png"],optimizedImages:[]}]});
 expect(result.imported.legacySource).toEqual(original);
 expect(result.updated.legacySource).toEqual(original);
 expect(result.resolved.task.demoProduct?.variantImageGroups).toHaveLength(1);
 expect(result.conflict.candidates[0].demoProduct?.optimizedImages).toEqual(["/assets/old.png"]);
});

test("single color ZIP import uses the captured version and keeps prior linked image bytes after conflict",async({page})=>{
 await page.goto(origin);
 const initial=task("image-task",{
  demoProduct:{sourceName:"Original",sourceDescription:"Original",sourceImages:["/assets/original.jpg"],optimizedName:"Draft",optimizedDescription:"Draft",optimizedImages:[],missingFields:[],agentRun:"模拟已优化",
   variantImageGroups:[{id:"black",color:"Black",skuIds:["sku"],originalImages:["/assets/original.jpg"],optimizedImages:[],version:1}]}
 });
 const result=await page.evaluate(async({scope,initial})=>{
  const url="/repository.js",photoUrl="/photo-import.js";const repo=await import(url) as Repository;const photos=await import(photoUrl) as PhotoModule;
  const db=await repo.openListingRepository();
  const names=["01_product_hero.jpg","02_purchase_reasons.jpg","03_core_solution.jpg","04_product_structure.jpg","05_detail_evidence.jpg","06_usage_scenario.jpg"];
  // Synthetic byte fixtures exercise the importer's declared JPEG marker/hash checks.
  // They are not image-generation evidence or a photo rendering test.
  async function makeZip(seed:number){
   const files:{name:string;data:Uint8Array}[]=[];
   const images=[];
   for(let i=0;i<6;i++){
    const name="crocs/black/"+names[i],data=new Uint8Array(1024);
    data[0]=255;data[1]=216;data[2]=seed;data[3]=i;
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data))).map(v=>v.toString(16).padStart(2,"0")).join("");
    images.push({path:name,method:"ai-generated",sha256:digest});files.push({name,data});
   }
   files.push({name:"manifest.json",data:new TextEncoder().encode(JSON.stringify({count:6,source:"ai-generated",colorId:"black",images}))});
   const local:Uint8Array[]=[],central:Uint8Array[]=[];let offset=0,centralSize=0;
   for(const file of files){
    const name=new TextEncoder().encode(file.name),head=new Uint8Array(30+name.length),h=new DataView(head.buffer);
    h.setUint32(0,0x04034b50,true);h.setUint32(18,file.data.length,true);h.setUint32(22,file.data.length,true);h.setUint16(26,name.length,true);head.set(name,30);
    const dir=new Uint8Array(46+name.length),d=new DataView(dir.buffer);
    d.setUint32(0,0x02014b50,true);d.setUint32(20,file.data.length,true);d.setUint32(24,file.data.length,true);d.setUint16(28,name.length,true);d.setUint32(42,offset,true);dir.set(name,46);
    local.push(head,file.data);central.push(dir);offset+=head.length+file.data.length;centralSize+=dir.length;
   }
   const end=new Uint8Array(22),e=new DataView(end.buffer);
   e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
   return new File([...local,...central,end] as BlobPart[],"synthetic.zip",{type:"application/zip"});
  }
  try{
   await repo.importLegacyListingRecords(db,scope,[[initial]]);
   const observed=(await repo.readListingRecords(db,scope)).records[0];
   const commit=(changes:Parameters<Repository["commitListingChanges"]>[2])=>repo.commitListingChanges(db,scope,changes);
   const count=await photos.importSingleColorAIReconstruction(scope.organizationId,scope.memberId,initial.id,"black",await makeZip(1),{observed,commit});
   const saved=(await repo.readListingRecords(db,scope)).records[0];
   const ref=saved.task.demoProduct!.variantImageGroups![0].optimizedImages[0].url;
   const before=await photos.readVariantBundlePhoto(ref);
   let rejected=false;
   try{await photos.importSingleColorAIReconstruction(scope.organizationId,scope.memberId,initial.id,"black",await makeZip(2),{observed,commit})}
   catch(error){rejected=String(error).includes("版本冲突")}
   const after=await photos.readVariantBundlePhoto(ref),final=(await repo.readListingRecords(db,scope)).records[0];
   // Clear associations explicitly, then confirm that neither accepted nor
   // rejected full-hash blobs can be guessed back into the ledger by recovery.
   const [cleared]=await commit([{task:{...final.task,demoProduct:{...final.task.demoProduct!,variantImageGroups:final.task.demoProduct!.variantImageGroups!.map(g=>({...g,optimizedImages:[]}))}},expectedVersion:final.version}]);
   const recovery=await photos.recoverLocalListingPhotos(scope.organizationId,scope.memberId,initial.id,{observed:cleared,commit});
   const recovered=(await repo.readListingRecords(db,scope)).records[0];
   return {count,rejected,savedVersion:saved.version,finalVersion:final.version,referencePreserved:final.task.demoProduct!.variantImageGroups![0].optimizedImages[0].url===ref,contentAddressed:/generated-[a-f0-9]{64}$/.test(ref),before:before?new Uint8Array(await before.arrayBuffer())[2]:null,after:after?new Uint8Array(await after.arrayBuffer())[2]:null,recovery,recoveredVersion:recovered.version,recoveredImages:recovered.task.demoProduct!.variantImageGroups![0].optimizedImages.length};
  }finally{db.close()}
 },{scope,initial});
 expect(result).toEqual({count:6,rejected:true,savedVersion:2,finalVersion:2,referencePreserved:true,contentAddressed:true,before:1,after:1,recovery:{found:12,restored:0},recoveredVersion:3,recoveredImages:0});
});

test("36-image demo ZIP commits both original tasks or neither on version conflict",async({page})=>{
 await page.goto(origin);
 const fixture=(id:string,product:string,colors:string[])=>task(id,{productIds:[product],demoProduct:{sourceName:id,sourceDescription:"Original",sourceImages:[],optimizedName:"Draft",optimizedDescription:"Draft",optimizedImages:[],missingFields:[],agentRun:"模拟已优化",variantImageGroups:colors.map(color=>({id:color,color,skuIds:[id+"-"+color],originalImages:[],optimizedImages:[],version:1}))}});
 const initial=[fixture("crocs","SIM-AMZ-US-CROCS-10001",["black","white","navy"]),fixture("stanley","SIM-AMZ-US-STANLEY-Q40",["cream 2.0","black","rose quartz"])];
 const result=await page.evaluate(async({scope,initial})=>{
  const url="/repository.js",photoUrl="/photo-import.js";const repo=await import(url) as Repository;const photos=await import(photoUrl) as PhotoModule;
  const db=await repo.openListingRepository();
  const names=["01_product_hero.jpg","02_purchase_reasons.jpg","03_core_solution.jpg","04_product_structure.jpg","05_detail_evidence.jpg","06_usage_scenario.jpg"];
  function makeZip(seed:number){
   const files:{name:string;data:Uint8Array}[]=[];
   const images:{path:string;method:string}[]=[];
   for(const [folder,colors] of [["crocs",["black","white","navy"]],["stanley",["cream","black","rose_quartz"]]] as const)for(const color of colors)for(const name of names){
    const path=folder+"/"+color+"/"+name,data=new Uint8Array(1024);data[0]=255;data[1]=216;data[2]=seed;data[3]=files.length;
    files.push({name:path,data});images.push({path,method:"demo fixture"});
   }
   files.push({name:"manifest.json",data:new TextEncoder().encode(JSON.stringify({count:36,images}))});
   const local:Uint8Array[]=[],central:Uint8Array[]=[];let offset=0,centralSize=0;
   for(const file of files){
    const name=new TextEncoder().encode(file.name),head=new Uint8Array(30+name.length),h=new DataView(head.buffer);
    h.setUint32(0,0x04034b50,true);h.setUint32(18,file.data.length,true);h.setUint32(22,file.data.length,true);h.setUint16(26,name.length,true);head.set(name,30);
    const dir=new Uint8Array(46+name.length),d=new DataView(dir.buffer);
    d.setUint32(0,0x02014b50,true);d.setUint32(20,file.data.length,true);d.setUint32(24,file.data.length,true);d.setUint16(28,name.length,true);d.setUint32(42,offset,true);dir.set(name,46);
    local.push(head,file.data);central.push(dir);offset+=head.length+file.data.length;centralSize+=dir.length;
   }
   const end=new Uint8Array(22),e=new DataView(end.buffer);
   e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
   return new File([...local,...central,end] as BlobPart[],"synthetic.zip",{type:"application/zip"});
  }
  try{
   await repo.importLegacyListingRecords(db,scope,[initial]);
   const observed=(await repo.readListingRecords(db,scope)).records;
   const commit=(changes:Parameters<Repository["commitListingChanges"]>[2])=>repo.commitListingChanges(db,scope,changes);
   await commit([{task:{...initial[1],rule:"concurrent edit"},expectedVersion:1}]);
   let rejected=false;
   try{await photos.importAmazonVariantBundle(scope.organizationId,scope.memberId,makeZip(1),{observed,commit})}catch(error){rejected=String(error).includes("版本冲突")}
   const after=(await repo.readListingRecords(db,scope)).records;
   const saved=await photos.importAmazonVariantBundle(scope.organizationId,scope.memberId,makeZip(2),{observed:after,commit});
   const final=(await repo.readListingRecords(db,scope)).records;
   return {rejected,afterVersions:after.map(r=>r.version),afterCount:after.flatMap(r=>r.task.demoProduct!.variantImageGroups!.flatMap(g=>g.optimizedImages)).length,saved,finalVersions:final.map(r=>r.version),rule:final.find(r=>r.task.id==="stanley")!.task.rule,images:final.flatMap(r=>r.task.demoProduct!.variantImageGroups!.flatMap(g=>g.optimizedImages)).map(x=>({source:x.source,contentAddressed:/demo-[a-f0-9]{64}$/.test(x.url)}))};
  }finally{db.close()}
 },{scope,initial});
 expect(result).toMatchObject({rejected:true,afterVersions:[1,2],afterCount:0,saved:{imported:36,skipped:0,tasks:2,colors:6},finalVersions:[2,3],rule:"concurrent edit"});
 expect(result.images).toEqual(Array.from({length:36},()=>({source:"demo-import",contentAddressed:true})));
});

test("legacy ZIP preserves edits made during extraction and rejects changes during photo preparation",async({page,context})=>{
 await context.route(origin+"/showcase-upload-tasks",route=>route.fulfill({status:200,contentType:"text/javascript",body:ts.transpileModule(rolesSource+`
 const key=(org,member)=>"shuomi:listing-upload-tasks-v1:"+org+":"+member;
 export const readShowcaseUploadTasks=(org,member)=>JSON.parse(sessionStorage.getItem(key(org,member))||"[]");
 export const persistShowcaseUploadTaskRecords=(org,member,rows)=>{const raw=JSON.stringify(rows);sessionStorage.setItem(key(org,member),raw);localStorage.setItem(key(org,member),raw)};
 export const showcaseUploadTasksEvent="legacy";
 `,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText}));
 await page.goto(origin);
 const fixture=(id:string,product:string,colors:string[])=>task(id,{productIds:[product],demoProduct:{sourceName:id,sourceDescription:"Original",sourceImages:[],optimizedName:"Draft",optimizedDescription:"Draft",optimizedImages:[],missingFields:[],agentRun:"模拟已优化",variantImageGroups:colors.map(color=>({id:color,color,skuIds:[id+"-"+color],originalImages:[],optimizedImages:[],version:1}))}});
 const initial=[fixture("crocs","SIM-AMZ-US-CROCS-10001",["black","white","navy"]),fixture("stanley","SIM-AMZ-US-STANLEY-Q40",["cream 2.0","black","rose quartz"])];

 const result=await page.evaluate(async({scope,initial})=>{
  const photoUrl="/photo-import.js";const photos=await import(photoUrl) as PhotoModule;
  const key="shuomi:listing-upload-tasks-v1:"+scope.organizationId+":"+scope.memberId;
  const write=(rows:ShowcaseUploadTask[])=>{const raw=JSON.stringify(rows);sessionStorage.setItem(key,raw);localStorage.setItem(key,raw)};
  const read=()=>JSON.parse(sessionStorage.getItem(key)!) as ShowcaseUploadTask[];
  const names=["01_product_hero.jpg","02_purchase_reasons.jpg","03_core_solution.jpg","04_product_structure.jpg","05_detail_evidence.jpg","06_usage_scenario.jpg"];
  function makeZip(seed:number){
   const files:{name:string;data:Uint8Array}[]=[];
   const images:{path:string;method:string}[]=[];
   for(const [folder,colors] of [["crocs",["black","white","navy"]],["stanley",["cream","black","rose_quartz"]]] as const)for(const color of colors)for(const name of names){
    const path=folder+"/"+color+"/"+name,data=new Uint8Array(1024);data[0]=255;data[1]=216;data[2]=seed;data[3]=files.length;
    files.push({name:path,data});images.push({path,method:"demo fixture"});
   }
   files.push({name:"manifest.json",data:new TextEncoder().encode(JSON.stringify({count:36,images}))});
   const local:Uint8Array[]=[],central:Uint8Array[]=[];let offset=0,centralSize=0;
   for(const file of files){
    const name=new TextEncoder().encode(file.name),head=new Uint8Array(30+name.length),h=new DataView(head.buffer);
    h.setUint32(0,0x04034b50,true);h.setUint32(18,file.data.length,true);h.setUint32(22,file.data.length,true);h.setUint16(26,name.length,true);head.set(name,30);
    const dir=new Uint8Array(46+name.length),d=new DataView(dir.buffer);
    d.setUint32(0,0x02014b50,true);d.setUint32(20,file.data.length,true);d.setUint32(24,file.data.length,true);d.setUint16(28,name.length,true);d.setUint32(42,offset,true);dir.set(name,46);
    local.push(head,file.data);central.push(dir);offset+=head.length+file.data.length;centralSize+=dir.length;
   }
   const end=new Uint8Array(22),e=new DataView(end.buffer);
   e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
   return new File([...local,...central,end] as BlobPart[],"synthetic.zip",{type:"application/zip"});
  }

  write(initial);
  const file=makeZip(1),readBytes=file.arrayBuffer.bind(file);
  file.arrayBuffer=async()=>{const bytes=await readBytes();write(initial.map(t=>t.id==="crocs"?{...t,rule:"changed during ZIP extraction"}:t));return bytes};
  const accepted=await photos.importAmazonVariantBundle(scope.organizationId,scope.memberId,file);
  const saved=read(),ref=saved[0].demoProduct!.variantImageGroups![0].optimizedImages[0].url;
  const prior=await photos.readVariantBundlePhoto(ref);
  const hash=crypto.subtle.digest.bind(crypto.subtle);
  let injected=false;
  crypto.subtle.digest=async(...args:Parameters<SubtleCrypto["digest"]>)=>{
   if(!injected){injected=true;write(read().map(t=>t.id==="stanley"?{...t,rule:"changed while hashing"}:t))}
   return hash(...args);
  };
  let rejected=false;
  try{await photos.importAmazonVariantBundle(scope.organizationId,scope.memberId,makeZip(2))}catch(e){rejected=String(e).includes("账本已变化")}
  finally{crypto.subtle.digest=hash}
  const final=read(),after=await photos.readVariantBundlePhoto(ref);
  return {accepted,rejected,extractionEdit:final[0].rule,hashEdit:final[1].rule,referencePreserved:final[0].demoProduct!.variantImageGroups![0].optimizedImages[0].url===ref,contentAddressed:/demo-[a-f0-9]{64}$/.test(ref),before:prior?new Uint8Array(await prior.arrayBuffer())[2]:null,after:after?new Uint8Array(await after.arrayBuffer())[2]:null};
 },{scope,initial});
 expect(result).toEqual({accepted:{imported:36,skipped:0,tasks:2,colors:6},rejected:true,extractionEdit:"changed during ZIP extraction",hashEdit:"changed while hashing",referencePreserved:true,contentAddressed:true,before:1,after:1});
});

test("hosted demo photos require all assets and an exact version, preserving reviewed images",async({page})=>{
 await page.goto(origin);
 const initial=task("SHUOMI-AMZ-AI-MULTI:hosted",{
  productIds:["SIM-AMZ-US-CROCS-10001"],
  demoProduct:{sourceName:"Crocs",sourceDescription:"Original",sourceImages:[],optimizedName:"Draft",optimizedDescription:"Draft",optimizedImages:[],missingFields:[],agentRun:"模拟已优化",
   variantImageGroups:["black","white","navy"].map(color=>({id:color,color,skuIds:[color],originalImages:["/assets/original.jpg"],version:1,optimizedImages:color==="black"?[{role:"商品识别主图" as const,url:"/assets/reviewed.jpg",version:1,source:"manual-review" as const}]:[]}))}
 });
 const result=await page.evaluate(async({scope,initial})=>{
  const url="/repository.js",photoUrl="/photo-import.js";const repo=await import(url) as Repository;const photos=await import(photoUrl) as PhotoModule;
  const db=await repo.openListingRepository();
  const originalFetch=window.fetch;
  const commit=(changes:Parameters<Repository["commitListingChanges"]>[2])=>repo.commitListingChanges(db,scope,changes);
  try{
   await repo.importLegacyListingRecords(db,scope,[[initial]]);
   const observed=(await repo.readListingRecords(db,scope)).records[0];
   window.fetch=async input=>new Response(null,{status:String(input).includes("navy/06_")?404:200,headers:{"content-type":"image/jpeg"}});
   const missing=await photos.linkHostedCrocsDemoPhotos(scope.organizationId,scope.memberId,{observed,commit});
   const afterMissing=(await repo.readListingRecords(db,scope)).records[0];
   await commit([{task:{...initial,rule:"concurrent change"},expectedVersion:1}]);
   window.fetch=async()=>new Response(null,{status:200,headers:{"content-type":"image/jpeg"}});
   let rejected=false;
   try{await photos.linkHostedCrocsDemoPhotos(scope.organizationId,scope.memberId,{observed,commit})}catch(error){rejected=String(error).includes("版本冲突")}
   const fresh=(await repo.readListingRecords(db,scope)).records[0];
   const linked=await photos.linkHostedCrocsDemoPhotos(scope.organizationId,scope.memberId,{observed:fresh,commit});
   const final=(await repo.readListingRecords(db,scope)).records[0];
   const images=final.task.demoProduct!.variantImageGroups!.flatMap(g=>g.optimizedImages);
   return {missing,afterMissingVersion:afterMissing.version,rejected,linked,version:final.version,rule:final.task.rule,manual:images.filter(x=>x.source==="manual-review").map(x=>x.url),demo:images.filter(x=>x.source==="demo-import").length};
  }finally{window.fetch=originalFetch;db.close()}
 },{scope,initial});
 expect(result).toEqual({missing:0,afterMissingVersion:1,rejected:true,linked:17,version:3,rule:"concurrent change",manual:["/assets/reviewed.jpg"],demo:17});
});

test("explicit cutover fences upgraded tabs, preserves both sources and resumes without reimport",async({page,context})=>{
 await page.goto(origin);
 const initial=await page.evaluate(async({scope,a,b})=>{
  const controllerUrl="/listing-cutover-controller",guardUrl="/listing-cutover-guard";
  const controller=await import(controllerUrl) as Cutover,guard=await import(guardUrl) as Guard;
  const key="shuomi:listing-upload-tasks-v1:"+scope.organizationId+":"+scope.memberId;
  const sessionRaw=JSON.stringify([a]),durableRaw=JSON.stringify([b]);
  sessionStorage.setItem(key,sessionRaw);localStorage.setItem(key,durableRaw);
  let refused=false;
  try{await controller.openCutoverListingSession(scope,{legacyTabsClosed:false})}catch{refused=true}
  const unfenced=localStorage.getItem(guard.listingCutoverKey(scope))===null;
  const session=await controller.openCutoverListingSession(scope,{legacyTabsClosed:true});
  try{
   const data=session.getSnapshot();
   if(data.status!=="ready")throw Error("not ready");
   let blocked=false;try{guard.assertLegacyListingAccess(scope)}catch{blocked=true}
   guard.assertLegacyListingAccess({...scope,memberId:"another"});
   await session.commit([{task:{...a,id:"new",productIds:["new"]},expectedVersion:null}]);
   return {refused,unfenced,blocked,ids:data.data.records.map(row=>row.task.id),unchanged:sessionStorage.getItem(key)===sessionRaw&&localStorage.getItem(key)===durableRaw};
  }finally{session.dispose()}
 },{scope,a:task("A"),b:task("B")});
 expect(initial).toEqual({refused:true,unfenced:true,blocked:true,ids:["A","B"],unchanged:true});
 const second=await context.newPage();await second.goto(origin);
 const resumed=await second.evaluate(async scope=>{
  const url="/listing-cutover-controller",guardUrl="/listing-cutover-guard";
  const controller=await import(url) as Cutover,guard=await import(guardUrl) as Guard;
  let blocked=false;try{guard.assertLegacyListingAccess(scope)}catch{blocked=true}
  const session=await controller.openCutoverListingSession(scope,{legacyTabsClosed:false});
  try{const state=session.getSnapshot();return {blocked,ids:state.status==="ready"?state.data.records.map(row=>row.task.id):[]}}finally{session.dispose()}
 },scope);
 expect(resumed).toEqual({blocked:true,ids:["A","B","new"]});
});
test("failed cutover leaves malformed legacy evidence untouched and prevents silent replacement",async({page})=>{
 await page.goto(origin);
 const result=await page.evaluate(async scope=>{
  const url="/listing-cutover-controller",guardUrl="/listing-cutover-guard";
  const controller=await import(url) as Cutover,guard=await import(guardUrl) as Guard;
  const key="shuomi:listing-upload-tasks-v1:"+scope.organizationId+":"+scope.memberId;
  sessionStorage.setItem(key,"{broken");
  let failed=false;try{await controller.openCutoverListingSession(scope,{legacyTabsClosed:true})}catch{failed=true}
  const preserved=sessionStorage.getItem(key)==="{broken";
  let blocked=false;try{guard.assertLegacyListingAccess(scope)}catch{blocked=true}
  sessionStorage.setItem(key,"[]");
  let retryRejected=false;try{await controller.openCutoverListingSession(scope,{legacyTabsClosed:true})}catch{retryRejected=true}
  return {failed,preserved,blocked,retryRejected};
 },scope);
 expect(result).toEqual({failed:true,preserved:true,blocked:true,retryRejected:true});
 expect(await read(page)).toEqual({migrated:false,records:[],conflicts:[]});
});
