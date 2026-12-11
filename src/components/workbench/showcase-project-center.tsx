"use client";
import {ListingRepositoryReadBoundary} from "./listing/listing-repository-boundary";
import type {ShowcaseUploadTask} from "./listing/showcase-upload-tasks";
import type {ReactNode} from "react";
import {isLocalProductHandoffPlan} from "./showcase-chat-product-handoff";
import {ProjectListingHandoff} from "./project-listing-handoff-panel";
import {useAdminDemoReleases} from "./admin-demo-catalog";
import {useEffect,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {Plus,Target,MessagesSquare,ListChecks,FileCheck2} from "lucide-react";
import {decodeResourceText} from "./resource-definition-schema";
import {PROJECT_ROOT,readProjectTemplates,projectChatUrl,readPreviewProjects,savePreviewProject,writePreviewProjects,readPreviewProjectGroups,writePreviewProjectGroups,ensureProjectDemoWorkspace,upgradeLegacyDemoProjects,summarizeProjectWorkflow,syncProjectCompletionFromTasks,demoProjectTasks,type DemoProjectTask,type PreviewProject,type ProjectStatus} from "./showcase-project-data";
import s from "./showcase-project-center.module.css";
import {readPersonalPreviewSkills,projectDemoSkills,savePersonalPreviewSkill} from "./showcase-skill-library";
import {readKnowledgeState,projectDemoKnowledge,writeKnowledgeState} from "./showcase-knowledge-groups";
import {readPreviewReports,projectDemoReports,writePreviewReports} from "./showcase-report-center";
import {readShowcaseTaskCenterTasks,saveShowcaseTaskCenterTasks} from "./showcase-task-center";
import {readBusinessSourceRecords,projectBusinessSourceTask,businessSourceEvents,type BusinessSourceKind} from "./project-business-source";
import {ensureFirstGrowthProjectOutline,ensureFirstGrowthDiagnosisSkill,ensureFirstGrowthKnowledge,ensureFirstGrowthReferenceReport} from "./first-growth-project-demo";
import {readDemoStoreBindings,demoStoreServiceActive} from "./store-binding-demo";
import {inspectProjectStoreReadiness} from "./project-store-readiness";
import {projectStoreDestination} from "./project-store-destination";
import {resolveProjectOperation,type ProjectRoute} from "./project-operation-router";
import {readDemoCollectionBatches} from "./showcase-collection-batches";
import {ensureRebuiltDemoSuite,rebuiltSuiteKey} from "./showcase-suite-reset-2026";
import {wantsWorkbenchFixtures} from "./admin-eight-project-workspace";
import {reconcileSixDemoProjects} from "./showcase-project-reconcile";
import {orderedProjectTasks,firstIncompleteTaskIndex,isFiniteExecutionTask,confirmPlannedProject} from "./project-execution-plan";
import {isProjectStepComplete,projectStepInput,projectSequentialProgress} from "./project-step-order";
import {projectTaskOverview,projectUserOverview,projectListTaskLabel,templateOutcome} from "./project-user-overview";
import {showcaseChatSourcePath} from "./showcase-chat-history";
import {projectEvaluationIssues,isProjectEvaluating,markProjectEvaluationRequired,projectEvaluationResourcePath,attachProjectEvaluationResource,attachProjectEvaluationStores} from "./project-evaluation-gate";
import {EvaluationReferencePicker,evaluationResourceButton,selectableEvaluationStores} from "./evaluation-reference-picker";
import type {EvaluationNeed} from "./task-evaluation-gate";
import {freezeLinkedResourceSnapshots} from "./project-execution-plan";
import {evaluationRevision,evaluationVersion,confirmEvaluation,settleAutomaticEvaluation} from "./evaluation-journal";
import {configuredEvaluationOutcomeApi,evaluationAutoPath} from "./evaluation-generation";
import {EvaluationDetailPanel} from "./evaluation-detail-panel";
import {evaluationPhase,isPreStartProject} from "./pre-start-status";
import {initializeAssessmentDemoSuite} from "./assessment-demo-suite";
import {readChatResourceCatalog} from "./chat-resource-catalog";

const titles:Record<string,string>={home:"项目中心",active:"进行中项目",mine:"我的项目",recent:"最近访问",templates:"项目模板",archived:"已归档项目"};
const descriptions:Record<string,string>={home:"从目标到成果，掌握项目进度；具体任务执行在任务中心完成。",active:"查看项目进度与关联资源，管理目标和阶段成果。",mine:"查看项目进度与关联资源，创建、配置及管理项目执行计划。",recent:"继续查看近期打开的项目与当前执行进度。",templates:"按业务需求选择官方模板，查看介绍后创建项目。",archived:"归档项目的资料与报告将继续保留，查看详情后可申请恢复。"};
const fmt=(t:number)=>t>10000?new Date(t).toLocaleDateString("zh-CN"):"示例记录";
const startTime=(value?:number|string)=>{if(!value)return "—";const date=new Date(value);return Number.isNaN(date.getTime())?"—":date.toLocaleString("zh-CN",{year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false}).replace(/\//g,"-")};
const storeScope=(links:PreviewProject["links"])=>{const stores=(links??[]).filter(link=>link.kind==="store");return stores.length?stores[0].label+(stores.length>1?` 等${stores.length}家`:""):"无关联"};
type ShowcaseProjectCenterProps={pathname:string;onSectionSelect?:(path:string)=>void;tabNavigation?:ReactNode;organizationId?:string;memberId?:string};
export function ShowcaseProjectCenter(props:ShowcaseProjectCenterProps){
 const organizationId=props.organizationId??"SM-ENT-000001",memberId=props.memberId??"admin";
 return <ListingRepositoryReadBoundary organizationId={organizationId} memberId={memberId}>{observedTasks=><ShowcaseProjectCenterContent key={JSON.stringify([organizationId,memberId])} {...props} observedTasks={observedTasks}/>}</ListingRepositoryReadBoundary>;
}
function ShowcaseProjectCenterContent({pathname,onSectionSelect,tabNavigation,organizationId="SM-ENT-000001",memberId="admin",observedTasks}:ShowcaseProjectCenterProps&{observedTasks?:readonly ShowcaseUploadTask[]}){
 useAdminDemoReleases("templates");
 const adminGuides=useAdminDemoReleases("guides");
 const projectTemplates=readProjectTemplates();
 const router=useRouter();const route=pathname===PROJECT_ROOT?"home":pathname.split("/").at(-1)||"home";
 const tab=titles[route]?route:"home";
 const [records,setRecords]=useState(()=>readPreviewProjects(organizationId,memberId));const [page,setPage]=useState(1);const [filter,setFilter]=useState("全部");const [query,setQuery]=useState("");const [search,setSearch]=useState("");
 const [groups,setGroups]=useState<string[]>(readPreviewProjectGroups);const [groupFilter,setGroupFilter]=useState("全部分组");const [groupManager,setGroupManager]=useState(false);const [groupDraft,setGroupDraft]=useState("");const [groupRename,setGroupRename]=useState("");const [editingGroup,setEditingGroup]=useState("");
 const [resourcePreview,setResourcePreview]=useState<{kind:"skill"|"knowledge"|"report";title:string;content:string;fields:{key:string;label:string;value:string}[];version:number;referenceId?:string;historicalWarning?:boolean;currentReferenceOnly?:boolean}|null>(null);
 const [deleteArchivedId,setDeleteArchivedId]=useState<string|null>(null);
 const [projectManageOpen,setProjectManageOpen]=useState(false);
 const [resultPreview,setResultPreview]=useState<DemoProjectTask|null>(null);
 const [evaluationPicker,setEvaluationPicker]=useState<EvaluationNeed|"store"|null>(null);
 const [checkTask,setCheckTask]=useState<DemoProjectTask|null>(null);
 const [routeChoice,setRouteChoice]=useState<{task:DemoProjectTask;route:ProjectRoute}|null>(null);
 const [resourcePicker,setResourcePicker]=useState<"store"|"batch"|"skill"|"knowledge"|"report"|null>(null); const [resourceQuery,setResourceQuery]=useState(""); const [unlinkTarget,setUnlinkTarget]=useState<{kind:string;id:string;label:string}|null>(null);
 const [taskRevision,setTaskRevision]=useState(0);
 const [selectedWorkspaceTask,setSelectedWorkspaceTask]=useState<string|null>(null);

 const [taskPicker,setTaskPicker]=useState(false);const [taskPickerQuery,setTaskPickerQuery]=useState("");const [businessPicker,setBusinessPicker]=useState<BusinessSourceKind|null>(null);const [businessQuery,setBusinessQuery]=useState("");const [taskUnlink,setTaskUnlink]=useState<{id:string;name:string}|null>(null);
 const [editingStep,setEditingStep]=useState<number|null>(null);
 const [stepTitle,setStepTitle]=useState("");const [stepDetail,setStepDetail]=useState("");const [stepResources,setStepResources]=useState<string[]>([]);
 const [editingTaskId,setEditingTaskId]=useState<string|null>(null);
 const [showProgressEditor,setShowProgressEditor]=useState(false);
 const [detailId,setDetailId]=useState("");const [templateName,setTemplateName]=useState("");const [confirm,setConfirm]=useState<"archive"|"restore"|null>(null);const [milestone,setMilestone]=useState("");const [progress,setProgress]=useState(0);const [status,setStatus]=useState<Exclude<ProjectStatus,"已归档">>("进行中");const [report,setReport]=useState("");const [notice,setNotice]=useState("");
 const dialog=useRef<HTMLDialogElement>(null);const groupsDialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{if(groupManager&&!groupsDialog.current?.open)groupsDialog.current?.showModal();else if(!groupManager&&groupsDialog.current?.open)groupsDialog.current.close()},[groupManager]);
 const detail=records.find(p=>p.id===detailId);const template=projectTemplates.find(p=>p.name===templateName);
 const linkedTasks:DemoProjectTask[]=detail?(()=>{void taskRevision;return readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks).filter(t=>t.projectId===detail.id)})():[];
 const taskCounters={completed:linkedTasks.filter(t=>t.state==="completed").length,pending:linkedTasks.filter(t=>t.state==="pending").length,errors:linkedTasks.filter(t=>t.state==="errors").length,running:linkedTasks.filter(t=>t.state==="running").length};
 const plannedTasks=orderedProjectTasks(linkedTasks);
 const executionTasks=plannedTasks.filter(isFiniteExecutionTask);
 const currentStepIndex=firstIncompleteTaskIndex(executionTasks);
 
 const monitoringTasks=plannedTasks.filter(t=>!isFiniteExecutionTask(t));
 const summary=summarizeProjectWorkflow(detail??{status:"进行中"} as PreviewProject,linkedTasks);
 const derivedProgress=summary.progress;
 let derivedStatus=summary.status;
 const linkedReports=detail?readPreviewReports(organizationId,memberId).reports.filter(r=>r.projectId===detail.id&&r.projectReportRole==="final"):[];
 const selectedWorkspaceIndex=detail?.started?executionTasks.findIndex(task=>task.id===selectedWorkspaceTask):Number(selectedWorkspaceTask?.replace(/^stage:/,"")??"-1");
 const selectedIndex=selectedWorkspaceIndex>=0?selectedWorkspaceIndex:detail?.started?currentStepIndex>=0?currentStepIndex:Math.max(executionTasks.length-1,0):0;
 const selectedExecutionTask=detail?.started?executionTasks[selectedIndex]:null;
 const selectedPlannedStage=!detail?.started?detail?.stages?.[selectedIndex]:null;
 const originalChatPath=detail?.chatSource?showcaseChatSourcePath(detail.chatSource,organizationId,memberId):undefined;
 const predecessorOutput=selectedExecutionTask?projectStepInput(selectedExecutionTask,executionTasks):undefined;
 const selectedResourceIds=selectedExecutionTask?[...(selectedExecutionTask.storeIds??[]),...(selectedExecutionTask.resourceIds??[]),...(selectedExecutionTask.resourceSnapshots??[]).map(row=>row.id)]:selectedPlannedStage?.resourceIds??detail?.links?.map(link=>link.id)??[];
 const resourceLinksForDisplay=[...(detail?.links??[])];
 for(const snapshot of selectedExecutionTask?.resourceSnapshots??[]){if(!resourceLinksForDisplay.some(link=>link.kind===snapshot.kind&&link.id===snapshot.id))resourceLinksForDisplay.push({kind:snapshot.kind,id:snapshot.id,label:snapshot.name,version:"V"+snapshot.version,status:"演示可引用"});}
 const resolvedResourceLinks=resourceLinksForDisplay.map(link=>{
  if(link.kind==="skill"&&freezeLinkedResourceSnapshots(organizationId,memberId,[link]).missing.length>0)return {...link,status:"待配置" as const,note:"该技能目前不在我的技能中"};
  if(link.kind==="knowledge"&&!readKnowledgeState(organizationId,memberId).items.some(x=>x.id===link.id))return {...link,status:"待配置" as const,note:"该知识目前不在我的知识库中"};
  if(link.kind==="report"&&!readPreviewReports(organizationId,memberId).reports.some(x=>x.id===link.id))return {...link,status:"待配置" as const,note:"报告尚未生成或已移除"};
  if(link.kind==="batch"&&!readDemoCollectionBatches(organizationId,memberId).some(batch=>batch.id===link.id))return {...link,status:"待选择" as const,note:"当前账号找不到此商品批次，请重新选择"};
   if(link.kind==="store"){
   const store=readDemoStoreBindings(organizationId).find(x=>x.id===link.id);
   if(!store||store.archived||!store.platformStoreId||(memberId!=="admin"&&store.ownerMemberId!==memberId)||store.connectionIssue||!demoStoreServiceActive(store))return {...link,status:"待选择" as const,note:"当前店铺不可用，需重新选择或确认授权"};
  }
  return link;
 });

 const projectCompleted=summary.status==="已完成"||(detail?.status==="已归档"&&summary.total>0&&summary.completed===summary.total);
 const mayGenerateFinalReport=summary.status==="已完成"&&detail?.status!=="已归档"&&detail?.lifecycle!=="stopped"&&detail?.lifecycle!=="paused";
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
 const availableTasks=detail?readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks).filter(task=>!task.projectId&&[task.name,task.description].join(" ").toLocaleLowerCase().includes(taskPickerQuery.toLocaleLowerCase())):[];
 const availableBusinessSources=businessPicker?readBusinessSourceRecords(organizationId,memberId,observedTasks).filter(source=>source.kind===businessPicker&&[source.name,source.subtitle,source.id].join(" ").toLocaleLowerCase().includes(businessQuery.toLocaleLowerCase())):[];
 const projectCanChangeReferences=(id:string)=>{const current=readPreviewProjects(organizationId,memberId).find(row=>row.id===id);return Boolean(current&&current.status!=="已归档"&&current.status!=="已完成"&&current.lifecycle!=="paused"&&current.lifecycle!=="stopped");};
 const linkBusinessSource=(kind:BusinessSourceKind,id:string)=>{
  if(!detail||!projectCanChangeReferences(detail.id))return;
  const source=readBusinessSourceRecords(organizationId,memberId,observedTasks).find(row=>row.kind===kind&&row.id===id);
  if(!source){setNotice("来源记录不再可用，请刷新后重新选择");return;}
  const task={...projectBusinessSourceTask(source,detail.id),projectRole:"reference" as const};
  const rows=readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks);
  if(rows.some(row=>row.projectId===detail.id&&row.sourceKind===source.kind&&row.sourceId===source.id)){
   setNotice("这条业务记录已经关联当前项目，请在执行任务中查看");return;
  }
  saveShowcaseTaskCenterTasks(organizationId,memberId,[task,...rows]);
  setBusinessPicker(null);setBusinessQuery("");
  setNotice("已引用原业务记录："+source.name+"。状态由原业务模块决定，不会在项目中重复审核。");
 };

 const attachTask=(taskId:string)=>{
  if(!detail||!projectCanChangeReferences(detail.id))return;
  const rows=readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks);
  const task=rows.find(t=>t.id===taskId);
  if(!task||task.projectId){setNotice("此任务已关联其他项目，不能重复归属");return;}
  saveShowcaseTaskCenterTasks(organizationId,memberId,rows.map(row=>row.id===taskId?{...row,projectId:detail.id,projectRole:"reference" as const}:row));
  setTaskPicker(false);setTaskPickerQuery("");setNotice("已添加参考任务："+task.name+"。它不计入计划进度，仍由任务中心管理。");
 };
 const detachTask=()=>{
   if(!detail||!projectCanChangeReferences(detail.id)||!taskUnlink)return;
   const rows=readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks);
   const target=rows.find(row=>row.id===taskUnlink.id&&row.projectId===detail.id);
   if(!target||!("projectRole" in target)||target.projectRole!=="reference"||target.id.startsWith("demo-task-")){setNotice("无法解除这个内置演示流程任务");setTaskUnlink(null);return;}
   saveShowcaseTaskCenterTasks(organizationId,memberId,rows.map(row=>row.id===target.id?{...row,projectId:undefined,projectRole:undefined}:row));
   setTaskUnlink(null);
   setNotice("已解除任务与项目的关系，任务记录和执行结果仍保留在任务中心");
  };
 const relatedTaskLabel=(task:DemoProjectTask)=>task.businessPath?"前往业务处理":task.state==="errors"?"去处理":task.state==="pending"?"去确认":task.state==="revision"?"去修改":"查看任务";
 const addProjectTask=(id:string)=>{close();router.push("/workbench/ai/chat/new?preview=1&taskMode=task&projectId="+encodeURIComponent(id))};
 const isStoreCheckTask=(task:DemoProjectTask)=>/经营数据权限|店铺.*权限|检查店铺经营数据/.test(task.name);
 const taskLabel=(state:DemoProjectTask["state"])=>({pending:"待确认",running:"进行中",completed:"已完成",errors:"异常",scheduled:"定时任务",revision:"待确认"}[state]);
 const goProjectTasks=(id:string)=>{close();router.push("/workbench/ai/tasks?preview=1&projectId="+encodeURIComponent(id))};
 const startStepEditing=(index:number)=>{if(!detail||detail.started)return;const stage=detail.stages?.[index];if(!stage)return;setEditingStep(index);setStepTitle(stage.title);setStepDetail(stage.detail);setStepResources(stage.resourceIds??(detail.links??[]).map(link=>link.id));};
 const saveStepEditing=()=>{if(!detail||detail.started||editingStep===null||!stepTitle.trim())return;const next=[...(detail.stages??[])];const stage=next[editingStep];if(!stage)return;next[editingStep]={...stage,title:stepTitle.trim(),detail:stepDetail.trim(),resourceIds:stepResources};if(save({...detail,stages:next,updated:Date.now()})){setEditingStep(null);setNotice("任务规划及引用资源已保存，项目尚未执行")}};
 const moveStep=(index:number,offset:number)=>{if(!detail||detail.started)return;const next=[...(detail.stages??[])];const target=index+offset;if(target<0||target>=next.length)return;[next[index],next[target]]=[next[target],next[index]];save({...detail,stages:next,updated:Date.now()})};
 const updateExistingTask=(task:DemoProjectTask)=>{if(!detail||detail.status==="已归档"||task.state==="completed"||task.state==="running")return;setEditingTaskId(task.id);setStepTitle(task.name);setStepDetail(task.description??"");setStepResources([...(task.storeIds??[]),...(task.resourceIds??[])])};
 const saveExistingTask=()=>{if(!detail||!editingTaskId||!stepTitle.trim())return;const rows=readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks);const target=rows.find(t=>t.id===editingTaskId&&t.projectId===detail.id);if(!target||target.state==="completed"||target.state==="running")return;saveShowcaseTaskCenterTasks(organizationId,memberId,rows.map(t=>t.id===target.id?{...t,name:stepTitle.trim(),description:stepDetail.trim(),resourceIds:stepResources.filter(id=>(detail.links??[]).some(l=>l.id===id&&l.kind!=="store")),storeIds:stepResources.filter(id=>(detail.links??[]).some(l=>l.id===id&&l.kind==="store"))}:t));setEditingTaskId(null);setTaskRevision(n=>n+1);setNotice("未执行任务已更新，已完成及执行中任务保持不变")};
 const startAutomaticExecution=()=>{if(!detail||detail.status==="已归档"){setNotice("已归档项目不能执行任务，请先恢复");return;}if(!detail.started){const outcome=confirmPlannedProject(organizationId,memberId,detail.id,observedTasks);if(!outcome.ok){setNotice(outcome.message);return}refresh()}setNotice("项目方案已确认，请按顺序在任务中心执行。");close();router.push("/workbench/ai/tasks/pending?preview=1&projectId="+encodeURIComponent(detail.id))};
 const startManualExecution=()=>{if(!detail||detail.status==="已归档"){setNotice("已归档项目不能执行任务，请先恢复");return;}if(!detail.started){const outcome=confirmPlannedProject(organizationId,memberId,detail.id,observedTasks);setNotice(outcome.message);if(!outcome.ok)return;refresh()}setNotice("项目方案已确认，请按顺序执行任务。")};
 const startConfirmedPlan=()=>{if(!detail)return;const outcome=confirmPlannedProject(organizationId,memberId,detail.id,observedTasks);setNotice(outcome.message);if(outcome.ok)refresh()};
 const openPlannedTask=(task:DemoProjectTask)=>{if(task.state==="completed"){const rows=readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks).filter(row=>row.projectId===task.projectId);if(!isProjectStepComplete(task,rows)||projectSequentialProgress(rows).blockedIds.has(task.id)){setNotice("前置成果或当前结果尚未核实，任务不计入项目完成。");return;}setResultPreview(task);return;}if(!detail||!projectCanChangeReferences(detail.id)){setNotice("项目当前不能处理任务；暂停项目请先恢复。");return;}const ordered=orderedProjectTasks(readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks).filter(row=>row.projectId===detail?.id&&isFiniteExecutionTask(row)));const step=firstIncompleteTaskIndex(ordered);if(step>=0&&ordered.findIndex(row=>row.id===task.id)>step){setNotice("该任务尚未轮到执行，请先完成当前任务");return;}const needsSource=Boolean(detail&&evaluatingProject(detail));const destination="/workbench/ai/tasks?preview=1&taskId="+encodeURIComponent(task.id)+"&action="+(needsSource?"inspect":"confirm");close();router.push(destination);};
 const previewResource=(kind:string,id:string,task?:DemoProjectTask|null)=>{
  if(task){
   const executed=["completed","running","errors"].includes(task.state)||Boolean(task.result?.trim());
   const snapshot=task.resourceSnapshots?.find(x=>x.id===id&&x.kind===kind);
   if(snapshot){const definition=snapshot.definition?.kind===kind?snapshot.definition:decodeResourceText(kind as "skill"|"knowledge"|"report",snapshot.name,snapshot.description);setResourcePreview({kind:snapshot.kind,title:snapshot.name,content:snapshot.description,fields:definition.fields,version:snapshot.version});return;}
   const link=detail?.links?.find(x=>x.kind===kind&&x.id===id);
   const pinned=link?.version?.match(/^V?(\d+)$/i);
   if(pinned){const number=Number(pinned[1]);const history=kind==="skill"?readPersonalPreviewSkills(organizationId,memberId).find(x=>x.id===id||x.name===id):kind==="knowledge"?readKnowledgeState(organizationId,memberId).items.find(x=>x.id===id):readPreviewReports(organizationId,memberId).reports.find(x=>x.id===id);const previous=history?.versions?.find(x=>x.version===number&&!x.deletedAt);if(previous){const definition=previous.definition?.kind===kind?previous.definition:decodeResourceText(kind as "skill"|"knowledge"|"report",previous.name,previous.description??"");setResourcePreview({kind:kind as "skill"|"knowledge"|"report",title:previous.name,content:previous.description??"",fields:definition.fields,version:number});return;}}
   if(executed){setResourcePreview({kind:kind as "skill"|"knowledge"|"report",title:link?.label||"历史资源版本未留存",content:"该任务已执行，但未保存对应资源的执行时快照。不能确定当时使用的内容和版本。",fields:[{key:"audit",label:"历史版本无法核实",value:"任务："+task.name+"\n资源："+(link?.label||id)+"\n原因：未保存执行时快照，也未找到对应的指定版本。\n可在下方查看当前版本作为参考，但不能当作任务执行时的历史依据。"}],version:0,referenceId:id,historicalWarning:true});return;}

  }
  // A historical resource keeps its own ID (resource@Vn). Inspect its archived
  // snapshot only in task execution; in planning, resolve that exact revision.
  const historicalId=id.match(/^(.*)@V(\\d+)$/i);
  if(historicalId&&["skill","knowledge","report"].includes(kind)){
   const parentId=historicalId[1],version=Number(historicalId[2]);
   const source=kind==="skill"?readPersonalPreviewSkills(organizationId,memberId).find(row=>row.id===parentId||row.name===parentId||"personal:"+row.name===parentId):kind==="knowledge"?readKnowledgeState(organizationId,memberId).items.find(row=>row.id===parentId):readPreviewReports(organizationId,memberId).reports.find(row=>row.id===parentId);
   const revision=source?.versions?.find(row=>row.version===version&&!row.deletedAt&&!row.archivedAt);
   if(revision){const definition=revision.definition?.kind===kind?revision.definition:decodeResourceText(kind as "skill"|"knowledge"|"report",revision.name,revision.description??"");setResourcePreview({kind:kind as "skill"|"knowledge"|"report",title:revision.name,content:revision.description??"",fields:definition.fields,version});return;}
   setResourcePreview({kind:kind as "skill"|"knowledge"|"report",title:"历史引用版本不可用",content:"选择的历史版本已归档、删除或不在当前账户可用范围内。系统不会自动切换到最新版。",fields:[],version:0});return;
  }
  if(kind==="skill"){const link=(detail?.links??[]).find(l=>l.kind==="skill"&&l.id===id);const frozen=freezeLinkedResourceSnapshots(organizationId,memberId,[link??{kind:"skill",id,label:id,status:"演示可引用"}]).snapshots[0];if(frozen){const definition=frozen.definition?.kind==="skill"?frozen.definition:decodeResourceText("skill",frozen.name,frozen.description);setResourcePreview({kind:"skill",title:frozen.name,content:frozen.description,fields:definition.fields,version:frozen.version});return;}}
  if(kind==="knowledge"){const item=readKnowledgeState(organizationId,memberId).items.find(row=>row.id===id);if(item){const definition=item.definition?.kind==="knowledge"?item.definition:decodeResourceText("knowledge",item.name,item.description);setResourcePreview({kind:"knowledge",title:item.name,content:item.description,fields:definition.fields,version:item.version||1});return;}}
  if(kind==="report"){const item=readPreviewReports(organizationId,memberId).reports.find(row=>row.id===id);if(item){const definition=item.definition?.kind==="report"?item.definition:decodeResourceText("report",item.title,item.summary);setResourcePreview({kind:"report",title:item.title,content:item.summary,fields:definition.fields,version:item.version||1});return;}}
  setResourcePreview({kind:kind as "skill"|"knowledge"|"report",title:"关联资源不可用",content:"此引用在当前账户已无法找到对应的原始记录，请检查是否被归档、删除或跨账户关联。",fields:[{key:"missing",label:"资源核对",value:"资源 ID："+id+"\\n类型："+kind+"\\n无法读取当前资源内容，请联系项目负责人检查关联。"}],version:0});
 };
 const refresh=()=>{syncProjectCompletionFromTasks(organizationId,memberId,readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks));setRecords(readPreviewProjects(organizationId,memberId))};
 useEffect(()=>{const handler=(event:Event)=>{const detail=(event as CustomEvent<{organizationId:string;memberId:string}>).detail;if(detail?.organizationId===organizationId&&detail?.memberId===memberId)refresh()};window.addEventListener("shuomi-projects-changed",handler);return()=>window.removeEventListener("shuomi-projects-changed",handler)},[organizationId,memberId,observedTasks]);
 useEffect(()=>{const handler=()=>{syncProjectCompletionFromTasks(organizationId,memberId,readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks));setTaskRevision(x=>x+1)};window.addEventListener("shuomi-project-tasks-changed",handler);window.addEventListener("shuomi-reports-changed",handler);window.addEventListener("shuomi:pod:print-lineage:change",handler);window.addEventListener("shuomi:demo-batches-updated",handler);businessSourceEvents.forEach(event=>window.addEventListener(event,handler));return()=>{window.removeEventListener("shuomi-project-tasks-changed",handler);window.removeEventListener("shuomi-reports-changed",handler);window.removeEventListener("shuomi:pod:print-lineage:change",handler);window.removeEventListener("shuomi:demo-batches-updated",handler);businessSourceEvents.forEach(event=>window.removeEventListener(event,handler))}},[organizationId,memberId,observedTasks]);
 const persistGroups=(next:string[])=>{try{writePreviewProjectGroups(next);setGroups(next);return true}catch{setNotice("分组保存失败，请检查浏览器存储权限。");return false}};
 const addGroup=()=>{const name=groupDraft.trim();if(!name||name.length>40||groups.includes(name))return;if(persistGroups([...groups,name])){setGroupDraft("");setNotice("已创建分组，可在项目详情中分配项目。")}};
 const renameGroup=(old:string)=>{const name=groupRename.trim();if(!name||name.length>40||groups.some(g=>g===name&&g!==old))return;try{const next=readPreviewProjects(organizationId,memberId).map(p=>p.group===old?{...p,group:name}:p);writePreviewProjectGroups(groups.map(g=>g===old?name:g));for(const row of next.filter(p=>p.group===name))savePreviewProject(row,organizationId,memberId);setGroups(groups.map(g=>g===old?name:g));refresh();setGroupFilter(v=>v===old?name:v);setEditingGroup("");setGroupRename("");setNotice("分组名称已更新，关联项目仍保留。")}catch{setNotice("分组重命名失败，请重试。")}};
 const deleteGroup=(name:string)=>{try{for(const project of readPreviewProjects(organizationId,memberId).filter(p=>p.group===name))savePreviewProject({...project,group:undefined},organizationId,memberId);if(persistGroups(groups.filter(g=>g!==name))){refresh();setGroupFilter(v=>v===name?"全部分组":v);setNotice("分组已删除，所属项目已转为未分组，没有删除项目。")}}catch{setNotice("分组删除失败，请重试。")}};
 // Query-only hash navigation does not change pathname. Listen to the actual
 // URL event as well as mounting the project page, so an existing view can opt in.
 useEffect(()=>{
  if(organizationId!=="SM-ENT-000001"||memberId!=="admin")return;
  const initializeFromUrl=()=>{
   if(!wantsWorkbenchFixtures(organizationId,memberId))return;
   const [path,query=""]=location.hash.slice(1).split("?");
   if(location.hash&&!path.startsWith("/workbench/ai/projects"))return;
   if(new URLSearchParams(query||location.search.slice(1)).get("assessmentDemo")!=="1")return;
   try{
    const created=initializeAssessmentDemoSuite(organizationId,memberId);
    refresh();
    setTaskRevision(n=>n+1);
    setNotice(created?"已初始化六个新版演示项目，原有记录保持不变。":"本批演示项目已初始化，不会重复创建。");
   }catch(error){setNotice(error instanceof Error?error.message:"演示数据初始化失败");}
  };
  window.addEventListener("hashchange",initializeFromUrl);
  initializeFromUrl();
  return()=>window.removeEventListener("hashchange",initializeFromUrl);
 },[organizationId,memberId,pathname]);
 useEffect(()=>{
 if(organizationId!=="SM-ENT-000001"||memberId!=="admin")return;
 ensureRebuiltDemoSuite(organizationId,memberId);
 if(sessionStorage.getItem(rebuiltSuiteKey(organizationId,memberId))==="done"){refresh();if(!wantsWorkbenchFixtures(organizationId,memberId)){try{const diagnostic=JSON.parse(sessionStorage.getItem("shuomi:source-backed-workbench-v13:"+organizationId+":"+memberId+":diagnostics")||"null");if(diagnostic?.error||diagnostic?.skipped?.length)setNotice("演示项目来源核验未通过："+(diagnostic.error??diagnostic.skipped.join("；")));}catch{}}return;}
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
 reconcileSixDemoProjects(organizationId,memberId,observedTasks);
 refresh();
},[organizationId,memberId,pathname,observedTasks]);
 useEffect(()=>{refresh();setDetailId("");setTemplateName("");setConfirm(null);setFilter(new URLSearchParams(location.hash.split("?")[1]||"").get("status")||"全部");setPage(1);setGroupFilter("全部分组");setGroups(readPreviewProjectGroups());setGroupManager(false);setQuery("");setSearch("")},[pathname]);
 useEffect(()=>{const params=new URLSearchParams((location.hash.split("?")[1]||location.search.slice(1)));const requested=params.get("projectId");if(!requested)return;const found=readPreviewProjects(organizationId,memberId).find(p=>p.id===requested);if(!found)return;setDetailId(found.id);setShowProgressEditor(false);setMilestone(found.milestone);setProgress(found.progress);setStatus(found.status==="已归档"?found.previousStatus||"进行中":found.status)},[pathname]);
 useEffect(()=>{if((detailId||templateName)&&!dialog.current?.open)dialog.current?.showModal();else if(!detailId&&!templateName&&dialog.current?.open)dialog.current.close()},[detailId,templateName]);
 const go=(suffix="",state="")=>{setDetailId("");setTemplateName("");const target=PROJECT_ROOT+(suffix?"/"+suffix:"");if(onSectionSelect)onSectionSelect(target);else router.push(target+"?preview=1"+(state?"&status="+encodeURIComponent(state):""));if(state||suffix===tab)setFilter(state||"全部")};
 const save=(p:PreviewProject)=>{try{const previous=readPreviewProjects(organizationId,memberId).find(row=>row.id===p.id);if(p.started&&!p.startedAt&&!previous?.started)p={...p,startedAt:Date.now()};savePreviewProject(p,organizationId,memberId);refresh();return true}catch{setNotice("无法保存本地演示记录，请检查浏览器存储权限。");return false}};
 const open=(p:PreviewProject)=>{setProjectManageOpen(false);setSelectedWorkspaceTask(null);setShowProgressEditor(false);save({...p,visited:Date.now()});setDetailId(p.id);setMilestone(p.milestone);setProgress(p.progress);setStatus(p.status==="已归档"?p.previousStatus||"进行中":p.status);setReport("");setConfirm(null)};
 const reuseProject=(source:PreviewProject,mode:"rerun"|"copy")=>{
  if(source.status==="已归档"||(source.lifecycle!=="stopped"&&projectStatus(source)!=="已完成")){setNotice("只有已完成或已停止的项目可以再次执行、复制；归档项目请先恢复。");return;}
  const tasks=readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks).filter(t=>t.projectId===source.id&&t.state!=="scheduled");
  if(!tasks.length&&!(source.stages??[]).length){setNotice("原项目没有可复用的任务计划，请先完善原项目。");return;}
  close();
  router.push("/workbench/ai/chat/new?preview=1&projectMode="+mode+"&projectId="+encodeURIComponent(source.id));
 };
 const close=()=>{setEvaluationPicker(null);setProjectManageOpen(false);setSelectedWorkspaceTask(null);setEditingStep(null);setEditingTaskId(null);setShowProgressEditor(false);setDetailId("");setTemplateName("");setConfirm(null);setTaskPicker(false);setTaskPickerQuery("");setTaskUnlink(null);setBusinessPicker(null);setBusinessQuery("");setResourcePicker(null);setUnlinkTarget(null);setResourcePreview(null);setResultPreview(null)};
 const update=()=>{if(!detail||detail.status==="已归档"||!milestone.trim())return;const resolved=executionTasks.length?derivedStatus:status==="已完成"?"待确认":status;const next={...detail,milestone:milestone.trim(),progress:executionTasks.length?(derivedProgress??0):Math.min(progress,99),status:resolved,updated:Date.now()};if(save(next))setNotice("项目进展已保存")};
 const archive=()=>{if(!detail||!confirm)return;const now=Date.now();
  if(confirm==="archive"&&!projectCompleted&&detail.lifecycle!=="stopped"){setNotice("只有已完成或已停止的项目可以归档");setConfirm(null);return;}
  const next:PreviewProject=confirm==="restore"?{...detail,status:detail.previousStatus||"进行中",archivedAt:undefined,updated:now,lifecycle:detail.lifecycle==="stopped"?"stopped":"active"}:{...detail,status:"已归档",previousStatus:detail.status==="已归档"?detail.previousStatus:detail.status,archivedAt:now,updated:now};
  if(save(next)){setNotice(confirm==="restore"?(next.lifecycle==="stopped"?"项目已恢复为已停止状态；不会自动执行任务":"项目已恢复，原执行记录仍然保留"):"项目已归档，原任务与成果保留");close()}
 };
 const deleteArchivedProject=()=>{
  const id=deleteArchivedId;
  if(!id)return;
  const source=readPreviewProjects(organizationId,memberId).find(project=>project.id===id);
  if(!source||source.status!=="已归档"){setNotice("只有已归档项目可以删除");setDeleteArchivedId(null);return;}
  const own=readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks).filter(task=>task.projectId===id);
  const unfinished=own.filter(task=>task.state!=="completed");
  if(unfinished.length){setNotice("项目还有 "+unfinished.length+" 个未完成任务，不能永久删除");setDeleteArchivedId(null);return;}
  try{
   const all=readPreviewProjects(organizationId,memberId),reports=readPreviewReports(organizationId,memberId);
   writePreviewReports(organizationId,memberId,{...reports,reports:reports.reports.map(report=>report.projectId===id?{...report,projectId:undefined}:report)});
   saveShowcaseTaskCenterTasks(organizationId,memberId,readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks).filter(task=>task.projectId!==id));
   writePreviewProjects(all.filter(project=>project.id!==id),organizationId,memberId);
   setDetailId("");setDeleteArchivedId(null);refresh();setNotice("归档项目已删除，独立知识、技能和报告仍保留");
  }catch{setNotice("删除未完成，请检查存储权限和关联记录")}
 };
 const chat=(mode:"create"|"reference",value="")=>{if(mode==="create"&&value&&!readProjectTemplates().some(t=>t.name===value)){setNotice("该模板已下架或更新，请选择当前版本");close();return}close();router.push(projectChatUrl(mode,value))};
 const evaluationResources=readChatResourceCatalog(organizationId,memberId,[],observedTasks),evaluationStores=readDemoStoreBindings(organizationId).filter(store=>memberId==="admin"||store.ownerMemberId===memberId),evaluationSources=readBusinessSourceRecords(organizationId,memberId,observedTasks);
 const userOverview=detail?projectUserOverview(detail,executionTasks,evaluationSources):undefined;
 const issuesForProject=(p:PreviewProject)=>projectEvaluationIssues(p,readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks).filter(t=>t.projectId===p.id),evaluationResources,evaluationStores,evaluationSources);
 const evaluatingProject=(p:PreviewProject)=>isProjectEvaluating(p,issuesForProject(p));
 const reevaluateProject=(p:PreviewProject)=>{const current=readPreviewProjects(organizationId,memberId).find(row=>row.id===p.id);if(!current)return;const issues=projectEvaluationIssues(current,readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks).filter(t=>t.projectId===current.id),readChatResourceCatalog(organizationId,memberId,[],observedTasks),readDemoStoreBindings(organizationId).filter(store=>memberId==="admin"||store.ownerMemberId===memberId),readBusinessSourceRecords(organizationId,memberId,observedTasks));savePreviewProject({...current,...evaluationRevision(current,issues,"manual"),updated:Date.now()},organizationId,memberId);refresh();setNotice(issues.length?"重新评估完成，仍有 "+issues.length+" 项问题。":"评估通过，请确认执行方案。");};
 // Automatically persist fresh checks; a passed check still requires explicit confirmation.
 useEffect(()=>{const recheck=()=>{const current=readPreviewProjects(organizationId,memberId),tasks=readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks),resources=readChatResourceCatalog(organizationId,memberId,[],observedTasks),stores=readDemoStoreBindings(organizationId).filter(store=>memberId==="admin"||store.ownerMemberId===memberId),sources=readBusinessSourceRecords(organizationId,memberId,observedTasks);const next=current.map(p=>{if(p.status==="已归档"||p.status==="已完成"||p.lifecycle==="paused"||p.lifecycle==="stopped")return p;const issues=projectEvaluationIssues(p,tasks.filter(t=>t.projectId===p.id),resources,stores,sources);return settleAutomaticEvaluation(markProjectEvaluationRequired(p,issues),issues)});if(next.some((p,i)=>p!==current[i]))writePreviewProjects(next,organizationId,memberId);setRecords(next);};recheck();const events=["focus","storage","shuomi-projects-changed","shuomi-project-tasks-changed","shuomi-skills-changed","shuomi-knowledge-changed","shuomi-reports-changed","shuomi:demo-batches-updated",...businessSourceEvents];events.forEach(event=>window.addEventListener(event,recheck));return()=>events.forEach(event=>window.removeEventListener(event,recheck));},[organizationId,memberId,observedTasks]);
 const confirmRecheckedProject=(p:PreviewProject)=>{const current=readPreviewProjects(organizationId,memberId).find(row=>row.id===p.id);if(!current||!current.started||current.lifecycle==="paused"||current.lifecycle==="stopped")return;const issues=projectEvaluationIssues(current,readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks).filter(t=>t.projectId===current.id),readChatResourceCatalog(organizationId,memberId,[],observedTasks),readDemoStoreBindings(organizationId).filter(store=>memberId==="admin"||store.ownerMemberId===memberId),readBusinessSourceRecords(organizationId,memberId,observedTasks));if(issues.length){savePreviewProject({...current,...evaluationRevision(current,issues,"condition-change"),updated:Date.now()},organizationId,memberId);refresh();setNotice("执行条件再次变化，已返回评估中");return;}const confirmed=confirmEvaluation(current,issues);if(!confirmed){setNotice("评估记录已变更，请重新评估");return;}savePreviewProject({...current,...confirmed,updated:Date.now()},organizationId,memberId);refresh();setNotice("已确认恢复原项目，请按顺序处理尚未完成的任务。未启动后台执行。");};
 const projectStatus=(p:PreviewProject):ProjectStatus=>{
  const summary=summarizeProjectWorkflow(p,readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks).filter(t=>t.projectId===p.id));
  return summary.status;
 };
 // Project status summarizes task progress, while lifecycle controls whether
 // those tasks are currently active. The user-facing badge must not label a
 // paused/stopped project as "进行中".
 const projectDisplayStatus=(p:PreviewProject)=>{
  if(p.status==="已归档")return "已归档";
  const status=projectStatus(p);
  if(status==="已完成")return status;
  if(p.lifecycle==="paused")return "已暂停";
  if(p.lifecycle==="stopped")return "已停止";
  if(isPreStartProject(p))return "待启动";
  // Re-checks of an already started project require attention, but do not
  // return it to the pre-start bucket or reset any execution progress.
  if(evaluatingProject(p)||p.evaluationAwaitingConfirmation)return "待确认";
  if(p.id.startsWith("wb13-project-")&&projectSequentialProgress(readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks).filter(t=>t.projectId===p.id)).current?.state==="errors")return "异常";
  return status;
 };
 const view=records.filter(p=>tab==="archived"?p.status==="已归档":tab==="recent"?p.status!=="已归档"&&p.visited>0:tab==="active"?["待启动","进行中","待确认","异常","已暂停","已停止"].includes(projectDisplayStatus(p)):p.status!=="已归档").filter(p=>(filter==="全部"||(projectDisplayStatus(p)===filter||p.category===filter))&&[p.name,p.goal,p.scope,p.category,p.milestone].join(" ").includes(search)).sort((a,b)=>(tab==="recent"||filter==="最近访问")?b.visited-a.visited:b.updated-a.updated);
 const totalPages=Math.max(1,Math.ceil(view.length/10));
 const currentPage=Math.min(page,totalPages);
 const visible=tab==="home"?view.slice(0,4):view.slice((currentPage-1)*10,currentPage*10);
 const templates=projectTemplates.filter(p=>(filter==="全部"||p.category===filter)&&[p.name,p.description].join(" ").includes(search));
 const archivedCategories=[...new Set(records.filter(p=>p.status==="已归档").map(p=>p.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"zh-CN"));
 const filters=tab==="templates"?["全部",...new Set(projectTemplates.map(p=>p.category))]:tab==="archived"?(archivedCategories.length>1?["全部",...archivedCategories]:[]):tab==="active"?["全部","待启动","进行中","待确认","异常","已暂停","已停止"]:["全部","待启动","进行中","待确认","异常","已暂停","已停止","已完成"];
 return <main className={s.page} data-project-showcase="true">
 <header className={s.hero}><div><div className={s.breadcrumb}>AI工作台 / 项目中心</div><h1>项目中心</h1><p>查看项目目标、当前进度、待处理事项和成果。</p></div><button className={s.primary} onClick={()=>chat("create")}><Plus size={16}/>新建项目</button></header>
 {tabNavigation}
 {notice&&<div className={s.notice} role="status">{notice}<button onClick={()=>setNotice("")} aria-label="关闭提示">×</button></div>}
 {tab==="home"&&<div className={s.guide} aria-label="项目指南">
  <section className={s.guideIntro}>
   <h2>一个项目，从目标到任务，再到最终成果</h2>
   <p>告诉 AI 你想完成什么，先形成并评估方案，再确认执行；随时查看进展、需要处理的问题及结果。</p>
  </section>
  <section className={s.guideSection} aria-labelledby="project-guide-capabilities">
   <h2 id="project-guide-capabilities">项目可以帮你做什么？</h2>
   <div className={s.guideCapabilities}>
    {[
     {title:"明确项目目标",detail:"明确要完成什么、涉及哪些店铺和业务。",Icon:Target},
     {title:"AI 规划与评估",detail:"AI 拆分任务并核对资源、店铺及执行条件。发现问题先处理，不直接启动。",Icon:MessagesSquare},
     {title:"跟踪执行任务",detail:"确认方案后按顺序执行；需要人工处理时进入对应业务模块。",Icon:ListChecks},
     {title:"沉淀项目成果",detail:"查看已完成任务的实际成果，项目完成后可生成报告。",Icon:FileCheck2}
    ].map(({title,detail,Icon})=><article key={title}><div className={s.guideCapabilityTitle}><Icon size={20} aria-hidden="true"/><h3>{title}</h3></div><p>{detail}</p></article>)}
   </div>
  </section>
  <section className={s.guideSection} aria-labelledby="project-guide-start">
   <h2 id="project-guide-start">创建项目，只需要三步</h2>
   <div className={s.guideSteps}>{[
    ["01","创建项目","填写项目名称、目标和业务范围"],
    ["02","规划与评估","AI 拆分任务、匹配资源并检查执行条件；有问题先处理"],
    ["03","确认并执行","评估通过后确认计划，按顺序执行并查看成果"]
   ].map(([number,title,description])=><article key={number}><b>{number}</b><h3>{title}</h3><p>{description}</p></article>)}</div>
   <div className={s.guideActions}><button type="button" onClick={()=>go("templates")}>查看项目模板</button></div>
  </section>
 </div>}
 {tab==="home"&&adminGuides.length>0&&<section className={s.panel}><header className={s.sectionHead}><div><h2>官方业务指南</h2><p>管理端发布的业务参考 · 本地演示</p></div></header><div className={s.cards}>{adminGuides.map((guide,i)=><article className={s.card} data-tone={i} key={guide.id}><h3>{guide.name} · V{guide.version}</h3><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{guide.description}</p><span className={s.tag}>{guide.fields[0]||"业务指南"}</span></article>)}</div></section>}
 {tab!=="home"&& <section className={s.panel}><header className={s.sectionHead}><div><h2>{tab==="templates"?"官方模板列表":tab==="archived"?"已归档项目":tab==="recent"?"最近访问":"我的项目"}</h2><p>{tab==="templates"?"按分类查找模板，先查看介绍，再决定使用。":tab==="home"?"按最近更新排序 · 显示 "+visible.length+" 项":visible.length+" 个项目"}</p></div></header>
 <form className={s.filters} onSubmit={e=>{e.preventDefault();setPage(1);setSearch(query.trim())}}>{filters.length>0&&<div className={s.tabs}>{filters.map(f=><button type="button" key={f} aria-pressed={filter===f} className={filter===f?s.selected:""} onClick={()=>{setPage(1);setFilter(f)}}>{f}</button>)}</div>}<div className={s.search}><input aria-label="搜索项目名称、业务或店铺" placeholder={tab==="templates"?"搜索模板名称或关键词":"搜索项目名称、业务或店铺"} value={query} onChange={e=>setQuery(e.target.value)}/><button type="button" onClick={()=>{setPage(1);setFilter("全部");setGroupFilter("全部分组");setSearch("");setQuery("")}}>重置</button><button className={s.primary}>确定</button></div></form>
 {tab==="templates"?<div className={s.cards}>{templates.map((t,i)=><article className={s.card} data-tone={i} key={t.name}><h3>{t.name}</h3><p>{t.description}</p><span className={s.tag}>{t.category}</span><footer><button onClick={()=>setTemplateName(t.name)}>介绍</button><button className={s.primary} onClick={()=>chat("create",t.name)}>使用</button></footer></article>)}{!templates.length&&<p className={s.empty}>未找到匹配模板</p>}</div>:<div className={s.tableWrap}><table className={s.table}><thead><tr>{["项目名称","关联范围","开始时间","当前任务",tab==="archived"?"归档时间":"项目进展","操作"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{visible.map(p=><tr key={p.id} data-project-id={p.id}><td><strong title={p.name}>{p.name}</strong></td><td><span className={s.singleLine} title={(p.links??[]).filter(link=>link.kind==="store").map(link=>link.label).join("、")||"无关联"}>{storeScope(p.links)}</span></td><td className={s.timeCell}>{startTime(p.startedAt)}</td><td>{(()=>{const label=projectListTaskLabel(p,readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks).filter(t=>t.projectId===p.id),evaluationSources,projectDisplayStatus(p));return <span className={s.singleLine} title={label}>{label}</span>})()}</td><td>{tab==="archived"?<small>{fmt(p.archivedAt||0)}</small>:<div className={s.progressInline}><span>{(()=>{const all=readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks).filter(t=>t.projectId===p.id);const summary=summarizeProjectWorkflow(p,all);return summary.total?`${summary.completed}/${summary.total}`:"—"})()}</span><span className={s.status} data-status={projectDisplayStatus(p)} title={isPreStartProject(p)?"待启动 · "+evaluationPhase(p):undefined}>{projectDisplayStatus(p)}</span></div>}</td><td>{p.status==="已归档"?<details className={s.projectMoreMenu}><summary>更多</summary><div className={s.projectMoreActions} onClick={event=>{if((event.target as HTMLElement).closest("button"))event.currentTarget.closest("details")?.removeAttribute("open")}}><button type="button" onClick={()=>open(p)}>查看详情</button><button type="button" onClick={()=>{open(p);setConfirm("restore")}}>恢复项目</button><button type="button" onClick={()=>setDeleteArchivedId(p.id)}>删除</button></div></details>:projectStatus(p)!=="已完成"?<div className={s.projectDirectActions}><button type="button" onClick={()=>open(p)}>查看详情</button></div>:<details className={s.projectMoreMenu}><summary>更多</summary><div className={s.projectMoreActions} onClick={event=>{if((event.target as HTMLElement).closest("button"))event.currentTarget.closest("details")?.removeAttribute("open")}}><button type="button" onClick={()=>open(p)}>查看详情</button><button type="button" title="沿用原方案，建立新的执行轮次，保留原成果" onClick={()=>reuseProject(p,"rerun")}>再次执行</button><button type="button" title="建立独立的新项目，可调整原方案" onClick={()=>reuseProject(p,"copy")}>复制项目</button><button type="button" onClick={()=>{open(p);setConfirm("archive")}}>归档项目</button></div></details>}</td></tr>)}</tbody></table>{!view.length&&<div className={s.empty}>暂无匹配项目，可重置筛选或新建项目。</div>}</div>}{tab!=="templates"&&<div className={s.projectPagination}><span>每页10条 · 第 {currentPage} / {totalPages} 页 · 共 {view.length} 项</span><div><button type="button" disabled={currentPage<=1} onClick={()=>setPage(n=>Math.max(1,n-1))}>上一页</button><button type="button" disabled={currentPage>=totalPages} onClick={()=>setPage(n=>Math.min(totalPages,n+1))}>下一页</button></div></div>}
 </section>}

 <dialog ref={dialog} className={`${s.dialog} ${detail?s.projectDialog:""}`} onClose={close} aria-label={template?"模板介绍":"项目详情"}>{template?<><header><h2>模板介绍</h2><button aria-label="关闭" onClick={close}>×</button></header><h3>{template.name}</h3><p><strong>适用场景：</strong>{template.description}</p><p><strong>任务安排</strong></p><div className={s.milestones}>{template.milestones.map((m,i)=><div key={m}><b>0{i+1}</b>{m}</div>)}</div><p><strong>预期成果：</strong>{templateOutcome[template.name]??"根据实际任务结果生成成果"}</p><p>使用模板后可调整任务及关联资源，评估通过并确认后才会执行。</p><footer><button onClick={close}>返回</button><button className={s.primary} onClick={()=>chat("create",template.name)}>使用模板</button></footer></>:detail?<>
 <header className={s.projectDialogHeader}><div><h2>项目详情</h2><p>{detail.name}</p>{originalChatPath&&<a href={originalChatPath}>返回原会话消息</a>}</div><button type="button" aria-label="关闭项目详情" onClick={close}>×</button></header>
 {(evaluatingProject(detail)||detail.evaluationAwaitingConfirmation)?<><EvaluationDetailPanel name={detail.name} goal={detail.goal} scope={detail.scope} owner={detail} issues={issuesForProject(detail)} planLabel="项目任务分解" plan={detail.started?executionTasks.map(t=>({title:t.name,detail:t.description,status:taskLabel(t.state)})):(detail.stages??[]).map(stage=>({title:stage.title,detail:stage.detail,status:"待执行"}))} references={(detail.links??[]).map(link=>({id:link.id,kind:link.kind,label:link.label,version:link.version}))} resources={evaluationResources} stores={evaluationStores} renderActions={issue=><>{(()=>{const affected=linkedTasks.find(t=>issue.key.startsWith(t.id+":"));return affected?<button type="button" onClick={()=>{close();router.push("/workbench/ai/tasks?preview=1&taskId="+encodeURIComponent(affected.id)+"&action=inspect")}}>前往任务中心处理评估问题</button>:issue.need&&!detail.started&&["knowledge","skill","report"].includes(issue.need.kind)?<><button type="button" disabled={!configuredEvaluationOutcomeApi()} title={configuredEvaluationOutcomeApi()?"生成资源草案并审核":"正式生成服务尚未配置"} onClick={()=>{const path=evaluationAutoPath(projectEvaluationResourcePath(detail.id,issue.need!));if(path){close();router.push(path)}}}>AI 自动完成</button><button type="button" onClick={()=>{const path=projectEvaluationResourcePath(detail.id,issue.need!);if(path){close();router.push(path)}}}>前往硕米 Chat {issue.need.kind==="knowledge"?"创建知识库":issue.need.kind==="skill"?"定制技能":"生成报告"}</button><button type="button" onClick={()=>setEvaluationPicker(issue.need!)}>{evaluationResourceButton(issue.need.kind)}</button></>:issue.kind==="store"?<>{!detail.started&&<button type="button" onClick={()=>setEvaluationPicker("store")}>选择店铺</button>}<button type="button" onClick={()=>{close();router.push(projectStoreDestination((detail.links??[]).filter(l=>l.kind==="store").length===1?(detail.links??[]).find(l=>l.kind==="store")?.id:undefined))}}>前往店铺中心核对绑定及授权</button></>:issue.key==="plan:required"||issue.key==="source:legacy"?<button type="button" onClick={()=>{const id=detail.id;close();router.push("/workbench/ai/chat/new?preview=1&projectMode=plan&projectId="+encodeURIComponent(id))}}>前往硕米 Chat 完善项目方案</button>:null})()}</>}/><footer className={s.projectDialogFooter}><button type="button" onClick={close}>关闭</button><button type="button" className={detail.evaluationAwaitingConfirmation&&!evaluatingProject(detail)?undefined:s.primary} onClick={()=>reevaluateProject(detail)}>重新评估</button>{detail.evaluationAwaitingConfirmation&&!evaluatingProject(detail)&&<button className={s.primary} type="button" onClick={()=>detail.started?confirmRecheckedProject(detail):startConfirmedPlan()}>{detail.started?"确认恢复执行":"确认执行方案"}</button>}</footer></>:<><div className={s.projectWorkspace}>
 <div className={s.projectWorkspaceToolbar}><div className={s.projectUserGoal}><strong>项目目标</strong><span>{detail.goal||"尚未填写项目目标"}</span></div><div className={s.projectUserProgress}><div><span className={s.status} data-status={projectDisplayStatus(detail)}>{projectDisplayStatus(detail)}</span>　{projectListTaskLabel(detail,executionTasks,evaluationSources,projectDisplayStatus(detail))}</div><div className={s.projectUserProgressLine}><span>{summary.completed}/{detail.started?summary.total:detail.stages?.length??0} 项完成</span><div className={s.projectProgressTrack}><span style={{width:(derivedProgress??0)+"%"}}/></div><strong>{derivedProgress??0}%</strong></div></div></div>
 <div className={s.projectWorkspaceColumns}>
 <aside className={s.projectWorkspacePanel}><h3>当前任务资源</h3><p className={s.projectTaskResourceHint}>任务 {selectedIndex+1} · {selectedExecutionTask?projectTaskOverview(selectedExecutionTask,evaluationSources).title:selectedPlannedStage?.title??"项目规划"}</p>
 {selectedExecutionTask?.previousOutputTaskId&&<section className={s.projectResourceListSection} aria-label="前序成果"><h4>前序成果</h4>{predecessorOutput?"items"in predecessorOutput?<ul>{predecessorOutput.items.map(item=><li key={item.batchId+":"+item.productId}>{item.status==="ready"?item.name+" · 资料版本 "+item.sourceVersion:item.reason}</li>)}</ul>:<p>演示业务记录 · {predecessorOutput.id} · {predecessorOutput.version}</p>:<p role="status">还没有可读取的前序成果，当前步骤不能推进。</p>}</section>}
 <section className={s.projectResourceListSection}><h4>关联资源</h4><div className={s.projectWorkspaceResourceList}>{resolvedResourceLinks.filter(link=>selectedResourceIds.includes(link.id)&&!(link.kind==="report"&&linkedReports.some(report=>report.id===link.id))).map(link=><div className={s.projectWorkspaceResource} data-project-resource={link.kind} key={link.kind+link.id}>
 <div className={s.projectWorkspaceResourceIdentity}><b className={s.projectResourceKind}>{({store:"店铺",batch:"商品批次",product:"商品",data:"数据",knowledge:"知识库",skill:"技能",agent:"智能体",tool:"工具",module:"业务模块",report:"报告"} as Record<string,string>)[link.kind]??"资源"}</b><span className={s.projectWorkspaceResourceName} title={link.label}>{link.label}{(["knowledge","skill","report"].includes(link.kind))&&<small className={s.projectUserVersion}>{(()=>{const snapshot=selectedExecutionTask?.resourceSnapshots?.find(row=>row.kind===link.kind&&row.id===link.id);return snapshot?"V"+snapshot.version:selectedExecutionTask?"历史版本未核实":link.version||"版本未指定"})()}</small>}</span>{link.status!=="演示可引用"&&!selectedExecutionTask?.resourceSnapshots?.some(row=>row.kind===link.kind&&row.id===link.id)&&<small className={s.projectWorkspaceResourceStatus}>{link.status}</small>}</div>
 {((["skill","knowledge","report"].includes(link.kind)&&(link.status==="演示可引用"||selectedExecutionTask?.resourceSnapshots?.some(row=>row.kind===link.kind&&row.id===link.id)))||(!detail.started&&detail.status!=="已归档"))&&<div className={s.projectWorkspaceResourceActions}>
 {["skill","knowledge","report"].includes(link.kind)&&(link.status==="演示可引用"||selectedExecutionTask?.resourceSnapshots?.some(row=>row.kind===link.kind&&row.id===link.id))&&<button type="button" onClick={()=>previewResource(link.kind,link.id,selectedExecutionTask)}>查看内容</button>}
 {!detail.started&&detail.status!=="已归档"&&<button type="button" onClick={()=>setUnlinkTarget({kind:link.kind,id:link.id,label:link.label})}>移除</button>}
 </div>}</div>)}</div>
 {!resolvedResourceLinks.some(link=>selectedResourceIds.includes(link.id)&&!(link.kind==="report"&&linkedReports.some(report=>report.id===link.id)))&&<p className={s.projectTaskResourceHint}>当前任务无需额外引用资料。</p>}{!detail.started&&detail.status!=="已归档"&&<div className={s.projectWorkspaceTools}>{([{kind:"store",label:"店铺"},{kind:"knowledge",label:"知识库"},{kind:"skill",label:"技能"},{kind:"report",label:"报告"},{kind:"batch",label:"批次"}] as const).map(x=><button type="button" key={x.kind} onClick={()=>setResourcePicker(x.kind)}>+{x.label}</button>)}</div>}</section>
 </aside>
 <section className={s.projectWorkspacePanel} aria-label="任务分解与执行"><div className={s.projectWorkspaceTitle}><h3>任务分解与执行</h3><small>{detail.started?"按顺序执行":"规划阶段 · 尚未执行"}</small></div>
 {(detail.started?executionTasks:(detail.stages??[])).map((item,index)=>{const task=detail.started?item as DemoProjectTask:null;const stage=detail.started?null:item as NonNullable<PreviewProject["stages"]>[number];const sequential=projectSequentialProgress(executionTasks),done=Boolean(task&&index<sequential.completed),active=detail.started&&index===sequential.completed,editing=detail.started?editingTaskId===task?.id:editingStep===index;const ids=task?[...(task.storeIds??[]),...(task.resourceIds??[])]:stage?.resourceIds??(detail.links??[]).map(link=>link.id);
 return <article key={task?.id??index} data-task-id={task?.id} className={s.projectWorkspaceTask} data-step={done?"done":active?"current":"future"} data-selected={selectedIndex===index} tabIndex={0} aria-label={"选择任务"+(index+1)+"查看关联资源"} onClick={()=>setSelectedWorkspaceTask(task?.id??"stage:"+index)} onKeyDown={event=>{if(event.target===event.currentTarget&&(event.key==="Enter"||event.key===" ")){event.preventDefault();setSelectedWorkspaceTask(task?.id??"stage:"+index)}}}><div className={s.projectWorkspaceTaskHeader}><span className={s.projectSequenceNumber}>任务{["一","二","三","四","五","六","七","八","九","十"][index]??String(index+1)}</span><div><strong>{task?projectTaskOverview(task,evaluationSources).title:stage?.title}</strong>{task&&projectTaskOverview(task,evaluationSources).subject&&<small className={s.projectUserSubject}>{projectTaskOverview(task,evaluationSources).subject}</small>}<p>{task?(done||active?projectTaskOverview(task,evaluationSources).detail:"等待前序任务完成。"):stage?.detail}</p></div><span className={s.projectTaskStatus} data-task-state={task&&!done&&!active?"scheduled":task?.state??"scheduled"}>{task?(!done&&!active?"待执行":active&&detail.lifecycle==="paused"?"已暂停":active&&detail.lifecycle==="stopped"?"已停止":task.evaluationAwaitingConfirmation?"待确认方案":task.evaluationRequired?"评估中":taskLabel(task.state)):"待执行"}</span></div>

 <div className={s.projectWorkspaceTaskActions}>
 {task?.projectRole==="remediation"&&<small>已确认的补救任务</small>}
 {task&&active&&!done&&task.state==="completed"&&<small role="status">执行已结束，缺少可核实成果</small>}
 {task&&done&&<button type="button" data-testid="project-task-operation" onClick={event=>{event.stopPropagation();openPlannedTask(task)}}>查看结果</button>}
 {task&&active&&task.state==="running"&&<button type="button" onClick={event=>{event.stopPropagation();setResultPreview(task)}}>查看进度</button>}
 {task&&active&&!done&&["pending","revision","errors"].includes(task.state)&&detail.lifecycle!=="paused"&&detail.lifecycle!=="stopped"&&detail.status!=="已归档"&&<button type="button" data-testid="project-task-operation" className={s.primary} onClick={event=>{event.stopPropagation();openPlannedTask(task)}}>{task.state==="errors"?"去处理":"去确认"}</button>}
 </div></article>})}
 {!detail.started&&detail.status!=="已归档"&&<div className={s.projectPlanFooter}><button type="button" onClick={()=>{close();router.push("/workbench/ai/chat/new?preview=1&projectMode=plan&projectId="+encodeURIComponent(detail.id))}}>修改项目计划</button><button type="button" className={s.primary} disabled={!detail.stages?.length} onClick={startManualExecution}>确认计划并启动</button></div>}</section>
 <section className={s.projectWorkspacePanel}><h3>项目成果</h3>
 {isLocalProductHandoffPlan((detail.stages??[]).map(stage=>({...stage,period:"按顺序"})))&&<div className={s.projectWorkspaceResult}><ProjectListingHandoff key={detail.id} org={organizationId} member={memberId} projectId={detail.id} ready={summary.acceptanceValid&&detail.status!=="已归档"&&detail.lifecycle!=="paused"&&detail.lifecycle!=="stopped"}/></div>}
 {summary.missingPlannedSteps.length>0&&<div className={s.projectWorkspaceResult} role="status"><strong>有计划任务无法核对</strong><p>{summary.missingPlannedSteps.join("、")}。原记录未找回，项目不可标记完成。</p></div>}
 {summary.unverifiedExpectedOutcomes.length>0&&<div className={s.projectWorkspaceResult} aria-label="描述性预期成果"><strong>计划预期成果（未绑定独立验证证据）</strong><p>任务完成仅表示已记录的执行步骤结束，不代表这些经营目标已经验证达成。</p><ul>{summary.unverifiedExpectedOutcomes.map(outcome=><li key={outcome}>{outcome}</li>)}</ul></div>}
 {summary.missingOutcomes.length>0&&<div className={s.projectWorkspaceResult} aria-label="待核实的预期成果"><strong>{summary.partialSuccess?"部分成果已核实":"目标尚未达成"}</strong><ul>{summary.missingOutcomes.map(outcome=><li key={outcome}>{outcome}</li>)}</ul></div>}
 {monitoringTasks.some(task=>task.projectRole==="reference")&&<section aria-label="参考记录（不计入计划进度）"><h4>参考记录（不计入计划进度）</h4><ul>{monitoringTasks.filter(task=>task.projectRole==="reference").map(task=><li key={task.id}><a href={"/workbench/ai/tasks?preview=1&taskId="+encodeURIComponent(task.id)+"&action=inspect"}>{task.name}</a>{projectCanChangeReferences(detail.id)&&<button type="button" onClick={()=>setTaskUnlink({id:task.id,name:task.name})}>解除引用</button>}</li>)}</ul></section>}
 <div className={s.projectWorkspaceResult}><strong>当前情况</strong><p>{userOverview?.situation}</p>{(detail.lifecycle==="paused"||detail.lifecycle==="stopped")&&<><p>时间：{detail.lifecycleChangedAt?fmt(detail.lifecycleChangedAt):"未记录"}</p><p>原因：{detail.lifecycleReason||"原记录未填写原因"}</p></>}{userOverview?.currentInfo&&<p>{detail.lifecycle==="paused"||detail.lifecycle==="stopped"?"关联业务当前状态：":""}{userOverview.currentInfo.detail}</p>}</div><div className={s.projectWorkspaceResult}><strong>下一步安排</strong><p>{userOverview?.next}</p></div>
 {linkedReports.length>0?<section aria-label="最终报告">{linkedReports.map(r=><div className={s.projectWorkspaceResult} key={r.id}><strong>最终报告 · {r.title}</strong><button type="button" onClick={()=>previewResource("report",r.id)}>查看报告</button></div>)}</section>:
 mayGenerateFinalReport?<div className={s.projectWorkspaceResult}><strong>最终报告</strong><p className={s.projectTaskResourceHint}>全部任务已完成，可自行选择是否生成最终报告，不影响项目完成状态。</p><button type="button" className={s.primary} onClick={()=>{close();router.push("/workbench/ai/chat/new?preview=1&reportMode=create&projectId="+encodeURIComponent(detail.id))}}>生成最终报告</button></div>:
 <p className={s.projectTaskResourceHint}>{detail.status==="已归档"?"当前项目已归档，暂无最终报告。":"项目完成后可选择生成最终报告。"}</p>}
 </section>
 </div></div>
 <footer className={s.projectDialogFooter}>{confirm?<><span>{confirm==="archive"?(detail.lifecycle==="stopped"?"确认归档已停止项目？未完成任务不会被标记为完成，历史记录与成果保留。":"确认归档已完成项目？成果与历史记录保留。"):"确认恢复项目？原有执行记录与报告保留，不自动执行任务。"}</span><button type="button" onClick={()=>setConfirm(null)}>取消</button><button type="button" className={s.primary} onClick={archive}>确认{confirm==="archive"?"归档":"恢复"}</button></>:<>
 {detail.started&&detail.status!=="已归档"&&detail.lifecycle!=="stopped"&&projectStatus(detail)!=="已完成"&&<span className={s.projectUserEditHint}>已执行任务与历史结果保留，仅修改尚未执行部分</span>}
 <div className={s.projectDialogActions}>
 <button type="button" onClick={close}>关闭</button>
 <div className={s.projectManageWrap}>
 <button type="button" aria-expanded={projectManageOpen} aria-haspopup="menu" onClick={()=>setProjectManageOpen(value=>!value)}>项目管理</button>
 {projectManageOpen&&<div className={s.projectManageMenu} role="menu" aria-label="项目管理操作">
 {detail.status==="已归档"?<button type="button" role="menuitem" onClick={()=>{setProjectManageOpen(false);setConfirm("restore")}}>恢复项目</button>:detail.lifecycle==="stopped"?<><button type="button" role="menuitem" title="沿用原方案，建立新的执行轮次，保留原成果" onClick={()=>{setProjectManageOpen(false);reuseProject(detail,"rerun")}}>再次执行</button><button type="button" role="menuitem" title="建立独立的新项目，可调整原方案" onClick={()=>{setProjectManageOpen(false);reuseProject(detail,"copy")}}>复制项目</button><button type="button" role="menuitem" onClick={()=>{setProjectManageOpen(false);setConfirm("archive")}}>归档项目</button></>:<>
 {detail.lifecycle==="paused"?<button type="button" role="menuitem" onClick={()=>{setProjectManageOpen(false);const active={...detail,lifecycle:"active" as const,lifecycleChangedAt:Date.now(),lifecycleReason:undefined};const issues=issuesForProject(active);if(save({...active,...(issues.length?evaluationRevision(active,issues,"condition-change"):{}),updated:Date.now()}))setNotice(issues.length?"执行条件发生变化，已返回评估中":"项目已恢复执行状态，原任务进度保留")}}>恢复执行</button>:!projectCompleted&&<button type="button" role="menuitem" onClick={()=>{setProjectManageOpen(false);if(save({...detail,lifecycle:"paused",lifecycleChangedAt:Date.now(),lifecycleReason:"手动暂停（未填写其他原因）",updated:Date.now()}))setNotice("项目已暂停，任务记录未删除")}}>暂停项目</button>}
 {!projectCompleted&&<button type="button" role="menuitem" onClick={()=>{setProjectManageOpen(false);if(save({...detail,lifecycle:"stopped",lifecycleChangedAt:Date.now(),lifecycleReason:"手动停止（未填写其他原因）",updated:Date.now()}))setNotice("项目已停止，历史结果保留")}}>停止项目</button>}
 {projectCompleted&&<><button type="button" role="menuitem" onClick={()=>{setProjectManageOpen(false);setConfirm("archive")}}>归档项目</button><button type="button" role="menuitem" title="沿用原方案，建立新的执行轮次，保留原成果" onClick={()=>{setProjectManageOpen(false);reuseProject(detail,"rerun")}}>再次执行</button><button type="button" role="menuitem" title="建立独立的新项目，可调整原方案" onClick={()=>{setProjectManageOpen(false);reuseProject(detail,"copy")}}>复制项目</button></>}
 </>}
 </div>}
 </div>
 {detail.status!=="已归档"&&detail.lifecycle!=="stopped"&&projectStatus(detail)!=="已完成"&&<button type="button" className={s.primary} onClick={()=>{const id=detail.id;close();router.push("/workbench/ai/chat/new?preview=1&projectMode=plan&projectId="+encodeURIComponent(id))}}>修改项目</button>}
 </div>
 </>}</footer></>}
 </>:null}
 {businessPicker&&detail&&<div className={s.projectOverlay} onMouseDown={e=>{if(e.target===e.currentTarget)setBusinessPicker(null)}}><section className={s.projectPickerDialog} role="dialog" aria-modal="true" aria-label="关联业务记录"><header><h2>关联原业务记录</h2><button type="button" aria-label="关闭业务记录选择" onClick={()=>setBusinessPicker(null)}>×</button></header><div className={s.projectResourcePickerActions}>{([{kind:"listing",label:"商品刊登"},{kind:"order",label:"订单履约"},{kind:"goal",label:"经营目标"},{kind:"analysis",label:"经营分析"}] as const).map(item=><button type="button" aria-pressed={businessPicker===item.kind} key={item.kind} onClick={()=>{setBusinessPicker(item.kind);setBusinessQuery("")}}>{item.label}</button>)}</div><input aria-label="搜索业务记录" value={businessQuery} onChange={e=>setBusinessQuery(e.target.value)} placeholder="搜索商品、订单号或经营目标"/><p className={s.projectEmpty}>从当前账号有权访问的业务记录中选择。审核与履约由原业务模块负责，项目仅跟踪状态。</p><div className={s.projectPickerItems}>{availableBusinessSources.map(item=><div key={item.kind+item.id} className={s.projectResourceRow}><div><strong>{item.name}</strong><small>{item.subtitle} · {item.summary}</small></div><button type="button" className={s.primary} onClick={()=>linkBusinessSource(item.kind,item.id)}>关联</button></div>)}{!availableBusinessSources.length&&<p className={s.projectEmpty}>当前没有符合条件的业务记录，可先在原业务模块创建或检查权限。</p>}</div><footer><button type="button" onClick={()=>setBusinessPicker(null)}>关闭</button></footer></section></div>}
  {taskPicker&&detail&&<div className={s.projectOverlay} onMouseDown={e=>{if(e.target===e.currentTarget)setTaskPicker(false)}}><section className={s.projectPickerDialog} role="dialog" aria-modal="true" aria-label="引用已有任务"><header><h2>引用已有任务</h2><button type="button" aria-label="关闭任务选择" onClick={()=>setTaskPicker(false)}>×</button></header><input aria-label="搜索未关联任务" value={taskPickerQuery} onChange={e=>setTaskPickerQuery(e.target.value)} placeholder="搜索任务名称"/><div className={s.projectPickerItems}>{availableTasks.map(task=><div key={task.id} className={s.projectResourceRow}><div><strong>{task.name}</strong><small>{task.state==="pending"?"待确认":task.state==="completed"?"已完成":task.state==="errors"?"异常":task.state==="running"?"进行中":"其他状态"} · {task.scope}</small></div><button type="button" className={s.primary} onClick={()=>attachTask(task.id)}>引用</button></div>)}{!availableTasks.length&&<p className={s.projectEmpty}>暂无未关联的任务，可新建关联任务或在硕米Chat发起任务。</p>}</div><footer><button type="button" onClick={()=>setTaskPicker(false)}>关闭</button></footer></section></div>}
 {resourcePicker&&detail&&<div className={s.projectOverlay} onMouseDown={e=>{if(e.target===e.currentTarget)setResourcePicker(null)}}><section className={s.projectPickerDialog} role="dialog" aria-modal="true" aria-label="引用已有资源"><header><h2>{resourcePicker==="store"?"选择当前账户店铺":resourcePicker==="batch"?"选择已有商品批次":resourcePicker==="report"?"引用已有报告":resourcePicker==="skill"?"引用我的技能":"引用我的知识"}</h2><button type="button" onClick={()=>setResourcePicker(null)} aria-label="关闭资源选择">×</button></header><input aria-label="搜索已有资源" placeholder="搜索资源名称" value={resourceQuery} onChange={e=>setResourceQuery(e.target.value)}/><div className={s.projectPickerItems}>{visibleProjectResources.map(item=><div key={item.kind+item.id} className={s.projectResourceRow}><strong>{item.label}</strong><button type="button" className={s.primary} onClick={()=>attachResource(item)}>引用</button></div>)}{!visibleProjectResources.length&&<p className={s.projectEmpty}>当前账号暂无可引用的记录，请先在对应业务模块检查或创建；不会自动生成虚构数据。</p>}</div><footer><button type="button" onClick={()=>setResourcePicker(null)}>关闭</button></footer></section></div>}
 {taskUnlink&&detail&&<div className={s.projectOverlay}><section className={s.projectPickerDialog} role="alertdialog" aria-modal="true" aria-label="解除任务关联"><header><h2>解除任务关联</h2></header><p>确定将「{taskUnlink.name}」从这个项目移除？这不会取消执行、删除任务或清除历史记录，之后仍能从任务中心重新引用。</p><footer><button type="button" onClick={()=>setTaskUnlink(null)}>取消</button><button type="button" className={s.primary} onClick={detachTask}>确认解除</button></footer></section></div>}
  {unlinkTarget&&detail&&<div className={s.projectOverlay}><section className={s.projectPickerDialog} role="alertdialog" aria-modal="true" aria-label="解除资源引用"><header><h2>解除资源引用</h2></header><p>确定从项目中解除「{unlinkTarget.label}」？只移除项目引用，不会删除所属菜单中的资源，也不会修改已经执行的历史任务记录。</p><footer><button type="button" onClick={()=>setUnlinkTarget(null)}>取消</button><button type="button" className={s.primary} onClick={unlinkResource}>确认解除</button></footer></section></div>}
 {routeChoice&&<div className={s.projectOverlay} onMouseDown={e=>{if(e.target===e.currentTarget)setRouteChoice(null)}}><section role="dialog" aria-modal="true" aria-label="确认业务处理入口" className={s.projectPickerDialog}><header><h2>业务处理 · {routeChoice.task.name}</h2><button type="button" onClick={()=>setRouteChoice(null)} aria-label="关闭业务处理">×</button></header><div className={s.projectResultDetail}><p><strong>当前任务状态：</strong>{taskLabel(routeChoice.task.state)}</p><p><strong>处理方式：</strong>{routeChoice.route.label}</p><p><strong>关联业务：</strong>{routeChoice.task.businessLabel||routeChoice.route.operation}</p><p>将进入系统已有业务模块处理，项目仅跟踪原业务记录的结果。处理成功与否必须由原模块状态确认，不会因为点击按钮直接标记任务完成。</p></div><footer><button type="button" onClick={()=>setRouteChoice(null)}>返回项目</button><button type="button" className={s.primary} onClick={()=>{const refreshed=resolveProjectOperation(routeChoice.task,readBusinessSourceRecords(organizationId,memberId,observedTasks));if(refreshed.mode!=="business"||!refreshed.path){setNotice(refreshed.reason||"来源记录已经变化，跳转已取消");setRouteChoice(null);return;}setRouteChoice(null);close();router.push(refreshed.path+(refreshed.path.includes("?")?"&":"?")+"preview=1")}}>进入原业务模块</button></footer></section></div>}
 {checkTask&&<div className={s.projectOverlay} onMouseDown={e=>{if(e.target===e.currentTarget)setCheckTask(null)}}><section role="dialog" aria-modal="true" aria-label="项目任务检查结果" className={s.projectPickerDialog}><header><h2>{isStoreCheckTask(checkTask)?"店铺经营数据检查":"任务执行条件"} · {checkTask.name}</h2><button type="button" aria-label="关闭检查结果" onClick={()=>setCheckTask(null)}>×</button></header><div className={s.projectResultDetail}>{isStoreCheckTask(checkTask)?(()=>{const ids=checkTask.storeIds?.length?checkTask.storeIds:(detail?.links??[]).filter(link=>link.kind==="store").map(link=>link.id);const inspection=inspectProjectStoreReadiness(readDemoStoreBindings(organizationId),ids,memberId);return <><p><strong>基础检查：</strong>{inspection.ready?"演示店铺条件通过":"需要处理"}</p>{inspection.checks.map((check,index)=><p key={index}><strong>{check.ok?"✓ ":"! "}{check.label}：</strong>{check.description}</p>)}<p><strong>真实经营数据授权：</strong>尚未验证平台接口权限、曝光、点击、订单等实际数据是否可读取。</p><p>{inspection.message}</p></>})():<><p><strong>任务状态：</strong>{taskLabel(checkTask.state)}</p><p><strong>执行条件：</strong>{checkTask.description||"尚无执行说明"}</p><p>核对执行要求，确认后按顺序处理。</p></>}</div><footer><button type="button" onClick={()=>setCheckTask(null)}>关闭</button>{isStoreCheckTask(checkTask)&&<button type="button" className={s.primary} onClick={()=>{setCheckTask(null);close();router.push(projectStoreDestination(checkTask.storeIds?.[0]||(detail?.links??[]).find(link=>link.kind==="store")?.id))}}>前往店铺中心</button>}</footer></section></div>}
 {resultPreview&&<div className={s.projectOverlay} onMouseDown={e=>{if(e.target===e.currentTarget)setResultPreview(null)}}><section role="dialog" aria-modal="true" aria-label={resultPreview.state==="completed"?"任务执行结果":"任务执行进度"} className={s.projectPickerDialog}><header><h2>{projectTaskOverview(resultPreview,evaluationSources).title} · {resultPreview.state==="completed"?"执行结果":"执行进度"}</h2><button type="button" aria-label="关闭任务信息" onClick={()=>setResultPreview(null)}>×</button></header><div className={s.projectResultDetail}><p><strong>执行状态：</strong>{taskLabel(resultPreview.state)}</p><p><strong>业务范围：</strong>{resultPreview.scope||"未指定"}</p>{projectTaskOverview(resultPreview,evaluationSources).subject&&<p><strong>业务对象：</strong>{projectTaskOverview(resultPreview,evaluationSources).subject}</p>}{resultPreview.state==="running"?<><p><strong>当前进度：</strong>{typeof resultPreview.progress==="number"?resultPreview.progress+"%":"尚未记录具体进度"}</p><p><strong>当前情况：</strong>{projectTaskOverview(resultPreview,evaluationSources).detail}</p><p><strong>下一步：</strong>{projectTaskOverview(resultPreview,evaluationSources).source?"查看原业务记录，核对最新进展。":"查看任务记录，等待可确认的执行结果。"}</p></>:resultPreview.state==="completed"?<p><strong>任务结果：</strong>{projectTaskOverview(resultPreview,evaluationSources).detail}</p>:<p><strong>当前情况：</strong>任务尚未完成，不能作为已执行结果展示。</p>}<details><summary>查看追溯记录</summary>{resultPreview.sourceId&&<p><strong>原始记录：</strong>{resultPreview.sourceId}</p>}{resultPreview.result&&<p><strong>保存的执行结果：</strong>{resultPreview.result}</p>}{resultPreview.history?.map((entry,i)=><p key={i}>{entry.time} · {entry.event}</p>)}<p>记录仅反映已保存的任务与原业务状态。</p></details></div><footer><button type="button" onClick={()=>setResultPreview(null)}>关闭</button>{resolveProjectOperation(resultPreview,readBusinessSourceRecords(organizationId,memberId,observedTasks)).mode==="business"&&<button type="button" className={s.primary} onClick={()=>{const route=resolveProjectOperation(resultPreview,readBusinessSourceRecords(organizationId,memberId,observedTasks));if(!route.path){setNotice("原业务来源不可用，已阻止跳转");return;}setResultPreview(null);close();router.push(route.path+(route.path.includes("?")?"&":"?")+"preview=1")}}>查看原业务记录</button>}</footer></section></div>}
 {resourcePreview&&<div className={s.projectOverlay} onMouseDown={event=>{if(event.target===event.currentTarget)setResourcePreview(null)}}><section className={s.projectResourceReader} data-compact={resourcePreview.historicalWarning?"true":undefined} role="dialog" aria-modal="true" aria-label={"查看"+(resourcePreview.kind==="skill"?"技能":resourcePreview.kind==="knowledge"?"知识库":"报告")+"内容"}>
 <header className={s.projectResourceReaderHeader}><div><small>{resourcePreview.kind==="skill"?"我的技能 / 查看内容":resourcePreview.kind==="knowledge"?"我的知识库 / 查看内容":"我的报告 / 正式阅读视图"}</small><h2>{resourcePreview.title}</h2><span>{resourcePreview.historicalWarning?"执行版本未留存":resourcePreview.currentReferenceOnly?"当前 V"+resourcePreview.version+" · 非执行历史":resourcePreview.version>0?"V"+resourcePreview.version:"版本待核对"}</span></div><button type="button" aria-label="关闭资源内容" onClick={()=>setResourcePreview(null)}>×</button></header>
 <div className={s.projectResourceReaderBody} data-resource-type={resourcePreview.kind}>{resourcePreview.kind==="report"&&<aside className={s.projectReportOutline}><strong>报告目录</strong>{resourcePreview.fields.map((field,index)=><button type="button" key={field.key} onClick={()=>document.getElementById("project-resource-section-"+index)?.scrollIntoView({behavior:"smooth",block:"nearest"})}>{String(index+1).padStart(2,"0")} · {field.label}</button>)}</aside>}
 <div className={s.projectResourceReaderSections}>{resourcePreview.fields.length?resourcePreview.fields.map((field,index)=><section className={s.projectResourceReaderSection} id={"project-resource-section-"+index} key={field.key}><h3>{resourcePreview.kind==="report"?String(index+1).padStart(2,"0")+" · ":""}{field.label}</h3><p>{field.value}</p></section>):<section className={s.projectResourceReaderSection}><h3>内容</h3><p>{resourcePreview.content}</p></section>}</div></div>
 <footer className={s.projectResourceReaderFooter}>{resourcePreview.historicalWarning&&resourcePreview.referenceId&&<button type="button" onClick={()=>{const kind=resourcePreview.kind,id=resourcePreview.referenceId!;previewResource(kind,id);setResourcePreview(previous=>previous&&!previous.historicalWarning&&previous.version>0?{...previous,currentReferenceOnly:true}:previous)}}>查看当前资源（非执行历史）</button>}<button type="button" onClick={()=>setResourcePreview(null)}>关闭</button></footer></section></div>}

 {evaluationPicker&&detail&&<EvaluationReferencePicker key={evaluationPicker==="store"?"store":evaluationPicker.key} org={organizationId} member={memberId} observedTasks={observedTasks} need={evaluationPicker} storeIds={(detail.links??[]).filter(l=>l.kind==="store").map(l=>l.id)} onClose={()=>setEvaluationPicker(null)} onStores={ids=>{const fresh=readPreviewProjects(organizationId,memberId).find(p=>p.id===detail.id);const next=fresh&&attachProjectEvaluationStores(fresh,ids,selectableEvaluationStores(organizationId,memberId));if(!next){setNotice("店铺不可用或项目已启动，请重新核对");return;}if(save(next)){setEvaluationPicker(null);setNotice("已关联所选店铺，请重新评估。");}}} onResource={row=>{if(evaluationPicker==="store")return;const fresh=readPreviewProjects(organizationId,memberId).find(p=>p.id===detail.id);const next=fresh&&attachProjectEvaluationResource(fresh,evaluationPicker.key,row);if(!next||freezeLinkedResourceSnapshots(organizationId,memberId,(next.links??[]).filter(l=>l.id===row.id&&l.kind===row.kind)).missing.length){setNotice("资源或指定版本不可用，请重新选择。");return;}if(save(next)){setEvaluationPicker(null);setNotice("已关联所选资源及版本，请重新评估。");}}}/>}
 </dialog>
 {deleteArchivedId&&<div className={s.projectOverlay}><section className={s.projectPickerDialog} role="alertdialog" aria-modal="true" aria-label="删除归档项目确认"><header><h2>永久删除归档项目？</h2></header><p>删除将清理项目及其已完成任务记录，知识、技能和独立报告仍保留。若有未完成任务则不允许删除。此操作不能撤销。</p><footer><button type="button" onClick={()=>setDeleteArchivedId(null)}>取消</button><button type="button" className={s.primary} onClick={deleteArchivedProject}>确认删除</button></footer></section></div>}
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
