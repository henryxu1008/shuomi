"use client";
import {readPreviewProjects,savePreviewProject,type ProjectStage,type ProjectResourceLink} from "./showcase-project-data";
import {readShowcaseTaskCenterTasks,saveShowcaseTaskCenterTasks,type ShowcaseTask} from "./showcase-task-center";
import type {ShowcaseUploadTask} from "./listing/showcase-upload-tasks";
import {orderedProjectTasks,isFiniteExecutionTask} from "./project-step-order";
import {suggestStageResourceIds,freezeLinkedResourceSnapshots} from "./project-execution-plan";

export type EditableProjectStep={title:string;detail:string;period:string};
export const lockedProjectTask=(task:Pick<ShowcaseTask,"state"|"result"|"sourceKind"|"sourceId"|"businessPath">)=>["completed","running","errors"].includes(task.state)||Boolean(task.result?.trim());
export const editableProjectTasks=(tasks:readonly ShowcaseTask[],projectId:string)=>orderedProjectTasks(tasks.filter(task=>task.projectId===projectId&&isFiniteExecutionTask(task)));
const normalizedDetail=(detail:string)=>detail.replace(/^按顺序\s*[·•]\s*/,"").trim();
export function validateProjectRevision(original:readonly ShowcaseTask[],steps:readonly EditableProjectStep[]):string|null{
 if(!original.length)return "当前项目没有可修改的执行任务";
 if(steps.length<original.length)return "已启动项目不能删除原有任务；可以修改后续任务，或在末尾增加新任务";
 if(steps.some(step=>!step.title.trim()||!step.detail.trim()))return "请补全所有任务名称与执行内容";
 for(let index=0;index<original.length;index++){
  const task=original[index],step=steps[index];
  if(lockedProjectTask(task)&&(task.name!==step.title.trim()||normalizedDetail(task.description)!==normalizedDetail(step.detail)))
   return "任务「"+task.name+"」已有执行记录，不能重新编排或修改其执行定义";
 }
 return null;
}
export function confirmStartedProjectRevision(org:string,member:string,projectId:string,steps:readonly EditableProjectStep[],candidateLinks?:ProjectResourceLink[],observedTasks?:readonly ShowcaseUploadTask[]):{ok:boolean;message:string}{
 const project=readPreviewProjects(org,member).find(p=>p.id===projectId);
 if(!project||!project.started||project.status==="已归档"||project.status==="已完成"||(project.lifecycle==="stopped"||project.lifecycle==="paused"))
  return {ok:false,message:"只有未结束的已启动项目可以修改后续任务"};
 const all=readShowcaseTaskCenterTasks(org,member,observedTasks);
 const ordered=editableProjectTasks(all,projectId);
 const reason=validateProjectRevision(ordered,steps);
 if(reason)return {ok:false,message:reason};
 // Preserve current resolved links unless confirmed additions have valid matching IDs.
 const links=[...(project.links??[])];
 for(const candidate of candidateLinks??[]){if(!links.some(link=>link.kind===candidate.kind&&link.id===candidate.id))links.push(candidate)}
 // Revisions must pin the exact resource content used by EACH future task.
 // Resolve and validate before persisting anything; never reuse old snapshots
 // or fall back to the latest version when a selected version disappears.
 const bindings=steps.map((step,index)=>{
  if(index<ordered.length&&lockedProjectTask(ordered[index]))return null;
  const ids=suggestStageResourceIds({title:step.title,detail:step.detail},links);
  const selected=links.filter(link=>ids.includes(link.id));
  const {snapshots,missing}=freezeLinkedResourceSnapshots(org,member,selected);
  return {ids,selected,snapshots,missing};
 });
 const missing=bindings.flatMap(binding=>binding?.missing??[]);
 if(missing.length)return {ok:false,message:"后续任务引用的资源版本已失效或无法读取："+[...new Set(missing)].join("、")+"。未保存本次修改，请先核对资源。"};
 const now=new Date().toISOString();
 const updated=ordered.map((task,index)=>{
  if(lockedProjectTask(task))return task;
  const step=steps[index],binding=bindings[index]!;
  return {...task,name:step.title.trim(),description:normalizedDetail(step.detail),
   resourceIds:binding.selected.filter(link=>link.kind!=="store").map(link=>link.id),
   resourceRefs:binding.selected.filter(link=>link.kind!=="store").map(link=>({id:link.id,kind:link.kind})),
   storeIds:binding.selected.filter(link=>link.kind==="store").map(link=>link.id),
   resourceSnapshots:binding.snapshots,
   history:[...(task.history??[]),{time:now,event:"项目修改计划经用户确认，后续任务资源版本已冻结"}]};
 });
 const additions=steps.slice(ordered.length).map<ShowcaseTask>((step,index)=>{
  const binding=bindings[ordered.length+index]!;
  const previous=ordered.at(-1);
  return {projectRole:"remediation",previousOutputTaskId:index===0&&(previous&&("projectOutput" in previous&&previous.projectOutput||previous.sourceMilestone))?previous.id:undefined,id:"project-revision:"+projectId+":"+Date.now()+":"+(index+1),projectId,name:step.title.trim(),description:normalizedDetail(step.detail),scope:project.scope,state:"pending",time:"等待前序任务完成",createdAt:now,sequence:ordered.length+index+1,progress:0,
   resourceIds:binding.selected.filter(link=>link.kind!=="store").map(link=>link.id),
   resourceRefs:binding.selected.filter(link=>link.kind!=="store").map(link=>({id:link.id,kind:link.kind})),
   storeIds:binding.selected.filter(link=>link.kind==="store").map(link=>link.id),
   resourceSnapshots:binding.snapshots};
 });
 const replacements=new Map(updated.map(row=>[row.id,row]));
 const nextAll=all.map(task=>replacements.get(task.id)??task).concat(additions);
 const stages:ProjectStage[]=steps.map((step,index)=>({...project.stages?.[index],taskId:updated[index]?.id??additions[index-updated.length]?.id,title:step.title.trim(),detail:normalizedDetail(step.detail),state:index<ordered.length?(ordered[index].state==="completed"?"已完成":ordered[index].state==="running"?"进行中":ordered[index].state==="errors"?"异常":"待确认"):"待开始",resourceIds:index<ordered.length&&lockedProjectTask(ordered[index])?[...(ordered[index].storeIds??[]),...(ordered[index].resourceIds??[])]:suggestStageResourceIds(step,links)}));
 try{
  saveShowcaseTaskCenterTasks(org,member,nextAll);
  savePreviewProject({...project,stages,links,resources:links.map(link=>link.label),updated:Date.now()},org,member);
  return {ok:true,message:"项目修改已确认：保留已执行任务及结果，更新 "+updated.filter(task=>!lockedProjectTask(task)).length+" 个未执行任务，新增 "+additions.length+" 个后续任务。"};
 }catch{return {ok:false,message:"项目修改保存失败，请检查演示存储空间"}}
}
