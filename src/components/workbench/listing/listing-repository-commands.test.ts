// @vitest-environment jsdom
import {describe,expect,it,vi} from "vitest";
import {prepareListingEdit,executeListingEdit,prepareListingDemoBatch,executeListingDemoBatch,prepareListingDemoReceipt,prepareListingDemoInitialization,executeListingDemoInitialization,prepareApparelDemoInitialization,executeApparelDemoInitialization} from "./listing-repository-commands";
import type {ListingRecord} from "./listing-transaction-repository";
import type {ShowcaseUploadTask} from "./showcase-upload-tasks";

vi.mock("../showcase-apparel-sales-demo",async importOriginal=>({...await importOriginal<typeof import("../showcase-apparel-sales-demo")>(),apparelDemoEntries:(org:string,member:string)=>org==="SM-ENT-000001"&&member==="admin"?[{taskId:"SIM-LIST-APPAREL-test",receiptId:"SIM-RECEIPT-test",platformProductId:"SIM-PRODUCT-test",product:{id:"test"},store:{id:"SIM-ADMIN-01",name:"Demo store",region:"美国站",type:"全托管"},plan:{price:"US$19.99"}}]:[]}));

const scope={organizationId:"org",memberId:"member"};
const task:ShowcaseUploadTask={
 id:"task",...scope,source:"采集批次",batchId:"batch",batchName:"batch",productIds:["SKU-1"],productCount:1,missingCount:0,
 storeId:"store",storeName:"store",platform:"SHEIN",region:"US",storeType:"全托管",rule:"demo",
 agentId:null,agentName:null,templateId:null,mode:"平台草稿",status:"待审核",createdAt:"2026-12-11T00:00:00Z",demo:true,
 demoProduct:{sourceName:"Original",sourceDescription:"Original description",sourceImages:["/assets/original.png"],optimizedName:"Draft",optimizedDescription:"Draft description",optimizedImages:[],missingFields:[],agentRun:"模拟已优化"}
};
const observed:ListingRecord={key:["org","member","task"],version:7,task};

describe("versioned listing commands",()=>{
 it("combines text and approval in a single change without mutating original evidence",()=>{
  const change=prepareListingEdit(scope,observed,[{kind:"text",updates:{title:"Reviewed title"}},{kind:"approve"}]);
  expect(change.expectedVersion).toBe(7);
  expect(change.task).toMatchObject({status:"待平台提交",textEdits:{title:"Reviewed title"},demoProduct:{sourceName:"Original",sourceImages:["/assets/original.png"]}});
  expect(observed.task.status).toBe("待审核");
  expect(observed.task.textEdits).toBeUndefined();
 });
 it("does not commit any edit if a later business validation fails",async()=>{
  const commit=vi.fn(async()=>[] as ListingRecord[]);
  const invalid={...observed,task:{...task,missingCount:1,demoProduct:{...task.demoProduct!,missingFields:["title"]}}};
  await expect(executeListingEdit({commit},scope,invalid,[{kind:"text",updates:{title:"Edited"}},{kind:"approve"}])).rejects.toThrow();
  expect(commit).not.toHaveBeenCalled();
 });
 it("uses the captured version and propagates an explicit repository conflict",async()=>{
  const commit=vi.fn(async()=>{throw Error("版本冲突")});
  await expect(executeListingEdit({commit},scope,observed,[{kind:"text",updates:{title:"Edited"}}])).rejects.toThrow("版本冲突");
  expect(commit).toHaveBeenCalledWith([expect.objectContaining({expectedVersion:7})]);
 });
 it("refuses other scopes and project-owned handoffs",()=>{
  expect(()=>prepareListingEdit({...scope,memberId:"other"},observed,[{kind:"approve"}])).toThrow();
  const projectTask:ShowcaseUploadTask={...task,projectHandoff:{projectId:"project",imageTaskId:"image",sourceVersion:"original",titleApproval:{batchId:task.batchId,productId:task.productIds[0],taskId:"title",sourceVersion:"original",value:"Approved",acceptedAt:task.createdAt},skuImages:[],sourcePrice:"$12"}};
  expect(()=>prepareListingEdit(scope,{...observed,task:projectTask},[{kind:"approve"}])).toThrow("原项目");
 });
});

