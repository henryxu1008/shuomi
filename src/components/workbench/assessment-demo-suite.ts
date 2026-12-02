"use client";
import {readDemoStoreBindings,demoStoreServiceActive} from "./store-binding-demo";
import {readBusinessSourceRecords,type BusinessSourceRecord} from "./project-business-source";
import {resolveProjectOperation} from "./project-operation-router";
import {projectEvaluationIssues} from "./project-evaluation-gate";
import {evaluationRevision} from "./evaluation-journal";
import type {ExecutionStore,ExecutionResource} from "./task-execution-preflight";
import type {PreviewProject,ProjectResourceLink} from "./showcase-project-data";
import type {ShowcaseTask,ProjectResourceSnapshot} from "./showcase-task-center";
import type {KnowledgeItem} from "./showcase-knowledge-groups";
import type {PersonalPreviewSkill} from "./showcase-skill-library";
import type {PreviewReport} from "./showcase-report-center";

export const assessmentDemoPrefix="assessment-v11-";
type Store=ExecutionStore&{region:string};
const id=(kind:string,key:string)=>assessmentDemoPrefix+kind+"-"+key;
const sections=(rows:Record<string,string>)=>Object.entries(rows).map(([k,v])=>"【"+k+"】\n"+v).join("\n\n");

/** Only current tenant-visible demo source records can support imported states.
 * No source writes and no artificial executor or user confirmation events. */
