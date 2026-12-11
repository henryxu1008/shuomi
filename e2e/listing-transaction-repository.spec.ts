import {test,expect,type Page} from "@playwright/test";
import {readFileSync} from "node:fs";
import ts from "typescript";
import type {ShowcaseUploadTask} from "../src/components/workbench/listing/showcase-upload-tasks";

const source=readFileSync("src/components/workbench/listing/listing-transaction-repository.ts","utf8");
const moduleCode=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const legacyCode=ts.transpileModule(readFileSync("src/components/workbench/listing/listing-legacy-upgrade.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const sessionCode=ts.transpileModule(readFileSync("src/components/workbench/listing/listing-repository-session.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
type RepositorySession=typeof import("../src/components/workbench/listing/listing-repository-session");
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
  const isSession=url.endsWith("/repository-session.js");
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
