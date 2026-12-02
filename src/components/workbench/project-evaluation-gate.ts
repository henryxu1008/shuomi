import {evaluationRevision} from "./evaluation-journal";
import type {PreviewProject} from "./showcase-project-data";
import type {EvaluatableTask,EvaluationIssue} from "./task-evaluation-gate";
import {taskEvaluationIssues,isTaskEvaluating} from "./task-evaluation-gate";
import type {ExecutionResource,ExecutionStore} from "./task-execution-preflight";
import type {ProjectSource} from "./project-operation-router";

export function projectEvaluationIssues(project:PreviewProject,tasks:readonly EvaluatableTask[],resources:readonly ExecutionResource[],stores:readonly ExecutionStore[],sources:readonly ProjectSource[],now=Date.now()):EvaluationIssue[]{
 if(project.status==="已归档"||project.status==="已完成"||project.lifecycle==="stopped")return [];
 const links=project.links??[];
 const linked=links.filter(link=>link.kind!=="store");
 const storeIds=links.filter(link=>link.kind==="store").map(link=>link.id);
 const issues:EvaluationIssue[]=[];
 if(!storeIds.length)issues.push({key:"store:required",kind:"store",title:"尚未关联目标店铺",detail:"项目必须选择店铺中心已绑定且可访问的店铺。"});
 for(const link of links.filter(link=>link.status!=="演示可引用"))
  issues.push({key:"link:"+link.kind+":"+link.id,kind:link.kind==="store"?"store":"resource",title:link.label,detail:"项目引用尚未完成配置，请在原项目中核对。"});
 if(!project.started){
  if(!project.stages?.length||project.stages.some(stage=>!stage.title.trim()||!stage.detail.trim()))
   issues.push({key:"plan:required",kind:"source",title:"项目计划尚未完整",detail:"请补齐任务名称与执行要求。"});
  issues.push(...taskEvaluationIssues({id:project.id,name:project.name,state:"pending",storeIds,resourceRefs:linked.map(link=>({id:link.id,kind:link.kind})),evaluationRequired:Boolean(project.evaluationRequired||project.evaluationCheckedAt)},resources,stores,sources,now));
 }else{
  issues.push(...taskEvaluationIssues({id:project.id,name:project.name,state:"pending",storeIds,resourceRefs:linked.map(link=>({id:link.id,kind:link.kind}))},resources,stores,sources,now));
  for(const task of tasks){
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
