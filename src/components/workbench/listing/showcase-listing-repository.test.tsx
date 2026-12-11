// @vitest-environment jsdom
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {act,cleanup,fireEvent,render,screen,waitFor,within} from "@testing-library/react";
import {ShowcaseListingStage} from "./showcase-listing-stages";
import {ShowcaseUploadedPreview} from "../showcase-uploaded-preview";
import {ShowcaseMyDataBatches} from "../showcase-my-data-batches";
import {ShowcaseOwnProductLibrary} from "../showcase-own-product-library";
import {createDemoCollectionBatch,readDemoCollectionBatches} from "../showcase-collection-batches";
import {createOwnProductBatch} from "../showcase-own-product-data";
import {ListingRepositoryBoundary,type ListingPageRepository} from "./listing-repository-boundary";
import type {ListingSessionState} from "./listing-repository-session";
import type {ListingRecord,ListingChange} from "./listing-transaction-repository";
import type {ShowcaseUploadTask} from "./showcase-upload-tasks";

const mocks=vi.hoisted(()=>({legacyRead:vi.fn(()=>{throw Error("legacy read in repository mode")}),legacyWrite:vi.fn(()=>{throw Error("legacy write in repository mode")}),push:vi.fn()}));
vi.mock("next/navigation",()=>({useRouter:()=>({push:mocks.push})}));
vi.mock("../store-binding-demo",async importOriginal=>({...await importOriginal<typeof import("../store-binding-demo")>(),useDemoStoreBindings:()=>({visible:[]})}));
vi.mock("./showcase-upload-tasks",async importOriginal=>({...await importOriginal<typeof import("./showcase-upload-tasks")>(),readShowcaseUploadTasks:mocks.legacyRead,persistShowcaseUploadTaskRecords:mocks.legacyWrite}));
const scope={organizationId:"repo-ui-org",memberId:"repo-ui-member"};
const task:ShowcaseUploadTask={id:"repo-task",...scope,source:"采集批次",batchId:"batch",batchName:"Batch",productIds:["SKU-1"],productCount:1,missingCount:0,storeId:"store",storeName:"Store",platform:"SHEIN",region:"US",storeType:"全托管",rule:"demo",agentId:null,agentName:null,templateId:null,mode:"平台草稿",status:"待审核",createdAt:"2026-12-11T00:00:00Z",demo:true,demoProduct:{sourceName:"Original",sourceDescription:"Original description",sourceImages:[],optimizedName:"Repository draft",optimizedDescription:"Draft description",optimizedImages:[],missingFields:[],agentRun:"模拟已优化"}};
const row=(version:number,value=task):ListingRecord=>({key:[scope.organizationId,scope.memberId,value.id],version,task:value});
const ready=(records:ListingRecord[]):ListingSessionState=>({status:"ready",writing:false,data:{migrated:true,records,conflicts:[]}});
function setup(initial=ready([row(7)]),viewMode:boolean|"collection"|"own"=false){
 let state=initial;
 const listeners=new Set<()=>void>();
 const publish=(next:ListingSessionState)=>{state=next;for(const f of listeners)f()};
 const commit=vi.fn(async(changes:readonly ListingChange[])=>{
  if(state.status!=="ready")throw Error("not ready");
  for(const change of changes)if(state.data.records.find(x=>x.task.id===change.task.id)?.version!==change.expectedVersion)throw Error("刊登任务版本冲突，请重新读取");
  const result=changes.map(change=>row((change.expectedVersion??0)+1,change.task));
  publish(ready(result));return result;
 });
 const session:ListingPageRepository={getScope:()=>scope,getSnapshot:()=>state,subscribe(listener){listeners.add(listener);return ()=>{listeners.delete(listener)}},refresh:vi.fn(async()=>{}),commit,resolve:vi.fn(async()=>{throw Error("not expected")})};
 const view=render(<ListingRepositoryBoundary value={{status:"active",session}}>{viewMode==="collection"?<ShowcaseMyDataBatches {...scope}/>:viewMode==="own"?<ShowcaseOwnProductLibrary {...scope}/>:viewMode?<ShowcaseUploadedPreview {...scope}/>:<ShowcaseListingStage stage="review" {...scope}/>}</ListingRepositoryBoundary>);
 return {session,publish,commit,view};
}
describe("real listing editor in repository mode",()=>{
 beforeEach(()=>{sessionStorage.clear();localStorage.clear();vi.clearAllMocks()});
 afterEach(cleanup);
 it("projects accepted receipts and listing state from repository records without legacy reads",async()=>{
  const submitted:ShowcaseUploadTask={...task,status:"模拟已提交",demoSubmission:{reviewedAt:task.createdAt,submittedAt:task.createdAt,platform:"SHEIN",site:task.region,storeId:task.storeId,storeName:task.storeName,result:"模拟提交成功",externalReceiptId:null,listingStatus:"已上架",simulatedPlatformProductId:"SIM-PRODUCT-1",simulatedReceiptId:"SIM-RECEIPT-1"}};
  const {publish,commit}=setup(ready([row(7,submitted)]),true);
  expect(screen.getByText("Repository draft",{exact:true})).toBeTruthy();
  expect(screen.getByText("已上架（演示）",{exact:true})).toBeTruthy();
  act(()=>publish(ready([row(8,{...submitted,demoSubmission:{...submitted.demoSubmission!,listingStatus:"已下架"}})])));
  expect(screen.getByText("Repository draft",{exact:true})).toBeTruthy();
  expect(screen.getByText("已下架（演示）",{exact:true})).toBeTruthy();
  expect(screen.queryByText("已上架（演示）",{exact:true})).toBeNull();
  expect(commit).not.toHaveBeenCalled();
  expect(mocks.legacyRead).not.toHaveBeenCalled();
  expect(mocks.legacyWrite).not.toHaveBeenCalled();
 });
 it("shows distinct receipts for repeated product submissions and updates open details from the current snapshot",()=>{
  const first:ShowcaseUploadTask={...task,id:"submission-a",status:"模拟已提交",demoSubmission:{reviewedAt:task.createdAt,submittedAt:task.createdAt,platform:"SHEIN",site:task.region,storeId:task.storeId,storeName:task.storeName,result:"模拟提交成功",externalReceiptId:null,listingStatus:"已上架",simulatedPlatformProductId:"SIM-PRODUCT-A",simulatedReceiptId:"SIM-RECEIPT-A"}};
  const second:ShowcaseUploadTask={...first,id:"submission-b",storeId:"store-b",storeName:"Store B",demoSubmission:{...first.demoSubmission!,storeId:"store-b",storeName:"Store B",submittedAt:"2026-12-11T01:00:00Z",listingStatus:"未上架",simulatedPlatformProductId:"SIM-PRODUCT-B",simulatedReceiptId:"SIM-RECEIPT-B"}};
  const {publish,view,commit}=setup(ready([row(7,first),row(8,second)]),true);
  expect(screen.getAllByText("Repository draft",{exact:true})).toHaveLength(2);
  const secondRow=view.container.querySelector<HTMLElement>('[data-submission-id="submission-b"]')!;
  fireEvent.click(within(secondRow).getByRole("button",{name:"查看商品"}));
  const details=screen.getByRole("dialog",{name:"查看商品详情"});
  expect(within(details).getByText("SIM-RECEIPT-B（本地演示）")).toBeTruthy();
  expect(within(details).getByText("SIM-PRODUCT-B")).toBeTruthy();
  expect(within(details).getByText("Store B")).toBeTruthy();
  expect(within(details).queryByText("SIM-RECEIPT-A（本地演示）")).toBeNull();
  act(()=>publish(ready([row(7,first),row(9,{...second,demoSubmission:{...second.demoSubmission!,listingStatus:"已下架"}})])));
  expect(within(details).getByText("已下架（演示）")).toBeTruthy();
  expect(within(details).getByText("SIM-RECEIPT-B（本地演示）")).toBeTruthy();
  expect(commit).not.toHaveBeenCalled();
  expect(mocks.legacyRead).not.toHaveBeenCalled();
 });
 it.each(["collection","own"] as const)("shows repository-derived versions in the %s library without legacy fallback",async(mode)=>{
  const batchName="Repository test batch";
  const batch=mode==="collection"?(createDemoCollectionBatch(scope.organizationId,scope.memberId,batchName),readDemoCollectionBatches(scope.organizationId,scope.memberId).find(item=>item.name===batchName)!):createOwnProductBatch(scope.organizationId,scope.memberId,batchName);
  const submitted:ShowcaseUploadTask={...task,batchId:batch.id,batchName,source:mode==="collection"?"采集批次":"自有商品库",status:"模拟已提交",demoSubmission:{reviewedAt:task.createdAt,submittedAt:task.createdAt,platform:"SHEIN",site:task.region,storeId:task.storeId,storeName:task.storeName,result:"模拟提交成功",externalReceiptId:null,listingStatus:"已上架"}};
  const {publish,commit}=setup(ready([row(7,submitted)]),mode);
  fireEvent.click(screen.getByRole("button",{name:/展开批次版本/}));
  expect(screen.getByText(/平台已接收（演示） · 已上架/)).toBeTruthy();
  act(()=>publish(ready([row(8,{...submitted,demoSubmission:{...submitted.demoSubmission!,listingStatus:"已下架"}})])));
  expect(screen.getByText(/平台已接收（演示） · 已下架/)).toBeTruthy();
  expect(commit).not.toHaveBeenCalled();
  expect(mocks.legacyRead).not.toHaveBeenCalled();
  expect(mocks.legacyWrite).not.toHaveBeenCalled();
 });
 it("reviews in one transaction with the originally opened version",async()=>{
  const {commit}=setup();
  fireEvent.click(screen.getByRole("button",{name:/^审核$/}));
  const dialog=screen.getByRole("dialog",{name:"审核智能体建议"});
  fireEvent.click(within(dialog).getByRole("button",{name:/^审核通过$/}));
  await waitFor(()=>expect(commit).toHaveBeenCalledTimes(1));
  expect(commit.mock.calls[0][0]).toEqual([expect.objectContaining({expectedVersion:7,task:expect.objectContaining({status:"待平台提交",textEdits:expect.objectContaining({title:"Repository draft"})})})]);
  expect(mocks.legacyRead).not.toHaveBeenCalled();
  expect(mocks.legacyWrite).not.toHaveBeenCalled();
 });
 it("upgrades only old demo previews through the repository and preserves manual photography",async()=>{
  const legacy={...task,id:"SHUOMI-AMZ-AI-5:batch:B00008GKD3",productIds:["SIM-AMZ-US-B00008GKD3"],demoProduct:{...task.demoProduct!,optimizedImages:["data:image/svg+xml,old"]}};
  const manual={...legacy,id:"SHUOMI-AMZ-AI-5:manual:B00008GKD3",demoProduct:{...legacy.demoProduct,optimizedImages:["/assets/reviewed.jpg"]}};
  const {commit}=setup(ready([row(7,legacy),row(8,manual)]));
  await waitFor(()=>expect(commit).toHaveBeenCalledTimes(1));
  expect(commit.mock.calls[0][0]).toEqual([expect.objectContaining({expectedVersion:7,task:expect.objectContaining({id:legacy.id,status:legacy.status,demoProduct:expect.objectContaining({sourceName:legacy.demoProduct.sourceName,optimizedImages:expect.not.arrayContaining(["data:image/svg+xml,old"])})})})]);
  expect(commit.mock.calls[0][0][0].task.demoProduct!.optimizedImages.length).toBeGreaterThan(0);
  expect(mocks.legacyRead).not.toHaveBeenCalled();
  expect(mocks.legacyWrite).not.toHaveBeenCalled();
 });
 it("does not silently rebase an open editor after another tab changes the task",async()=>{
  const {publish,commit}=setup();
  fireEvent.click(screen.getByRole("button",{name:/^审核$/}));
  act(()=>publish(ready([row(8,{...task,rule:"new external rule"})])));
  fireEvent.click(within(screen.getByRole("dialog",{name:"审核智能体建议"})).getByRole("button",{name:/^审核通过$/}));
  await screen.findByText("刊登任务版本冲突，请重新读取");
  expect(commit.mock.calls[0][0][0].expectedVersion).toBe(7);
  expect(screen.getByRole("dialog",{name:"审核智能体建议"})).toBeTruthy();
  expect(mocks.legacyRead).not.toHaveBeenCalled();
 });
});
