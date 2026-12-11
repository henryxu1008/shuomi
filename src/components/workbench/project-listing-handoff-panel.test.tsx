// @vitest-environment jsdom
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {act,cleanup,fireEvent,render,screen,waitFor,within} from "@testing-library/react";
import {ProjectListingHandoff} from "./project-listing-handoff-panel";
import {ListingRepositoryBoundary,type ListingPageRepository} from "./listing/listing-repository-boundary";
import type {ListingRecord,ListingChange} from "./listing/listing-transaction-repository";
import type {ListingSessionState} from "./listing/listing-repository-session";
import type {ShowcaseUploadTask} from "./listing/showcase-upload-tasks";

const mocks=vi.hoisted(()=>({legacyRead:vi.fn(),legacyWrite:vi.fn(),prepare:vi.fn(),drafts:vi.fn(),products:vi.fn()}));
vi.mock("./listing/project-listing-handoff",()=>({
 projectListingRecords:mocks.legacyRead,changeProjectListing:mocks.legacyWrite,prepareProjectListingChange:mocks.prepare,
 projectListingProducts:mocks.products,prepareProjectListingDrafts:mocks.drafts,createProjectListingDrafts:vi.fn(),
 projectListingStores:()=>[{id:"store",name:"Demo Store"}]
}));
const scope={organizationId:"org",memberId:"member"};
const props={org:"org",member:"member",projectId:"project",ready:true};
const task:ShowcaseUploadTask={id:"PROJECT-LOCAL-LIST:project:batch:product",...scope,source:"采集批次",batchId:"batch",batchName:"Batch",
 productIds:["product"],productCount:1,missingCount:0,storeId:"store",storeName:"Demo Store",platform:"SHEIN",region:"US",storeType:"全托管",rule:"demo",
 agentId:null,agentName:null,templateId:null,mode:"平台草稿",status:"待审核",createdAt:"2026-12-11T00:00:00Z",demo:true,
 projectHandoff:{projectId:"project",imageTaskId:"image",sourceVersion:"v1",titleApproval:{batchId:"batch",productId:"product",taskId:"title",sourceVersion:"v1",value:"Approved",acceptedAt:"2026-12-11T00:00:00Z"},skuImages:[],sourcePrice:"$12"}};
