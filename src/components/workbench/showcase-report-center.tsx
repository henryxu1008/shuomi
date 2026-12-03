"use client";
import type {ReactNode} from "react";
import {useEffect,useState} from "react";
import {useRouter} from "next/navigation";
import {resourceEditPath} from "./resource-edit-handoff";
import styles from "./showcase-report-center.module.css";
import {cleanResourceHeading,resourceSectionRole} from "./resource-reader-format";
import {decodeResourceText,validateResourceDefinition,encodeResourceDefinition,resourceReadiness,type ResourceDefinition} from "./resource-definition-schema";
import {WorkbenchDateRange} from "./workbench-date-picker";
import {readPreviewProjects} from "./showcase-project-data";
import {activeResourceUsage} from "./resource-removal-usage";
import {readDemoStoreBindings} from "./store-binding-demo";
import {ensureRebuiltDemoSuite,rebuiltSuiteKey} from "./showcase-suite-reset-2026";
import {downloadReportDocx,downloadReportPdf} from "./report-download";
import {updateKnowledgeVersion,updateKnowledgeHistory,versionNumber,type KnowledgeRevision} from "./knowledge-version-history";
import {ResourceVersionDialog} from "./resource-version-dialog";

export type PreviewReport={id:string;title:string;type:string;createdAt:number;favorite:boolean;group:string;summary:string;definition?:ResourceDefinition;projectId?:string;documentPath?:string;source?:"chat"|"demo"|"task";projectReportRole?:"reference"|"final";version?:number;versions?:KnowledgeRevision[];updated?:number;deletedAt?:number};
type ReportStore={groups:string[];reports:PreviewReport[]};
export const projectDemoReports:PreviewReport[]=[
 {id:"demo-report-growth",title:"SHEIN 美国站利润诊断准备报告（演示）",type:"经营报告",projectId:"demo-project-shein-growth",createdAt:Date.now()-7200000,favorite:false,group:"",summary:`一、报告定位
本报告记录SHEIN美国站30天利润提升项目的诊断准备情况，不代表已获取一号店真实经营数据。

二、分析目标和数据口径
需取得按店铺和日期过滤的销售、订单、退款、采购成本、物流费用、佣金和其他费用。币种、税费和结算周期必须统一后才可计算利润。

三、演示检查结果
已形成经营数据核对清单、利润诊断流程与经营指标规范。实际销售额、成本、利润率均未核验，不填造数值。

四、当前风险
缺少真实经营明细、各项费用和店铺授权状态。没有这些前提，不能得出低利润商品排名或利润提升幅度。

五、后续任务
先核对一号店授权；获取经营数据；按SKU分析盈利结构；输出待确认优化方案；在项目内记录每周复盘。状态：仅完成演示资料准备。`},
 {id:"demo-report-pod",title:"POD 新品开发阶段质量检查报告（演示）",type:"其他报告",projectId:"demo-project-pod-images",createdAt:Date.now()-6300000,favorite:false,group:"",summary:`一、项目范围
演示服装批次的短袖和卫衣，多颜色、多尺码，涉及POD印花素材、主图、详情图、文案及平台适配。

二、已建立检查流程
SKU和颜色映射、素材来源、图像尺寸与背景、主图和详情图顺序、目标站点属性检查。

三、当前模拟状态
变体结构检查：演示已完成。
图片生成：模拟执行中，尚无可验证的真实图像生成输出。
人工审核：等待真实生成物及素材授权证据。

四、待确认事项
具体批次ID、各SKU对应图片、素材商用许可、上架站点和刊登规则。

五、下一阶段
图片准备齐全后执行人工审核；只有审核通过才可提交至刊登管理。此报告不能作为已生成或已刊登证明。`},
 {id:"demo-report-selected",title:"硕米优选SKU选品与刊登风险记录（演示）",type:"其他报告",projectId:"demo-project-selected-sales",createdAt:Date.now()-5200000,favorite:false,group:"",summary:`一、项目范围
SHEIN美国站30天新品开发与销售项目，以硕米优选演示货盘为来源。

二、候选商品
SMYX-DEMO-001：纯棉圆领短袖T恤。
SMYX-DEMO-002：宽松连帽卫衣。
两款均来自现有演示货盘，商品和SKU编号为演示数据。

三、采集与刊登流程
选定SKU及配送国家 → 创建当前账号采集批次 → 我的数据 → 商品优化 → SHEIN属性适配 → 待补全或待审核 → 刊登。

四、模拟异常
当SKU属性、素材或授权信息缺失时，生成异常待办，不自动认定上架成功。

五、风险与待确认
MOQ、库存、供货价、运费、平台费和真实店铺授权都须进一步核实。不存在真实成交或销售统计结论。

六、后续任务
确认SKU、采集批次和目标店铺，再处理缺失信息及刊登审核。`},
 {id:"demo-report-market",documentPath:"/demo-documents/SMYX-demo-selection-review.md",title:"美国站候选商品比较与选品阶段复盘（演示）",type:"调研报告",projectId:"demo-project-market-research",createdAt:Date.now()-86400000,favorite:false,group:"",summary:`一、研究任务
比较当前硕米优选演示货盘中可用的服装候选商品，并记录尚缺的市场证据。

二、候选品
SMYX-DEMO-001 纯棉圆领短袖T恤：多颜色与尺码SKU，适用于基础服装方向。
SMYX-DEMO-002 宽松连帽卫衣：多颜色与尺码SKU，适用于外套/休闲服装方向。
以上为演示货盘信息，不代表真实美国市场表现。

三、比较维度
SKU覆盖、MOQ、演示供货价、演示库存、供货发货地、可配送国家和图片信息完整度。

四、阶段发现
两款商品均可做上架准备案例；但无法据现有演示字段判断市场需求、竞争强度、真实销量或最终利润。

五、待补证据
数据市场可用数据集、目标SHEIN店铺历史销售、物流成本、平台费、供应商报价及合规资料。

六、结论
现阶段只完成了演示候选品资料对照和方法复盘。项目按模拟场景归档，未形成真实市场选品投资决策。`}
];
const scopedDemoReports=(_org:string,_member:string):PreviewReport[]=>[];
const key=(org:string,member:string)=>"shuomi-reports-clean-v1:"+encodeURIComponent(org)+":"+encodeURIComponent(member);
export function readPreviewReports(org:string,member:string):ReportStore{
 ensureRebuiltDemoSuite(org,member);
 try{const raw=sessionStorage.getItem(key(org,member));if(!raw)return {groups:[],reports:scopedDemoReports(org,member)};const v=JSON.parse(raw);return {
  groups:Array.isArray(v.groups)?v.groups.filter((x:unknown):x is string=>typeof x==="string"&&x.length>0&&x.length<=40):[],
  reports:(()=>{const own:Array<PreviewReport>=Array.isArray(v.reports)?v.reports.filter((r:PreviewReport)=>r&&typeof r.id==="string"&&typeof r.title==="string"&&typeof r.createdAt==="number"):[];const seed=scopedDemoReports(org,member);return [...own.filter(r=>!seed.some(d=>d.id===r.id)),...seed.map(d=>own.find(r=>r.id===d.id)??d)]})()};}
 catch{return {groups:[],reports:scopedDemoReports(org,member)}}
}
export function writePreviewReports(org:string,member:string,data:ReportStore){sessionStorage.setItem(key(org,member),JSON.stringify(data));window.dispatchEvent(new CustomEvent("shuomi-reports-changed"))}
export function savePreviewReport(org:string,member:string,title:string,summary:string,projectId?:string,definition?:ResourceDefinition){
 const previous=readPreviewReports(org,member);const report:PreviewReport={id:crypto.randomUUID(),title:title.trim().slice(0,100),type:"调研报告",createdAt:Date.now(),favorite:false,group:"",summary,definition:definition??decodeResourceText("report",title,summary),projectId,source:projectId?"task":"chat",projectReportRole:projectId&&readPreviewProjects(org,member).some(p=>p.id===projectId&&p.status==="已完成"&&!!p.finalAcceptance)?"final":"reference"};
 if(!report.title)return null;
 writePreviewReports(org,member,{...previous,reports:[report,...previous.reports]});return report;
}
/** A report belongs to My Reports. The first project may cite it, but never owns it. */
export const GROWTH_REFERENCE_REPORT_ID="shuomi-demo-shein-us-operating-review-v1";
export function ensureGrowthReferenceReport(org:string,member:string):PreviewReport{
 const current=readPreviewReports(org,member);
 const existing=current.reports.find(report=>report.id===GROWTH_REFERENCE_REPORT_ID);
 if(existing)return existing;
 const report:PreviewReport={
  id:GROWTH_REFERENCE_REPORT_ID,
  title:"SHEIN 美国站经营诊断准备报告（模拟示例）",
  type:"经营报告",
  source:"demo",
  createdAt:Date.now(),
  favorite:false,
  group:"",
  summary:`一、报告说明
本报告为硕米智能引擎的交互演示材料。所有数值均为人为构造的模拟样本，不是 SHEIN 平台或任何真实店铺的数据，不构成经营成果或实际市场结论。报告独立保存在「我的报告」，可以供项目按 ID 引用。

二、分析目标与样本范围
平台及站点：SHEIN 美国站（演示）
样本周期：连续 7 天（模拟）
分析对象：项目已选目标店铺；报告中的数值不来自该店铺
目标：检查曝光→点击→订单的转化环节，识别可能需要进一步核验的问题。

三、经营指标样本（全部为模拟值）
曝光量：120,000 次
点击量：5,400 次
点击率：4.50%（5,400 ÷ 120,000）
支付订单：145 单
点击到支付订单转化率：2.69%（145 ÷ 5,400，四舍五入）
退款订单：8 单（模拟，尚未确认是否属于同一支付订单统计周期）
客单价、成交金额、毛利及净利润：不提供模拟结论，因为商品成本、物流费用、佣金、税费和结算口径尚未核验。
注意：上述转化率使用了演示中的指标定义；正式使用时必须核对平台指标的实际统计口径。

四、演示诊断观察
观察 A：曝光和点击数据可以用于展示点击率计算流程，但缺少前期基准，不能认定点击率偏低。
观察 B：订单与点击的关联仍需要商品 SKU、日期和流量来源维度；缺失时只生成待核对事项。
观察 C：退款记录需要按订单归属周期、退款状态与货币口径核查；不能把退款订单直接作为利润损失金额。
观察 D：在没有完整费用明细之前，不输出净利润和利润率的真假数值。

五、建议动作（仅为待确认建议）
1. 从店铺中心核对授权店铺 ID、站点、服务期限及负责人。
2. 按日期和 SKU 补齐曝光、点击、订单及退款的可用字段，并注明来源与时区。
3. 如果发现某些商品在同口径下点击较多但支付转化较少，再进入商品中心核对价格、标题、图片与变体。
4. 如需利润分析，先取得采购成本、平台费用、运费、税费与退款金额并统一币种。
5. 所有需要修改商品内容、价格、库存的动作均应交由人工确认；本报告不会自动修改业务记录。

六、项目引用方式
报告可独立保存、查看、收藏并被多个项目引用。项目引用只记录报告 ID，不复制正文，也不改变报告来源；取消引用不会删除报告。

七、结论与限制
这是完整的报告结构演示，不是已经完成的真实经营诊断。下一阶段应以授权可用的数据替换模拟指标，重新计算并保留来源、口径和生成时间，再由用户确认实际经营建议。`
 };
 writePreviewReports(org,member,{...current,reports:[report,...current.reports]});
 return report;
}
type ReportSection={heading:string;body:string};
function parseReportSections(summary:string):ReportSection[]{
 const lines=summary.replace(/\r\n/g,"\n").split("\n");
 const sections:ReportSection[]=[];let heading="报告正文";let body:string[]=[];
 const push=()=>{const content=body.join("\n").trim();if(content)sections.push({heading,body:content});body=[]};
 for(const line of lines){
  const text=line.trim();
  if(/^(?:[一二三四五六七八九十]+、|第[一二三四五六七八九十0-9]+[章节部分][：:]?|【[^】]+】)/.test(text)){
   push();heading=text;continue;
  }
  body.push(line);
 }
 push();
 return sections.length?sections:[{heading:"报告正文",body:summary}];
}
const format=(n:number)=>n&&Number.isFinite(new Date(n).getTime())?new Date(n).toLocaleString("zh-CN",{year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false}).replace(/\//g,"-"):"—";
export function ShowcaseReportCenter({pathname,organizationId,memberId,tabNavigation}:{pathname:string;organizationId:string;memberId:string;tabNavigation?:ReactNode}){
 const router=useRouter();
 const [store,setStore]=useState<ReportStore>({groups:[],reports:[]});
 const [query,setQuery]=useState("");
 const [search,setSearch]=useState("");
 const [page,setPage]=useState(1);
 const [type,setType]=useState("全部类型");
 const [group,setGroup]=useState("全部分组");
 const [from,setFrom]=useState("");
 const [to,setTo]=useState("");
 const [showGroups,setShowGroups]=useState(false);
 const [groupName,setGroupName]=useState("");
 const [renaming,setRenaming]=useState("");
 const [renameText,setRenameText]=useState("");
 const [detail,setDetail]=useState<string|null>(null);
 const [editReportId,setEditReportId]=useState<string|null>(null);
 const [historyReportId,setHistoryReportId]=useState<string|null>(null);
 const [editReportTitle,setEditReportTitle]=useState("");
 const [editReportDefinition,setEditReportDefinition]=useState<ResourceDefinition|null>(null);
 const [editReportError,setEditReportError]=useState("");
 const [downloadId,setDownloadId]=useState<string|null>(null);
 const [downloadType,setDownloadType]=useState<"pdf"|"docx">("pdf");
 const [moreId,setMoreId]=useState<string|null>(null);
 const [morePosition,setMorePosition]=useState({top:0,left:0});
 const [moveReportId,setMoveReportId]=useState<string|null>(null);
 const [moveReportGroup,setMoveReportGroup]=useState("");
 const [newMoveGroup,setNewMoveGroup]=useState("");
 const [moveGroupError,setMoveGroupError]=useState("");
 const [deleteId,setDeleteId]=useState<string|null>(null);
 const [notice,setNotice]=useState("");
 useEffect(()=>{if(organizationId==="SM-ENT-000001"&&memberId==="admin"&&sessionStorage.getItem(rebuiltSuiteKey(organizationId,memberId))!=="done")ensureGrowthReferenceReport(organizationId,memberId);const sync=()=>setStore(readPreviewReports(organizationId,memberId));sync();window.addEventListener("shuomi-reports-changed",sync);return()=>window.removeEventListener("shuomi-reports-changed",sync)},[organizationId,memberId]);
 const save=(next:ReportStore,message:string):boolean=>{try{writePreviewReports(organizationId,memberId,next);setStore(next);setNotice(message);return true}catch{setNotice("演示数据保存失败，请检查浏览器存储权限");return false}};
 const updateReport=(id:string,changes:Partial<PreviewReport>)=>save({...store,reports:store.reports.map(r=>r.id===id?{...r,...changes}:r)},"已更新报告");
 const beginReportEdit=(report:PreviewReport)=>{
  try{
   const original=report.definition?.kind==="report"?report.definition:decodeResourceText("report",report.title,report.summary);
   router.push(resourceEditPath(organizationId,memberId,{kind:"report",id:report.id,version:versionNumber({name:report.title,description:report.summary,version:report.version}),original,draft:original}));
   setDetail(null);setMoreId(null);
  }catch{setNotice("无法打开硕米 Chat 修改，请检查当前浏览器的会话存储权限");}
 };
 const saveReportEdit=()=>{
  if(!editReportId)return;
  const title=editReportTitle.trim().slice(0,100);
  if(!editReportDefinition){setEditReportError("报告内容未加载，无法保存");return;}
  const errors=validateResourceDefinition({...editReportDefinition,title});
   // Existing reports may predate the full structured schema: editing must not block on previously absent sections.
   const baseline=store.reports.find(report=>report.id===editReportId);
   const previous=baseline?.definition?.kind==="report"?baseline.definition:baseline?decodeResourceText("report",baseline.title,baseline.summary):null;
   const priorErrors=previous?validateResourceDefinition(previous):[];
   const introduced=errors.filter(error=>error==="请填写资源名称"||!priorErrors.includes(error));
  if(introduced.length){setEditReportError(introduced.join("；"));return;}
  const active=store.reports.find(report=>report.id===editReportId);
  if(!active){setEditReportError("报告不存在，请重新打开");return;}
  const summary=encodeResourceDefinition({...editReportDefinition,title});
  const affected=readPreviewProjects(organizationId,memberId).filter(p=>p.links?.some(link=>link.kind==="report"&&link.id===active.id)).length;
  const versioned=updateKnowledgeVersion({name:active.title,description:active.summary,definition:active.definition,updated:active.updated??active.createdAt,version:active.version,versions:active.versions},{name:title,description:summary,definition:{...editReportDefinition,title}},affected);
  const revised={...store,reports:store.reports.map(report=>report.id===editReportId?{...report,title:versioned.name,summary:versioned.description,definition:versioned.definition,version:versioned.version,versions:versioned.versions,updated:versioned.updated}:report)};
  if(!save(revised,"报告修订已保存 · V"+versionNumber(versioned))){setEditReportError("保存失败，请检查浏览器存储权限后重试");return;}
  setEditReportId(null);setEditReportError("");
 };
 const toggleFavorite=(id:string)=>{try{const next={...store,reports:store.reports.map(r=>r.id===id?{...r,favorite:!r.favorite}:r)};writePreviewReports(organizationId,memberId,next);setStore(next);setNotice("");}catch{setNotice("收藏状态保存失败，请检查浏览器存储权限")}};
 const kind=pathname.endsWith("/archived")||pathname.endsWith("/deleted")?"archived":pathname.endsWith("/favorites")?"favorites":pathname.endsWith("/recent")?"recent":"all";
 const visible=store.reports.filter(r=>(kind==="archived"?Boolean(r.deletedAt):!r.deletedAt)&&(kind!=="favorites"||r.favorite)&&(type==="全部类型"||r.type===type)&&
  (!from||new Date(r.createdAt).toLocaleDateString("en-CA")>=from)&&(!to||new Date(r.createdAt).toLocaleDateString("en-CA")<=to)&&
  (group==="全部分组"||r.group===group)&&(r.title+" "+r.summary).toLowerCase().includes(search.trim().toLowerCase()))
  .sort((a,b)=>b.createdAt-a.createdAt);
 const totalPages=Math.max(1,Math.ceil(visible.length/10));
 const safePage=Math.min(page,totalPages);
 const displayed=visible.slice((safePage-1)*10,safePage*10);
 const reportStoreScope=(report:PreviewReport)=>{const projects=readPreviewProjects(organizationId,memberId).filter(p=>p.id===report.projectId||p.links?.some(link=>link.kind==="report"&&link.id===report.id));if(!projects.length)return "无关联";const ids=new Set(projects.flatMap(p=>(p.links??[]).filter(link=>link.kind==="store").map(link=>link.id)));const stores=readDemoStoreBindings(organizationId).filter(store=>ids.has(store.id));return stores.length?stores[0].name+(stores.length>1?" 等"+stores.length+"家":""):projects[0].name+(projects.length>1?" 等"+projects.length+"个项目":"")};
 const reset=()=>{setQuery("");setSearch("");setPage(1);setType("全部类型");setGroup("全部分组");setFrom("");setTo("")};
 const removeReport=(id:string)=>{
  if(save({...store,reports:store.reports.map(r=>r.id===id?{...r,deletedAt:Date.now()}:r)},"报告已归档，可从已归档恢复")){setDeleteId(null);setMoreId(null)}
 };
 const downloadReport=store.reports.find(r=>r.id===downloadId&&!r.deletedAt);
 const chosen=store.reports.find(r=>r.id===detail&&!r.deletedAt);
 const chosenSections=chosen?parseReportSections(chosen.summary):[];
 const reportPart=(text:string,match:RegExp)=>match.test(text.replace(/[【】]/g,""));
 const reportSummarySection=chosenSections.find(section=>reportPart(section.heading,/摘要|执行摘要|内容概览|核心结论与阅读重点/));
 const reportSources=chosenSections.filter(section=>reportPart(section.heading,/来源|证据|口径|数据|样本|待补|风险|限制|局限|待确认/));
 const reportHasProvenance=chosenSections.some(section=>reportPart(section.heading,/来源|数据口径|数据来源|待补证据|样本/));
 const reportOverview=reportSummarySection?.body.split(/\n\s*\n/).map(line=>line.trim()).filter(Boolean)||[];
 const reportReaderSections=chosenSections.filter(section=>section!==reportSummarySection).map((section,index)=>({...section,index}));

 return <main className={styles.page} data-report-center={kind}>
  <header className={styles.hero}><div><span>AI工作台 / 我的报告</span><h1>我的报告</h1><p>管理、收藏与复用 AI 生成的报告成果。</p></div><button type="button" className={styles.primary} onClick={()=>router.push("/workbench/ai/chat/new?preview=1&reportMode=create")}>生成调研报告</button></header>
  {tabNavigation}
  <section className={styles.toolbar} aria-label="报告筛选">
   <form className={styles.searchForm} onSubmit={e=>{e.preventDefault();setSearch(query);setPage(1)}}><input aria-label="搜索报告" placeholder="搜索报告名称或关键词" value={query} onChange={e=>setQuery(e.target.value)}/><button type="submit" className={styles.primary}>确定</button></form>
   <div className={styles.controls}>
    <WorkbenchDateRange label="选择报告日期" from={from} to={to} onChange={(start,end)=>{setFrom(start);setTo(end);setPage(1)}}/>
        <button type="button" onClick={()=>setShowGroups(true)}>管理分组</button>
    <button type="button" onClick={reset}>重置</button>
   </div>
  </section>
  {notice&&<p className={styles.notice} role="status">{notice}</p>}
  <section className={styles.results}><div className={styles.resultsHead}><strong>{kind==="archived"?"已归档报告":kind==="favorites"?"收藏报告":kind==="recent"?"最近报告":"全部报告"}</strong><span>共 {visible.length} 项</span></div>
   <div className={styles.tableWrap}><table><thead><tr><th>报告名称</th><th>关联范围</th><th>生成时间</th><th>操作</th></tr></thead><tbody>
    {displayed.map(r=><tr key={r.id}><td><div className={styles.reportName}><button type="button" className={styles.starButton} data-favorite={r.favorite} aria-label={r.favorite?"取消收藏 "+r.title:"收藏 "+r.title} aria-pressed={r.favorite} title={r.favorite?"取消收藏":"收藏报告"} onClick={()=>toggleFavorite(r.id)}>{r.favorite?"★":"☆"}</button><strong title={r.title}>{r.title}</strong></div></td><td className={styles.reportScope} title={reportStoreScope(r)}>{reportStoreScope(r)}</td><td className={styles.compactTime}>{format(r.createdAt)}</td><td><div className={styles.rowActions}>
      {kind==="archived"?<><button type="button" className={styles.primary} onClick={()=>{save({...store,reports:store.reports.map(x=>x.id===r.id?{...x,deletedAt:undefined}:x)},"报告已恢复")}}>恢复</button><button type="button" onClick={()=>setDeleteId(r.id)}>永久删除</button></>:<button type="button" className={styles.primary} onClick={()=>router.push("/workbench/ai/chat/new?preview=1&reportMode=reference&reportId="+encodeURIComponent(r.id)+"&reportName="+encodeURIComponent(r.title))}>引用</button>}
      {kind!=="archived"&&<div className={styles.reportMoreWrap}>
       <button type="button" aria-label={r.title+"的更多操作"} aria-expanded={moreId===r.id} aria-haspopup="menu" onClick={e=>{const rect=e.currentTarget.getBoundingClientRect();setMorePosition({top:Math.max(8,Math.min(rect.bottom+6,window.innerHeight-230)),left:Math.max(8,Math.min(rect.right-180,window.innerWidth-188))});setMoreId(moreId===r.id?null:r.id)}}>更多</button>
       {moreId===r.id&&<div role="menu" aria-label={r.title+"的操作"} className={styles.reportMoreMenu} style={{top:morePosition.top,left:morePosition.left}}>
        <button type="button" role="menuitem" onClick={()=>{setDetail(r.id);setMoreId(null)}}>查看报告</button>
        <button type="button" role="menuitem" onClick={()=>{setDownloadType("pdf");setDownloadId(r.id);setMoreId(null)}}>下载报告</button>
        <button type="button" role="menuitem" onClick={()=>{beginReportEdit(r);setMoreId(null)}}>修订报告</button>
        <button type="button" role="menuitem" onClick={()=>{setHistoryReportId(r.id);setMoreId(null)}}>版本记录</button>
        <button type="button" role="menuitem" onClick={()=>{setMoveReportId(r.id);setMoveReportGroup(r.group||"");setNewMoveGroup("");setMoveGroupError("");setMoreId(null)}}>移动分组</button>
        <div className={styles.reportMoreDivider}/>
        <button type="button" role="menuitem" className={styles.reportMoreDanger} onClick={()=>{setDeleteId(r.id);setMoreId(null)}}>归档报告</button>
       </div>}
      </div>}
    </div></td></tr>)}
    {!visible.length&&<tr><td className={styles.empty} colSpan={4}>{kind==="archived"?"暂无已归档的报告":kind==="favorites"?"暂无收藏报告":kind==="recent"?"暂无最近报告":"暂无报告"}</td></tr>}
   </tbody></table></div>
   {<div className={styles.pagination}><span>每页10条 · 第 {safePage} / {totalPages} 页</span><div><button type="button" disabled={safePage<=1} onClick={()=>setPage(p=>Math.max(1,p-1))}>上一页</button><button type="button" disabled={safePage>=totalPages} onClick={()=>setPage(p=>Math.min(totalPages,p+1))}>下一页</button></div></div>}
  </section>
  {showGroups&&<div className={styles.overlay} onMouseDown={e=>{if(e.target===e.currentTarget)setShowGroups(false)}}><section className={styles.dialog} role="dialog" aria-modal="true" aria-label="管理报告分组"><header><h2>管理报告分组</h2><button onClick={()=>setShowGroups(false)} aria-label="关闭分组管理">×</button></header>
   <form className={styles.create} onSubmit={e=>{e.preventDefault();const n=groupName.trim();if(n&&!store.groups.includes(n)&&n.length<=40){save({...store,groups:[...store.groups,n]},"分组已创建");setGroupName("")}}}><input aria-label="新分组名称" maxLength={40} placeholder="输入分组名称" value={groupName} onChange={e=>setGroupName(e.target.value)}/><button className={styles.primary} disabled={!groupName.trim()}>创建分组</button></form>
   <div className={styles.groupList}>{store.groups.length?store.groups.map(g=><div className={styles.groupRow} key={g}>{renaming===g?<form onSubmit={e=>{e.preventDefault();const n=renameText.trim();if(n&&(!store.groups.includes(n)||n===g)){save({groups:store.groups.map(x=>x===g?n:x),reports:store.reports.map(r=>r.group===g?{...r,group:n}:r)},"分组已重命名");if(group===g)setGroup(n);setRenaming("")}}}><input aria-label={"重命名"+g} value={renameText} onChange={e=>setRenameText(e.target.value)}/><button className={styles.primary}>保存</button></form>:<><span>{g} · {store.reports.filter(r=>r.group===g).length} 项</span><div><button onClick={()=>{setRenaming(g);setRenameText(g)}}>重命名</button><button onClick={()=>{save({groups:store.groups.filter(x=>x!==g),reports:store.reports.map(r=>r.group===g?{...r,group:""}:r)},"已删除分组，报告仍然保留");if(group===g)setGroup("全部分组")}}>删除分组</button></div></>}</div>):<p>暂无自定义分组</p>}</div>
   <footer><button className={styles.primary} onClick={()=>setShowGroups(false)}>完成</button></footer>
  </section></div>}
  {moreId&&<button type="button" aria-label="关闭报告操作菜单" className={styles.reportMoreBackdrop} onClick={()=>setMoreId(null)}/>}
  {moveReportId&&store.reports.some(r=>r.id===moveReportId)&&<div className={styles.overlay} onMouseDown={e=>{if(e.target===e.currentTarget)setMoveReportId(null)}}><section className={styles.dialog} role="dialog" aria-modal="true" aria-label="移动报告分组">
   <header><h2>移动分组</h2><button type="button" aria-label="关闭移动报告分组" onClick={()=>setMoveReportId(null)}>×</button></header>
   <p>{store.reports.find(r=>r.id===moveReportId)?.title}</p>
   <label className={styles.reportMoveField}>目标分组<select aria-label="目标报告分组" value={moveReportGroup} onChange={e=>setMoveReportGroup(e.target.value)}><option value="">未分组</option>{store.groups.map(name=><option key={name} value={name}>{name}</option>)}</select></label>
   <form className={styles.create} onSubmit={e=>{e.preventDefault();const name=newMoveGroup.trim();if(!name||name.length>40){setMoveGroupError("请输入1到40字的分组名称");return;}if(store.groups.includes(name)){setMoveReportGroup(name);setMoveGroupError("分组已存在，已为你选中");return;}const next={...store,groups:[...store.groups,name],reports:store.reports.map(r=>r.id===moveReportId?{...r,group:name}:r)};if(save(next,"分组已创建，报告已移动到「"+name+"」")){setMoveReportId(null);setNewMoveGroup("");setMoveGroupError("");}}}><input aria-label="新报告分组名称" maxLength={40} placeholder="输入新分组名称" value={newMoveGroup} onChange={e=>{setNewMoveGroup(e.target.value);setMoveGroupError("")}}/><button type="submit" className={styles.primary} disabled={!newMoveGroup.trim()}>创建并移动</button></form>
   {moveGroupError&&<p role="status">{moveGroupError}</p>}
   <footer><button type="button" onClick={()=>setMoveReportId(null)}>取消</button><button type="button" className={styles.primary} disabled={moveReportGroup===store.reports.find(r=>r.id===moveReportId)?.group} onClick={()=>{if(moveReportGroup&&!store.groups.includes(moveReportGroup)){setNotice("分组已不存在");return;}updateReport(moveReportId,{group:moveReportGroup});setMoveReportId(null)}}>确认移动</button></footer>
  </section></div>}
  {deleteId&&<div className={styles.overlay}><section className={styles.dialog} role="alertdialog" aria-modal="true" aria-label="删除报告确认"><header><h2>确认{kind==="archived"?"永久删除":"归档"}报告？</h2></header><p>{kind==="archived"?"永久删除后无法恢复；只有关联项目和任务均完成才可删除。":"归档后可在「已归档」恢复，归档不会删除正文。"}</p><footer><button type="button" onClick={()=>setDeleteId(null)}>取消</button><button type="button" className={styles.primary} onClick={()=>{if(kind==="archived"){const used=activeResourceUsage(organizationId,memberId,"report",deleteId);if(used.total){setNotice("仍有未完成的项目或任务引用，不能永久删除");setDeleteId(null);return;}save({...store,reports:store.reports.filter(report=>report.id!==deleteId)},"报告已永久删除");setDeleteId(null)}else removeReport(deleteId)}}>{kind==="archived"?"确认永久删除":"确认归档"}</button></footer></section></div>}
  {downloadReport&&<div className={styles.overlay} onMouseDown={e=>{if(e.target===e.currentTarget)setDownloadId(null)}}><section className={styles.dialog} role="dialog" aria-modal="true" aria-label="下载报告"><header><h2>下载报告</h2><button type="button" aria-label="关闭下载报告" onClick={()=>setDownloadId(null)}>×</button></header><p>{downloadReport.title}</p><fieldset className={styles.downloadOptions}><legend>选择下载格式</legend><label><input type="radio" name="download-format" checked={downloadType==="pdf"} onChange={()=>setDownloadType("pdf")}/> PDF（.pdf，直接下载）</label><label><input type="radio" name="download-format" checked={downloadType==="docx"} onChange={()=>setDownloadType("docx")}/> Word（.docx，可编辑）</label></fieldset><p className={styles.demoNotice}>导出完整报告内容。演示报告会保留模拟数据说明；下载不会修改报告或项目引用。</p><footer><button type="button" onClick={()=>setDownloadId(null)}>取消</button><button type="button" className={styles.primary} onClick={()=>{try{if(downloadType==="docx"){downloadReportDocx(downloadReport);setNotice("Word 报告已生成并触发下载");}else{downloadReportPdf(downloadReport);setNotice("PDF 报告已生成并触发下载");}setDownloadId(null)}catch(error){setNotice("导出失败，请重试："+String(error instanceof Error?error.message:error))}}}>{downloadType==="pdf"?"下载 PDF":"下载 Word"}</button></footer></section></div>}
  {editReportId&&<div className={styles.overlay} onMouseDown={e=>{if(e.target===e.currentTarget)setEditReportId(null)}}><section className={`${styles.dialog} ${styles.reportDetailDialog}`} role="dialog" aria-modal="true" aria-label="修改报告"><header className={styles.reportDetailHeader}><div className={styles.detailHeaderTitle}><small>我的报告 / 修改内容</small><div style={{display:"flex",alignItems:"center",gap:12,flexWrap:"wrap"}}><h2>修订报告</h2><button type="button" onClick={()=>{try{const active=store.reports.find(row=>row.id===editReportId);if(!active||!editReportDefinition){setEditReportError("报告内容未加载");return;}const original=active.definition??decodeResourceText("report",active.title,active.summary);router.push(resourceEditPath(organizationId,memberId,{kind:"report",id:active.id,version:versionNumber({name:active.title,description:active.summary,version:active.version}),original,draft:{...editReportDefinition,title:editReportTitle}}));setEditReportId(null)}catch{setEditReportError("无法携带当前草稿，请检查浏览器存储权限")}}}>去硕米 Chat 修改</button></div></div><button type="button" onClick={()=>setEditReportId(null)} aria-label="关闭报告编辑">×</button></header><div className={styles.reportDetailBody}><div className={styles.reportChapterEditor}><label>报告名称<input aria-label="编辑报告名称" value={editReportTitle} onChange={e=>setEditReportTitle(e.target.value)}/></label>{editReportDefinition?.fields.map((field,index)=><div key={field.key} className={styles.reportEditChapter}><label>{field.label}<textarea ref={node=>{if(node){node.style.height="auto";node.style.height=node.scrollHeight+"px"}}} onInput={event=>{event.currentTarget.style.height="auto";event.currentTarget.style.height=event.currentTarget.scrollHeight+"px"}} aria-label={"报告章节正文"+index} rows={4} value={field.value} onChange={e=>{setEditReportDefinition(old=>old?{...old,fields:old.fields.map(row=>row.key===field.key?{...row,value:e.target.value}:row)}:null);setEditReportError("")}}/></label></div>)}</div><p className={styles.reportEditWarning}>仅修改当前演示报告正文；真实数据来源、统计口径和项目引用不会由编辑操作自动核实或更新。</p></div><footer className={styles.reportDetailFooter}>{editReportError&&<span role="alert" className={styles.reportEditError}>{editReportError}</span>}<button type="button" onClick={()=>setEditReportId(null)}>取消</button><button type="button" className={styles.primary} onClick={saveReportEdit}>保存修订</button></footer></section></div>}
  {historyReportId&&store.reports.some(report=>report.id===historyReportId)&&(()=>{const selected=store.reports.find(report=>report.id===historyReportId)!;return <ResourceVersionDialog typeName="报告" resourceName={selected.title} item={{name:selected.title,description:selected.summary,definition:selected.definition,version:selected.version,versions:selected.versions,updated:selected.updated??selected.createdAt}} usage={{projects:readPreviewProjects(organizationId,memberId).filter(project=>project.links?.some(link=>link.kind==="report"&&link.id===selected.id)).length}} onClose={()=>setHistoryReportId(null)} onReference={(version)=>{setHistoryReportId(null);router.push("/workbench/ai/chat/new?preview=1&reportMode=reference&reportId="+encodeURIComponent(selected.id)+"&reportName="+encodeURIComponent(selected.title)+"&reportVersion="+version)}} onAction={(version,action)=>{try{if(action==="delete"&&activeResourceUsage(organizationId,memberId,"report",selected.id).total){setNotice("报告仍被未完成项目或任务引用，不能删除历史版本");return;}const next=updateKnowledgeHistory({name:selected.title,description:selected.summary,definition:selected.definition,version:selected.version,versions:selected.versions},version,action);save({...store,reports:store.reports.map(report=>report.id===selected.id?{...report,versions:next.versions}:report)},action==="delete"?"历史报告版本已删除":"历史报告版本已归档或恢复")}catch{setNotice("报告版本操作失败")}}}/>})()}
  {chosen&&<div className={styles.overlay} onMouseDown={e=>{if(e.target===e.currentTarget)setDetail(null)}}><section className={`${styles.dialog} ${styles.reportDetailDialog} ${styles.reportReaderDialog}`} role="dialog" aria-modal="true" aria-label="查看报告">
   <header className={styles.reportDetailHeader}><div className={styles.detailHeaderTitle}><small>我的报告 / 正式阅读视图</small><div className={styles.detailTitleRow}><button type="button" className={styles.starButton} data-favorite={chosen.favorite} aria-label={chosen.favorite?"取消收藏 "+chosen.title:"收藏 "+chosen.title} aria-pressed={chosen.favorite} title={chosen.favorite?"取消收藏":"收藏报告"} onClick={()=>toggleFavorite(chosen.id)}>{chosen.favorite?"★":"☆"}</button><h2>{chosen.title}</h2></div></div><button type="button" aria-label="关闭报告" onClick={()=>setDetail(null)}>×</button></header>
   <div className={styles.reportMeta}><span>{chosen.type}</span><span>生成于 {format(chosen.createdAt)}</span><span>来源：{chosen.source==="demo"?"模拟演示":chosen.projectId?"项目任务":"硕米 Chat"}</span><span>{chosen.group||"未分组"}</span><span>当前 V{versionNumber({name:chosen.title,description:chosen.summary,version:chosen.version})}</span><button type="button" onClick={()=>{setHistoryReportId(chosen.id);setDetail(null)}}>版本记录</button></div>
   <div className={styles.reportReaderLayout}>
    <aside className={styles.reportReaderAside}><strong>报告目录</strong><nav aria-label="报告章节目录">{reportReaderSections.map((section,i)=><button type="button" key={i} onClick={()=>document.getElementById("report-section-"+i)?.scrollIntoView({behavior:"smooth",block:"start"})}>{String(i+1).padStart(2,"0")} <span>{cleanResourceHeading(section.heading)}</span></button>)}</nav><small>共 {reportReaderSections.length} 节 · 连续阅读</small></aside>
    <div className={`${styles.reportDetailBody} ${styles.reportReaderContent}`}>
     <div className={styles.reportPaper}>
      
      {reportOverview.length>0&&<section className={styles.reportExecutive} aria-label="报告摘要"><div className={styles.reportSectionEyebrow}>摘要</div>{reportOverview.map((line,i)=><p key={i}>{line}</p>)}</section>}
      {chosen.definition&&resourceReadiness(chosen.definition).warnings.length>0&&<div className={styles.reportWarning} role="status"><strong>内容尚待核验</strong><p>{resourceReadiness(chosen.definition).warnings.join("；")}</p></div>}
      <div className={styles.reportBodyHeading}><strong>报告正文</strong><span>{reportReaderSections.length} 个章节</span></div>
      <div className={styles.reportChapters}>{reportReaderSections.map(section=><section key={section.index} id={"report-section-"+section.index} data-section-role={resourceSectionRole("report",section.heading)} className={styles.reportChapter}><div className={styles.reportChapterTitle}><span>{String(section.index+1).padStart(2,"0")}</span><h3>{cleanResourceHeading(section.heading)}</h3></div><div className={styles.reportChapterText}>{section.body.split(/\n\s*\n/).filter(Boolean).map((paragraph,index)=><p key={index}>{paragraph}</p>)}</div></section>)}</div>
      <div className={styles.reportEvidenceFooter}><strong>来源与说明</strong><p>{reportHasProvenance?"来源、数据口径及局限性以正文对应章节记载为准，引用前请核验原始资料。":"暂无可核验的正式来源信息；不得将本文直接作为已证实的事实或市场数据。"}</p>{reportSources.length>0&&<small>可重点核对：{reportSources.map(x=>x.heading.replace(/^【|】$/g,"")).slice(0,4).join(" · ")}</small>}</div>
      {chosen.projectId?<p className={styles.reportSource}>关联项目：<button type="button" onClick={()=>router.push("/workbench/ai/projects/mine?preview=1&projectId="+encodeURIComponent(chosen.projectId!))}>查看来源项目</button></p>:null}
      {chosen.documentPath?<p className={styles.reportSource}><a target="_blank" rel="noopener noreferrer" href={"https://github.com/zhonghaizhong/shuomi/blob/main/public"+chosen.documentPath}>查看完整报告文档（GitHub 存储）</a></p>:null}
     </div>
    </div>
   </div>
   <footer className={styles.reportDetailFooter}><button type="button" onClick={()=>setDetail(null)}>关闭</button>{chosen.source!=="demo"&&<button type="button" onClick={()=>beginReportEdit(chosen)}>修订报告</button>}<button type="button" className={styles.primary} onClick={()=>{setDownloadType("pdf");setDownloadId(chosen.id);setDetail(null)}}>下载报告</button></footer>
  </section></div>}
 </main>;
}
