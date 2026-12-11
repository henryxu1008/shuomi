import {beforeEach,expect,it,vi} from "vitest";
import {addShowcaseUploadTask,persistShowcaseUploadTaskRecords,readShowcaseUploadTasks,showcaseUploadBatchKey,showcaseUploadBatchLabel,showcaseUploadBatchPreferenceKey,type ShowcaseUploadTask} from "./showcase-upload-tasks";
const sample=(overrides:Partial<ShowcaseUploadTask>={}):ShowcaseUploadTask=>({
 id:"TASK-01",organizationId:"org-one",memberId:"user-one",source:"自有商品库",
 batchId:"batch-5",batchName:"自有商品测试批次",sourceVersionId:"original",
 productIds:["sku-1","sku-2"],productCount:2,missingCount:2,storeId:"store-a",
 storeName:"测试店铺",platform:"SHEIN",region:"US",storeType:"全托店",rule:"测试规则",
 agentId:null,agentName:null,templateId:null,mode:"平台草稿",status:"待补全",
 createdAt:"2026-11-24T00:00:00Z",demo:true,...overrides
});
beforeEach(()=>{sessionStorage.clear();localStorage.clear()});

it("retains the same source batch and version across missing/review/uploaded stages",()=>{
 const first=sample(),second=sample({id:"TASK-02",status:"待审核",productIds:["sku-3","sku-4","sku-5"],productCount:3,missingCount:0});
 expect(addShowcaseUploadTask(first)).toBe(true);
 expect(addShowcaseUploadTask(second)).toBe(true);
 const ledger=readShowcaseUploadTasks("org-one","user-one");
 expect(ledger).toHaveLength(2);
 expect(new Set(ledger.map(showcaseUploadBatchKey)).size).toBe(1);
 expect(ledger.filter(task=>task.status==="待补全").flatMap(task=>task.productIds)).toHaveLength(2);
 expect(ledger.filter(task=>task.status==="待审核").flatMap(task=>task.productIds)).toHaveLength(3);
 expect(showcaseUploadBatchLabel(first)).toContain("自有商品测试批次");
 expect(showcaseUploadBatchPreferenceKey("org-one","user-one")).not.toBe(showcaseUploadBatchPreferenceKey("org-one","user-two"));
});

it("separates identically named batches by source, exact ID and selected version",()=>{
 const base=sample();
 expect(showcaseUploadBatchKey(base)).not.toBe(showcaseUploadBatchKey(sample({batchId:"other-id"})));
 expect(showcaseUploadBatchKey(base)).not.toBe(showcaseUploadBatchKey(sample({source:"采集批次"})));
 expect(showcaseUploadBatchKey(base)).not.toBe(showcaseUploadBatchKey(sample({sourceVersionId:"opt-v2"})));
 expect(readShowcaseUploadTasks("org-two","user-one")).toEqual([]);
 expect(readShowcaseUploadTasks("org-one","user-two")).toEqual([]);
});

it("recovers the last valid durable ledger when the session snapshot is corrupt",()=>{
 const first=sample();
 expect(addShowcaseUploadTask(first)).toBe(true);
 const key="shuomi:listing-upload-tasks-v1:org-one:user-one";
 sessionStorage.setItem(key,"{broken");
 expect(readShowcaseUploadTasks("org-one","user-one")).toEqual([first]);
 expect(JSON.parse(sessionStorage.getItem(key)!)).toEqual([first]);
});

it("keeps session records readable if durable storage cannot be accessed",()=>{
 const first=sample();
 expect(addShowcaseUploadTask(first)).toBe(true);
 const get=Storage.prototype.getItem;
 const spy=vi.spyOn(Storage.prototype,"getItem").mockImplementation(function(this:Storage,key:string){
  if(this===localStorage)throw new Error("durable storage unavailable");
  return get.call(this,key);
 });
 try{expect(readShowcaseUploadTasks("org-one","user-one")).toEqual([first])}
 finally{spy.mockRestore()}
});

it("recovers durable data after closing a tab without exposing another member's records",()=>{
 const first=sample();
 expect(addShowcaseUploadTask(first)).toBe(true);
 sessionStorage.clear();
 expect(readShowcaseUploadTasks("org-one","user-two")).toEqual([]);
 expect(readShowcaseUploadTasks("org-one","user-one")).toEqual([first]);
});

it("refreshes a clean stale tab from the latest durable records before adding a task",()=>{
 const first=sample(),second=sample({id:"TASK-02"}),third=sample({id:"TASK-03"});
 expect(addShowcaseUploadTask(first)).toBe(true);
 const key="shuomi:listing-upload-tasks-v1:org-one:user-one";
 // A different tab has committed another task; this tab's session is unchanged.
 localStorage.setItem(key,JSON.stringify([second,first]));
 expect(readShowcaseUploadTasks("org-one","user-one")).toEqual([second,first]);
 expect(addShowcaseUploadTask(third)).toBe(true);
 expect(JSON.parse(localStorage.getItem(key)!)).toEqual([third,second,first]);
});

