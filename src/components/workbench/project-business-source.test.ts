import {beforeEach,describe,expect,it,vi} from "vitest";

const fixtures=vi.hoisted(()=>({
 stores:[] as Array<Record<string,unknown>>,
 listings:[] as Array<Record<string,unknown>>,
 orders:[] as Array<Record<string,unknown>>,
 snapshot:null as null|{simulated:true;rows:Array<{platformProductId:string;sku:string;name:string;stock:number;demoEditedAt?:string}>},
}));
vi.mock("./store-binding-demo",()=>({readDemoStoreBindings:()=>fixtures.stores}));
vi.mock("./listing/showcase-upload-tasks",()=>({readShowcaseUploadTasks:()=>fixtures.listings,showcaseUploadTasksEvent:"shuomi:listing-upload-tasks-updated"}));
vi.mock("./stores/showcase-order-demo",()=>({readDemoOrders:()=>fixtures.orders}));
vi.mock("./stores/store-product-snapshot-demo",()=>({readStoreProductSnapshot:()=>fixtures.snapshot,buildAdminStoreSyncDemo:()=>fixtures.snapshot}));
import {readBusinessSourceRecords,projectBusinessSourceTask,withBusinessSourceState,projectMilestoneSatisfied} from "./project-business-source";
import {summarizeProjectWorkflow,projectTaskFingerprint,type PreviewProject} from "./showcase-project-data";

