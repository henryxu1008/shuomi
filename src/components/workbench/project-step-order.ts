import {verifiedLocalTaskArtifact,type LocalTaskArtifact,type LocalProductRef} from "./task-local-outcome";
export type ProjectOutputKind=LocalTaskArtifact["kind"]|"business-source";
export type ProjectBusinessEvidence={kind:string;id:string;storeId:string;version:string;milestone?:string;demo:true};
export type ProjectStepProof={localArtifact?:LocalTaskArtifact;selectedProducts?:LocalProductRef[];projectOutput?:ProjectOutputKind;previousOutputTaskId?:string;sourceKind?:string;sourceId?:string;sourceStoreId?:string;sourceMilestone?:string;sourceEvidence?:ProjectBusinessEvidence};
type OrderedTask=ProjectStepProof&{id?:string;projectId?:string;projectRole?:"planned"|"reference"|"remediation";sequence?:number;state:string;planId?:string;evaluationRequired?:boolean;evaluationAwaitingConfirmation?:boolean};
export function projectStepArtifact(task:OrderedTask):LocalTaskArtifact|ProjectBusinessEvidence|undefined{
 if(task.state!=="completed"||task.evaluationRequired||task.evaluationAwaitingConfirmation||!task.id)return;
 if(task.sourceKind||task.sourceId||task.sourceMilestone||task.projectOutput==="business-source"){
  const proof=task.sourceEvidence;
  return proof?.demo===true&&proof.kind===task.sourceKind&&proof.id===task.sourceId&&(task.sourceStoreId!==undefined&&proof.storeId===task.sourceStoreId)&&
   (!task.sourceMilestone||proof.milestone===task.sourceMilestone)&&typeof proof.version==="string"&&proof.version.trim()?proof:undefined;
 }
 const artifact=verifiedLocalTaskArtifact({id:task.id,localArtifact:task.localArtifact,selectedProducts:task.selectedProducts});
 return artifact&&(!task.projectOutput||artifact.kind===task.projectOutput)?artifact:undefined;
}
export function projectStepInput(task:OrderedTask,tasks:readonly OrderedTask[]){
 if(!task.previousOutputTaskId)return;
 const prior=tasks.filter(row=>row.id===task.previousOutputTaskId&&row.projectId===task.projectId&&isFiniteExecutionTask(row)&&
  (row.sequence??0)<(task.sequence??0));
 return prior.length===1?projectStepArtifact(prior[0]):undefined;
}
export function isProjectStepComplete(task:OrderedTask,tasks:readonly OrderedTask[]=[]):boolean{
 if(task.state!=="completed"||task.evaluationRequired||task.evaluationAwaitingConfirmation)return false;
 const artifact=projectStepArtifact(task);
 if((task.projectOutput||task.sourceKind||task.sourceId||task.sourceMilestone||task.localArtifact)&&!artifact)return false;
 if(task.previousOutputTaskId){
  const input=projectStepInput(task,tasks);
  if(!input)return false;
  if(artifact&&"items" in artifact&&"items" in input){
   if(artifact.items.length!==input.items.length)return false;
   const sameSet=artifact.items.every(item=>input.items.some(prior=>{
    if(item.status!=="ready"||prior.status!=="ready"||
     item.batchId!==prior.batchId||item.productId!==prior.productId||item.sourceVersion!==prior.sourceVersion||
     item.input?.taskId!==input.taskId||item.input?.sourceVersion!==prior.sourceVersion)return false;
    const title=prior.titleApproval??prior.input?.adoptedTitle;
    const inherited=item.input?.adoptedTitle;
    if(!title||!inherited)return !title&&!inherited;
    return title.taskId===inherited.taskId&&title.batchId===inherited.batchId&&title.productId===inherited.productId&&
     title.sourceVersion===inherited.sourceVersion&&title.value===inherited.value&&title.acceptedAt===inherited.acceptedAt;
   }));
   if(!sameSet)return false;
  }
 }
 return true;
}
/** Pure project task ordering; no business data writes or UI dependencies. */
export function orderedProjectTasks<T extends {sequence?:number;state:string;sourceKind?:string;planId?:string}>(tasks:readonly T[]):T[]{
 return tasks.map((task,index)=>({task,index})).sort((a,b)=>
  (a.task.sequence??a.index)-(b.task.sequence??b.index)||a.index-b.index).map(x=>x.task);
}
export function isFiniteExecutionTask(task:OrderedTask){
 return task.projectRole!=="reference"&&task.state!=="scheduled"&&!task.planId&&!(task.sequence===undefined&&(task.sourceKind==="goal"||task.sourceKind==="analysis"));
}
export function firstIncompleteTaskIndex<T extends OrderedTask>(tasks:readonly T[]):number{
 return tasks.findIndex(task=>isFiniteExecutionTask(task)&&!isProjectStepComplete(task,tasks));
}

/** One predictable task-position label instead of free-form milestone names. */
export function projectTaskPositionLabel(
 tasks:readonly OrderedTask[],
 started:boolean,
 plannedSteps:number,
 archived=false
):string{
 const executable=orderedProjectTasks(tasks.filter(isFiniteExecutionTask));
 const total=executable.length||plannedSteps;
 if(!total)return archived?"已归档":"尚未规划任务";
 if(!started)return "待启动任务一";
 if(executable.length&&executable.every(task=>isProjectStepComplete(task,executable)))return "全部任务已完成";
 const current=firstIncompleteTaskIndex(executable);
 const index=current>=0?current:0;
 const number=["一","二","三","四","五","六","七","八","九","十"][index]??String(index+1);
 return "正在执行任务"+number;
}

/** Preserve the actual source status, but only count the uninterrupted completed
 * prefix as project progress. A later source result is evidence, not permission
 * to skip an earlier step or a new evaluation. */
export function projectSequentialProgress<T extends OrderedTask&{id:string}>(tasks:readonly T[]){
 const ordered=orderedProjectTasks(tasks.filter(isFiniteExecutionTask));
 const first=ordered.findIndex(t=>!isProjectStepComplete(t,ordered));
 const completed=first<0?ordered.length:first;
 return {ordered,completed,current:ordered[completed],blockedIds:new Set(ordered.slice(completed+1).map(t=>t.id))};
}