describe("approved workbench demo submission",()=>{
 const admin={organizationId:"SM-ENT-000001",memberId:"admin"};
 const approvedTask:ShowcaseUploadTask={...task,...admin,id:"WB13-LIST-test",status:"待平台提交",demoProduct:{...task.demoProduct!,reviewedAt:"2026-12-11T00:00:00Z"}};
 const record:ListingRecord={key:[admin.organizationId,admin.memberId,approvedTask.id],version:3,task:approvedTask};
 it("keeps the original review and produces only a simulated receipt",()=>{
  const change=prepareListingEdit(admin,record,[{kind:"submit-workbench-demo"}]);
  expect(change.expectedVersion).toBe(3);
  expect(change.task).toMatchObject({status:"模拟已提交",demoSubmission:{reviewedAt:approvedTask.demoProduct!.reviewedAt,externalReceiptId:null,listingStatus:"未上架",simulatedReceiptId:"SIM-RECEIPT-"+approvedTask.id}});
  expect(record.task.status).toBe("待平台提交");
 });
 it("rejects unapproved, already submitted, incomplete and ordinary tasks",()=>{
  for(const invalid of [{...approvedTask,status:"待审核" as const},{...approvedTask,status:"模拟已提交" as const},{...approvedTask,missingCount:2},{...approvedTask,textEdits:{categoryRulePending:true}},{...approvedTask,id:"ordinary"}]){
   expect(()=>prepareListingEdit(admin,{...record,key:[admin.organizationId,admin.memberId,invalid.id],task:invalid},[{kind:"submit-workbench-demo"}])).toThrow();
  }
 });
});

describe("versioned preconfigured listing batches",()=>{
 const args={
  organizationId:"SM-ENT-000001",memberId:"admin",batchId:"SIM-AMAZON-US-5-20261124",batchName:"Amazon demo",
  storeId:"SIM-ADMIN-01",storeName:"管理员演示店铺01",region:"美国站",storeType:"全托管",rule:"demo",agentName:"商品优化智能体",templateId:"template",
  products:["B00TTD9BRC","B07WRKXQ8W","B00008GKD3","B0CFPJYX7P","B00NTCHCU2"].map(sku=>({id:"SIM-AMZ-US-"+sku,sku,name:sku}))
 };
 const admin={organizationId:args.organizationId,memberId:args.memberId};
 const command={kind:"five" as const,args};
 const empty={records:[],conflicts:[]};
 it("creates exactly five records atomically without touching unrelated tasks",async()=>{
  const unrelated={...task,...admin,id:"unrelated"};
  const observed={records:[{key:[admin.organizationId,admin.memberId,unrelated.id] as ListingRecord["key"],version:9,task:unrelated}],conflicts:[]};
  const prepared=prepareListingDemoBatch(admin,observed,command);
  expect(prepared.changes).toHaveLength(5);
  expect(prepared.changes.every(change=>change.expectedVersion===null)).toBe(true);
  expect(prepared.changes.some(change=>change.task.id==="unrelated")).toBe(false);
  expect(prepared.result).toMatchObject({created:5,missing:3,review:2});
  const commit=vi.fn(async()=>[] as ListingRecord[]);
  await executeListingDemoBatch({commit},admin,observed,command);
  expect(commit).toHaveBeenCalledTimes(1);
  expect(commit.mock.calls).toHaveLength(1);
 });
 it("rejects partial fixture installation and preserves existing complete batch",()=>{
  const plan=prepareListingDemoBatch(admin,empty,command);
  const records=plan.changes.map(({task})=>({key:[admin.organizationId,admin.memberId,task.id] as ListingRecord["key"],task,version:1}));
  expect(()=>prepareListingDemoBatch(admin,{records:records.slice(0,1),conflicts:[]},command)).toThrow();
  const again=prepareListingDemoBatch(admin,{records,conflicts:[]},command);
  expect(again.result).toMatchObject({created:0,alreadyInstalled:true});
  expect(again.changes.every(change=>change.expectedVersion===1)).toBe(true);
 });
 it("binds an approved fixture receipt to its exact task and version",()=>{
  const plan=prepareListingDemoBatch(admin,empty,command);
  const records=plan.changes.map(({task})=>({key:[admin.organizationId,admin.memberId,task.id] as ListingRecord["key"],task,version:4}));
  const receipt=prepareListingDemoReceipt(admin,{records,conflicts:[]},{kind:"lodge",storeId:args.storeId});
  expect(receipt).toMatchObject({expectedVersion:4,task:{status:"模拟已提交",demoSubmission:{externalReceiptId:null}}});
  expect(receipt?.task.id.endsWith(":B00008GKD3")).toBe(true);
  expect(records.every(record=>record.task.status!=="模拟已提交")).toBe(true);
  expect(prepareListingDemoReceipt(admin,{records,conflicts:[]},{kind:"lodge",storeId:"other"})).toBeUndefined();
 });
 const completeArgs={...args,products:[...args.products,...["AMZ-US-CROCS-10001","AMZ-US-STANLEY-QUENCHER40"].map(sku=>({id:"SIM-"+sku,sku,name:sku,images:["/assets/photo.png"],variantDetails:[{sku:sku+"-a",label:"A",color:"Black",size:"S",image:"/assets/a.png"},{sku:sku+"-b",label:"B",color:"Black",size:"M",image:"/assets/b.png"}]}))]};
 it("installs all seven tasks and both simulated receipts with one commit",async()=>{
  const commit=vi.fn(async(_changes:readonly import("./listing-transaction-repository").ListingChange[])=>[] as ListingRecord[]);
  const outcome=await executeListingDemoInitialization({commit},admin,empty,completeArgs);
  expect(outcome).toMatchObject({result:{created:5},extra:{created:2},lodgeSimulated:true,kindleSimulated:true});
  expect(commit).toHaveBeenCalledTimes(1);
  const changes=commit.mock.calls[0][0];
  expect(changes).toHaveLength(7);
  expect(changes.every(change=>change.expectedVersion===null)).toBe(true);
  expect(changes.filter(change=>change.task.status==="模拟已提交")).toHaveLength(2);
  expect(changes.filter(change=>change.task.status==="模拟已提交").every(change=>change.task.demoSubmission?.externalReceiptId===null)).toBe(true);
  const installed={records:changes.map(({task})=>({key:[admin.organizationId,admin.memberId,task.id] as ListingRecord["key"],task,version:1})),conflicts:[]};
  expect(prepareListingDemoInitialization(admin,installed,completeArgs).changes).toEqual([]);
 });
 it("does not partially commit if the multi-variant plan fails or the commit is rejected",async()=>{
  const commit=vi.fn(async()=>{throw Error("版本冲突")});
  await expect(executeListingDemoInitialization({commit},admin,empty,args)).rejects.toThrow();
  expect(commit).not.toHaveBeenCalled();
  await expect(executeListingDemoInitialization({commit},admin,empty,completeArgs)).rejects.toThrow("版本冲突");
  expect(commit).toHaveBeenCalledTimes(1);
 });
 it("blocks duplicate multi-variant inputs and unresolved historical conflicts",()=>{
  const sku="AMZ-US-CROCS-10001";
  const product={id:"product",sku,name:"Product",images:["/assets/photo.png"],variantDetails:[{sku:"a",label:"A",color:"A",size:"S",image:"/assets/a.png"},{sku:"b",label:"B",color:"B",size:"M",image:"/assets/b.png"}]};
  expect(()=>prepareListingDemoBatch(admin,empty,{kind:"multi",args:{...args,products:[product,product]}})).toThrow();
  const conflictTask=prepareListingDemoBatch(admin,empty,command).changes[0].task;
  expect(()=>prepareListingDemoBatch(admin,{records:[],conflicts:[{key:[admin.organizationId,admin.memberId,conflictTask.id],candidates:[conflictTask]}]},command)).toThrow("历史刊登冲突");
 });
});

