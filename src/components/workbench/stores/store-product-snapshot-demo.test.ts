import {beforeEach,describe,expect,it,vi} from "vitest";
import {readStoreProductSnapshot,saveVerifiedStoreProductSnapshot,saveSimulatedStorePriceStock,projectStoreListingStatus,type StoreProductSnapshot} from "./store-product-snapshot-demo";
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
 it("never projects browser-demo state onto a real platform snapshot",()=>{
  const initial={...snapshot(),simulated:undefined};
  expect(projectStoreListingStatus(initial,[task])).toEqual(initial);
 });
});
