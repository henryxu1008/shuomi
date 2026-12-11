import {evaluationRevision} from "./evaluation-journal";
import {evaluationStepMatches} from "./evaluation-step-reference";
import {inspectExecutionRequest} from "./task-execution-preflight";
import type {DemoStoreBinding} from "./store-binding-demo";
import type {PreviewProject} from "./showcase-project-data";
import type {EvaluatableTask,EvaluationIssue,EvaluationNeed} from "./task-evaluation-gate";
import {taskEvaluationIssues,isTaskEvaluating,evaluationNeedAccepts} from "./task-evaluation-gate";
import type {ExecutionResource,ExecutionStore} from "./task-execution-preflight";
import type {ProjectSource} from "./project-operation-router";

const storeSources=new Set(["listing","order","goal","analysis","inventory","store"]);
const storeModules=new Set(["listing","cockpit","store-products","store-orders","orders","fulfillment"]);
export function projectRequiresStore(project:PreviewProject,tasks:readonly EvaluatableTask[]=[]){
 const knownRequired=(project.links??[]).some(link=>link.kind==="store"||
  link.kind==="module"&&storeModules.has(link.id))||
  tasks.some(task=>(task as EvaluatableTask&{projectRole?:string}).projectRole!=="reference"&&(Boolean(task.storeIds?.length)||storeSources.has(task.sourceKind??"")||
   (task.executionSteps??[]).some(step=>storeSources.has(step.sourceKind??""))))||
  (project.evaluationNeeds??[]).some(need=>need.kind==="store")||
  project.stages?.some(stage=>stage.storeScope==="required");
 if(knownRequired||project.storeScope==="required")return true;
 if(project.storeScope==="none")return false;
 return !project.stages?.length||project.stages.some(stage=>stage.storeScope!=="none");
}

export function projectEvaluationIssues(project:PreviewProject,tasks:readonly EvaluatableTask[],resources:readonly ExecutionResource[],stores:readonly ExecutionStore[],sources:readonly ProjectSource[],now=Date.now()):EvaluationIssue[]{
 if(project.status==="已归档"||project.status==="已完成"||project.lifecycle==="stopped")return [];
 const links=project.links??[];
 const linked=links.filter(link=>link.kind!=="store");
 const storeIds=links.filter(link=>link.kind==="store").map(link=>link.id);
 const issues:EvaluationIssue[]=[];
 if(!storeIds.length&&projectRequiresStore(project,tasks))issues.push({key:"store:required",kind:"store",title:"尚未关联目标店铺",detail:"此计划需要目标店铺或尚未明确是否可脱离店铺执行。请核对范围；涉及店铺的工作必须选择已绑定、可访问的店铺。"});
 for(const link of links.filter(link=>link.status!=="演示可引用"&&(!project.started||link.kind==="store")))
  issues.push({key:"link:"+link.kind+":"+link.id,kind:link.kind==="store"?"store":"resource",title:link.label,detail:"项目引用尚未完成配置，请在原项目中核对。"});
 if(!project.started){
  // Use the same stage-level store binding semantics as project execution.
  // A store linked to another stage must not make this stage evaluable.
  for(const [index,stage] of (project.stages??[]).entries()){
   if(stage.storeScope==="required"&&storeIds.length&&!storeIds.some(id=>!stage.resourceIds||stage.resourceIds.includes(id)))
    issues.push({key:"store:stage:"+index,kind:"store",title:stage.title+" · 尚未关联目标店铺",detail:"本步骤需要店铺，请在原项目中为该步骤关联有权限的店铺。"});
  }
  if(!project.stages?.length||project.stages.some(stage=>!stage.title.trim()||!stage.detail.trim()))
   issues.push({key:"plan:required",kind:"source",title:"项目计划尚未完整",detail:"请补齐任务名称与执行要求。"});
  issues.push(...taskEvaluationIssues({id:project.id,name:project.name,state:"pending",storeIds,resourceRefs:linked.map(link=>({id:link.id,kind:link.kind})),evaluationNeeds:project.evaluationNeeds,evaluationRequired:Boolean(project.evaluationRequired||project.evaluationCheckedAt)},resources,stores,sources,now));
 }else{
  issues.push(...taskEvaluationIssues({id:project.id,name:project.name,state:"pending",storeIds,resourceRefs:[]},resources,stores,sources,now));
  // Once started, the individual unfinished tasks own their live input references.
  // The project plan remains a historical record; completed task dependencies do not block continuation.
  for(const task of tasks){
   if((task as EvaluatableTask&{projectRole?:string}).projectRole==="reference")continue;
   const own=taskEvaluationIssues(task,resources,stores,sources,now);
   issues.push(...own.map(issue=>({...issue,key:task.id+":"+issue.key,title:task.name+" · "+issue.title})));
   if(isTaskEvaluating(task,own)&&!own.length)issues.push({key:task.id+":review",kind:"source",title:task.name+" · 等待重新评估",detail:"请打开该任务详情完成条件复核。"});
  }
 }
 return issues;
}
export function isProjectEvaluating(project:PreviewProject,issues:readonly EvaluationIssue[]){
 return project.status!=="已归档"&&project.status!=="已完成"&&project.lifecycle!=="stopped"&&project.lifecycle!=="paused"&&(Boolean(project.evaluationRequired)||issues.length>0);
}