describe("explicit apparel listing seed",()=>{
 const admin={organizationId:"SM-ENT-000001",memberId:"admin"};
 const empty={records:[],conflicts:[]};
 it("commits only absent rows and never touches legacy storage",async()=>{
  const key="shuomi:listing-upload-tasks-v1:"+admin.organizationId+":"+admin.memberId;
  sessionStorage.setItem(key,"legacy-session");
  localStorage.setItem(key,"legacy-durable");
  try{
   const changes=prepareApparelDemoInitialization(admin,empty);
   expect(changes).toHaveLength(1);
   expect(changes[0]).toMatchObject({expectedVersion:null,task:{id:"SIM-LIST-APPAREL-test",status:"模拟已提交",demoSubmission:{externalReceiptId:null,listingStatus:"已上架"}}});
   const commit=vi.fn(async(_changes:readonly import("./listing-transaction-repository").ListingChange[])=>[] as ListingRecord[]);
   expect(await executeApparelDemoInitialization({commit},admin,empty)).toBe(1);
   expect(commit).toHaveBeenCalledWith(changes);
   const original={...changes[0].task,demoSubmission:{...changes[0].task.demoSubmission!,listingStatus:"已下架" as const}};
   const record:ListingRecord={key:[admin.organizationId,admin.memberId,original.id],task:original,version:8};
   expect(await executeApparelDemoInitialization({commit},admin,{records:[record],conflicts:[]})).toBe(0);
   expect(commit).toHaveBeenCalledTimes(1);
   expect(original.demoSubmission.listingStatus).toBe("已下架");
   expect(sessionStorage.getItem(key)).toBe("legacy-session");
   expect(localStorage.getItem(key)).toBe("legacy-durable");
  }finally{sessionStorage.removeItem(key);localStorage.removeItem(key)}
 });
 it("refuses unresolved conflicts and unrelated scopes",()=>{
  const task=prepareApparelDemoInitialization(admin,empty)[0].task;
  expect(()=>prepareApparelDemoInitialization(admin,{records:[],conflicts:[{key:[admin.organizationId,admin.memberId,task.id],candidates:[task]}]})).toThrow("历史刊登冲突");
  expect(prepareApparelDemoInitialization({...admin,memberId:"other"},empty)).toEqual([]);
 });
});
