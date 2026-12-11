import {beforeEach,describe,expect,it,vi} from "vitest";
import {readStoreProductSnapshot,saveVerifiedStoreProductSnapshot,saveSimulatedStorePriceStock,projectStoreListingStatus,prepareRepositoryStoreDelisting,saveSimulatedMerchantDelisting,type StoreProductSnapshot} from "./store-product-snapshot-demo";
import {deriveLiveRisks} from "../cockpit/showcase-live-risks";
import type {DemoStoreBinding} from "../store-binding-demo";
import type {ShowcaseUploadTask} from "../listing/showcase-upload-tasks";

vi.mock("../listing/showcase-upload-tasks",()=>({
 readShowcaseUploadTasks:()=>[],persistShowcaseUploadTaskRecords:()=>{},showcaseUploadTasksEvent:"shuomi:listing-upload-tasks-updated"
}));
vi.mock("../showcase-apparel-sales-demo",()=>({apparelDemoEntries:()=>[],apparelDemoTime:"2026-11-27T08:00:00Z"}));
vi.mock("../listing/showcase-listing-ai-images",()=>({listingDemoArtSet:()=>[]}));

const fixture=():StoreProductSnapshot=>({
 organizationId:"org-1",storeId:"store-1",platformStoreId:"SIM-SHEIN-01",
 syncedAt:"2026-11-27T08:00:00Z",simulated:true,
 rows:[
  {platformProductId:"p-1",sku:"navy-m",name:"Navy Classic Clogs",platformStatus:"模拟已上架",price:"£29.99",stock:3,origin:"merchant"},
  {platformProductId:"p-2",sku:"hoodie-xl",name:"卫衣",platformStatus:"模拟已上架",price:"£29.99",stock:1800,origin:"shuomi"}
 ]
});
beforeEach(()=>localStorage.clear());
describe("simulated store product price and inventory",()=>{
 it("persists one SKU without changing its store sync timestamp or unrelated rows",()=>{
  const initial=fixture();
  saveVerifiedStoreProductSnapshot(initial);
  const next=saveSimulatedStorePriceStock(initial,"p-1","navy-m","£32.50",8);
  expect(next.syncedAt).toBe(initial.syncedAt);
  expect(next.rows[0]).toMatchObject({price:"£32.50",stock:8});
  expect(next.rows[1]).toEqual(initial.rows[1]);
  expect(next.rows[0].demoEditedAt).toBeTruthy();
  expect(readStoreProductSnapshot("org-1","store-1","SIM-SHEIN-01")?.rows[0]).toMatchObject({price:"£32.50",stock:8});
 });
 it("rejects a different currency, negative stock and a missing SKU",()=>{
  const initial=fixture();
  saveVerifiedStoreProductSnapshot(initial);
  expect(()=>saveSimulatedStorePriceStock(initial,"p-1","navy-m","US$1.00",4)).toThrow(/币种/);
  expect(()=>saveSimulatedStorePriceStock(initial,"p-1","navy-m","£1.00",-1)).toThrow(/库存/);
  expect(()=>saveSimulatedStorePriceStock(initial,"p-1","wrong","£1.00",2)).toThrow(/SKU/);
  expect(readStoreProductSnapshot("org-1","store-1","SIM-SHEIN-01")?.rows[0].price).toBe("£29.99");
 });
 it("never changes a verified non-demo platform snapshot",()=>{
  const initial=fixture();const verified:StoreProductSnapshot={...initial,simulated:undefined};
  saveVerifiedStoreProductSnapshot(verified);
  expect(()=>saveSimulatedStorePriceStock(verified,"p-1","navy-m","£35.00",4)).toThrow(/真实平台/);
 });
});

