import {describe,it,expect} from "vitest";
import {resolveProjectOperation} from "./project-operation-router";
const sources=[
 {kind:"order",id:"o-1",storeId:"s-1",path:"/workbench/legacy-orders?orderId=wrong",state:"pending"},
 {kind:"listing",id:"l-1",storeId:"s-1",path:"/workbench/listing/old?taskId=old",state:"revision",listingStage:"missing" as const},
 {kind:"analysis",id:"store-analysis:s-1",storeId:"s-1",path:"/workbench/cockpit/old",state:"pending"},
 {kind:"goal",id:"g-1",storeId:"s-1",path:"/workbench/old-goals",state:"running"}
];
describe("verified task and project operation routing",()=>{
 it("derives current listing destination from verified source ID and state, never legacy path",()=>{
  expect(resolveProjectOperation({sourceKind:"listing",sourceId:"l-1",sourceStoreId:"s-1",businessPath:"/workbench/old"},sources)).toMatchObject({mode:"business",path:"/workbench/listing/missing?taskId=l-1"});
 });
 it("rejects listing sources lacking an explicit verified stage",()=>{
  expect(resolveProjectOperation({sourceKind:"listing",sourceId:"l-1"},sources.map(s=>s.kind==="listing"?{...s,listingStage:undefined}:s)).mode).toBe("blocked");
 });
 it("derives order, goal and analysis destinations from verified IDs",()=>{
  expect(resolveProjectOperation({sourceKind:"order",sourceId:"o-1",sourceStoreId:"s-1"},sources)).toMatchObject({mode:"business",path:"/workbench/store-orders?orderId=o-1&storeId=s-1"});
  expect(resolveProjectOperation({sourceKind:"goal",sourceId:"g-1"},sources)).toMatchObject({mode:"business",path:"/workbench/overview/goals?goalId=g-1"});
  expect(resolveProjectOperation({sourceKind:"analysis",sourceId:"store-analysis:s-1"},sources)).toMatchObject({mode:"business",path:"/workbench/overview/alerts?storeId=s-1"});
 });
 it("blocks absent, foreign, duplicated or ill-formed source IDs",()=>{
  expect(resolveProjectOperation({sourceKind:"listing",sourceId:"missing"},sources).mode).toBe("blocked");
  expect(resolveProjectOperation({sourceKind:"order",sourceId:"o-1",sourceStoreId:"other"},sources).mode).toBe("blocked");
  expect(resolveProjectOperation({sourceKind:"order",sourceId:"o-1"},[...sources,sources[0]]).mode).toBe("blocked");
  expect(resolveProjectOperation({sourceKind:"order",sourceId:"o-1"},[{...sources[0],storeId:""}]).mode).toBe("blocked");
  expect(resolveProjectOperation({sourceKind:"analysis",sourceId:"other"},[{kind:"analysis",id:"other",storeId:"s-1",state:"pending",path:"/workbench/old"}]).mode).toBe("blocked");
 });
 it("never executes a task's saved businessPath, even if it contains a printId and version",()=>{
  for(const businessPath of ["/workbench/store-products","/workbench/listing/missing?taskId=x","/workbench/tools/mine?tool=pod&tab=review&printId=POD-A&version=1","https://bad.test/","/workbench/stores?storeId=s-1"]){
   expect(resolveProjectOperation({businessPath},sources).mode).toBe("inline");
  }
 });
 it("does not guess a route from task names or an empty source",()=>{
  expect(resolveProjectOperation({name:"确认店铺经营数据权限"},sources).mode).toBe("inline");
  expect(resolveProjectOperation({name:"AI审核任务"},sources)).toMatchObject({mode:"inline",operation:"project.inspect"});
 });
});
