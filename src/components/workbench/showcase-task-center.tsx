"use client";
import {ListingRepositoryReadBoundary} from "./listing/listing-repository-boundary";
import type {ShowcaseUploadTask} from "./listing/showcase-upload-tasks";
import type {ReactNode} from "react";
import {useEffect,useState,type FormEvent} from "react";
import {createPortal} from "react-dom";
import {ListChecks,MessageSquare,Workflow,Target,FileCheck2} from "lucide-react";
import styles from "./demo-workbench-preview.module.css";
import extra from "./showcase-task-center.module.css";
import chat from "./chat-new-preview.module.css";
import {demoProjectTasks,readPreviewProjects} from "./showcase-project-data";
import {ensureCleanProjectTaskWorkspace,ensureRebuiltDemoSuite,rebuiltSuiteKey} from "./showcase-suite-reset-2026";
import {readPodPrintLineage} from "./pod-print-lineage";
import {isShowcasePODScope,showcasePODReviewPrints,SHOWCASE_SDS_POD_BATCH_ID} from "./pod-showcase-print-demo";
import {readDemoCollectionBatches} from "./showcase-collection-batches";
import {withBusinessSourceState,businessSourceEvents,readBusinessSourceRecords} from "./project-business-source";
import {syncProjectCompletionFromTasks} from "./showcase-project-data";
import {resolveProjectOperation} from "./project-operation-router";
import {TaskExecutionSteps} from "./task-execution-step-view";
import {activeTaskStep,taskExecutionSteps,resolveTaskStepOperation,type ExecutionStepRecord} from "./task-execution-steps";
import {orderedProjectTasks,isFiniteExecutionTask,firstIncompleteTaskIndex,projectSequentialProgress,projectStepInput,type ProjectBusinessEvidence} from "./project-step-order";
import {readPersonalPreviewSkills} from "./showcase-skill-library";
import {readKnowledgeState} from "./showcase-knowledge-groups";
import {readPreviewReports} from "./showcase-report-center";
import {readChatResourceCatalog} from "./chat-resource-catalog";
import {readDemoStoreBindings} from "./store-binding-demo";
import {EvaluationReferencePicker,evaluationResourceButton,selectableEvaluationStores} from "./evaluation-reference-picker";
import {projectStoreDestination} from "./project-store-destination";
import {inspectExecutionRequest,type ExecutionPreflight} from "./task-execution-preflight";
import {taskEvaluationIssues,isTaskEvaluating,evaluationNeedAccepts,evaluationResourceChatPath,markEvaluationRequired,type EvaluationNeed} from "./task-evaluation-gate";
import {freezeLinkedResourceSnapshots} from "./project-execution-plan";
import {bindEvaluationResource} from "./evaluation-resource-repair";
import {configuredEvaluationOutcomeApi,evaluationAutoPath} from "./evaluation-generation";
import {EvaluationDetailPanel} from "./evaluation-detail-panel";
import {evaluationPhase,isPreStartTask} from "./pre-start-status";
import {inheritedTaskLifecycle} from "./task-project-lifecycle";
import {evaluationRevision,evaluationVersion,confirmEvaluation,preserveEvaluationGate,settleAutomaticEvaluation,type EvaluationJournalEntry} from "./evaluation-journal";
import {projectEvaluationIssues,isProjectEvaluating} from "./project-evaluation-gate";
import {showcaseChatSourcePath,type PreviewChatSource} from "./showcase-chat-history";
import {TaskLocalOutcomePanel} from "./task-local-outcome-panel";
import {canApplyLocalArtifactToStep,canAdvanceSavedLocalArtifact,adoptLocalTitle,buildLocalTaskArtifact,localOutcomeKind,localProductKey,localProductOptions,localTaskArtifactSummary,verifiedLocalTaskArtifact,type LocalTaskArtifact,type LocalProductRef,type LocalOutcomeKind,type LocalProductOutcome} from "./task-local-outcome";

export type ProjectResourceSnapshot={kind:"knowledge"|"skill"|"report";id:string;name:string;version:number;description:string;definition?:import("./resource-definition-schema").ResourceDefinition};
type Mode="all"|"evaluating"|"pending"|"running"|"completed"|"errors"|"paused"|"stopped"|"scheduled"|"archived";
export type ShowcaseTask={chatSource?:PreviewChatSource;selectedProducts?:LocalProductRef[];localArtifact?:LocalTaskArtifact;projectOutput?:LocalOutcomeKind|"business-source";previousOutputTaskId?:string;projectRole?:"planned"|"reference"|"remediation";sourceEvidence?:ProjectBusinessEvidence;expectedOutcome?:string;evaluationAwaitingConfirmation?:boolean;evaluationConfirmedAt?:string;evaluationHistory?:EvaluationJournalEntry[];evaluationNeeds?:EvaluationNeed[];evaluationRequired?:boolean;evaluationCheckedAt?:string;id:string;name:string;description:string;scope:string;storeIds?:string[];createdAt?:string;startedAt?:string;state:"pending"|"running"|"completed"|"errors"|"scheduled"|"revision";sequence?:number;time:string;progress?:number;frequency?:string;paused?:boolean;history?:{time:string;event:string}[];conversation?:{role:"user"|"assistant";text:string}[];result?:string;planId?:string;projectId?:string;resourceIds?:string[];resourceRefs?:{id:string;kind:string}[];resourceSnapshots?:ProjectResourceSnapshot[];historicalResourceSnapshots?:ProjectResourceSnapshot[];demoScenario?:"amazon-title"|"amazon-gallery"|"cups-price"|"print-trends"|"cups-project"|"amazon-project"|"source-backed-selection";businessPath?:string;businessLabel?:string;sourceKind?:"listing"|"order"|"goal"|"analysis"|"inventory"|"store"|"podPrint";sourceId?:string;sourceStoreId?:string;sourceMilestone?:import("./project-business-source").BusinessMilestone;executionCheck?:ExecutionPreflight;executionSteps?:import("./task-execution-steps").ExecutionStepRecord[];archivedAt?:number};
const base:ShowcaseTask[]=demoProjectTasks.map(task=>({...task,paused:task.state==="scheduled"?true:task.paused,createdAt:new Date(Date.now()-86400000).toISOString(),startedAt:["running","completed","errors"].includes(task.state)?new Date(Date.now()-86400000+3600000).toISOString():undefined}));
const modes:Mode[]=["evaluating","pending","running","completed","errors","paused","stopped","scheduled","archived"];
const labels:Record<Mode,string>={all:"任务中心",evaluating:"待启动",pending:"待确认",running:"进行中",completed:"已完成",errors:"异常任务",paused:"已暂停",stopped:"已停止",scheduled:"定时任务",archived:"已归档"};
const subtitles:Record<Mode,string>={all:"统一查看 AI 发起的任务、处理待确认事项，并追踪执行结果。",evaluating:"统一查看尚未启动的任务：评估中、评估通过待确认或需要处理。",pending:"只显示需要人工决定或补充信息的事项，避免误执行。",running:"按当前执行阶段查看任务进度与预计完成时间。",completed:"查看执行结果、报告和同步记录；完成任务保持只读。",errors:"集中查看失败原因、权限问题及恢复建议。",paused:"所属项目已暂停，恢复项目后继续原任务。",stopped:"所属项目已停止，保留未完成任务及历史记录。",scheduled:"按设定时间自动运行；统一管理频率、授权范围与执行结果。",archived:"存放已完成的历史任务，支持恢复和有条件地清理无引用记录。"};
const key="shuomi-task-center-clean-v1";
const scopedKey=(organizationId:string,memberId:string)=>key+":"+organizationId+":"+memberId;
/** Historical six-scenario fixtures had a creation timestamp but no execution start.
 * Their simulated execution starts at that existing fixture timestamp; user-authored
 * pending tasks are not assigned an invented start time.
 */
