import {evaluationRevision,type EvaluationJournalOwner} from "./evaluation-journal";
import {inspectExecutionRequest,type ExecutionRequest,type ExecutionResource,type ExecutionStore} from "./task-execution-preflight";
import {taskExecutionSteps,type TaskWithExecutionSteps} from "./task-execution-steps";
import {resolveProjectOperation,type ProjectRouteInput,type ProjectSource} from "./project-operation-router";

export type EvaluationNeed={key:string;kind:"knowledge"|"skill"|"report"|"data"|"store";name:string;reason:string;resourceId?:string;resourceKind?:string;replaceResourceId?:string;replaceResourceKind?:string};
export type EvaluatableTask=TaskWithExecutionSteps&ExecutionRequest&ProjectRouteInput&{archivedAt?:number;evaluationRequired?:boolean;evaluationNeeds?:EvaluationNeed[];resourceSnapshots?:{id:string;kind:string;name:string;version:number}[]}&EvaluationJournalOwner;
export type EvaluationIssue={key:string;title:string;detail:string;kind:"source"|"resource"|"store"|"executor";need?:EvaluationNeed};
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
 for(const need of task.evaluationNeeds??[]){
  const fulfilled=need.kind==="store"?Boolean(task.storeIds?.length):Boolean(need.resourceId&&need.resourceKind&&task.resourceRefs?.some(ref=>ref.id===need.resourceId&&ref.kind===need.resourceKind)&&resources.some(r=>r.available&&r.id===need.resourceId&&r.kind===need.resourceKind));
  if(!fulfilled)issues.push({key:"need:"+need.key,title:"待补充："+need.name,detail:need.reason,kind:need.kind==="store"?"store":"resource",need});
 }
 const activeRefs=task.resourceRefs?.length?task.resourceRefs:(task.resourceIds??[]).map(id=>({id,kind:task.resourceSnapshots?.find(s=>s.id===id)?.kind??""}));
 const replacement=(id:string,kind:string,name:string):EvaluationNeed|undefined=>["knowledge","skill","report"].includes(kind)?{key:"replace:"+kind+":"+id,kind:kind as "knowledge"|"skill"|"report",name,reason:"原引用已失效，请选择经核验的替代资源及版本。已完成步骤保留原快照。",replaceResourceId:id,replaceResourceKind:kind}:undefined;
 for(const ref of activeRefs){
  const snapshot=task.resourceSnapshots?.find(s=>s.id===ref.id&&(!ref.kind||s.kind===ref.kind));
  if(!snapshot)continue;
  const pinned=resources.some(r=>r.available&&r.kind===snapshot.kind&&((r.id===snapshot.id&&(!r.version||r.version==="V"+snapshot.version))||r.id===snapshot.id.replace(/@V\d+$/i,"")+"@V"+snapshot.version));
  if(!pinned)issues.push({key:"version:"+snapshot.kind+":"+snapshot.id,title:snapshot.name+" · V"+snapshot.version+" 不可用",detail:"原引用版本已失效；不能自动切换为最新版本。",kind:"resource",need:replacement(snapshot.id,snapshot.kind,snapshot.name)});
 }
 const check=inspectExecutionRequest(task,resources,stores,{now});
 for(const f of check.findings){
  if((f.kind==="resource"&&f.status==="missing")||(f.kind==="store"&&f.status==="blocked"))
   {const ref=activeRefs.find(r=>r.id===f.id);if(f.kind==="resource"&&issues.some(i=>i.need?.replaceResourceId===f.id))continue;issues.push({key:f.kind+":"+f.id,title:f.label,detail:f.detail,kind:f.kind as "resource"|"store",need:f.kind==="resource"&&ref?replacement(ref.id,ref.kind,task.resourceSnapshots?.find(s=>s.id===ref.id&&s.kind===ref.kind)?.name??f.label):undefined});}
 }
 if(task.evaluationRequired&&!task.sourceKind&&!steps.some(step=>step.sourceKind&&step.sourceId)&&check.findings.some(f=>f.kind==="executor"&&f.status==="blocked"))
  issues.push({key:"executor",title:"执行服务尚未接入",detail:"本地演示无法验证真实模型、工具或调度执行能力，不能确认执行。",kind:"executor"});
 return issues;
}
export function isTaskEvaluating(task:EvaluatableTask,issues:readonly EvaluationIssue[]){
 return !task.archivedAt&&task.state!=="completed"&&(Boolean(task.evaluationRequired)||issues.length>0);
}

/** A typed issue can only be resolved using an explicitly chosen, available record. */
export function evaluationNeedAccepts(need:EvaluationNeed,resource:ExecutionResource){
 return resource.available&&(need.kind==="data"?["data","batch","product"].includes(resource.kind):need.kind===resource.kind);
}
export function evaluationResourceChatPath(taskId:string,need:EvaluationNeed){
 if(!["knowledge","skill","report"].includes(need.kind))return undefined;
 return "/workbench/ai/chat/new?preview=1&"+need.kind+"Mode=create&evaluationTaskId="+encodeURIComponent(taskId)+"&evaluationNeedKey="+encodeURIComponent(need.key);
}

/** Persist re-evaluation instead of relying on a derived label that disappears
 * when a missing resource returns. Existing completed history stays untouched. */
export function markEvaluationRequired<T extends EvaluatableTask>(task:T,issues:readonly EvaluationIssue[]):T{
 if(task.archivedAt||task.state==="completed"||task.evaluationRequired||!issues.length)return task;
 return {...task,...evaluationRevision(task,issues,"condition-change")};
}

/** Resolve only a currently open issue, including a dynamically invalidated version.
 * A stale generation response must never replace a reference that was repaired
 * while the generation service was running. */
export function openEvaluationNeed(task:EvaluatableTask,key:string,resources:readonly ExecutionResource[],stores:readonly ExecutionStore[],sources:readonly ProjectSource[],now=Date.now()):EvaluationNeed|undefined{
 return taskEvaluationIssues(task,resources,stores,sources,now).find(issue=>issue.need?.key===key)?.need;
}
