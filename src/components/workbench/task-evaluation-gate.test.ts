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

it("retains unmet explicit needs even when no resource ID was originally selected",()=>{
 const task:EvaluatableTask={...base,executionSteps:[],evaluationNeeds:[{key:"skill",kind:"skill",name:"标题优化",reason:"需要技能"}]};
 expect(taskEvaluationIssues(task,[],[],[])).toEqual([expect.objectContaining({key:"need:skill"})]);
 const resource={id:"skill1",name:"标题优化",kind:"skill",available:true,capability:"invoke" as const};
 const bound:EvaluatableTask={...task,resourceRefs:[{id:"skill1",kind:"skill"}],evaluationNeeds:[{...task.evaluationNeeds![0],resourceId:"skill1",resourceKind:"skill"}]};
 expect(taskEvaluationIssues(bound,[resource],[],[])).toEqual([]);
});