const normalizeDemoStart=(tasks:ShowcaseTask[]):ShowcaseTask[]=>tasks.map(task=>!task.startedAt&&task.id.startsWith("suite-review-task-")&&task.createdAt&&["running","completed","errors"].includes(task.state)?{...task,startedAt:task.createdAt}:task);
const mainScope=(organizationId:string,memberId:string)=>organizationId==="SM-ENT-000001"&&memberId==="admin";
function stateLabel(t:ShowcaseTask){return t.state==="revision"?"待确认":t.state==="errors"?"异常":t.state==="scheduled"?"定时任务":labels[t.state]}
/** The source POD review records own the approval status; project and task screens only read it. */
function withPodSourceStatus(list:ShowcaseTask[],org:string,member:string):ShowcaseTask[]{
 if(!isShowcasePODScope(org,member))return list;
 const current=readPodPrintLineage(org,member);
 const reviews=showcasePODReviewPrints.map(print=>current.reviews.find(r=>r.printId===print.printId&&r.version===print.version)).filter((r):r is NonNullable<typeof r>=>Boolean(r));
 const task=list.find(t=>t.id==="demo-task-pod-approval");
 if(!task)return list;
 const nextPrint=showcasePODReviewPrints.find(print=>!current.reviews.some(r=>r.printId===print.printId&&r.version===print.version&&r.status!=="待审核"))??showcasePODReviewPrints[0];
 const approved=reviews.filter(r=>r.status==="审核通过").length;
 const rejected=reviews.filter(r=>r.status==="驳回"||r.status==="退回重做").length;
 const total=showcasePODReviewPrints.length;
 const state:ShowcaseTask["state"]=rejected?"revision":reviews.length===total&&approved===total?"completed":"pending";
 const summary="印花审核 "+approved+"/"+total+" 张通过"+(rejected?"，"+rejected+" 张退回或驳回":"")+
 "；以 POD 素材管理工具的逐图审核记录为准";
 const validBindings=current.bindings.filter(binding=>current.reviews.some(review=>review.printId===binding.printId&&review.version===binding.printVersion&&review.status==="审核通过"));
 const associatedSkus=new Set(validBindings.map(binding=>binding.productId+"@"+binding.variantId));
 const batch=readDemoCollectionBatches(org,member).find(item=>item.id===SHOWCASE_SDS_POD_BATCH_ID);
 const expected=new Set((batch?.products??[]).flatMap(product=>(product.variantDetails??[]).map(variant=>product.id+"@"+variant.sku)));
 const matched=[...associatedSkus].filter(id=>expected.has(id)).length;
 const totalSkus=expected.size;
 return list.map(t=>{
  if(t.id===task.id)return {...t,state,progress:Math.round(approved/total*100),time:"来源：POD印花审核记录",result:summary,description:summary,businessPath:"/workbench/tools/mine?tool=pod&tab=review&printId="+encodeURIComponent(nextPrint.printId)+"&version="+nextPrint.version,businessLabel:"POD素材管理工具 · 印花审核"};
  if(t.id==="demo-task-pod-sku-bind")return {...t,state:totalSkus>0&&matched===totalSkus?"completed" as const:matched>0?"running" as const:"pending" as const,progress:totalSkus?Math.round(matched/totalSkus*100):0,time:"来源：SKU印花绑定记录",description:"SKU关联 "+matched+"/"+totalSkus+"。仅代表已通过审核的印花完成绑定，不代表产品图或刊登通过。",result:"来源于POD绑定表；已关联有效SKU："+matched+"/"+totalSkus,businessPath:"/workbench/tools/mine?tool=pod&tab=review",businessLabel:"POD素材管理工具 · SKU印花关联"};
  return t;
 });
}
/** Real selection records, excluding seeded walkthrough fixtures, own the "added to batch" task. */
function withSelectedSourceStatus(list:ShowcaseTask[],org:string,member:string):ShowcaseTask[]{
 const task=list.find(t=>t.id==="demo-task-selected-collect");
 if(!task||org!=="SM-ENT-000001"||member!=="admin")return list;
 const selected=readDemoCollectionBatches(org,member).filter(batch=>batch.id!=="SIM-SHUOMI-APPAREL-20261128"&&batch.products.some(product=>product.source==="硕米优选"));
 const products=selected.reduce((sum,batch)=>sum+batch.products.filter(product=>product.source==="硕米优选").length,0);
 return list.map(t=>t.id===task.id?{...t,state:products?"completed" as const:"pending" as const,progress:products?100:0,description:products?"已从硕米优选实际加入 "+products+" 款商品到 "+selected.length+" 个当前账号批次（演示数据）。":"请从硕米优选选择SKU并加入当前账号采集批次；预置样例不计入已执行。",result:products?selected.map(batch=>batch.name+"（"+batch.id+"）").join("；"):undefined,time:products?"来自我的数据采集批次":"等待商品选择"}:t);
}
function applySourceStatus(list:ShowcaseTask[],org:string,member:string,observedTasks?:readonly ShowcaseUploadTask[]):ShowcaseTask[]{
 const projected=withBusinessSourceState(withSelectedSourceStatus(withPodSourceStatus(list,org,member),org,member),org,member,observedTasks);
 const previous=new Map(list.map(t=>[t.id,t]));return projected.map(row=>{const prior=previous.get(row.id);return prior?preserveEvaluationGate(prior,row):row});
}
export function readShowcaseTaskCenterTasks(organizationId="SM-ENT-000001",memberId="admin",observedTasks?:readonly ShowcaseUploadTask[]):ShowcaseTask[]{
 ensureCleanProjectTaskWorkspace(organizationId,memberId);
 ensureRebuiltDemoSuite(organizationId,memberId);
 const fresh=sessionStorage.getItem(rebuiltSuiteKey(organizationId,memberId))==="done";
  const scopedBase=mainScope(organizationId,memberId)&&!fresh?base:[];
 try{
  const raw=sessionStorage.getItem(scopedKey(organizationId,memberId))??(mainScope(organizationId,memberId)?sessionStorage.getItem(key):null);
  if(raw){const x:unknown=JSON.parse(raw);if(Array.isArray(x)){const list=x.filter((t):t is ShowcaseTask=>Boolean(t&&typeof t.id==="string"&&typeof t.name==="string"&&["pending","running","completed","errors","scheduled","revision"].includes(t.state)));if(fresh){const projected=applySourceStatus(normalizeDemoStart(list),organizationId,memberId,observedTasks);const byId=new Map(projected.filter(t=>t.id.startsWith("wb13-task-")).map(t=>[t.id,t]));const persisted=list.map(t=>byId.get(t.id)??t);if(JSON.stringify(persisted)!==JSON.stringify(list))sessionStorage.setItem(scopedKey(organizationId,memberId),JSON.stringify(persisted));return projected;}const custom=list.filter(t=>!t.id.startsWith("demo-task-"));const prior=new Map(list.filter(t=>t.id.startsWith("demo-task-")).map(t=>[t.id,t]));return applySourceStatus([...custom,...scopedBase.map(t=>{const old=prior.get(t.id);return old?{...t,state:old.state,progress:old.progress,history:old.history,conversation:old.conversation,result:old.result,time:old.time,paused:old.paused,chatSource:old.chatSource,selectedProducts:old.selectedProducts,localArtifact:old.localArtifact,executionSteps:old.executionSteps??t.executionSteps}:t})],organizationId,memberId,observedTasks)}}}catch{}return applySourceStatus(scopedBase,organizationId,memberId,observedTasks)}
