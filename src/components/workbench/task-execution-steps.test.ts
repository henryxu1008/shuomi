import {describe,it,expect} from "vitest";
import {activeTaskStep,resolveTaskStepOperation,stepProgress,taskExecutionSteps,type TaskWithExecutionSteps} from "./task-execution-steps";

const task:TaskWithExecutionSteps={id:"task-a",name:"核查库存",description:"检查 SKU",state:"errors",sourceKind:"inventory",sourceId:"stock:store-a:PID:SKU",sourceStoreId:"store-a"};
const source={kind:"inventory",id:"stock:store-a:PID:SKU",storeId:"store-a",platformProductId:"PID",sku:"SKU",path:"/workbench/legacy",state:"errors"};
describe("shared project and task execution step trace",()=>{
 it("shows a single factual fallback step for old tasks, not invented AI steps",()=>{
  const steps=taskExecutionSteps(task);
  expect(steps).toHaveLength(1);
  expect(steps[0]).toMatchObject({id:"task-a:primary",title:"核查库存",state:"errors",sourceId:task.sourceId});
  expect(stepProgress(steps)).toEqual({completed:0,total:1});
 });
 it("uses the same verified route to the specific source record",()=>{
  const step=taskExecutionSteps(task)[0];
  expect(resolveTaskStepOperation(task,step.id,[source])).toMatchObject({mode:"business",operation:"inventory.review"});
  expect(resolveTaskStepOperation(task,step.id,[]).mode).toBe("blocked");
  expect(resolveTaskStepOperation(task,step.id,[{...source,storeId:"other"}]).mode).toBe("blocked");
 });
 it("blocks a later action until earlier step is complete and locks completed step",()=>{
  const steps=[{id:"one",title:"读取数据",state:"running" as const},{id:"two",title:"处理异常",state:"errors" as const,sourceKind:"inventory",sourceId:source.id,sourceStoreId:source.storeId}];
  const current={...task,executionSteps:steps};
  expect(activeTaskStep(taskExecutionSteps(current))?.id).toBe("one");
  expect(resolveTaskStepOperation(current,"two",[source])).toMatchObject({mode:"blocked"});
  const done={...task,executionSteps:[{...steps[0],state:"completed" as const},steps[1]]};
  expect(resolveTaskStepOperation(done,"one",[source]).mode).toBe("blocked");
  expect(resolveTaskStepOperation(done,"two",[source]).mode).toBe("business");
 });
 it("maintains separately recorded step states and logs",()=>{
  const steps=[{id:"a",title:"已核对",state:"completed" as const,logs:[{at:"2026-12-02",event:"读取业务回执"}]},{id:"b",title:"待确认",state:"pending" as const}];
  const values=taskExecutionSteps({...task,executionSteps:steps});
  expect(stepProgress(values)).toEqual({completed:1,total:2});
  expect(values[0].logs?.[0].event).toBe("读取业务回执");
 });
});
