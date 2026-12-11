"use client";
import {readPreviewProjects,savePreviewProject,type PreviewProject} from "./showcase-project-data";
import {readShowcaseTaskCenterTasks,saveShowcaseTaskCenterTasks,type ShowcaseTask,type ProjectResourceSnapshot} from "./showcase-task-center";
import {readKnowledgeState} from "./showcase-knowledge-groups";
import {readPersonalPreviewSkills,readEnabledPreviewSkills,officialSkills} from "./showcase-skill-library";
import {readPreviewReports} from "./showcase-report-center";
import {projectEvaluationIssues} from "./project-evaluation-gate";
import {confirmEvaluation} from "./evaluation-journal";
import type {ShowcaseUploadTask} from "./listing/showcase-upload-tasks";
import {readChatResourceCatalog} from "./chat-resource-catalog";
import {readDemoStoreBindings} from "./store-binding-demo";
import {readBusinessSourceRecords} from "./project-business-source";

export {orderedProjectTasks,isFiniteExecutionTask,firstIncompleteTaskIndex} from "./project-step-order";

/**
 * Preview-only rule matcher for stage INPUT references, not an AI invocation.
 * Do not attach a skill merely because it belongs to the project. The user can
 * review and override the binding in Project Center before confirmation.
 */
export function suggestStageResourceIds(stage:{title:string;detail:string},links:readonly {id:string;kind:string;label:string}[]):string[]{
 const text=(stage.title+" "+stage.detail).toLowerCase();
 const uses=(pattern:RegExp)=>pattern.test(text);
 return [...new Set(links.filter(link=>{
  const label=link.label.toLowerCase();
  if(link.kind==="store")return uses(/店铺|订单|刊登|上架|履约|库存|价格|销售|经营/);
  if(link.kind==="batch"||link.kind==="product"||link.kind==="data")return uses(/商品|批次|sku|数据|采集|原始|选品|产品/)||(uses(/分析/)&&!uses(/引用.{0,8}报告|参考.{0,8}报告|依据.{0,8}报告|已有报告/));
  if(link.kind==="report")return uses(/引用.{0,8}报告|参考.{0,8}报告|依据.{0,8}报告|已有报告/);
  if(link.kind==="knowledge")return uses(/规则|规范|合规|标准|知识|调研|研究|审核/);
  if(link.kind==="skill"||link.kind==="agent"||link.kind==="tool"){
   if(/标题|文案/.test(label))return uses(/标题|文案/);
   if(/轮播|主图|图片|图像|印花|pod/i.test(label))return uses(/轮播|主图|图片|图像|印花|pod/i);
   if(/采集|抓取/.test(label))return uses(/采集|抓取/);
   if(/选品|货盘/.test(label))return uses(/选品|商品筛选|货盘/);
   if(/诊断|经营|利润/.test(label))return uses(/诊断|经营|利润/);
   return Boolean(label)&&text.includes(label);
  }
  return false;
 }).map(link=>link.id))];
}

/** Freeze the exact resource revision used by a project, stand-alone task or schedule. */
export function freezeLinkedResourceSnapshots(org:string,member:string,links:NonNullable<PreviewProject["links"]>):{snapshots:ProjectResourceSnapshot[];missing:string[]}{
 const knowledge=readKnowledgeState(org,member).items;
 const skills=readPersonalPreviewSkills(org,member);
 const reports=readPreviewReports(org,member).reports;
 const snapshots=links.flatMap<ProjectResourceSnapshot>(link=>{
  if(!["knowledge","skill","report"].includes(link.kind))return [];
  const explicit=link.version?.match(/^V(\d+)$/i);
  const historyId=link.id.match(/^(.*)@V(\d+)$/i);
  const pinnedVersion=explicit?Number(explicit[1]):historyId?Number(historyId[2]):null;
  const sourceId=historyId?.[1]??link.id;
  if(link.kind==="skill"&&sourceId.startsWith("official:")){const name=sourceId.slice("official:".length),item=officialSkills.find(s=>s[0]===name);return item&&readEnabledPreviewSkills(org,member).includes(name)&&(pinnedVersion===null||pinnedVersion===1)?[{kind:"skill" as const,id:link.id,name:item[0],description:item[1],version:1}]:[];}
  const resolveItem=()=>{
   if(link.kind==="knowledge")return knowledge.find(item=>item.id===sourceId);
   if(link.kind==="skill")return skills.find(item=>item.id===sourceId||item.name===sourceId||"personal:"+item.name===sourceId);
   return reports.find(item=>item.id===sourceId);
  };
  const item=resolveItem();
  if(!item||("archivedAt"in item&&Boolean(item.archivedAt))||("deletedAt"in item&&Boolean(item.deletedAt)))return [];
  const kind=link.kind as ProjectResourceSnapshot["kind"];
  const currentVersion=item.version??1;
  const currentName="title"in item?item.title:item.name;
  const currentDescription="summary"in item?item.summary:item.description;
  const currentDefinition=item.definition;
  if(pinnedVersion!==null){
   const previous=item.versions?.find(v=>v.version===pinnedVersion&&!v.deletedAt&&!v.archivedAt);
   if(previous)return [{kind,id:link.id,name:previous.name,version:pinnedVersion,description:previous.description??"",definition:previous.definition}];
   if(pinnedVersion!==currentVersion)return [];
  }
  return [{kind,id:link.id,name:currentName,version:currentVersion,description:currentDescription,definition:currentDefinition}];
 });
 const missing=links.filter(link=>["knowledge","skill","report"].includes(link.kind)&&!snapshots.some(snapshot=>snapshot.id===link.id&&snapshot.kind===link.kind)).map(link=>link.label+(link.version?" · "+link.version:""));
 return {snapshots,missing};
}