export function saveShowcaseTaskCenterTasks(organizationId:string,memberId:string,tasks:ShowcaseTask[]){
 sessionStorage.setItem(scopedKey(organizationId,memberId),JSON.stringify(tasks));
 syncProjectCompletionFromTasks(organizationId,memberId,tasks);
 window.dispatchEvent(new CustomEvent("shuomi-project-tasks-changed",{detail:{organizationId,memberId}}));
}
/** Persist the actual local outcome on the same task; do not finish unrelated planned stages. */
function applyLocalArtifact(t:ShowcaseTask,artifact:LocalTaskArtifact,now=new Date().toISOString()):ShowcaseTask{
 const verified=verifiedLocalTaskArtifact({...t,localArtifact:artifact});
 const outcome=localTaskArtifactSummary(artifact);
 const failed=artifact.items.some(item=>item.status==="blocked");
 const canApply=canApplyLocalArtifactToStep(t);
 const active=canApply?t.executionSteps?.findIndex(step=>step.state!=="completed"):-1;
 const executionSteps=t.executionSteps?.map((step,index)=>index!==active?step:{
  ...step,state:verified?"completed" as const:failed?"errors" as const:"pending" as const,
  ...(verified?{completedAt:now}:{}),result:outcome,
  logs:[...(step.logs??[]),{at:now,event:verified?"已核验原商品本地成果":"当前仅记录已核验的原商品成果；剩余项目待处理"}],
 });
 const finished=Boolean(verified)&&canApply&&(!executionSteps||executionSteps.every(step=>step.state==="completed"));
 return {...t,localArtifact:artifact,executionSteps,state:finished?"completed":failed?"errors":verified?"revision":"pending",
  progress:finished?100:undefined,result:outcome,time:"刚刚",history:[...(t.history??[]),{time:now,event:finished?"保存原商品本地成果（未调用外部服务）":"原任务仍需完成余项；已验证结果保持不变"}]};
}
function info(t:ShowcaseTask){switch(t.state){case "pending":return ["等待确认后继续任务","核对任务要求后确认，或退回修改","涉及业务修改、费用或重新执行时须先确认并校验权限。"];case "running":return ["任务正在推进，执行结果尚未生成","继续查看后续执行记录与诊断报告","本页为演示摘要，不代表真实实时进度。"];case "completed":return ["本次任务已完成","可核对结果摘要及执行记录","详细结果需正式后台提供；此页保持只读。"];case "errors":return ["同步被授权问题阻断","修复平台授权并核验凭证后再重试","授权恢复前不可无条件重新执行。"];case "scheduled":return [t.paused?"计划已暂停，配置仍保留":"已配置周期计划","查看频率与后续执行规则","实际运行必须遵守授权范围。"];default:return ["任务已退回待修改","补充要求后重新提交确认","当前仅为演示状态。"]}}
type ShowcaseTaskCenterProps={pathname:string;navigate:(href:string)=>void;tabNavigation?:ReactNode;organizationId?:string;memberId?:string};
export function ShowcaseTaskCenter(props:ShowcaseTaskCenterProps){
 const organizationId=props.organizationId??"SM-ENT-000001",memberId=props.memberId??"admin";
 return <ListingRepositoryReadBoundary organizationId={organizationId} memberId={memberId}>{observedTasks=><ShowcaseTaskCenterContent key={JSON.stringify([organizationId,memberId])} {...props} observedTasks={observedTasks}/>}</ListingRepositoryReadBoundary>;
}
function ShowcaseTaskCenterContent({pathname,navigate,tabNavigation,organizationId="SM-ENT-000001",memberId="admin",observedTasks}:ShowcaseTaskCenterProps&{observedTasks?:readonly ShowcaseUploadTask[]}){
 const segment=pathname.split("/").pop() as Mode;const mode:Mode=modes.includes(segment)?segment:"all";
 const [tasks,setTasks]=useState<ShowcaseTask[]>(()=>readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks)),[page,setPage]=useState(1),[input,setInput]=useState(""),[query,setQuery]=useState(""),[scheduleFilter,setScheduleFilter]=useState("全部"),[filter,setFilter]=useState("全部"),[selected,setSelected]=useState<string|null>(null),[dialog,setDialog]=useState<"detail"|"review"|"ai"|"create"|"new"|"edit-plan"|"records"|null>(null),[notice,setNotice]=useState(""),[draft,setDraft]=useState({name:"",scope:"通用业务",frequency:"每天",time:"08:30"}),[note,setNote]=useState(""),[suggestion,setSuggestion]=useState(""),[messages,setMessages]=useState<{role:"user"|"assistant";text:string}[]>([]),[resolved,setResolved]=useState(false);
 const [resourceInspect,setResourceInspect]=useState<ProjectResourceSnapshot|null>(null);
 const [evaluationPicker,setEvaluationPicker]=useState<EvaluationNeed|"store"|null>(null);
 const [,setProjectRevision]=useState(0);
 useEffect(()=>{const refresh=()=>setProjectRevision(n=>n+1);window.addEventListener("shuomi-projects-changed",refresh);return()=>window.removeEventListener("shuomi-projects-changed",refresh)},[organizationId,memberId]);
 useEffect(()=>{try{saveShowcaseTaskCenterTasks(organizationId,memberId,tasks)}catch{}},[tasks,organizationId,memberId]);
 useEffect(()=>{const refresh=()=>setTasks(readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks));if(observedTasks!==undefined)refresh();window.addEventListener("shuomi:pod:print-lineage:change",refresh);window.addEventListener("shuomi:demo-batches-updated",refresh);businessSourceEvents.forEach(event=>window.addEventListener(event,refresh));return()=>{window.removeEventListener("shuomi:pod:print-lineage:change",refresh);window.removeEventListener("shuomi:demo-batches-updated",refresh);businessSourceEvents.forEach(event=>window.removeEventListener(event,refresh))}},[organizationId,memberId,observedTasks]);
 useEffect(()=>{setPage(1);setInput("");setQuery("");setFilter("全部");setScheduleFilter("全部");setDialog(null);setNotice("")},[mode]);
 useEffect(()=>{if(!dialog)return;const close=(e:KeyboardEvent)=>{if(e.key==="Escape"){if(evaluationPicker){setEvaluationPicker(null);return;}setDialog(dialog==="records"?"detail":null)}};document.addEventListener("keydown",close);return()=>document.removeEventListener("keydown",close)},[dialog,evaluationPicker]);
 useEffect(()=>{if(!dialog)setEvaluationPicker(null)},[dialog]);
 const task=tasks.find(t=>t.id===selected);
 const parentProject=task?.projectId?readPreviewProjects(organizationId,memberId).find(p=>p.id===task.projectId):undefined;
 const sourceStoreIds=task?[...new Set([task.sourceStoreId,...(task.executionSteps??[]).map(step=>step.sourceStoreId)].filter((id):id is string=>Boolean(id)))]:[];
 const parentStoreIds=parentProject?(parentProject.links??[]).filter(l=>l.kind==="store").map(l=>l.id):undefined;
 const allowedTaskStoreIds=sourceStoreIds.length?sourceStoreIds.filter(id=>!parentStoreIds||parentStoreIds.includes(id)):parentStoreIds;
 const projectActionBlocked=(t:ShowcaseTask)=>{
  if(!t.projectId)return "";
  const project=readPreviewProjects(organizationId,memberId).find(row=>row.id===t.projectId);
  if(!project)return "所属项目不存在，不能执行关联业务";
  if(project.status==="已归档")return "项目已归档，请先恢复项目";
  if(project.lifecycle==="paused")return "项目已暂停，请先在项目中心恢复执行";
  if(project.lifecycle==="stopped")return "项目已停止，请在项目中心管理该项目，当前任务不可执行";
  if(project.started===false)return "所属项目尚未启动，请先在项目中心确认执行方案";
  if(project.evaluationRequired||isProjectEvaluating(project,projectEvaluationIssues(project,tasks.filter(row=>row.projectId===project.id),readChatResourceCatalog(organizationId,memberId,[],observedTasks),readDemoStoreBindings(organizationId).filter(store=>memberId==="admin"||store.ownerMemberId===memberId),readBusinessSourceRecords(organizationId,memberId,observedTasks))))return "所属项目仍在评估中，请先在项目详情完成评估";
  if(project.evaluationAwaitingConfirmation)return "所属项目评估通过，需先在项目详情确认恢复执行";
  return "";
 };
 const blockedByEarlierStep=(t:ShowcaseTask)=>{
  if(!t.projectId)return false;
  return projectSequentialProgress(tasks.filter(row=>row.projectId===t.projectId)).blockedIds.has(t.id);
 };
 const evaluationResources=readChatResourceCatalog(organizationId,memberId,[],observedTasks),evaluationStores=readDemoStoreBindings(organizationId).filter(store=>memberId==="admin"||store.ownerMemberId===memberId),evaluationSources=readBusinessSourceRecords(organizationId,memberId,observedTasks);
 const issuesFor=(t:ShowcaseTask)=>taskEvaluationIssues(t,evaluationResources,evaluationStores,evaluationSources);
 const evaluating=(t:ShowcaseTask)=>isTaskEvaluating(t,issuesFor(t));

 // Resource/store/source changes are persisted in the existing record. A later
 // successful lookup records a new assessment, but cannot silently resume execution.
 useEffect(()=>{const refresh=()=>setTasks(old=>{const resources=readChatResourceCatalog(organizationId,memberId,[],observedTasks),stores=readDemoStoreBindings(organizationId).filter(store=>memberId==="admin"||store.ownerMemberId===memberId),sources=readBusinessSourceRecords(organizationId,memberId,observedTasks);const next=old.map(t=>{if(t.archivedAt||t.state==="completed")return t;const issues=taskEvaluationIssues(t,resources,stores,sources);const next=settleAutomaticEvaluation(markEvaluationRequired(t,issues),issues);const first=next.evaluationHistory?.length===1&&next.evaluationHistory[0].trigger==="automatic";
  return first&&next.evaluationAwaitingConfirmation&&!issues.length&&Boolean(localOutcomeKind(t))&&!t.storeIds?.length&&!t.sourceKind&&!t.businessPath&&!taskExecutionSteps(t).some(step=>step.sourceRequired||step.sourceKind||step.sourceId)?{...next,evaluationAwaitingConfirmation:false}:next});return next.some((t,i)=>t!==old[i])?next:old;});refresh();const events=["focus","storage","shuomi-skills-changed","shuomi-knowledge-changed","shuomi-reports-changed","shuomi:demo-batches-updated",...businessSourceEvents];events.forEach(event=>window.addEventListener(event,refresh));return()=>events.forEach(event=>window.removeEventListener(event,refresh));},[organizationId,memberId,observedTasks]);
 const params=typeof window==="undefined"?new URLSearchParams():new URLSearchParams(window.location.hash.split("?").slice(1).join("?"));
 const projectIdFilter=params.get("projectId")||"";
 const taskIdFilter=params.get("taskId")||"";
 useEffect(()=>{if(!taskIdFilter)return;const target=readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks).find(t=>t.id===taskIdFilter);if(!target)return;if(evaluating(target)||target.evaluationAwaitingConfirmation){setSelected(target.id);setDialog("detail");return;}const wantsAction=params.get("action")==="confirm";const pendingStep=activeTaskStep(taskExecutionSteps(target));const route=pendingStep?resolveTaskStepOperation(target,pendingStep.id,readBusinessSourceRecords(organizationId,memberId,observedTasks)):resolveProjectOperation(target,readBusinessSourceRecords(organizationId,memberId,observedTasks));if(wantsAction&&(projectActionBlocked(target)||blockedByEarlierStep(target))){setSelected(target.id);setDialog("detail");setNotice(projectActionBlocked(target)||"此项目须按任务顺序执行，请先完成前一个任务");return;}setSelected(target.id);setMessages(target.conversation??[]);setResolved(false);if(wantsAction&&["pending","revision","errors"].includes(target.state)&&route.mode==="business"&&route.path){setDialog(null);navigate(route.path+(route.path.includes("?")?"&":"?")+"preview=1");return;}setDialog(wantsAction&&["pending","revision","errors"].includes(target.state)&&route.mode==="inline"&&!target.businessPath&&!target.sourceKind?"review":"detail");if(wantsAction&&route.reason)setNotice(route.reason)},[taskIdFilter,organizationId,memberId]);
 // Read the current organization-scoped project names. Task data only keeps
 // the project ID, so filters must resolve the actual project rather than
 // searching an unrelated display scope.
 const projectNames=new Map(readPreviewProjects(organizationId,memberId).map(project=>[project.id,project.name]));
 const relatedProjectName=(t:ShowcaseTask)=>!t.projectId?"无关联":projectNames.get(t.projectId)||"原项目记录不可用";
 const currentProjects=new Map(readPreviewProjects(organizationId,memberId).map(p=>[p.id,p]));
 const projectStarted=new Map([...currentProjects].map(([id,p])=>[id,Boolean(p.started)]));
 const lifecycle=(t:ShowcaseTask)=>inheritedTaskLifecycle(t,t.projectId?currentProjects.get(t.projectId):undefined);
 const beforeStart=(t:ShowcaseTask)=>isPreStartTask(t,t.projectId?projectStarted.get(t.projectId)??false:false)&&
  (!localOutcomeKind(t)||evaluating(t)||t.evaluationAwaitingConfirmation||Boolean(projectActionBlocked(t)));
 const displayState=(t:ShowcaseTask)=>t.archivedAt?"已归档":t.state==="completed"?"已完成":lifecycle(t)==="paused"?"已暂停":lifecycle(t)==="stopped"?"已停止":beforeStart(t)?"待启动":blockedByEarlierStep(t)?"未开始":evaluating(t)||t.evaluationAwaitingConfirmation?"待确认":stateLabel(t);
 const visible=tasks.filter(t=>(!projectIdFilter||t.projectId===projectIdFilter)&&(mode==="archived"?Boolean(t.archivedAt):!t.archivedAt)&&(mode==="all"||mode==="archived"||(mode==="paused"||mode==="stopped"?lifecycle(t)===mode:!lifecycle(t)&&(mode==="evaluating"?beforeStart(t):mode==="scheduled"?t.state==="scheduled":!beforeStart(t)&&!blockedByEarlierStep(t)&&(mode==="pending"?!projectActionBlocked(t)&&(t.evaluationAwaitingConfirmation||t.state==="pending"||t.state==="revision"):t.state===mode))))&&(mode!=="all"||filter==="全部"||displayState(t)===filter)&&(mode!=="scheduled"||scheduleFilter==="全部"||(scheduleFilter==="已暂停"?t.paused:!t.paused))&&[t.name,t.description,t.scope,relatedProjectName(t)].join(" ").toLowerCase().includes(query.toLowerCase()));
 function saveConversation(t:ShowcaseTask,thread:{role:"user"|"assistant";text:string}[]){setTasks(old=>old.map(x=>x.id===t.id?{...x,conversation:thread}:x))}
  const readBatches=()=>readDemoCollectionBatches(organizationId,memberId);
 const inheritedLocalArtifact=(t:ShowcaseTask,rows:ShowcaseTask[])=>{
  if(!t.previousOutputTaskId)return;
  const evidence=projectStepInput(t,rows);
  return evidence&&"items" in evidence?evidence:undefined;
 };
 const artifactProducts=(evidence?:LocalTaskArtifact)=>evidence?.items.map(({batchId,productId})=>({batchId,productId}));
 const preflight=(t:ShowcaseTask)=>inspectExecutionRequest(t,readChatResourceCatalog(organizationId,memberId,[],observedTasks),readDemoStoreBindings(organizationId).filter(store=>memberId==="admin"||store.ownerMemberId===memberId),{executorAvailable:Boolean(localOutcomeKind(t))});
 function chooseLocalInput(t:ShowcaseTask,ref:LocalProductRef,checked:boolean){
  const rows=readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks);
  const current=rows.find(item=>item.id===t.id);
  if(!current||current.archivedAt||current.state==="completed"||current.previousOutputTaskId||projectActionBlocked(current)||current.projectId&&projectSequentialProgress(rows.filter(row=>row.projectId===current.projectId)).blockedIds.has(current.id)||current.localArtifact?.items.some(item=>item.status==="ready"))return;
  if(checked&&!localProductOptions(current,readBatches()).some(item=>localProductKey(item)===localProductKey(ref)))return;
  const selected=new Map(current.selectedProducts?.map(item=>[localProductKey(item),item]));
  if(checked)selected.set(localProductKey(ref),{batchId:ref.batchId,productId:ref.productId});else selected.delete(localProductKey(ref));
  setTasks(old=>old.map(row=>row.id===current.id?{...row,selectedProducts:[...selected.values()],localArtifact:undefined,result:undefined}:row));
 }
 function adoptLocalResult(t:ShowcaseTask,expected:LocalProductOutcome){
  const rows=readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks);
  const current=rows.find(row=>row.id===t.id);
  if(!current||current.archivedAt||current.state==="completed"||projectActionBlocked(current)||current.projectId&&projectSequentialProgress(rows.filter(row=>row.projectId===current.projectId)).blockedIds.has(current.id)||current.evaluationAwaitingConfirmation||evaluating(current))return;
  const check=preflight(current);
  const artifact=check.allowed?adoptLocalTitle(current,expected,readBatches(),new Date().toISOString(),inheritedLocalArtifact(current,rows)):undefined;
  if(!artifact){setNotice("原商品或执行条件已变化，请核对后重新准备原建议。");return;}
  if(artifact===current.localArtifact)return;
  const result=applyLocalArtifact({...current,executionCheck:check},artifact);
  setTasks(old=>old.map(row=>row.id===current.id?result:row));
  setNotice(result.state==="completed"?"本地标题已采用，成果留在原任务。":"本地标题采用记录已保存，其余项目仍待处理。");
 }
 function taskOriginButton(t:ShowcaseTask){
  if(!showcaseChatSourcePath(t.chatSource,organizationId,memberId))return null;
  return <button type="button" onClick={()=>{const source=showcaseChatSourcePath(t.chatSource,organizationId,memberId);if(source){setDialog(null);navigate(source.slice(1));}}}>返回原会话消息</button>;
 }
 function renderLocalOutcome(t:ShowcaseTask){
  const blocked=projectActionBlocked(t)||(blockedByEarlierStep(t)?"请先完成上一个项目任务。":"")||
   (evaluating(t)||t.evaluationAwaitingConfirmation?"请先处理执行条件。":"");
  return <TaskLocalOutcomePanel task={t} batches={readBatches()} inheritedProducts={artifactProducts(inheritedLocalArtifact(t,tasks))} blocked={blocked}
   onSelect={(ref,checked)=>chooseLocalInput(t,ref,checked)} onExecute={()=>requestExecution(t)}
   onAdopt={item=>adoptLocalResult(t,item)}/>;
 }
 function requestExecution(t:ShowcaseTask){
  const rows=readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks);
  const current=rows.find(row=>row.id===t.id);
  if(!current||current.archivedAt||current.state==="completed")return;
  const lifecycle=projectActionBlocked(current);
  if(lifecycle||blockedByEarlierStep(current)){open(current,"detail");setNotice(lifecycle||"请先完成上一项项目任务");return;}
  if(current.evaluationAwaitingConfirmation){open(current,"detail");return;}
  const issues=taskEvaluationIssues(current,readChatResourceCatalog(organizationId,memberId,[],observedTasks),readDemoStoreBindings(organizationId).filter(store=>memberId==="admin"||store.ownerMemberId===memberId),readBusinessSourceRecords(organizationId,memberId,observedTasks));
  if(isTaskEvaluating(current,issues)){setTasks(old=>old.map(row=>row.id===current.id?{...row,...evaluationRevision(row,issues,"condition-change")}:row));open(current,"detail");setNotice("请先完成评估并确认执行方案");return;}
  const check=preflight(current);
  const steps=taskExecutionSteps(current);
  if(check.mode==="business"||Boolean(activeTaskStep(steps)?.sourceRequired||activeTaskStep(steps)?.sourceKind||activeTaskStep(steps)?.sourceId)){
   setDialog("detail");setNotice("请前往对应业务模块处理，任务状态将随业务记录更新。");return;
  }
  if(!check.allowed){setTasks(old=>old.map(row=>row.id===current.id?{...row,executionCheck:check}:row));setDialog("detail");setNotice(localOutcomeKind(current)?"请核对店铺及关联资源后再执行":"此任务没有可核对的本地执行方式，尚未生成成果。");return;}
  const inherited=inheritedLocalArtifact(current,rows);
  if(current.previousOutputTaskId&&!inherited){setNotice("前序商品成果暂不可用，不能跳步。");setDialog("detail");return;}
  const saved=verifiedLocalTaskArtifact(current);
  if(saved){
   if(!canAdvanceSavedLocalArtifact(current)){setNotice("原成果已保存；未绑定本地核验契约的步骤仍须提供对应业务证据。");return;}
   const result=applyLocalArtifact({...current,executionCheck:check},saved);
   setTasks(old=>old.map(row=>row.id===current.id?result:row));
   setDialog("detail");setNotice(result.state==="completed"?"本地核验步骤已完成，原成果未改变。":"已核验当前本地步骤，请继续核对下一步。");return;
  }
  const selectedProducts=current.previousOutputTaskId?artifactProducts(inherited):current.selectedProducts;
  const artifact=buildLocalTaskArtifact({...current,selectedProducts},readBatches(),inherited);
  if(!artifact){setNotice(current.previousOutputTaskId?"前序商品成果暂不可用，不能跳步。":"请在原任务中明确选择本次商品。");setDialog("detail");return;}
  if(JSON.stringify(artifact)===JSON.stringify(current.localArtifact)){setNotice("原资料没有变化；之前的结果仍在。");return;}
  const startedAt=current.startedAt??new Date().toISOString();
  const result=applyLocalArtifact({...current,selectedProducts,startedAt,executionCheck:check,conversation:messages},artifact);
  setTasks(old=>old.map(row=>row.id===current.id?result:row));
  setDialog("detail");setNotice(result.state==="completed"?"本地成果已保存，可从原任务查看。":"请处理缺失资料或待采用建议；已保留本地结果。");
 }
 function runPlan(t:ShowcaseTask){
  const rows=readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks);
  const plan=rows.find(row=>row.id===t.id);
  if(!plan||plan.state!=="scheduled"||plan.paused||evaluating(plan)||plan.evaluationAwaitingConfirmation||projectActionBlocked(plan)||blockedByEarlierStep(plan)){
   setNotice("执行条件尚未通过，不允许启动定时任务");return;
  }
  const check=preflight(plan);
  const id=crypto.randomUUID();
  const execution:ShowcaseTask={...plan,id,createdAt:new Date().toISOString(),startedAt:new Date().toISOString(),
   state:"running",executionSteps:undefined,localArtifact:undefined,result:undefined,history:undefined,
   name:plan.name+" · 本次执行",planId:plan.id,projectId:undefined,chatSource:plan.chatSource,time:"刚刚"};
  const artifact=check.allowed?buildLocalTaskArtifact(execution,readBatches()):undefined;
  if(!artifact){setNotice("此定时计划没有可读取的本地商品成果条件，未记作执行成功。");return;}
  setTasks(old=>[applyLocalArtifact({...execution,executionCheck:check},artifact),...old]);
  setDialog(null);setNotice("已记录本次本地执行结果；没有启动真实后台调度。");
 }
 const totalPages=Math.max(1,Math.ceil(visible.length/10));
 const currentPage=Math.min(page,totalPages);
 const rows=visible.slice((currentPage-1)*10,currentPage*10);
 function open(t:ShowcaseTask,kind:"detail"|"review"|"ai"="detail"){setSelected(t.id);setDialog(evaluating(t)||t.evaluationAwaitingConfirmation||blockedByEarlierStep(t)?"detail":kind);setNote("");setSuggestion("");setMessages(t.conversation??[]);setResolved(false)}
 const formatStart=(value?:string,state?:ShowcaseTask["state"])=>{if(!value)return state==="pending"||state==="revision"||state==="scheduled"?"未开始":"历史未记录";const date=new Date(value);return Number.isNaN(date.getTime())?"—":date.toLocaleString("zh-CN",{year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false}).replace(/\//g,"-")};
 const taskStoreScope=(task:ShowcaseTask)=>{const ids=new Set(task.storeIds??[]);const names=readDemoStoreBindings(organizationId).filter(store=>ids.has(store.id)).map(store=>store.name);return names.length?names[0]+(names.length>1?` 等${names.length}家`:""):"无关联"};
 const taskDeletionReason=(item:ShowcaseTask)=>{
  if(!item.archivedAt)return "必须先归档才能删除";
  if(item.projectId)return "任务仍属于项目，必须保留任务历史和执行进度";
  if(item.sourceKind||item.sourceId||item.businessPath||item.chatSource||item.localArtifact||item.selectedProducts?.length)return "任务关联原业务记录、对话或已选商品，不能删除追溯信息";
  if(item.planId||tasks.some(row=>row.planId===item.id))return "任务存在定时计划或执行记录关联";
  if(item.resourceIds?.length||item.resourceRefs?.length)return "任务仍关联知识、技能或报告，需要保留引用历史";
  return "";
 };
 const archiveTask=(item:ShowcaseTask)=>{
  if(item.state!=="completed"||item.archivedAt){setNotice("只有未归档的已完成任务才能归档");return;}
  setTasks(old=>old.map(row=>row.id===item.id?{...row,archivedAt:Date.now()}:row));
  setNotice("任务已归档，执行结果和项目关联保持不变");
 };
 const restoreTask=(item:ShowcaseTask)=>{
  if(!item.archivedAt)return;
  setTasks(old=>old.map(row=>row.id===item.id?{...row,archivedAt:undefined}:row));
  setNotice("任务已恢复到已完成列表");
 };
 const deleteArchivedTask=(item:ShowcaseTask)=>{
  const reason=taskDeletionReason(item);
  if(reason){setNotice("无法删除："+reason);return;}
  if(typeof window!=="undefined"&&!window.confirm("确定永久删除这条无业务依赖的归档任务？此操作无法撤销。"))return;
  setTasks(old=>old.filter(row=>row.id!==item.id));
  setDialog(null);setNotice("无引用的归档任务已删除");
 };
 function update(t:ShowcaseTask,change:Partial<ShowcaseTask>,message:string){if((evaluating(t)||t.evaluationAwaitingConfirmation||projectActionBlocked(t))&&("state"in change||"progress"in change||change.paused===false)){open(t,"detail");setNotice("执行条件尚未确认，不能改变执行状态。");return;}if(blockedByEarlierStep(t)){setDialog(null);setNotice("请先完成项目的上一项任务，当前步骤暂不能执行。");return;}if(t.sourceKind&&("state"in change||"progress"in change)){setDialog(null);setNotice("此任务的业务状态由原业务模块管理，请前往原始记录处理；项目不能手动覆盖。");return;}setTasks(old=>old.map(x=>x.id===t.id?{...x,...change,startedAt:x.startedAt??(change.state==="running"||change.state==="completed"?new Date().toISOString():undefined),history:[...(x.history??[]),{time:new Date().toLocaleString("zh-CN"),event:message}]}:x));setDialog(null);setNotice(message+"（仅演示）")}
 function openPlanEditor(item:ShowcaseTask){const frequency=item.frequency??"每天 08:30";const match=frequency.match(/([01]\d|2[0-3]):[0-5]\d$/);setDraft({name:item.name,scope:item.scope,frequency:match?frequency.slice(0,match.index).trim()||"每天":frequency,time:match?.[0]||"08:30"});setSelected(item.id);setDialog("edit-plan");}
 function savePlanEdit(e:FormEvent){e.preventDefault();if(!task||task.state!=="scheduled"||!draft.name.trim()||!draft.time)return;update(task,{name:draft.name.trim(),frequency:draft.frequency+" "+draft.time,scope:draft.scope},"定时计划设置已更新");}
 function create(e:FormEvent){e.preventDefault();if(!draft.name.trim())return;setTasks(old=>[{id:crypto.randomUUID(),createdAt:new Date().toISOString(),name:draft.name.trim(),description:"新建演示周期计划",scope:draft.scope,state:"scheduled",frequency:draft.frequency+" "+draft.time,time:"待首次执行"},...old]);setDialog(null);setNotice("已添加演示计划，未启动真实任务。")}
 const go=(m:Mode)=>navigate("/workbench/ai/tasks"+(m==="all"?"":"/"+m)+"?preview=1"+(projectIdFilter?"&projectId="+encodeURIComponent(projectIdFilter):""));
 const safeBusinessRoute=(t:ShowcaseTask)=>{const step=activeTaskStep(taskExecutionSteps(t));return step?resolveTaskStepOperation(t,step.id,readBusinessSourceRecords(organizationId,memberId,observedTasks)):resolveProjectOperation(t,readBusinessSourceRecords(organizationId,memberId,observedTasks))};
 const navigateBusiness=(t:ShowcaseTask)=>{const route=safeBusinessRoute(t);if(route.mode!=="business"||!route.path){setNotice(route.reason||"该任务没有可用的原业务入口，请在当前任务中查看处理条件");open(t,"detail");return;}setDialog(null);navigate(route.path+(route.path.includes("?")?"&":"?")+"preview=1")};
 const handleStepAction=(t:ShowcaseTask,step:ExecutionStepRecord)=>{
  if(evaluating(t)||t.evaluationAwaitingConfirmation){open(t,"detail");return;}
  const lifecycleError=projectActionBlocked(t);if(lifecycleError){setNotice(lifecycleError);open(t,"detail");return;}
  if(blockedByEarlierStep(t)){setNotice("所属项目的前置任务尚未完成，已阻止跳步");open(t,"detail");return;}
  const route=resolveTaskStepOperation(t,step.id,readBusinessSourceRecords(organizationId,memberId,observedTasks));
  if(route.mode==="business"&&route.path){setDialog(null);navigate(route.path+(route.path.includes("?")?"&":"?")+"preview=1");return;}
  if(route.mode==="blocked"||step.sourceKind||step.sourceId||t.businessPath){setNotice(route.reason||"缺少可核验业务关联，不能跳往旧页面");open(t,"detail");return;}
  open(t,localOutcomeKind(t)?"detail":"review");
 };
 const handleTaskAction=(t:ShowcaseTask)=>{
  if(evaluating(t)||t.evaluationAwaitingConfirmation){open(t,"detail");return;}
  const active=activeTaskStep(taskExecutionSteps(t));
  if(!active){open(t,"detail");return;}
  handleStepAction(t,active);
 };
 const progressText=(t:ShowcaseTask)=>{if(lifecycle(t)==="paused")return "所属项目已暂停";if(lifecycle(t)==="stopped")return "所属项目已停止";if(evaluating(t))return "检查执行条件";if(blockedByEarlierStep(t))return "等待上一项任务完成";if(t.evaluationAwaitingConfirmation)return "等待确认评估方案";if(t.state==="scheduled")return t.paused?"计划已暂停":"按计划等待执行";if(t.state==="completed")return t.result||"任务已完成";if(t.state==="revision")return t.description||"等待补充资料";const step=activeTaskStep(taskExecutionSteps(t));return step?.title&&step.title!==t.name?step.title:(t.state==="errors"?"等待处理异常":t.state==="pending"?"等待确认业务事项":"正在跟踪执行结果")};
 const sourceNames:Record<string,string>={listing:"商品刊登",order:"订单履约",goal:"经营目标",analysis:"经营分析",inventory:"库存管理",store:"店铺",podPrint:"印花审核"};
 const action=(t:ShowcaseTask)=>beforeStart(t)?"查看详情":t.state==="errors"?"去处理":t.state==="pending"||t.state==="revision"?"去确认":t.state==="scheduled"?"详情":"查看";
 function attachEvaluationResource(t:ShowcaseTask,need:EvaluationNeed,id:string,kind:string){
  const matches=readChatResourceCatalog(organizationId,memberId,[],observedTasks).filter(r=>r.id===id&&r.kind===kind&&evaluationNeedAccepts(need,r));
  if(matches.length!==1){setNotice("资源已不可用，请重新选择");return;}
  const r=matches[0];const frozen=freezeLinkedResourceSnapshots(organizationId,memberId,[{id:r.id,kind:r.kind,label:r.name,status:"演示可引用",version:r.version}]);
  if(frozen.missing.length){setNotice("指定版本不可用，请重新选择");return;}
  const fresh=readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks).find(row=>row.id===t.id);const next=fresh&&bindEvaluationResource(fresh,need,r,frozen.snapshots);if(!next){setNotice("当前任务已变化，无法补齐此资源。");return;}setTasks(old=>old.map(row=>row.id===t.id?next:row));setEvaluationPicker(null);
  setNotice("已关联所选资源及版本，请重新评估。");
 }
 function confirmRecheckedTask(t:ShowcaseTask){
  const lifecycle=projectActionBlocked(t);if(lifecycle||blockedByEarlierStep(t)){setNotice(lifecycle||"前序任务尚未完成");return;}
  const current=readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks).find(row=>row.id===t.id);if(!current)return;
  const issues=taskEvaluationIssues({...current,evaluationRequired:true},readChatResourceCatalog(organizationId,memberId,[],observedTasks),readDemoStoreBindings(organizationId).filter(store=>memberId==="admin"||store.ownerMemberId===memberId),readBusinessSourceRecords(organizationId,memberId,observedTasks));
  if(issues.length){setTasks(old=>old.map(row=>row.id===current.id?{...row,...evaluationRevision(row,issues,"condition-change")}:row));setNotice("执行条件再次发生变化，已返回评估中");return;}
  const confirmed=confirmEvaluation(current,issues);if(!confirmed){setNotice("评估记录已变更，请重新评估");return;}
  setTasks(old=>old.map(row=>row.id===current.id?{...row,...confirmed,startedAt:row.startedAt??new Date().toISOString()}:row));setDialog(null);setNotice("已确认任务方案，已进入待执行流程；不会自动操作平台。");
 }
 function reevaluate(t:ShowcaseTask){
  const checkedAt=new Date().toISOString();
  const issues=taskEvaluationIssues({...t,evaluationRequired:true},readChatResourceCatalog(organizationId,memberId,[],observedTasks),readDemoStoreBindings(organizationId).filter(store=>memberId==="admin"||store.ownerMemberId===memberId),readBusinessSourceRecords(organizationId,memberId,observedTasks));
  setTasks(old=>old.map(row=>row.id===t.id?{...row,...evaluationRevision(row,issues,"manual",checkedAt),history:[...(row.history??[]),{time:checkedAt,event:issues.length?"重新评估：仍有 "+issues.length+" 项阻断条件":"重新评估通过，等待确认"}]}:row));
  setNotice(issues.length?"重新评估完成，仍有 "+issues.length+" 项问题。":"评估通过，请确认执行方案。");
 }
 const title=mode==="all"?"任务中心":mode==="pending"?"待确认任务":mode==="running"?"进行中任务":mode==="completed"?"已完成任务":labels[mode];
 return <div data-task-center-preview={mode} className={`${styles.page} ${styles.tasksPreview} ${extra.root}`}>
 <header className={`${styles.header} ${extra.pageHeader}`}><div><div className={styles.breadcrumb}>AI工作台 / 任务中心</div><h1>任务中心</h1><p>{projectIdFilter?"当前仅显示所选项目关联的演示任务；不涉及真实平台操作。":"通过硕米Chat发起任务，在这里跟踪执行进度、处理确认事项并查看成果。"}</p></div>{!projectIdFilter&&<div className={extra.headerActions}><button className={styles.primary} onClick={()=>navigate("/workbench/ai/chat/new?preview=1&taskMode="+(mode==="scheduled"?"scheduled":"task"))}>＋ 新建任务</button></div>}</header>
 {tabNavigation}
 {mode==="all"&&<div className={extra.guide} aria-label="任务指南">
  <section className={extra.guideIntro}>
    <h2>让硕米帮你执行任务，而不只是回答问题</h2>
    <p>在硕米Chat描述工作需求，关联必要的店铺和资料，核对执行方案；随后在任务中心跟踪进度、处理确认事项、查看执行成果。</p>
  </section>
  <section className={extra.guideSection} aria-labelledby="task-guide-capabilities">
    <h2 id="task-guide-capabilities">任务中心能帮你做什么？</h2>
    <div className={extra.guideCapabilities}>
      {[
       {title:"自然语言发起",detail:"描述任务目标与要求，硕米协助梳理执行方案。",Icon:MessageSquare},
       {title:"跟踪任务执行",detail:"查看任务状态、执行进度及关联业务。",Icon:Workflow},
       {title:"确认与异常处理",detail:"人工确认关键事项，检查异常原因并决定是否重试。",Icon:ListChecks},
       {title:"定时与成果管理",detail:"管理周期计划，查看完成记录及关联报告。",Icon:FileCheck2}
      ].map(({title,detail,Icon})=><article key={title}><div className={extra.guideCapabilityTitle}><Icon size={20} aria-hidden="true"/><h3>{title}</h3></div><p>{detail}</p></article>)}
    </div>
  </section>
  <section className={extra.guideSection} aria-labelledby="task-guide-steps">
    <h2 id="task-guide-steps">任务如何执行</h2>
    <div className={extra.guideSteps}>{[
     ["01","描述需求","前往硕米Chat，说明具体目标与执行范围。"],
     ["02","规划与评估","AI 整理步骤、关联资源并检查执行条件。"],
     ["03","确认并执行","核对方案；必要的审批和确认由用户完成。"],
     ["04","跟踪并查看成果","在任务中心查看进度、处理异常和查看结果。"]
    ].map(([number,title,description])=><article key={number}><b>{number}</b><h3>{title}</h3><p>{description}</p></article>)}</div>
  </section>
 </div>}
 {mode==="scheduled"?<section className={extra.metrics}>{[["启用中",tasks.filter(t=>t.state==="scheduled"&&!t.paused).length],["已暂停",tasks.filter(t=>t.state==="scheduled"&&t.paused).length],["周期计划",tasks.filter(t=>t.state==="scheduled").length]].map(([a,b])=><div key={a}><span>{a}</span><strong>{b}<span className={extra.unit}>项</span></strong></div>)}</section>:null}
 {notice?<div role="status" className={extra.notice}>{notice}<button onClick={()=>setNotice("")} aria-label="关闭提示">×</button></div>:null}
 {mode!=="all"&&<>
 <form className={`${styles.taskSearch} ${extra.search}`} onSubmit={e=>{e.preventDefault();setPage(1);setQuery(input.trim())}}><div className={extra.searchInput}>{mode==="scheduled"?<select aria-label="计划状态" value={scheduleFilter} onChange={e=>{setPage(1);setScheduleFilter(e.target.value)}}>{["全部","已启用","已暂停"].map(x=><option key={x}>{x}</option>)}</select>:null}<input aria-label="搜索任务名称、店铺或项目" placeholder="搜索任务名称、店铺或项目" value={input} onChange={e=>setInput(e.target.value)}/></div><button type="button" className={styles.secondary} onClick={()=>{setInput("");setQuery("");setFilter("全部");setScheduleFilter("全部")}}>重置</button><button className={styles.primary} type="submit">确定</button></form>
 <section className={`${styles.taskTable} ${extra.table}`}><header><strong>{mode==="scheduled"?"执行计划":mode==="archived"?"归档任务":"任务列表"}</strong><span className={extra.listMeta}>共 <b>{visible.length}</b> 项{rows.length<visible.length?` · 当前展示 ${rows.length} 项`:""}<small>演示数据</small></span></header><div className={`${styles.taskColumns} ${extra.columns}`} data-task-columns={mode==="scheduled"?"scheduled":"standard"}><b>{mode==="scheduled"?"计划名称与周期":"任务名称"}</b><b>关联项目</b><b>关联范围</b><b>开始时间</b><b>{mode==="scheduled"?"计划状态":"执行状态"}</b>{mode==="scheduled"&&<b>下次执行</b>}<b>操作</b></div>{rows.map(t=><div key={t.id} data-task-state={t.state} data-associated-project={t.projectId||"none"} data-task-columns={mode==="scheduled"?"scheduled":"standard"} className={`${styles.taskRow} ${extra.taskRow}`}><span><strong title={t.name}>{t.name}</strong>{mode==="scheduled"?<small>{t.frequency||"未设置频率"}</small>:<small className={extra.progressHint} title={progressText(t)}>{progressText(t)}{typeof t.progress==="number"&&t.state==="running"?" · "+t.progress+"%":""}</small>}</span><span className={extra.projectCell} title={relatedProjectName(t)}>{relatedProjectName(t)}</span><span className={extra.scopeCell} title={taskStoreScope(t)}>{taskStoreScope(t)}</span><span className={extra.startCell}>{formatStart(t.startedAt,t.state)}</span><div className={extra.stateCell}><b data-state={displayState(t)} title={lifecycle(t)?progressText(t):beforeStart(t)?"待启动 · "+evaluationPhase(t):undefined}>{displayState(t)}</b></div>{mode==="scheduled"&&<span>{t.paused?"已暂停 · "+t.time:t.time}</span>}<div className={extra.actions}>{!t.archivedAt&&(lifecycle(t)||beforeStart(t)||evaluating(t)||t.evaluationAwaitingConfirmation||blockedByEarlierStep(t))?<button type="button" onClick={()=>open(t,"detail")}>查看详情</button>:mode==="archived"?<details className={extra.moreMenu}><summary>更多</summary><div className={extra.moreItems} onClick={event=>{if((event.target as HTMLElement).closest("button"))event.currentTarget.closest("details")?.removeAttribute("open")}}><button type="button" onClick={()=>open(t,"detail")}>查看详情</button><button type="button" onClick={()=>restoreTask(t)}>恢复任务</button><button type="button" onClick={()=>deleteArchivedTask(t)}>删除任务</button></div></details>:mode==="scheduled"?<details className={extra.moreMenu}><summary>更多</summary><div className={extra.moreItems} onClick={event=>{if((event.target as HTMLElement).closest("button"))event.currentTarget.closest("details")?.removeAttribute("open")}}><button type="button" onClick={()=>open(t,"detail")}>查看详情</button><button type="button" onClick={()=>openPlanEditor(t)}>修改计划</button><button type="button" onClick={()=>update(t,{paused:!t.paused,time:t.paused?"待下次执行":"暂停中"},t.paused?"已恢复计划":"已暂停计划，配置仍保留")}>{t.paused?"恢复计划":"暂停计划"}</button></div></details>:<><button type="button" onClick={()=>open(t,"detail")}>查看详情</button>{t.state==="completed"&&<button type="button" onClick={()=>archiveTask(t)}>归档任务</button>}{(t.state==="pending"||t.state==="revision"||t.state==="errors")&&!projectActionBlocked(t)&&<button type="button" onClick={()=>handleTaskAction(t)}>{action(t)}</button>}</>}</div></div>)}{!visible.length?<p className={extra.empty}>没有符合条件的任务。<button onClick={()=>{setPage(1);setInput("");setQuery("");setFilter("全部");setScheduleFilter("全部")}}>清空筛选</button></p>:null}</section><div className={extra.taskPagination}><span>每页10条 · 第 {currentPage} / {totalPages} 页 · 共 {visible.length} 项</span><div><button type="button" disabled={currentPage<=1} onClick={()=>setPage(n=>Math.max(1,n-1))}>上一页</button><button type="button" disabled={currentPage>=totalPages} onClick={()=>setPage(n=>Math.min(totalPages,n+1))}>下一页</button></div></div>
 </>}
 {dialog&&typeof document!=="undefined"?createPortal(<div className={extra.overlay} onMouseDown={e=>{if(e.target===e.currentTarget)setDialog(null)}}><section className={`${extra.modal} ${dialog==="review"?extra.reviewModal:""} ${dialog==="detail"?extra.detailModal:""}`} role="dialog" aria-modal="true" aria-label={dialog==="new"?"新建任务":dialog==="create"?"新建定时任务":dialog==="edit-plan"?"修改定时计划":dialog==="ai"?"硕米 AI · 任务处理":dialog==="review"?"硕米 Chat · 任务处理":dialog==="records"?"执行记录":"任务详情"}><header><div><h2>{dialog==="new"?"新建任务":dialog==="create"?"新建定时任务":dialog==="edit-plan"?"修改定时计划":dialog==="ai"?"硕米 AI · 任务处理":dialog==="review"?"硕米 Chat · 任务处理":dialog==="records"?"执行记录":"任务详情"}</h2><p>{task&&(dialog==="detail"||dialog==="records")?task.name+" · "+displayState(task)+(dialog==="detail"&&typeof task.progress==="number"&&task.state!=="scheduled"?" · 任务进度 "+task.progress+"%":""):"演示预览 · 不触发真实业务操作"}</p></div><button aria-label="关闭弹窗" onClick={()=>setDialog(dialog==="records"?"detail":null)}>×</button></header>{dialog==="new"?<form className={extra.form} onSubmit={e=>{e.preventDefault();if(!draft.name.trim())return;setTasks(old=>[{id:crypto.randomUUID(),createdAt:new Date().toISOString(),name:draft.name.trim(),description:"本次演示新建任务",scope:draft.scope,state:"revision",time:"刚刚创建"},...old]);setDialog(null);setNotice("已创建演示草稿，未提交正式业务数据。")}}><label>任务名称<input required value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label><label>关联范围<select value={draft.scope} onChange={e=>setDraft({...draft,scope:e.target.value})}>{["通用业务","一号店","二号店"].map(x=><option key={x}>{x}</option>)}</select></label><footer><button type="button" onClick={()=>setDialog(null)}>取消</button><button type="button" onClick={()=>navigate("/workbench/ai/chat/new?preview=1")}>通过硕米Chat发起</button><button className={extra.primary} type="submit">创建演示草稿</button></footer></form>:dialog==="edit-plan"&&task?<form className={extra.form} onSubmit={savePlanEdit}><label>计划名称<input required value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label><label>执行频率<select value={draft.frequency} onChange={e=>setDraft({...draft,frequency:e.target.value})}>{!["每天","每周一","每月1日"].includes(draft.frequency)&&<option value={draft.frequency}>{draft.frequency}</option>}{["每天","每周一","每月1日"].map(x=><option key={x} value={x}>{x}</option>)}</select></label><label>执行时间<input type="time" required value={draft.time} onChange={e=>setDraft({...draft,time:e.target.value})}/></label><footer><button type="button" onClick={()=>setDialog(null)}>取消</button><button type="submit" className={extra.primary}>保存计划</button></footer></form>:dialog==="create"?<form className={extra.form} onSubmit={create}><label>任务名称<input required value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label><label>关联范围<select value={draft.scope} onChange={e=>setDraft({...draft,scope:e.target.value})}>{["通用业务","一号店","二号店"].map(x=><option key={x}>{x}</option>)}</select></label><label>执行频率<select value={draft.frequency} onChange={e=>setDraft({...draft,frequency:e.target.value})}>{["每天","每周一","每月1日"].map(x=><option key={x}>{x}</option>)}</select></label><label>执行时间<input type="time" required value={draft.time} onChange={e=>setDraft({...draft,time:e.target.value})}/></label><footer><button type="button" onClick={()=>setDialog(null)}>取消</button><button className={extra.primary} type="submit">保存计划</button></footer></form>:task&&dialog==="review"&&localOutcomeKind(task)?<>{renderLocalOutcome(task)}</>:task&&dialog==="review"?<div className={`${chat.workspace} ${extra.reviewWorkspace}`} data-chat-active="true" data-context-open="true"><section className={`${chat.composer} ${extra.reviewComposer}`} aria-label="会话消息与输入区"><header className={chat.composerIntro}><div><h2>{task.name}</h2><p>当前任务已关联 · 请通过对话明确处理要求</p></div></header><div className={chat.thread} role="log" aria-label="聊天记录" aria-live="polite"><article className={chat.assistantTurn}><span>硕米 · 演示回复</span><p>{task.description}。{task.state==="errors"?"请先分析失败原因及恢复条件，核验阻塞已解除后再申请重试。":"请告诉我希望如何处理，确认前不会改变任务状态。"}</p><div className={chat.approvalActions}><div>{(task.state==="errors"?["分析失败原因","检查店铺授权","提出恢复方案"]:["分析当前任务","说明潜在风险","提出调整方案"]).map(x=><button key={x} onClick={()=>setNote(x)}>{x}</button>)}</div></div></article>{messages.map((m,i)=><article key={i} className={m.role==="user"?chat.userTurn:chat.assistantTurn}><span>{m.role==="user"?"我":"硕米 · 演示回复"}</span><p>{m.text}</p></article>)}</div><textarea aria-label="处理说明" value={note} maxLength={2000} onChange={e=>setNote(e.target.value)} placeholder="告诉硕米你希望如何处理这项任务…"/><div className={extra.reviewFooter}><button disabled={!note.trim()} onClick={()=>{const sent=note.trim();const thread=[...messages,{role:"user" as const,text:sent},{role:"assistant" as const,text:task.state==="errors"?"已记录处理要求。当前阻塞："+task.description+"。建议："+info(task)[1]+"。尚未验证真实授权或执行结果，本回复仅为演示。":"已记录你的处理要求。请核对当前任务范围和要求，再选择确认执行或退回修改。本回复仅为演示，不是实时 AI 分析。"}];setMessages(thread);saveConversation(task,thread);setNote("")}}>发送消息</button><div>{task.state==="errors"?<><label className={extra.resolveCheck}><input type="checkbox" checked={resolved} onChange={e=>setResolved(e.target.checked)}/>已核对阻塞解除（演示）</label><button onClick={()=>{setDialog(null);setNotice("异常任务保留在待处理列表。")}}>暂不处理</button><button className={extra.primary} disabled={!resolved||!messages.some(m=>m.role==="user")} onClick={()=>requestExecution(task)}>核查并申请重试</button></>:<><button disabled={!note.trim()&&!messages.some(m=>m.role==="user")} onClick={()=>update(task,{state:"pending",evaluationRequired:true,evaluationAwaitingConfirmation:false,conversation:messages,description:[...messages.filter(m=>m.role==="user").map(m=>m.text),note.trim()].filter(Boolean).join("；"),time:"刚刚"},"已返回评估，请完善方案")}>修改方案</button><button className={extra.primary} onClick={()=>requestExecution(task)}>{task.demoScenario&&!task.projectId?"确认并模拟执行":"核查并申请执行"}</button></>}</div></div></section><aside className={chat.modePanel} aria-label="任务上下文"><header className={chat.contextHead}><div><span>会话面板</span><h2>任务上下文</h2></div></header><div className={chat.contextBody}><section><span>当前任务</span><strong>{task.name}</strong><small>{task.description}</small></section><section><span>关联业务</span><strong>{task.scope}</strong></section><section><span>任务状态</span><strong>{stateLabel(task)}</strong><small>{task.time}</small></section><div className={chat.contextHint}>{task.state==="errors"?"授权与失败原因未核验前不得重试。关闭窗口后异常状态仍保留。":"关闭窗口不会提交确认。"} 所有状态变化仅作用于演示数据。</div></div></aside></div>:task&&dialog==="records"?<><div className={extra.recordBody}>{task.evaluationHistory?.length?<div className={extra.summary}><strong>评估历史</strong>{[...task.evaluationHistory].reverse().map(entry=><p key={entry.version}>V{entry.version} · {entry.outcome==="passed"?"通过":"待处理"} · {new Date(entry.checkedAt).toLocaleString("zh-CN")}</p>)}</div>:null}{task.executionCheck&&<div className={extra.summary} aria-label="执行前核查记录"><strong>执行前核查</strong><small>{new Date(task.executionCheck.checkedAt).toLocaleString("zh-CN")}</small><p>核查结论：{task.executionCheck.allowed&&task.executionCheck.mode==="ready"?"已就绪（本地演示）":task.executionCheck.mode==="business"?"需前往原业务模块处理":"未通过，需处理阻塞"}</p>{task.executionCheck.findings.length?task.executionCheck.findings.map((f,i)=><p key={i}>{f.label} · {f.detail}</p>):<p>本次未指定额外店铺或资源检查项。</p>}</div>}{taskExecutionSteps(task).filter(step=>step.logs?.length).map(step=><div key={step.id} className={extra.summary}><strong>{step.title}</strong>{step.logs?.map((log,i)=><p key={i}>{log.at} · {log.event}</p>)}</div>)}{task.history?.length?<div className={extra.summary}><strong>处理记录</strong>{task.history.map((h,i)=><p key={i}>{h.time} · {h.event}</p>)}</div>:null}{task.conversation?.length?<div className={extra.summary}><strong>关联对话记录</strong>{task.conversation.map((m,i)=><p key={i}>{m.role==="user"?"我":"硕米 · 演示回复"}：{m.text}</p>)}</div>:null}{task.historicalResourceSnapshots?.length?<div className={extra.summary}><strong>历史引用资源（只读）</strong>{task.historicalResourceSnapshots.map((r,i)=><p key={i}>{r.name} · V{r.version} <button type="button" onClick={()=>setResourceInspect(r)}>查看内容</button></p>)}</div>:null}{task.state==="scheduled"&&<div className={extra.summary}><strong>周期执行记录</strong>{tasks.filter(x=>x.planId===task.id).length?tasks.filter(x=>x.planId===task.id).map(x=><button key={x.id} onClick={()=>open(x,"detail")}>{x.name} · {stateLabel(x)}</button>):<p>暂无执行记录</p>}</div>}{!task.history?.length&&!task.conversation?.length&&!task.executionCheck&&!task.evaluationHistory?.length&&!task.historicalResourceSnapshots?.length&&!taskExecutionSteps(task).some(step=>step.logs?.length)&&task.state!=="scheduled"&&<p>暂无已保存的执行记录。</p>}</div><footer>{taskOriginButton(task)}<button type="button" onClick={()=>setDialog("detail")}>返回任务详情</button></footer></>:task&&(beforeStart(task)||evaluating(task)||task.evaluationAwaitingConfirmation)?<><EvaluationDetailPanel name={task.name} goal={task.description} scope={task.scope} owner={task} issues={issuesFor(task)} planLabel="任务执行步骤" plan={taskExecutionSteps(task).map(step=>({title:step.title,detail:step.detail,status:({pending:"待确认",revision:"待确认",scheduled:"待执行",running:"进行中",completed:"已完成",errors:"异常"})[step.state]}))} references={[...(task.storeIds??[]).map(id=>({id,kind:"store"})),...(task.resourceRefs?.length?task.resourceRefs:(task.resourceIds??[]).map(id=>({id,kind:task.resourceSnapshots?.find(s=>s.id===id)?.kind??""}))).map(ref=>{const snapshot=task.resourceSnapshots?.find(s=>s.id===ref.id&&(!ref.kind||s.kind===ref.kind));return {...ref,label:snapshot?.name,version:snapshot?"V"+snapshot.version:undefined}})]} resources={evaluationResources} stores={evaluationStores} renderActions={issue=><>{issue.need&&issue.need.kind!=="store"&&<><button type="button" onClick={()=>setEvaluationPicker(issue.need!)}>{evaluationResourceButton(issue.need.kind)}</button>{evaluationResourceChatPath(task.id,issue.need)&&<button type="button" disabled={!configuredEvaluationOutcomeApi()} title={configuredEvaluationOutcomeApi()?"生成资源草案并审核":"正式生成服务尚未配置"} onClick={()=>{const path=evaluationAutoPath(evaluationResourceChatPath(task.id,issue.need!));if(path){setDialog(null);navigate(path)}}}>AI 自动完成</button>}{evaluationResourceChatPath(task.id,issue.need)&&<button type="button" onClick={()=>{const path=evaluationResourceChatPath(task.id,issue.need!);if(path){setDialog(null);navigate(path)}}}>前往硕米 Chat {issue.need.kind==="skill"?"定制技能":issue.need.kind==="knowledge"?"创建知识库":"生成报告"}</button>}</>}{issue.kind==="store"&&<>{task.projectId&&!parentStoreIds?.length?<button type="button" onClick={()=>{setDialog(null);navigate("/workbench/ai/projects/mine?preview=1&projectId="+encodeURIComponent(task.projectId!))}}>前往所属项目选择店铺</button>:<button type="button" onClick={()=>setEvaluationPicker("store")}>选择店铺</button>}<button type="button" onClick={()=>{setDialog(null);navigate(projectStoreDestination(task.storeIds?.length===1?task.storeIds[0]:undefined))}}>前往店铺中心核对绑定及授权</button></>}</>}/><footer>{taskOriginButton(task)}<button onClick={()=>setDialog(null)}>关闭</button><button type="button" className={task.evaluationAwaitingConfirmation&&!evaluating(task)?undefined:extra.primary} onClick={()=>reevaluate(task)}>重新评估</button>{task.evaluationAwaitingConfirmation&&!evaluating(task)&&<button className={extra.primary} type="button" onClick={()=>confirmRecheckedTask(task)}>{task.startedAt||task.state==="running"||task.state==="errors"?"确认恢复执行":"确认执行方案"}</button>}</footer></>:task?<><div className={extra.taskDetailColumns}>
 <aside className={extra.taskDetailColumn} aria-label="关联资源"><h3>任务背景</h3><section className={extra.taskDetailGroup}><h4>基础信息</h4><p><strong>所属项目</strong>{task.projectId?readPreviewProjects(organizationId,memberId).find(p=>p.id===task.projectId)?.name||"原项目记录不可用":"独立任务"}</p><p><strong>关联店铺</strong>{taskStoreScope(task)}</p>{(()=>{const storeNames=readDemoStoreBindings(organizationId).filter(store=>(task.storeIds??[]).includes(store.id)).map(store=>store.name);const scope=task.scope.split(/\s*[·、]\s*/).filter(part=>part.trim()&&!storeNames.includes(part.trim())&&part.trim()!=="无关联").join(" · ");return scope?<p><strong>执行范围</strong>{scope}</p>:null})()}</section><section className={extra.taskDetailGroup}><h4>引用资源</h4>
 {(task.resourceSnapshots??[]).map((resource,i)=><div key={i} className={extra.resourceRow}><strong>{resource.kind==="knowledge"?"知识库":resource.kind==="skill"?"技能":"报告"}</strong><span>{resource.name} · V{resource.version}</span><button type="button" onClick={()=>setResourceInspect(resource)}>查看内容</button></div>)}
 {(task.resourceIds??[]).filter(id=>!(task.resourceSnapshots??[]).some(s=>s.id===id)).map(id=><p key={id}><strong>关联资料</strong>{evaluationResources.find(r=>r.id===id)?.name||"原引用记录待核对"}</p>)}
 {task.sourceId&&<div className={extra.resourceRow}><strong>业务记录</strong><span title={task.sourceId}>{sourceNames[task.sourceKind??""]||"关联业务"}</span>{!["pending","revision","errors"].includes(task.state)&&safeBusinessRoute(task).mode==="business"&&<button type="button" onClick={()=>navigateBusiness(task)}>查看记录</button>}</div>}{!(task.resourceSnapshots?.length||task.resourceIds?.length||task.sourceId)&&<p className={extra.taskDetailQuiet}>无关联资源</p>}</section></aside>
 <div className={extra.taskStepsColumn}><TaskExecutionSteps task={task} hideLogs onAction={projectActionBlocked(task)||blockedByEarlierStep(task)?undefined:step=>handleStepAction(task,step)}/></div>
 <aside className={extra.taskDetailColumn} aria-label="任务执行情况"><h3>任务摘要</h3><div className={extra.taskDetailSummary}>{task.frequency&&<p><strong>执行频率</strong>{task.frequency}</p>}{task.state==="scheduled"&&<p><strong>下次执行</strong>{task.paused?"计划已暂停":task.time||"尚未记录"}</p>}{(()=>{const steps=taskExecutionSteps(task);const completed=steps.filter(step=>step.state==="completed");const result=task.state==="completed"?task.result:completed.map(step=>step.result||step.title).join("；");return <p><strong>已完成事项</strong>{result|| (completed.length?completed.length+" 个步骤已完成":"暂无已完成事项")}</p>})()}{(projectActionBlocked(task)||blockedByEarlierStep(task)||["pending","revision","errors"].includes(task.state))&&<p><strong>待处理事项</strong>{projectActionBlocked(task)|| (blockedByEarlierStep(task)?"等待前序任务完成":task.state==="errors"?"按当前步骤处理异常": "按当前步骤完成确认")}</p>}{task.state!=="completed"&&<p><strong>处理后结果</strong>{blockedByEarlierStep(task)?"前序任务完成后继续":task.state==="scheduled"?(task.paused?"恢复计划后按周期执行":"按计划执行，以实际记录为准"):task.state==="errors"?"处理异常后重新核查":task.state==="revision"||task.state==="pending"?"核对确认结果后继续任务":"根据实际执行结果更新任务状态"}</p>}</div></aside>
 </div>{renderLocalOutcome(task)}<footer>{taskOriginButton(task)}<button type="button" onClick={()=>setDialog("records")}>执行记录</button><button type="button" onClick={()=>setDialog(null)}>关闭</button></footer></>:null}</section></div>,document.body):null}
 {evaluationPicker&&task&&dialog&&typeof document!=="undefined"?createPortal(<EvaluationReferencePicker key={evaluationPicker==="store"?"store":evaluationPicker.key} org={organizationId} member={memberId} observedTasks={observedTasks} need={evaluationPicker} storeIds={task.storeIds??[]} allowedStoreIds={allowedTaskStoreIds} onClose={()=>setEvaluationPicker(null)} onStores={ids=>{const valid=selectableEvaluationStores(organizationId,memberId,allowedTaskStoreIds);const fresh=readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks).find(t=>t.id===task.id);if(!fresh||fresh.archivedAt||fresh.state==="completed"||!ids.length||ids.some(id=>!valid.some(s=>s.id===id))||sourceStoreIds.some(id=>!ids.includes(id))){setNotice("店铺不可用或不属于当前业务范围");return;}setTasks(old=>old.map(row=>row.id===fresh.id?{...fresh,storeIds:ids,scope:valid.filter(s=>ids.includes(s.id)).map(s=>s.name+" · "+s.region).join("、"),evaluationRequired:true,evaluationAwaitingConfirmation:false,evaluationConfirmedAt:undefined}:row));setEvaluationPicker(null);setNotice("已关联所选店铺，请重新评估。");}} onResource={r=>{if(evaluationPicker!=="store")attachEvaluationResource(task,evaluationPicker,r.id,r.kind)}}/>,document.body):null}
 {resourceInspect&&typeof document!=="undefined"?createPortal(<div className={extra.overlay} onMouseDown={e=>{if(e.target===e.currentTarget)setResourceInspect(null)}}><section className={`${extra.modal} ${extra.resourceInspectModal}`} role="dialog" aria-modal="true" aria-label="任务引用资源内容"><header><div><small>{resourceInspect.kind==="knowledge"?"我的知识库":resourceInspect.kind==="skill"?"我的技能":"我的报告"} / 执行时引用版本</small><h2>{resourceInspect.name}</h2><p>V{resourceInspect.version} · 只读快照</p></div><button type="button" aria-label="关闭引用资源" onClick={()=>setResourceInspect(null)}>×</button></header><div className={extra.resourceInspectBody}>{resourceInspect.definition?.fields?.length?resourceInspect.definition.fields.map((field,index)=><section key={field.key}><h3>{resourceInspect.kind==="report"?String(index+1).padStart(2,"0")+" · ":""}{field.label}</h3><p>{field.value}</p></section>):<section><h3>保存时内容</h3><p>{resourceInspect.description}</p></section>}</div><footer><button type="button" onClick={()=>setResourceInspect(null)}>关闭</button></footer></section></div>,document.body):null}

 </div>
}