function setupSession(initial:ListingSessionState){
 let state=initial;
 const listeners=new Set<()=>void>();
 const publish=(next:ListingSessionState)=>{state=next;for(const listener of listeners)listener()};
 const commit=vi.fn(async(changes:readonly ListingChange[])=>{
  const records=changes.map(change=>({key:[scope.organizationId,scope.memberId,change.task.id] as ListingRecord["key"],version:(change.expectedVersion??0)+1,task:change.task}));
  const previous=state.status==="ready"?state.data.records:[];
  publish({status:"ready",writing:false,data:{migrated:true,records:[...previous.filter(row=>!records.some(next=>next.task.id===row.task.id)),...records],conflicts:[]}});
  return records;
 });
 const session:ListingPageRepository={getScope:()=>scope,getSnapshot:()=>state,subscribe(listener){listeners.add(listener);return ()=>{listeners.delete(listener)}},refresh:vi.fn(async()=>{}),commit,resolve:vi.fn(async()=>{throw Error("not expected")})};
 return {session,publish,commit};
}
const ready=(records:ListingRecord[]=[]):ListingSessionState=>({status:"ready",writing:false,data:{migrated:true,records,conflicts:[]}});
const record=(version:number):ListingRecord=>({key:["org","member",task.id],version,task});
describe("project listing panel with a coordinated transactional repository",()=>{
 beforeEach(()=>{vi.clearAllMocks();mocks.products.mockReturnValue([{id:task.id,productId:"product",title:"Approved"}]);mocks.drafts.mockReturnValue([task]);});
 afterEach(cleanup);
 it("creates, reviews and submits against the same exact versioned record, never reading or writing legacy",async()=>{
  const {session,commit}=setupSession(ready());
  mocks.prepare.mockImplementation((_org,_member,_project,_store,action,prior)=>action==="create"?task:action==="review"?{...prior,status:"待平台提交"}:{...prior,status:"模拟已提交",demoSubmission:{externalReceiptId:null,simulatedReceiptId:"SIM-RECEIPT-project"}});
  render(<ListingRepositoryBoundary value={{status:"active",session}}><ProjectListingHandoff {...props}/></ListingRepositoryBoundary>);
  fireEvent.click(screen.getByRole("checkbox",{name:"Approved"}));
  fireEvent.change(screen.getByLabelText("SHEIN 演示店铺"),{target:{value:"store"}});
  fireEvent.click(screen.getByRole("button",{name:"建立本地刊登草稿"}));
  await waitFor(()=>expect(commit).toHaveBeenCalledTimes(1));
  await waitFor(()=>expect(screen.getByRole("button",{name:"确认本地刊登资料"})).toHaveProperty("disabled",false));
  fireEvent.click(screen.getByRole("button",{name:"确认本地刊登资料"}));
  await waitFor(()=>expect(commit).toHaveBeenCalledTimes(2));
  await waitFor(()=>expect(screen.getByRole("button",{name:"确认模拟提交（不发布）"})).toHaveProperty("disabled",false));
  fireEvent.click(screen.getByRole("button",{name:"确认模拟提交（不发布）"}));
  await screen.findByText(/原项目的本地模拟回执/);
  expect(commit.mock.calls.map(([changes])=>changes[0].expectedVersion)).toEqual([null,1,2]);
  expect(mocks.prepare.mock.calls.map(call=>call[6]?.map((row:ShowcaseUploadTask)=>row.status))).toEqual([["待审核"],["待平台提交"]]);
  expect(mocks.drafts).toHaveBeenCalledWith("org","member","project","store",["product"],[]);
  expect(mocks.legacyRead).not.toHaveBeenCalled();
  expect(mocks.legacyWrite).not.toHaveBeenCalled();
 });
 it("blocks unmigrated, failed, foreign and conflicted sessions without legacy fallback",()=>{
  const {session,publish}=setupSession({status:"unmigrated",writing:false});
  const view=render(<ListingRepositoryBoundary value={{status:"active",session}}><ProjectListingHandoff {...props}/></ListingRepositoryBoundary>);
  expect(screen.getByRole("alert").textContent).toContain("尚未迁移");
  act(()=>publish({status:"error",writing:false,message:"storage failed"}));
  expect(screen.getByRole("alert").textContent).toBe("storage failed");
  act(()=>publish({status:"ready",writing:false,data:{migrated:true,records:[],conflicts:[{key:["org","member",task.id],candidates:[task]}]}}));
  expect(screen.getByRole("alert").textContent).toContain("历史冲突");
  view.rerender(<ListingRepositoryBoundary value={{status:"active",session}}><ProjectListingHandoff {...props} member="foreign"/></ListingRepositoryBoundary>);
  expect(screen.getByRole("alert").textContent).toContain("身份不一致");
  expect(mocks.legacyRead).not.toHaveBeenCalled();
  expect(mocks.legacyWrite).not.toHaveBeenCalled();
 });
 it("reports a rejected version instead of claiming an accepted review",async()=>{
  const {session,commit}=setupSession(ready([record(9)]));
  mocks.prepare.mockReturnValue({...task,status:"待平台提交"});
  commit.mockRejectedValueOnce(Error("刊登任务版本冲突，请重新读取"));
  render(<ListingRepositoryBoundary value={{status:"active",session}}><ProjectListingHandoff {...props}/></ListingRepositoryBoundary>);
  fireEvent.click(screen.getByRole("button",{name:"确认本地刊登资料"}));
  expect((await screen.findByRole("alert")).textContent).toContain("版本冲突");
  expect(commit.mock.calls[0][0][0].expectedVersion).toBe(9);
  expect(screen.queryByRole("button",{name:"确认模拟提交（不发布）"})).toBeNull();
  expect(mocks.legacyWrite).not.toHaveBeenCalled();
 });
 it("creates two selected products in one commit and reviews only the selected record",async()=>{
  const second:ShowcaseUploadTask={...task,id:"PROJECT-LOCAL-LIST:project:batch:second",productIds:["second"],projectHandoff:{...task.projectHandoff!,titleApproval:{...task.projectHandoff!.titleApproval,productId:"second",value:"Second"}}};
  mocks.products.mockReturnValue([{id:task.id,productId:"product",title:"Approved"},{id:second.id,productId:"second",title:"Second"}]);
  mocks.drafts.mockReturnValue([task,second]);
  mocks.prepare.mockImplementation((_org,_member,_project,_store,_action,prior)=>({...prior,status:"待平台提交"}));
  const {session,commit}=setupSession(ready());
  render(<ListingRepositoryBoundary value={{status:"active",session}}><ProjectListingHandoff {...props}/></ListingRepositoryBoundary>);
  fireEvent.click(screen.getByRole("checkbox",{name:"Approved"}));
  fireEvent.click(screen.getByRole("checkbox",{name:"Second"}));
  fireEvent.change(screen.getByLabelText("SHEIN 演示店铺"),{target:{value:"store"}});
  fireEvent.click(screen.getByRole("button",{name:"建立本地刊登草稿"}));
  await waitFor(()=>expect(commit).toHaveBeenCalledTimes(1));
  expect(commit.mock.calls[0][0]).toEqual([{task,expectedVersion:null},{task:second,expectedVersion:null}]);
  const firstArticle=screen.getByRole("article",{name:"Approved"});
  const secondArticle=screen.getByRole("article",{name:"Second"});
  await waitFor(()=>expect(within(firstArticle).getByRole("button",{name:"确认本地刊登资料"})).toHaveProperty("disabled",false));
  fireEvent.click(within(firstArticle).getByRole("button",{name:"确认本地刊登资料"}));
  await waitFor(()=>expect(commit).toHaveBeenCalledTimes(2));
  expect(commit.mock.calls[1][0]).toEqual([{task:{...task,status:"待平台提交"},expectedVersion:1}]);
  expect(within(secondArticle).getByRole("button",{name:"确认本地刊登资料"})).toBeTruthy();
 });
});
