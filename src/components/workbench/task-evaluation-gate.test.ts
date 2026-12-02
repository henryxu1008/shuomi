import {describe,it,expect} from "vitest";
import {taskEvaluationIssues,isTaskEvaluating,type EvaluatableTask} from "./task-evaluation-gate";
const base:EvaluatableTask={id:"task",name:"核对商品",state:"pending",executionSteps:[{id:"step",title:"核对商品",state:"pending",sourceRequired:true}]};
describe("task evaluation gate",()=>{
 it("holds tasks with missing exact business sources",()=>{
  const issues=taskEvaluationIssues(base,[],[],[]);
  expect(issues).toEqual([expect.objectContaining({kind:"source",key:"source:step"})]);
  expect(isTaskEvaluating(base,issues)).toBe(true);
 });
 it("holds deleted resource references",()=>{
  expect(taskEvaluationIssues({...base,executionSteps:[],resourceIds:["deleted"]},[],[],[])).toEqual([expect.objectContaining({kind:"resource"})]);
 });
 it("does not rewrite historical completed records",()=>{
  const task={...base,state:"completed" as const,evaluationRequired:true};
  expect(taskEvaluationIssues(task,[],[],[])).toEqual([]);
  expect(isTaskEvaluating(task,[])).toBe(false);
 });
 it("does not mark the preview executor ready",()=>{
  expect(taskEvaluationIssues({...base,executionSteps:[],evaluationRequired:true},[],[],[])).toEqual([expect.objectContaining({kind:"executor"})]);
 });
 it("accepts a verified business source without relying on old links",()=>{
  const task={...base,evaluationRequired:true,sourceKind:"store",sourceId:"store:abc",sourceStoreId:"abc",executionSteps:[{id:"step",title:"核对",state:"pending" as const,sourceRequired:true,sourceKind:"store",sourceId:"store:abc",sourceStoreId:"abc"}]};
  expect(taskEvaluationIssues(task,[],[],[{kind:"store",id:"store:abc",storeId:"abc",path:"/old",state:"pending"}])).toEqual([]);
 });
});