beforeEach(()=>{
 sessionStorage.clear();
 fixtures.stores=[{id:"store-a",ownerMemberId:"admin",archived:false,platformStoreId:"SHEIN-A"}];
 fixtures.listings=[];
 fixtures.orders=[];
 fixtures.snapshot=null;
});
describe("business source project task projection",()=>{
 it("recomputes SKU inventory task only after the exact demo row is saved",()=>{
  fixtures.snapshot={simulated:true,rows:[{platformProductId:"P-1",sku:"SKU-1",name:"Navy Classic Clogs",stock:3}]};
  const record=readBusinessSourceRecords("org","admin").find(r=>r.kind==="inventory")!;
  expect(record).toMatchObject({id:"stock:store-a:P-1:SKU-1",state:"errors",progress:25});
  const task=projectBusinessSourceTask(record,"project-stock");
  fixtures.snapshot.rows[0].stock=9;
  // A changed number without a persisted edit timestamp is not proof that the user saved it.
  expect(withBusinessSourceState([task],"org","admin")[0].state).toBe("errors");
  fixtures.snapshot.rows[0].demoEditedAt="2026-12-02T02:00:00.000Z";
  expect(withBusinessSourceState([task],"org","admin")[0]).toMatchObject({state:"completed",progress:100});
  expect(withBusinessSourceState([task],"org","admin")[0]).toMatchObject({result:expect.stringContaining("不代表 SHEIN")});
 });
 it("step-level source callbacks drive the next step and project task state",()=>{
  fixtures.snapshot={simulated:true,rows:[{platformProductId:"P-1",sku:"SKU-1",name:"Navy Classic Clogs",stock:3}]};
  const source=readBusinessSourceRecords("org","admin").find(record=>record.kind==="inventory")!;
  const task={
   id:"trace-task",name:"按步骤处理库存异常",description:"按顺序",scope:"店铺",state:"pending" as const,time:"未开始",
   executionSteps:[
    {id:"trace-1",title:"读取库存记录",state:"completed" as const},
    {id:"trace-2",title:"核对并保存库存",state:"errors" as const,sourceKind:"inventory",sourceId:source.id,sourceStoreId:source.storeId}
   ]
  };
  expect(withBusinessSourceState([task],"org","admin")[0]).toMatchObject({state:"errors",progress:50});
  fixtures.snapshot.rows[0].stock=8;
  fixtures.snapshot.rows[0].demoEditedAt="2026-12-02T02:00:00.000Z";
  const synced=withBusinessSourceState([task],"org","admin")[0];
  expect(synced).toMatchObject({state:"completed",progress:100});
  expect(synced.executionSteps?.[1]).toMatchObject({state:"completed"});
  expect(synced.executionSteps?.[0].state).toBe("completed");
  fixtures.snapshot=null;
  const unavailable=withBusinessSourceState([task],"org","admin")[0];
  expect(unavailable).toMatchObject({state:"errors",progress:50});
  expect(unavailable.executionSteps?.[1].state).toBe("errors");
 });
 it("uses the provided scoped ledger rather than stale legacy completion evidence",()=>{
  const legacy={id:"listing-a",storeId:"store-a",status:"模拟已提交",productCount:1,batchName:"Batch",storeName:"Store",demoSubmission:{result:"模拟提交成功",externalReceiptId:null,storeId:"store-a",reviewedAt:"2026-12-10T00:00:00Z",submittedAt:"2026-12-10T00:01:00Z"}};
  fixtures.listings=[legacy];
  const old=readBusinessSourceRecords("org","admin").find(r=>r.kind==="listing")!;
  expect(old.state).toBe("completed");
  const current={...legacy,organizationId:"org",memberId:"admin",status:"待审核",demoSubmission:undefined} as unknown as import("./listing/showcase-upload-tasks").ShowcaseUploadTask;
  const tasks=[current,{...current,id:"foreign",organizationId:"other"},{...current,id:"other-member",memberId:"other"}];
  const listings=readBusinessSourceRecords("org","admin",tasks).filter(r=>r.kind==="listing");
  expect(listings).toHaveLength(1);
  expect(listings[0]).toMatchObject({id:"listing-a",state:"pending"});
  const linked=projectBusinessSourceTask(old,"project-a");
  expect(withBusinessSourceState([linked],"org","admin",tasks)[0].state).toBe("pending");
  expect(readBusinessSourceRecords("org","admin",[]).filter(r=>r.kind==="listing")).toEqual([]);
  expect(withBusinessSourceState([linked],"org","admin",[])[0].state).toBe("errors");
 });
 it("task-center reads recompute a saved task against the supplied repository rather than legacy receipts",async()=>{
  const {readShowcaseTaskCenterTasks}=await import("./showcase-task-center");
  const legacy={id:"listing-a",storeId:"store-a",status:"模拟已提交",productCount:1,batchName:"Batch",storeName:"Store",demoSubmission:{result:"模拟提交成功",externalReceiptId:null,storeId:"store-a",reviewedAt:"2026-12-10T00:00:00Z",submittedAt:"2026-12-10T00:01:00Z"}};
  fixtures.listings=[legacy];
  const completed=readBusinessSourceRecords("org","admin").find(row=>row.kind==="listing")!;
  const linked=projectBusinessSourceTask(completed,"project-a");
  sessionStorage.setItem("shuomi-task-center-clean-v1:org:admin",JSON.stringify([linked]));
  const current={...legacy,organizationId:"org",memberId:"admin",status:"待审核",demoSubmission:undefined} as unknown as import("./listing/showcase-upload-tasks").ShowcaseUploadTask;
  expect(readShowcaseTaskCenterTasks("org","admin")[0]).toMatchObject({id:linked.id,state:"completed",progress:100});
  expect(readShowcaseTaskCenterTasks("org","admin",[current])[0]).toMatchObject({id:linked.id,state:"pending"});
  expect(readShowcaseTaskCenterTasks("org","admin",[])[0]).toMatchObject({id:linked.id,state:"errors",progress:0});
  expect(readShowcaseTaskCenterTasks("org","admin",[{...current,status:"模拟已提交",demoSubmission:legacy.demoSubmission} as typeof current])[0]).toMatchObject({id:linked.id,state:"completed",progress:100});
 });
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
  fixtures.listings[0].demoSubmission={result:"模拟提交成功",externalReceiptId:null,storeId:"store-a",reviewedAt:"2026-12-10T00:00:00Z",submittedAt:"2026-12-10T00:01:00Z"};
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
  const tasks=[
   {id:"t1",state:"completed" as const,description:"有限任务已完成"},
   {id:"t2",state:"running" as const,sourceKind:"analysis" as const,description:"持续分析"},
   {id:"t3",state:"pending" as const,sourceKind:"goal" as const,description:"持续目标监控"},
   {id:"t4",state:"scheduled" as const,description:"定时执行计划"}
  ];
  const summary=summarizeProjectWorkflow(project,tasks);
  expect(summary.total).toBe(1);
  expect(summary.completed).toBe(1);
  expect(summary.progress).toBe(100);
  expect(summary.status).toBe("已完成");
  expect(summary.readyForAcceptance).toBe(true);
  expect(summary.acceptanceValid).toBe(true);
 });

 it("completes finite tasks without another project approval, and reopens when work is returned or added",()=>{
  const tasks=[{id:"task-1",state:"completed" as const,description:"任务一已完成"}];
  const project={id:"p1",status:"进行中"} as PreviewProject;
  const before=summarizeProjectWorkflow(project,tasks);
  expect(before.progress).toBe(100);
  expect(before.status).toBe("已完成");
  expect(before.acceptanceValid).toBe(true);
  const signed={...project,status:"已完成" as const,finalAcceptance:{confirmedAt:Date.now(),confirmedBy:"admin",conclusion:"历史项目验收记录",taskFingerprint:projectTaskFingerprint(tasks),reportIds:[]}};
  expect(summarizeProjectWorkflow(signed,tasks).status).toBe("已完成");
  for(const state of ["pending","revision","errors"] as const){
   const reopened=summarizeProjectWorkflow(signed,[{id:"task-1",state,description:"任务需要处理"}]);
   expect(reopened.status).toBe("待确认");
   expect(reopened.progress).toBe(0);
   expect(reopened.acceptanceValid).toBe(false);
  }
  const running=summarizeProjectWorkflow(signed,[...tasks,{id:"task-2",state:"running",description:"新增任务执行中"}]);
  expect(running.status).toBe("进行中");
  expect(running.progress).toBe(50);
  expect(running.acceptanceValid).toBe(false);
  expect(summarizeProjectWorkflow(signed,[...tasks,{id:"task-2",state:"completed",description:"新增任务二已完成"}]).status).toBe("已完成");
  expect(summarizeProjectWorkflow({...signed,status:"已归档"},tasks).status).toBe("已归档");
 });
 it("does not infer completion from an empty execution plan or continuous monitoring alone",()=>{
  const p={status:"进行中"} as PreviewProject;
  for(const tasks of [[],[{id:"goal",state:"running" as const,sourceKind:"goal" as const,description:"持续监控"}]]){
   const before=summarizeProjectWorkflow(p,tasks);
   expect(before.readyForAcceptance).toBe(false);
   expect(before.acceptanceValid).toBe(false);
   expect(before.status).toBe("进行中");
   expect(before.progress).toBeNull();
  }
  expect(summarizeProjectWorkflow({...p,status:"已完成"},[]).status).toBe("待确认");
 });
 it("does not complete a project until the linked business records actually finish",()=>{
  fixtures.listings=[{id:"listing-a",storeId:"store-a",status:"待审核",productCount:2,batchName:"真实批次",storeName:"A店"}];
  fixtures.orders=[{id:"order-a",storeId:"store-a",name:"T恤",stage:3,trackingNumber:"DEMO-TRK"}];
  const p={status:"进行中"} as PreviewProject;
  const tasks=readBusinessSourceRecords("org","admin").filter(s=>s.kind==="listing"||s.kind==="order").map(s=>projectBusinessSourceTask(s,"p1"));
  const summary=()=>summarizeProjectWorkflow(p,withBusinessSourceState(tasks,"org","admin"));
  expect(summary().status).toBe("待确认");
  fixtures.listings[0].status="模拟已提交";
  fixtures.listings[0].demoSubmission={result:"模拟提交成功",externalReceiptId:null,storeId:"store-a",reviewedAt:"2026-12-10T00:00:00Z",submittedAt:"2026-12-10T00:01:00Z"};
  expect(summary().status).toBe("进行中");
  expect(summary().progress).toBe(50);
  fixtures.orders[0].stage=4;
  expect(summary().status).toBe("已完成");
  expect(summary().progress).toBe(100);
  fixtures.listings=[];
  expect(summary().status).toBe("待确认");
  // The first prerequisite is no longer verifiable. The later fulfillment
  // remains completed in the source, but cannot count as sequential progress.
  expect(summary().progress).toBe(0);
  expect(summary().completed).toBe(0);
  expect(withBusinessSourceState(tasks,"org","admin").find(t=>t.sourceKind==="order")?.state).toBe("completed");
 });
});

 describe("source-backed project milestones",()=>{
 it("distinguishes review from submission and shipment from delivery",()=>{
 fixtures.listings=[{id:"WB13-LIST-TEST",storeId:"store-a",status:"待平台提交",productCount:1,batchName:"批次",storeName:"A店"}];
 const listing=readBusinessSourceRecords("org","admin").find(r=>r.kind==="listing")!;
 expect(projectMilestoneSatisfied("listing-reviewed",listing)).toBe(true);
 expect(projectMilestoneSatisfied("listing-submitted",listing)).toBe(false);
 fixtures.orders=[{id:"order-a",storeId:"store-a",name:"订单",stage:3,trackingNumber:"SIM-123"}];
 const order=readBusinessSourceRecords("org","admin").find(r=>r.kind==="order")!;
 expect(projectMilestoneSatisfied("order-shipped",order)).toBe(true);
 expect(projectMilestoneSatisfied("order-delivered",order)).toBe(false);
 });
 });
