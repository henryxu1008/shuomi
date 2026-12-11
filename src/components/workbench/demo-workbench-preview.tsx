"use client";
import {ListingRepositoryReadBoundary,useListingRepositoryBoundary} from "./listing/listing-repository-boundary";
import type {ShowcaseUploadTask} from "./listing/showcase-upload-tasks";

import { useEffect, useMemo, useState } from "react";
import {useAdminDemoReleases,readAdminDemoManagedNames,type AdminDemoRelease} from "./admin-demo-catalog";
import { useRouter } from "next/navigation";
import { BookOpen, Info, Layers3, LibraryBig, MessageSquare, Zap } from "lucide-react";
import styles from "./demo-workbench-preview.module.css";
import { plansDemoDisplay, plansDemoFacts } from "./plans-demo-facts";
import {useDemoPurchases} from "./showcase-purchases";
import {useAdminCommercialProjection} from "./admin-commercial-projection";
import {useAdminOperationsProjection} from "./admin-operations-projection";
import {formatMeterBytes,GIB} from "./showcase-meter-state";
import {useDemoStoreBindings,countConsumedStorePeriods,countPoolConsumedStorePeriods,demoStoreServiceActive} from "./store-binding-demo";
import {getDemoMembership} from "../../../showcase/demo-identity";
import { hasRouteDetailPreview, RouteDetailPreview } from "./route-detail-preview";
import {ShowcaseSelectedMarket,ShowcaseOwnedMarket} from "./showcase-selected-market";
import {ChatNewPreview} from "./chat-new-preview";
import {cockpitAdvicePath} from "./cockpit-advice-chat-handoff";
import {ensureRebuiltDemoSuite} from "./showcase-suite-reset-2026";
import {wantsWorkbenchFixtures} from "./admin-eight-project-workspace";
import {initializeSourceBackedAdminProjects,initializeSourceBackedAdminProjectsWithRepository} from "./source-backed-admin-projects-v13";
import {executeApparelDemoInitialization} from "./listing/listing-repository-commands";
import {prepareAssessmentDemoWorkspace} from "./assessment-demo-persistence";
import { ShowcaseActionDialog, type DemoGoal, type DemoDraft, type DemoDetail } from "./showcase-action-dialog";
import { ShowcaseUploadedPreview } from "./showcase-uploaded-preview";
import { AccountProfilePreview } from "./account-profile-preview";
import { ShowcaseListingStage } from "./listing/showcase-listing-stages";
import { ShowcaseAccountSuite } from "./account/showcase-account-suite";
import {useShowcaseSuite,totalEarnings,availableEarnings} from "./account/showcase-account-state";
import {showcaseTenant as accountTenant} from "./account/showcase-tenant";
import { ListingOverview } from "./listing/listing-overview";
import { ShowcaseAgentDialog, type AgentPreviewDialog } from "./showcase-agent-dialog";
import {readShowcaseEnabledAgents,saveShowcaseEnabledAgents,showcaseAgentStateChanged,readShowcaseAgentModelPreference,saveShowcaseAgentModelPreference} from "./showcase-agent-demo-state";
import { ShowcaseAgentCustomization } from "./showcase-agent-customization";
import { ShowcaseToolMarket } from "./showcase-tool-market";
import { ShowcaseToolCustomization } from "./showcase-tool-customization";
import { ShowcaseToolHome } from "./showcase-tool-home";
import { ShowcaseMySupply,isMySupplyPath } from "./showcase-my-supply";
import { ShowcaseEcologyServices } from "./showcase-ecology-services";
import {ModuleHomeOverview} from "./module-home-overview";
import { ShowcaseSkillLibrary } from "./showcase-skill-library";
import { ShowcaseTaskCenter } from "./showcase-task-center";
import { ShowcaseProjectCenter } from "./showcase-project-center";
import {ShowcaseReportCenter} from "./showcase-report-center";
import { ShowcasePurchaseManagement } from "./stores/showcase-purchase-management";
import { ShowcaseStoreCenter } from "./stores/showcase-store-center";
import {readStoreProductSnapshot,buildAdminStoreSyncDemo} from "./stores/store-product-snapshot-demo";
import {deriveLiveRisks} from "./cockpit/showcase-live-risks";
import {readDemoOrders} from "./stores/showcase-order-demo";
import {SectionPageTabs,sectionForPath} from "./console/section-page-tabs";

type Row = { title: string; detail: string; value?: string; state?: string };
type PageSpec = { section: string; title: string; description: string; metrics?: [string, string, string][]; cards?: [string, string, string][]; rows?: Row[]; filters?: string[]; layout?: "supply" | "data" | "ai" | "agents" | "agentMarket" | "agentMine" | "tools" | "services" | "serviceJoin" | "storeCenter" | "plans" | "account" | "accountProfile" | "accountSettings" | "goals" | "storeMatrix" | "alerts" | "advice" | "tasks" | "libraryHub" | "unavailable" };

const pages: Record<string, PageSpec> = {
  "/workbench/supply": { section: "供应市场", title: "发现优质货源，连接多元供货渠道", description: "集中浏览硕米自营、硕米优选及第三方货盘，按需求选品、申请货盘对接或提交优选合作申请。", layout: "supply" },
  "/workbench/supply/official": { section: "供应市场 / 硕米自营", title: "硕米自营", description: "平台自营商品资源正在接入与审核中，当前功能暂未开放。", layout: "unavailable" },
  "/workbench/supply/selected": { section: "供应市场 / 硕米优选", title: "硕米优选", description: "平台优质供应商与商品资源正在审核中，当前功能暂未开放。", layout: "unavailable" },
  "/workbench/overview/goals": { section: "运营驾驶舱 / 目标管理", title: "目标管理", description: "为不同店铺、指标和周期建立独立目标，分别跟踪执行进度。", layout: "goals" },
  "/workbench/overview/stores": { section: "运营驾驶舱 / 店铺矩阵", title: "店铺矩阵", description: "统一比较不同店铺在同一周期内的经营表现，快速发现优势店铺与异常店铺。", layout: "storeMatrix" },
  "/workbench/overview/alerts": { section: "运营驾驶舱 / 经营预警", title: "经营预警", description: "按事件风险等级识别和处理预警；店铺整体状态由统一经营评估规则判定。", layout: "alerts" },
  "/workbench/overview/advice": { section: "运营驾驶舱 / 经营建议", title: "经营建议", description: "将经营问题转化为可确认的执行方案，关联任务并持续复核经营效果。", layout: "advice" },
  "/workbench/ai": { section: "AI工作台", title: "说出需求，让 AI 帮你推进每一步", description: "从对话发起工作，按需结合任务、项目、知识和技能，执行成果统一在报告中查看。", layout: "ai" },
  "/workbench/agents": { section: "智能市场", title: "打造属于自己的 AI 电商团队", description: "汇聚标准化与定制化智能体，按业务需求选择、配置与使用，让 AI 参与实际经营。", layout: "agents" },
  "/workbench/agents/market": { section: "智能市场 / 智能体市场", title: "智能体市场", description: "选择适合业务场景的智能体，逐步打造属于自己的 AI 电商团队。", layout: "agentMarket" },
  "/workbench/agents/mine": { section: "智能市场 / 我的智能体", title: "我的智能体", description: "管理已启用的智能体，查看运行状态并快速进入使用。", layout: "agentMine" },
  "/workbench/tools": { section: "工具市场", title: "连接工具能力，让业务流程更高效", description: "发现官方工具、管理已启用能力，或申请专属定制服务，让工具按需参与实际业务。", layout: "tools" },
  "/workbench/services": { section: "生态服务", title: "连接专业服务资源，补齐跨境经营关键环节", description: "连接企业设立、品牌保护和店铺运营等专业服务资源，支持需求对接、交付跟进与统一管理。", layout: "services" },
  "/workbench/services/join": { section: "生态服务 / 申请加入", title: "申请加入", description: "面向专业服务机构与团队开放入驻，成为硕米认证生态服务商。", layout: "serviceJoin" },
  "/workbench/data": { section: "数据服务", title: "让数据成为可调用、可管理、可复用的业务资产", description: "从数据市场选择具体服务，在服务详情中管理 API 接入，并将获取的数据统一保存到我的数据。", layout: "data" },
  "/workbench/ai/tasks": { section: "AI工作台 / 任务中心", title: "任务中心", description: "统一查看 AI 发起的任务、处理待确认事项，并追踪执行结果。", layout: "tasks" },
  "/workbench/ai/tasks/archived": { section: "AI工作台 / 任务中心 / 已归档", title: "已归档任务", description: "查看归档任务、恢复历史记录并清理没有业务关联的无效任务。", layout: "tasks" },
  "/workbench/ai/tasks/pending": { section: "AI工作台 / 任务中心 / 待确认任务", title: "待确认任务", description: "只显示需要人工决定或补充信息的事项，避免误执行。", layout: "tasks" },
  "/workbench/ai/projects": { section: "AI工作台 / 项目中心", title: "项目中心", description: "围绕店铺、商品开发或创业计划持续管理目标、任务与阶段成果。", layout: "libraryHub", metrics: [["进行中项目", "3", "持续跟进执行进度"], ["待确认事项", "2", "需要补充或确认"], ["项目模板", "4", "可用于快速创建"]], filters: ["全部项目", "全部店铺", "搜索项目名称或关键词"], rows: [] },
  "/workbench/ai/knowledge": { section: "AI工作台 / 知识库", title: "知识库", description: "归集官方规则与个人业务资料，在会话或任务中按需查阅和引用。", layout: "libraryHub", metrics: [["官方知识", "1", "电商运营方法"], ["我的知识库", "0", "可保存个人资料"], ["最近更新", "本周", "内容持续整理"]], cards: [["官方知识库", "查找电商运营方法，查看介绍后按需启用。", "浏览官方知识"], ["我的知识库", "管理已启用的官方知识与自行整理的资料，需要时关联到会话或任务。", "管理我的知识库"]], rows: [{title:"电商运营方法",detail:"官方知识 · 选品、商品与店铺运营实践",value:"查看内容",state:"可启用"}] },
  "/workbench/agents/skills": { section: "智能市场 / 技能库", title: "技能库", description: "统一查看官方模板、管理我的技能及团队技能；技能的创建、复制、共享与使用以当前权限为准。", layout: "libraryHub", metrics: [["官方模板", "按权限查看", "平台提供的技能模板"], ["我的技能", "个人管理", "创建、版本与共享申请"], ["团队技能", "企业管理", "审批及准入受权限控制"]], cards: [["官方模板", "浏览可读取的官方技能模板；无数据时显示真实空态，不预设模板数量。", "浏览官方模板"], ["我的技能", "管理本人技能及版本，按权限提交团队共享申请。", "管理我的技能"], ["团队技能", "查看当前企业的技能；审批与个人技能准入仅对有权限的成员开放。", "查看团队技能"]], rows: [] },
  "/workbench/ai/reports": { section: "AI工作台 / 我的报告", title: "我的报告", description: "集中查找 AI 任务与会话生成的报告、方案及业务成果，支持收藏与复用。", layout: "libraryHub", metrics: [["最近生成", "0", "暂无新报告"], ["已收藏", "0", "暂无收藏报告"], ["全部成果", "0", "暂无报告记录"]], filters: ["全部类型", "全部时间", "搜索报告名称或关键词"], rows: [] },
  "/workbench/store-center": { section: "店铺中心", title: "统一管理店铺、商品与订单，让经营链路更清晰", description: "围绕店铺授权、商品同步和订单交付形成业务闭环，经营分析及 AI 执行由对应模块负责。", layout: "storeCenter" },
  "/workbench/plans": { section: "套餐与权益", title: "套餐与权益", description: "统一查看店铺服务、AI 积分、数据额度及企业共享存储。", layout: "plans" },
  "/workbench/account": { section: "我的账户", title: "我的账户", description: "统一管理账户资料、企业协作与推广收益。", layout: "account" },
  "/workbench/account/profile": { section: "我的账户 / 账户资料", title: "账户资料", description: "管理个人资料、联系方式和经营画像。", layout: "accountProfile" },
  "/workbench/account/profile/settings": { section: "我的账户 / 账户资料 / 账户设置", title: "账户设置", description: "修改账户信息、联系与登录安全。", layout: "accountSettings" },
};