it("rejects a write based on an earlier durable observation",()=>{
 const first=sample(),second=sample({id:"TASK-02"});
 expect(addShowcaseUploadTask(first)).toBe(true);
 const key="shuomi:listing-upload-tasks-v1:org-one:user-one";
 const before=readShowcaseUploadTasks("org-one","user-one");
 localStorage.setItem(key,JSON.stringify([second,first]));
 expect(()=>persistShowcaseUploadTaskRecords("org-one","user-one",before.map(t=>({...t,status:"待审核"})))).toThrow(/其他页面更新/);
 expect(JSON.parse(localStorage.getItem(key)!)).toEqual([second,first]);
 expect(readShowcaseUploadTasks("org-one","user-one")).toEqual([second,first]);
});

it("does not overwrite divergent session and durable edits",()=>{
 const first=sample(),sessionEdit=sample({status:"待审核"}),durableEdit=sample({status:"待平台提交"});
 expect(addShowcaseUploadTask(first)).toBe(true);
 const key="shuomi:listing-upload-tasks-v1:org-one:user-one";
 sessionStorage.setItem(key,JSON.stringify([sessionEdit]));
 localStorage.setItem(key,JSON.stringify([durableEdit]));
 expect(readShowcaseUploadTasks("org-one","user-one")).toEqual([sessionEdit]);
 expect(addShowcaseUploadTask(sample({id:"TASK-02"}))).toBe(false);
 expect(JSON.parse(sessionStorage.getItem(key)!)).toEqual([sessionEdit]);
 expect(JSON.parse(localStorage.getItem(key)!)).toEqual([durableEdit]);
});

it("preserves legacy session-only changes when the durable copy is unchanged",()=>{
 const first=sample(),edited=sample({status:"待审核"});
 expect(addShowcaseUploadTask(first)).toBe(true);
 const key="shuomi:listing-upload-tasks-v1:org-one:user-one";
 sessionStorage.setItem(key,JSON.stringify([edited]));
 const observed=readShowcaseUploadTasks("org-one","user-one");
 expect(observed).toEqual([edited]);
 persistShowcaseUploadTaskRecords("org-one","user-one",observed);
 expect(JSON.parse(localStorage.getItem(key)!)).toEqual([edited]);
});

it("reports durable quota failure without changing the session ledger",()=>{
 const first=sample();
 expect(addShowcaseUploadTask(first)).toBe(true);
 const key="shuomi:listing-upload-tasks-v1:org-one:user-one";
 const write=Storage.prototype.setItem;
 const spy=vi.spyOn(Storage.prototype,"setItem").mockImplementation(function(this:Storage,k:string,v:string){
  if(this===localStorage)throw new Error("quota exhausted");
  write.call(this,k,v);
 });
 try{
  expect(addShowcaseUploadTask(sample({id:"TASK-02"}))).toBe(false);
  expect(JSON.parse(sessionStorage.getItem(key)!)).toEqual([first]);
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual([first]);
 }finally{spy.mockRestore()}
});

it("recovers a successful durable commit after a legacy session cache quota failure",()=>{
 const first=sample(),edited=sample({status:"待审核"}),next=sample({status:"待平台提交"});
 expect(addShowcaseUploadTask(first)).toBe(true);
 const key="shuomi:listing-upload-tasks-v1:org-one:user-one";
 sessionStorage.setItem(key,JSON.stringify([edited]));
 expect(readShowcaseUploadTasks("org-one","user-one")).toEqual([edited]);
 const write=Storage.prototype.setItem;
 const spy=vi.spyOn(Storage.prototype,"setItem").mockImplementation(function(this:Storage,k:string,v:string){
  if(this===sessionStorage)throw Error("session quota exhausted");
  write.call(this,k,v);
 });
 try{
  persistShowcaseUploadTaskRecords("org-one","user-one",[next]);
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual([next]);
  expect(JSON.parse(sessionStorage.getItem(key)!)).toEqual([edited]);
  expect(readShowcaseUploadTasks("org-one","user-one")).toEqual([next]);
 }finally{spy.mockRestore()}
 expect(readShowcaseUploadTasks("org-one","user-one")).toEqual([next]);
 expect(JSON.parse(sessionStorage.getItem(key)!)).toEqual([next]);
 expect(addShowcaseUploadTask(sample({id:"TASK-02"}))).toBe(true);
});

