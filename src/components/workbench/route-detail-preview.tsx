"use client";
import type {ReactNode} from "react";
import {submitDemoReview,useDemoReview,reviewStage} from "./admin-demo-review";
import {useAdminDemoReleases,type AdminDemoRelease} from "./admin-demo-catalog";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./route-detail-preview.module.css";
import dataCustomStyles from "./showcase-data-customization-dialog.module.css";
import {customDeliveryDemo,canSeeCustomDelivery,customDeliveryUrl} from "./showcase-custom-delivery-demo";
import { ChatNewPreview } from "./chat-new-preview";
import { ShowcaseChatCollections } from "./showcase-chat-collections";
import { PreferredApplicationPreview } from "./preferred-application-preview";
import {ShowcaseMyDataBatches} from "./showcase-my-data-batches";
import {ShowcaseDataServiceDialog} from "./showcase-data-service-dialog";
import { AccountProfilePreview } from "./account-profile-preview";
import {KnowledgeGroupManager} from "./showcase-knowledge-groups";
import {PlanDetail} from "./route-plans-detail";
import {PublishedKnowledgeCatalog} from "./published-knowledge-catalog";


const routes: Record<string, { section: string; title: string; description: string }> = {
  "/workbench/ai/chat/new": { section: "AI工作台 / 硕米Chat", title: "新建会话", description: "有什么想交给硕米？直接描述问题或工作目标，硕米协助整理并回复。" },
  "/workbench/ai/chat/recent": { section: "AI工作台 / 硕米Chat", title: "最近会话", description: "选择一条会话，继续上次的交流。" },
  "/workbench/ai/chat/saved": { section: "AI工作台 / 硕米Chat", title: "收藏会话", description: "重要会话集中保存，点击可继续交流。" },
  "/workbench/ai/tasks/running": { section: "AI工作台 / 任务中心", title: "进行中任务", description: "按当前执行阶段查看任务进度与预计完成时间。" },
  "/workbench/ai/tasks/completed": { section: "AI工作台 / 任务中心", title: "已完成任务", description: "查看执行结果、报告和同步记录；完成任务保持只读。" },
  "/workbench/ai/tasks/errors": { section: "AI工作台 / 任务中心", title: "异常任务", description: "集中查看失败原因、权限问题及恢复建议。" },
  "/workbench/ai/tasks/scheduled": { section: "AI工作台 / 任务中心", title: "定时任务", description: "按设定时间自动运行；统一管理频率、授权范围与执行结果。" },
  "/workbench/ai/projects/active": { section: "AI工作台 / 项目中心", title: "进行中项目", description: "查看项目进度与关联资源，创建、配置及管理项目执行计划。" },
  "/workbench/ai/projects/recent": { section: "AI工作台 / 项目中心", title: "最近访问", description: "继续查看近期打开的项目与当前执行进度。" },
  "/workbench/ai/projects/templates": { section: "AI工作台 / 项目中心", title: "项目模板", description: "选择适用业务场景的官方模板，查看介绍后创建项目。" },
  "/workbench/ai/projects/archived": { section: "AI工作台 / 项目中心", title: "已归档项目", description: "归档项目的资料与报告将继续保留，查看详情后可申请恢复。" },
  "/workbench/ai/projects/mine": { section: "AI工作台 / 项目中心", title: "我的项目", description: "查看项目进度与关联资源，创建、配置及管理项目执行计划。" },
  "/workbench/ai/knowledge/official": { section: "AI工作台 / 知识库", title: "官方知识库", description: "按业务需求查找和启用官方参考知识，选择后可在会话或任务中主动引用。" },
  "/workbench/ai/knowledge/mine": { section: "AI工作台 / 知识库", title: "我的知识库", description: "管理已启用的官方知识和自行创建的知识库，需要时主动关联到会话或任务。" },
  "/workbench/ai/knowledge/archived": { section: "AI工作台 / 知识库", title: "已归档", description: "恢复或清理已归档的知识资源。" },
  "/workbench/ai/knowledge/team": { section: "AI工作台 / 知识库", title: "团队知识库", description: "团队知识库功能暂未开放。你可以先使用官方知识库或我的知识库。" },
  "/workbench/agents/skills/official": { section: "AI工作台 / 技能库", title: "官方模板", description: "按需查找和启用标准技能，启用后会出现在「我的技能」，使用时再关联到会话或任务。" },
  "/workbench/agents/skills/mine": { section: "AI工作台 / 技能库", title: "我的技能", description: "管理已启用的官方技能和自己保存的技能，需要时直接带入会话。" },
  "/workbench/agents/skills/team": { section: "AI工作台 / 技能库", title: "团队技能", description: "团队技能暂未开放。你可以先使用官方模板或我的技能。" },
  "/workbench/ai/reports/recent": { section: "AI工作台 / 我的报告", title: "最近生成", description: "按生成时间查看最新报告、方案和业务文件。" },
  "/workbench/ai/reports/favorites": { section: "AI工作台 / 我的报告", title: "已收藏", description: "集中查看值得反复使用的报告、方案与素材。" },
  "/workbench/ai/reports/all": { section: "AI工作台 / 我的报告", title: "全部成果", description: "按成果类型和关联业务查找全部已生成的工作成果。" },
  "/workbench/supply/catalogs": { section: "供应市场 / 货盘集成", title: "货盘集成", description: "浏览已接入货盘并选择商品，或提交未接入货盘的对接申请，统一衔接数据、适配与发布流程。" },
  "/workbench/supply/catalogs/selection": { section: "供应市场 / 货盘集成 / 货盘选品", title: "货盘选品", description: "选择货盘并使用商品采集插件获取商品，采集结果统一在「我的数据」查看。" },
  "/workbench/supply/catalogs/apply": { section: "供应市场 / 货盘集成 / 申请对接", title: "申请对接", description: "填写货盘基本信息并提交申请，硕米专员将与您联系确认对接安排。" },
  "/workbench/supply/applications": { section: "供应市场 / 优选申请", title: "优选申请", description: "管理提交至硕米优选的商品申请，查看审核状态及处理结果。" },
  "/workbench/supply/applications/new": { section: "供应市场 / 优选申请 / 发起申请", title: "发起申请", description: "选择符合条件的商品并提交资料，申请进入硕米优选商品池。" },
  "/workbench/supply/applications/progress": { section: "供应市场 / 优选申请 / 申请记录", title: "申请记录", description: "仅记录已完成审核的申请；未通过可查看原因、修改资料后重新申请。" },
  "/workbench/supply/applications/records": { section: "供应市场 / 优选申请 / 申请记录", title: "申请记录", description: "查看已提交的优选申请及其历史审核结果。" },
  "/workbench/data/market": { section: "数据服务 / 数据市场", title: "数据市场", description: "汇集主流电商平台产品数据，当前开放 Amazon，更多平台将陆续接入。" },
  "/workbench/data/api": { section: "数据服务 / API管理", title: "API管理", description: "管理 API 密钥、调用权限、额度限制和费用，让客户系统安全调用已开通的数据能力。" },
  "/workbench/data/mine": { section: "数据服务 / 我的数据", title: "我的数据", description: "统一管理采集的数据批次。可下载原始数据；需上架时可转入待上传，进一步整理商品资料。" },
  "/workbench/services/market": { section: "生态服务 / 服务市场", title: "服务市场", description: "围绕企业设立、品牌保护、店铺开通和日常运营，提供专业服务支持。" },
  "/workbench/services/mine": { section: "生态服务 / 我的服务", title: "我的服务", description: "统一查看已提交和正在交付的服务，跟进确认、交付与售后进度。" },
  "/workbench/tools/official": { section: "工具市场 / 官方工具", title: "官方工具", description: "浏览官方维护的电商工具，启用后可用于智能体与业务流程。" },
  "/workbench/tools/mine": { section: "工具市场 / 我的工具", title: "我的工具", description: "管理已启用工具的授权状态、配置和使用入口。" },
  "/workbench/tools/custom": { section: "工具市场 / 工具定制", title: "工具定制", description: "针对特殊采集、系统连接或自动化场景提交定制需求。" },
  "/workbench/tools/custom/new": { section: "工具市场 / 工具定制", title: "提交工具定制需求", description: "描述需要定制的工具及运行规则，由专员评估技术方案和报价。" },
  "/workbench/tools/custom/progress": { section: "工具市场 / 工具定制", title: "我的工具定制需求", description: "查看工具定制申请的状态、技术评估及后续交付安排。" },
  "/workbench/plans/options": { section: "套餐与权益 / 套餐方案", title: "套餐方案", description: "企业基础服务、AI积分、数据额度与共享存储分别计量和结算。" },
  "/workbench/plans/entitlements": { section: "套餐与权益 / 我的权益", title: "我的权益", description: "汇总企业已购的店铺、积分、数据与存储资源。" },
  "/workbench/plans/usage": { section: "套餐与权益 / 用量明细", title: "用量明细", description: "查看店铺费用、充值到账、赠送到账与实际使用扣减的完整流水。" },
  "/workbench/plans/top-up": { section: "套餐与权益 / 充值中心", title: "充值中心", description: "统一管理钱包充值、店铺续费、积分、数据与企业存储扩容。" },
  "/workbench/plans/orders": { section: "套餐与权益 / 账单与订单", title: "账单与订单", description: "集中查看店铺续费、积分充值、数据充值、存储扩容及服务订单。" },
  "/workbench/account/profile/business": { section: "我的账户 / 账户资料 / 经营画像", title: "经营画像", description: "让系统理解你的经营阶段、资源条件和实际需求。" },
  "/workbench/account/profile/verification": { section: "我的账户 / 账户资料 / 认证信息", title: "认证信息", description: "完成个人或企业主体认证，便于后续业务服务与合作申请时核验主体信息。" },
};

