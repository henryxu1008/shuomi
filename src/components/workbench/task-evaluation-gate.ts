import {inspectExecutionRequest,type ExecutionRequest,type ExecutionResource,type ExecutionStore} from "./task-execution-preflight";
import {taskExecutionSteps,type TaskWithExecutionSteps} from "./task-execution-steps";
import {resolveProjectOperation,type ProjectRouteInput,type ProjectSource} from "./project-operation-router";

export type EvaluatableTask=TaskWithExecutionSteps&ExecutionRequest&ProjectRouteInput&{archivedAt?:number;evaluationRequired?:boolean};
export type EvaluationIssue={key:string;title:string;detail:string;kind:"source"|"resource"|"store"|"executor"};
/** Only current verified records can authorize a business operation. Historical
 * results remain immutable; a preview is not an authenticated executor. */
export function taskEvaluationIssues(task:EvaluatableTask,resources:readonly ExecutionResource[],stores:readonly ExecutionStore[],sources:readonly ProjectSource[],now=Date.now()):EvaluationIssue[]{
 if(task.archivedAt||task.state==="completed")return [];
 const issues:EvaluationIssue[]=[];
 const steps=taskExecutionSteps(task);
 for(const step of steps){
  if(step.state==="completed")continue;
  if(step.sourceRequired||step.sourceKind||step.sourceId){
   const route=resolveProjectOperation(step,sources);
   if(route.mode!=="business"||!step.sourceKind||!step.sourceId)
    issues.push({key:"source:"+step.id,title:step.title+" · 业务记录待核验",detail:route.reason||"需要关联可访问的原业务记录及准确 ID。",kind:"source"});
  }
 }
 if(task.businessPath&&!task.sourceKind&&!steps.some(step=>step.sourceKind&&step.sourceId))
  issues.push({key:"source:legacy",title:"原业务入口需要重新确认",detail:"旧链接不能作为执行入口。请重新规划并关联实际业务记录。",kind:"source"});
 const check=inspectExecutionRequest(task,resources,stores,{now});
 for(const f of check.findings){
  if((f.kind==="resource"&&f.status==="missing")||(f.kind==="store"&&f.status==="blocked"))
   issues.push({key:f.kind+":"+f.id,title:f.label,detail:f.detail,kind:f.kind as "resource"|"store"});
 }
 if(task.evaluationRequired&&!task.sourceKind&&!steps.some(step=>step.sourceKind&&step.sourceId)&&check.findings.some(f=>f.kind==="executor"&&f.status==="blocked"))
  issues.push({key:"executor",title:"执行服务尚未接入",detail:"本地演示无法验证真实模型、工具或调度执行能力，不能确认执行。",kind:"executor"});
 return issues;
}
export function isTaskEvaluating(task:EvaluatableTask,issues:readonly EvaluationIssue[]){
 return !task.archivedAt&&task.state!=="completed"&&(Boolean(task.evaluationRequired)||issues.length>0);
}
