"use client";
import {readPreviewProjects,writePreviewProjects,demoProjectScenarios,completedProjectScenario,type PreviewProject,type ProjectResourceLink} from "./showcase-project-data";
import {readShowcaseTaskCenterTasks,saveShowcaseTaskCenterTasks,type ShowcaseTask} from "./showcase-task-center";
import {readDemoStoreBindings,demoStoreServiceActive,type DemoStoreBinding} from "./store-binding-demo";
import {readDemoCollectionBatches} from "./showcase-collection-batches";
import {readPreviewReports,writePreviewReports,projectDemoReports,ensureGrowthReferenceReport} from "./showcase-report-center";
import {readPersonalPreviewSkills,savePersonalPreviewSkill,projectDemoSkills} from "./showcase-skill-library";
import {readKnowledgeState,writeKnowledgeState,projectDemoKnowledge,savePersonalKnowledge} from "./showcase-knowledge-groups";
import {readShowcaseUploadTasks,type ShowcaseUploadTask} from "./listing/showcase-upload-tasks";
import {readBusinessSourceRecords,projectBusinessSourceTask} from "./project-business-source";
import {SHOWCASE_SDS_POD_BATCH_ID} from "./pod-showcase-print-demo";
import {GROWTH_PROJECT_ID,GROWTH_SKILL_ID,GROWTH_KNOWLEDGE_NAME,GROWTH_SKILL_CONTENT,GROWTH_KNOWLEDGE_CONTENT} from "./first-growth-project-demo";

const ORG="SM-ENT-000001",ADMIN="admin";
const POD="demo-project-pod-images",SELECTED="demo-project-selected-sales",GROWTH="demo-project-shein-growth";
const RESEARCH="demo-project-market-research",REVIEW="demo-project-completed-review";
const LINK_PATHS:Partial<Record<ProjectResourceLink["kind"],string>>={
 store:"/workbench/stores",batch:"/workbench/data/mine",skill:"/workbench/agents/skills/mine",
 knowledge:"/workbench/ai/knowledge/mine",report:"/workbench/ai/reports",
};
const placeholder=(link:ProjectResourceLink)=>link.kind==="store"&&
 ["demo-shein-store-one","pod-target","pending-us-store"].includes(link.id)||
 link.kind==="batch"&&["pod-apparel-demo","selected-collected"].includes(link.id);
const usable=(store:DemoStoreBinding)=>store.platform==="SHEIN"&&store.region==="美国站"&&
 Boolean(store.platformStoreId)&&!store.archived&&!store.connectionIssue&&
 store.platformIdStatus!=="获取失败"&&demoStoreServiceActive(store);