const dataMarket = [
  ["商品数据", "覆盖商品信息、价格、类目、图片与变体等数据，按平台及站点获取。", "已开放", "商品信息 · 平台与站点"],
  ["市场趋势数据", "面向市场热度、品类变化和消费需求趋势的数据分析服务。", "暂未开放", "趋势分析 · 品类热度"],
  ["关键词数据", "围绕搜索关键词、趋势词和市场关注度的专题数据服务。", "暂未开放", "关键词 · 市场关注度"],
  ["店铺数据", "涵盖店铺商品结构、经营表现与业务分析相关的数据资源。", "暂未开放", "店铺经营 · 数据分析"],
  ["品牌数据", "提供品牌维度、市场表现和商品关联等数据服务能力。", "暂未开放", "品牌洞察 · 商品关联"],
  ["定制数据", "根据实际业务目标，自定义数据范围、字段、规模、更新与交付要求。", "按需定制", "专属数据 · 按需交付"],
];
const services = [
  ["公司注册", "协助梳理企业设立所需资料，了解办理事项与申请流程。", "注册方案咨询 · 申请资料指导 · 办理进度跟进", "企业服务"],
  ["商标注册", "围绕品牌保护和注册需求，了解申请准备及办理事项。", "注册前查询 · 申请材料整理 · 注册进度跟进", "企业服务"],
  ["店铺开通服务", "协助梳理平台开户入驻准备事项，跟进资料提交与开通流程。", "开通流程指导 · 申请资料准备 · 开通过程协助", "店铺服务"],
  ["店铺代运营", "围绕日常店铺运营与商品管理，了解可协作的服务内容。", "商品与店铺管理 · 日常运营执行 · 经营数据分析", "店铺服务"],
];
const products = ["复古水洗牛仔外套", "便携式户外折叠收纳箱", "北欧风陶瓷餐具套装", "女士轻奢链条单肩包", "无线蓝牙头戴式耳机", "大容量运动保温水壶"];

export function RouteDetailPreview({ pathname, organizationId="SM-ENT-000001", memberId="admin",tabNavigation }: { pathname: string;organizationId?:string;memberId?:string;tabNavigation?:ReactNode }) {
  const page = routes[pathname];
  if (!page) return null;
  if (pathname === "/workbench/supply/applications" || pathname.startsWith("/workbench/supply/applications/")) return <PreferredApplicationPreview key={pathname+"-"+organizationId+"-"+memberId} pathname={pathname} organizationId={organizationId} memberId={memberId} />;
  if (pathname === "/workbench/account/profile/business" || pathname === "/workbench/account/profile/verification") return <AccountProfilePreview key={pathname+"-"+organizationId+"-"+memberId} pathname={pathname} organizationId={organizationId} memberId={memberId} />;
  return <RoutePage key={pathname+"-"+organizationId+"-"+memberId} page={page} pathname={pathname} organizationId={organizationId} memberId={memberId} tabNavigation={tabNavigation} />;
}

export function hasRouteDetailPreview(pathname: string) { return pathname in routes; }

