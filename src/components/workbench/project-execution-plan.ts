"use client";
import {readPreviewProjects,savePreviewProject,type PreviewProject} from "./showcase-project-data";
import {readShowcaseTaskCenterTasks,saveShowcaseTaskCenterTasks,type ShowcaseTask} from "./showcase-task-center";

/** Fixed plan order; never sort a project by urgency or task status. */
export function orderedProjectTasks<T extends {sequence?:number;state:string;sourceKind?:string}>(tasks:readonly T[]):T[]{
 return tasks.map((task,index)=>({task,index})).sort((a,b)=>
  (a.task.sequence??a.index)-(b.task.sequence??b.index)||a.index-b.index).map(x=>x.task);
}
export function isFiniteExecutionTask(task:{state:string;sourceKind?:string}){
 return task.state!=="scheduled"&&task.sourceKind!=="goal"&&task.sourceKind!=="analysis";
}
export function firstIncompleteTaskIndex<T extends {state:string;sourceKind?:string}>(tasks:readonly T[]):number{
 return tasks.findIndex(task=>isFiniteExecutionTask(task)&&task.state!=="completed");
}
/** Freeze AI-proposed stages and linked resources when the user confirms the project plan. */
export function confirmPlannedProject(org:string,member:string,id:string):{ok:boolean;message:string}{
 const project=readPreviewProjects(org,member).find(p=>p.id===id);
 if(!project||project.status==="已归档")return {ok:false,message:"项目不存在或已经归档"};
 if(project.started)return {ok:false,message:"执行计划已经确认，不能在执行中反复修改"};
 const stages=project.stages??[];
 if(!stages.length)return {ok:false,message:"请先让硕米 AI 规划任务步骤，再确认启动"};
 const all=readShowcaseTaskCenterTasks(org,member);
 const prior=all.filter(task=>task.projectId===id);
 // Do not overwrite or duplicate an existing task, including a task with an in-flight result.
 const inserted:ShowcaseTask[]=stages.map((stage,index)=>({
  id:"project-step:"+id+":"+(index+1),projectId:id,sequence:index+1,
  name:stage.title,description:stage.detail,
  scope:project.scope||"通用项目",state:"pending" as const,progress:0,
  time:index===0?"等待第一步确认":"等待前序任务完成",
  createdAt:new Date().toISOString(),
  storeIds:(project.links??[]).filter(x=>x.kind==="store").map(x=>x.id),
  resourceIds:(project.links??[]).filter(x=>x.kind!=="store").map(x=>x.id)
 })).filter(task=>!prior.some(old=>old.id===task.id));
 if(inserted.length)saveShowcaseTaskCenterTasks(org,member,[...all,...inserted]);
 savePreviewProject({...project,started:true,status:"进行中",milestone:stages[0].title,updated:Date.now()},org,member);
 return {ok:true,message:"执行计划已确认，已按顺序建立 "+stages.length+" 个任务；业务操作仍由原业务模块负责"};
}
