import {describe,it,expect} from "vitest";
import {resolveProjectOperation} from "./project-operation-router";
const sources=[{kind:"order",id:"o-1",storeId:"s-1",path:"/workbench/store-orders?orderId=o-1&storeId=s-1",state:"pending"},{kind:"listing",id:"l-1",storeId:"s-1",path:"/workbench/listing/missing?taskId=l-1",state:"revision"},{kind:"analysis",id:"a-1",storeId:"s-1",path:"/workbench/overview/alerts?storeId=s-1",state:"pending"}];
describe("registered project operations",()=>{
 it("resolves live source records rather than stale task paths",()=>{
  const result=resolveProjectOperation({sourceKind:"listing",sourceId:"l-1",sourceStoreId:"s-1",businessPath:"/wrong"},sources);
  expect(result).toMatchObject({operation:"listing.review",mode:"business",path:"/workbench/listing/missing?taskId=l-1"});
 });
 it("routes order fulfillment only with correct source store",()=>{
  expect(resolveProjectOperation({sourceKind:"order",sourceId:"o-1",sourceStoreId:"s-1"},sources).mode).toBe("business");
  expect(resolveProjectOperation({sourceKind:"order",sourceId:"o-1",sourceStoreId:"s-other"},sources).mode).toBe("blocked");
 });
 it("blocks stale, foreign and unknown paths",()=>{
  expect(resolveProjectOperation({sourceKind:"listing",sourceId:"gone"},sources).mode).toBe("blocked");
  expect(resolveProjectOperation({businessPath:"https://evil.test/"},sources).mode).toBe("blocked");
  expect(resolveProjectOperation({businessPath:"/workbench/ai/tasks"},sources).mode).toBe("blocked");
 });
 it("keeps store checks and tasks without source inside the project",()=>{
  expect(resolveProjectOperation({name:"确认店铺经营数据权限",businessPath:"/workbench/stores?storeId=s-1"},sources).mode).toBe("inline");
  expect(resolveProjectOperation({name:"经营诊断",businessPath:"/workbench/cockpit"},sources).mode).toBe("inline");
  expect(resolveProjectOperation({name:"AI任务"},sources).mode).toBe("inline");
 });
 it("does not send a task to a generic business page without its actual record",()=>{
  expect(resolveProjectOperation({businessPath:"/workbench/store-products"},sources).mode).toBe("inline");
  expect(resolveProjectOperation({businessPath:"/workbench/listing/missing"},sources).mode).toBe("inline");
  expect(resolveProjectOperation({businessPath:"/workbench/tools/mine?tool=pod&tab=review"},sources).mode).toBe("inline");
  expect(resolveProjectOperation({businessPath:"/workbench/tools/mine?tool=pod&tab=review&printId=POD-A&version=1"},sources)).toMatchObject({mode:"business",operation:"pod.review"});
 });
 it("uses current business-source destination for analysis",()=>{
  expect(resolveProjectOperation({sourceKind:"analysis",sourceId:"a-1"},sources)).toMatchObject({mode:"business",path:"/workbench/overview/alerts?storeId=s-1"});
 });
});