function RoutePage({ page, pathname,organizationId,memberId,tabNavigation }: { page: { section: string; title: string; description: string }; pathname: string;organizationId:string;memberId:string;tabNavigation?:ReactNode }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState("全部");
  const catalogReview=useDemoReview("catalogReview",organizationId,memberId);
  async function submitCatalogReview(form:HTMLFormElement){
   if(!form.checkValidity()){form.reportValidity();return}
   const data=new FormData(form);if(["catalogName","catalogWebsite","catalogContact","catalogCategory"].some(name=>!String(data.get(name)??"").trim()))return;
   try{const row=await submitDemoReview("catalogReview",organizationId,memberId);if(row)setMessage("对接申请已保存到本地演示审核队列："+row.id);else setMessage("当前工作空间不支持后台联动演示。");}
   catch(error){setMessage(error instanceof Error?error.message:"保存申请失败，请检查浏览器存储权限。");return}
   submit("提交对接申请");
  }

  const adminDataProducts=useAdminDemoReleases("dataProducts");
  const [adminDataDetail,setAdminDataDetail]=useState<AdminDemoRelease|null>(null);
  const [message, setMessage] = useState("");
  const [operation,setOperation] = useState<string|null>(null);
  const [dataServiceCategory,setDataServiceCategory] = useState<string|null>(null);
  const [filters, setFilters] = useState<Record<string,string>>({});
  const setFilter = (name:string, value:string) => setFilters(old=>({...old,[name]:value}));
  const resetFilters = () => setFilters({});
  const submit = (label:string) => {
    // Filters are local and immediately update the visible collection.
    // Every other action must open a scoped dialog rather than fake a save.
    if(/确认筛选|筛选$|^确定$/.test(label)){
      setMessage("已根据当前筛选条件更新演示列表，未请求真实业务数据。");
      return;
    }
    setMessage("");
    setOperation(label);
  };
  useEffect(()=>{
    if(!operation)return;
    const handle=(event:KeyboardEvent)=>{if(event.key==="Escape"){event.preventDefault();setOperation(null)}};
    document.addEventListener("keydown",handle);return()=>document.removeEventListener("keydown",handle);
  },[operation]);
  const header = <header data-chat-page-intro={pathname==="/workbench/ai/chat/new"?true:undefined} className={styles.header}><div><div>{pathname.startsWith("/workbench/ai/chat/")?"AI工作台 / 硕米Chat":page.section}</div><h1>{pathname.startsWith("/workbench/ai/chat/")?"硕米Chat":page.title}</h1><p>{pathname.startsWith("/workbench/ai/chat/")?"发起新会话、继续历史工作、收藏重要成果，协同业务资料与智能执行。":page.description}</p></div><div className={styles.headerActions}>{pathname === "/workbench/data/market" ? <button onClick={() => router.push("/workbench/data/mine?preview=1")}>我的数据</button> : pathname === "/workbench/data/api" ? <><button onClick={() => submit("开发文档")}>开发文档</button><button className={styles.primary} onClick={() => submit("创建API密钥")}>创建API密钥</button></> : pathname.startsWith("/workbench/ai/knowledge/") ? <button type="button" className={styles.primary} onClick={()=>router.push("/workbench/ai/chat/new?preview=1&knowledgeMode=create")}>去创建知识库</button> : pathname === "/workbench/services/market" ? null : null}</div></header>;
  const toolbar = (tabs: string[]) => <div className={styles.toolbar} data-shuomi-filter="balanced"><div data-shuomi-filter-left><input aria-label="搜索名称或关键词" value={query} onChange={e=>setQuery(e.target.value)} placeholder="搜索名称或关键词"/></div><div data-shuomi-filter-right>{tabs.map(tab=><button key={tab} className={active===tab?styles.selected:""} onClick={()=>setActive(tab)}>{tab}</button>)}<button onClick={()=>{setQuery("");setActive("全部")}}>重置</button><button className={styles.primary} onClick={()=>submit("筛选")}>确认</button></div></div>;
  const isChatNew = pathname === "/workbench/ai/chat/new";
  const chatCollectionPage = pathname === "/workbench/ai/chat/recent" || pathname === "/workbench/ai/chat/saved";
  const isLibraryPage = pathname.startsWith("/workbench/ai/projects/") || pathname.startsWith("/workbench/ai/knowledge/") || pathname.startsWith("/workbench/agents/skills/") || pathname.startsWith("/workbench/ai/reports/"); const isTaskDetail = pathname.startsWith("/workbench/ai/tasks/");
  const isSupplyPage = pathname.startsWith("/workbench/supply/catalogs") || pathname.startsWith("/workbench/supply/applications");
  const commerceArea = pathname.startsWith("/workbench/data/") ? "data" : pathname.startsWith("/workbench/plans/") ? "plans" : pathname.startsWith("/workbench/account/") ? "account" : undefined;
  const libraryPage = pathname === "/workbench/ai/projects/templates" ? "project-templates" : pathname === "/workbench/ai/knowledge/official" ? "knowledge-official" : (pathname === "/workbench/ai/knowledge/mine"||pathname === "/workbench/ai/knowledge/archived") ? "knowledge-mine" : pathname === "/workbench/ai/knowledge/team" ? "knowledge-team" : pathname === "/workbench/agents/skills/official" ? "skills-official" : pathname === "/workbench/agents/skills/mine" ? "skills-mine" : pathname === "/workbench/agents/skills/team" ? "skills-team" : pathname.startsWith("/workbench/ai/reports/") ? "report-list" : undefined;
  return <main data-chat-page={isChatNew?true:undefined} data-commerce-unified={commerceArea} data-library-page={libraryPage} data-task-detail={isTaskDetail ? pathname.split("/").at(-1) : undefined} className={`${styles.page} ${isChatNew ? styles.chatNewPage : ""} ${chatCollectionPage ? styles.chatCollectionPage : ""} ${isLibraryPage ? styles.libraryDetailPreview : ""} ${isSupplyPage ? styles.supplyDetailPreview : ""} ${isTaskDetail ? styles.taskDetailPreview : ""}`}>{message && <div className={styles.message} role="status">{message}<button type="button" aria-label="关闭提示" onClick={() => setMessage("")}>×</button></div>}
    {operation&&<div className={styles.operationBackdrop} onMouseDown={e=>{if(e.target===e.currentTarget)setOperation(null)}}>
      <section role="dialog" aria-modal="true" aria-label={operation} className={styles.operationDialog}>
        <div className={styles.operationHead}><div><small>业务操作 · 演示预览</small><h2>{operation}</h2></div><button type="button" aria-label="关闭操作弹窗" onClick={()=>setOperation(null)}>×</button></div>
        <p>此入口已响应点击，但 GitHub Pages 版本不连接真实业务服务。正式流程需要在已授权的工作台中完成，演示版不会提交申请、生成密钥、修改店铺或产生费用。</p>
        <div className={styles.operationSummary}><b>当前所在页面</b><span>{page.section}</span><b>操作</b><span>{operation}</span><b>执行状态</b><span>未执行 · 等待正式业务系统接入</span></div>
        <footer><button type="button" autoFocus onClick={()=>setOperation(null)}>返回页面</button></footer>
      </section>
    </div>}
    {dataServiceCategory==="定制数据"?<DataCustomizationDemo organizationId={organizationId} memberId={memberId} onClose={()=>setDataServiceCategory(null)}/>:dataServiceCategory&&<ShowcaseDataServiceDialog category={dataServiceCategory} organizationId={organizationId} memberId={memberId} onClose={()=>setDataServiceCategory(null)}/>}
    {header}
    {!pathname.startsWith("/workbench/ai/chat/")&&tabNavigation}
    {pathname.startsWith("/workbench/plans/") && <PlanDetail organizationId={organizationId} memberId={memberId} pathname={pathname} active={active} setActive={setActive} query={query} setQuery={setQuery} submit={submit} filters={filters} setFilter={setFilter} resetFilters={resetFilters} router={router}/>}
    {pathname === "/workbench/account/profile/business" && <><section className={styles.noticeBar}><div><b>完善经营画像，让系统知道如何为你工作</b><span>画像不会改变首页，也不会自动替你做决定；用于业务分类、统计分析和服务沟通，让智能体与服务贴近真实经营情况。</span></div></section><section className={styles.accountOrgManagement}><header><h2>维护经营画像</h2><p>经营信息帮助你减少重复说明，可随时调整。</p></header><div>{[["01","让智能体更懂你的业务","结合角色、店铺阶段、平台与站点，减少重复说明。"],["02","让执行建议更符合实际","根据店铺类型、工厂与供应链条件判断可执行范围。"],["03","让服务沟通更高效","提前了解所需服务，减少无关信息和重复沟通。"]].map(([n,title,desc])=><article key={n}><b>{n}</b><h3>{title}</h3><p>{desc}</p></article>)}</div></section><section className={styles.split}><article><h2>经营情况</h2><p>这些信息帮助硕米理解你的业务背景，提供更贴合的经营建议。</p><div className={styles.formGrid}><label>用户角色<select><option>跨境电商卖家</option><option>电商创业者</option><option>工厂与供应商</option><option>企业客户</option></select></label><label>经营阶段<select><option>已有店铺，正在增长</option><option>刚开始创业</option><option>准备拓展新市场</option></select></label><label>经营平台<input defaultValue="Amazon、TikTok Shop"/></label><label>主要站点<input defaultValue="美国站"/></label><label>店铺类型<select><option>自营店</option><option>半托管</option><option>全托管</option></select></label><label>工厂情况<select><option>自有工厂</option><option>合作供应商</option><option>暂无稳定供应链</option></select></label></div><button className={styles.primary} onClick={()=>submit("保存经营画像")}>保存经营画像</button></article><article><h2>当前经营目标</h2><p>重点关注</p>{["商品选品与市场机会", "店铺日常运营与增长", "稳定供应链与商品开发", "AI团队协同执行"].map(x=><p key={x}><label><input type="checkbox" defaultChecked/>{x}</label></p>)}</article></section></>}
    {pathname === "/workbench/account/profile/verification" && <><section className={styles.tabs} aria-label="主体认证类型"><button type="button" className={active!=="企业认证"?styles.selected:""} onClick={()=>setActive("个人认证")}>个人认证</button><button type="button" className={active==="企业认证"?styles.selected:""} onClick={()=>setActive("企业认证")}>企业认证</button></section><section className={styles.noticeBar}><div><b>{active==="企业认证"?"适用于公司或其他企业主体认证":"适用于个人账户主体认证"} · 当前状态：未认证（演示）</b><span>认证流程：提交资料 · 信息审核 · 认证完成。请确保信息与真实证件一致，演示环境不会上传或保存材料。</span></div></section><section className={styles.split}><article><h2>{active==="企业认证"?"企业主体信息":"个人身份信息"}</h2><p>{active==="企业认证"?"请确保企业名称、信用代码与营业执照一致":"请确保身份信息与证件内容一致"}</p><form className={styles.accountVerificationForm} onSubmit={e=>{e.preventDefault();submit(active==="企业认证"?"提交企业认证":"提交个人认证")}}>{active==="企业认证"?<><label>企业名称<input required placeholder="请输入营业执照上的企业名称"/></label><label>统一社会信用代码<input required placeholder="请输入统一社会信用代码"/></label><label>法定代表人<input required placeholder="请输入法定代表人姓名"/></label><label>营业执照<input type="file" accept="image/*,.pdf" required/></label></>:<><label>真实姓名<input required placeholder="请输入真实姓名"/></label><label>身份证号码<input required placeholder="请输入身份证号码"/></label><label>身份证照片 · 人像面<input type="file" accept="image/*" required/></label><label>身份证照片 · 国徽面<input type="file" accept="image/*" required/></label></>}<p>{active==="企业认证"?"支持识别营业执照信息；上传后请核对企业名称、信用代码及法定代表人。":"支持识别身份证信息；上传后请核对姓名、证件号码及照片内容。"}</p><button type="submit" className={styles.primary}>提交认证</button><small>提交即表示已阅读并同意认证信息使用说明。当前为演示，不会上传资料或产生真实认证申请。</small></form></article><article><h2>认证说明</h2><p>个人认证和企业认证分别处理，完成后可在正式系统中查看真实认证状态。</p><p>演示界面不会保存输入的姓名、身份证号码或营业执照。</p><p>正式认证需要登录已授权工作台，并由后端完成资料校验与审核。</p></article></section></>}
    {isChatNew && <ChatNewPreview key={organizationId+"::"+memberId+"::"+(typeof window==="undefined"?"":window.location.hash)} organizationId={organizationId} memberId={memberId}/>}
    {chatCollectionPage && <ShowcaseChatCollections mode={pathname.endsWith("/saved")?"saved":"recent"} organizationId={organizationId} memberId={memberId} />}
    {pathname.startsWith("/workbench/ai/tasks/") && <>{pathname.endsWith("scheduled")&&<section className={`${styles.metrics} ${styles.scheduledMetrics}`}>{[["启用中", "3", "按设定频率运行"], ["已暂停", "1", "可随时恢复计划"], ["今日待执行", "2", "点击查看下方清单"]].map(([a,b,c])=><article key={a}><span>{a}</span><strong>{b}</strong><small>{c}</small></article>)}</section>}<section className={styles.toolbar}>{pathname.endsWith("scheduled")&&<button onClick={()=>setActive(active==="已启用"?"全部":"已启用")}>状态：{active==="全部"?"全部":active}</button>}<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="搜索任务名称、店铺或项目"/><button onClick={()=>{setQuery("");setActive("全部")}}>重置</button><button className={styles.primary} onClick={()=>submit("确认筛选")}>确定</button></section><section className={styles.table}><header><h2>{pathname.endsWith("scheduled")?"执行计划":"任务列表"}</h2>{pathname.endsWith("scheduled")&&<button onClick={()=>submit("新建定时任务")}>＋ 新建定时任务</button>}</header><div className={styles.taskDetailHead}><span>任务名称</span><span>{pathname.endsWith("scheduled") ? "执行频率" : "关联范围"}</span><span>{pathname.endsWith("scheduled") ? "关联范围" : "状态与进度"}</span><span>{pathname.endsWith("scheduled") ? "下次执行" : "时间信息"}</span><span>{pathname.endsWith("scheduled") ? "状态 / 操作" : "操作"}</span></div>{(pathname.endsWith("running")?[["美国宠物用品机会与供应匹配", "通用业务", "执行中 · 5%", "预计20分钟完成", "查看"], ["春季广告投放优化", "一号店", "执行中 · 68%", "预计18:30完成", "查看"], ["美国站夏季新品机会分析", "美国站夏季女装开发", "执行中 · 42%", "预计明日10:00完成", "查看"], ["竞品价格与评价监测", "Temu美国站", "执行中 · 81%", "预计16:20完成", "查看"], ["商品详情页批量优化", "TikTok Shop英国站", "执行中 · 24%", "预计明日14:00完成", "查看"]]:pathname.endsWith("completed")?[["生成店铺经营诊断报告", "一号店", "已完成", "今天 10:12", "查看"], ["完成12个商品标题优化", "二号店", "已完成", "昨天 18:40", "查看"], ["分析美国站夏季女装趋势", "通用业务", "已完成", "8月11日", "查看"]]:pathname.endsWith("errors")?[["同步二号店商品数据", "二号店", "需要处理", "10分钟前", "去处理"]]:pathname.endsWith("scheduled")?[["每周商品适配与上传进展", "每周一 09:00", "商品中心 · 团队", "10月26日 09:00", "已启用 · 暂停 · 详情"], ["每日店铺经营简报", "每天 08:30", "一号店 · 运营数据", "10月26日 08:30", "已启用 · 暂停 · 详情"], ["店铺订单异常提醒", "每2小时", "二号店 · 订单", "10月25日 20:00", "已启用 · 暂停 · 详情"], ["每月选品复盘", "每月1日 10:00", "选品项目 · 我的项目", "暂停中", "已暂停 · 恢复 · 详情"]]:[["确认广告预算调整方案", "一号店", "待你确认", "剩余5小时", "去确认"], ["确认新品开发方向", "美国站夏季女装开发", "待你确认", "剩余1天", "去确认"]]).filter(row=>row.join(" ").includes(query)).map(row=><div className={styles.taskDetailRow} key={row[0]}>{row.map((x,i)=><span key={i} data-column={i} data-status={((pathname.endsWith("scheduled") && i===4) || (!pathname.endsWith("scheduled") && i===2)) ? x : undefined}>{x}</span>)}</div>)}</section><p>{pathname.endsWith("pending")?"只显示尚未确认的任务；确认后自动移出，退回的任务转至待重做。":pathname.endsWith("errors")?"异常任务优先检查失败原因、店铺授权及关联资源，确认后再恢复。":pathname.endsWith("completed")?"已完成任务可查看执行记录和结果报告，不在这里重复发起执行。":""}</p></>}
    {pathname.startsWith("/workbench/ai/projects/") && <>{pathname.endsWith("templates")?<><section className={styles.category}><div><h2>官方模板列表</h2><p>按业务分类查找模板，先查看介绍，再决定使用。</p></div>{["全部", "店铺经营", "商品开发", "商品优化", "OPC创业"].map(x=><button onClick={()=>setActive(x)} className={active===x?styles.selected:""} key={x}>{x}</button>)}</section>{toolbar([])}<section className={styles.cards}>{[["店铺经营增长", "结合经营诊断、商品优化与复盘，围绕店铺目标组织持续改进任务。"], ["新品开发与选品", "从市场机会、选品验证到上新准备，集中管理商品开发过程与阶段成果。"], ["商品内容优化", "围绕标题、图片及详情文案梳理任务，记录内容优化与审核发布进度。"], ["跨境 OPC 创业", "梳理创业目标、平台与商品方向，将启动准备和阶段验证纳入项目。"]].map(([a,b])=><article className={styles.card} key={a}><h3>{a}</h3><p>{b}</p><div className={styles.cardActions}><button className={styles.primary} onClick={()=>submit("使用模板")}>使用</button><button onClick={()=>submit("模板介绍")}>介绍</button></div></article>)}</section></>:<section className={styles.table}><header><h2>{page.title}</h2><button className={styles.primary} onClick={()=>submit("新建项目")}>＋ 新建项目</button></header><div className={styles.searchRow}><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="搜索项目名称、业务或店铺"/><button onClick={()=>submit("确认筛选")}>确定</button><button onClick={()=>setQuery("")}>重置</button></div><div className={styles.projectTableHead}><span>项目与目标</span><span>关联范围</span><span>当前里程碑</span><span>项目进度</span><span>操作</span></div>{(pathname.endsWith("archived")?[["2026春季POD产品测试", "通用业务 · 商品开发", "已完成全部产品测试", "8月5日归档", "查看详情"], ["一号店首月冷启动计划", "一号店 · 店铺经营", "首月经营目标已完成", "7月28日归档", "查看详情"]]:pathname.endsWith("recent")?[["一号店经营提升", "一号店 · 店铺经营 · 最近访问 今天 10:32", "正在推进广告预算优化", "62%", "继续查看"], ["美国站夏季女装开发", "通用业务 · 商品开发 · 最近访问 昨天 16:40", "已确认5个开发方向", "48%", "继续查看"]]:pathname.endsWith("completed")?[]:[["美国站夏季女装开发", "通用业务 · 商品开发", "已确认5个开发方向", "48%", "查看详情"], ["二号店商品内容优化", "二号店 · 商品优化", "12个商品已完成优化", "75%", "查看详情"], ["OPC跨境创业计划", "通用业务 · OPC创业", "首阶段创业任务执行中", "38%", "查看详情"]]).filter(row=>row.join(" ").includes(query)).map(row=><div className={styles.projectRow} key={row[0]}>{row.map((x,i)=>i===4?<button key={x} data-column={i} onClick={()=>submit(x)}>{x}</button>:<span key={x} data-column={i}>{x}</span>)}</div>)}{pathname.endsWith("completed")&&<div className={styles.emptyState}><h3>当前没有已完成的活跃项目</h3><p>已归档成果可以到「已归档」查看，不与任务中心的已完成任务混合。</p></div>}</section>}</>}
    {pathname.startsWith("/workbench/ai/knowledge/") && (pathname.endsWith("team")?<section className={styles.knowledgeTeamEmpty}><div><span>团队空间</span><h2>团队知识库暂未开放</h2><p>团队知识库正在筹备中。你可以先启用官方资料，或查看个人已启用的知识。</p><div className={styles.cardActions}><button className={styles.primary} onClick={()=>router.push("/workbench/ai/knowledge/official?preview=1")}>浏览官方知识</button><button onClick={()=>router.push("/workbench/ai/knowledge/mine?preview=1")}>查看我的知识库</button></div></div></section>:(pathname.endsWith("mine")||pathname.endsWith("archived"))?<KnowledgeGroupManager archived={pathname.endsWith("archived")} organizationId={organizationId} memberId={memberId} onBrowse={()=>router.push("/workbench/ai/knowledge/official?preview=1")}/>:<PublishedKnowledgeCatalog organizationId={organizationId} memberId={memberId} active={active} setActive={setActive} query={query} setQuery={setQuery} submit={submit} setMessage={setMessage}/>)}
    {pathname.startsWith("/workbench/agents/skills/") && (pathname.endsWith("team")?<section className={styles.skillTeamEmpty}><div><span>团队空间</span><h2>团队技能暂未开放</h2><p>团队技能正在筹备中。目前可浏览官方模板，或管理你保存的个人技能。</p><div className={styles.cardActions}><button className={styles.primary} onClick={()=>router.push("/workbench/agents/skills/official?preview=1")}>浏览官方技能</button><button onClick={()=>router.push("/workbench/agents/skills/mine?preview=1")}>查看我的技能</button></div></div></section>:pathname.endsWith("mine")?<section className={styles.skillMineList}><div className={styles.skillListHeading}><div><span>已保存 · 1 项</span><h2>我的技能</h2><p>管理个人方法，使用时可带入会话或任务。</p></div><button className={styles.primary} onClick={()=>router.push("/workbench/agents/skills/official?preview=1")}>浏览官方技能</button></div><article className={styles.skillItem}><div className={styles.skillItemMark} aria-hidden="true">S</div><div className={styles.skillItemBody}><div><h3>商品标题规范化</h3><span className={styles.knowledgeTag}>个人技能 · 示例</span></div><p>规范标题结构并突出商品核心卖点，便于在商品优化任务中复用。</p></div><div className={styles.cardActions}><button onClick={()=>submit("编辑技能")}>编辑</button><button className={styles.primary} onClick={()=>submit("去会话引用")}>在会话中使用</button></div></article></section>:<><section className={styles.category}><div><h2>官方技能列表</h2><p>按分类浏览技能，查看介绍后启用需要的能力</p></div>{["全部", "标题优化", "图片制作"].map(x=><button onClick={()=>setActive(x)} className={active===x?styles.selected:""} key={x}>{x}</button>)}<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="输入技能名称或关键词"/></section><section className={styles.cards}>{[["商品标题整理", "规范商品标题的结构与关键词层次，突出核心卖点和重要信息，帮助消费者快速理解商品特点。", "标题优化"], ["标题本地化", "结合目标市场的语言习惯与搜索表达，调整商品标题的措辞与排列顺序，提升本地阅读体验。", "标题优化"], ["冗长标题精简", "清理标题里的重复内容与冗余词语，保留重要卖点和关键词，让商品标题清晰易读。", "标题优化"], ["标准商品套图", "统一商品图片的构图、比例与展示方式，保持主图和套图风格一致。", "图片制作"], ["场景化商品展示", "结合真实使用情境展现商品特点，突出场景价值与核心卖点。", "图片制作"], ["卖点详情图编排", "梳理商品核心卖点与图片展示顺序，合理组织详情图内容。", "图片制作"]].filter(([a,b,c])=>(`${a} ${b}`.includes(query))&&(active==="全部"||active===c)).map(([a,b,c])=><article className={styles.card} data-skill-group={c} key={a}><span className={styles.knowledgeTag}>{c}</span><h3>{a}</h3><p>{b}</p><div className={styles.cardActions}><button className={styles.primary} onClick={()=>submit("启用技能")}>启用</button><button onClick={()=>submit("技能介绍")}>介绍</button></div></article>)}</section></>)}
    {pathname.startsWith("/workbench/ai/reports/") && <><section className={styles.searchRow}><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="搜索报告名称或关键词"/><button onClick={()=>submit("筛选成果")}>确定</button><button onClick={()=>setQuery("")}>重置</button></section><section className={styles.table}><header><h2>成果列表</h2></header><div className={styles.reportTableHead}><span>成果名称</span><span>关联业务</span><span>成果类型 / 格式</span><span>生成时间</span><span>操作</span></div>{([] as string[][]).filter(row=>row.join(" ").includes(query)&&(pathname.endsWith("favorites")?row[0].includes("一号店")||row[0].includes("OPC"):true)).map(row=><div className={styles.reportRow} key={row[0]}>{row.map(x=><span key={x}>{x}</span>)}<div className={styles.reportActions}><button onClick={()=>submit("查看报告")}>查看</button><button onClick={()=>submit("下载报告")}>下载</button><button onClick={()=>submit("收藏状态已更新")}>收藏</button></div></div>)}<div className={styles.empty}>暂无报告记录。通过硕米Chat或任务中心生成的报告将在这里显示。</div></section></>}
    {pathname === "/workbench/data/market" && <><section className={styles.sectionTitle}><div><h2>选择数据类型</h2><p>按需选择数据资源，已开放的类型可以进入服务详情；其他类型将逐步接入。</p></div></section>{toolbar(["全部", "已开放", "暂未开放", "定制数据"])}<section className={styles.cards}>{adminDataProducts.filter(item=>(active==="全部"||active==="暂未开放")&&(item.name+" "+item.description+" "+item.fields.join(" ")).includes(query)).map((item,index)=><article key={"admin:"+item.id} className={styles.card} data-tone={index%4}><div className={styles.cardTitle}><h3>{item.name}</h3><span>目录已发布</span></div><p>{item.description}</p><div className={styles.tags}><small>V{item.version}</small>{item.fields.filter(Boolean).map((field,i)=><small key={i}>{field}</small>)}</div><button className={styles.primary} onClick={()=>setAdminDataDetail(item)}>查看详情</button></article>)}{dataMarket.filter(([name, body, status]) => `${name} ${body}`.includes(query) && (active === "全部" || active === status)).map(([name, body, status, tags], index) => <article key={name} className={styles.card} data-tone={index % 4}><div className={styles.cardTitle}><h3>{name}</h3><span>{status}</span></div><p>{body}</p><div className={styles.tags}>{tags.split(" · ").map(tag => <small key={tag}>{tag}</small>)}</div><button className={status === "已开放" || status === "按需定制" ? styles.primary : ""} onClick={() => setDataServiceCategory(name)}>{status === "已开放" ? "查看详情" : status === "按需定制" ? "定制服务" : "暂未开放"}</button></article>)}</section><section className={styles.split}><article><small>开放状态</small><h3>按开放状态选择数据</h3><p>当前开放 · 商品数据可查看详情　　其他类型 · 以页面开放状态为准</p></article><article><small>使用路径</small><h3>数据选用后的处理流程</h3><p>查看字段与站点　 →　 授权获取数据　 →　 进入「我的数据」管理</p></article></section>{adminDataDetail&&<div className={styles.planDetailBackdrop} onMouseDown={e=>{if(e.target===e.currentTarget)setAdminDataDetail(null)}}><section className={styles.planDetailDialog} role="dialog" aria-modal="true" aria-label="发布数据商品详情"><header><div><h2>{adminDataDetail.name} · V{adminDataDetail.version}</h2><p>硕米管理端发布 · 本地演示</p></div><button type="button" aria-label="关闭" onClick={()=>setAdminDataDetail(null)}>×</button></header><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{adminDataDetail.description}</p><dl>{["数据类型","交付方式","适用范围"].map((label,i)=><div key={label}><dt>{label}</dt><dd>{adminDataDetail.fields[i]||"待配置"}</dd></div>)}</dl><p>该发布记录尚未绑定数据交付接口及计费规则，不可购买或扣费。</p><footer><button type="button" onClick={()=>setAdminDataDetail(null)}>关闭</button></footer></section></div>}</>}
    {pathname === "/workbench/data/api" && <div className={styles.apiDashboard} data-api-dashboard>
  <nav className={styles.apiNavigation} aria-label="API管理页面标签">
    <div className={styles.apiTabButtons}>{["API概览","API密钥","调用记录","用量与费用"].map(x=><button type="button" key={x} aria-current={(active==="全部"?"API概览":active)===x?"page":undefined} className={(active==="全部"?"API概览":active)===x?styles.apiTabActive:""} onClick={()=>setActive(x)}>{x}</button>)}</div>
    <span className={styles.apiAvailability}><i aria-hidden="true"/> Amazon产品数据 API · 已开通</span>
  </nav>
  <section className={styles.apiMetrics} aria-label="API关键指标">
    {[
      ["可用API密钥","2","1 个生产环境","key"],
      ["今日成功数据","1,142","成功返回","data"],
      ["本月调用费用","¥386.40","上限 40%","cost"],
      ["调用成功率","88.8%","近 24 小时","rate"]
    ].map(([label,value,detail,kind])=><article key={label} data-kind={kind}><div className={styles.apiMetricGlyph} aria-hidden="true">{kind==="key"?"◇":kind==="data"?"▤":kind==="cost"?"▣":"◎"}</div><div className={styles.apiMetricText}><span>{label}</span><strong>{value}</strong><small>{detail}</small></div></article>)}
  </section>
  <div className={styles.apiOverviewColumns}>
    <section className={styles.apiSection} aria-label="API接入与密钥">
      <header className={styles.apiSectionHead}><div><h2>API接入与密钥</h2><p>当前已开通的数据能力与可用密钥</p></div><button type="button" onClick={()=>setActive("API密钥")}>管理API密钥</button></header>
      <div className={styles.apiConnection}><span className={styles.apiGoodStatus}>正常</span><div><strong>Amazon产品数据 API</strong><small>按成功返回的数据条数计费</small></div><div className={styles.apiConnectionMeta}>产品数据 · 多国家站点<small>已开通 · 可正常调用</small></div></div>
      <div className={styles.apiKeyScroll}><table className={styles.apiKeyTable} aria-label="API密钥信息"><thead><tr><th>密钥名称</th><th>API Key</th><th>权限与限制</th><th>状态</th></tr></thead><tbody><tr><td>生产环境</td><td>sk_live_••••••••7A2D</td><td>Amazon产品数据 · 每日5万条</td><td><span className={styles.apiGoodStatus}>正常</span></td></tr></tbody></table></div>
      <p className={styles.apiSecurityNote}>Secret 仅在创建成功时完整显示一次；建议设置 IP 白名单并定期更换密钥。</p>
    </section>
    <section className={styles.apiSection} aria-label="用量与费用">
      <header className={styles.apiSectionHead}><div><h2>用量与费用</h2><p>查看成功返回量与本月费用使用情况</p></div><span className={styles.apiGoodStatus}>额度正常</span></header>
      <div className={styles.apiUsageBlock}><div className={styles.apiUsageTop}><span>今日成功数据 <strong>1,142 / 50,000 条</strong></span><b>2.28%</b></div><progress value={1142} max={50000} aria-label="今日成功数据占每日上限比例"/></div>
      <div className={styles.apiUsageBlock}><div className={styles.apiUsageTop}><span>本月调用费用 <strong>¥386.40 / ¥1,000</strong></span><b>38.64%</b></div><progress value={386.4} max={1000} aria-label="本月调用费用占月度上限比例"/></div>
      <div className={styles.apiQuotaCards}><div><small>每日调用上限</small><b>50,000 条</b></div><div><small>月度费用上限</small><b>¥1,000</b></div></div>
      <p className={styles.apiSafetyNote}>费用达到设定阈值时提醒；异常调用请及时检查密钥权限。</p>
    </section>
  </div>
  <section className={styles.apiSection} aria-label="最近调用记录">
    <header className={styles.apiSectionHead}><div><h2>最近调用记录</h2><p>查看近期 API 调用明细和执行结果</p></div><button type="button" onClick={()=>setActive("调用记录")}>查看全部记录</button></header>
    <div className={styles.apiLogScroll}><table className={styles.apiLogTable} aria-label="最近 API 调用记录"><thead><tr>{["调用时间","API名称","使用密钥","请求数量","成功数据","本次费用","状态"].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead></table></div>
    <div className={styles.apiEmptyState} role="status"><div className={styles.apiEmptyIcon} aria-hidden="true">▢</div><strong>暂无调用记录</strong><p>当前没有 API 调用数据，完成真实对接后将自动记录。</p><button type="button" onClick={()=>submit("查看 API 接入指南")}>查看 API 接入指南</button></div>
  </section>
 </div>}
    {pathname === "/workbench/data/mine" && <ShowcaseMyDataBatches key={organizationId+"::"+memberId} organizationId={organizationId} memberId={memberId} />}
    {pathname === "/workbench/services/market" && <><section className={styles.category}><div><h2>服务分类</h2><p>按服务类型快速查看当前开放的专业服务</p></div>{["全部服务 4", "企业服务 2", "店铺服务 2"].map((x,i)=><button className={active===["全部服务","企业服务","店铺服务"][i]?styles.selected:""} onClick={()=>setActive(["全部服务","企业服务","店铺服务"][i])} key={x}>{x}</button>)}</section>{toolbar([])}<section className={styles.cards}>{services.filter(([name,body,tags,kind])=>`${name} ${body} ${tags}`.includes(query)&&(active==="全部"||active==="全部服务"||active===kind)).map(([name,body,tags,kind],i)=><article className={styles.card} data-tone={i%4} key={name}><h3>{name}</h3><p>{body}</p><hr/><strong>服务要点</strong><div className={styles.serviceTags}>{tags.split(" · ").map(tag=><span key={tag}>•　{tag}</span>)}</div><button onClick={()=>submit(`${name}详情`)}>查看详情</button></article>)}</section><section className={styles.split}><article><h3>服务流程</h3><p>了解方案　　确认需求　　服务交付</p><small>办理与交付进展，可在「我的服务」中查看。</small></article><article><h3>服务说明</h3><p>服务范围　　费用标准　　办理周期</p><small>服务地区、适用条件及报价由服务方确认；具体以方案为准。</small></article></section></>}
    {pathname === "/workbench/services/mine" && <><section className={styles.category}><div><h2>服务状态</h2><p>按当前状态快速查看需要跟进的服务</p></div>{["全部服务 4", "待确认 1", "服务中 1", "待验收 1", "已完成 1"].map(x=><button onClick={()=>setActive(x.split(" ")[0])} className={active===x.split(" ")[0]?styles.selected:""} key={x}>{x}</button>)}</section>{toolbar(["服务类型", "更新时间"])}<section className={styles.table}><header><h2>服务记录</h2><small>示例服务 · 共 4 项</small></header><div className={styles.tableHead}>服务名称　　服务状态　　当前进度　　更新时间　　操作</div>{[["公司注册", "服务中", "登记资料审核中", "2026-08-06 10:30", "查看进度"], ["商标注册", "待确认", "商标申请资料待核对", "2026-08-05 09:15", "核对信息"], ["店铺开通服务", "待验收", "店铺开通成果待验收", "2026-08-04 16:40", "查看交付"], ["店铺代运营", "已完成", "本期运营成果已交付", "2026-08-20 14:20", "查看成果"]].filter(row=>row.join(" ").includes(query)&&(active==="全部"||active==="全部服务"||row[1]===active)).map(row=><div className={styles.serviceRow} key={row[0]}>{row.map((c,i)=><span key={i}>{c}</span>)}</div>)}</section></>}
    {pathname === "/workbench/supply/applications" && <>
      <section className={styles.twoCards}>
        <article>
          <div><h2>发起优选申请</h2><b>自有商品 · 资格核对</b><p>从已上传的自有商品中选择符合条件的商品，查看申请要求与资料准备说明，发起进入硕米优选的申请。</p>
            <button className={styles.primary} onClick={()=>router.push("/workbench/supply/applications/new?preview=1")}>发起申请</button>
          </div>
          <aside><h3>申请前准备</h3><p>• 自有商品及归属资料<br/>• 库存或生产能力<br/>• 商品与合规信息</p><hr/><p>提交申请前请核对资料完整性</p></aside>
        </article>
        <article>
          <div><h2>申请记录</h2><b>审核结果 · 历史追溯</b><p>集中查看提交记录、审核结果以及未通过原因，并根据已有反馈修改资料后重新发起申请。</p>
            <button className={styles.primary} onClick={()=>router.push("/workbench/supply/applications/records?preview=1")}>查看申请记录</button>
          </div>
          <aside><h3>审核与后续处理</h3><p>• 查询历史申请<br/>• 查看审核说明<br/>• 修改资料重新申请</p><hr/><p>实际状态以正式业务系统返回为准</p></aside>
        </article>
      </section>
      <section className={styles.noticeBar}><b>优选申请说明</b><span>本页用于了解申请流程和演示入口；当前展示站不提交正式申请，也不代表平台审核通过。</span>
        <button onClick={()=>router.push("/workbench/supply/applications/new?preview=1")}>查看申请条件</button>
      </section>
    </>}
    {pathname === "/workbench/supply/applications/new" && <><section className={styles.metrics}>{[["可申请商品", "34", "符合申请条件"], ["审核中", "3", "平台审核进行中"], ["未通过", "1", "可修改后再申请"], ["已通过", "8", "审核已完成"]].map(([a,b,c])=><article key={a}><span>{a}</span><strong>{b}</strong><small>{c}</small></article>)}</section><section className={styles.split}><article><h2>申请条件</h2><p>仅展示符合基本申请条件的已优化自有商品</p><p>● 商品属于申请人或企业　　● 已完成商品智能优化</p><p>● 具备稳定库存或生产能力　　● 商品及相关资质符合平台要求</p></article><article><h2>申请流程</h2><p>提交后由专员联系并完成评估</p><div className={styles.sourceTiles}>{["01 选择商品", "02 供货信息", "03 平台评估", "04 确认合作"].map(x=><span key={x}>{x}</span>)}</div></article></section><section className={styles.noticeBar}><b>服务说明</b><span>如涉及商品资料整理、系统技术对接或上架服务，将由专员确认具体服务内容及费用。</span><button onClick={()=>submit("联系专员")}>提交后专员联系</button></section><section className={styles.table}><header><h2>可申请商品</h2><small>仅显示自有商品库 · 已上传</small><button onClick={()=>submit("选择商品")}>选择商品发起申请</button></header><div className={styles.tableHead}>商品　　所属分组　　商品归属 / 上传状态　　申请状态</div>{[["轻量防晒遮阳外套", "SKU OWN-240824-001", "新品开发"], ["多功能折叠收纳箱", "SKU OWN-240824-002", "核心商品"], ["轻奢链条单肩包", "SKU OWN-240824-003", "箱包配件"]].map(([name,sku,group])=><div key={sku}><span>▧　{name}<small>　{sku}</small></span><span>{group}</span><span>自有商品库 · 已上传</span><b>可申请</b></div>)}</section></>}
    {(pathname === "/workbench/supply/applications/records" || pathname === "/workbench/supply/applications/progress") && <><section className={styles.metrics}>{[["全部记录", "9", "历史审核记录"], ["已通过", "8", "审核已完成"], ["未通过", "1", "可修改后重申"]].map(([a,b,c])=><article key={a}><span>{a}</span><strong>{b}</strong><small>{c}</small></article>)}</section><section className={styles.split}><article><header><div><h2>审核历史记录</h2><p>选择一条历史记录，直接查看审核结果</p></div></header>{["全部", "已通过", "未通过"].map(x=><button key={x} className={active===x?styles.selected:""} onClick={()=>setActive(x)}>{x}</button>)}<div className={styles.tableHead}>申请编号　　商品数量　　审核日期　　审核结果　　操作</div>{[["SQ-20260820-011", "6件商品", "08月20日", "已通过"], ["SQ-20260815-003", "5件商品", "08月15日", "未通过"], ["SQ-20260812-021", "3件商品", "08月12日", "已通过"], ["SQ-20260808-014", "2件商品", "08月08日", "已通过"], ["SQ-20260802-006", "4件商品", "08月02日", "已通过"]].filter(row=>active==="全部"||row[3]===active).map(row=><div className={styles.serviceRow} key={row[0]}>{row.map(x=><span key={x}>{x}</span>)}<button onClick={()=>submit("查看审核结果")}>查看{row[3]==="未通过"?"原因":"结果"}</button></div>)}</article><article><h2>申请记录详情</h2><p>选择一条历史记录，直接查看审核结果</p><aside><b>SQ-20260815-003 · 5件商品</b><p>2026-08-15 · 未通过</p><hr/><h3>审核说明</h3><p>平台详细驳回原因尚未同步。可参考实际审核反馈修改资料，重新提交形成新审核记录。</p></aside><button className={styles.primary} onClick={()=>submit("修改资料并重新申请")}>修改资料并重新申请</button></article></section></>}
    {pathname === "/workbench/supply/catalogs" && <><section className={styles.twoCards}>{[["货盘选品", "已接入货盘 · 可选品", "查看已接入的第三方货盘及发货地，进入对应货盘筛选商品，所选商品统一进入后续数据和适配流程。", "进入货盘选品"], ["申请对接", "未接入货盘 · 可申请", "未找到需要的货盘时，可提交基本信息；平台将按业务评估，数据校验和技术对接流程确认接入安排。", "申请对接货盘"]].map(([title,badge,body,action])=><article key={title}><div><h2>{title}</h2><b>{badge}</b><p>{body}</p><button className={styles.primary} onClick={()=>router.push(`${pathname}/${title==="货盘选品"?"selection":"apply"}?preview=1`)}>{action}</button></div><aside><h3>{title==="货盘选品"?"选品能力":"对接事项"}</h3><p>{title==="货盘选品"?"• 货盘浏览　 • 发货地筛选\n• 选择商品　 • 转入数据":"• 提交资料　 • 业务评估\n• 数据校验　 • 技术接入"}</p><hr/>{title==="货盘选品"?"商品获取 · 选品入口":"对接申请 · 接入服务"}</aside></article>)}</section><section className={styles.split}><article><h2>商品进入供应链流程</h2><p>选择货盘商品或使用采集工具，统一进入「我的数据」，完成平台适配、审核和上传。</p><h3>商品来源</h3><div className={styles.sourceTiles}><span>官方货盘选品<br/><small>选择已接入货盘的商品</small></span><span>商品采集<br/><small>从采集工具引入商品</small></span></div><h3>后续处理阶段</h3><p>01 进入我的数据　　02 适配与审核　　03 上传关联店铺</p></article><article><h2>申请对接流程</h2><p>所需货盘尚未接入时，提交资料并由平台完成评估与对接。</p><p>01 提交货盘资料　→　02 业务能力评估　→　03 数据接口校验　→　04 完成接入选品</p></article></section></>}
    {pathname === "/workbench/supply/catalogs/selection" && <><section className={styles.filterBox}><h2>货盘筛选</h2><p>按实际发货地、对接方式筛选；当前4家货盘均为插件采集，商品发货地以采集数据为准。</p>{toolbar(["全部国家", "全部方式"])}</section><h2>插件采集货盘 · 4</h2><div className={styles.warehouses}>{[["1688 货盘", "中国货源", "国内产业带与工厂货源平台", "连接工厂、批发商与产业带货源，适合国内采购、商品开发与供应链整合。"], ["SDS 货盘", "全球配送", "POD 柔性定制供应链平台", "提供POD按需定制、一件代发与全球配送服务；具体商品发货地以平台说明为准。"], ["CJ 货盘", "全球货源", "跨境商品与履约服务", "浏览可用商品与履约方案，采集后统一进入我的数据。"], ["亿迈货盘", "跨境配送", "跨境物流与供货资源", "按业务需要筛选商品与配送方式。"]].filter(x=>x.join(" ").includes(query)).map(([name,tag,sub,body])=><article key={name}><b>{tag} · 插件采集</b><h2>{name}</h2><strong>{sub}</strong><p>{body}</p><hr/><p>货盘特点　 工厂与批发商资源</p><p>适合场景　 国内采购、商品开发、供应链整合</p><p>使用方式　 访问货盘，使用商品采集插件采集商品</p><button className={styles.primary} onClick={()=>submit(`进入${name}选品`)}>进入 {name.split(" ")[0]} 选品</button></article>)}</div></>}
    {pathname === "/workbench/supply/catalogs/apply" && <section className={styles.catalogApplyLayout} data-catalog-apply="true" aria-label="货盘对接申请">
     <article className={styles.catalogApplyFormCard}>
      <header className={styles.catalogApplySectionHeader}>
       <div><span className={styles.catalogApplyEyebrow}>01 / 申请资料</span><h2>货盘基本资料</h2><p>填写货盘信息与联系方式，方便专员了解需求并讨论接入方案。</p></div>
       <span className={styles.catalogApplyTag}>基本信息</span>
      </header>
      <form className={styles.catalogApplyForm} onSubmit={event=>{event.preventDefault();submitCatalogReview(event.currentTarget)}}>
       <div className={styles.catalogApplyFields}>
        <label>货盘名称 <span aria-hidden="true">*</span><input name="catalogName" required maxLength={200} placeholder="请输入货盘或供应商名称" autoComplete="organization"/></label>
        <label>货盘网址 <span aria-hidden="true">*</span><input name="catalogWebsite" required type="url" maxLength={2048} placeholder="https://example.com" autoComplete="url"/></label>
        <label>对接联系人 <span aria-hidden="true">*</span><input name="catalogContact" required maxLength={120} placeholder="联系人姓名及手机或邮箱" autoComplete="name"/></label>
        <label>主要商品类目 <span aria-hidden="true">*</span><input name="catalogCategory" required maxLength={200} placeholder="例如：家居、宠物、3C配件"/></label>
       </div>
       <div className={styles.catalogApplyServiceNote}>
        <span className={styles.catalogApplyNoteIcon} aria-hidden="true">¥</span>
        <div><strong>技术对接属于有偿服务</strong><p>提交资料后，由专员评估对接方式、费用和实施排期。确认方案后再安排技术接入。</p></div>
       </div>
       {catalogReview&&<div className={styles.catalogApplyServiceNote}><div><strong>{reviewStage(catalogReview)}</strong><p>申请编号：{catalogReview.id}</p>{catalogReview.reviewNote&&<p>审核意见：{catalogReview.reviewNote}</p>}</div></div>}
       <footer className={styles.catalogApplyActions}>
        <p>本页为交互演示，提交按钮不会向服务器发送申请或产生费用。</p>
        <button type="button" className={styles.primary} onClick={event=>{event.preventDefault();event.stopPropagation();const form=event.currentTarget.closest("form");if(!form)return;const required=Array.from(form.querySelectorAll<HTMLInputElement>("input[required]"));const incomplete=required.find(input=>!input.value.trim()||!input.checkValidity());if(incomplete){incomplete.focus();incomplete.reportValidity();return;}submitCatalogReview(form);}}>提交对接申请</button>
       </footer>
      </form>
     </article>
     <article className={styles.catalogApplyProcessCard}>
      <header className={styles.catalogApplySectionHeader}>
       <div><span className={styles.catalogApplyEyebrow}>02 / 对接说明</span><h2>对接流程</h2><p>四个阶段说明从提出申请到实际接入会经历什么。</p></div>
      </header>
      <ol className={styles.catalogApplyTimeline}>
       <li data-step="one"><span className={styles.catalogApplyStepNumber}>01</span><div><strong>提交申请</strong><p>填写货盘名称、网站、联系人和商品类目。</p></div></li>
       <li data-step="two"><span className={styles.catalogApplyStepNumber}>02</span><div><strong>专员沟通</strong><p>了解业务需求，确认对接方案、服务费用及排期。</p></div></li>
       <li data-step="three"><span className={styles.catalogApplyStepNumber}>03</span><div><strong>技术对接</strong><p>按双方确认的方案完成接口联调、字段映射和数据校验。</p></div></li>
       <li data-step="four"><span className={styles.catalogApplyStepNumber}>04</span><div><strong>接入完成</strong><p>验收对接结果，再按实际开通能力使用选品与数据工具。</p></div></li>
      </ol>
      <div className={styles.catalogApplyOutcome}>
       <strong>完成对接后可以做什么？</strong>
       <p>根据实际开通的功能，采集货盘商品、管理数据，再交由智能体辅助优化和刊登。</p>
       <div><span>商品采集</span><span>数据管理</span><span>智能优化</span><span>刊登管理</span></div>
      </div>
     </article>
    </section>}
    {pathname === "/workbench/tools/mine" && <><section className={styles.searchRow}><strong>已启用工具</strong><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="输入工具名称或关键词"/><button onClick={()=>{setQuery("");submit("重置")}}>重置</button><button className={styles.primary} onClick={()=>submit("确认筛选")}>确认</button></section><section className={styles.split}><article><header><h2>POD素材管理工具</h2><button onClick={()=>submit("停用工具")}>停用</button></header><p>从贴图生成、审核应用到订单打印，统一管理 POD 设计素材。</p><p>贴图审核通过后才能用于商品，订单产生后可按订单号或 SKU 找回原图。</p><p>支持个人素材上传与图片裂变复用，官方灵感市场提供图片和生成指令。</p><hr/><b>● 已启用</b><button onClick={()=>submit("前往POD素材管理")}>前往POD素材管理</button></article><article><h2>功能介绍</h2>{[["贴图审核与打印", "审核通过后贴到商品；下单可检索原图"], ["我的素材", "上传、分类管理个人素材，支持图片裂变"], ["灵感市场", "官方维护示例图片及生成指令"]].map(([a,b])=><p key={a}><b>{a}</b><br/>{b}</p>)}</article></section></>}
    {pathname === "/workbench/tools/official" && <>{toolbar(["全部", "采集", "图片", "环境", "数据", "流程", "其他"])}<section className={styles.cards}>{[["商品采集插件", "采集支持平台的标题、图片和规格，整理数据用于后续商品适配。", "商品采集 · 我的数据", "未启用"], ["POD素材管理工具", "管理贴图图案存与审核流程，按订单检索素材并辅助打印。", "自有素材 · 官方灵感市场", "已启用"], ["自有商品刊登工具", "导入并管理自有商品资料，检查必填信息后进行适配。", "自有商品 · 快速刊登", "未启用"], ["指纹浏览器", "规划隔离店铺登录环境，方便区分不同账号的使用。", "环境隔离 · 多账号", "开发中"], ["图片处理工具", "规划提供批量裁剪与去背景，减少重复处理图片的工作。", "图片处理 · 批量优化", "开发中"], ["数据导入工具", "规划以表格批量导入资料，按字段规则检查映射内容。", "表格导入 · 字段映射", "开发中"], ["自动化工具", "规划按规则执行重复步骤，方便统一管理流程与任务。", "流程自动化 · 定时执行", "开发中"], ["批量刊登工具", "规划批量整理并发布商品，辅助选择目标店铺进行刊登。", "批量刊登 · 多店铺", "开发中"], ["订单处理工具", "规划集中查看订单状态，辅助识别待处理与异常订单。", "订单汇总 · 异常处理", "开发中"], ["库存同步工具", "规划汇总多渠道库存变化，辅助识别数量差异与异常。", "库存同步 · 异常提醒", "开发中"]].filter(([name,body,tags,status])=>`${name} ${body} ${tags}`.includes(query)&&(active==="全部"||`${name} ${tags}`.includes(active))).map(([name,body,tags,status],i)=><article key={name} className={styles.card} data-tone={i%4}><h3>{name}</h3><p>{body}</p><div className={styles.tags}>{tags.split(" · ").map(x=><small key={x}>{x}</small>)}</div><button className={status==="开发中"?"":styles.primary} onClick={()=>submit(status==="开发中"?"暂未开放":name)}>{status==="已启用"?"已启用":status==="开发中"?"开发中":"启用"}</button><button onClick={()=>submit(`${name}介绍`)}>介绍</button></article>)}</section></>}
    {pathname === "/workbench/tools/custom" && <><section className={styles.split}><article><h2>把业务需求变成可调用的工具</h2><p>面向特殊业务场景，按需评估采集规则、系统接口与自动化处理方式，形成明确的定制需求。</p><p>提交前可准备：业务目标 · 数据来源 · 期望输出</p></article><article><h2>可定制内容</h2><p>数据采集　·　系统连接　·　自动化流程　·　输出与权限</p><button onClick={()=>router.push("/workbench/tools/custom/new?preview=1")}>提交定制需求</button></article></section><section className={styles.cards}>{[["数据采集", "采集网页、接口和文件数据，支持字段提取、清洗与批次整理。"], ["系统连接", "连接 ERP、OMS 和第三方系统，明确接口字段与数据交换规则。"], ["自动化流程", "配置触发条件和执行步骤，实现同步、规则判断与批量任务。"], ["输出与权限", "约定结果格式、使用账号及授权范围，便于验收与后续维护。"]].map(([a,b])=><article className={styles.card} key={a}><h3>{a}</h3><p>{b}</p></article>)}</section><section className={styles.split}><article><h2>定制流程</h2>{["提交需求 · 说明目标与业务场景", "技术评估 · 确认接口与运行条件", "方案报价 · 明确范围、周期和费用", "开发验收 · 完成联调测试与验收", "授权启用 · 完成授权后进入我的工具"].map((x,i)=><p key={x}>0{i+1}　{x}</p>)}</article><article><h2>有偿定制服务</h2><p>专员将沟通业务场景、接口条件和预期成果，再评估定制范围与实施方式。</p><p>评估范围 · 确认方案 · 提供报价</p></article></section></>}
    {pathname === "/workbench/tools/custom/new" && <section className={styles.split}><article><h2>告诉我们你需要怎样的工具</h2><p>描述工具目标与运行场景，具体技术方案由专员沟通确认。</p><div className={styles.formGrid}>{["工具需求名称", "使用场景", "联系人", "手机或微信"].map((x,i)=><label key={x}>{x} *<input placeholder={["例如：商品数据自动采集与ERP同步工具", "请选择工具使用场景", "请输入联系人姓名", "请输入方便联系的方式"][i]}/></label>)}</div><h3>定制工具类型 *</h3>{["数据采集", "系统连接", "自动化流程", "其他"].map(x=><button key={x} onClick={()=>setActive(x)} className={active===x?styles.selected:""}>{x}</button>)}<label>工具功能与执行规则 *<textarea placeholder="请描述数据来源或目标系统、执行步骤、运行频率和预期输出。"/></label><button onClick={()=>submit("上传参考资料")}>＋ 上传参考资料</button><button className={styles.primary} onClick={()=>submit("提交前请先授权联系")}>请先授权联系</button></article><article><h2>有偿定制服务</h2><p>提交需求无需付费，评估完成后再确认方案与报价。</p><h3>提交后会怎样</h3><p>01 专员联系 · 02 需求评估 · 03 方案与报价</p><h3>填写建议</h3><p>请说明数据来源、目标系统及运行规则。接口和授权资料可在评估阶段补充。</p></article></section>}
    {pathname === "/workbench/tools/custom/progress" && <><section className={styles.category}><h2>定制申请</h2><button onClick={()=>submit("查看示例")}>查看示例</button><span className={styles.disabledStatus} aria-label="暂无记录">暂无记录</span></section><section className={styles.split}><article><h2>商品数据采集与ERP自动同步工具</h2><p>示例需求 · 非真实记录　　按既定条件采集数据，执行去重、筛选并定时同步到企业系统。</p><p>工具类型：数据采集 · 目标系统：ERP</p><h3>办理进度 · 当前示例：技术评估</h3>{["提交需求 · 已完成", "技术可行性评估 · 进行中", "方案与报价确认 · 待开始", "开发联调与验收 · 待开始", "授权配置与启用 · 待开始"].map((x,i)=><p key={x}>0{i+1}　{x}</p>)}</article><article><h2>现在需要做什么</h2><p>当前阶段：技术评估。专员正在核对数据来源、接口权限和技术可行性。</p><p>你可以准备：整理业务流程、接口说明和授权要求。</p><p>接下来：完成评估后，确认实施方案、报价与交付安排。</p></article></section></>}
    {message && null}
  </main>;
}

type CustomDataForm={name:string;source:string;fields:string;quantity:string;frequency:string;delivery:string;notes:string};
type CustomDataRecord=CustomDataForm&{id:string;stage:number;created:string};
const customDataSteps=["待审核","待确认方案","待支付","定制执行中","待验收","已完成"];
const emptyCustomData:CustomDataForm={name:"",source:"",fields:"",quantity:"",frequency:"一次性",delivery:"专属数据集",notes:""};
const dataFlow=[["提交需求","说明数据来源、范围及用途"],["确认方案","平台评估、报价并确认费用"],["定制执行","按确认方案制作及交付"],["交付验收","检查成果并确认完成"]];
function DataCustomizationDemo({organizationId,memberId,onClose}:{organizationId:string;memberId:string;onClose:()=>void}){
 const key="shuomi:data-custom-demo:"+JSON.stringify([organizationId,memberId]);
 const [tab,setTab]=useState("定制介绍"),[form,setForm]=useState<CustomDataForm>(emptyCustomData);
 const [records,setRecords]=useState<CustomDataRecord[]>(()=>{let stored:CustomDataRecord[]=[];try{const value=JSON.parse(localStorage.getItem(key)||"[]");if(Array.isArray(value))stored=value.filter(x=>x?.id!==customDeliveryDemo.id)}catch{}return canSeeCustomDelivery(organizationId,memberId)?[customDeliveryDemo,...stored]:stored});
 const [selected,setSelected]=useState<string|null>(null),[error,setError]=useState(""),[search,setSearch]=useState(""),[query,setQuery]=useState(""),[page,setPage]=useState(1);
 const ref=useRef<HTMLDialogElement>(null),body=useRef<HTMLDivElement>(null);
 useEffect(()=>{const previous=document.activeElement;const d=ref.current;if(d&&!d.open)d.showModal();return()=>{d?.close();if(previous instanceof HTMLElement&&previous.isConnected)previous.focus()}},[]);
 useEffect(()=>{body.current?.scrollTo({top:0})},[tab,selected]);
 const record=records.find(x=>x.id===selected);
 const persist=(next:CustomDataRecord[])=>{try{localStorage.setItem(key,JSON.stringify(next));setRecords(next);setError("");return true}catch{setError("无法保存演示记录，请检查浏览器存储权限。");return false}};
 const update=(k:keyof CustomDataForm,v:string)=>setForm(p=>({...p,[k]:v}));
 const switchTab=(t:string)=>{setTab(t);setSelected(null);setError("")};
 const submit=()=>{
  if(!form.name.trim()||!form.source.trim()||!form.fields.trim()||!Number.isSafeInteger(Number(form.quantity))||Number(form.quantity)<=0||Number(form.quantity)>100000000){setError("请填写需求名称、数据来源、有效条数及字段要求。");return}
  const item:CustomDataRecord={...form,id:"DC-"+crypto.randomUUID(),stage:0,created:new Date().toISOString()};
  if(persist([item,...records])){setForm(emptyCustomData);setSearch("");setQuery("");setPage(1);setTab("查看进度");setSelected(item.id)}
 };
 const advance=()=>{if(record&&record.stage>=0&&record.stage<5)persist(records.map(x=>x.id===record.id?{...x,stage:x.stage+1}:x))};
 const quote=(x:CustomDataRecord)=>Math.max(500,Math.ceil(Number(x.quantity)*0.01));
 const exportSample=(x:CustomDataRecord)=>{const csv="需求编号,数据来源,字段要求,交付说明\n"+[x.id,x.source,x.fields,"仅为演示交付清单，不含真实数据"].map(v=>'"'+v.replace(/"/g,'""')+'"').join(",");const url=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download=x.id+"-演示交付清单.csv";a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000)};
 const filtered=records.filter(x=>[x.name,x.id,x.source].join(" ").toLowerCase().includes(query.toLowerCase()));
 const pages=Math.max(1,Math.ceil(filtered.length/10)),currentPage=Math.min(page,pages);
 const activeStep=record?record.stage===0?0:record.stage<=2?1:record.stage===3?2:3:0;
 return <dialog ref={ref} className={dataCustomStyles.dialog} aria-label="数据定制服务" onCancel={e=>{e.preventDefault();onClose()}} onClick={e=>{if(e.target===e.currentTarget)onClose()}}>
 <header className={dataCustomStyles.header}><div><small>数据服务 / 数据市场</small><h2>数据定制服务</h2><p>按业务需要定制专属数据，提交需求免费。</p></div><button type="button" onClick={onClose} aria-label="关闭数据定制">×</button></header>
 <nav className={dataCustomStyles.tabs} aria-label="数据定制页面">{["定制介绍","提交需求","查看进度"].map(t=><button type="button" key={t} aria-current={tab===t?"page":undefined} onClick={()=>switchTab(t)}>{t}</button>)}</nav>
 <div ref={body} className={dataCustomStyles.body}>
 {tab==="定制介绍"?<section className={dataCustomStyles.intro}>
 <div className={dataCustomStyles.lead}><h3>按需定制数据</h3><p>根据业务目标确定数据范围、字段、更新频率及交付方式，方案和费用确认后再执行。</p></div>
 <div className={dataCustomStyles.features}>{[["数据范围","平台、站点、类目及指定来源"],["字段配置","按业务需要选择字段"],["更新频率","一次性或周期更新"],["交付方式","数据集、API 或文件"]].map(([a,b])=><article key={a}><strong>{a}</strong><p>{b}</p></article>)}</div>
 <h3>定制流程</h3><div className={dataCustomStyles.flow}>{dataFlow.map(([a,b],i)=><article key={a}><b>0{i+1}</b><div><strong>{a}</strong><p>{b}</p></div></article>)}</div>
 </section>:tab==="提交需求"?<form id="data-custom-demand-form" className={dataCustomStyles.form} onSubmit={e=>{e.preventDefault();submit()}}>
 <div className={dataCustomStyles.formGrid}><label>需求名称 *<input required maxLength={100} value={form.name} onChange={e=>update("name",e.target.value)} placeholder="例如 美国站商品数据"/></label><label>数据来源 *<input required maxLength={200} value={form.source} onChange={e=>update("source",e.target.value)} placeholder="例如 Amazon 美国站"/></label><label>预计数据条数 *<input required type="number" min="1" max="100000000" step="1" value={form.quantity} onChange={e=>update("quantity",e.target.value)} placeholder="请输入预计条数"/></label><label>更新频率<select value={form.frequency} onChange={e=>update("frequency",e.target.value)}>{["一次性","每日","每周","每月","按需"].map(s=><option key={s}>{s}</option>)}</select></label><label>交付方式<select value={form.delivery} onChange={e=>update("delivery",e.target.value)}>{["专属数据集","API 接口","文件交付"].map(s=><option key={s}>{s}</option>)}</select></label></div>
 <label>数据范围及字段要求 *<textarea required maxLength={3000} rows={4} value={form.fields} onChange={e=>update("fields",e.target.value)} placeholder="说明所需类目、字段、范围及业务用途"/></label><label>补充要求（选填）<textarea maxLength={3000} rows={2} value={form.notes} onChange={e=>update("notes",e.target.value)}/></label><p className={dataCustomStyles.note}>演示需求仅保存在当前浏览器，不产生真实费用。</p>
 </form>:record?<section className={dataCustomStyles.detail}>
 <div className={dataCustomStyles.detailHead}><div><h3>{record.name}</h3><p>{record.id} · {new Date(record.created).toLocaleString("zh-CN",{hour12:false})}</p></div><span className={dataCustomStyles.status}>{customDataSteps[record.stage]??"待审核"}</span></div>
 <div className={dataCustomStyles.flow}>{dataFlow.map(([a,b],i)=><article key={a} data-active={i===activeStep&&record.stage!==5} data-complete={i<activeStep||record.stage===5}><b>0{i+1}</b><div><strong>{a}</strong><p>{i<activeStep||record.stage===5?"已完成":i===activeStep?customDataSteps[record.stage]:"待开始"}</p></div></article>)}</div>
 <dl className={dataCustomStyles.facts}>{[["数据来源",record.source],["数据条数",record.quantity],["更新频率",record.frequency],["交付方式",record.delivery],["数据范围及字段要求",record.fields],["补充要求",record.notes||"无"]].map(([a,b])=><div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
 {record.stage>=1&&<div className={dataCustomStyles.lead}><h3>方案与报价（演示）</h3><p>¥{quote(record).toLocaleString("zh-CN")} · 预计 7 个工作日 · 不产生真实扣款</p></div>}
 {record.stage>=4&&<div className={dataCustomStyles.lead}><h3>交付成果（演示）</h3>{record.id===customDeliveryDemo.id?<><p>V1 · 已交付 3 条公开商品样本 · 已完成验收（演示） · 2026-11-28。价格、库存为模拟值，商品图为AI生成的演示素材。可在「我的数据 / 数据集」查看同一版本。</p><a href={customDeliveryUrl("csv")} download="amazon-us-drinkware-v1.csv">下载 CSV 数据集</a>{" · "}<a href={customDeliveryUrl("json")} download="amazon-us-drinkware-v1.json">下载 JSON 数据集</a></>:<><p>已生成演示交付清单，不含真实数据或 API 凭证。</p><button type="button" onClick={()=>exportSample(record)}>下载交付清单</button></>}</div>}
 </section>:<section className={dataCustomStyles.detail}><div className={dataCustomStyles.detailHead}><h3>需求记录 <small>共 {records.length} 项</small></h3></div><form className={dataCustomStyles.search} onSubmit={e=>{e.preventDefault();setQuery(search.trim());setPage(1)}}><input aria-label="搜索定制需求" placeholder="搜索需求名称 / 编号" value={search} onChange={e=>setSearch(e.target.value)}/><button type="submit">确认</button></form>
 {filtered.length?<><div className={dataCustomStyles.tableWrap}><table><thead><tr><th>需求名称 / 编号</th><th>数据来源</th><th>交付方式</th><th>当前状态</th><th>提交时间</th><th>操作</th></tr></thead><tbody>{filtered.slice((currentPage-1)*10,currentPage*10).map(x=><tr key={x.id}><td><strong>{x.name}</strong><small>{x.id}</small></td><td>{x.source}</td><td>{x.delivery}</td><td><span className={dataCustomStyles.status}>{customDataSteps[x.stage]}</span></td><td>{new Date(x.created).toLocaleDateString("zh-CN")}</td><td><button type="button" onClick={()=>setSelected(x.id)}>查看详情</button></td></tr>)}</tbody></table></div><div className={dataCustomStyles.paging}><span>第 {currentPage} / {pages} 页</span><button type="button" disabled={currentPage===1} onClick={()=>setPage(currentPage-1)}>上一页</button><button type="button" disabled={currentPage===pages} onClick={()=>setPage(currentPage+1)}>下一页</button></div></>:<p className={dataCustomStyles.empty}>{records.length?"没有匹配的需求":"暂无定制需求，可在「提交需求」创建。"}</p>}
 </section>}
 {error&&<p role="alert" className={dataCustomStyles.error}>{error}</p>}
 </div><footer className={dataCustomStyles.footer}><span>本地演示 · 不产生真实费用</span>{tab==="提交需求"?<><button type="button" onClick={()=>switchTab("定制介绍")}>取消</button><button className={dataCustomStyles.primary} type="submit" form="data-custom-demand-form">提交需求</button></>:record&&tab==="查看进度"?<><button type="button" onClick={()=>setSelected(null)}>返回需求列表</button>{record.stage<5&&<button type="button" className={dataCustomStyles.primary} onClick={advance}>{["模拟评估并报价","确认方案","模拟支付","模拟完成交付","确认验收"][record.stage]}</button>}</>:<button type="button" onClick={onClose}>关闭</button>}</footer>
 </dialog>;
}