export function buildAssessmentDemoSuite(stores:readonly Store[],sources:readonly BusinessSourceRecord[],now=Date.now()){
 const at=new Date(now).toISOString();
 const usable=stores.filter(s=>!s.archived&&s.platformStoreId&&!s.connectionIssue&&s.platformIdStatus!=="获取失败"&&s.serviceExpiresAt&&Date.parse(s.serviceExpiresAt)>now);
 const live=sources.filter(r=>usable.some(s=>s.id===r.storeId)&&resolveProjectOperation({sourceKind:r.kind,sourceId:r.id,sourceStoreId:r.storeId},sources).mode==="business");
 const identity=(storeId:string)=>live.find(r=>r.kind==="store"&&r.storeId===storeId&&r.state==="completed");
 const candidates=usable.filter(s=>identity(s.id));
 if(!candidates.length)throw Error("当前没有可核验的有效演示店铺，请先检查店铺中心。");
 const available=live.filter(r=>candidates.some(s=>s.id===r.storeId));
 const used=new Set<string>();
 const choose=(states:BusinessSourceRecord["state"][],kinds:BusinessSourceRecord["kind"][],region?:string)=>{
  for(const state of states)for(const kind of kinds){
   const r=available.find(x=>x.kind===kind&&x.state===state&&!used.has(x.kind+":"+x.id)&&(!region||candidates.some(s=>s.id===x.storeId&&s.region===region)));
   if(r){used.add(r.kind+":"+r.id);return r;}
  }
 };
 const review=choose(["pending","revision"],["listing","podPrint","order"]);
 const running=choose(["running"],["order","analysis","listing"]);
 const paused=choose(["running","pending"],["analysis","order"],"加拿大站")??choose(["running","pending"],["analysis","order"]);
 const stopped=choose(["errors"],["inventory"]);
 const completed=choose(["completed"],["order","listing","podPrint"]);
 const defs=[
  {key:"assessment",name:"美国站商品优化方案评估",goal:"核对商品标题、图片和运营规则；制定商品优化方案",kind:"product",region:"美国站",source:undefined,lifecycle:"active" as const},
  {key:"review",name:"商品审核与刊登确认",goal:"核验现有待处理业务记录，由原业务模块确认",kind:"product",region:"美国站",source:review,lifecycle:"active" as const},
  {key:"running",name:"订单履约与经营跟踪",goal:"追踪现有业务记录，按原模块状态更新项目",kind:"operation",region:"美国站",source:running,lifecycle:"active" as const},
  {key:"paused",name:"加拿大站经营复核",goal:"核对经营或订单记录，暂停期间保留原始证据",kind:"operation",region:"加拿大站",source:paused,lifecycle:"paused" as const},
  {key:"stopped",name:"商品库存异常排查",goal:"核对具体库存异常，停止期间不启动后续处理",kind:"operation",region:"英国站",source:stopped,lifecycle:"stopped" as const},
  {key:"completed",name:"店铺及已完成业务记录核验",goal:"汇总可读取的现有完成记录，不推断真实平台执行",kind:"audit",region:"加拿大站",source:completed,lifecycle:"active" as const}
 ];
 const labels:Record<string,string>={product:"商品资料与审核",operation:"经营与履约记录",audit:"业务来源核验"};
 const knowledge:KnowledgeItem[]=Object.entries(labels).map(([key,name])=>({id:id("knowledge",key),name:name+"规范（演示）",origin:"我的",group:"",updated:now,version:1,description:sections({"适用范围":"当前账号 SHEIN 演示业务。","知识正文":"检查店铺ID、业务记录ID、版本和当前状态。审核、库存修改、发货由原模块负责。","来源与核验":"店铺中心、刊登管理、订单履约及库存演示记录；不代表实时平台规则。","版本与更新":"V1；输入失效须重新评估。"})}));
 const skills:PersonalPreviewSkill[]=Object.entries(labels).map(([key,name])=>({id:id("skill",key),name:name+"技能（演示）",demo:true,updated:now,version:1,description:sections({"技能目标":"核验"+name+"并形成可追溯结果。","输入参数与资源":"店铺ID、业务ID、当前状态、知识库版本。","执行步骤":"1. 核对访问权限。\n2. 读取原模块记录。\n3. 核对状态并记录差异。\n4. 需要人工处理时返回原模块。","输出结构":"业务ID、状态、证据、待处理事项。","验收规则":"只根据真实存在的演示记录确认，不伪造完成结果。","执行边界与异常":"仅为演示技能定义，未接入正式 AI 执行服务。"})}));
 const catalog:ExecutionResource[]=[...knowledge.map(k=>({id:k.id,name:k.name,kind:"knowledge",available:true,capability:"read" as const,version:"V1"})),...skills.map(k=>({id:k.id!,name:k.name,kind:"skill",available:true,capability:"invoke" as const,version:"V1"}))];
 const projects:PreviewProject[]=[],tasks:ShowcaseTask[]=[],reports:PreviewReport[]=[];
 for(const d of defs){
  const store=candidates.find(s=>s.id===d.source?.storeId)??candidates.find(s=>s.region===d.region)??candidates[0];
  const source=d.source;
  const first=identity(store.id)!;
  const isCompleted=d.key==="completed";
  const started=isCompleted||Boolean(source);
  const lifecycle=started?d.lifecycle:"active";
  // The label must describe the actual selected source and site, including
  // fallback cases in which the preferred store or record is not available.
  const actualName=d.key==="assessment"?store.region+"商品优化方案评估":
   d.key==="review"?(source?.kind==="order"?"订单履约确认":source?.kind==="podPrint"?"POD 印花审核确认":"商品审核与刊登确认"):
   d.key==="running"?(source?.kind==="analysis"?"店铺经营数据跟踪":source?.kind==="listing"?"商品刊登进度跟踪":"订单履约与经营跟踪"):
   d.key==="paused"?store.region+"经营复核":d.name;
  const projectId=id("project",d.key);
  const k=knowledge.find(x=>x.id===id("knowledge",d.kind))!,sk=skills.find(x=>x.id===id("skill",d.kind))!;
  const links:ProjectResourceLink[]=[
   {kind:"store",id:store.id,label:store.name+" · "+store.region,status:"演示可引用",path:"/workbench/stores?storeId="+encodeURIComponent(store.id)},
   {kind:"knowledge",id:k.id,label:k.name,status:"演示可引用",version:"V1",path:"/workbench/ai/knowledge/mine"},
   {kind:"skill",id:sk.id!,label:sk.name,status:"演示可引用",version:"V1",path:"/workbench/agents/skills/mine"}
  ];
  const snapshots:ProjectResourceSnapshot[]=[{kind:"knowledge",id:k.id,name:k.name,version:1,description:k.description},{kind:"skill",id:sk.id!,name:sk.name,version:1,description:sk.description}];
  const own:ShowcaseTask[]=[];
  const makeTask=(sequence:number,title:string,r:BusinessSourceRecord)=>{
   const taskId=id("task",d.key+"-"+sequence);
   const task:ShowcaseTask={id:taskId,projectId,sequence,name:title,description:r.summary,scope:store.name+" · "+store.region,storeIds:[store.id],
    createdAt:at,startedAt:r.state==="pending"||r.state==="revision"?undefined:at,state:r.state,progress:r.progress,time:"读取当前演示业务记录",
    sourceKind:r.kind,sourceId:r.id,sourceStoreId:r.storeId,resourceIds:[k.id,sk.id!],resourceRefs:[{id:k.id,kind:"knowledge"},{id:sk.id!,kind:"skill"}],resourceSnapshots:snapshots,
    result:r.state==="completed"?r.summary:undefined,history:[{time:at,event:"读取现有演示业务："+r.id+"；未调用正式执行器"}],
    executionSteps:[{id:taskId+":step:1",title,detail:r.summary,state:r.state,sourceRequired:true,sourceKind:r.kind,sourceId:r.id,sourceStoreId:r.storeId,resourceVersionIds:snapshots.map(s=>({kind:s.kind,id:s.id,version:s.version})),result:r.state==="completed"?r.summary:undefined,completedAt:r.state==="completed"?at:undefined,logs:[{at,event:"核验当前演示记录",sourceRecordId:r.id}]}]};
   own.push(task);
  };
  if(started){makeTask(1,"核对店铺绑定身份",first);if(source)makeTask(2,isCompleted?"核验已完成业务记录":"核验并跟踪原业务记录",source);else if(isCompleted)makeTask(2,"核对平台店铺ID及站点字段",first);}
  const finished=started&&own.every(t=>t.state==="completed");
  if(finished){
   const reportId=id("report",d.key);
   const report:PreviewReport={id:reportId,title:"店铺及完成记录核验报告（演示）",projectId,projectReportRole:"final",source:"demo",createdAt:now,group:"",favorite:false,type:"项目报告",version:1,summary:sections({"研究范围与口径":store.name+" · "+store.region,"数据来源与核验":own.map(t=>t.sourceId+"："+t.description).join("\n"),"分析结果与证据":"以上演示记录已读取且状态为已完成。","结论与建议":"内部来源核验完成，未执行真实平台操作。","局限与待确认":"不代表真实 SHEIN 实时授权或履约回执。"})};
   reports.push(report);
   links.push({kind:"report",id:reportId,label:report.title,version:"V1",status:"演示可引用",path:"/workbench/ai/reports/all"});
  }
  const completedCount=own.filter(t=>t.state==="completed").length;
  let project:PreviewProject={id:projectId,name:actualName+"（演示）",goal:d.goal,scope:store.name+" · "+store.region,category:d.kind==="product"?"商品管理":d.kind==="operation"?"店铺经营":"资料核验",milestone:started?(finished?"全部任务已完成":"任务二"):"待评估",
   progress:own.length?Math.round(completedCount/own.length*100):0,status:finished?"已完成":started&&source?.state==="running"?"进行中":"待确认",lifecycle,started,startedAt:started?now:undefined,updated:now,visited:0,links,resources:links.map(l=>l.label),reports:reports.filter(r=>r.projectId===projectId).map(r=>r.id),
   stages:started?own.map(t=>({title:t.name,detail:t.description,resourceIds:t.resourceIds,state:t.state==="completed"?"已完成":t.state==="running"?"进行中":t.state==="errors"?"异常":"待确认"})):[
    {title:"核对店铺与商品业务范围",detail:"确认原始记录及店铺服务权限",resourceIds:[k.id],state:"待开始"},
    {title:"确认执行条件与处理方式",detail:d.goal,resourceIds:[k.id,sk.id!],state:"待开始"}
   ]};
  if(!started){project={...project,evaluationRequired:true};const issues=projectEvaluationIssues(project,[],catalog,usable,live,now);if(issues.length)project={...project,...evaluationRevision(project,issues,"manual",at)};}
  tasks.push(...own);projects.push(project);
 }
 return {projects,tasks,knowledge,skills,reports};
}