type ShowcasePreviewProps={pathname:string;memberId?:string;organizationId?:string;organizationName?:string;routeDriven?:boolean};
export function DemoWorkbenchPreview(props:ShowcasePreviewProps) {
 const router=useRouter();
 const boundary=useListingRepositoryBoundary();
 const repository=boundary?.status==="active"?boundary.session:undefined;
 const [initializationError,setInitializationError]=useState("");
 const [initializationAttempt,setInitializationAttempt]=useState(0);
 // One-time, browser-local AI Workbench data reset. Do not touch store, product,
 // billing or other modules' records. Run before demo children mount, so stale
 // task/conversation effects cannot write the old example data back.
 const [aiReadyScope,setAiReadyScope]=useState("");
 const org=props.organizationId??accountTenant.id,member=props.memberId??"admin",aiScope=org+":"+member;
 const aiRoute=props.pathname.startsWith("/workbench/ai")||props.pathname.startsWith("/workbench/agents/skills");
 const readyScope=aiScope+":"+String(aiRoute);
 useEffect(()=>{
  if(boundary){
   if(!repository)return;
   let cancelled=false;
   setInitializationError("");
   setAiReadyScope("");
   const initialize=async()=>{
    const scope=repository.getScope();
    if(scope.organizationId!==org||scope.memberId!==member)throw Error("刊登账本身份不一致");
    const state=repository.getSnapshot();
    if(state.status!=="ready"||state.writing||state.data.conflicts.some(row=>!row.resolution))throw Error("刊登账本未就绪");
    await executeApparelDemoInitialization(repository,scope,state.data);
    if(cancelled)return;
    if(aiRoute)await initializeSourceBackedAdminProjectsWithRepository(org,member,repository);
    if(!cancelled)setAiReadyScope(readyScope);
   };
   void initialize().catch(error=>{if(!cancelled)setInitializationError(error instanceof Error?error.message:String(error))});
   return()=>{cancelled=true};
  }
  try{
   const marker="shuomi-ai-workbench-reset-20261125-v1";
   if(sessionStorage.getItem(marker)!=="done"){
    const prefixes=[
     "shuomi-task-center-demo-v1",
     "shuomi-preview-projects-v1",
     "shuomi-showcase-chat-collections-v1",
     "shuomi-preview-enabled-skills",
     "shuomi-preview-personal-skills"
    ];
    for(let i=sessionStorage.length-1;i>=0;i--){
     const key=sessionStorage.key(i);
     if(key&&prefixes.some(prefix=>key===prefix||key.startsWith(prefix+":")))sessionStorage.removeItem(key);
    }
    sessionStorage.setItem(marker,"done");
   }
  }catch{/* Browser storage may be disabled; empty demo defaults remain available. */}
  // Prepare the approved administrator demo before children mount; retain existing records.
  let dispose=()=>{};
  try{
   // The requested eight-project acceptance suite is the one default admin
   // workspace. A separate six-state assessment fixture is test-only and
   // must never suppress or replace the newly rebuilt five-module data.
   const assessmentOptIn="shuomi-assessment-demo-opt-in-v11:"+org+":"+member;
   if(org==="SM-ENT-000001"&&member==="admin"&&wantsWorkbenchFixtures(org,member)&&sessionStorage.getItem(assessmentOptIn)==="done"){
    // The legacy six-state assessment suite is only used by explicit isolated
    // regression tests; never mix it with the requested eight-project dataset.
    dispose=prepareAssessmentDemoWorkspace(org,member);
   }else {ensureRebuiltDemoSuite(org,member);if(aiRoute)initializeSourceBackedAdminProjects(org,member);}
  }catch(error){console.error("AI 演示空间初始化失败",error)}
  setAiReadyScope(readyScope);
  return dispose;
 },[org,member,aiScope,aiRoute,readyScope,repository,Boolean(boundary),initializationAttempt]);
 // The static Pages shell owns URL, navigation permissions and selected menu.
 // Keep legacy Next preview behavior until those routes have been verified separately.
 const [inlinePath,setInlinePath]=useState(props.pathname);
 useEffect(()=>{if(!props.routeDriven)setInlinePath(props.pathname)},[props.pathname,props.routeDriven]);
 const currentPath=props.routeDriven?props.pathname:inlinePath;
 const section=sectionForPath(currentPath);
 // The header and tabs remain the same height on every selected view.
 const onSectionSelect=(href:string)=>{if(props.routeDriven)router.push(href);else setInlinePath(href.split("?")[0])};
 const tabNavigation=section?<SectionPageTabs section={section} activeHref={currentPath} onSelect={onSectionSelect}/>:null;
 if(initializationError)return <section role="alert"><p>{initializationError}</p><button type="button" onClick={()=>setInitializationAttempt(n=>n+1)}>重新初始化</button></section>;
 if(aiReadyScope!==readyScope)return repository?<p role="status">正在初始化当前刊登业务…</p>:null;
 return <ListingRepositoryReadBoundary organizationId={org} memberId={member}>{observedTasks=><DemoWorkbenchPreviewContent {...props} pathname={currentPath} onSectionSelect={onSectionSelect} tabNavigation={tabNavigation} observedTasks={observedTasks}/>}</ListingRepositoryReadBoundary>;
}
function DemoWorkbenchPreviewContent({ pathname, memberId="admin",organizationId=accountTenant.id,organizationName=accountTenant.name,routeDriven,onSectionSelect,tabNavigation,observedTasks }: ShowcasePreviewProps & {onSectionSelect:(path:string)=>void;tabNavigation?:React.ReactNode;observedTasks?:readonly ShowcaseUploadTask[]}) {
  const router = useRouter();
  const navigateInline=(href:string)=>{if(routeDriven){router.push(href);return;}const target=href.split("?")[0];const origin=sectionForPath(pathname);if(origin&&sectionForPath(target)===origin)onSectionSelect(target);else router.push(href);};
  const {state:accountSuite}=useShowcaseSuite();
  const {purchases:resourcePurchases,totals:resourceTotals,usage:metered,gross:resourceGross}=useDemoPurchases(organizationId);
  const organizationAdmin=memberId==="admin"||getDemoMembership({organizationId,memberId})?.role==="管理员";
  const bindingSummary=useDemoStoreBindings(organizationId,memberId,organizationAdmin);
  useAdminOperationsProjection(organizationId,memberId,pathname,href=>router.push(href),observedTasks);
  useAdminCommercialProjection(organizationId,memberId,JSON.stringify([pathname,accountSuite.storeAllocations,accountSuite.pointAllocations,accountSuite.dataAllocations,accountSuite.allocations,bindingSummary.all.map(s=>[s.id,s.serviceExpiresAt,s.servicePeriods,s.serviceEvents,s.archived])]));
  const scopedBoundCount=organizationAdmin?bindingSummary.organizationCount:bindingSummary.visibleCount;
  const scopedBindingLabel=organizationAdmin?"本组织":"本人";
  const allocatedRenewals=organizationId==="SM-ENT-000001"?Object.values(accountSuite.storeAllocations).reduce((sum,number)=>sum+(Number(number)||0),0):0;
  const consumedRenewals=countPoolConsumedStorePeriods(bindingSummary.all);
  const activeStoreServices=bindingSummary.visible.filter(store=>demoStoreServiceActive(store)).length;
  const expiringStoreServices=bindingSummary.visible.filter(store=>demoStoreServiceActive(store)&&typeof store.serviceExpiresAt==="string"&&Date.parse(store.serviceExpiresAt)-Date.now()<=7*24*60*60*1000).length;
  const expiredStoreServices=bindingSummary.visible.filter(store=>Number(store.servicePeriods)>0&&!demoStoreServiceActive(store)).length;
  const availableRenewals=organizationAdmin?Math.max(0,resourceTotals.renewalPeriods-allocatedRenewals-consumedRenewals):Math.max(0,accountSuite.storeAllocations[memberId]||0);
  const sumAllocated=(values:Record<string,number>)=>Object.values(values).reduce((sum,value)=>sum+(Number(value)||0),0);
  const allocatedPoints=organizationId==="SM-ENT-000001"?sumAllocated(accountSuite.pointAllocations):0;
  const allocatedData=organizationId==="SM-ENT-000001"?sumAllocated(accountSuite.dataAllocations):0;
  const allocatedStorage=organizationId==="SM-ENT-000001"?sumAllocated(accountSuite.allocations):0;
  const availablePoints=organizationAdmin?Math.max(0,resourceTotals.aiPoints-allocatedPoints):Math.max(0,accountSuite.pointAllocations[memberId]||0);
  const availableData=organizationAdmin?Math.max(0,resourceTotals.dataRows-allocatedData):Math.max(0,accountSuite.dataAllocations[memberId]||0);
  const availableStorage=organizationAdmin?Math.max(0,resourceTotals.storageGiB-allocatedStorage-metered.storageBytes/GIB):Math.max(0,accountSuite.allocations[memberId]||0);
  const displayPoints=availablePoints.toLocaleString("zh-CN");
  const displayData=availableData.toLocaleString("zh-CN")+" 条";
  const displayStorage=(organizationAdmin?Math.max(0,resourceTotals.storageGiB-metered.storageBytes/GIB):availableStorage).toFixed(3)+" GiB";
  const latestWallet=organizationAdmin?(resourcePurchases.length?resourcePurchases[0].balanceAfter:(organizationId==="SM-ENT-000001"?plansDemoFacts.walletBalanceCny:0)):0;
  const totalSimulatedSpent=organizationAdmin?((organizationId==="SM-ENT-000001"?plansDemoFacts.walletSpentCny:0)+resourcePurchases.filter(p=>p.type!=="账户充值").reduce((total,p)=>total+p.amountCny,0)):0;
  const referralBalance=availableEarnings(accountSuite);
  const earnedTotal=totalEarnings(accountSuite);
  // The Figma account activity section retains its layout, while displayed records
  // come from actual demo interactions rather than historic example transactions.
  const recentAccountActivity: [string,string,string,string][] = accountSuite.audit
    .slice(0,3)
    .map(event=>[new Date(event.at).toLocaleString("zh-CN",{month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"}),event.category,event.message,"#7367f0"]);
  if(recentAccountActivity.length===0)recentAccountActivity.push(["—","暂无近期操作","成员、角色及推广操作会显示在这里","#7367f0"]);
  const [query, setQuery] = useState("");
  const [matrixDateFrom,setMatrixDateFrom]=useState("");
  const [matrixDateTo,setMatrixDateTo]=useState("");
  const [matrixPlatform,setMatrixPlatform]=useState("全部平台");
  const [matrixSite,setMatrixSite]=useState("全部站点");
  const [matrixType,setMatrixType]=useState("全部类型");
  const [matrixDateOpen,setMatrixDateOpen]=useState(false);
  const [matrixPage,setMatrixPage]=useState(1);
  const [matrixStatus,setMatrixStatus]=useState("全部");
  const [matrixRevision,setMatrixRevision]=useState(0);
  useEffect(()=>{const refresh=()=>setMatrixRevision(n=>n+1);window.addEventListener("shuomi:store-product-snapshot-updated",refresh);window.addEventListener("shuomi:listing-upload-tasks-updated",refresh);window.addEventListener("focus",refresh);window.addEventListener("storage",refresh);window.addEventListener("shuomi:demo-orders-updated",refresh);return()=>{window.removeEventListener("shuomi:store-product-snapshot-updated",refresh);window.removeEventListener("shuomi:listing-upload-tasks-updated",refresh);window.removeEventListener("focus",refresh);window.removeEventListener("storage",refresh);window.removeEventListener("shuomi:demo-orders-updated",refresh)}},[]);
  const [cockpitExtraFilters,setCockpitExtraFilters]=useState<Record<string,string>>({});
  const [matrixApplied,setMatrixApplied]=useState({from:"",to:"",platform:"全部平台",site:"全部站点",type:"全部类型",query:""});
  const resetCockpitExtraFilters=()=>{resetMatrixFilters();setCockpitExtraFilters({});setAppliedExtra({});setRiskPage(1);setRiskCard("全部")};
  const resetMatrixFilters=()=>{
    setMatrixDateFrom("");setMatrixDateTo("");
    setMatrixPlatform("全部平台");setMatrixSite("全部站点");setMatrixType("全部类型");
    setMatrixDateOpen(false);setQuery("");setNotice("");setMatrixPage(1);setMatrixStatus("全部");
    setMatrixApplied({from:"",to:"",platform:"全部平台",site:"全部站点",type:"全部类型",query:""});
  };
  const applyMatrixFilters=(area="店铺矩阵")=>{
    if((matrixDateFrom&&!matrixDateTo)||(!matrixDateFrom&&matrixDateTo)){
      setMatrixDateOpen(true);setNotice("请选择完整的开始日期和结束日期，或者清空日期。");return;
    }
    if(matrixDateFrom&&matrixDateTo&&matrixDateFrom>matrixDateTo){
      setMatrixDateOpen(true);setNotice("开始日期不能晚于结束日期。");return;
    }
    setMatrixApplied({from:matrixDateFrom,to:matrixDateTo,platform:matrixPlatform,site:matrixSite,type:matrixType,query});
    setMatrixDateOpen(false);
    setMatrixPage(1);setAppliedExtra({...cockpitExtraFilters});setRiskPage(1);setNotice(area==="店铺矩阵"?"已按条件筛选授权店铺；经营指标按所选周期显示。":`已按条件筛选${area}。`);
  };

  const [notice, setNotice] = useState("");
  const [activeAction, setActiveAction] = useState<string | null>(null);
  const goalKey="shuomi:cockpit-demo-goals-v2:"+organizationId+":"+memberId;
  const [demoGoals, setDemoGoals] = useState<DemoGoal[]>(()=>{
    try{const saved:unknown=JSON.parse(sessionStorage.getItem(goalKey)||"[]");return Array.isArray(saved)?saved.filter((v):v is DemoGoal=>Boolean(v&&typeof v==="object"&&"name"in v&&"storeIds"in v&&Array.isArray(v.storeIds))):[]}catch{return []}
  });
  useEffect(()=>{try{const saved:unknown=JSON.parse(sessionStorage.getItem(goalKey)||"[]");setDemoGoals(Array.isArray(saved)?saved.filter((v):v is DemoGoal=>Boolean(v&&typeof v==="object"&&"name"in v&&"storeIds"in v&&Array.isArray(v.storeIds))):[])}catch{setDemoGoals([])}},[goalKey]);
  const matrixStores=bindingSummary.visible.filter(s=>Boolean(s.platformStoreId));
  const scenarioGoals:DemoGoal[]=organizationId==="SM-ENT-000001"&&memberId==="admin"?matrixStores.filter(s=>/^SIM-ADMIN-0[1-3]$/.test(s.id)).map(s=>({name:s.region+" 11月经营目标（演示）",metric:s.id.endsWith("02")?"销售额":"订单量",store:s.name,storeIds:[s.id],period:"每月",value:s.id.endsWith("01")?"4":s.id.endsWith("02")?"300":"10",currencyTargets:s.id.endsWith("02")?{CAD:"300"}:undefined,demoScenario:true})):[];
  const goalIdentity=(g:DemoGoal)=>g.id??(g.demoScenario?"seed:"+g.storeIds[0]:"legacy:"+g.name+":"+g.storeIds.join(","));
  const isActiveGoal=(g:DemoGoal)=>g.active??Boolean(g.demoScenario);
  const effectiveGoals=[...demoGoals,...scenarioGoals.filter(g=>!demoGoals.some(x=>goalIdentity(x)===goalIdentity(g)))].filter(g=>!g.deleted&&g.storeIds.every(id=>matrixStores.some(s=>s.id===id)));
  const [goalTab,setGoalTab]=useState("全部目标");
  const [goalEdit,setGoalEdit]=useState<DemoGoal|null>(null);
  const [goalDelete,setGoalDelete]=useState<DemoGoal|null>(null);
  const [goalStoreViewId,setGoalStoreViewId]=useState<string|null>(null);
  const [goalStoreSearch,setGoalStoreSearch]=useState("");
  const [goalStorePage,setGoalStorePage]=useState(1);
  const goalStoreView=goalStoreViewId?effectiveGoals.find(g=>goalIdentity(g)===goalStoreViewId):undefined;
  const goalViewStores=goalStoreView?matrixStores.filter(s=>goalStoreView.storeIds.includes(s.id)):[];
  const goalViewMatches=goalViewStores.filter(s=>[s.name,s.platform,s.region,s.type].join(" ").toLowerCase().includes(goalStoreSearch.trim().toLowerCase()));
  const goalViewPages=Math.max(1,Math.ceil(goalViewMatches.length/8)),goalViewCurrentPage=Math.min(goalStorePage,goalViewPages);
  const closeGoalStoreView=()=>setGoalStoreViewId(null);
  useEffect(()=>{setGoalStoreViewId(null);setGoalStoreSearch("");setGoalStorePage(1)},[pathname,goalKey]);
  useEffect(()=>{if(!goalStoreViewId)return;const close=(e:KeyboardEvent)=>{if(e.key==="Escape")setGoalStoreViewId(null)};window.addEventListener("keydown",close);return()=>window.removeEventListener("keydown",close)},[goalStoreViewId]);
  useEffect(()=>{if(!goalDelete)return;const close=(e:KeyboardEvent)=>{if(e.key==="Escape")setGoalDelete(null)};window.addEventListener("keydown",close);return()=>window.removeEventListener("keydown",close)},[goalDelete]);
  const [goalFilters,setGoalFilters]=useState({platform:"",site:"",type:""});
  const [goalApplied,setGoalApplied]=useState({platform:"",site:"",type:"",query:""});
  useEffect(()=>{setGoalTab("全部目标");setGoalEdit(null);setGoalDelete(null);setGoalFilters({platform:"",site:"",type:""});setGoalApplied({platform:"",site:"",type:"",query:""})},[goalKey]);
  const goalRows=effectiveGoals.filter(g=>(goalTab==="全部目标"||(goalTab==="已生效")===isActiveGoal(g))&&[g.name,g.metric,g.store].join(" ").toLowerCase().includes(goalApplied.query.toLowerCase())&&matrixStores.some(s=>g.storeIds.includes(s.id)&&(!goalApplied.platform||s.platform===goalApplied.platform)&&(!goalApplied.site||s.region===goalApplied.site)&&(!goalApplied.type||s.type===goalApplied.type)));
  const persistGoal=(g:DemoGoal)=>{const id=goalIdentity(g);const next=[...demoGoals.filter(x=>goalIdentity(x)!==id),{...g,id}];try{sessionStorage.setItem(goalKey,JSON.stringify(next));setDemoGoals(next);return true}catch{setNotice("目标保存失败，请重试。");return false}};
  const goalWindow=(g:DemoGoal)=>{if(g.period==="每月")return ["2026-11-01","2026-11-30"];const now=new Date();const day=new Date(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()));day.setUTCDate(day.getUTCDate()-((day.getUTCDay()+6)%7));const start=day.toISOString().slice(0,10);day.setUTCDate(day.getUTCDate()+6);return [start,day.toISOString().slice(0,10)]};
  const goalOrders=(g:DemoGoal)=>{const [from,to]=goalWindow(g);return scenarioOrders.filter(o=>g.storeIds.includes(o.storeId)&&o.created.slice(0,10)>=from&&o.created.slice(0,10)<=to)};
  const goalProgressFor=(g:DemoGoal)=>{if(!isActiveGoal(g))return null;const rows=goalOrders(g);if(!rows.length)return null;if(g.metric==="订单量")return Math.round(rows.length/Number(g.value)*100);const targets=Object.entries(g.currencyTargets??{});if(targets.length!==1)return null;const [currency,value]=targets[0];const prefix:Record<string,string>={USD:"US$",CAD:"CA$",GBP:"£"};if(!prefix[currency]||rows.some(o=>!o.amount.startsWith(prefix[currency])))return null;return Math.round(rows.reduce((n,o)=>n+Number(o.amount.replace(/[^0-9.]/g,"")),0)/Number(value)*100)};
  const activeGoalFor=(id:string)=>effectiveGoals.find(g=>isActiveGoal(g)&&g.storeIds.length===1&&g.storeIds.includes(id));
  // Task-center goal links open the verified goal's real editing view, not a generic landing page.
  useEffect(()=>{if(pathname!=="/workbench/overview/goals")return;
   const params=new URLSearchParams(typeof window==="undefined"?"":window.location.hash.split("?").slice(1).join("?"));
   const targetId=params.get("goalId");if(!targetId)return;
   const goal=effectiveGoals.find(item=>goalIdentity(item)===targetId&&isActiveGoal(item));
   if(!goal)return;
   setGoalTab("全部目标");setGoalApplied({platform:"",site:"",type:"",query:""});
   setGoalEdit(goal);setSelectedDetail(null);setActiveAction("调整目标");
  },[pathname,goalKey,effectiveGoals.map(g=>goalIdentity(g)).join(",")]);
  useEffect(()=>{if(pathname!=="/workbench/overview/goals")return;try{const id=sessionStorage.getItem(goalKey+":adjust");if(!id)return;const goal=effectiveGoals.find(g=>goalIdentity(g)===id&&isActiveGoal(g));if(goal){setGoalTab("全部目标");setGoalFilters({platform:"",site:"",type:""});setGoalApplied({platform:"",site:"",type:"",query:""});setGoalEdit(goal);setSelectedDetail(null);setActiveAction("调整目标");sessionStorage.removeItem(goalKey+":adjust")}}catch{}},[pathname,goalKey,effectiveGoals.map(g=>goalIdentity(g)).join(",")]);


  const scenarioOrders=pathname.startsWith("/workbench/overview/")?readDemoOrders(organizationId,matrixStores,observedTasks):[];
  const progress=goalProgressFor;
  const matrixProgress=(id:string)=>{const g=activeGoalFor(id);return g?progress(g):null};
  const matrixState=(s:typeof matrixStores[number]):string=>{const p=matrixProgress(s.id);return p===null?"待评估":p>=90?"正常":p>=50?"需关注":"异常"};
  type Risk={id:string;storeId:string;store:string;site:string;type:string;level:string;title:string;detail:string;metric:string;impact:string;kind:string;productId?:string};
  type RiskRecord=Risk&{firstAt:string;status:string;note:string};
  const riskKey="shuomi:cockpit-risks-v1:"+organizationId+":"+memberId;
  const readRisks=():Record<string,RiskRecord>=>{try{return JSON.parse(localStorage.getItem(riskKey)||"{}")||{}}catch{return {}}};
  const [riskHistory,setRiskHistory]=useState<Record<string,RiskRecord>>(readRisks);
  const [riskScope,setRiskScope]=useState(riskKey);
  const currentRisks=deriveLiveRisks(organizationId,memberId,matrixStores,scenarioOrders,demoGoals,observedTasks);
  const liveRiskSignature=JSON.stringify(currentRisks);
  useEffect(()=>{setRiskHistory(readRisks());setRiskScope(riskKey)},[riskKey]);
  useEffect(()=>{if(riskScope!==riskKey||!pathname.startsWith("/workbench/overview/")||!matrixStores.length)return;
    const live=JSON.parse(liveRiskSignature) as Risk[];
    setRiskHistory(old=>{const next={...old};for(const a of live){const previous=old[a.id];next[a.id]={...a,firstAt:previous?.status==="已恢复"?new Date().toISOString():previous?.firstAt??new Date().toISOString(),status:previous?.status==="处理中"?"处理中":"待处理",note:previous?.note??""};}
      for(const a of Object.values(old)){if(live.some(x=>x.id===a.id)||!matrixStores.some(s=>s.id===a.storeId))continue;
      const s=matrixStores.find(s=>s.id===a.storeId)!;
      const snap=observedTasks===undefined?readStoreProductSnapshot(organizationId,s.id,s.platformStoreId!)??buildAdminStoreSyncDemo(organizationId,s.id,s.platformStoreId!):buildAdminStoreSyncDemo(organizationId,s.id,s.platformStoreId!,observedTasks);
      const product=snap?.rows.find(r=>r.platformProductId===a.productId);
      const p=matrixProgress(a.storeId);
      if(!a.productId&&!activeGoalFor(a.storeId)){delete next[a.id];continue;}if(a.productId?(product?.platformStatus==="模拟已下架"||typeof product?.stock==="number"&&product.stock>5):p!==null&&p>=90)next[a.id]={...a,status:"已恢复"};
      }if(JSON.stringify(next)===JSON.stringify(old))return old;try{localStorage.setItem(riskKey,JSON.stringify(next))}catch{}return next});
  },[riskScope,riskKey,pathname,liveRiskSignature,matrixRevision,matrixStores.map(s=>s.id).join(","),effectiveGoals.map(g=>goalIdentity(g)+":"+isActiveGoal(g)).join(","),observedTasks]);
  const alerts:RiskRecord[]=riskScope===riskKey?Object.values({...riskHistory,...Object.fromEntries(currentRisks.map(a=>[a.id,{...a,firstAt:riskHistory[a.id]?.firstAt??"",status:riskHistory[a.id]?.status==="处理中"?"处理中":"待处理",note:riskHistory[a.id]?.note??""}]))}).filter(a=>matrixStores.some(s=>s.id===a.storeId)): [];
  const alertStates=Object.fromEntries(alerts.filter(a=>a.status!=="待处理").map(a=>[a.id,a.status]));
  const [appliedExtra,setAppliedExtra]=useState<Record<string,string>>({});
  const [riskPage,setRiskPage]=useState(1);
  const [riskCard,setRiskCard]=useState("全部");
  const [riskDetailId,setRiskDetailId]=useState<string|null>(null);
  const [adviceId,setAdviceId]=useState("");
  const adviceKey="shuomi:cockpit-advice-v1:"+organizationId+":"+memberId;
  const [adviceRecords,setAdviceRecords]=useState<Record<string,{status:string;note:string}>>({});
  useEffect(()=>{try{setAdviceRecords(JSON.parse(localStorage.getItem(adviceKey)||"{}"))}catch{setAdviceRecords({})}setAdviceId("");setRiskDetailId(null)},[adviceKey]);
  const matchExtra=(key:string,value:string)=>!appliedExtra[key]||appliedExtra[key].startsWith("全部")||appliedExtra[key]===value;
  const matchesDate=(date:string)=>{const day=date.slice(0,10);return (!matrixApplied.from||day>=matrixApplied.from)&&(!matrixApplied.to||day<=matrixApplied.to)};
  const filteredAlerts=alerts.filter(a=>(riskCard==="全部"||(riskCard==="高风险"?a.level==="高风险"&&a.status!=="已恢复":a.status===riskCard))&&(!matrixApplied.query||[a.title,a.store,a.detail].join(" ").toLowerCase().includes(matrixApplied.query.toLowerCase()))&&matchExtra("站点",a.site)&&matchExtra("店铺类型",a.type)&&matchExtra("平台","SHEIN")&&matchExtra("风险等级",a.level)&&matchExtra("处理状态",a.status)&&matchesDate(a.firstAt)).sort((a,b)=>Number(a.status==="已恢复")-Number(b.status==="已恢复")||["高风险","中风险","低风险"].indexOf(a.level)-["高风险","中风险","低风险"].indexOf(b.level));
  const riskPages=Math.max(1,Math.ceil(filteredAlerts.length/10)),riskCurrentPage=Math.min(riskPage,riskPages);
  const riskDetail=alerts.find(a=>a.id===riskDetailId);
  const recommendations=matrixStores.flatMap(s=>{const linked=alerts.filter(a=>a.storeId===s.id&&a.status!=="已恢复");const p=matrixProgress(s.id);if(!linked.length&&(p===null||p<100))return [];
    const stock=linked.find(a=>a.productId),goal=linked.find(a=>!a.productId);
    const g=activeGoalFor(s.id);
    const orders=g?goalOrders(g):scenarioOrders.filter(o=>o.storeId===s.id&&o.created.startsWith("2026-11-"));
    const actual=orders.reduce((n,o)=>n+Number(o.amount.replace(/[^0-9.]/g,"")),0);
    const title=stock&&goal?"优先补足库存并改善订单进度":stock?"核实并补充可售库存":goal?"改善经营目标进度":"复盘已达成的经营目标";
    const steps=stock?["核实商品可售库存及补货周期","确认补货能力后再扩大销售","复查订单与库存，避免超卖"]:goal?["核对当前订单及商品表现",g?.metric==="销售额"?"评估销售缺口 "+Math.max(0,Number(Object.values(g.currencyTargets??{})[0])-actual).toFixed(2)+" "+Object.keys(g.currencyTargets??{})[0]:"核对剩余订单目标","制定可执行的销售计划并复查进度"]:["复盘已成交商品及订单表现","核实利润成本后再制定下周期目标"];
    return [{id:s.id,store:s,linked,title,steps,priority:linked.some(a=>a.level==="高风险")?"高":linked.length?"中":"低",status:adviceRecords[s.id]?.status??"待执行",at:linked[0]?.firstAt??orders.map(o=>o.created).sort().at(-1)??"",evidence:linked.length?linked.map(a=>a.metric+" · "+a.detail):["订单目标完成 "+p+"% · "+orders.length+" 单"],route:stock?"/workbench/store-products":"/workbench/overview/goals"}];
  });
  const filteredAdvice=recommendations.filter(a=>(!matrixApplied.query||[a.title,a.store.name,...a.evidence].join(" ").toLowerCase().includes(matrixApplied.query.toLowerCase()))&&matchExtra("平台",a.store.platform)&&matchExtra("站点",a.store.region)&&matchExtra("店铺类型",a.store.type)&&matchExtra("优先级",a.priority)&&matchExtra("处理状态",a.status)&&matchesDate(a.at)).sort((a,b)=>["高","中","低"].indexOf(a.priority)-["高","中","低"].indexOf(b.priority));
  useEffect(()=>{setAdviceHandoffError("")},[pathname,adviceKey]);
  useEffect(()=>{if(pathname!=="/workbench/overview/advice"||!adviceId)return;Array.from(document.querySelectorAll<HTMLElement>("[data-advice-id]")).find(el=>el.dataset.adviceId===adviceId)?.scrollIntoView({block:"nearest"})},[pathname,adviceId,filteredAdvice.length]);
  const [adviceHandoffError,setAdviceHandoffError]=useState("");
  const openAdviceChat=(a:typeof recommendations[number])=>{
    setAdviceHandoffError("");
    try{
      const g=activeGoalFor(a.store.id);
      const goal=g?g.name+" · "+g.metric+" · "+goalWindow(g).join(" 至 ")+" · 目标 "+(g.metric==="订单量"?g.value:Object.entries(g.currencyTargets??{}).map(([currency,value])=>value+" "+currency).join("、"))+" · 完成 "+(matrixProgress(a.store.id)??"待核实")+"%":"未取得生效的经营目标";
      const progressValue=matrixProgress(a.store.id),rows=g?goalOrders(g):[],inventory=a.linked.filter(r=>r.productId);
      const metrics=[...(progressValue!==null&&g?[{label:"目标完成率",value:progressValue+"%",detail:g.period+"经营目标",risk:progressValue<90}]:[]),...(g?.metric==="订单量"&&progressValue!==null?[{label:"订单完成情况",value:rows.length+" / "+g.value+" 单",detail:rows.length<Number(g.value)?"距离目标还差 "+(Number(g.value)-rows.length)+" 单":"目标已达成",risk:progressValue<90}]:g?.metric==="销售额"&&progressValue!==null?[{label:"销售额完成情况",value:(a.linked.find(r=>!r.productId)?.metric??(rows[0]?.amount.match(/^[^0-9]+/)?.[0]??"")+rows.reduce((n,o)=>n+Number(o.amount.replace(/[^0-9.]/g,"")),0).toFixed(2)+" / "+Object.values(g.currencyTargets??{})[0]),risk:progressValue<90}]:[]),...inventory.map(r=>({label:"预警商品库存",value:r.metric,detail:r.detail,risk:true}))];
      router.push(cockpitAdvicePath(organizationId,memberId,{metrics,storeId:a.store.id,storeName:a.store.name,title:a.title,scope:[a.store.name,a.store.platform,a.store.region,a.store.type].join(" · "),capturedAt:new Date().toISOString(),goal,evidence:a.evidence,steps:a.steps,risks:a.linked.map(r=>({id:r.id,title:r.title,productId:r.productId}))}));
    }catch{setAdviceHandoffError("无法保存经营依据，请检查浏览器存储后重试。")}
  };
  useEffect(()=>{if(pathname==="/workbench/overview/advice"){try{const id=sessionStorage.getItem(adviceKey+":selection");if(id){setAdviceId(id);sessionStorage.removeItem(adviceKey+":selection")}}catch{}}setRiskDetailId(null);setRiskCard("全部");if(pathname==="/workbench/overview/alerts")try{const id=sessionStorage.getItem(adviceKey+":risk");if(id){setRiskDetailId(id);sessionStorage.removeItem(adviceKey+":risk")}}catch{}setAppliedExtra({});setRiskPage(1);setQuery("");setMatrixApplied({from:"",to:"",platform:"全部平台",site:"全部站点",type:"全部类型",query:""});setCockpitExtraFilters({})},[pathname,adviceKey]);
  useEffect(()=>{if(!riskDetailId)return;const close=(e:KeyboardEvent)=>{if(e.key==="Escape")setRiskDetailId(null)};window.addEventListener("keydown",close);return()=>window.removeEventListener("keydown",close)},[riskDetailId]);
  const [matrixDetailId,setMatrixDetailId]=useState<string|null>(null);
  const matrixDetail=matrixStores.find(s=>s.id===matrixDetailId);
  useEffect(()=>{if(!matrixDetailId)return;const escape=(e:KeyboardEvent)=>{if(e.key==="Escape")setMatrixDetailId(null)};window.addEventListener("keydown",escape);return()=>window.removeEventListener("keydown",escape)},[matrixDetailId]);
  useEffect(()=>{setMatrixDetailId(null)},[pathname,organizationId,memberId]);
  const matrixScope=matrixStores.filter(s=>(matrixApplied.platform==="全部平台"||s.platform===matrixApplied.platform)&&(matrixApplied.site==="全部站点"||s.region===matrixApplied.site)&&(matrixApplied.type==="全部类型"||s.type===matrixApplied.type));
  const matrixMatches=matrixScope.filter(s=>(matrixStatus==="全部"||matrixState(s)===matrixStatus)&&[s.name,s.region,s.platform].join(" ").toLowerCase().includes(matrixApplied.query.trim().toLowerCase()));
  const matrixPages=Math.max(1,Math.ceil(matrixMatches.length/10));const matrixCurrentPage=Math.min(matrixPage,matrixPages);
  const matrixRows=matrixMatches.slice((matrixCurrentPage-1)*10,matrixCurrentPage*10);
  void matrixRevision;
  const matrixOrders=scenarioOrders;
  const matrixFacts=(id:string)=>{const all=matrixOrders.filter(o=>o.storeId===id);if(!all.length)return null;const rows=all.filter(o=>{const date=new Date(o.created).toLocaleDateString("sv-SE");return (!matrixApplied.from||date>=matrixApplied.from)&&(!matrixApplied.to||date<=matrixApplied.to)});const amounts=rows.map(o=>/^(?:US\$|CA\$|£)([\d,]+(?:\.\d+)?)$/.exec(o.amount));const total=amounts.every(Boolean)?amounts.reduce((sum,m)=>sum+Math.round(Number(m![1].replace(/,/g,""))*100),0):null;return {count:rows.length,amount:total===null?"—":(id.endsWith("02")?"CA$":id.endsWith("03")?"£":"US$")+(total/100).toFixed(2),rows}};
  const matrixSnapshot=(s:typeof matrixStores[number])=>{if(observedTasks!==undefined)return buildAdminStoreSyncDemo(organizationId,s.id,s.platformStoreId!,observedTasks);const saved=readStoreProductSnapshot(organizationId,s.id,s.platformStoreId!);return saved?.simulated&&saved.rows.some(r=>r.platformProductId==="SIM-SHEIN-ADMIN-01-B00008GKD3")?buildAdminStoreSyncDemo(organizationId,s.id,s.platformStoreId!):saved??buildAdminStoreSyncDemo(organizationId,s.id,s.platformStoreId!)};
  const [demoDrafts, setDemoDrafts] = useState<DemoDraft[]>([]);
  const [selectedDetail, setSelectedDetail] = useState<DemoDetail | null>(null);
  const [agentCategory, setAgentCategory] = useState("全部");
  const publishedAgents=useAdminDemoReleases("agentProducts");
  const managedAgentNames=readAdminDemoManagedNames("agentProducts");
  const [publishedAgentDetail,setPublishedAgentDetail]=useState<AdminDemoRelease|null>(null);
  const [agentStatus, setAgentStatus] = useState("全部");
  const [enabledShowcaseAgents, setEnabledShowcaseAgents] = useState<string[]>(()=>readShowcaseEnabledAgents(organizationId));
  useEffect(()=>{setEnabledShowcaseAgents(readShowcaseEnabledAgents(organizationId));const changed=(event:Event)=>{if((event as CustomEvent<{organizationId:string}>).detail?.organizationId===organizationId)setEnabledShowcaseAgents(readShowcaseEnabledAgents(organizationId))};window.addEventListener(showcaseAgentStateChanged,changed);return()=>window.removeEventListener(showcaseAgentStateChanged,changed)},[organizationId]);
    const [showcaseDialog, setShowcaseDialog] = useState<AgentPreviewDialog | null>(null);
  const spec = pages[pathname];
  const page: PageSpec = spec ?? {section: "未登记入口",title: "不可用",description: "页面未登记"};
  const rows = useMemo(() => [...(page.rows ?? []), ...demoDrafts.filter(d => (d.kind === "project" && pathname.startsWith("/workbench/ai/projects")) || (d.kind === "knowledge" && pathname.startsWith("/workbench/ai/knowledge")) || (d.kind === "skill" && pathname.startsWith("/workbench/agents/skills"))).map(d => ({title:d.name,detail:d.description || `关联店铺：${d.store} · 当前演示草稿`,state:"草稿",value:"本次演示新增"}))].filter(row => `${row.title} ${row.detail} ${row.state ?? ""}`.toLowerCase().includes(query.toLowerCase())), [page.rows, query, demoDrafts, pathname]);
  const chooseAction = (label: string) => {
    if (label.startsWith("筛选") || label.startsWith("搜索")) return;
    if (label === "查看原预警") { navigateInline("/workbench/overview/alerts?preview=1"); return; }
    if (label.includes("导出")) {
      const cell = (v: string | undefined) => { const raw=String(v ?? ""); const safe=/^[=+\-@\t\r]/.test(raw) ? "'" + raw : raw; return '"' + safe.replace(/"/g, '""') + '"'; };
      const data = [["名称","说明","数值","状态"], ...rows.map(row => [row.title,row.detail,row.value ?? "",row.state ?? ""])];
      const blob = new Blob(["\uFEFF" + data.map(row => row.map(cell).join(",")).join("\r\n")], {type:"text/csv;charset=utf-8"});
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "shuomi-demo-records.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setNotice("已导出当前可见的演示记录，不包含真实业务数据。");
      return;
    }
    setNotice("");
    setSelectedDetail(null);
    setActiveAction(label);
  };
  const closeAction = () => { setActiveAction(null); setSelectedDetail(null); setGoalEdit(null); };
  const viewDetail = (detail: DemoDetail) => { setNotice(""); setSelectedDetail(detail); setActiveAction("查看详情"); };
  const createDraft = (draft: DemoDraft) => {
    setDemoDrafts(current => [...current, draft]);
    closeAction();
    setNotice(`已添加「${draft.name}」演示草稿，未提交真实业务后台。`);
  };
  const createGoal = (goal: DemoGoal) => {
    const next:DemoGoal=goalEdit?{...goal,id:goalIdentity(goalEdit),active:isActiveGoal(goalEdit),demoScenario:goalEdit.demoScenario}:{...goal,id:"goal:"+Date.now()+":"+Math.random().toString(36).slice(2),active:false};
    if(persistGoal(next)){closeAction();setGoalTab("全部目标");setNotice(goalEdit?"目标已调整，经营指标将重新计算。":"已添加目标草稿，可在列表启用；未提交正式业务数据。")}
  };

  if (pathname.startsWith("/workbench/agents/custom")) return <ShowcaseAgentCustomization pathname={pathname} navigate={router.push} organizationId={organizationId} memberId={memberId} />;
  if (pathname === "/workbench/tools") return <ShowcaseToolHome navigate={router.push} />;
  if (pathname === "/workbench/tools/official" || pathname === "/workbench/tools/mine") return <ShowcaseToolMarket key={organizationId+"::"+memberId+"::"+pathname} pathname={pathname} navigate={router.push} organizationId={organizationId} memberId={memberId} />;
  if (pathname.startsWith("/workbench/tools/custom")) return <ShowcaseToolCustomization pathname={pathname} navigate={router.push} organizationId={organizationId} memberId={memberId} />;
  if(isMySupplyPath(pathname))return <ShowcaseMySupply key={organizationId+"::"+memberId+"::"+pathname} organizationId={organizationId} memberId={memberId} pathname={pathname} navigate={router.push}/>;
  if(pathname==="/workbench/data")return <ModuleHomeOverview kind="data" title="让数据成为可调用、可管理、可复用的业务资产" description="从数据市场选择具体服务，在服务详情中管理 API 接入，并将获取的数据统一保存到我的数据。" entries={[{title:"数据市场",description:"按数据类型选择具体服务，在服务详情中查看数据范围和 API 接入方式。",tag:"数据发现与调用",action:"浏览数据市场",path:"/workbench/data/market"},{title:"我的数据",description:"管理采集批次与数据集，按需求筛选、导出或转入商品适配。",tag:"资产与批次",action:"查看我的数据",path:"/workbench/data/mine"}]} steps={[["01","选择数据服务","按业务场景筛选数据类型，确定数据来源及适用范围。"],["02","核对字段与计费","核对字段、更新方式与计费规则，确认是否满足实际需求。"],["03","配置与调用","按授权完成配置及接口测试，根据返回结果检查可用性。"],["04","保存并复用","将数据保存到「我的数据」，便于后续处理、适配及复用。"]]} flowTitle="如何开始使用" flowDescription="从选择数据到授权调用、批次管理与后续复用，明确每一步操作。" notes={[["数据流转","数据服务如何协同","数据市场负责发现及调用服务，我的数据负责批次管理、下载、商品适配和复用。"],["计费与安全","调用前明确计费与权限","在具体服务中核对字段范围、计费方式、额度和调用记录，妥善保管 API 密钥。"]]} navigate={href=>navigateInline(href+"?preview=1")}/>;
  if (pathname === "/workbench/services" || pathname === "/workbench/services/market" || pathname === "/workbench/services/mine" || pathname === "/workbench/services/join") return <ShowcaseEcologyServices key={organizationId+"::"+memberId} pathname={pathname} navigate={router.push} organizationId={organizationId} memberId={memberId} />;
  if (pathname === "/workbench/listing") return <ListingOverview showTabs={false} navigate={onSectionSelect} tabNavigation={tabNavigation} />;
  if (pathname === "/workbench/listing/waiting") return <ShowcaseListingStage stage="waiting" organizationId={organizationId} memberId={memberId} tabNavigation={tabNavigation} />;
  if (pathname === "/workbench/listing/missing") return <ShowcaseListingStage stage="missing" organizationId={organizationId} memberId={memberId} tabNavigation={tabNavigation} />;
  if (pathname === "/workbench/listing/review") return <ShowcaseListingStage stage="review" organizationId={organizationId} memberId={memberId} tabNavigation={tabNavigation} />;
  if (pathname === "/workbench/account/profile" || pathname === "/workbench/account/profile/settings") return <AccountProfilePreview key={pathname+"-"+organizationId+"-"+memberId} pathname={pathname} organizationId={organizationId} memberId={memberId} />;
  if (pathname === "/workbench/listing/uploaded") return <ShowcaseUploadedPreview organizationId={organizationId} memberId={memberId} tabNavigation={tabNavigation} />;
  if (pathname.startsWith("/workbench/account/organization") || pathname.startsWith("/workbench/account/referrals")) return <ShowcaseAccountSuite key={pathname+"-"+organizationId+"-"+memberId} pathname={pathname} memberId={memberId} organizationId={organizationId} organizationName={organizationName} />;
  if (pathname === "/workbench/agents/skills" || ["/workbench/agents/skills/official", "/workbench/agents/skills/mine", "/workbench/agents/skills/team","/workbench/agents/skills/archived"].includes(pathname)) return <ShowcaseSkillLibrary pathname={pathname} organizationId={organizationId} memberId={memberId} onSectionSelect={onSectionSelect} tabNavigation={tabNavigation} />;
  if (["/workbench/ai/tasks","/workbench/ai/tasks/evaluating","/workbench/ai/tasks/pending","/workbench/ai/tasks/running","/workbench/ai/tasks/completed","/workbench/ai/tasks/errors","/workbench/ai/tasks/paused","/workbench/ai/tasks/stopped","/workbench/ai/tasks/scheduled","/workbench/ai/tasks/archived"].includes(pathname)) return <ShowcaseTaskCenter key={organizationId+"::"+memberId} organizationId={organizationId} memberId={memberId} pathname={pathname} navigate={href=>{if(sectionForPath(href.split("?")[0])==="tasks")onSectionSelect(href);else navigateInline(href)}} tabNavigation={tabNavigation} />;
  if(pathname==="/workbench/store-purchases")return <ShowcasePurchaseManagement key={organizationId+"::"+memberId} organizationId={organizationId} memberId={memberId} administrator={organizationAdmin}/>;
  if (["/workbench/store-center","/workbench/stores","/workbench/store-products","/workbench/store-orders"].includes(pathname) || pathname.startsWith("/workbench/store-orders/")) return <ShowcaseStoreCenter key={organizationId+"::"+memberId} pathname={pathname} navigate={router.push} memberId={memberId} organizationId={organizationId} />;
  if (pathname === "/workbench/ai/projects" || ["/active","/recent","/templates","/archived","/mine"].some(suffix=>pathname === "/workbench/ai/projects"+suffix)) return <ShowcaseProjectCenter key={pathname} pathname={pathname} onSectionSelect={onSectionSelect} tabNavigation={tabNavigation} organizationId={organizationId} memberId={memberId} />;
  if (pathname === "/workbench/supply/official") return <ShowcaseOwnedMarket/>;
  if (pathname === "/workbench/supply/selected") return <ShowcaseSelectedMarket organizationId={organizationId} memberId={memberId}/>;
  if (pathname === "/workbench/ai/reports" || ["/all","/favorites","/recent","/deleted","/archived"].some(suffix=>pathname === "/workbench/ai/reports"+suffix)) return <ShowcaseReportCenter pathname={pathname} organizationId={organizationId} memberId={memberId} tabNavigation={tabNavigation}/>;
  if (hasRouteDetailPreview(pathname)) return <RouteDetailPreview pathname={pathname} organizationId={organizationId} memberId={memberId} tabNavigation={tabNavigation} />;
  if (pathname === "/workbench/ai/chat") return <div data-chat-page className={`${styles.page} ${styles.chatLandingPreview}`}>
    {notice ? <div className={styles.notice} role="status"><span>{notice}</span><button onClick={() => setNotice("")}>×</button></div> : null}
    <header data-chat-page-intro className={styles.header}><div><div className={styles.breadcrumb}>AI工作台 / 硕米Chat</div><h1>硕米Chat</h1><p>发起新会话、继续历史工作、收藏重要成果，协同业务资料与智能执行。</p></div></header>
    <ChatNewPreview key={organizationId+"::"+memberId+"::"+(typeof window==="undefined"?"":window.location.hash)} organizationId={organizationId} memberId={memberId}/>
  </div>;

  // Never invent a generic page for a route that no longer has a supported showcase screen.
  // Dedicated business components are dispatched above; the generic renderer below
  // is reserved exclusively for explicitly maintained PageSpec entries.
  if (!spec) return <section className={styles.page} role="status" aria-label="无效业务入口" data-invalid-showcase-route={pathname}>
    <header className={styles.header}><div><div className={styles.breadcrumb}>硕米智能引擎 / 入口核验</div><h1>当前入口未接入演示业务页面</h1><p>该地址可能来自旧版本或已经迁移的业务入口。系统不会自动生成替代页面，以免误导操作。</p></div></header>
    <section className={styles.unavailable}><strong>未登记的页面：{pathname}</strong><p>请从左侧已确认的菜单重新进入；如果由项目或任务跳转到这里，请返回并检查该任务的业务来源。</p><button className={styles.primary} type="button" onClick={()=>router.push("/workbench")}>返回运营驾驶舱</button></section>
  </section>;
  const cockpitLayouts = ["goals", "storeMatrix", "alerts", "advice"];
  const isCockpitPreview = cockpitLayouts.includes(page.layout ?? "");
  const aiWorkbenchLayouts = ["ai"];
  const isAiWorkbenchPreview = aiWorkbenchLayouts.includes(page.layout ?? "");
  const unifiedArea = pathname === "/workbench/data" ? "data" : pathname === "/workbench/store-center" ? "stores" : pathname === "/workbench/plans" ? "plans" : pathname.startsWith("/workbench/account") ? "account" : undefined;

  const cockpitDatePicker = (<div className={styles.matrixTimePicker}>
         <button type="button" aria-label="选择统计时间" aria-expanded={matrixDateOpen} className={styles.matrixTimeTrigger} onClick={()=>setMatrixDateOpen(open=>!open)}>{matrixDateFrom&&matrixDateTo?`${matrixDateFrom} 至 ${matrixDateTo}`:"全部时间"}</button>
         {matrixDateOpen?<div className={styles.matrixDatePopover} role="group" aria-label="自定义统计时间">
           <div className={styles.matrixDateRange}><label>开始日期<input type="date" aria-label="统计开始日期" value={matrixDateFrom} max={matrixDateTo||undefined} onChange={event=>setMatrixDateFrom(event.target.value)}/></label><label>结束日期<input type="date" aria-label="统计结束日期" value={matrixDateTo} min={matrixDateFrom||undefined} onChange={event=>setMatrixDateTo(event.target.value)}/></label><button type="button" className={styles.primary} onClick={()=>{if(matrixDateFrom&&matrixDateTo&&matrixDateFrom<=matrixDateTo){setMatrixDateOpen(false);setNotice("")}else setNotice("请选择正确的开始和结束日期。")}}>确定日期</button><button type="button" onClick={()=>{setMatrixDateFrom("");setMatrixDateTo("");setMatrixDateOpen(false);setNotice("")}}>清空日期</button></div>
         </div>:null}
       </div>);
  return <div data-intelligent-market={["agents", "agentMarket", "agentMine"].includes(page.layout ?? "") ? page.layout : undefined} data-commerce-unified={unifiedArea} data-library-hub={page.layout === "libraryHub" ? pathname.split("/").at(-1) : undefined} className={`${styles.page} ${isCockpitPreview ? styles.cockpitPreview : ""} ${isAiWorkbenchPreview ? styles.aiWorkbenchPreview : ""} ${page.layout === "goals" ? styles.goalsPreview : ""} ${page.layout === "storeMatrix" ? styles.storeMatrixPreview : ""} ${page.layout === "libraryHub" ? styles.libraryHubPreview : ""} ${pathname.startsWith("/workbench/supply") ? styles.supplyPreview : ""} ${page.layout === "tasks" ? styles.tasksPreview : ""} ${["agents", "agentMarket", "agentMine"].includes(page.layout ?? "") ? styles.agentsPreview : ""} ${page.layout === "agentMarket" ? styles.agentMarketReference : ""}`}>
    {notice ? <div className={styles.notice} role="status"><span>{notice}</span><button onClick={() => setNotice("")} aria-label="关闭提示">×</button></div> : null}
    {activeAction ? <ShowcaseActionDialog action={activeAction} detail={selectedDetail} onClose={closeAction} initialGoal={goalEdit??undefined} onCreateGoal={createGoal} onCreateDraft={createDraft} stores={bindingSummary.visible} /> : null}
    {showcaseDialog ? <ShowcaseAgentDialog key={`${showcaseDialog.kind}:${showcaseDialog.title}`} organizationId={organizationId} memberId={memberId} administrator={organizationAdmin} dialog={showcaseDialog} onClose={() => setShowcaseDialog(null)} onSaveModel={(title,model) => { if(!saveShowcaseAgentModelPreference(organizationId,memberId,title,model)){setShowcaseDialog(null);setNotice(`${title}：本地演示模型选择保存失败，请重试。`);return;} setShowcaseDialog(null); setNotice(`${title}：已保存本地演示模型选择，不影响正式工作台配置。`); }} onSaveTemplate={(title,configuration)=>{try{window.sessionStorage.setItem("shuomi:demo-agent-template-v2:"+organizationId+":"+memberId+":"+title,JSON.stringify(configuration));}catch{}setShowcaseDialog(null);setNotice(`${title}：演示配置已保存为模板，可在已适配业务流程中参考；尚未创建真实任务。`);}} /> : null}
    {page.layout === "agentMine" ? <>
      <header className={styles.header}><div><div className={styles.breadcrumb}>智能市场 / 我的智能体</div><h1>我的智能体</h1><p>管理已启用的智能体，查看运行状态并快速进入使用。</p></div><button className={styles.primary} onClick={() => navigateInline("/workbench/agents/market?preview=1")}>前往智能体市场</button></header>
      <div className={styles.agentMineToolbar}><strong>已启用智能体 {enabledShowcaseAgents.length}</strong>{[`全部 2`, `运行中 ${enabledShowcaseAgents.length}`, `已停用 ${2 - enabledShowcaseAgents.length}`].map((value, i) => <button className={(agentStatus === ["全部", "运行中", "已停用"][i] ? styles.agentCategoryActive : "")} key={value} onClick={() => setAgentStatus(["全部", "运行中", "已停用"][i])}>{value}</button>)}<input placeholder="输入智能体名称或关键词…" value={query} onChange={event => setQuery(event.target.value)}/><button className={styles.primary} onClick={() => chooseAction("搜索智能体")}>搜索</button><button onClick={() => { setQuery(""); setAgentStatus("全部"); }}>重置</button></div>
      <section className={styles.agentMine}>{[["商品优化智能体", "优化标题、卖点、属性、描述及图片内容，生成适合平台发布的商品资料。", ["标题优化", "卖点生成", "属性完善", "商品描述", "图片优化"], "使用范围：刊登管理 · 已适配商品", "商品优化智能体", "优化标题、卖点、属性和图片，完善发布资料", "已适配的商品", "标题 · 描述 · 图片 · 知识库", "优化后的商品内容与图片"], ["POD刊登智能体", "生成POD商品标题、卖点、描述与刊登资料，辅助快速完成平台上架。", ["POD资料", "标题生成", "卖点生成", "快速刊登"], "使用范围：已适配的POD商品", "POD刊登智能体", "整理POD图文及贴图素材，完成商品刊登配置", "已适配的POD商品", "图片 · 技能 · 知识库 · 刊登", "POD图文与刊登资料"]].filter(item => `${item[0]} ${item[1]}`.includes(query) && (agentStatus === "全部" || (agentStatus === "已停用" ? !enabledShowcaseAgents.includes(item[0] as string) : enabledShowcaseAgents.includes(item[0] as string)))).map(([title, description, tags, scope, detailTitle, detailDescription, applicable, core, result]) => <article key={title as string}><section><h2>{title as string}</h2><p>{description as string}</p><div className={styles.agentTags}>{(tags as string[]).map(tag => <span key={tag}>{tag}</span>)}</div><small>{scope as string}</small><footer><b>{enabledShowcaseAgents.includes(title as string) ? "● 运行中" : "● 已停用"}</b><button onClick={() => setShowcaseDialog({kind: "model", title: title as string, model: readShowcaseAgentModelPreference(organizationId,memberId,title as string)})}>模型设置</button><button onClick={() => setShowcaseDialog({kind:"use",title:title as string})}>进入使用</button></footer></section><aside><h3>{detailTitle as string}</h3><p>{detailDescription as string}</p><dl><div><dt>适用范围</dt><dd>{applicable as string}</dd></div><div><dt>核心能力</dt><dd>{core as string}</dd></div><div><dt>结果形式</dt><dd>{result as string}</dd></div></dl></aside></article>)}</section>
    </> : page.layout === "agentMarket" ? <>
      <header className={styles.header}><div><div className={styles.breadcrumb}>智能市场 / 智能体市场</div><h1>智能体市场</h1><p>选择适合业务场景的智能体，逐步打造属于自己的 AI 电商团队。</p></div><button className={styles.primary} onClick={() => navigateInline("/workbench/agents/mine?preview=1")}>我的智能体</button></header>
      <section className={styles.agentMarket}><header><div><h2>智能体列表</h2><p>按分类查找适合业务的智能体，查看介绍后按需启用。</p></div></header><div className={styles.agentFilters}>{["全部", ...new Set(["商品", "选品", "运营", "广告", "客服", "数据",...publishedAgents.map(x=>x.fields[0]).filter(Boolean)])].map(category => <button className={agentCategory === category ? styles.agentCategoryActive : ""} key={category} onClick={() => setAgentCategory(category)}>{category}</button>)}<input placeholder="输入智能体名称或关键词…" value={query} onChange={event => setQuery(event.target.value)}/><button className={styles.primary} onClick={() => chooseAction("搜索智能体")}>搜索</button><button onClick={() => { setAgentCategory("全部"); setQuery(""); }}>重置</button></div><div className={styles.agentCards}>{publishedAgents.filter(item=>!["商品优化智能体","POD刊登智能体","AI选品智能体","智能定价智能体","店铺运营智能体","广告优化智能体","AI客服智能体","数据分析智能体"].includes(item.name)&&(item.name+" "+item.description+" "+item.fields.join(" ")).includes(query)&&(agentCategory==="全部"||(item.name+" "+item.fields.join(" ")).includes(agentCategory))).map(item=><article key={"admin:"+item.id} style={{"--accent":"#7367f0"} as React.CSSProperties}><h3>{item.name}</h3><p>{item.description}</p><div><span>V{item.version}</span>{item.fields.slice(0,2).filter(Boolean).map((x,i)=><span key={i}>{x}</span>)}</div><footer><span className={styles.agentMarketStatus}>目录已发布</span><button onClick={()=>setPublishedAgentDetail(item)}>介绍</button></footer></article>)}{[["商品优化智能体", "围绕商品标题、描述及图片内容，辅助整理适合平台发布的商品资料。", "商品优化", "视觉内容", "未启用", "#62a9ff", "可启用"], ["POD刊登智能体", "围绕POD图片、文案与贴图素材，辅助完成商品刊登前的内容配置。", "POD刊登", "图片流程", "未启用", "#4fd1bd", "可启用"], ["AI选品智能体", "规划结合商品趋势与利润因素，帮助梳理值得进一步验证的选品方向。", "选品分析", "利润评估", "开发中", "#ad8aff", "开发中"], ["智能定价智能体", "规划参考成本、费用和利润目标，辅助检查定价空间与经营风险。", "成本核算", "定价建议", "开发中", "#f4bf64", "开发中"], ["店铺运营智能体", "规划分析店铺经营表现与异常，帮助整理待改进问题和运营建议。", "经营诊断", "运营建议", "开发中", "#4dc7dc", "开发中"], ["广告优化智能体", "规划对照广告投入与实际效果，辅助复盘投放表现和预算使用。", "广告分析", "预算优化", "开发中", "#f4bf64", "开发中"], ["AI客服智能体", "规划整理常见咨询和售后问题，辅助准备回复内容与处理建议。", "智能回复", "客服支持", "开发中", "#f38eb3", "开发中"], ["数据分析智能体", "规划汇总店铺数据与经营指标，帮助发现变化趋势和异常线索。", "数据分析", "经营预警", "开发中", "#62a9ff", "开发中"]].filter(([title, body, tag1, tag2]) => (!managedAgentNames.has(title)||publishedAgents.some(item=>item.name===title)) && `${title} ${body} ${tag1} ${tag2}`.includes(query) && (agentCategory === "全部" || `${title} ${tag1} ${tag2}`.includes(agentCategory))).map(([title, body, tag1, tag2, status, accent, action]) => {const release=publishedAgents.find(item=>item.name===title);return <article key={title} style={{ "--accent": accent } as React.CSSProperties}><h3>{title}</h3><p>{release?.description||body}</p><div><span>{tag1}</span><span>{tag2}</span>{release&&<span>V{release.version}</span>}</div>{action === "可启用" ? <footer><span className={styles.agentMarketStatus}>{enabledShowcaseAgents.includes(title) ? "已启用" : "未启用"}</span><button onClick={() => { const enabled = enabledShowcaseAgents.includes(title); setEnabledShowcaseAgents(previous => { const next = enabled ? previous.filter(item => item !== title) : [...previous, title]; saveShowcaseEnabledAgents(organizationId,next); return next; }); setNotice(`${title}：已在当前演示中${enabled ? "停用" : "启用"}，可前往「我的智能体」查看；不会修改真实账户。`); }}>{enabledShowcaseAgents.includes(title) ? "停用" : "启用"}</button><button onClick={() => setShowcaseDialog({kind: "introduction", title, description: release?.description||body, tags: [tag1, tag2], status: enabledShowcaseAgents.includes(title) ? "已启用" : status})}>介绍</button></footer> : <small>{status}</small>}</article>})}</div></section>
{publishedAgentDetail&&<div style={{position:"fixed",inset:0,zIndex:1000,display:"grid",placeItems:"center",background:"#14152899",padding:20}} onMouseDown={e=>{if(e.target===e.currentTarget)setPublishedAgentDetail(null)}}><section role="dialog" aria-modal="true" aria-label="发布智能体介绍" className={styles.agentMarket} style={{width:"min(680px,100%)",maxHeight:"85vh",overflow:"auto",padding:24}}><header><div><h2>{publishedAgentDetail.name} · V{publishedAgentDetail.version}</h2><p>硕米管理端发布 · 本地演示</p></div><button aria-label="关闭" onClick={()=>setPublishedAgentDetail(null)}>×</button></header><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{publishedAgentDetail.description}</p><p>本记录未绑定可执行的智能体能力，不会自动授权或调用模型。</p><button className={styles.primary} onClick={()=>setPublishedAgentDetail(null)}>关闭</button></section></div>}    </> : page.layout === "advice" ? <>
      <header className={styles.header}><div><div className={styles.breadcrumb}>运营驾驶舱 / 经营建议</div><h1>经营建议</h1><p>根据店铺经营数据及关联预警提供经营分析与建议。</p></div></header>
      <section className={styles.cockpitUnifiedPanel}><div className={styles.cockpitUnifiedFilters} data-cockpit-filter="advice" style={{display:"grid",gridTemplateColumns:"minmax(0,2fr) minmax(0,1.22fr) repeat(4,minmax(0,1fr)) 70px 70px",gridTemplateRows:"40px",alignItems:"center",gap:"8px",width:"100%",boxSizing:"border-box"}}><input type="search" aria-label="搜索经营建议" placeholder="搜索建议、预警或店铺" value={query} onChange={event=>setQuery(event.target.value)}/>{cockpitDatePicker}{([["平台",["全部平台","SHEIN"]],["站点",["全部站点",...Array.from(new Set(matrixStores.map(s=>s.region)))]],["店铺类型",["全部类型",...Array.from(new Set(matrixStores.map(s=>s.type)))]],["优先级",["全部优先级","高","中","低"]]] as [string,string[]][]).map(([name,items])=><select key={name} aria-label={name} value={cockpitExtraFilters[name]??items[0]} onChange={event=>setCockpitExtraFilters(old=>({...old,[name]:event.target.value}))}>{items.map(option=><option key={option}>{option}</option>)}</select>)}<button type="button" onClick={resetCockpitExtraFilters}>重置</button><button type="button" className={styles.primary} onClick={()=>applyMatrixFilters("经营建议")}>确认</button></div></section>
      <section className={styles.adviceWorkspace+" "+styles.compactAdviceList} aria-label="经营建议列表"><header className={styles.compactAdviceHeader}><h2>经营建议列表</h2><span>共 {filteredAdvice.length} 条</span></header>
       {filteredAdvice.map(a=>{const p=matrixProgress(a.id),g=activeGoalFor(a.id),stock=a.linked.filter(r=>r.productId),goalRisk=a.linked.find(r=>!r.productId);return <article key={a.id} data-advice-id={a.id} data-priority={a.priority} data-selected={adviceId===a.id} className={styles.adviceDetail+" "+styles.compactAdviceCard}>
        <div className={styles.compactAdviceIdentity}><span className={styles.advicePriority}><i aria-hidden="true"/>{a.priority}优先级</span><h3>{a.title}</h3><span data-advice-store>{a.store.name}</span><small>{a.store.platform} · {a.store.region} · {a.store.type}</small></div>
        <div className={styles.compactAdviceMetrics} aria-label="关键指标">
         {p!==null&&g?<div><small>目标完成率</small><strong>{p}%</strong></div>:<div><small>关联预警</small><strong>{a.linked.length} 条</strong></div>}
         {stock.length?<div><small>{stock.length>1?"库存预警（"+stock.length+"款）":"预警商品库存"}</small><strong>{stock[0].metric}</strong></div>:goalRisk?<div><small>{g?.metric==="销售额"?"销售目标进度":"订单目标进度"}</small><strong>{goalRisk.metric}</strong></div>:<div><small>经营目标</small><strong>{p!==null&&p>=100?"已达成":"待核实"}</strong></div>}
        </div>
        <div className={styles.compactAdviceSuggestion}><small>改善建议</small><p>{a.steps.slice(0,2).join("；")}。</p></div>
        <div className={styles.compactAdviceActions}><button type="button" className={styles.primary} onClick={()=>openAdviceChat(a)}>去硕米Chat分析</button></div>
       </article>})}
       {!filteredAdvice.length&&<article className={styles.adviceDetail+" "+styles.compactAdviceEmpty}><h3>暂无经营建议</h3><p role="status">暂无经营建议，等待可验证的经营数据。</p></article>}{adviceHandoffError&&<p role="alert">{adviceHandoffError}</p>}
      </section>
    </> : page.layout === "alerts" ? <>
      <header className={styles.header}><div><div className={styles.breadcrumb}>运营驾驶舱 / 经营预警</div><h1>经营预警</h1><p>根据经营目标、订单及商品库存识别风险，跟踪实际处理结果。</p></div></header>
      <section className={styles.alertMetrics+" "+styles.riskMetricCards}>{[[String(alerts.filter(a=>!alertStates[a.id]).length),"待处理","经营风险待处理","#f4bf64"],[String(alerts.filter(a=>a.level==="高风险"&&a.status!=="已恢复").length),"高风险","重点关注","#f38eb3"],[String(alerts.filter(a=>alertStates[a.id]==="处理中").length),"处理中","人工跟进","#62a9ff"],[String(alerts.filter(a=>a.status==="已恢复").length),"已恢复","按事实自动恢复","#4fd1bd"]].map(([value,label,hint,accent])=><article key={label} style={{"--accent":accent} as React.CSSProperties} data-selected={riskCard===label}><button type="button" aria-pressed={riskCard===label} onClick={()=>{setRiskCard(old=>old===label?"全部":label);setRiskPage(1)}}><strong>{value}</strong><span><b>{label}</b><small>{hint}</small></span></button></article>)}</section>
      <section className={styles.matrixPanel}><div className={styles.cockpitUnifiedFilters} data-cockpit-filter="alerts" style={{display:"grid",gridTemplateColumns:"minmax(0,2fr) minmax(0,1.22fr) repeat(3,minmax(0,1fr)) 70px 70px",gridTemplateRows:"40px",alignItems:"center",gap:"8px",width:"100%",boxSizing:"border-box"}}><input type="search" aria-label="搜索经营预警" placeholder="搜索预警或店铺" value={query} onChange={event=>setQuery(event.target.value)}/>{cockpitDatePicker}{([["平台",["全部平台","SHEIN"]],["站点",["全部站点",...Array.from(new Set(matrixStores.map(s=>s.region)))]],["店铺类型",["全部店铺类型",...Array.from(new Set(matrixStores.map(s=>s.type)))]]] as [string,string[]][]).map(([name,items])=><select key={name} aria-label={name} value={cockpitExtraFilters[name]??items[0]} onChange={event=>setCockpitExtraFilters(old=>({...old,[name]:event.target.value}))}>{items.map(option=><option key={option}>{option}</option>)}</select>)}<button type="button" onClick={resetCockpitExtraFilters}>重置</button><button type="button" className={styles.primary} onClick={()=>applyMatrixFilters("经营预警")}>确认</button></div><header><div><h2>经营预警列表</h2><p>由模拟订单、经营目标及库存实时计算{riskCard!=="全部"?" · "+riskCard:""}</p></div><span>共 {filteredAlerts.length} 条预警</span></header><div className={styles.alertTable+" "+styles.riskTable}><div className={styles.alertColumns}>{["风险等级","预警事项","所属店铺","关键指标","风险影响","触发时间","处理状态","操作"].map(h=><b key={h}>{h}</b>)}</div>{filteredAlerts.slice((riskCurrentPage-1)*10,riskCurrentPage*10).map(a=><div className={styles.alertRow} key={a.id}><b data-risk={a.level}>{a.level}</b><span><strong>{a.title}</strong><small>{a.kind}</small></span><span><strong>{a.store}</strong><small>SHEIN · {a.site} · {a.type}</small></span><span><strong>{a.metric}</strong><small>{a.detail}</small></span><span>{a.impact}</span><span>{a.firstAt?new Date(a.firstAt).toLocaleString("zh-CN",{hour12:false}):"检测中"}</span><span data-risk={a.status}>{a.status}</span><span className={styles.riskActions}>{a.status==="已恢复"?<button type="button" onClick={()=>setRiskDetailId(a.id)}>查看详情</button>:<><button type="button" onClick={()=>{if(a.productId){try{sessionStorage.setItem("shuomi:matrix-product-store:"+organizationId+":"+memberId,a.storeId)}catch{}navigateInline("/workbench/store-products")}else{const goal=activeGoalFor(a.storeId);if(!goal){setNotice("关联目标已不存在，请刷新预警。");return}try{sessionStorage.setItem(goalKey+":adjust",goalIdentity(goal))}catch{}navigateInline("/workbench/overview/goals")}}}>去调整</button><button type="button" className={styles.primary} onClick={()=>{try{sessionStorage.setItem(adviceKey+":selection",a.storeId)}catch{}setAdviceId(a.storeId);navigateInline("/workbench/overview/advice")}}>看建议</button></>}</span></div>)}{!filteredAlerts.length&&<p role="status">暂无经营预警</p>}</div><footer><span>共 {filteredAlerts.length} 条 · 第 {riskCurrentPage} / {riskPages} 页</span><div className={styles.matrixPager}><button type="button" disabled={riskCurrentPage<=1} onClick={()=>setRiskPage(riskCurrentPage-1)}>上一页</button><button type="button" disabled={riskCurrentPage>=riskPages} onClick={()=>setRiskPage(riskCurrentPage+1)}>下一页</button></div></footer></section>

      {riskDetail&&<div className={styles.matrixAnalysisOverlay} onMouseDown={e=>{if(e.target===e.currentTarget)setRiskDetailId(null)}}><section className={styles.matrixAnalysisDialog+" "+styles.riskDialog} role="dialog" aria-modal="true" aria-label="经营预警详情"><header><div><h2>预警详情 · {riskDetail.title}</h2><p>{riskDetail.store} · {riskDetail.site} · {riskDetail.level} · {riskDetail.status}</p></div><button type="button" onClick={()=>setRiskDetailId(null)} aria-label="关闭经营预警详情">×</button></header><section className={styles.riskEvidence}><h3>风险依据</h3><div className={styles.riskFactGrid}><div><small>预警类型</small><strong>{riskDetail.kind}</strong></div><div><small>实际值 / 阈值或目标</small><strong>{riskDetail.metric}</strong></div><div><small>首次触发</small><strong>{riskDetail.firstAt?new Date(riskDetail.firstAt).toLocaleString("zh-CN",{hour12:false}):"检测中"}</strong></div><div><small>当前处理状态</small><strong>{riskDetail.status}</strong></div></div><p>{riskDetail.detail}</p><p>风险影响：{riskDetail.impact}</p><p>判定规则：{riskDetail.productId?"模拟已上架商品可售库存不超过5件；库存超过5件或商品下架后重新评估。":"11月演示目标完成率低于90%触发预警，低于50%为高风险；达到90%后重新评估。"}</p></section><section className={styles.riskEvidence}><h3>历史处理记录</h3><p>{riskDetail.note||"暂无处理记录"}</p></section><footer className={styles.riskActions}><button type="button" onClick={()=>setRiskDetailId(null)}>关闭</button></footer></section></div>}
    </> : page.layout === "storeMatrix" ? <>
      <header className={styles.header}><div><div className={styles.breadcrumb}>运营驾驶舱 / 店铺矩阵</div><h1>店铺矩阵</h1><p>统一分析多店经营表现、目标进度与盈利能力。</p></div></header>
      <section className={`${styles.goalMetrics} ${styles.matrixSummaryCards}`}>{[["全部","经营店铺",matrixScope.filter(s=>matrixState(s)==="待评估").length+" 家待评估"],["正常","正常经营","目标与利润符合要求"],["需关注","需关注","经营进度或利润下降"],["异常","经营异常","明确经营风险"]].map(([status,label,hint],i)=><article key={label} data-step={i}><button type="button" className={styles.matrixMetricAction} aria-pressed={matrixStatus===status} onClick={()=>{setMatrixStatus(status);setMatrixPage(1)}}><strong>{matrixScope.filter(s=>status==="全部"||matrixState(s)===status).length}</strong><span><b>{label}</b><small>{hint}</small></span></button></article>)}</section>
      <section className={styles.matrixPanel}><div className={styles.matrixInlineFilters}>
       <input type="search" aria-label="搜索店铺名称" placeholder="搜索店铺名称" value={query} onChange={event=>setQuery(event.target.value)}/>
       <div className={styles.matrixTimePicker}>
         <button type="button" aria-label="选择统计时间" aria-expanded={matrixDateOpen} className={styles.matrixTimeTrigger} onClick={()=>setMatrixDateOpen(open=>!open)}>{matrixDateFrom&&matrixDateTo?`${matrixDateFrom} 至 ${matrixDateTo}`:"全部时间"}</button>
         {matrixDateOpen?<div className={styles.matrixDatePopover} role="group" aria-label="自定义统计时间">
           <div className={styles.matrixDateRange}><label>开始日期<input type="date" aria-label="统计开始日期" value={matrixDateFrom} max={matrixDateTo||undefined} onChange={event=>setMatrixDateFrom(event.target.value)}/></label><label>结束日期<input type="date" aria-label="统计结束日期" value={matrixDateTo} min={matrixDateFrom||undefined} onChange={event=>setMatrixDateTo(event.target.value)}/></label><button type="button" className={styles.primary} onClick={()=>{if(matrixDateFrom&&matrixDateTo&&matrixDateFrom<=matrixDateTo){setMatrixDateOpen(false);setNotice("")}else setNotice("请选择正确的开始和结束日期。")}}>确定日期</button><button type="button" onClick={()=>{setMatrixDateFrom("");setMatrixDateTo("");setMatrixDateOpen(false);setNotice("")}}>清空日期</button></div>
         </div>:null}
       </div>
       <select aria-label="平台" value={matrixPlatform} onChange={event=>setMatrixPlatform(event.target.value)}><option>全部平台</option>{[...new Set(matrixStores.map(s=>s.platform))].map(x=><option key={x}>{x}</option>)}</select>
       <select aria-label="站点" value={matrixSite} onChange={event=>setMatrixSite(event.target.value)}><option>全部站点</option>{[...new Set(matrixStores.map(s=>s.region))].map(x=><option key={x}>{x}</option>)}</select>
       <select aria-label="店铺类型" value={matrixType} onChange={event=>setMatrixType(event.target.value)}><option>全部类型</option>{[...new Set(matrixStores.map(s=>s.type))].map(x=><option key={x}>{x}</option>)}</select>

       <button type="button" onClick={resetMatrixFilters}>重置</button>
       <button type="button" className={styles.primary} onClick={()=>applyMatrixFilters()}>确认</button>
     </div><header><div><h2>店铺经营表现</h2><p>同周期经营指标与状态 · {matrixApplied.from&&matrixApplied.to?`${matrixApplied.from} 至 ${matrixApplied.to}`:"全部日期"}</p></div><button onClick={()=>viewDetail({title:"判定说明",description:"正常：经营进度及利润符合目标。需关注：进度落后或订单、利润率下降。异常：严重偏离目标或持续亏损等明确风险。待评估：缺少足够经营事实。服务期和连接状态不参与经营判断；未同步指标不计为零，目标草稿不代表已生效。",state:"经营状态"})}>判定说明</button></header><div className={styles.matrixTable}><div className={styles.matrixAnalysisColumns}><b>店铺 / 平台 · 站点</b><b>已上架商品</b><b>成交金额</b><b>成交订单</b><b>预估净利润</b><b>预估净利率</b><b>订单环比</b><b>目标达成</b><b>经营状态</b><b>操作</b></div>{matrixRows.map(s=>{const snapshot=matrixSnapshot(s);const state=matrixState(s);const facts=matrixFacts(s.id);return <div className={styles.matrixAnalysisRow} key={s.id}><div className={styles.matrixStoreIdentity}><strong>{s.name}</strong><small>{s.platform} · {s.region} · {s.type}</small></div><span>{snapshot?snapshot.rows.filter(r=>/^(模拟)?已上架$/.test(r.platformStatus)).length:"—"}{snapshot?.simulated?<small>（模拟）</small>:null}</span><span>{facts?.amount??"—"}</span><span>{facts?facts.count+" 单":"—"}</span><span>—</span><span>—</span><span>—</span><span>{matrixProgress(s.id)===null?"待评估":matrixProgress(s.id)+"%"}</span><b data-status={state}>{state}</b><button type="button" onClick={()=>setMatrixDetailId(s.id)}>查看分析</button></div>})}{!matrixRows.length&&<p role="status">当前筛选范围暂无授权店铺。</p>}</div><footer><span>共 {matrixMatches.length} 家店铺 · 第 {matrixCurrentPage} / {matrixPages} 页 · 订单为模拟数据，利润待核算</span><div className={styles.matrixPager}><button type="button" disabled={matrixCurrentPage<=1} onClick={()=>setMatrixPage(matrixCurrentPage-1)}>上一页</button><button type="button" disabled={matrixCurrentPage>=matrixPages} onClick={()=>setMatrixPage(matrixCurrentPage+1)}>下一页</button></div></footer></section>
      {matrixDetail&&(()=>{const snapshot=matrixSnapshot(matrixDetail);const goals=effectiveGoals.filter(g=>g.storeIds.includes(matrixDetail.id));const facts=matrixFacts(matrixDetail.id);return <div className={styles.matrixAnalysisOverlay} onMouseDown={e=>{if(e.target===e.currentTarget)setMatrixDetailId(null)}}><section className={styles.matrixAnalysisDialog} role="dialog" aria-modal="true" aria-label="店铺经营分析"><header><div><h2>{matrixDetail.name} · 经营分析</h2><p>{matrixDetail.platform} · {matrixDetail.region} · {matrixDetail.type} · {matrixApplied.from&&matrixApplied.to?matrixApplied.from+" 至 "+matrixApplied.to:"全部时间"}</p></div><button type="button" aria-label="关闭经营分析" onClick={()=>setMatrixDetailId(null)}>×</button></header><div className={styles.matrixAnalysisMetrics}>{[["成交金额",facts?.amount],["成交订单",facts?facts.count+" 单":undefined],["预估净利润",undefined],["预估净利率",undefined]].map(([label,value])=><article key={label}><span>{label}</span><strong>{value??"—"}</strong></article>)}</div><div className={styles.matrixAnalysisBody}><article><h3>经营目标进度</h3>{goals.length?goals.map((g,i)=><div key={i} className={styles.matrixGoalLine}><span>{g.name} · {g.metric} · {g.period}</span><small>{isActiveGoal(g)?"演示生效 · "+(progress(g)===null?"待评估":progress(g)+"%"):"草稿 · 待评估"}</small></div>):<p>尚未配置经营目标。</p>}<button type="button" onClick={()=>{setMatrixDetailId(null);navigateInline("/workbench/overview/goals")}}>前往目标管理</button></article><article><h3>经营趋势</h3><div className={styles.matrixTrendEmpty}>{facts?`当前周期 ${facts.count} 笔模拟订单 · ${facts.amount}`:"等待订单及经营数据同步"}</div><p>没有完整周期数据时不绘制趋势或计算环比。</p></article></div><div className={styles.matrixAnalysisMetrics}>{[["同步商品",snapshot?.rows.length],["硕米刊登",snapshot?.rows.filter(r=>r.origin==="shuomi").length],["商家原有",snapshot?.rows.filter(r=>r.origin==="merchant").length],["已上架",snapshot?.rows.filter(r=>/^(模拟)?已上架$/.test(r.platformStatus)).length]].map(([label,value])=><article key={label}><span>{label}{snapshot?.simulated?"（模拟）":""}</span><strong>{value??"—"}</strong></article>)}</div><footer><span>经营诊断待完整数据，不以商品库存估算销售额。</span><button type="button" onClick={()=>{try{sessionStorage.setItem("shuomi:matrix-product-store:"+organizationId+":"+memberId,matrixDetail.id)}catch{}setMatrixDetailId(null);navigateInline("/workbench/store-products")}}>查看店铺商品</button><button type="button" onClick={()=>{setMatrixDetailId(null);navigateInline("/workbench/store-orders")}}>查看订单</button></footer></section></div>})()}
    </> : page.layout === "goals" ? <>
      <header className={styles.header}><div><div className={styles.breadcrumb}>运营驾驶舱 / 目标管理</div><h1>目标管理</h1><p>为不同店铺、指标和周期建立独立目标，后续通过真实经营数据跟踪。</p></div><button className={styles.primary} onClick={()=>chooseAction("新建目标")}>新建目标</button></header>
      <section className={styles.goalMetrics}>{[[String(effectiveGoals.length),"全部目标","当前目标"],[String(effectiveGoals.filter(isActiveGoal).length),"已生效","正在跟踪"],[String(effectiveGoals.filter(g=>!isActiveGoal(g)).length),"草稿","尚未生效"]].map(([value,label,hint],i)=><article key={label} data-step={i}><button className={styles.matrixMetricAction} type="button" aria-pressed={goalTab===label} onClick={()=>setGoalTab(label)}><strong>{value}</strong><span><b>{label}</b><small>{hint}</small></span></button></article>)}</section>
      <section className={styles.goalPanel}><header><div><h2>我的经营目标</h2><p>按原始订单计算演示目标，新增目标可编辑后启用。</p></div></header><div className={`${styles.goalFilters} ${styles.goalFilterSingleRow}`}>{(["platform","site","type"] as const).map((k,i)=><select key={k} aria-label={["平台","站点","店铺类型"][i]} value={goalFilters[k]} onChange={e=>setGoalFilters(old=>({...old,[k]:e.target.value}))}><option value="">{["全部平台","全部站点","全部店铺类型"][i]}</option>{Array.from(new Set(matrixStores.map(s=>k==="site"?s.region:s[k]))).map(v=><option key={v}>{v}</option>)}</select>)}<input aria-label="搜索店铺名称" placeholder="搜索目标名称或店铺" value={query} onChange={event=>setQuery(event.target.value)}/><button type="button" onClick={()=>{setQuery("");setGoalFilters({platform:"",site:"",type:""});setGoalApplied({platform:"",site:"",type:"",query:""});setGoalTab("全部目标")}}>重置</button><button type="button" className={styles.primary} onClick={()=>setGoalApplied({...goalFilters,query})}>确定</button></div><div className={styles.goalTable}><div className={styles.goalColumns}><b>目标名称</b><b>目标指标</b><b>关联店铺</b><b>目标周期</b><b>目标值</b><b>状态</b><b>操作</b></div>{goalRows.map(goal=><div className={styles.goalRow} key={goalIdentity(goal)}><span><strong title={goal.name}>{goal.name}</strong><small>{goal.demoScenario?"演示经营目标":"自定义目标"}</small></span><span>{goal.metric}</span><span className={styles.goalStoreInfo}>{(()=>{const shops=matrixStores.filter(s=>goal.storeIds.includes(s.id));return shops.length>1?<button type="button" className={styles.goalStoreCount} onClick={()=>{setGoalStoreSearch("");setGoalStorePage(1);setGoalStoreViewId(goalIdentity(goal))}} aria-label={"查看"+goal.name+"关联的"+shops.length+"家店铺"}><strong>{shops.length} 家店铺</strong><small>点击查看</small></button>:shops.length===1?<span><strong title={shops[0].name}>{shops[0].name}</strong><small title={[shops[0].platform,shops[0].region,shops[0].type].join(" · ")}>{shops[0].platform} · {shops[0].region} · {shops[0].type}</small></span>:<small>无关联</small>})()}</span><span>{goal.period==="每周"?"按周":"按月"}</span><strong className={styles.goalValueText} title={goal.metric==="订单量"?goal.value+" 单":Object.entries(goal.currencyTargets??{}).map(([currency,value])=>currency+" "+value).join(" / ")||goal.value}>{goal.metric==="订单量"?goal.value+" 单":Object.entries(goal.currencyTargets??{}).map(([currency,value])=>currency+" "+value).join(" / ")||goal.value}</strong><span><b data-state={isActiveGoal(goal)?"已生效":"草稿"}>{isActiveGoal(goal)?"已生效（演示）":"草稿"}</b><small>{isActiveGoal(goal)?(progress(goal)===null?"待评估":progress(goal)+"%"):"尚未生效"}</small></span><span className={styles.goalRowActions}><button type="button" onClick={()=>{setGoalEdit(goal);setSelectedDetail(null);setActiveAction(isActiveGoal(goal)?"调整目标":"编辑目标")}}>{isActiveGoal(goal)?"调整":"编辑"}</button>{!isActiveGoal(goal)&&<button type="button" onClick={()=>{if(persistGoal({...goal,active:true}))setNotice("目标已启用。")}}>启用</button>}<button type="button" onClick={()=>setGoalDelete(goal)}>删除</button></span></div>)}{goalRows.length===0?<p role="status">暂无符合条件的经营目标。</p>:null}</div></section>
      {goalStoreView&&<div className={styles.matrixAnalysisOverlay} onMouseDown={e=>{if(e.target===e.currentTarget)closeGoalStoreView()}}><section className={styles.matrixAnalysisDialog+" "+styles.goalStoreDialog} role="dialog" aria-modal="true" aria-label="关联店铺"><header><div><h2>关联店铺（{goalViewStores.length}）</h2><p>经营目标：{goalStoreView.name}</p></div><button type="button" aria-label="关闭关联店铺" onClick={closeGoalStoreView}>×</button></header><input type="search" aria-label="搜索关联店铺" placeholder="搜索店铺名称、平台、站点或类型" value={goalStoreSearch} onChange={e=>{setGoalStoreSearch(e.target.value);setGoalStorePage(1)}} autoFocus/><div className={styles.goalStoreDialogTable}><table><thead><tr>{["店铺名称","平台","站点","店铺类型"].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{goalViewMatches.slice((goalViewCurrentPage-1)*8,goalViewCurrentPage*8).map(s=><tr key={s.id}><td>{s.name}</td><td>{s.platform}</td><td>{s.region}</td><td>{s.type}</td></tr>)}</tbody></table>{!goalViewMatches.length&&<p role="status">暂无匹配的关联店铺。</p>}</div><footer><span>共 {goalViewMatches.length} 家 · 第 {goalViewCurrentPage} / {goalViewPages} 页</span><div className={styles.matrixPager}><button type="button" disabled={goalViewCurrentPage<=1} onClick={()=>setGoalStorePage(goalViewCurrentPage-1)}>上一页</button><button type="button" disabled={goalViewCurrentPage>=goalViewPages} onClick={()=>setGoalStorePage(goalViewCurrentPage+1)}>下一页</button><button type="button" className={styles.primary} onClick={closeGoalStoreView}>关闭</button></div></footer></section></div>}
      {goalDelete&&<div className={styles.matrixAnalysisOverlay} onMouseDown={e=>{if(e.target===e.currentTarget)setGoalDelete(null)}}><section className={styles.matrixAnalysisDialog+" "+styles.goalDeleteDialog} role="dialog" aria-modal="true" aria-label="删除目标"><header><div><h2>删除目标</h2><p>{goalDelete.name}</p></div><button type="button" onClick={()=>setGoalDelete(null)} aria-label="关闭删除确认">×</button></header><p>{isActiveGoal(goalDelete)?"删除后停止跟踪该目标及对应目标预警，不影响原始订单与其他目标。":"删除后该草稿将不再显示。"}</p><footer><button type="button" onClick={()=>setGoalDelete(null)}>取消</button><button type="button" className={styles.primary} onClick={()=>{if(persistGoal({...goalDelete,deleted:true})){setGoalDelete(null);setNotice("目标已删除。")}}}>确认删除</button></footer></section></div>}
    </> : page.layout === "accountSettings" ? <>
      <header className={styles.header}><div><div className={styles.breadcrumb}>{page.section}</div><h1>账户设置</h1><p>修改账户信息、联络与登录安全</p></div></header>
      <form className={styles.accountSettings} onSubmit={event => { event.preventDefault(); setNotice("账户设置已保存（本地预览，不会修改真实账户）。"); }}><section><header><h2>账户信息</h2><span>用户名用于平台内展示；地区信息用于本地化服务</span></header><div className={styles.accountFields}><label>用户名<input defaultValue="zhonghaizhong"/><small>用于平台内展示，不作为登录账号</small></label><label>国家 / 地区<input defaultValue="中国大陆"/></label><label>省 / 州<input defaultValue="浙江省"/></label><label>城市<input defaultValue="杭州市"/></label></div></section><section><header><h2>联系方式</h2><span>更换手机号或邮箱时，需要单独完成身份验证</span></header><div className={styles.accountContacts}><article><b>手</b><div><strong>手机号 <em>已验证</em></strong><span>+86 138 **** 6688</span><small>用于验证码登录与安全验证</small></div><button type="button" onClick={() => chooseAction("更换手机号")}>更换手机号</button></article><article><b>邮</b><div><strong>邮箱 <em>已验证</em></strong><span>zh***@example.com</span><small>用于接收账户与安全通知</small></div><button type="button" onClick={() => chooseAction("更换邮箱")}>更换邮箱</button></article></div></section><section><header><h2>登录与安全</h2><span>通过手机验证码修改登录密码</span></header><div className={styles.accountSecurity}><b>锁</b><div><strong>登录密码 <em>已设置</em></strong><small>上次修改：2026-07-18</small></div><button type="button" onClick={() => chooseAction("修改密码")}>修改密码</button></div></section><footer><button type="reset">取消</button><button type="submit">保存更改</button></footer></form>
    </> : page.layout === "accountProfile" ? <>
      <header className={styles.header}><div><div className={styles.breadcrumb}>{page.section}</div><h1>账户资料</h1><p>管理个人资料、联系方式和经营画像</p></div></header>
      <section className={styles.profileBanner}><div><h2>示例用户</h2><p>用户名：sumi_demo　·　手机号已验证</p><span>✓ 已实名认证</span></div><dl><div><dt>用户编号</dt><dd>SUMI-20260812</dd></div><div><dt>注册时间</dt><dd>2026年8月10日</dd></div><div><dt>最近登录</dt><dd>今天 14:32（北京时间）</dd></div></dl></section>
      <section className={styles.profileGrid}><article><header><h2>账户设置</h2><span>用于账户识别与联系方式管理</span><button onClick={() => navigateInline("/workbench/account/profile/settings?preview=1")}>编辑资料</button></header><div className={styles.profileFacts}>{[["用户名", "sumi_demo"], ["手机号码", "+86 138 **** 8899　已验证"], ["邮箱地址", "user@sumi.ai　已验证"], ["所在地区", "中国 · 浙江省 · 杭州市"], ["注册时间", "2026年8月10日"]].map(([label, value]) => <div key={label}><b>{label}</b><span>{value}</span></div>)}</div><section className={styles.profileStatus}><h3>账号状态</h3><div>{[["手机验证", "已完成", "用于验证码登录与安全验证"], ["邮箱地址", "已验证", "用于接收账户与安全通知"], ["登录密码", "已设置", "上次修改于 2026年8月10日"]].map(([title, state, hint]) => <article key={title}><strong>{title}<em>{state}</em></strong><span>{hint}</span></article>)}</div></section></article><aside><header><h2>经营画像</h2><button onClick={() => navigateInline("/workbench/account/profile/business?preview=1")}>编辑画像</button></header><p>帮助系统理解你的业务背景</p>{[["用户角色", "跨境电商卖家"], ["店铺情况", "已有店铺"], ["工厂情况", "自有工厂"], ["经营平台", "Amazon、TikTok Shop"], ["经营站点", "美国站"], ["店铺类型", "自营店"], ["所需服务", "AI运营 · 智能选品 · 商品优化"]].map(([label, value]) => <div className={styles.profilePair} key={label}><b>{label}</b><span>{value}</span></div>)}</aside></section>
    </> : page.layout === "account" ? <>
      <header className={styles.header}><div><div className={styles.breadcrumb}>我的账户</div><h1>我的账户</h1><p>统一管理账户资料、企业协作与推广收益。</p></div></header>
      <section className={styles.accountOverview}><header><h2>账户概览</h2><span>查看当前账户、企业与收益状态</span></header><div>{[["账号状态", "已实名认证（模拟）", "手机 / 邮箱已验证（模拟）"], ["企业状态", "企业已认证（模拟）", `${organizationName} · 已登记 ${scopedBoundCount} 家店铺 · 待授权 ${scopedBoundCount} 家`], ["推广收益", "可提现 "+("¥"+referralBalance.toFixed(2)), accountSuite.referrals.length+" 笔推广收益记录"]].map(([label, value, detail]) => <article key={label}><span>{label}</span><div><strong>{value}</strong><small>{detail}</small></div></article>)}</div></section>
      <section className={styles.accountModules}><header><h2>账户管理</h2><span>账户资料、企业协作与推广收益分别管理。</span></header><div>{[["账户资料", "资料已完善", "维护用户名、手机、邮箱、经营画像与认证信息。", "实名认证", "已完成", "管理资料", "/workbench/account/profile"], ["企业空间", "企业已认证", "管理成员与权限、资源与额度以及操作记录。", "当前身份", "管理员", "进入空间", "/workbench/account/organization"], ["推广与收益", "累计收益 "+("¥"+earnedTotal.toFixed(2)), "管理推广入口、收益明细、提现与推广规则。", "可提现", "¥"+referralBalance.toFixed(2), "查看收益", "/workbench/account/referrals"]].map(([title, badge, desc, label, value, action, href], i) => <article key={title} data-step={i}><header><h3>{title}</h3><span>{badge}</span></header><p>{desc}</p><footer><small>{label}<b>{value}</b></small><button onClick={() => navigateInline(`${href}?preview=1`)}>{action}</button></footer></article>)}</div></section>
      <section className={styles.accountBottom}><article><header><h2>最近动态</h2><span>账户相关的重要变化</span></header>{recentAccountActivity.map(([time, title, body, color]) => <div key={title}><i style={{ background: color }} /><span>{time}</span><strong>{title}</strong><small>{body}</small></div>)}</article><aside><header><h2>待关注</h2><span>需要留意的账户事项</span></header><div><strong>店铺服务</strong><span>已绑定 {scopedBoundCount} 家 · 待授权 {scopedBoundCount} 家 · 已授权 0 家</span><button onClick={() => navigateInline("/workbench/plans/entitlements?preview=1")}>查看</button></div><div><strong>推广收益</strong><span>暂无待结算推广收益</span><button onClick={() => navigateInline("/workbench/account/referrals/earnings?preview=1")}>查看</button></div></aside></section>
    </> : page.layout === "plans" ? <>
      <header className={styles.header}><div><div className={styles.breadcrumb}>套餐与权益</div><h1>套餐与权益</h1><p>统一查看店铺服务、AI 积分、数据额度及企业共享存储。</p></div></header>
      <section className={styles.planOverview}><div><span>当前计费方式</span><h2>基础方案 · 按需使用</h2><p>店铺按期购买、AI 积分和数据按需充值，企业存储按扩容包独立计费。</p></div><div className={styles.planStats}>{[["店铺服务 · 剩余可分配", `${availableRenewals} 期`, `${scopedBindingLabel}已绑定 ${scopedBoundCount} 家（待授权 ${scopedBoundCount}） · ${organizationAdmin?`总计 ${resourceTotals.renewalPeriods} 期 · 已分配 ${allocatedRenewals} 期`:`本人已分配额度`} · 已使用 ${organizationAdmin?consumedRenewals:countConsumedStorePeriods(bindingSummary.visible)} 期`], ["AI 积分 · 剩余可分配", availablePoints.toLocaleString("zh-CN"), `${organizationAdmin?`到账 ${resourceGross.aiPoints.toLocaleString("zh-CN")} · 已分配 ${allocatedPoints.toLocaleString("zh-CN")}`:"本人已分配额度"} · 模拟已使用 ${organizationAdmin?metered.aiPoints.toLocaleString("zh-CN"):"0"}`], ["数据额度 · 剩余可分配", `${availableData.toLocaleString("zh-CN")} 条`, `${organizationAdmin?`到账 ${resourceGross.dataRows.toLocaleString("zh-CN")} 条 · 已分配 ${allocatedData.toLocaleString("zh-CN")} 条`:"本人已分配额度"} · 模拟已使用 ${organizationAdmin?metered.dataRows.toLocaleString("zh-CN"):"0"} 条`], ["企业存储 · 剩余可分配", `${availableStorage.toFixed(2)} GiB`, `${organizationAdmin?`总计 ${resourceTotals.storageGiB.toFixed(2)} GiB · 已分配上限 ${allocatedStorage.toFixed(2)} GiB`:"本人已分配容量"} · 模拟交付占用 ${organizationAdmin?formatMeterBytes(metered.storageBytes):"企业共享"}`]].map(([label, value, hint]) => <div key={label} className={styles.planStat}><strong className={styles.planStatValue}>{value}</strong><div className={styles.planStatCopy}><span>{label}</span><small>{hint}</small></div></div>)}</div></section>
      <section className={styles.planEntrances}><header><h2>管理入口</h2><span>方案、权益、用量、充值和账单分别管理，避免信息混在一起。</span></header><div>{[["套餐方案", "计费方案", "查看店铺基础服务与按需计费规则", "/workbench/plans/options"], ["我的权益", "当前权益", "查看店铺服务状态与已开通能力", "/workbench/plans/entitlements"], ["用量明细", "实际消耗", "查看积分、数据与店铺用量", "/workbench/plans/usage"], ["充值中心", "资源充值", "按金额充值token积分或数据额度", "/workbench/plans/top-up"], ["账单与订单", "费用记录", "查看订单、充值、退款及发票", "/workbench/plans/orders"]].map(([title, , body, href], i) => <article key={title} data-step={i} className={styles.planEntryCard}><div className={styles.planEntryTop}><span className={styles.planEntryIndex}>{String(i+1).padStart(2,"0")}</span><h3>{title}</h3></div><p>{body}</p><button aria-label={`进入${title}`} onClick={() => navigateInline(`${href}?preview=1`)}>进入{title}</button></article>)}</div></section>
      <section className={styles.planBottom}><article><header><div><h2>累计模拟用量</h2><p>这里只看关键消耗，完整记录进入「用量明细」。</p></div></header>{[["token 积分", `累计模拟消耗 ${organizationAdmin?metered.aiPoints.toLocaleString("zh-CN"):"0"}`, `可分配 ${displayPoints}`], ["数据服务", `累计模拟消耗 ${organizationAdmin?metered.dataRows.toLocaleString("zh-CN"):"0"} 条`, `可分配 ${displayData}`], ["店铺服务", `已绑定 ${scopedBoundCount} 家 · 服务中 ${activeStoreServices} 家`, `${availableRenewals} 期待分配 · ${scopedBoundCount} 家待授权`], ["企业存储", organizationAdmin?`模拟交付占用 ${formatMeterBytes(metered.storageBytes)}`:"企业共享", `剩余模拟容量 ${displayStorage}`]].map(([label, used, remaining]) => <div className={styles.usageBar} key={label as string}><div><strong>{label}</strong><span>{used}</span><small>{remaining}</small></div></div>)}</article><aside><h2>费用与提醒</h2><p>需要处理的权益与费用事项</p><div><strong>店铺服务</strong><span>未来 7 天内到期：{expiringStoreServices} 家 · 已到期 {expiredStoreServices} 家 · 待授权 {scopedBoundCount} 家</span></div><div><strong>资源余额</strong><span>模拟到账：{displayPoints} 积分、{displayData}数据</span></div><footer>{organizationAdmin?`模拟购买 ${(organizationId==="SM-ENT-000001"?4:0)+resourcePurchases.filter(p=>p.type!=="账户充值").length} 笔共 ¥${totalSimulatedSpent.toLocaleString("zh-CN",{minimumFractionDigits:2,maximumFractionDigits:2})} · 钱包剩余 ¥${latestWallet.toFixed(2)} · 非真实交易`:"企业钱包与订单仅管理员可查看；当前显示本人已分配额度。"}</footer></aside></section>
    </> : page.layout === "supply" ? <>
      <header className={styles.header}><div><div className={styles.breadcrumb}>供应市场</div><h1>{page.title}</h1><p>{page.description}</p></div></header>
      <section className={styles.supplyFlow}>{[["01","发现货源","浏览硕米自营、硕米优选及第三方货盘"],["02","筛选商品","查看商品类别、供货条件与货盘特点"],["03","货盘对接","尚未接入的货盘可提交申请"],["04","优选合作","符合条件的商品可申请进入硕米优选"]].map(([n,title,detail],i)=><article key={n} data-step={i}><b>{n}</b><div><strong>{title}</strong><span>{detail}</span></div></article>)}</section>
      <section className={styles.supplyCards}>{[
        ["硕米自营","查看平台自有工厂和自营商品发布目录，核验供货资料。","自营货源","品质核验","进入","#62a9ff","/workbench/supply/official"],
        ["硕米优选","展示审核通过的优选商品，集中了解供货条件与潜在合作机会。","优选商品","供货信息","进入","#4fd1bd","/workbench/supply/selected"],
        ["货盘集成","查看已接入的第三方货盘并筛选商品；所需货盘未接入时可申请对接。","货盘选品","申请对接","进入","#ad8aff","/workbench/supply/catalogs"],
        ["优选申请","申请让符合条件的商品进入硕米优选，跟进审核状态与申请记录。","优选合作","发起申请 · 申请记录","进入","#f38eb3","/workbench/supply/applications"]
      ].map(([title,body,label,detail,action,accent,href],i)=><article className={styles.supplyCard} key={title} style={{"--accent":accent} as React.CSSProperties}><header><h2>{title}</h2><span>{action==="进入"?"业务入口":action}</span></header><p>{body}</p><div className={styles.supplyPills}><span>{label}</span><span>{detail}</span></div>{action==="进入"?<button onClick={()=>navigateInline(`${href}?preview=1`)}>进入</button>:null}</article>)}</section>
    </> : page.layout === "ai" ? <>
      <header className={styles.header}><div><div className={styles.breadcrumb}>AI工作台</div><h1>{page.title}</h1><p>{page.description}</p></div></header>
      <section className={styles.supplyFlow}>{[["01", "描述你的目标", "从硕米Chat发起工作"], ["02", "跟进任务执行", "查看进度并确认结果"], ["03", "按需组合资源", "关联项目、知识与技能"], ["04", "查看并复用成果", "报告中整理与回顾成果"]].map(([n, title, detail], i) => <article key={n} data-step={i}><b>{n}</b><div><strong>{title}</strong><span>{detail}</span></div></article>)}</section>
      <section className={styles.aiCards}>{[["硕米Chat", "用自然语言提出经营需求。AI 协助分析问题并推进后续工作。", "经营问答", "店铺分析", "/workbench/ai/chat"], ["任务中心", "任务进度和待确认事项集中查看。执行结果可返回会话继续调整。", "进度管理", "结果确认", "/workbench/ai/tasks"], ["项目中心", "统一管理项目目标、店铺与任务。阶段成果集中留存，方便持续跟进。", "项目协作", "成果沉淀", "/workbench/ai/projects"], ["知识库", "归集官方规则与个人业务资料。对话或任务需要时再选择引用。", "规则资料", "按需引用", "/workbench/ai/knowledge"], ["技能库", "启用官方技能、管理个人技能，为智能体和任务提供成熟方法。", "技能模板", "方法复用", "/workbench/agents/skills"], ["我的报告", "统一汇总任务报告与会话总结，重要成果方便查找、收藏和复用。", "报告汇总", "成果复用", "/workbench/ai/reports"]].map(([title, body, chip1, chip2, href], i) => <article key={title} data-card={i}><h2>{title}</h2><p>{body}</p><footer><span>{chip1}</span><span>{chip2}</span><button onClick={() => navigateInline(`${href}?preview=1`)}>进入</button></footer></article>)}</section>
      <div className={styles.aiHint}><strong>使用建议</strong><span>从硕米Chat开始：任务与项目负责推进，知识与技能提供支持，报告负责归集成果。</span></div>
    </> : page.layout === "tasks" ? <>
      <header className={styles.header}><div><div className={styles.breadcrumb}>{page.section}</div><h1>{pathname.endsWith("/pending") ? "待确认任务" : "任务中心"}</h1><p>{page.description}</p></div>{pathname.endsWith("/pending") ? <button className={styles.primary} onClick={() => navigateInline("/workbench/ai/tasks?preview=1")}>任务总览</button> : <button className={styles.primary} onClick={() => chooseAction("新建任务")}>＋ 新建任务</button>}</header>
      {pathname.endsWith("/pending") ? null : <section className={styles.taskStats}>{[["待确认", "人工确认", "2 项等待确认", "核对后继续执行", "#f4bf64"], ["进行中", "实时进展", "7 项正在推进", "查看阶段与进度", "#62a9ff"], ["已完成", "结果追溯", "3 项已有结果", "查看报告与记录", "#4fd1bd"], ["异常任务", "风险处理", "1 项需要排查", "定位失败与阻塞", "#f38eb3"], ["定时任务", "自动执行", "4 项周期计划", "管理时间与启停", "#ad8aff"]].map(([title, label, count, detail, accent], i) => <button key={title} style={{ "--accent": accent } as React.CSSProperties} onClick={() => navigateInline(`/workbench/ai/tasks/${["pending","running","completed","errors","scheduled"][i]}?preview=1`)}><header><strong>{title}</strong><span>{label}</span></header><b>{count}</b><small>{detail}</small></button>)}</section>}
      <section className={styles.taskSearch}><input placeholder="搜索任务名称、店铺或项目" value={query} onChange={event => setQuery(event.target.value)} aria-label="搜索任务名称、店铺或项目"/><button className={styles.secondary} onClick={() => setQuery("")}>重置</button><button className={styles.primary} onClick={() => chooseAction("筛选任务")}>确定</button></section>
      <section className={styles.taskTable}><header><strong>{pathname.endsWith("/pending") ? "任务列表" : "最近任务"}</strong><span>{pathname.endsWith("/pending") ? "" : "按最近更新排序，点击任务可查看详情"}</span></header><div className={styles.taskColumns}><b>任务与最新进展</b><b>{pathname.endsWith("/pending") ? "关联范围" : "关联业务"}</b><b>状态与进度</b><b>时间信息</b><b>操作</b></div>{(pathname.endsWith("/pending") ? [["确认广告预算调整方案", "等待选择建议方案", "一号店", "待你确认", "剩余 5 小时", "去确认"], ["确认新品开发方向", "已筛选5个候选方向", "美国站夏季女装开发", "待你确认", "剩余 1 天", "去确认"]] : [["美国站潜力商品分析", "已找到20个候选商品，等待优先筛选规则", "通用业务", "待确认", "10分钟前", "查看"], ["一号店经营诊断", "分析流量、广告、转化率与商品表现", "一号店", "进行中", "30分钟前", "查看"], ["商品详情页优化", "已生成新标题、五点卖点及详情内容", "二号店", "已完成", "今天 10:12", "查看"], ["同步二号店商品数据", "店铺授权已过期，需要重新授权", "二号店", "异常", "10分钟前", "查看"], ["每日店铺经营简报", "每天 08:30 自动生成，关联一号店", "一号店", "定时运行", "下次 08:30", "查看"], ...demoDrafts.filter(d => d.kind === "task").map(d => [d.name, d.description || "本次演示新建任务", d.store, "草稿", "刚刚创建", "查看"])]).filter(row => row.join(" ").toLowerCase().includes(query.toLowerCase())).map((row, i) => <div className={styles.taskRow} key={row[0]}><span><strong>{row[0]}</strong><small>{row[1]}</small></span><span>{row[2]}</span><b data-state={row[3]}>{row[3]}</b><span>{row[4]}</span><button onClick={() => viewDetail({title:row[0],description:row[1],state:row[3],value:`${row[2]} · ${row[4]}`})}>{row[5]}</button></div>)}</section>
      <p className={styles.taskNote}>{pathname.endsWith("/pending") ? "只显示尚未确认的任务；确认后自动移出，退回的任务转至待修改。" : "自然语言发起任务 · 需人工确认的事项进入待确认 · 周期性执行在定时任务中统一配置。"}</p>
    </> : page.layout === "storeCenter" ? <>
      <header className={styles.header}><div><div className={styles.breadcrumb}>店铺中心</div><h1>统一管理店铺、商品与订单，让经营链路更清晰</h1><p>围绕店铺授权、商品同步和订单交付形成业务闭环，经营分析及 AI 执行由对应模块负责。</p></div></header>
      <section className={styles.dataCards}>{[["我的店铺", "管理店铺授权、平台站点与经营类型，统一查看连接状态及近期商品同步情况。", "授权状态 · 连接同步", "管理我的店铺", "/workbench/stores", "#62a9ff"], ["店铺商品", "统一查看店铺已上架商品，核对刊登状态、库存变化及各店商品同步记录。", "刊登状态 · 库存同步", "查看店铺商品", "/workbench/store-products", "#4fd1bd"], ["订单履约", "集中查看订单状态、发货与物流进度，跟进待处理异常及订单履约结果。", "发货进度 · 物流跟踪", "查看订单履约", "/workbench/store-orders", "#ad8aff"]].map(([title, body, chips, action, href, accent]) => <article className={styles.storeModule} key={title} style={{ "--accent": accent } as React.CSSProperties}><h2>{title}</h2><span className={styles.moduleBadge}>{title === "我的店铺" ? "授权与管理" : title === "店铺商品" ? "商品资产" : "交易交付"}</span><p>{body}</p><div className={styles.moduleChips}>{chips.split(" · ").map(chip => <small key={chip}>{chip}</small>)}</div><button onClick={() => navigateInline(`${href}?preview=1`)}>{action}</button></article>)}</section>
      <section className={styles.dataSteps}><header><h2>店铺业务如何流转</h2><p>从授权到商品同步、订单处理与发货履约，按业务步骤持续衔接</p></header><div>{[["01", "绑定并授权店铺", "选择平台、站点和店铺类型，完成连接及授权状态确认。"], ["02", "同步店铺商品", "拉取店铺商品及状态，核对刊登信息与库存。"], ["03", "接收并处理订单", "查看订单待办和异常，确认发货及处理要求。"], ["04", "完成发货履约", "同步物流与发货状态，跟踪交付进度及异常。"]].map(([n, title, body], i) => <article key={n} data-step={i}><b>{n}</b><strong>{title}</strong><p>{body}</p></article>)}</div></section>
      <section className={styles.storeDetails}><article><div><span>业务协同</span><h3>三个业务模块如何协同</h3><p>店铺授权后同步商品与订单，统一查看连接与履约状态，减少重复核对。</p><em>店铺授权 · 商品同步 · 订单履约</em></div><ul><li>我的店铺<span>授权与连接状态管理</span></li><li>店铺商品<span>刊登、库存及数据同步</span></li><li>订单履约<span>待办、发货及物流跟踪</span></li></ul></article><article><div><span>使用边界</span><h3>经营分析与 AI 执行明确分工</h3><p>店铺中心管理业务资产，经营分析进入驾驶舱，自动化执行进入 AI 工作台。</p><em>业务管理与智能运营分工明确</em></div><ul><li>店铺中心<span>店铺、商品与订单</span></li><li>运营驾驶舱<span>销售趋势及经营预警</span></li><li>AI 工作台<span>商品优化与运营任务</span></li></ul></article></section>
    </> : page.layout === "serviceJoin" ? <>
      <header className={styles.header}><div><div className={styles.breadcrumb}>{page.section}</div><h1>{page.title}</h1><p>{page.description}</p></div></header>
      <section className={styles.joinIntro}><div><span>生态合作</span><h2>成为硕米认证服务商</h2><p>提供机构资质、服务范围与案例信息，经审核后可申请上架生态服务。</p></div><aside><span>审核周期</span><strong>预计 3–7 个工作日</strong><small>以资料完整性及实际审核情况为准</small></aside></section>
      <section className={styles.joinGrid}><article><h2>入驻流程</h2>{[["01", "提交机构资料", "填写机构信息、服务领域与主要覆盖区域", "资料准备"], ["02", "资质与案例审核", "上传资质证明、团队介绍及代表服务案例", "资质审核"], ["03", "签署合作协议", "确认服务规范、交付标准与平台合作规则", "合作确认"], ["04", "上线服务", "配置服务内容、价格与交付周期后正式发布", "服务上线"]].map(([n, title, body, status], i) => <div className={styles.joinStep} key={n} data-step={i}><b>{n}</b><span><strong>{title}</strong><small>{body}</small></span><em>{status}</em></div>)}</article><aside><h2>申请入口</h2><div><b>入驻要求</b><span>主体资质、服务能力与交付条件</span></div><div><b>申请资料</b><span>机构信息、资质证明及服务案例</span></div><button className={styles.primary} onClick={() => chooseAction("提交入驻申请")}>提交入驻申请</button><section><b>合作说明</b><p>审核通过后，可在服务市场展示已确认的服务。应明确服务范围、交付要求及费用方式，并跟进客户需求、验收和后续服务。</p></section></aside></section>
    </> : page.layout === "services" ? <>
      <header className={styles.header}><div><div className={styles.breadcrumb}>生态服务</div><h1>连接专业服务资源，补齐跨境经营关键环节</h1><p>连接企业设立、品牌保护和店铺运营等专业服务资源，支持需求对接、交付跟进与统一管理。</p></div></header>
      <section className={styles.dataCards}>{[["服务市场", "汇集企业设立、品牌保护与店铺运营服务，可查看服务范围、办理周期及费用说明。", "专业服务", "浏览服务市场", "/workbench/services/market", "#62a9ff"], ["我的服务", "集中管理已提交和正在交付的服务需求，及时查看确认进度、交付节点及售后状态。", "需求管理", "查看我的服务", "/workbench/services/mine", "#4fd1bd"], ["申请加入", "面向具备专业能力的机构与服务团队，了解入驻条件，申请审核并发布服务。", "生态合作", "了解入驻要求", "/workbench/services/join", "#ad8aff"]].map(([title, body, label, action, href, accent]) => <article className={styles.dataCard} key={title} style={{ "--accent": accent } as React.CSSProperties}><h2>{title}</h2><p>{body}</p><div><span>{label}</span><button onClick={() => navigateInline(`${href}?preview=1`)}>{action}</button></div></article>)}</section>
      <section className={`${styles.dataSteps} ${styles.serviceSteps}`}><header><h2>如何获取服务</h2><p>按需选择服务，确认方案后提交需求，并持续跟进服务交付</p></header><div>{[["01", "查找服务", "按企业设立、品牌保护与店铺运营等业务场景筛选适合的服务，核对服务内容与适用地区。"], ["02", "了解方案", "了解服务范围、办理周期与费用，对关键交付条件进行确认，避免后续理解偏差。"], ["03", "提交需求", "填写业务目标、地区及具体要求，确认联系方式和需求范围，由服务方进一步评估方案。"], ["04", "跟进交付", "在「我的服务」查看办理阶段，跟进交付成果及待确认事项，必要时联系服务方。"]].map(([n, title, body], i) => <article key={n} data-step={i}><b>{n}</b><strong>{title}</strong><p>{body}</p></article>)}</div></section>
      <section className={styles.dataDetails}><article className={styles.serviceNote}><div><span>服务管理</span><h3>在哪里查看进度</h3><p>进入「我的服务」后，可按服务状态跟进确认事项、办理节点及交付结果，必要时与服务方核对。</p></div></article><article className={styles.serviceNote}><div><span>费用与资质</span><h3>服务信息如何确认</h3><p>申请前重点核对服务范围、报价与办理周期，并确认机构资质、资料要求和交付方式。</p></div></article></section>
    </> : page.layout === "tools" ? <>
      <header className={styles.header}><div><div className={styles.breadcrumb}>工具市场</div><h1>连接工具能力，让业务流程更高效</h1><p>发现官方工具、管理已启用能力，或申请专属定制服务，让工具按需参与实际业务。</p></div></header>
      <section className={styles.dataCards}>{[["官方工具", "浏览平台维护的官方工具，了解商品采集、POD素材等能力，以及适用范围与使用要求。", "发现与选用", "浏览官方工具", "/workbench/tools/official", "#62a9ff"], ["我的工具", "集中管理已启用的工具，查看授权状态、配置与使用入口，并按实际业务需要调用。", "统一管理", "管理我的工具", "/workbench/tools/mine", "#4fd1bd"], ["工具定制", "针对特殊采集、系统连接或自动化场景，提交定制需求，说明目标、数据来源和预期成果。", "专属服务", "了解定制服务", "/workbench/tools/custom", "#ad8aff"]].map(([title, body, label, action, href, accent]) => <article className={styles.dataCard} key={title} style={{ "--accent": accent } as React.CSSProperties}><h2>{title}</h2><p>{body}</p><div><span>{label}</span><button onClick={() => navigateInline(`${href}?preview=1`)}>{action}</button></div></article>)}</section>
      <section className={styles.capabilityBand}><header><h2>面向日常运营的工具能力</h2><span>按采集、内容、刊登和业务连接组织工具能力</span></header><div>{[["商品与数据采集", "采集并整理商品资料，为后续适配提供来源。"], ["素材及内容管理", "集中处理图片、贴图及订单关联素材。"], ["商品快速刊登", "核对必填资料，提升自有商品刊登效率。"], ["系统连接与定制", "按业务需求连接系统并配置执行流程。"]].map(([title, body], i) => <article key={title} data-step={i}><b>{title}</b><p>{body}</p></article>)}</div></section>
      <section className={styles.agentsBottom}><article><header><h2>标准工具使用流程</h2><span>从了解工具到正式调用，按实际权限与配置要求完成</span></header><div>{[["01", "发现工具", "按业务需要浏览适合的工具"], ["02", "了解能力", "确认适用范围、权限及费用"], ["03", "启用与配置", "完成必要授权和使用配置"], ["04", "按需使用", "在支持的业务流程中调用"]].map(([n, title, body], i) => <button key={n} data-step={i} onClick={() => navigateInline(`${i < 2 ? "/workbench/agents/market" : "/workbench/agents/mine"}?preview=1`)}><b>{n}</b><span><strong>{title}</strong><small>{body}</small></span></button>)}</div></article><aside><h3>工具启用后在哪里使用</h3><p>启用后可在「我的工具」管理和配置。支持的工具可在任务或智能体中调用。</p><hr/><h3>了解授权要求与服务费用</h3><p>工具权限、额度与费用以服务规则为准。定制服务需评估报价、验收并完成授权。</p></aside></section>
    </> : page.layout === "agents" ? <>
      <header className={styles.header}><div><div className={styles.breadcrumb}>智能市场</div><h1>{page.title}</h1><p>汇聚标准化与定制化智能体，按业务需求选择、配置与使用，让 AI 参与实际经营。</p></div></header>
      <section className={styles.dataCards}>{[["智能体市场", "汇集可用智能体的能力、适用场景与使用说明，按商品和运营等业务需求选择启用。", "发现与启用", "浏览智能体", "/workbench/agents/market", "#62a9ff"], ["我的智能体", "统一管理已启用的智能体，查看使用状态、适用范围及配置，并快速进入实际任务。", "统一管理", "查看我的智能体", "/workbench/agents/mine", "#4fd1bd"], ["智能体定制", "当标准智能体无法满足特定业务流程时，可提交定制需求，评估后再确认方案与费用。", "专属服务", "了解定制服务", "/workbench/agents/custom", "#ad8aff"]].map(([title, body, label, action, href, accent]) => <article className={styles.dataCard} key={title} style={{ "--accent": accent } as React.CSSProperties}><h2>{title}</h2><p>{body}</p><div><span>{label}</span><button onClick={() => navigateInline(`${href}?preview=1`)}>{action}</button></div></article>)}</section>
      <section className={styles.capabilityBand}><header><h2>可持续扩展的智能体能力体系</h2><span>面向不断变化的业务需求，灵活扩展与组合智能体能力</span></header><div>{[["能力持续扩展", "逐步接入更多业务智能体，覆盖新的经营场景。"], ["按需选择组合", "按选品、刊登和运营环节组合智能体，减少重复操作。"], ["灵活配置使用", "按任务选择模板和参数，在支持的智能体中配置知识库。"], ["适应业务变化", "经营目标或平台规则变化时，可灵活调整智能体配置与组合。"]].map(([title, body], i) => <article key={title} data-step={i}><b>{title}</b><p>{body}</p></article>)}</div></section>
      <section className={styles.agentsBottom}><article><header><h2>如何开始使用</h2><span>选择、了解、启用和使用，按业务需要逐步完成</span></header><div>{[["01", "发现智能体", "根据需求选择适合的智能体"], ["02", "了解能力", "查看能力、权益和使用条件"], ["03", "启用与配置", "启用并完成支持的功能配置"], ["04", "进入使用", "在工作台或任务中调用智能体"]].map(([n, title, body], i) => <button key={n} data-step={i} onClick={() => chooseAction(title)}><b>{n}</b><span><strong>{title}</strong><small>{body}</small></span></button>)}</div></article><aside><h3>启用后在哪里调用</h3><p>启用后在「我的智能体」统一管理，并通过支持的工作台或任务调用。</p><hr/><h3>能力、权益与计费说明</h3><p>能力、权益及计费以服务规则为准，专属定制由专员进一步评估。</p></aside></section>
    </> : page.layout === "unavailable" ? <>
      <header className={styles.header}><div><div className={styles.breadcrumb}>{page.section}</div><h1>{page.title}</h1><p>{page.description}</p></div></header>
      <section className={styles.unavailable}><span>功能筹备中</span><h2>暂未开放</h2><p>{pathname.includes("selected") ? "平台正在审核优质供应商和商品资源。开放后可按品质与供货能力选品，进入我的数据，后续可在刊登管理中管理。" : "正在接入平台自有货源并完善商品质量审核规则。开放后可浏览自营商品，并保存至我的数据，后续从刊登管理处理。"}</p><hr/><small>开放时间以通知中心的正式公告为准。</small></section>
    </> : pathname === "/workbench/ai/knowledge" ? <>
      <header className={styles.header}>
        <div>
          <div className={styles.breadcrumb}>AI工作台 / 知识库</div>
          <h1>知识库</h1>
          <p className={styles.knowledgeIntroLead}>让 AI 有知识可参考，更准确地理解你的业务需求。</p>
          <p className={styles.knowledgeIntroSupporting}>无论是平台预设的官方知识，还是你自己的业务资料，都可以在使用 AI 时按需引用。</p>
        </div>
        <button type="button" className={styles.knowledgeCreateAction} onClick={()=>navigateInline("/workbench/ai/chat/new?preview=1&knowledgeMode=create")}>去创建知识库</button>
      </header>
      <div className={styles.knowledgeTabRow}>{tabNavigation}</div>
      <section className={styles.knowledgeIntroGrid} aria-label="选择知识库">
        <article className={styles.knowledgeIntroCard} data-knowledge-entry="official">
          <div className={styles.knowledgeIntroTop}>
            <span className={styles.knowledgeIntroIcon} aria-hidden="true"><BookOpen size={23}/></span>
            <div className={styles.knowledgeIntroHeading}>
              <span className={styles.knowledgeIntroType}>平台预设</span>
              <h2>官方知识库</h2>
              <p>平台提前整理并预设好的知识，可直接选择，让 AI 在会话、任务或智能体中按需引用。</p>
            </div>
          </div>
          <div className={styles.knowledgeIntroExample}><strong>例如：</strong><p>做 SHEIN 商品优化时，可引用电商运营方法。</p></div>
          <div className={styles.knowledgeIntroTags} aria-label="官方知识库内容">
            {["运营方法"].map(tag=><span key={tag}>{tag}</span>)}
          </div>
          <button type="button" className={styles.primary} onClick={()=>navigateInline("/workbench/ai/knowledge/official?preview=1")}>浏览官方知识</button>
        </article>
        <article className={styles.knowledgeIntroCard} data-knowledge-entry="mine">
          <div className={styles.knowledgeIntroTop}>
            <span className={styles.knowledgeIntroIcon} aria-hidden="true"><LibraryBig size={23}/></span>
            <div className={styles.knowledgeIntroHeading}>
              <span className={styles.knowledgeIntroType}>自己管理</span>
              <h2>我的知识库</h2>
              <p>管理自己的业务资料，以及已启用的官方知识，在需要时统一提供给 AI 引用。</p>
            </div>
          </div>
          <div className={styles.knowledgeIntroExample}><strong>例如：</strong><p>保存品牌规范、商品资料和企业要求，让 AI 结合你的业务规则完成工作。</p></div>
          <div className={styles.knowledgeIntroTags} aria-label="我的知识库功能">
            {["业务资料","品牌要求","按需引用","知识复用"].map(tag=><span key={tag}>{tag}</span>)}
          </div>
          <button type="button" className={styles.primary} onClick={()=>navigateInline("/workbench/ai/knowledge/mine?preview=1")}>管理我的知识库</button>
        </article>
      </section>
      <aside className={styles.knowledgeIntroFlow} aria-label="知识引用说明">
        <div className={styles.knowledgeIntroFlowHeading}><Info size={20} aria-hidden="true"/><strong>知识如何帮助 AI？</strong></div>
        <div className={styles.knowledgeIntroFlowContent}>
          <ol className={styles.knowledgeIntroFlowSteps}>
            <li><Layers3 size={19} aria-hidden="true"/><span>选择知识</span><small>从官方预设或我的知识中选择</small></li>
            <li><MessageSquare size={19} aria-hidden="true"/><span>在 AI 工作中引用</span><small>用于支持的会话、任务或智能体</small></li>
            <li><Zap size={19} aria-hidden="true"/><span>AI 参考知识执行任务</span><small>结合选中的知识辅助完成工作</small></li>
          </ol>
          <p>官方知识和我的知识库都可以被 AI 引用，区别在于来源和管理方式。</p>
        </div>
      </aside>
    </> : <>
     <header className={styles.header}><div><div className={styles.breadcrumb}>{page.section}</div><h1>{page.title}</h1><p>{page.description}</p></div>{page.layout === "libraryHub" ? <button className={styles.primary} onClick={() => chooseAction(pathname.includes("projects") ? "新建项目" : pathname.includes("knowledge") ? "新增知识" : pathname.includes("skills") ? "新建技能" : "导出成果")}>{pathname.includes("projects") ? "＋ 新建项目" : pathname.includes("knowledge") ? "＋ 添加知识" : pathname.includes("skills") ? "＋ 新建技能" : "导出成果"}</button> : <button className={styles.primary} onClick={() => chooseAction("新建")}>{pathname.includes("goals") ? "新建目标" : "新建记录"}</button>}</header>
     {tabNavigation}
    {page.metrics?.length ? <section className={styles.metrics}>{page.metrics.map(([label, value, hint], i) => <article className={styles.metric} key={label} data-step={i}><span>{label}</span><strong>{value}</strong><small>{hint}</small></article>)}</section> : null}
     {page.cards?.length ? <section className={styles.cards}>{page.cards.map(([title, body, action], index) => <article className={styles.card} key={title} style={{ "--accent": ["#00cfe8", "#7367f0", "#28c76f", "#ff9f43"][index % 4] } as React.CSSProperties}><div className={styles.cardHeading}><h2>{title}</h2><span>{index === 0 ? "查阅与启用" : index === 1 ? "管理与复用" : "团队协作"}</span></div><p>{body}</p><button className={styles.secondary} onClick={() => { if (page.layout !== "libraryHub") return chooseAction(action); const base = pathname === "/workbench/ai/knowledge" ? "/workbench/ai/knowledge" : pathname === "/workbench/agents/skills" ? "/workbench/agents/skills" : pathname === "/workbench/ai/reports" ? "/workbench/ai/reports" : "/workbench/ai/projects"; const target = pathname === "/workbench/ai/knowledge" ? (index === 0 ? "official" : "mine") : pathname === "/workbench/agents/skills" ? ["official", "mine", "team"][index] : pathname === "/workbench/ai/reports" ? ["recent", "favorites", "all"][index] : ["active", "recent", "templates"][index]; navigateInline(`${base}/${target}?preview=1`); }}>{action}<span aria-hidden="true">→</span></button></article>)}</section> : null}
    {page.filters?.length ? <section className={styles.filters} data-shuomi-filter="balanced" aria-label="筛选条件">
      <div data-shuomi-filter-left><input aria-label="搜索列表" placeholder={page.filters.find(filter=>filter.includes("搜索")||filter.includes("关键词"))||"搜索名称或关键词"} value={query} onChange={event=>setQuery(event.target.value)}/></div>
      <div data-shuomi-filter-right>{page.filters.filter(filter=>!filter.includes("搜索")&&!filter.includes("关键词")).map(filter=><select key={filter} aria-label={filter} defaultValue={filter}><option>{filter}</option><option>近7天</option><option>全部</option><option>待处理</option></select>)}<button className={styles.secondary} onClick={()=>{setQuery("");setNotice("筛选条件已重置。")}}>重置</button><button className={styles.primary} onClick={()=>setNotice("已按当前条件更新列表。")}>确认</button></div>
     </section> : null}
     {page.rows?.length ? <section className={styles.list}><div className={styles.listHeading}><div><span className={styles.eyebrow}>{page.layout === "libraryHub" ? "内容概览" : page.title === "我的账户" ? "ACCOUNT ACTIVITY" : "BUSINESS OVERVIEW"}</span><h2>{page.title === "经营建议" ? "建议队列" : page.title === "店铺矩阵" ? "店铺经营表现" : page.title === "我的账户" ? "最近动态" : pathname === "/workbench/ai/knowledge" ? "官方知识推荐" : pathname === "/workbench/agents/skills" ? "官方技能推荐" : `我的${page.title}`}</h2></div>{pathname === "/workbench/ai/knowledge" ? <button className={styles.secondary} onClick={() => navigateInline("/workbench/ai/knowledge/official?preview=1")}>查看全部官方知识 →</button> : pathname === "/workbench/agents/skills" ? <button className={styles.secondary} onClick={() => navigateInline("/workbench/agents/skills/official?preview=1")}>查看全部官方技能 →</button> : <button className={styles.secondary} onClick={() => chooseAction("导出")}>导出记录</button>}</div>{rows.length ? rows.map((row, index) => <button className={styles.row} key={`${row.title}-${index}`} onClick={() => pathname === "/workbench/ai/knowledge" ? navigateInline("/workbench/ai/knowledge/official?preview=1") : pathname === "/workbench/agents/skills" ? navigateInline("/workbench/agents/skills/official?preview=1") : viewDetail({title:row.title,description:row.detail,state:row.state,value:row.value})}><span className={styles.rowDot} aria-hidden="true" /><span className={styles.rowMain}><strong>{row.title}</strong><small>{row.detail}</small></span><span className={styles.rowValue}>{row.value}</span><span className={styles.status}>{row.state ?? "查看"}</span><span className={styles.arrow}>›</span></button>) : <p className={styles.empty}>没有符合条件的记录，请调整搜索内容。</p>}</section> : null}
    {page.rows?.length ? null : <section className={styles.workflow}><div className={styles.listHeading}><div><span className={styles.eyebrow}>WORKFLOW</span><h2>业务如何流转</h2></div><p>按实际业务步骤持续推进</p></div><div className={styles.steps}>{["确认需求", "匹配资源", "执行处理", "查看结果"].map((step, index) => <button className={styles.step} key={step} onClick={() => chooseAction(step)}><b>0{index + 1}</b><span>{step}</span><small>{["明确目标和范围", "查看可用能力", "按确认方案推进", "记录并复核结果"][index]}</small></button>)}</div></section>}
    <footer className={styles.footer}><span>本地交互原型 · 示例信息仅用于页面演示</span><button onClick={() => chooseAction("了解使用方式")}>了解使用方式 →</button></footer>
    </>}
  </div>;
}
