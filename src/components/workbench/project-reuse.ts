"use client";
import {orderedProjectTasks,isFiniteExecutionTask} from "./project-step-order";
import type {DemoProjectTask,PreviewProject,ProjectStage} from "./showcase-project-data";

/** New project and execution identity: never reset a completed project or reuse its task IDs. */
export function prepareProjectReuse(source:PreviewProject,tasks:readonly DemoProjectTask[],existing:readonly PreviewProject[],mode:"rerun"|"copy",newId:string,now:number):PreviewProject{
 const sameOrigin=source.sourceProjectId??source.id;
 const rounds=existing.filter(p=>p.id===sameOrigin||p.sourceProjectId===sameOrigin).map(p=>p.executionRound??1);
 const round=Math.max(1,...rounds)+1;
 const priorStages=source.started
  ?orderedProjectTasks(tasks.filter(isFiniteExecutionTask)).map(task=>({
   title:task.name,detail:task.description||"",state:"待开始" as const,
   resourceIds:[...new Set([...(task.storeIds??[]),...(task.resourceIds??[])])]
  }))
  :(source.stages??[]).map(stage=>({title:stage.title,detail:stage.detail,state:"待开始" as const,resourceIds:[...(stage.resourceIds??[])]}));
 const stages:ProjectStage[]=priorStages.length?priorStages:(source.stages??[]).map(stage=>({...stage,state:"待开始" as const,resourceIds:[...(stage.resourceIds??[])]}));
 return {
  id:newId,sourceProjectId:sameOrigin,reuseMode:mode,executionRound:mode==="rerun"?round:undefined,
  name:mode==="rerun"?source.name+" · 第"+round+"次执行":source.name+"（副本）",
  goal:source.goal,scope:source.scope,category:source.category,
  milestone:stages[0]?.title??"核对项目计划",progress:0,status:"进行中",updated:now,visited:now,
  reports:[],resources:[...source.resources],template:source.template,group:source.group,
  links:(source.links??[]).map(link=>({...link})),stages,
  started:false,duration:source.duration,expectedOutcomes:[...(source.expectedOutcomes??[])]
 };
}
