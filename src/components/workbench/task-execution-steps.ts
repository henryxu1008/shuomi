/**
 * A single execution-step contract shared by task and project readers.
 * Old tasks retain their original task-level source as exactly ONE legacy step.
 * Never derive speculative business steps from the task description.
 */
import {resolveProjectOperation,type ProjectRoute,type ProjectSource} from "./project-operation-router";

export type ExecutionStepState="pending"|"revision"|"scheduled"|"running"|"completed"|"errors";
export type ExecutionStepRecord={
 id:string;
 title:string;
 detail?:string;
 state:ExecutionStepState;
 sourceRequired?:boolean;
 sourceKind?:string;
 sourceId?:string;
 sourceStoreId?:string;
 resourceVersionIds?:Array<{kind:"knowledge"|"skill"|"report";id:string;version:number}>;
 startedAt?:string;
 completedAt?:string;
 result?:string;
 logs?:Array<{at:string;event:string;sourceRecordId?:string}>;
};
export type TaskWithExecutionSteps={
 id:string;name:string;description?:string;state:ExecutionStepState;
 sourceKind?:string;sourceId?:string;sourceStoreId?:string;
 result?:string;startedAt?:string;executionSteps?:ExecutionStepRecord[];
};

export function taskExecutionSteps(task:TaskWithExecutionSteps):ExecutionStepRecord[]{
 if(Array.isArray(task.executionSteps)&&task.executionSteps.length){
  return task.executionSteps.map(step=>({...step}));
 }
 return [{
  id:task.id+":primary",title:task.name,detail:task.description,state:task.state,
  sourceKind:task.sourceKind,sourceId:task.sourceId,sourceStoreId:task.sourceStoreId,
  result:task.result,startedAt:task.startedAt
 }];
}
export function stepProgress(steps:readonly ExecutionStepRecord[]){
 return {completed:steps.filter(s=>s.state==="completed").length,total:steps.length};
}
export function activeTaskStep(steps:readonly ExecutionStepRecord[]):ExecutionStepRecord|undefined{
 return steps.find(step=>step.state!=="completed");
}
/** Same route lookup for every "去处理" in Project Center and Task Center. */
export function resolveTaskStepOperation(task:TaskWithExecutionSteps,stepId:string,sources:readonly ProjectSource[]):ProjectRoute{
 const steps=taskExecutionSteps(task);
 const index=steps.findIndex(s=>s.id===stepId);
 if(index<0)return {operation:"project.inspect",mode:"blocked",label:"核对步骤",reason:"执行步骤不存在或已更新"};
 const step=steps[index];
 if(steps.slice(0,index).some(s=>s.state!=="completed"))
  return {operation:"project.inspect",mode:"blocked",label:"按顺序执行",reason:"上一步尚未完成，不能跳步处理"};
 if(step.sourceRequired&&(!step.sourceKind||!step.sourceId))return {operation:"project.inspect",mode:"blocked",label:"补齐来源",reason:"本步骤缺少可核验的原业务记录，请先绑定店铺、商品、SKU、订单或审核记录。"};
 if(step.state==="completed")
  return {operation:"project.inspect",mode:"blocked",label:"已完成步骤",reason:"已完成的步骤为只读，不能重复处理"};
 return resolveProjectOperation({
  sourceKind:step.sourceKind,sourceId:step.sourceId,sourceStoreId:step.sourceStoreId
 },sources);
}
