"use client";
import {readPreviewProjects,savePreviewProject,type PreviewProject} from "./showcase-project-data";
import {readShowcaseTaskCenterTasks,saveShowcaseTaskCenterTasks,type ShowcaseTask} from "./showcase-task-center";

export {orderedProjectTasks,isFiniteExecutionTask,firstIncompleteTaskIndex} from "./project-step-order";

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
 const inserted=stages.map<ShowcaseTask>((stage,index)=>({
  id:"project-step:"+id+":"+(index+1),projectId:id,sequence:index+1,
  demoScenario:/杯子选品|杯子品牌/.test(project.goal||project.name)?"cups-project":/亚马逊.*T恤商品优化/.test(project.goal||project.name)?"amazon-project":undefined,
  name:stage.title,description:stage.detail,
  scope:project.scope||"通用项目",state:"pending" as const,progress:0,
  time:index===0?"等待第一步确认":"等待前序任务完成",
  createdAt:new Date().toISOString(),
  storeIds:(project.links??[]).filter(x=>x.kind==="store"&&(!stage.resourceIds||stage.resourceIds.includes(x.id))).map(x=>x.id),
  resourceIds:(project.links??[]).filter(x=>x.kind!=="store"&&(!stage.resourceIds||stage.resourceIds.includes(x.id))).map(x=>x.id)
 })).filter(task=>!prior.some(old=>old.id===task.id));
 if(inserted.length)saveShowcaseTaskCenterTasks(org,member,[...all,...inserted]);
 savePreviewProject({...project,started:true,status:"待确认",milestone:stages[0].title,updated:Date.now()},org,member);
 return {ok:true,message:"项目计划已确认，已按顺序建立 "+stages.length+" 个待确认任务；尚未调用模型、技能或平台接口。业务操作由原业务模块负责"};
}