describe("repository-derived simulated listing state",()=>{
 const snapshot=():StoreProductSnapshot=>{
  const data=fixture();
  return {...data,rows:[data.rows[0],{...data.rows[1],demoUploadTaskId:"listing-1",demoReceiptId:"receipt-1"}]};
 };
 const task:ShowcaseUploadTask={
  id:"listing-1",organizationId:"org-1",memberId:"admin",source:"采集批次",batchId:"batch",batchName:"Batch",productIds:["p"],productCount:1,missingCount:0,
  storeId:"store-1",storeName:"Store",platform:"SHEIN",region:"US",storeType:"全托管",rule:"demo",agentId:null,agentName:null,templateId:null,mode:"平台草稿",status:"模拟已提交",createdAt:"2026-11-27T08:00:00Z",demo:true,
  demoSubmission:{reviewedAt:"2026-11-27T08:00:00Z",submittedAt:"2026-11-27T08:00:00Z",platform:"SHEIN",site:"US",storeId:"store-1",storeName:"Store",result:"模拟提交成功",externalReceiptId:null,listingStatus:"已下架",simulatedPlatformProductId:"p-2",simulatedReceiptId:"receipt-1"}
 };
 it("projects exact receipt status while preserving inventory, merchant rows and the stored snapshot",()=>{
  const initial=snapshot();
  saveVerifiedStoreProductSnapshot(initial);
  const next=projectStoreListingStatus(initial,[task]);
  expect(next.rows[0]).toEqual(initial.rows[0]);
  expect(next.rows[1]).toEqual({...initial.rows[1],platformStatus:"模拟已下架"});
  expect(next.syncedAt).toBe(initial.syncedAt);
  expect(readStoreProductSnapshot("org-1","store-1","SIM-SHEIN-01")).toEqual(initial);
 });
 it("fails closed for absent, conflicting or mismatched receipts without touching merchant rows",()=>{
  const initial=snapshot();
  for(const rows of [[],[task,task],[{...task,organizationId:"other"}],[{...task,storeId:"other"}],[{...task,demoSubmission:{...task.demoSubmission!,simulatedReceiptId:"other"}}]]){
   const next=projectStoreListingStatus(initial,rows);
   expect(next.rows[0]).toEqual(initial.rows[0]);
   expect(next.rows[1].platformStatus).toBe("模拟状态待核实");
  }
 });
 it("prepares an exact versioned delisting without changing the stored snapshot or receipt",()=>{
  const initial=snapshot();
  saveVerifiedStoreProductSnapshot(initial);
  const listed:ShowcaseUploadTask={...task,demoSubmission:{...task.demoSubmission!,listingStatus:"已上架"}};
  const record={key:["org-1","admin",listed.id] as [string,string,string],version:7,task:listed};
  const scope={organizationId:"org-1",memberId:"admin"};
  const changes=prepareRepositoryStoreDelisting(initial,["p-2","p-2"],scope,[record]);
  expect(changes).toEqual([{expectedVersion:7,task:{...listed,demoSubmission:{...listed.demoSubmission!,listingStatus:"已下架"}}}]);
  expect(listed.demoSubmission!.listingStatus).toBe("已上架");
  expect(readStoreProductSnapshot("org-1","store-1","SIM-SHEIN-01")).toEqual(initial);
 });
 it("rejects missing, duplicate or wrong-scope receipts and mixed merchant selections",()=>{
  const initial=snapshot();
  const listed:ShowcaseUploadTask={...task,demoSubmission:{...task.demoSubmission!,listingStatus:"已上架"}};
  const record={key:["org-1","admin",listed.id] as [string,string,string],version:7,task:listed};
  const scope={organizationId:"org-1",memberId:"admin"};
  for(const records of [[],[record,record],[{...record,version:0}],[{...record,task:{...listed,memberId:"other"}}],[{...record,task:{...listed,demoSubmission:{...listed.demoSubmission!,simulatedReceiptId:"other"}}}]]){
   expect(()=>prepareRepositoryStoreDelisting(initial,["p-2"],scope,records)).toThrow();
  }
  expect(()=>prepareRepositoryStoreDelisting(initial,["p-1","p-2"],scope,[record])).toThrow();
  expect(()=>prepareRepositoryStoreDelisting(initial,["p-2"],{...scope,memberId:"other"},[record])).toThrow();
 });
 it("keeps merchant-only local delisting separate and rejects mixed selections before writing",()=>{
  const initial=snapshot();
  saveVerifiedStoreProductSnapshot(initial);
  expect(()=>saveSimulatedMerchantDelisting(initial,["p-1","p-2"])).toThrow();
  expect(readStoreProductSnapshot("org-1","store-1","SIM-SHEIN-01")).toEqual(initial);
  saveSimulatedMerchantDelisting(initial,["p-1"]);
  const next=readStoreProductSnapshot("org-1","store-1","SIM-SHEIN-01")!;
  expect(next.rows[0]).toEqual({...initial.rows[0],platformStatus:"模拟已下架"});
  expect(next.rows[1]).toEqual(initial.rows[1]);
  expect(next.syncedAt).toBe(initial.syncedAt);
 });
 it("uses the current listing receipt for in-stock risk eligibility without erasing merchant risks",()=>{
  const initial=snapshot();
  initial.rows[1].stock=2;
  saveVerifiedStoreProductSnapshot(initial);
  const stores=[{id:"store-1",name:"Store",platformStoreId:"SIM-SHEIN-01",region:"美国站",type:"全托管",ownerMemberId:"admin"} as DemoStoreBinding];
  const listed:ShowcaseUploadTask={...task,demoSubmission:{...task.demoSubmission!,listingStatus:"已上架"}};
  const risks=(records:readonly ShowcaseUploadTask[])=>deriveLiveRisks("org-1","admin",stores,[],[],records).filter(row=>row.kind==="库存预警").map(row=>row.productId).sort();
  expect(risks([listed])).toEqual(["p-1","p-2"]);
  expect(risks([task])).toEqual(["p-1"]);
  expect(risks([])).toEqual(["p-1"]);
  expect(risks([{...listed,memberId:"other"}])).toEqual(["p-1"]);
  expect(readStoreProductSnapshot("org-1","store-1","SIM-SHEIN-01")).toEqual(initial);
 });
 it("does not generate new sales from stale snapshots but retains already saved historical orders",async()=>{
  const {readDemoOrders}=await import("./showcase-order-demo");
  const org="SM-ENT-000001",storeId="SIM-ADMIN-01",platformStoreId="SIM-SHEIN-ADMIN-01";
  const initial=snapshot();
  const stored:StoreProductSnapshot={...initial,organizationId:org,storeId,platformStoreId,rows:[
   {...initial.rows[0],platformProductId:platformStoreId+"-MERCHANT-0001"},
   {...initial.rows[1],platformProductId:platformStoreId+"-B0CFPJYX7P"}
  ]};
  saveVerifiedStoreProductSnapshot(stored);
  const stores=[{id:storeId,platformStoreId,name:"Demo store",ownerMemberId:"admin",region:"美国站",type:"全托管"} as DemoStoreBinding];
  const listed:ShowcaseUploadTask={...task,organizationId:org,storeId,demoSubmission:{...task.demoSubmission!,storeId,listingStatus:"已上架",simulatedPlatformProductId:stored.rows[1].platformProductId}};
  expect(readDemoOrders(org,stores,[])).toEqual([]);
  const orders=readDemoOrders(org,stores,[listed]);
  expect(orders).toHaveLength(4);
  expect(readDemoOrders(org,stores,[{...listed,demoSubmission:{...listed.demoSubmission!,listingStatus:"已下架"}}])).toEqual(orders);
  expect(readDemoOrders(org,stores,[])).toEqual(orders);
 });
 it("never projects browser-demo state onto a real platform snapshot",()=>{
  const initial={...snapshot(),simulated:undefined};
  expect(projectStoreListingStatus(initial,[task])).toEqual(initial);
 });
});