const linkForStore=(store:DemoStoreBinding):ProjectResourceLink=>({
 kind:"store",id:store.id,label:store.name+" · "+store.region,status:"演示可引用",
 path:"/workbench/stores?storeId="+encodeURIComponent(store.id),
 note:"关联店铺中心现有记录，实际平台授权状态仍以店铺中心为准"
});
const linkForBatch=(id:string,name:string,isSeed:boolean):ProjectResourceLink=>({
 kind:"batch",id,label:name,status:"演示可引用",path:"/workbench/data/mine",
 note:isSeed?"现有演示批次，只作项目引用；不能据此判定用户已经完成新采集":"来源于我的数据已有采集批次"
});
function putLink(links:ProjectResourceLink[],next:ProjectResourceLink){
 const found=links.findIndex(x=>x.kind===next.kind&&x.id===next.id);
 if(found>=0){links[found]={...links[found],...next};return;}
 links.push(next);
}
function addSpecificResources(project:PreviewProject,links:ProjectResourceLink[],org:string,member:string){
 const skills=readPersonalPreviewSkills(org,member);
 const knowledge=readKnowledgeState(org,member).items;
 const reports=readPreviewReports(org,member).reports;
 const configured=[...(project.links??[])].filter(l=>["skill","knowledge","report"].includes(l.kind));
 for(const l of configured){
  const source=l.kind==="skill"?skills.find(x=>x.id===l.id):
   l.kind==="knowledge"?knowledge.find(x=>x.id===l.id):reports.find(x=>x.id===l.id);
  if(source)putLink(links,{...l,label:l.kind==="report"&&"title"in source?source.title:"name"in source?source.name:l.label,
   status:"演示可引用",path:LINK_PATHS[l.kind],note:l.note});
 }
 if(project.id===GROWTH_PROJECT_ID){
  const skill=skills.find(x=>x.id===GROWTH_SKILL_ID);
  const know=knowledge.find(x=>x.name===GROWTH_KNOWLEDGE_NAME&&x.origin==="我的");
  if(skill)putLink(links,{kind:"skill",id:skill.id!,label:skill.name,status:"演示可引用",path:LINK_PATHS.skill});
  if(know)putLink(links,{kind:"knowledge",id:know.id,label:know.name,status:"演示可引用",path:LINK_PATHS.knowledge});
 }
 // Existing project-owned reports are only references; no new business conclusion is invented.
 for(const report of reports.filter(r=>r.projectId===project.id)){
  putLink(links,{kind:"report",id:report.id,label:report.title,status:"演示可引用",path:LINK_PATHS.report,
   note:"我的报告中已保存的项目阶段报告，不代表最终验收通过"});
 }
}
function plannedTask(id:string,projectId:string,name:string,description:string,businessPath?:string):ShowcaseTask{
 return {id,projectId,name,description,scope:"项目演示流程 · 等待原业务确认",state:"pending",progress:0,
  time:"等待处理",businessPath,businessLabel:businessPath?"原业务模块":undefined,
  createdAt:new Date().toISOString()};
}
/** Backfill only checked-in, clearly labeled demo resources; never overwrite user edits. */
function ensureSixDemoResources(org:string,member:string){
 const marker="shuomi-six-project-resource-repair-v1:"+org+":"+member;
 if(sessionStorage.getItem(marker)==="done")return;
 const existingSkills=readPersonalPreviewSkills(org,member);
 for(const skill of projectDemoSkills)
  if(!existingSkills.some(item=>item.id===skill.id))savePersonalPreviewSkill(skill,org,member);
 if(!readPersonalPreviewSkills(org,member).some(item=>item.id===GROWTH_SKILL_ID))
  savePersonalPreviewSkill({id:GROWTH_SKILL_ID,name:"SHEIN 店铺经营诊断与改善技能",description:GROWTH_SKILL_CONTENT,demo:true,projectIds:[GROWTH_PROJECT_ID]},org,member);
 const knowledge=readKnowledgeState(org,member);
 const needed=projectDemoKnowledge.filter(item=>!knowledge.items.some(existing=>existing.id===item.id));
 if(needed.length)writeKnowledgeState(org,member,{...knowledge,items:[...knowledge.items,...needed]});
 if(!readKnowledgeState(org,member).items.some(item=>item.name===GROWTH_KNOWLEDGE_NAME&&item.origin==="我的"))
  savePersonalKnowledge(org,member,GROWTH_KNOWLEDGE_NAME,GROWTH_KNOWLEDGE_CONTENT);
 const reports=readPreviewReports(org,member);
 const missing=projectDemoReports.filter(item=>!reports.reports.some(existing=>existing.id===item.id));
 if(missing.length)writePreviewReports(org,member,{...reports,reports:[...reports.reports,...missing]});
 ensureGrowthReferenceReport(org,member);
 sessionStorage.setItem(marker,"done");
}
/** Upgrade only the six known walkthrough projects; never manufacture real orders, approvals or live metrics. */
export function reconcileSixDemoProjects(org:string,member:string,observedTasks?:readonly ShowcaseUploadTask[]){
 if(org!==ORG||member!==ADMIN||typeof sessionStorage==="undefined")return {projects:0,tasks:0};
 ensureSixDemoResources(org,member);
 const knownIds=new Set([...demoProjectScenarios,completedProjectScenario].map(p=>p.id).concat(GROWTH_PROJECT_ID));
 const existing=readPreviewProjects(org,member);
 const stores=readDemoStoreBindings(org).filter(s=>s.ownerMemberId===member&&usable(s)).sort((a,b)=>a.id.localeCompare(b.id));
 const primary=stores.find(s=>s.name.includes("演示店铺01")||s.name.includes("一号店"))??stores[0];
 const batches=readDemoCollectionBatches(org,member);
 const podBatch=batches.find(b=>b.id===SHOWCASE_SDS_POD_BATCH_ID);
 const selectedBatch=batches.find(b=>b.source==="硕米优选"&&b.id!=="SIM-SHUOMI-APPAREL-20261128")??
  batches.find(b=>b.id==="SIM-SHUOMI-APPAREL-20261128");
 let changed=0;
 const updated=existing.map(project=>{
  if(!knownIds.has(project.id))return project;
  // An archived project and the signed completed example retain their historical workflow.
  const links=[...(project.links??[])].map(link=>({...link}));
  if([GROWTH,SELECTED,POD,GROWTH_PROJECT_ID].includes(project.id)&&primary){
   const existingStore=links.find(l=>l.kind==="store"&&!placeholder(l)&&stores.some(s=>s.id===l.id));
   const chosen=stores.find(s=>s.id===existingStore?.id)??primary;
   putLink(links,linkForStore(chosen));
   for(let i=links.length-1;i>=0;i--)if(placeholder(links[i])&&links[i].kind==="store")links.splice(i,1);
  }
  if(project.id===POD&&podBatch){
   putLink(links,linkForBatch(podBatch.id,podBatch.name,false));
   for(let i=links.length-1;i>=0;i--)if(placeholder(links[i])&&links[i].kind==="batch")links.splice(i,1);
  }
  if(project.id===SELECTED&&selectedBatch){
   putLink(links,linkForBatch(selectedBatch.id,selectedBatch.name,selectedBatch.id==="SIM-SHUOMI-APPAREL-20261128"));
   for(let i=links.length-1;i>=0;i--)if(placeholder(links[i])&&links[i].kind==="batch")links.splice(i,1);
  }
  addSpecificResources(project,links,org,member);
  const normalized=links.map(link=>link.kind==="module"&&link.id==="listing"?{...link,path:"/workbench/listing"}:link);
  const original=[...demoProjectScenarios,completedProjectScenario].find(row=>row.id===project.id);
  const priorLabels=new Set((project.links??[]).map(row=>row.label));
  const originalLabels=new Set(original?.resources??[]);
  const independentLabels=project.resources.filter(label=>!priorLabels.has(label)&&!originalLabels.has(label));
  const next={...project,links:normalized,resources:[...new Set([...normalized.map(link=>link.label),...independentLabels])]};
  if(JSON.stringify(project.links??[])!==JSON.stringify(normalized)){changed++;return next;}
  return project;
 });
 if(changed)writePreviewProjects(updated,org,member);
 const tasks=readShowcaseTaskCenterTasks(org,member,observedTasks);
 const ids=new Set(tasks.map(t=>t.id));
 const appended:ShowcaseTask[]=[];
 const marker="shuomi-six-project-missing-tasks-v1:"+org+":"+member;
 const newPlans=!sessionStorage.getItem(marker);
 const add=(task:ShowcaseTask)=>{if(!ids.has(task.id)){ids.add(task.id);appended.push(task)}};
 if(newPlans){
  if(existing.some(p=>p.id===POD&&p.status!=="已归档")){
   add(plannedTask("demo-flow-pod-product-image-review-v1",POD,"POD 产品图逐 SKU 审核",
    "请在 POD 素材管理工具逐变体审核产品图；印花审核通过并不等于产品图通过。必须保留原审核记录。","/workbench/tools/mine?tool=pod&tab=review"));
   add(plannedTask("demo-flow-pod-listing-verification-v1",POD,"POD 目标店铺适配与刊登核对",
    "商品图片审核后，再引用具体刊登任务；未有平台提交回执前不得判定刊登成功。","/workbench/listing"));
  }
  if(existing.some(p=>p.id===SELECTED&&p.status!=="已归档"))
   add(plannedTask("demo-flow-selected-sales-verification-v1",SELECTED,"新品销售与订单履约核对",
    "只有原店铺的可追溯商品和订单记录才可作为销售证据；不能使用预置货盘数据伪造订单。","/workbench/store-orders"));
  if(existing.some(p=>p.id===GROWTH&&p.status!=="已归档"))
   add(plannedTask("demo-flow-growth-results-v1",GROWTH,"经营优化方案与阶段报告核对",
    "结合运营驾驶舱实际来源核对曝光点击、订单及成本；证据不全不能计算净利润。","/workbench/cockpit"));
  if(existing.some(p=>p.id===GROWTH_PROJECT_ID&&p.status!=="已归档"))
   add(plannedTask("growth-resource-review-v1",GROWTH_PROJECT_ID,"确认经营提升项目执行计划与资源",
    "核对已经引用的店铺、知识、技能及参考报告，再确认需要运行的实际任务。","/workbench/cockpit"));
 }
 // Link only already-existing listing records whose original batch and target shop are an exact match.
 const upload=observedTasks===undefined?readShowcaseUploadTasks(org,member):observedTasks.filter(task=>task.organizationId===org&&task.memberId===member);
 const source=readBusinessSourceRecords(org,member,observedTasks);
 for(const item of upload){
  const projectId=podBatch&&item.batchId===podBatch.id?POD:
   selectedBatch&&selectedBatch.id!=="SIM-SHUOMI-APPAREL-20261128"&&item.batchId===selectedBatch.id?SELECTED:null;
  if(!projectId||!existing.some(p=>p.id===projectId&&p.status!=="已归档"))continue;
  const record=source.find(x=>x.kind==="listing"&&x.id===item.id&&x.storeId===item.storeId);
  if(!record)continue;
  const linked=projectBusinessSourceTask(record,projectId);
  add(linked);
 }
 // Continuous store analysis: visible, but excluded from finite task completion.
 for(const project of existing.filter(p=>[GROWTH,GROWTH_PROJECT_ID].includes(p.id)&&p.status!=="已归档")){
  const storeId=updated.find(p=>p.id===project.id)?.links?.find(link=>link.kind==="store"&&!placeholder(link))?.id;
  const record=source.find(x=>x.kind==="analysis"&&x.storeId===storeId);
  if(record)add(projectBusinessSourceTask(record,project.id));
 }
 if(appended.length)saveShowcaseTaskCenterTasks(org,member,[...tasks,...appended]);
 if(newPlans)sessionStorage.setItem(marker,"done");
 return {projects:changed,tasks:appended.length};
}
