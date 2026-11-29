"use client";
import type {ReactNode} from "react";
import {useEffect,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {Plus,Target,MessagesSquare,ListChecks,FileCheck2} from "lucide-react";
import {PROJECT_ROOT,projectTemplates,projectChatUrl,readPreviewProjects,savePreviewProject,readPreviewProjectGroups,writePreviewProjectGroups,ensureProjectDemoWorkspace,upgradeLegacyDemoProjects,summarizeProjectWorkflow,demoProjectTasks,type DemoProjectTask,type PreviewProject,type ProjectStatus} from "./showcase-project-data";
import s from "./showcase-project-center.module.css";
import {readPersonalPreviewSkills,projectDemoSkills,savePersonalPreviewSkill} from "./showcase-skill-library";
import {readKnowledgeState,projectDemoKnowledge,writeKnowledgeState} from "./showcase-knowledge-groups";
import {readPreviewReports,projectDemoReports,writePreviewReports} from "./showcase-report-center";
import {readShowcaseTaskCenterTasks,saveShowcaseTaskCenterTasks} from "./showcase-task-center";
import {readBusinessSourceRecords,projectBusinessSourceTask,businessSourceEvents,type BusinessSourceKind} from "./project-business-source";
import {ensureFirstGrowthProjectOutline,ensureFirstGrowthDiagnosisSkill,ensureFirstGrowthKnowledge,ensureFirstGrowthReferenceReport} from "./first-growth-project-demo";
import {readDemoStoreBindings,demoStoreServiceActive} from "./store-binding-demo";
import {readDemoCollectionBatches} from "./showcase-collection-batches";
import {reconcileSixDemoProjects} from "./showcase-project-reconcile";
const titles:Record<string,string>={home:"项目中心",active:"进行中项目",mine:"我的项目",recent:"最近访问",templates:"项目模板",archived:"已归档项目"};
const descriptions:Record<string,string>={home:"从目标到成果，掌握项目进度；具体任务执行在任务中心完成。",active:"查看项目进度与关联资源，管理目标和阶段成果。",mine:"查看项目进度与关联资源，创建、配置及管理项目执行计划。",recent:"继续查看近期打开的项目与当前执行进度。",templates:"按业务需求选择官方模板，查看介绍后创建项目。",archived:"归档项目的资料与报告将继续保留，查看详情后可申请恢复。"};
const fmt=(t:number)=>t>10000?new Date(t).toLocaleDateString("zh-CN"):"示例记录";
export function ShowcaseProjectCenter({pathname,onSectionSelect,tabNavigation,organizationId="SM-ENT-000001",memberId="admin"}:{pathname:string;onSectionSelect?:(path:string)=>void;tabNavigation?:ReactNode;organizationId?:string;memberId?:string}){
 const router=useRouter();const route=pathname===PROJECT_ROOT?"home":pathname.split("/").at(-1)||"home";
 const tab=titles[route]?route:"home";
 const [records,setRecords]=useState(()=>readPreviewProjects(organizationId,memberId));const [filter,setFilter]=useState("全部");const [query,setQuery]=useState("");const [search,setSearch]=useState("");
 const [groups,setGroups]=useState<string[]>(readPreviewProjectGroups);const [groupFilter,setGroupFilter]=useState("全部分组");const [groupManager,setGroupManager]=useState(false);const [groupDraft,setGroupDraft]=useState("");const [groupRename,setGroupRename]=useState("");const [editingGroup,setEditingGroup]=useState("");
 const [resourcePreview,setResourcePreview]=useState<{title:string;content:string}|null>(null);
 const [resourcePicker,setResourcePicker]=useState<"store"|"batch"|"skill"|"knowledge"|"report"|null>(null); const [resourceQuery,setResourceQuery]=useState(""); const [unlinkTarget,setUnlinkTarget]=useState<{kind:string;id:string;label:string}|null>(null);
 const [taskRevision,setTaskRevision]=useState(0);
 const [taskPicker,setTaskPicker]=useState(false);const [taskPickerQuery,setTaskPickerQuery]=useState("");const [businessPicker,setBusinessPicker]=useState<BusinessSourceKind|null>(null);const [businessQuery,setBusinessQuery]=useState("");const [taskUnlink,setTaskUnlink]=useState<{id:string;name:string}|null>(null);
 const [detailTab,setDetailTab]=useState<"tasks"|"resources"|"results">("resources");
  const [acceptanceNote,setAcceptanceNote]=useState("");const [acceptanceReportIds,setAcceptanceReportIds]=useState<string[]>([]);
 const [detailId,setDetailId]=useState("");const [templateName,setTemplateName]=useState("");const [confirm,setConfirm]=useState<"archive"|"restore"|null>(null);const [milestone,setMilestone]=useState("");const [progress,setProgress]=useState(0);const [status,setStatus]=useState<Exclude<ProjectStatus,"已归档">>("进行中");const [report,setReport]=useState("");const [notice,setNotice]=useState("");
 const dialog=useRef<HTMLDialogElement>(null);const groupsDialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{if(groupManager&&!groupsDialog.current?.open)groupsDialog.current?.showModal();else if(!groupManager&&groupsDialog.current?.open)groupsDialog.current.close()},[groupManager]);
 const detail=records.find(p=>p.id===detailId);const template=projectTemplates.find(p=>p.name===templateName);
 const linkedTasks:DemoProjectTask[]=detail?(()=>{void taskRevision;return readShowcaseTaskCenterTasks(organizationId,memberId).filter(t=>t.projectId===detail.id)})():[];
 const taskCounters={completed:linkedTasks.filter(t=>t.state==="completed").length,pending:linkedTasks.filter(t=>t.state==="pending").length,errors:linkedTasks.filter(t=>t.state==="errors").length,running:linkedTasks.filter(t=>t.state==="running").length};
 const priorityTasks=[...linkedTasks].sort((a,b)=>({errors:0,pending:1,revision:2,running:3,scheduled:4,completed:5}[a.state]-{errors:0,pending:1,revision:2,running:3,scheduled:4,completed:5}[b.state]));
 const actionableTasks=priorityTasks.filter(t=>t.state==="errors"||t.state==="pending"||t.state==="revision");
 const currentTask=actionableTasks[0]??priorityTasks.find(t=>t.state==="running")??priorityTasks[0];
 const executionTasks=linkedTasks.filter(t=>t.state!=="scheduled"&&t.sourceKind!=="goal"&&t.sourceKind!=="analysis");
 const monitoringTasks=linkedTasks.filter(t=>t.sourceKind==="goal"||t.sourceKind==="analysis");
 const summary=summarizeProjectWorkflow(detail??{status:"进行中"} as PreviewProject,linkedTasks);
 const derivedProgress=summary.progress;
 let derivedStatus=summary.status;
 const linkedReports=detail?readPreviewReports(organizationId,memberId).reports.filter(r=>r.projectId===detail.id):[];
 const resolvedResourceLinks=detail?.links?.map(link=>{
  if(link.kind==="skill"&&!readPersonalPreviewSkills(organizationId,memberId).some(x=>x.id===link.id))return {...link,status:"待配置" as const,note:"该技能目前不在我的技能中"};
  if(link.kind==="knowledge"&&!readKnowledgeState(organizationId,memberId).items.some(x=>x.id===link.id))return {...link,status:"待配置" as const,note:"该知识目前不在我的知识库中"};
  if(link.kind==="report"&&!readPreviewReports(organizationId,memberId).reports.some(x=>x.id===link.id))return {...link,status:"待配置" as const,note:"报告尚未生成或已移除"};
  if(link.kind==="batch"&&!readDemoCollectionBatches(organizationId,memberId).some(batch=>batch.id===link.id))return {...link,status:"待选择" as const,note:"当前账号找不到此商品批次，请重新选择"};
   if(link.kind==="store"){
   const store=readDemoStoreBindings(organizationId).find(x=>x.id===link.id);
   if(!store||store.archived||!store.platformStoreId||(memberId!=="admin"&&store.ownerMemberId!==memberId)||store.connectionIssue||!demoStoreServiceActive(store))return {...link,status:"待选择" as const,note:"当前店铺不可用，需重新选择或确认授权"};
  }
  return link;
 })??[];

 const acceptanceBlockers=[...executionTasks.filter(task=>task.state!=="completed").map(task=>"任务「"+task.name+"」尚未完成"),
  ...resolvedResourceLinks.filter(link=>(link.kind==="store"||link.kind==="batch")&&link.status!=="演示可引用").map(link=>"业务资源「"+link.label+"」需重新确认"),
  ...(detail?.finalAcceptance?.reportIds??[]).filter(id=>!readPreviewReports(organizationId,memberId).reports.some(row=>row.id===id)).map(id=>"验收引用报告已失效："+id)];
 if(summary.acceptanceValid&&acceptanceBlockers.length>0)derivedStatus="待确认";
 const finalAcceptanceValid=summary.acceptanceValid&&acceptanceBlockers.length===0;
  const availableProjectResources=resourcePicker==="store"?readDemoStoreBindings(organizationId).filter(store=>(memberId==="admin"||store.ownerMemberId===memberId)&&!store.archived&&!!store.platformStoreId&&!store.connectionIssue&&demoStoreServiceActive(store)).map(store=>({kind:"store" as const,id:store.id,label:store.name+" · "+store.region,path:"/workbench/stores?storeId="+encodeURIComponent(store.id)})):resourcePicker==="batch"?readDemoCollectionBatches(organizationId,memberId).map(batch=>({kind:"batch" as const,id:batch.id,label:batch.name+" · "+batch.products.length+"款商品",path:"/workbench/data/mine"})):resourcePicker==="skill"?readPersonalPreviewSkills(organizationId,memberId).filter(x=>x.id).map(x=>({kind:"skill" as const,id:x.id!,label:x.name,path:"/workbench/agents/skills/mine"})):resourcePicker==="knowledge"?readKnowledgeState(organizationId,memberId).items.map(x=>({kind:"knowledge" as const,id:x.id,label:x.name,path:"/workbench/ai/knowledge/mine"})):resourcePicker==="report"?readPreviewReports(organizationId,memberId).reports.map(x=>({kind:"report" as const,id:x.id,label:x.title,path:"/workbench/ai/reports/all"})):[];
 const visibleProjectResources=availableProjectResources.filter(x=>x.label.toLocaleLowerCase().includes(resourceQuery.toLocaleLowerCase())&&(!detail?.links?.some(link=>link.kind===x.kind&&link.id===x.id)));
 const attachResource=(item:(typeof availableProjectResources)[number])=>{
  if(!detail)return;
  const existing=detail.links??[];
   const staleForKind=(link:(typeof existing)[number])=>link.kind===item.kind&&["store","batch"].includes(link.kind)&&
    (link.status==="待选择"||link.status==="待配置"||
     (link.kind==="store"&&!readDemoStoreBindings(organizationId).some(store=>store.id===link.id&&(memberId==="admin"||store.ownerMemberId===memberId)&&!store.archived&&store.platformStoreId&&demoStoreServiceActive(store)))||
     (link.kind==="batch"&&!readDemoCollectionBatches(organizationId,memberId).some(batch=>batch.id===link.id)));
   const links=[...existing.filter(link=>!staleForKind(link)),{...item,status:"演示可引用" as const,note:item.kind==="report"?"已有报告作为执行参考；不改变报告来源":undefined}];
  if(save({...detail,links,resources:links.map(link=>link.label),scope:detail.scope,updated:Date.now()})){setResourcePicker(null);setResourceQuery("");setNotice("已关联当前账户中的"+(item.kind==="store"?"店铺":item.kind==="batch"?"商品批次":"资源")+"，原始数据仍由对应业务模块管理")}
 };
 const unlinkResource=()=>{
  if(!detail||!unlinkTarget)return;
  const links=(detail.links??[]).filter(x=>!(x.kind===unlinkTarget.kind&&x.id===unlinkTarget.id));
  if(save({...detail,links,resources:links.map(link=>link.label),updated:Date.now()})){setUnlinkTarget(null);setNotice("已解除项目引用，原资源未删除")}
 };
 const availableTasks=detail?readShowcaseTaskCenterTasks(organizationId,memberId).filter(task=>!task.projectId&&[task.name,task.description].join(" ").toLocaleLowerCase().includes(taskPickerQuery.toLocaleLowerCase())):[];
 const availableBusinessSources=businessPicker?readBusinessSourceRecords(organizationId,memberId).filter(source=>source.kind===businessPicker&&[source.name,source.subtitle,source.id].join(" ").toLocaleLowerCase().includes(businessQuery.toLocaleLowerCase())):[];
 const linkBusinessSource=(kind:BusinessSourceKind,id:string)=>{
  if(!detail||detail.status==="已归档")return;
  const source=readBusinessSourceRecords(organizationId,memberId).find(row=>row.kind===kind&&row.id===id);
  if(!source){setNotice("来源记录不再可用，请刷新后重新选择");return;}
  const task=projectBusinessSourceTask(source,detail.id);
  const rows=readShowcaseTaskCenterTasks(organizationId,memberId);
  if(rows.some(row=>row.projectId===detail.id&&row.sourceKind===source.kind&&row.sourceId===source.id)){
   setNotice("这条业务记录已经关联当前项目，请在执行任务中查看");return;
  }
  saveShowcaseTaskCenterTasks(organizationId,memberId,[task,...rows]);
  setBusinessPicker(null);setBusinessQuery("");
  setNotice("已引用原业务记录："+source.name+"。状态由原业务模块决定，不会在项目中重复审核。");
 };

 const attachTask=(taskId:string)=>{
  if(!detail||detail.status==="已归档")return;
  const rows=readShowcaseTaskCenterTasks(organizationId,memberId);
  const task=rows.find(t=>t.id===taskId);
  if(!task||task.projectId){setNotice("此任务已关联其他项目，不能重复归属");return;}
  saveShowcaseTaskCenterTasks(organizationId,memberId,rows.map(row=>row.id===taskId?{...row,projectId:detail.id}:row));
  setTaskPicker(false);setTaskPickerQuery("");setNotice("已关联已有任务："+task.name+"。任务仍由任务中心执行和管理。");
 };
 const detachTask=()=>{
   if(!detail||detail.status==="已归档"||!taskUnlink)return;
   const rows=readShowcaseTaskCenterTasks(organizationId,memberId);
   const target=rows.find(row=>row.id===taskUnlink.id&&row.projectId===detail.id);
   if(!target||target.id.startsWith("demo-task-")){setNotice("无法解除这个内置演示流程任务");setTaskUnlink(null);return;}
   saveShowcaseTaskCenterTasks(organizationId,memberId,rows.map(row=>row.id===target.id?{...row,projectId:undefined}:row));
   setTaskUnlink(null);
   setNotice("已解除任务与项目的关系，任务记录和执行结果仍保留在任务中心");
  };
 const relatedTaskLabel=(task:DemoProjectTask)=>task.businessPath?"前往业务处理":task.state==="errors"?"去处理":task.state==="pending"?"去确认":task.state==="revision"?"去修改":"查看任务";
 const addProjectTask=(id:string)=>{close();router.push("/workbench/ai/chat/new?preview=1&taskMode=task&projectId="+encodeURIComponent(id))};
 const taskDetailUrl=(task:DemoProjectTask)=>"/workbench/ai/tasks?preview=1&projectId="+encodeURIComponent(task.projectId??detail?.id??"")+"&taskId="+encodeURIComponent(task.id);
 const taskLabel=(state:DemoProjectTask["state"])=>({pending:"待确认",running:"进行中",completed:"已完成",errors:"异常阻断",scheduled:"定时计划",revision:"待修改"}[state]);
 const goProjectTasks=(id:string)=>{close();router.push("/workbench/ai/tasks?preview=1&projectId="+encodeURIComponent(id))};
 const previewResource=(kind:string,id:string)=>{
  if(kind==="skill"){const item=readPersonalPreviewSkills(organizationId,memberId).find(s=>s.id===id);if(item){setResourcePreview({title:item.name,content:item.description});return;}}
  if(kind==="knowledge"){const item=readKnowledgeState(organizationId,memberId).items.find(k=>k.id===id);if(item){setResourcePreview({title:item.name,content:item.description});return;}}
  if(kind==="report"){const item=readPreviewReports(organizationId,memberId).reports.find(r=>r.id===id);if(item){setResourcePreview({title:item.title,content:item.summary});return;}}
  setNotice("此引用在当前账号中已经找不到原始记录，请重新选择或移除失效引用。");
 };

 const refresh=()=>setRecords(readPreviewProjects(organizationId,memberId));
 useEffect(()=>{const handler=(event:Event)=>{const detail=(event as CustomEvent<{organizationId:string;memberId:string}>).detail;if(detail?.organizationId===organizationId&&detail?.memberId===memberId)refresh()};window.addEventListener("shuomi-projects-changed",handler);return()=>window.removeEventListener("shuomi-projects-changed",handler)},[organizationId,memberId]);
 useEffect(()=>{const handler=()=>setTaskRevision(x=>x+1);window.addEventListener("shuomi-project-tasks-changed",handler);window.addEventListener("shuomi-reports-changed",handler);window.addEventListener("shuomi:pod:print-lineage:change",handler);window.addEventListener("shuomi:demo-batches-updated",handler);businessSourceEvents.forEach(event=>window.addEventListener(event,handler));return()=>{window.removeEventListener("shuomi-project-tasks-changed",handler);window.removeEventListener("shuomi-reports-changed",handler);window.removeEventListener("shuomi:pod:print-lineage:change",handler);window.removeEventListener("shuomi:demo-batches-updated",handler);businessSourceEvents.forEach(event=>window.removeEventListener(event,handler))}},[]);
 const persistGroups=(next:string[])=>{try{writePreviewProjectGroups(next);setGroups(next);return true}catch{setNotice("分组保存失败，请检查浏览器存储权限。");return false}};
 const addGroup=()=>{const name=groupDraft.trim();if(!name||name.length>40||groups.includes(name))return;if(persistGroups([...groups,name])){setGroupDraft("");setNotice("已创建分组，可在项目详情中分配项目。")}};
 const renameGroup=(old:string)=>{const name=groupRename.trim();if(!name||name.length>40||groups.some(g=>g===name&&g!==old))return;try{const next=readPreviewProjects(organizationId,memberId).map(p=>p.group===old?{...p,group:name}:p);writePreviewProjectGroups(groups.map(g=>g===old?name:g));for(const row of next.filter(p=>p.group===name))savePreviewProject(row,organizationId,memberId);setGroups(groups.map(g=>g===old?name:g));refresh();setGroupFilter(v=>v===old?name:v);setEditingGroup("");setGroupRename("");setNotice("分组名称已更新，关联项目仍保留。")}catch{setNotice("分组重命名失败，请重试。")}};
 const deleteGroup=(name:string)=>{try{for(const project of readPreviewProjects(organizationId,memberId).filter(p=>p.group===name))savePreviewProject({...project,group:undefined},organizationId,memberId);if(persistGroups(groups.filter(g=>g!==name))){refresh();setGroupFilter(v=>v===name?"全部分组":v);setNotice("分组已删除，所属项目已转为未分组，没有删除项目。")}}catch{setNotice("分组删除失败，请重试。")}};
 useEffect(()=>{
 if(organizationId!=="SM-ENT-000001"||memberId!=="admin")return;
 ensureProjectDemoWorkspace(organizationId,memberId);
 upgradeLegacyDemoProjects(organizationId,memberId);
 const marker="shuomi-project-resource-fixtures-v1:"+organizationId+":"+memberId;
 if(sessionStorage.getItem(marker)!=="done"){
  const existingSkills=readPersonalPreviewSkills(organizationId,memberId);
  for(const item of projectDemoSkills)if(!existingSkills.some(saved=>saved.id===item.id))savePersonalPreviewSkill(item,organizationId,memberId);
  const knowledge=readKnowledgeState(organizationId,memberId);
  const extraKnowledge=projectDemoKnowledge.filter(item=>!knowledge.items.some(saved=>saved.id===item.id));
  if(extraKnowledge.length)writeKnowledgeState(organizationId,memberId,{...knowledge,items:[...knowledge.items,...extraKnowledge]});
  const reports=readPreviewReports(organizationId,memberId);
  const extraReports=projectDemoReports.filter(item=>!reports.reports.some(saved=>saved.id===item.id));
  if(extraReports.length)writePreviewReports(organizationId,memberId,{...reports,reports:[...reports.reports,...extraReports]});
  sessionStorage.setItem(marker,"done");
 }
 const growthSeed="shuomi-project-growth-initialized-once-v1:"+organizationId+":"+memberId;
 if(sessionStorage.getItem(growthSeed)!=="done"){
  ensureFirstGrowthProjectOutline(organizationId,memberId);
  ensureFirstGrowthDiagnosisSkill(organizationId,memberId);
  ensureFirstGrowthKnowledge(organizationId,memberId);
  ensureFirstGrowthReferenceReport(organizationId,memberId);
  sessionStorage.setItem(growthSeed,"done");
 }
 reconcileSixDemoProjects(organizationId,memberId);
 refresh();
},[organizationId,memberId,pathname]);
 useEffect(()=>{refresh();setDetailId("");setTemplateName("");setConfirm(null);setFilter(new URLSearchParams(location.hash.split("?")[1]||"").get("status")||"全部");setGroupFilter("全部分组");setGroups(readPreviewProjectGroups());setGroupManager(false);setQuery("");setSearch("")},[pathname]);
 useEffect(()=>{const params=new URLSearchParams((location.hash.split("?")[1]||location.search.slice(1)));const requested=params.get("projectId");if(!requested)return;const found=readPreviewProjects(organizationId,memberId).find(p=>p.id===requested);if(!found)return;setDetailId(found.id);setDetailTab("tasks");setMilestone(found.milestone);setProgress(found.progress);setStatus(found.status==="已归档"?found.previousStatus||"进行中":found.status)},[pathname]);
 useEffect(()=>{if((detailId||templateName)&&!dialog.current?.open)dialog.current?.showModal();else if(!detailId&&!templateName&&dialog.current?.open)dialog.current.close()},[detailId,templateName]);
 const go=(suffix="",state="")=>{setDetailId("");setTemplateName("");const target=PROJECT_ROOT+(suffix?"/"+suffix:"");if(onSectionSelect)onSectionSelect(target);else router.push(target+"?preview=1"+(state?"&status="+encodeURIComponent(state):""));if(state||suffix===tab)setFilter(state||"全部")};
 const save=(p:PreviewProject)=>{try{savePreviewProject(p,organizationId,memberId);refresh();return true}catch{setNotice("无法保存本地演示记录，请检查浏览器存储权限。");return false}};
 const open=(p:PreviewProject)=>{setDetailTab("tasks");save({...p,visited:Date.now()});setDetailId(p.id);setMilestone(p.milestone);setProgress(p.progress);setStatus(p.status==="已归档"?p.previousStatus||"进行中":p.status);setReport("");setConfirm(null)};
 const close=()=>{setAcceptanceNote("");setAcceptanceReportIds([]);setDetailId("");setTemplateName("");setConfirm(null);setTaskPicker(false);setTaskPickerQuery("");setTaskUnlink(null);setBusinessPicker(null);setBusinessQuery("");setResourcePicker(null);setUnlinkTarget(null);setResourcePreview(null)};
 const confirmFinalAcceptance=()=>{
   if(!detail||detail.status==="已归档")return;
   if(!summary.readyForAcceptance||acceptanceBlockers.length){setNotice("仍存在未完成任务或失效业务资源，无法完成最终验收");return;}
   const conclusion=acceptanceNote.trim();if(conclusion.length<8){setNotice("请填写至少8个字的项目成果验收结论");return;}
   const now=Date.now();const next:PreviewProject={...detail,status:"已完成",progress:100,updated:now,milestone:"最终成果验收通过",finalAcceptance:{confirmedAt:now,confirmedBy:memberId,conclusion,taskFingerprint:summary.fingerprint,reportIds:acceptanceReportIds.filter(id=>linkedReports.some(r=>r.id===id))}};
   if(save(next)){setAcceptanceNote("");setAcceptanceReportIds([]);setNotice("最终验收已记录，项目正式完成；原业务记录和报告保持不变")}
  };
  const update=()=>{if(!detail||detail.status==="已归档"||!milestone.trim())return;if(status==="已完成"&&!finalAcceptanceValid){setDetailTab("results");setNotice("请先完成项目成果核对和最终验收，再将项目标记为已完成");return;}const resolved=finalAcceptanceValid?"已完成":executionTasks.length?derivedStatus:status==="已完成"?"待确认":status;const next={...detail,milestone:milestone.trim(),progress:executionTasks.length?(derivedProgress??0):resolved==="已完成"?100:Math.min(progress,99),status:resolved,updated:Date.now()};if(save(next))setNotice("项目进展已保存")};
 const archive=()=>{if(!detail)return;const now=Date.now();const next:PreviewProject=confirm==="restore"?{...detail,status:detail.previousStatus||"进行中",archivedAt:undefined,updated:now}:{...detail,status:"已归档",previousStatus:detail.status==="已归档"?detail.previousStatus:detail.status,archivedAt:now,updated:now};if(save(next)){setNotice(confirm==="restore"?"项目已恢复":"项目已归档，成果已保留");close()}};
 const chat=(mode:"create"|"reference",value="")=>{close();router.push(projectChatUrl(mode,value))};
 const projectStatus=(p:PreviewProject):ProjectStatus=>{
  const summary=summarizeProjectWorkflow(p,readShowcaseTaskCenterTasks(organizationId,memberId).filter(t=>t.projectId===p.id));
  if(!summary.acceptanceValid||p.status==="已归档")return summary.status;
  const invalid=(p.links??[]).some(link=>link.kind==="store"?!readDemoStoreBindings(organizationId).some(store=>store.id===link.id&&!store.archived&&!!store.platformStoreId&&(memberId==="admin"||store.ownerMemberId===memberId)&&!store.connectionIssue&&demoStoreServiceActive(store)):link.kind==="batch"&&!readDemoCollectionBatches(organizationId,memberId).some(batch=>batch.id===link.id));
  const missingReports=(p.finalAcceptance?.reportIds??[]).some(id=>!readPreviewReports(organizationId,memberId).reports.some(report=>report.id===id));
  return invalid||missingReports?"待确认":summary.status;
 };
 const view=records.filter(p=>tab==="archived"?p.status==="已归档":tab==="recent"?p.status!=="已归档"&&p.visited>0:tab==="active"?["进行中","待确认"].includes(projectStatus(p)):p.status!=="已归档").filter(p=>(filter==="全部"||(projectStatus(p)===filter||p.category===filter))&&[p.name,p.goal,p.scope,p.category,p.milestone].join(" ").includes(search)).sort((a,b)=>(tab==="recent"||filter==="最近访问")?b.visited-a.visited:b.updated-a.updated);
 const visible=tab==="home"?view.slice(0,4):view;
 const templates=projectTemplates.filter(p=>(filter==="全部"||p.category===filter)&&[p.name,p.description].join(" ").includes(search));
 const archivedCategories=[...new Set(records.filter(p=>p.status==="已归档").map(p=>p.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"zh-CN"));
 const filters=tab==="templates"?["全部","店铺经营","商品开发","商品优化","OPC创业"]:tab==="archived"?(archivedCategories.length>1?["全部",...archivedCategories]:[]):tab==="active"?["全部","进行中","待确认"]:["全部","进行中","待确认","已完成"];
 return <main className={s.page} data-project-showcase="true">
 <header className={s.hero}><div><div className={s.breadcrumb}>AI工作台 / 项目中心</div><h1>项目中心</h1><p>查看项目进度、历史访问和模板，按需继续已有工作。</p></div><button className={s.primary} onClick={()=>chat("create")}><Plus size={16}/>新建项目</button></header>
 {tabNavigation}
 {notice&&<div className={s.notice} role="status">{notice}<button onClick={()=>setNotice("")} aria-label="关闭提示">×</button></div>}
 {tab==="home"&&<div className={s.guide} aria-label="项目指南">
  <section className={s.guideIntro}>
   <h2>一个项目，集中管理目标、AI会话、任务和成果</h2>
   <p>将相关工作放进同一个项目，持续追踪进度、保存讨论背景和阶段成果，不必反复查找。</p>
  </section>
  <section className={s.guideSection} aria-labelledby="project-guide-capabilities">
   <h2 id="project-guide-capabilities">项目可以帮你做什么？</h2>
   <div className={s.guideCapabilities}>
    {[
     {title:"明确项目目标",detail:"设定目标、业务范围和里程碑，知道每个阶段要完成什么。",Icon:Target},
     {title:"关联AI会话",detail:"将相关讨论归入项目，方便延续业务背景和决策过程。",Icon:MessagesSquare},
     {title:"跟踪执行任务",detail:"关联任务，在任务中心处理执行、待确认和异常事项。",Icon:ListChecks},
     {title:"沉淀项目成果",detail:"记录阶段成果和报告，方便回顾、复用与归档。",Icon:FileCheck2}
    ].map(({title,detail,Icon})=><article key={title}><div className={s.guideCapabilityTitle}><Icon size={20} aria-hidden="true"/><h3>{title}</h3></div><p>{detail}</p></article>)}
   </div>
  </section>
  <section className={s.guideSection} aria-labelledby="project-guide-start">
   <h2 id="project-guide-start">创建项目，只需要三步</h2>
   <div className={s.guideSteps}>{[
    ["01","创建项目","填写项目名称、目标和业务范围"],
    ["02","关联工作","关联AI会话、任务和相关资源"],
    ["03","持续推进","查看进度、处理确认并保存成果"]
   ].map(([number,title,description])=><article key={number}><b>{number}</b><h3>{title}</h3><p>{description}</p></article>)}</div>
   <div className={s.guideActions}><button type="button" onClick={()=>go("templates")}>查看项目模板</button></div>
  </section>
 </div>}
 {tab!=="home"&& <section className={s.panel}><header className={s.sectionHead}><div><h2>{tab==="templates"?"官方模板列表":tab==="archived"?"已归档项目":tab==="recent"?"最近访问":"我的项目"}</h2><p>{tab==="templates"?"按分类查找模板，先查看介绍，再决定使用。":tab==="home"?"按最近更新排序 · 显示 "+visible.length+" 项":visible.length+" 个项目"}</p></div></header>
 <form className={s.filters} onSubmit={e=>{e.preventDefault();setSearch(query.trim())}}>{filters.length>0&&<div className={s.tabs}>{filters.map(f=><button type="button" key={f} aria-pressed={filter===f} className={filter===f?s.selected:""} onClick={()=>setFilter(f)}>{f}</button>)}</div>}<div className={s.search}><input aria-label="搜索项目名称、业务或店铺" placeholder={tab==="templates"?"搜索模板名称或关键词":"搜索项目名称、业务或店铺"} value={query} onChange={e=>setQuery(e.target.value)}/><button type="button" onClick={()=>{setFilter("全部");setGroupFilter("全部分组");setSearch("");setQuery("")}}>重置</button><button className={s.primary}>确定</button></div></form>
 {tab==="templates"?<div className={s.cards}>{templates.map((t,i)=><article className={s.card} data-tone={i} key={t.name}><h3>{t.name}</h3><p>{t.description}</p><span className={s.tag}>{t.category}</span><footer><button onClick={()=>setTemplateName(t.name)}>介绍</button><button className={s.primary} onClick={()=>chat("create",t.name)}>使用</button></footer></article>)}{!templates.length&&<p className={s.empty}>未找到匹配模板</p>}</div>:<div className={s.tableWrap}><table className={s.table}><thead><tr>{["项目与目标","关联范围","当前里程碑",tab==="archived"?"归档时间":"项目进展","操作"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{visible.map(p=><tr key={p.id} data-project-id={p.id}><td><strong>{p.name}</strong><small>{p.goal}</small></td><td>{p.scope}<small>{p.category}</small></td><td>{p.milestone}</td><td>{tab==="archived"?<small>{fmt(p.archivedAt||0)}</small>:<small>{(()=>{const all=readShowcaseTaskCenterTasks(organizationId,memberId).filter(t=>t.projectId===p.id);const summary=summarizeProjectWorkflow(p,all);return summary.total?`${summary.completed}/${summary.total} 项执行任务已完成`:"暂无关联执行任务"})()}</small>}<span className={s.status} data-status={projectStatus(p)}>{projectStatus(p)}</span></td><td><button onClick={()=>open(p)}>{tab==="recent"?"继续查看":"查看详情"}</button></td></tr>)}</tbody></table>{!visible.length&&<div className={s.empty}>暂无匹配项目，可重置筛选或新建项目。</div>}</div>}
 </section>}

 <dialog ref={dialog} className={`${s.dialog} ${detail?s.projectDialog:""}`} onClose={close} aria-label={template?"模板介绍":"项目详情"}>{template?<><header><h2>模板介绍</h2><button aria-label="关闭" onClick={close}>×</button></header><h3>{template.name}</h3><p>{template.description}</p><div className={s.milestones}>{template.milestones.map((m,i)=><div key={m}><b>0{i+1}</b>{m}</div>)}</div><footer><button onClick={close}>返回</button><button className={s.primary} onClick={()=>chat("create",template.name)}>使用模板</button></footer></>:detail?<>
 <header className={s.projectDialogHeader}><div><h2>项目详情</h2><p>{detail.name}</p></div><button type="button" aria-label="关闭项目详情" onClick={close}>×</button></header>
 <div className={s.projectDetailBody}>
  <aside className={s.projectSide}>
   <div className={s.projectIdentity}><span className={s.status} data-status={derivedStatus}>{derivedStatus}</span><strong>{executionTasks.length?executionTasks.filter(t=>t.state==="completed").length+"/"+executionTasks.length+" 项完成":"暂无执行任务"}</strong></div>
   {executionTasks.length?<><div className={s.projectProgressTrack}><span style={{width:(derivedProgress??0)+"%"}}/></div><p className={s.projectProgressCaption}>按一次性执行任务完成数计算（定时计划、持续经营监控不计入），不代表经营目标达成率</p></>:<p className={s.projectProgressCaption}>暂无关联执行任务；可仅引用资源或按需创建任务。</p>}
   <div className={s.projectFact}><small>当前阶段</small><strong>{detail.milestone}</strong></div>
   <div className={s.projectFact}><small>项目业务范围</small><span>{detail.scope}</span></div>{resolvedResourceLinks.some(link=>link.kind==="store"&&link.status==="演示可引用")&&<div className={s.projectFact}><small>已引用店铺</small><span>{resolvedResourceLinks.filter(link=>link.kind==="store"&&link.status==="演示可引用").map(link=>link.label).join("、")}</span></div>}
   <div className={s.projectFact}><small>当前工作</small><span>{currentTask?.name??"暂无关联任务"}</span></div>
   <div className={s.projectFact}><small>项目目标</small><span>{detail.goal}</span></div>
    {detail.status!=="已归档"&&<div className={s.projectFact} aria-label="更新项目进展">
      <small>更新项目状态与里程碑</small>
      {executionTasks.length?<small>当前项目状态「{derivedStatus}」由关联任务自动计算；可更新里程碑，不可手动覆盖任务结果。</small>:<select aria-label="项目状态" value={status} onChange={e=>setStatus(e.target.value as Exclude<ProjectStatus,"已归档">)}>
        <option value="进行中">进行中</option><option value="待确认">待确认</option><option value="已完成">已完成</option>
      </select>}
      <input aria-label="当前项目里程碑" value={milestone} maxLength={100} onChange={e=>setMilestone(e.target.value)} placeholder="当前里程碑"/>
      <button type="button" onClick={update} disabled={!milestone.trim()}>保存进展</button>
    </div>}
  </aside>
  <section className={s.projectMain}>
   <nav className={s.projectDetailTabs} aria-label="项目详情内容">
    {([{id:"tasks",label:"执行任务"},{id:"resources",label:"项目资源"},{id:"results",label:"项目成果"}] as const).map(item=><button type="button" key={item.id} aria-pressed={detailTab===item.id} className={detailTab===item.id?s.detailTabActive:""} onClick={()=>setDetailTab(item.id)}>{item.label}</button>)}
   </nav>
   <div className={s.projectTabContent}>
    {detailTab==="tasks"?<>
     {detail.stages?.length?<><div className={s.projectTabHeading}><h3>项目规划步骤</h3><span>仅展示规划，不代表实际业务已执行</span></div><div className={s.projectCompactList}>{detail.stages.map((stage,index)=><div key={stage.title} className={s.projectCompactRow}><div><strong>{String(index+1).padStart(2,"0")} · {stage.title}</strong><small>{stage.detail}</small></div><span className={s.projectTaskStatus}>规划</span></div>)}</div></>:null}
     <div className={s.projectTabHeading}><h3>当前需要处理</h3><span>{actionableTasks.length?actionableTasks.length+" 项待处理":"暂无待确认或异常"}</span></div>
     {actionableTasks.length?<div className={s.projectCompactList}>{actionableTasks.map(t=><div key={t.id} className={s.projectCompactRow}><div><strong>{t.name}</strong><small>{t.description}</small></div><button type="button" className={s.primary} onClick={()=>{close();router.push(t.businessPath?t.businessPath+(t.businessPath.includes("?")?"&":"?")+"preview=1":taskDetailUrl(t))}}>{relatedTaskLabel(t)}</button></div>)}</div>:<p className={s.projectEmpty}>当前没有需要人工处理的事项。</p>}
     {monitoringTasks.length>0&&<p className={s.projectEmpty}>另有 {monitoringTasks.length} 项经营指标或目标持续监控，仍可查看和处理预警，但不计入项目执行完成率。</p>}
      <div className={s.projectTabHeading}><h3>执行任务</h3><span>已完成 {executionTasks.filter(t=>t.state==="completed").length} / 共 {executionTasks.length} 项 · 定时计划与经营监控单独管理</span></div>
     {linkedTasks.length?<div className={s.projectCompactList}>{priorityTasks.map(t=><div key={t.id} className={s.projectCompactRow}><div><strong>{t.name}</strong><small>{t.time}</small></div><span className={s.projectTaskStatus} data-task-state={t.state}>{taskLabel(t.state)}</span><button type="button" onClick={()=>{close();router.push(taskDetailUrl(t))}}>查看</button>{detail.status!=="已归档"&&!t.id.startsWith("demo-task-")&&<button type="button" onClick={()=>setTaskUnlink({id:t.id,name:t.name})}>解除关联</button>}</div>)}</div>:<p className={s.projectEmpty}>暂无关联任务</p>}
     <div className={s.projectResourcePickerActions}>{detail.status!=="已归档"&&<><button type="button" className={s.primary} onClick={()=>addProjectTask(detail.id)}>新建关联任务</button><button type="button" onClick={()=>{setTaskPicker(true);setTaskPickerQuery("")}}>引用已有任务</button><button type="button" onClick={()=>{setBusinessPicker("listing");setBusinessQuery("")}}>关联业务记录</button></>}<button type="button" className={s.projectAllTasks} onClick={()=>goProjectTasks(detail.id)}>查看全部任务</button></div>
    </>:detailTab==="resources"?<>
     <div className={s.projectTabHeading}><h3>项目引用资源</h3><span>共 {resolvedResourceLinks.length} 项</span></div><div className={s.projectResourcePickerActions}>{detail.status!=="已归档"&&<><button type="button" onClick={()=>{setResourcePicker("store");setResourceQuery("")}}>选择已有店铺</button><button type="button" onClick={()=>{setResourcePicker("batch");setResourceQuery("")}}>选择商品批次</button><button type="button" onClick={()=>{setResourcePicker("skill");setResourceQuery("")}}>引用技能</button><button type="button" onClick={()=>{setResourcePicker("knowledge");setResourceQuery("")}}>引用知识</button><button type="button" onClick={()=>{setResourcePicker("report");setResourceQuery("")}}>引用已有报告</button></>}</div><p className={s.projectEmpty}>引用不改变资源归属；解除引用也不会删除原资源。</p>
     {resolvedResourceLinks.length?<div className={s.projectCompactList}>{resolvedResourceLinks.map(link=><div key={link.kind+":"+link.id} className={s.projectResourceRow}><div><strong>{link.label}</strong><small>{link.status}{link.note?" · "+link.note:""}</small></div><div>{["skill","knowledge","report"].includes(link.kind)?<button type="button" onClick={()=>previewResource(link.kind,link.id)}>查看</button>:null}{link.path?<button type="button" onClick={()=>{const path=link.path;if(!path)return;router.push(link.kind==="store"?"/workbench/stores?preview=1&storeId="+encodeURIComponent(link.id):path+(path.includes("?")?"&":"?")+"preview=1")}}>前往</button>:null}{detail.status!=="已归档"&&<button type="button" onClick={()=>setUnlinkTarget({kind:link.kind,id:link.id,label:link.label})}>解除引用</button>}</div></div>)}</div>:<p className={s.projectEmpty}>暂无关联资源</p>}
    </>:<>
     <div className={s.projectTabHeading}><h3>最终成果验收</h3><span>{finalAcceptanceValid?"已确认完成":summary.readyForAcceptance?"待最终确认":"等待执行任务完成"}</span></div>
       {finalAcceptanceValid&&detail.finalAcceptance?<div className={s.projectStageBlock}><strong>最终验收已通过</strong><p>确认人：{detail.finalAcceptance.confirmedBy} · {new Date(detail.finalAcceptance.confirmedAt).toLocaleString("zh-CN")}</p><p>{detail.finalAcceptance.conclusion}</p><small>报告引用 {detail.finalAcceptance.reportIds.length} 份；业务审核仍由原模块负责</small></div>:<>
        <p className={s.projectEmpty}>任务执行完成不代表项目目标已经验收。请核对实际任务结果、业务记录及可用成果后，再确认项目完成。报告可选，不能强制所有项目生成报告。</p>
        {acceptanceBlockers.length?<div className={s.projectStageBlock}><h4>待解决事项（{acceptanceBlockers.length}）</h4>{acceptanceBlockers.map((text,i)=><p key={i}>{text}</p>)}</div>:<p className={s.projectEmpty}>已满足任务完成条件，请填写最终成果结论并确认。</p>}
        {detail.status!=="已归档"&&<div className={s.projectStageBlock}>
          <label htmlFor="project-final-acceptance">最终验收结论</label>
          <textarea id="project-final-acceptance" aria-label="最终验收结论" value={acceptanceNote} onChange={e=>setAcceptanceNote(e.target.value)} maxLength={2000} rows={3} placeholder="记录完成的目标、证据和仍需关注的事项；不能将模拟上架当作真实平台回执"/>
          {linkedReports.length>0&&<div><strong>引用本项目报告（可选）</strong>{linkedReports.map(r=><label key={r.id} style={{display:"flex",alignItems:"center",gap:8,marginTop:8}}><input type="checkbox" checked={acceptanceReportIds.includes(r.id)} onChange={e=>setAcceptanceReportIds(old=>e.target.checked?[...old,r.id]:old.filter(x=>x!==r.id))}/>{r.title}</label>)}</div>}
          <button type="button" className={s.primary} disabled={!summary.readyForAcceptance||acceptanceBlockers.length>0||acceptanceNote.trim().length<8} onClick={confirmFinalAcceptance}>确认项目最终完成</button>
        </div>}
       </>}
       <div className={s.projectTabHeading}><h3>项目产生的成果</h3><span>{linkedReports.length} 份来源于本项目的报告</span></div>
     {linkedReports.length?<div className={s.projectCompactList}>{linkedReports.map(r=><div key={r.id} className={s.projectCompactRow}><div><strong>{r.title}</strong><small>演示报告 · 来源项目已关联 · {new Date(r.createdAt).toLocaleDateString("zh-CN")}</small></div><button type="button" onClick={()=>previewResource("report",r.id)}>查看</button>{r.documentPath?<a className={s.projectDocumentLink} href={"https://github.com/zhonghaizhong/shuomi/blob/main/public"+r.documentPath} target="_blank" rel="noopener noreferrer">文档</a>:null}</div>)}</div>:<p className={s.projectEmpty}>暂无本项目生成的报告；可继续会话生成阶段或最终报告。已有报告请在项目资源中引用。</p>}
     {detail.reports.length>0?<div className={s.projectStageBlock}><h4>历史阶段备注</h4><p className={s.projectEmpty}>{detail.reports.join(" · ")}</p></div>:null}
    </>}
   </div>
  </section>
 </div>
 <footer className={s.projectDialogFooter}>{confirm?<><span>{confirm==="archive"?"确认归档？项目成果将保留。":"确认恢复此项目？"}</span><button type="button" onClick={()=>setConfirm(null)}>取消</button><button className={s.primary} type="button" onClick={archive}>{confirm==="archive"?"确认归档":"确认恢复"}</button></>:<><button type="button" onClick={close}>关闭</button>{detail.status==="已归档"?<button className={s.primary} type="button" onClick={()=>setConfirm("restore")}>恢复项目</button>:<><button type="button" onClick={()=>setConfirm("archive")}>归档项目</button><button className={s.primary} type="button" onClick={()=>chat("reference",detail.id)}>继续会话</button></>}</>}</footer>
 </>:null}
 {businessPicker&&detail&&<div className={s.projectOverlay} onMouseDown={e=>{if(e.target===e.currentTarget)setBusinessPicker(null)}}><section className={s.projectPickerDialog} role="dialog" aria-modal="true" aria-label="关联业务记录"><header><h2>关联原业务记录</h2><button type="button" aria-label="关闭业务记录选择" onClick={()=>setBusinessPicker(null)}>×</button></header><div className={s.projectResourcePickerActions}>{([{kind:"listing",label:"商品刊登"},{kind:"order",label:"订单履约"},{kind:"goal",label:"经营目标"},{kind:"analysis",label:"经营分析"}] as const).map(item=><button type="button" aria-pressed={businessPicker===item.kind} key={item.kind} onClick={()=>{setBusinessPicker(item.kind);setBusinessQuery("")}}>{item.label}</button>)}</div><input aria-label="搜索业务记录" value={businessQuery} onChange={e=>setBusinessQuery(e.target.value)} placeholder="搜索商品、订单号或经营目标"/><p className={s.projectEmpty}>从当前账号有权访问的业务记录中选择。审核与履约由原业务模块负责，项目仅跟踪状态。</p><div className={s.projectPickerItems}>{availableBusinessSources.map(item=><div key={item.kind+item.id} className={s.projectResourceRow}><div><strong>{item.name}</strong><small>{item.subtitle} · {item.summary}</small></div><button type="button" className={s.primary} onClick={()=>linkBusinessSource(item.kind,item.id)}>关联</button></div>)}{!availableBusinessSources.length&&<p className={s.projectEmpty}>当前没有符合条件的业务记录，可先在原业务模块创建或检查权限。</p>}</div><footer><button type="button" onClick={()=>setBusinessPicker(null)}>关闭</button></footer></section></div>}
  {taskPicker&&detail&&<div className={s.projectOverlay} onMouseDown={e=>{if(e.target===e.currentTarget)setTaskPicker(false)}}><section className={s.projectPickerDialog} role="dialog" aria-modal="true" aria-label="引用已有任务"><header><h2>引用已有任务</h2><button type="button" aria-label="关闭任务选择" onClick={()=>setTaskPicker(false)}>×</button></header><input aria-label="搜索未关联任务" value={taskPickerQuery} onChange={e=>setTaskPickerQuery(e.target.value)} placeholder="搜索任务名称"/><div className={s.projectPickerItems}>{availableTasks.map(task=><div key={task.id} className={s.projectResourceRow}><div><strong>{task.name}</strong><small>{task.state==="pending"?"待确认":task.state==="completed"?"已完成":task.state==="errors"?"异常":task.state==="running"?"进行中":"其他状态"} · {task.scope}</small></div><button type="button" className={s.primary} onClick={()=>attachTask(task.id)}>引用</button></div>)}{!availableTasks.length&&<p className={s.projectEmpty}>暂无未关联的任务，可新建关联任务或在硕米Chat发起任务。</p>}</div><footer><button type="button" onClick={()=>setTaskPicker(false)}>关闭</button></footer></section></div>}
 {resourcePicker&&detail&&<div className={s.projectOverlay} onMouseDown={e=>{if(e.target===e.currentTarget)setResourcePicker(null)}}><section className={s.projectPickerDialog} role="dialog" aria-modal="true" aria-label="引用已有资源"><header><h2>{resourcePicker==="store"?"选择当前账户店铺":resourcePicker==="batch"?"选择已有商品批次":resourcePicker==="report"?"引用已有报告":resourcePicker==="skill"?"引用我的技能":"引用我的知识"}</h2><button type="button" onClick={()=>setResourcePicker(null)} aria-label="关闭资源选择">×</button></header><input aria-label="搜索已有资源" placeholder="搜索资源名称" value={resourceQuery} onChange={e=>setResourceQuery(e.target.value)}/><div className={s.projectPickerItems}>{visibleProjectResources.map(item=><div key={item.kind+item.id} className={s.projectResourceRow}><strong>{item.label}</strong><button type="button" className={s.primary} onClick={()=>attachResource(item)}>引用</button></div>)}{!visibleProjectResources.length&&<p className={s.projectEmpty}>当前账号暂无可引用的记录，请先在对应业务模块检查或创建；不会自动生成虚构数据。</p>}</div><footer><button type="button" onClick={()=>setResourcePicker(null)}>关闭</button></footer></section></div>}
 {taskUnlink&&detail&&<div className={s.projectOverlay}><section className={s.projectPickerDialog} role="alertdialog" aria-modal="true" aria-label="解除任务关联"><header><h2>解除任务关联</h2></header><p>确定将「{taskUnlink.name}」从这个项目移除？这不会取消执行、删除任务或清除历史记录，之后仍能从任务中心重新引用。</p><footer><button type="button" onClick={()=>setTaskUnlink(null)}>取消</button><button type="button" className={s.primary} onClick={detachTask}>确认解除</button></footer></section></div>}
  {unlinkTarget&&detail&&<div className={s.projectOverlay}><section className={s.projectPickerDialog} role="alertdialog" aria-modal="true" aria-label="解除资源引用"><header><h2>解除资源引用</h2></header><p>确定从项目中解除「{unlinkTarget.label}」？只移除项目引用，不会删除所属菜单中的资源，也不会修改已经执行的历史任务记录。</p><footer><button type="button" onClick={()=>setUnlinkTarget(null)}>取消</button><button type="button" className={s.primary} onClick={unlinkResource}>确认解除</button></footer></section></div>}
 {resourcePreview&&<div style={{position:"fixed",inset:0,zIndex:2000,background:"rgba(0,0,0,.65)",display:"grid",placeItems:"center",padding:16}} onMouseDown={e=>{if(e.target===e.currentTarget)setResourcePreview(null)}}><section role="dialog" aria-modal="true" aria-label="项目关联资源具体内容" style={{width:"min(1100px,96vw)",maxHeight:"90vh",display:"flex",flexDirection:"column",background:"var(--cn-surface,var(--card,#142237))",color:"var(--cn-text,inherit)",border:"1px solid var(--cn-border,#415064)",borderRadius:12,overflow:"hidden"}}><header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,padding:"18px 22px",borderBottom:"1px solid var(--cn-border,#415064)"}}><h2 style={{margin:0,fontSize:20}}>{resourcePreview.title}</h2><button type="button" aria-label="关闭资源内容" onClick={()=>setResourcePreview(null)}>×</button></header><div style={{padding:"24px",overflowY:"auto",whiteSpace:"pre-wrap",lineHeight:1.9,fontSize:14}}>{resourcePreview.content}</div><footer style={{padding:"15px 22px",borderTop:"1px solid var(--cn-border,#415064)",textAlign:"right"}}><button type="button" onClick={()=>setResourcePreview(null)}>关闭</button></footer></section></div>}

 </dialog>
 <dialog ref={groupsDialog} className={s.dialog} aria-label="管理项目分组" onClose={()=>setGroupManager(false)}>
  <header><h2>管理项目分组</h2><button type="button" aria-label="关闭分组管理" onClick={()=>setGroupManager(false)}>×</button></header>
  <p>分组用于整理我的项目，不改变项目模板、执行状态或归档记录。</p>
  <form className={s.groupCreate} onSubmit={e=>{e.preventDefault();addGroup()}}>
    <input aria-label="新分组名称" maxLength={40} placeholder="输入分组名称" value={groupDraft} onChange={e=>setGroupDraft(e.target.value)}/>
    <button type="submit" className={s.primary} disabled={!groupDraft.trim()||groups.includes(groupDraft.trim())}>创建分组</button>
  </form>
  <div className={s.groupRows}>
    {groups.length?groups.map(name=><div className={s.groupRow} key={name}>
      {editingGroup===name?<form className={s.groupRename} onSubmit={e=>{e.preventDefault();renameGroup(name)}}>
        <input aria-label={"重命名"+name} maxLength={40} value={groupRename} onChange={e=>setGroupRename(e.target.value)}/>
        <button className={s.primary} disabled={!groupRename.trim()||(groups.includes(groupRename.trim())&&groupRename.trim()!==name)}>保存</button>
        <button type="button" onClick={()=>setEditingGroup("")}>取消</button>
      </form>:<><div><strong>{name}</strong><small>{records.filter(p=>p.group===name).length} 个项目（含已归档）</small></div><div className={s.actions}><button type="button" onClick={()=>{setEditingGroup(name);setGroupRename(name)}}>重命名</button><button type="button" onClick={()=>deleteGroup(name)}>删除分组</button></div></>}
    </div>):<p>尚无自定义分组。创建后可在项目详情中选择所属分组。</p>}
  </div>
  <footer><button type="button" className={s.primary} onClick={()=>setGroupManager(false)}>完成</button></footer>
 </dialog>
 </main>
}
