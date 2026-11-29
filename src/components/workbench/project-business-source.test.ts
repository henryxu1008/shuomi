import {beforeEach,describe,expect,it,vi} from "vitest";

const fixtures=vi.hoisted(()=>({
 stores:[] as Array<Record<string,unknown>>,
 listings:[] as Array<Record<string,unknown>>,
 orders:[] as Array<Record<string,unknown>>,
}));
vi.mock("./store-binding-demo",()=>({readDemoStoreBindings:()=>fixtures.stores}));
vi.mock("./listing/showcase-upload-tasks",()=>({readShowcaseUploadTasks:()=>fixtures.listings,showcaseUploadTasksEvent:"shuomi:listing-upload-tasks-updated"}));
vi.mock("./stores/showcase-order-demo",()=>({readDemoOrders:()=>fixtures.orders}));
import {readBusinessSourceRecords,projectBusinessSourceTask,withBusinessSourceState} from "./project-business-source";
import {summarizeProjectWorkflow,type PreviewProject} from "./showcase-project-data";

beforeEach(()=>{
 sessionStorage.clear();
 fixtures.stores=[{id:"store-a",ownerMemberId:"admin",archived:false,platformStoreId:"SHEIN-A"}];
 fixtures.listings=[];
 fixtures.orders=[];
});
describe("business source project task projection",()=>{
 it("uses the actual listing review status, not a project-side approval",()=>{
  fixtures.listings=[{id:"listing-a",storeId:"store-a",status:"待审核",productCount:2,batchName:"真实批次",storeName:"A店"}];
  const sources=readBusinessSourceRecords("org","admin");
  const listing=sources.find(s=>s.kind==="listing")!;
  expect(listing.state).toBe("pending");
  expect(listing.path).toContain("/workbench/listing/review?taskId=listing-a");
  const task=projectBusinessSourceTask(listing,"project-a");
  fixtures.listings[0].status="待平台提交";
  const updated=withBusinessSourceState([task],"org","admin")[0];
  expect(updated.state).toBe("pending");
  expect(updated.progress).toBe(85);
  fixtures.listings[0].status="模拟已提交";
  fixtures.listings[0].demoSubmission={result:"模拟提交成功"};
  expect(withBusinessSourceState([task],"org","admin")[0].state).toBe("completed");
 });
 it("keeps shipping and final delivery distinct for fulfillment tasks",()=>{
  fixtures.orders=[{id:"order-01",storeId:"store-a",name:"T恤",stage:2}];
  const order=readBusinessSourceRecords("org","admin").find(s=>s.kind==="order")!;
  const task=projectBusinessSourceTask(order,"project-a");
  expect(task.state).toBe("pending");
  fixtures.orders[0].stage=3;fixtures.orders[0].trackingNumber="DEMO-TRK";
  expect(withBusinessSourceState([task],"org","admin")[0].state).toBe("running");
  fixtures.orders[0].stage=4;
  expect(withBusinessSourceState([task],"org","admin")[0].state).toBe("completed");
 });
 it("scopes records by member and refuses to fabricate missing record completion",()=>{
  fixtures.listings=[{id:"listing-b",storeId:"store-b",status:"模拟已提交",productCount:1,batchName:"其他成员",storeName:"B店"}];
  expect(readBusinessSourceRecords("org","admin").filter(s=>s.kind==="listing")).toHaveLength(0);
  const missing=withBusinessSourceState([{id:"linked",name:"监控",description:"",scope:"",state:"completed" as const,time:"",sourceKind:"listing" as const,sourceId:"listing-b",sourceStoreId:"store-b"}],"org","admin")[0];
  expect(missing.state).toBe("errors");
 });
 it("does not automatically complete an operating analysis when its numerical target is reached",()=>{
  const now=new Date().toISOString();
  fixtures.orders=[{id:"o-1",storeId:"store-a",name:"T恤",stage:4,created:now,amount:"US$49.00"}];
  sessionStorage.setItem("shuomi:cockpit-demo-goals-v2:org:admin",JSON.stringify([{id:"goal-a",name:"每月订单目标",metric:"订单量",store:"A店",storeIds:["store-a"],period:"每月",value:"1",active:true}]));
  const goal=readBusinessSourceRecords("org","admin").find(s=>s.kind==="goal")!;
  expect(goal.progress).toBe(100);
  expect(goal.state).toBe("running");
  expect(goal.summary).toContain("不代表分析任务自动完成");
 });
 it("keeps exposure and click analytics connected to store source without auto-completing analysis",()=>{
  fixtures.stores[0].createdAt=new Date(Date.now()-40*86400000).toISOString();
  const source=readBusinessSourceRecords("org","admin").find(s=>s.kind==="analysis"&&s.storeId==="store-a")!;
  expect(source).toBeDefined();
  expect(source.summary).toContain("曝光");
  expect(source.summary).toContain("点击");
  expect(source.summary).toContain("GMV");
  expect(source.path).toContain("storeId=store-a");
  expect(source.state).not.toBe("completed");
  const linked=projectBusinessSourceTask(source,"project-z");
  expect(linked.sourceKind).toBe("analysis");
  expect(withBusinessSourceState([linked],"org","admin")[0].state).not.toBe("completed");
 });

 it("does not let continuous operating monitoring block the completion of finite project tasks",()=>{
  const project={status:"进行中"} as PreviewProject;
  const summary=summarizeProjectWorkflow(project,[
   {state:"completed"},
   {state:"running",sourceKind:"analysis"},
   {state:"pending",sourceKind:"goal"},
   {state:"scheduled"}
  ]);
  expect(summary.total).toBe(1);
  expect(summary.completed).toBe(1);
  expect(summary.progress).toBe(100);
  expect(summary.status).toBe("已完成");
 });

});