it("recovers a cache whose sync marker alone failed to save",()=>{
 const first=sample(),next=sample({status:"待审核"});
 expect(addShowcaseUploadTask(first)).toBe(true);
 const key="shuomi:listing-upload-tasks-v1:org-one:user-one";
 readShowcaseUploadTasks("org-one","user-one");
 const write=Storage.prototype.setItem;
 const spy=vi.spyOn(Storage.prototype,"setItem").mockImplementation(function(this:Storage,k:string,v:string){
  if(this===sessionStorage&&k===key+":last-synced")throw Error("marker quota exhausted");
  write.call(this,k,v);
 });
 try{persistShowcaseUploadTaskRecords("org-one","user-one",[next])}finally{spy.mockRestore()}
 expect(readShowcaseUploadTasks("org-one","user-one")).toEqual([next]);
 expect(sessionStorage.getItem(key+":last-synced")).toBe(localStorage.getItem(key));
});

it("retains cache recovery evidence across a temporary durable read failure",()=>{
 const first=sample(),edited=sample({status:"待审核"}),next=sample({status:"待平台提交"});
 expect(addShowcaseUploadTask(first)).toBe(true);
 const key="shuomi:listing-upload-tasks-v1:org-one:user-one";
 sessionStorage.setItem(key,JSON.stringify([edited]));
 expect(readShowcaseUploadTasks("org-one","user-one")).toEqual([edited]);
 const write=Storage.prototype.setItem;
 const writeSpy=vi.spyOn(Storage.prototype,"setItem").mockImplementation(function(this:Storage,k:string,v:string){
  if(this===sessionStorage)throw Error("session quota exhausted");
  write.call(this,k,v);
 });
 try{persistShowcaseUploadTaskRecords("org-one","user-one",[next])}finally{writeSpy.mockRestore()}
 const get=Storage.prototype.getItem;
 const readSpy=vi.spyOn(Storage.prototype,"getItem").mockImplementation(function(this:Storage,k:string){
  if(this===localStorage)throw Error("temporary durable read failure");
  return get.call(this,k);
 });
 try{expect(readShowcaseUploadTasks("org-one","user-one")).toEqual([edited])}
 finally{readSpy.mockRestore()}
 expect(readShowcaseUploadTasks("org-one","user-one")).toEqual([next]);
 expect(addShowcaseUploadTask(sample({id:"TASK-02"}))).toBe(true);
 expect(JSON.parse(localStorage.getItem(key)!)).toEqual([sample({id:"TASK-02"}),next]);
});

it("recovers a committed legacy edit after reloading the ledger module",async()=>{
 const first=sample(),edited=sample({status:"待审核"}),next=sample({status:"待平台提交"});
 expect(addShowcaseUploadTask(first)).toBe(true);
 const key="shuomi:listing-upload-tasks-v1:org-one:user-one";
 sessionStorage.setItem(key,JSON.stringify([edited]));
 expect(readShowcaseUploadTasks("org-one","user-one")).toEqual([edited]);
 const write=Storage.prototype.setItem;
 const spy=vi.spyOn(Storage.prototype,"setItem").mockImplementation(function(this:Storage,k:string,v:string){
  if(this===sessionStorage)throw Error("session quota exhausted");
  write.call(this,k,v);
 });
 try{persistShowcaseUploadTaskRecords("org-one","user-one",[next])}finally{spy.mockRestore()}
 expect(JSON.parse(sessionStorage.getItem(key)!)).toEqual([edited]);
 vi.resetModules();
 const reloaded=await import("./showcase-upload-tasks");
 expect(reloaded.readShowcaseUploadTasks("org-one","user-one")).toEqual([next]);
 expect(reloaded.addShowcaseUploadTask(sample({id:"TASK-02"}))).toBe(true);
 expect(JSON.parse(localStorage.getItem(key)!)).toEqual([sample({id:"TASK-02"}),next]);
});

it("does not use a recovery receipt to discard a subsequent independent session edit",async()=>{
 const first=sample(),edited=sample({status:"待审核"}),next=sample({status:"待平台提交"}),independent=sample({status:"待审核",rule:"独立修改"});
 expect(addShowcaseUploadTask(first)).toBe(true);
 const key="shuomi:listing-upload-tasks-v1:org-one:user-one";
 sessionStorage.setItem(key,JSON.stringify([edited]));
 readShowcaseUploadTasks("org-one","user-one");
 const write=Storage.prototype.setItem;
 const spy=vi.spyOn(Storage.prototype,"setItem").mockImplementation(function(this:Storage,k:string,v:string){
  if(this===sessionStorage)throw Error("session quota exhausted");
  write.call(this,k,v);
 });
 try{persistShowcaseUploadTaskRecords("org-one","user-one",[next])}finally{spy.mockRestore()}
 sessionStorage.setItem(key,JSON.stringify([independent]));
 vi.resetModules();
 const reloaded=await import("./showcase-upload-tasks");
 expect(reloaded.readShowcaseUploadTasks("org-one","user-one")).toEqual([independent]);
 expect(reloaded.addShowcaseUploadTask(sample({id:"TASK-02"}))).toBe(false);
 expect(JSON.parse(localStorage.getItem(key)!)).toEqual([next]);
});