/** Explicit one-time browser-local initialization. No automatic reseed on reload,
 * no deletes, and no writes to store, listing, order, inventory or POD sources. */
export function initializeAssessmentDemoSuite(org:string,member:string){
 if(org!=="SM-ENT-000001"||member!=="admin")throw Error("仅管理员演示空间支持初始化。");
 const scope=org+":"+member,marker=assessmentDemoPrefix+"initialized:"+scope;
 if(sessionStorage.getItem(marker)==="done")return false;
 const keys={projects:"shuomi-preview-projects-clean-v1:"+scope,tasks:"shuomi-task-center-clean-v1:"+scope,knowledge:"shuomi-showcase-knowledge-groups-clean-v1:"+scope,skills:"shuomi-preview-personal-skills-clean-v1",reports:"shuomi-reports-clean-v1:"+scope};
 const prior=new Map(Object.values(keys).map(key=>[key,sessionStorage.getItem(key)]));
 const load=(key:string,fallback:unknown)=>JSON.parse(prior.get(key)??JSON.stringify(fallback));
 const merge=(existing:any[],next:any[])=>{if(!Array.isArray(existing))throw Error("现有记录格式异常，已停止初始化。");const ids=new Set(existing.map(r=>r?.id));return [...existing,...next.filter(r=>!ids.has(r.id))];};
 const oldProjects=load(keys.projects,[]);
 if(!Array.isArray(oldProjects)||oldProjects.some((p:{id?:string})=>p.id?.startsWith(assessmentDemoPrefix)))throw Error("已有本批次项目，禁止重复初始化。");
 const data=buildAssessmentDemoSuite(readDemoStoreBindings(org).filter(s=>s.ownerMemberId===member&&s.platform==="SHEIN"&&demoStoreServiceActive(s)),readBusinessSourceRecords(org,member));
 const k=load(keys.knowledge,{groups:[],items:[]}),r=load(keys.reports,{groups:[],reports:[]});
 const values=[[keys.projects,merge(oldProjects,data.projects)],[keys.tasks,merge(load(keys.tasks,[]),data.tasks)],[keys.knowledge,{...k,items:merge(k.items??[],data.knowledge)}],[keys.skills,merge(load(keys.skills,[]),data.skills)],[keys.reports,{...r,reports:merge(r.reports??[],data.reports)}]] as const;
 try{for(const [key,value] of values)sessionStorage.setItem(key,JSON.stringify(value));sessionStorage.setItem(marker,"done");}
 catch(error){for(const [key,value] of prior){if(value===null)sessionStorage.removeItem(key);else sessionStorage.setItem(key,value)}throw error;}
 return true;
}