/** Freeze AI-proposed stages and linked resources when the user confirms the project plan. */
export function confirmPlannedProject(org:string,member:string,id:string,observedTasks?:readonly ShowcaseUploadTask[]):{ok:boolean;message:string}{
 const project=readPreviewProjects(org,member).find(p=>p.id===id);
 if(!project||project.status==="已归档"||project.status==="已完成"||project.lifecycle==="paused"||project.lifecycle==="stopped")return {ok:false,message:"该项目当前不能启动；请先恢复暂停项目，已结束项目保留历史。"};
 if(project.started)return {ok:false,message:"执行计划已经确认，不能在执行中反复修改"};
 const issues=projectEvaluationIssues(project,[],readChatResourceCatalog(org,member,[],observedTasks),readDemoStoreBindings(org).filter(store=>member==="admin"||store.ownerMemberId===member),readBusinessSourceRecords(org,member,observedTasks));
 if(issues.length||project.evaluationRequired)return {ok:false,message:issues.length?issues[0].detail:"条件更新后请等待重新评估，再确认执行。"};
 const confirmation=project.evaluationAwaitingConfirmation?confirmEvaluation(project,issues):null;
 if(project.evaluationAwaitingConfirmation&&!confirmation)return {ok:false,message:"评估记录无法核对，请重新评估。"};
 const stages=project.stages??[];
 if(!stages.length)return {ok:false,message:"请先让硕米 AI 规划任务步骤，再确认启动"};
 const all=readShowcaseTaskCenterTasks(org,member,observedTasks);
 const {snapshots,missing}=freezeLinkedResourceSnapshots(org,member,project.links??[]);
 const prior=all.filter(task=>task.projectId===id);
 const linkedStores=(project.links??[]).filter(x=>x.kind==="store").map(x=>x.id);
 const storeIdsFor=(stage:typeof stages[number])=>linkedStores.filter(storeId=>!stage.resourceIds||stage.resourceIds.includes(storeId));
 if(stages.some(stage=>stage.storeScope==="required"&&!storeIdsFor(stage).length))return {ok:false,message:"必需店铺的步骤未关联授权店铺，请补齐任务范围。"};
 const existingSteps=stages.map((stage,index)=>{
  const exact=stage.taskId??"project-step:"+id+":"+(index+1);
  const matches=prior.filter(old=>!("projectRole" in old&&old.projectRole==="reference")&&(old.id===exact||
   (!stage.taskId&&id.startsWith("wb13-project-")&&old.id==="wb13-task-"+id.slice("wb13-project-".length)+"-"+(index+1))));
  return matches.length===1?matches[0]:undefined;
 });
 if(stages.some((stage,index)=>stage.taskId&&!existingSteps[index]))return {ok:false,message:"计划关联的原任务找不到或重复，请核对项目记录。"};
 const taskIdAt=(index:number)=>existingSteps[index]?.id??"project-step:"+id+":"+(index+1);
 for(let index=0;index<stages.length;index++){
  const expected=stages[index].expectedOutcome?.trim();
  if(expected&&!stages[index].output)return {ok:false,message:"计划中的预期成果需要明确对应的业务结果。"};
 }
 // Do not overwrite or duplicate an existing task, including a task with an in-flight result.
 if(missing.length)return {ok:false,message:"引用版本已失效或无法读取："+missing.join("、")+"。请先在资源库核对，不能自动改用最新版。"};
 const inserted=stages.map<ShowcaseTask>((stage,index)=>({
  id:taskIdAt(index),projectId:id,sequence:index+1,projectRole:"planned",
  projectOutput:stage.output,expectedOutcome:stage.expectedOutcome?.trim()||undefined,
  previousOutputTaskId:index>0&&(stages[index-1].output||existingSteps[index-1]?.sourceMilestone)?taskIdAt(index-1):undefined,
  demoScenario:/杯子选品|杯子品牌/.test(project.goal||project.name)?"cups-project":/亚马逊.*T恤商品优化/.test(project.goal||project.name)?"amazon-project":undefined,
  name:stage.title,description:stage.detail,
  scope:project.scope||"通用项目",state:"pending" as const,progress:0,
  time:index===0?"等待第一步确认":"等待前序任务完成",
  createdAt:new Date().toISOString(),
  storeIds:storeIdsFor(stage),
  resourceIds:(project.links??[]).filter(x=>x.kind!=="store"&&(!stage.resourceIds||stage.resourceIds.includes(x.id))).map(x=>x.id),
  resourceRefs:(project.links??[]).filter(x=>x.kind!=="store"&&(!stage.resourceIds||stage.resourceIds.includes(x.id))).map(x=>({id:x.id,kind:x.kind})),
  resourceSnapshots:snapshots.filter(snapshot=>!stage.resourceIds||stage.resourceIds.includes(snapshot.id))
 })).filter(task=>!prior.some(old=>old.id===task.id));
 // Planned demo tasks may already exist as source-linked records before the
 // start confirmation. Reuse those exact records instead of creating duplicates.
 if(inserted.length)saveShowcaseTaskCenterTasks(org,member,[...all,...inserted]);
 savePreviewProject({...project,...(confirmation??{}),stages:stages.map((stage,index)=>({...stage,taskId:taskIdAt(index)})),started:true,startedAt:project.startedAt??Date.now(),status:"待确认",milestone:stages[0].title,updated:Date.now()},org,member);
 return {ok:true,message:"项目计划已确认，已按顺序建立 "+stages.length+" 个待确认任务；尚未调用模型、技能或平台接口。业务操作由原业务模块负责"};
}