export function markProjectEvaluationRequired(project:PreviewProject,issues:readonly EvaluationIssue[],now=Date.now()):PreviewProject{
 if(project.evaluationRequired||!issues.length||!isProjectEvaluating(project,issues))return project;
 return {...project,...evaluationRevision(project,issues,"condition-change",new Date(now).toISOString()),updated:now};
}

/** A project requirement must persist even when the planner has not selected a resource ID. */
export function projectEvaluationNeeds(requested:readonly {kind:"knowledge"|"skill"|"report";name:string}[],links:NonNullable<PreviewProject["links"]>):EvaluationNeed[]{
 return requested.map((row,index)=>{const match=links.find(l=>l.kind===row.kind&&l.label===row.name&&l.status==="演示可引用");return {key:"project-need-"+index,kind:row.kind,name:row.name,reason:"用于完成原项目目标及相关任务，须核验适用范围和版本。",resourceId:match?.id,resourceKind:match?.kind}});
}
export function projectEvaluationResourcePath(projectId:string,need:EvaluationNeed){
 if(!["knowledge","skill","report"].includes(need.kind))return undefined;
 return "/workbench/ai/chat/new?preview=1&"+need.kind+"Mode=create&evaluationProjectId="+encodeURIComponent(projectId)+"&evaluationNeedKey="+encodeURIComponent(need.key);
}
/** Only attach to the same unfinished, unstarted plan; started tasks need a
 * task-scoped change, never silently replace a frozen execution plan. */
export function attachProjectEvaluationResource(project:PreviewProject,key:string,resource:ExecutionResource&{version?:string}):PreviewProject|null{
 const replacement=(project.links??[]).find(l=>key==="replace:"+l.kind+":"+l.id&&["knowledge","skill","report"].includes(l.kind));
 const need:EvaluationNeed|undefined=project.evaluationNeeds?.find(n=>n.key===key)??(replacement?{key,kind:replacement.kind as "knowledge"|"skill"|"report",name:replacement.label,reason:"原引用失效",replaceResourceId:replacement.id,replaceResourceKind:replacement.kind}:undefined);
 if(!need||project.started||project.status==="已归档"||project.status==="已完成"||project.lifecycle==="stopped"||!evaluationNeedAccepts(need,resource)||!["knowledge","skill","report"].includes(resource.kind))return null;
 const link:NonNullable<PreviewProject["links"]>[number]={kind:resource.kind as "knowledge"|"skill"|"report",id:resource.id,label:resource.name,status:"演示可引用",path:resource.path,version:resource.version,note:"评估补齐，待重新评估"};
 const replacedId=need.replaceResourceId??(need.resourceId!==link.id?need.resourceId:undefined);
 const links=[...(project.links??[]).filter(l=>(l.id!==link.id||l.kind!==link.kind)&&!(replacedId&&l.id===replacedId&&l.kind===link.kind)),link];
 const stages=project.stages??[];
 const match=(stage:typeof stages[number])=>evaluationStepMatches(stage.title+" "+stage.detail,need.name,resource.name);
 const specific=stages.some(match);
 return {...project,evaluationRequired:true,evaluationAwaitingConfirmation:false,evaluationConfirmedAt:undefined,evaluationNeeds:(project.evaluationNeeds??[]).map(n=>n.key===key||Boolean(replacedId&&n.resourceId===replacedId&&n.resourceKind===link.kind)?{...n,resourceId:link.id,resourceKind:link.kind}:n),links,resources:links.map(l=>l.label),stages:stages.map(stage=>{const prior=stage.resourceIds??(project.links??[]).map(l=>l.id);return {...stage,resourceIds:[...new Set([...prior.filter(id=>id!==replacedId),...(Boolean(replacedId&&prior.includes(replacedId))||!specific||match(stage)?[link.id]:[])])]}}),updated:Date.now()};
}

/** Attach verified existing stores before project start, never rewrite execution history. */
export function attachProjectEvaluationStores(project:PreviewProject,ids:string[],stores:readonly DemoStoreBinding[]):PreviewProject|null{
 if(project.started||project.status==="已完成"||project.status==="已归档"||project.lifecycle==="stopped"||project.lifecycle==="paused"||!ids.length)return null;
 const unique=[...new Set(ids)],picked=unique.map(id=>stores.find(s=>s.id===id));
 if(picked.some(s=>!s)||!inspectExecutionRequest({storeIds:unique},[],stores,{executorAvailable:true}).allowed)return null;
 const oldStoreIds=(project.links??[]).filter(l=>l.kind==="store").map(l=>l.id);
 const links:NonNullable<PreviewProject["links"]>=[...(project.links??[]).filter(l=>l.kind!=="store"),...picked.map(s=>({kind:"store" as const,id:s!.id,label:s!.name+" · "+s!.region,status:"演示可引用" as const,path:"/workbench/stores?storeId="+encodeURIComponent(s!.id)}))];
 return {...project,links,scope:picked.map(s=>s!.name+" · "+s!.region).join("、"),resources:links.map(l=>l.label),stages:project.stages?.map(stage=>({...stage,resourceIds:[...new Set([...(stage.resourceIds??(project.links??[]).map(l=>l.id)).filter(id=>!oldStoreIds.includes(id)),...unique])]})),evaluationRequired:true,evaluationAwaitingConfirmation:false,evaluationConfirmedAt:undefined,updated:Date.now()};
}
