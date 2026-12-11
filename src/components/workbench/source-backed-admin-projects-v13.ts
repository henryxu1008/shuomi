"use client";
/**
 * Approved administrator-only project rehearsal. Source records are prepared by
 * the actual local business ledgers, NOT fabricated task URLs or platform receipts.
 * This is separate from the retired v11 regression fixtures and never clears
 * current user work, store bindings, orders, images or collection batches.
 */
import {prepareAdminEmptyWorkspaceOnce,wantsWorkbenchFixtures} from "./admin-eight-project-workspace";
import {readDemoStoreBindings,demoStoreServiceActive,type DemoStoreBinding} from "./store-binding-demo";
import {readDemoCollectionBatches} from "./showcase-collection-batches";
import {readBusinessSourceRecords,type BusinessSourceRecord,type BusinessMilestone} from "./project-business-source";
import {readPodPrintLineage,registerPodPrint} from "./pod-print-lineage";
import {showcasePODReviewPrints} from "./pod-showcase-print-demo";
import type {ListingPageRepository} from "./listing/listing-repository-boundary";
import {addShowcaseUploadTask,readShowcaseUploadTasks,type ShowcaseUploadTask} from "./listing/showcase-upload-tasks";
import {listingDemoArtSet} from "./listing/showcase-listing-ai-images";
import {readShowcaseEnabledAgents} from "./showcase-agent-demo-state";
import {readAgentPreviewTemplates,writeAgentPreviewTemplates} from "./showcase-agent-template-store";
import {readChatResourceCatalog} from "./chat-resource-catalog";
import {projectEvaluationIssues} from "./project-evaluation-gate";
import {evaluationRevision} from "./evaluation-journal";
import {resolveProjectOperation} from "./project-operation-router";
import type {PreviewProject,ProjectResourceLink} from "./showcase-project-data";
import type {ShowcaseTask,ProjectResourceSnapshot} from "./showcase-task-center";
import type {KnowledgeItem} from "./showcase-knowledge-groups";
import type {PersonalPreviewSkill} from "./showcase-skill-library";
import type {PreviewReport} from "./showcase-report-center";

const orgId="SM-ENT-000001",memberId="admin";
export const projectDemoV13Key="shuomi:source-backed-workbench-v13:"+orgId+":"+memberId;
export const projectDemoV13Diagnostics=projectDemoV13Key+":diagnostics";
const projectId=(name:string)=>"wb13-project-"+name;
const agent="商品优化智能体";
const templateId="wb13-shein-demo-template";
const listingId=(name:string)=>"WB13-LIST-"+name;


/** Build only the missing fixture rows. The caller owns the storage transaction. */
export function planSourceBackedProjectListings(org:string,member:string,existing:readonly ShowcaseUploadTask[],iso=new Date().toISOString()):ShowcaseUploadTask[]{
 if(org!==orgId||member!==memberId||wantsWorkbenchFixtures(org,member))return [];
 const stores=readDemoStoreBindings(org).filter(s=>s.ownerMemberId===member&&!s.archived&&!s.connectionIssue&&!!s.platformStoreId&&demoStoreServiceActive(s));
 const us=stores.find(s=>s.id==="SIM-ADMIN-01"&&s.region==="美国站"),ca=stores.find(s=>s.id==="SIM-ADMIN-02"&&s.region==="加拿大站");
 const amazon=readDemoCollectionBatches(org,member).find(b=>b.id==="SIM-AMAZON-US-5-20261124"&&b.demo);
 const archivedBatches=JSON.parse(sessionStorage.getItem("shuomi:my-data-archived-v1:"+org+":"+member)||"[]") as string[];
 const usableBatch=(b:typeof amazon)=>Boolean(b?.products.length&&!archivedBatches.includes(b.id));
 const planned:ShowcaseUploadTask[]=[];
 const addListing=(name:"US-REVIEW"|"CA-MISSING",store:DemoStoreBinding|undefined,sku:string)=>{
   if(!store||!amazon||!usableBatch(amazon)||!readShowcaseEnabledAgents(org).includes(agent))return;
   const product=amazon.products.find(p=>p.sku===sku&&p.images?.length);
   if(!product)return;
   const id=listingId(name);
   if(existing.some(t=>t.id===id))return;
   const missing=name==="CA-MISSING"?["加拿大站插头与电压规格","安全认证资料（须核实）"]:[];
   planned.push({id,organizationId:org,memberId:member,source:"采集批次",batchId:amazon.id,batchName:amazon.name,sourceVersionId:"original",sourceVersionLabel:"原始版本",productIds:[product.id],productCount:1,missingCount:missing.length,storeId:store.id,storeName:store.name,platform:"SHEIN",region:store.region,storeType:store.type,rule:"项目演示 · 原始商品资料检查",agentId:"product.content.agent",agentName:agent,templateId,mode:"直接上传到平台",status:missing.length?"待补全":"待审核",createdAt:iso,demo:true,demoProduct:{sourceName:product.name,sourceDescription:product.description??"",sourceImages:product.images??[],optimizedName:product.name,optimizedDescription:product.description??"根据原始资料核对商品规格；仅用于内部演示。",optimizedImages:listingDemoArtSet(name==="US-REVIEW"?"skillet":"charger"),missingFields:missing,agentRun:"模拟已优化"}});
  };
  addListing("US-REVIEW",us,"B00008GKD3");addListing("CA-MISSING",ca,"B07WRKXQ8W");

 return planned;
}
function ensureProjectListingTemplate(org:string,member:string,iso:string){
 const templates=readAgentPreviewTemplates(org,member,agent);
 if(!templates.some(t=>t.id===templateId))writeAgentPreviewTemplates(org,member,agent,[...templates,{id:templateId,name:"项目演示 · SHEIN 商品资料检查",createdAt:iso,config:{targetPlatform:"SHEIN",optimizationSource:"已有商品资料与已保存演示图库",imageOptimization:false,reviewRequired:true,simulationOnly:true}}]);
}
/** Explicit repository-mode initializer. Commit absent source rows first;
 * a failed project workspace save leaves those rows available for safe retry. */
export async function initializeSourceBackedAdminProjectsWithRepository(org:string,member:string,session:ListingPageRepository):Promise<boolean>{
 if(typeof window==="undefined"||org!==orgId||member!==memberId||wantsWorkbenchFixtures(org,member))return false;
 const scope=session.getScope();
 if(scope.organizationId!==org||scope.memberId!==member)throw Error("项目初始化账本身份不一致");
 if(!prepareAdminEmptyWorkspaceOnce(org,member))return false;
 if(["done","building"].includes(sessionStorage.getItem(projectDemoV13Key)??""))return false;
 const state=session.getSnapshot();
 if(state.status!=="ready"||state.writing||state.data.conflicts.some(row=>!row.resolution))throw Error("刊登账本未就绪，不能初始化项目");
 const observed=state.data.records.map(row=>row.task);
 const iso=new Date().toISOString(),planned=planSourceBackedProjectListings(org,member,observed,iso);
 if(planned.length){
  ensureProjectListingTemplate(org,member,iso);
  await session.commit(planned.map(task=>({task,expectedVersion:null})));
 }
 const latest=session.getSnapshot();
 if(latest.status!=="ready"||latest.writing||latest.data.conflicts.some(row=>!row.resolution))throw Error("项目来源提交后无法核验账本，请重试");
 return initializeSourceBackedAdminProjects(org,member,latest.data.records.map(row=>row.task));
}

export function initializeSourceBackedAdminProjects(org:string,member:string,observedTasks?:readonly ShowcaseUploadTask[]):boolean{
 if(typeof window==="undefined"||org!==orgId||member!==memberId||wantsWorkbenchFixtures(org,member))return false;
 if(!prepareAdminEmptyWorkspaceOnce(org,member))return false;
 if(sessionStorage.getItem(projectDemoV13Key)==="done"||sessionStorage.getItem(projectDemoV13Key)==="building")return false;
 sessionStorage.setItem(projectDemoV13Key,"building");
 const scope=org+":"+member,now=Date.now(),iso=new Date(now).toISOString();
 const projects:PreviewProject[]=[],tasks:ShowcaseTask[]=[],knowledge:KnowledgeItem[]=[],skills:PersonalPreviewSkill[]=[],reports:PreviewReport[]=[],diagnostics:string[]=[];
 const keys={projects:"shuomi-preview-projects-clean-v1:"+scope,tasks:"shuomi-task-center-clean-v1:"+scope,knowledge:"shuomi-showcase-knowledge-groups-clean-v1:"+scope,skills:"shuomi-preview-personal-skills-clean-v1",reports:"shuomi-reports-clean-v1:"+scope};
 const backup=Object.fromEntries(Object.values(keys).map(key=>[key,sessionStorage.getItem(key)]));
 const read=<T,>(key:string,fallback:T):T=>{const raw=sessionStorage.getItem(key);return raw?JSON.parse(raw) as T:fallback;};
 const merge=<T extends {id?:string}>(existing:T[],add:T[])=>[...existing,...add.filter(x=>!existing.some(y=>x.id===y.id))];
 try{
  const stores=readDemoStoreBindings(org).filter(s=>s.ownerMemberId===member&&!s.archived&&!s.connectionIssue&&!!s.platformStoreId&&demoStoreServiceActive(s));
  const us=stores.find(s=>s.id==="SIM-ADMIN-01"&&s.region==="美国站"),ca=stores.find(s=>s.id==="SIM-ADMIN-02"&&s.region==="加拿大站"),uk=stores.find(s=>s.id==="SIM-ADMIN-03"&&s.region==="英国站");
  const batches=readDemoCollectionBatches(org,member);
  const amazon=batches.find(b=>b.id==="SIM-AMAZON-US-5-20261124"&&b.demo);
  const selected=batches.find(b=>b.id==="SIM-SHUOMI-APPAREL-20261128"&&b.demo);
  const pod=batches.find(b=>b.id==="SIM-SDS-POD-TWO-20261126"&&b.demo);
  const archivedBatches=read<string[]>("shuomi:my-data-archived-v1:"+scope,[]);
  const usableBatch=(b:typeof amazon)=>Boolean(b?.products.length&&!archivedBatches.includes(b.id));
  // Only register the already published, hash-identified print assets. Do not
  // reset any existing approval, image version or SKU binding.
  if(us&&usableBatch(pod)){
   const existing=readPodPrintLineage(org,member);
   for(const print of showcasePODReviewPrints)if(!existing.prints.some(p=>p.printId===print.printId&&p.version===print.version))registerPodPrint(org,member,print);
  }
  // Create two isolated demonstration listing rows using the same original
  // Amazon batch, checked-in gallery assets and the actual listing ledger.
  // Existing listing records (including previously approved/submitted ones)
  // are never overwritten. No third-party API or paid operation is invoked.
  if(observedTasks===undefined){
   const planned=planSourceBackedProjectListings(org,member,readShowcaseUploadTasks(org,member),iso);
   if(planned.length)ensureProjectListingTemplate(org,member,iso);
   for(const task of planned)if(!addShowcaseUploadTask(task))throw Error("无法保存独立演示刊登记录 "+task.id);
  }
  const sources=readBusinessSourceRecords(org,member,observedTasks);
  const source=(kind:BusinessSourceRecord["kind"],store:DemoStoreBinding|undefined,predicate:(r:BusinessSourceRecord)=>boolean=()=>true)=>store?sources.find(r=>r.kind===kind&&r.storeId===store.id&&predicate(r)&&resolveProjectOperation({sourceKind:r.kind,sourceId:r.id,sourceStoreId:r.storeId},sources).mode==="business"):undefined;
  const listing=source("listing",us,r=>r.id===listingId("US-REVIEW")&&r.listingStage==="review");
  const missing=source("listing",ca,r=>r.id===listingId("CA-MISSING")&&r.listingStage==="missing");
  const stock=source("inventory",uk,r=>r.sku==="UK-CLOG-NAVY"&&r.state==="errors");
  const print=source("podPrint",us,r=>r.state==="pending"&&Boolean(r.printId));
  const runningOrder=source("order",us,r=>r.state==="running"&&r.orderStage===3&&Boolean(r.orderTrackingNumber));
  const finishedOrder=source("order",us,r=>r.state==="completed");
  const analysis=source("analysis",ca);
  const pendingOrder=source("order",us,r=>r.state==="pending"&&r.orderStage===0&&r.id!==runningOrder?.id);
  type RefKey="selection"|"listing"|"pod"|"fulfillment";
  const resource=(key:RefKey,name:string,rules:string,skillName:string,steps:string)=>{
   const k:KnowledgeItem={id:"wb13-knowledge-"+key,name,origin:"我的",group:"",updated:now,version:1,description:"【适用范围】"+name+"\n【知识正文】"+rules+"\n【来源与边界】硕米当前演示业务记录；非 SHEIN 官方规则或真实平台数据。"};
   const s:PersonalPreviewSkill={id:"wb13-skill-"+key,name:skillName,demo:true,updated:now,version:1,description:"【技能目标】"+name+"\n【输入参数与资源】当前店铺、已登记业务记录或采集批次。\n【执行步骤】"+steps+"\n【输出结构】原始记录ID、处理结果、待核对事项。\n【验收规则】仅以业务原始记录及保存结果为依据，不制造平台回执。"};
   if(!knowledge.some(x=>x.id===k.id)){knowledge.push(k);skills.push(s)}
   return {links:[{kind:"knowledge",id:k.id,label:k.name,status:"演示可引用",version:"V1",path:"/workbench/ai/knowledge/mine"},{kind:"skill",id:s.id!,label:s.name,status:"演示可引用",version:"V1",path:"/workbench/agents/skills/mine"}] as ProjectResourceLink[],snapshots:[{kind:"knowledge",id:k.id,name:k.name,description:k.description,version:1},{kind:"skill",id:s.id!,name:s.name,description:s.description,version:1}] as ProjectResourceSnapshot[]};
  };
  const selectionRes=()=>resource("selection","美国站候选商品选品标准","核查商品ID、价格币种、SKU、图片、原始链接、供货条件；无销量和需求证据不得推断畅销。","候选商品资料比较","读取实际采集批次；列出商品、报价和资料缺失；按同一口径对比；确认候选清单。");
  const listingRes=()=>resource("listing","商品资料与刊登审核规范","补全真实字段，核对商品图、SKU、分类及原始来源；审核通过和平台接收是两个不同事件。","商品刊登资料检查","读取原始刊登记录；确认必填字段；人工审核；保存模拟提交结果。");
  const podRes=()=>resource("pod","POD 印花及 SKU 审核规范","先核实印花文件及版本；审核后才可绑定对应 SKU；印花审核不等同于商品图生成或上架。","POD 印花与SKU核查","读取现有批次与印花版本；核对审核结论；记录实际关联SKU与剩余上新条件。");
  const fulfillmentRes=()=>resource("fulfillment","订单履约与库存复核规范","按店铺、原订单ID、商品ID、SKU及物流状态核查；保存发货不是签收，库存修复以原SKU保存结果为准。","订单与库存来源核验","定位原始记录；读取当前状态；保存操作证据；重新读取并输出复核结果。");
  type TaskPlan={name:string;detail:string;state:ShowcaseTask["state"];source?:BusinessSourceRecord;milestone?:BusinessMilestone;evidence?:string;scenario?:ShowcaseTask["demoScenario"];sourceRecordId?:string};
  const addProject=(key:string,name:string,goal:string,category:string,store:DemoStoreBinding,plans:TaskPlan[],res:ReturnType<typeof resource>,opts:{started?:boolean;lifecycle?:PreviewProject["lifecycle"];archived?:boolean;batch?:typeof amazon;report?:{title:string;summary:string}}={})=>{
   const id=projectId(key),started=opts.started!==false,lifecycle=opts.lifecycle??"active";
   const links:ProjectResourceLink[]=[{kind:"store",id:store.id,label:store.name+" · "+store.region,status:"演示可引用",path:"/workbench/stores?storeId="+encodeURIComponent(store.id)},...res.links];
   if(opts.batch)links.push({kind:"batch",id:opts.batch.id,label:opts.batch.name,status:"演示可引用",version:"V1",path:"/workbench/data/mine"});
   const refs=links.filter(l=>l.kind!=="store").map(l=>({id:l.id,kind:l.kind}));
   const own=plans.map((plan,index):ShowcaseTask=>{
    const taskId="wb13-task-"+key+"-"+(index+1),src=plan.source;
    if(src&&resolveProjectOperation({sourceKind:src.kind,sourceId:src.id,sourceStoreId:src.storeId},sources).mode!=="business")throw Error("不可操作的来源："+src.id);
    if(plan.state==="completed"&&!plan.evidence)throw Error("已完成任务缺少依据："+taskId);
    const result=plan.evidence??(src&&started&&index===plans.findIndex(p=>p.state!=="completed")?src.summary:undefined);
    const step={id:taskId+":step:1",title:plan.name,detail:plan.detail,state:plan.state,sourceRequired:Boolean(src),sourceKind:src?.kind,sourceId:src?.id,sourceStoreId:src?.storeId,resourceVersionIds:res.snapshots.map(x=>({kind:x.kind,id:x.id,version:x.version})),startedAt:started&&(plan.state==="completed"||index===plans.findIndex(p=>p.state!=="completed"))?iso:undefined,completedAt:plan.state==="completed"?iso:undefined,result,logs:plan.evidence?[{at:iso,event:"从现有演示数据读取并记录核验结果",sourceRecordId:plan.sourceRecordId??src?.id}]:[]};
    return {id:taskId,projectId:id,sequence:index+1,name:plan.name,description:plan.detail,scope:store.name+" · "+store.region,storeIds:[store.id],resourceIds:refs.map(r=>r.id),resourceRefs:refs,resourceSnapshots:res.snapshots,createdAt:iso,startedAt:step.startedAt,state:plan.state,progress:plan.state==="completed"?100:plan.state==="running"?src?.progress??0:0,time:plan.state==="completed"?"已记录核验结果":"等待业务处理",sourceKind:src?.kind,sourceId:src?.id,sourceStoreId:src?.storeId,sourceMilestone:plan.milestone,executionSteps:[step],demoScenario:plan.scenario,result,history:plan.evidence?[{time:iso,event:"记录原始业务依据："+(plan.sourceRecordId??src?.id??"项目输入快照")}]:[]};
   });
   tasks.push(...own);
   const done=own.filter(t=>t.state==="completed").length;
   const current=own.find(t=>t.state!=="completed");
   const finalReport=opts.report&&done===own.length?{id:"wb13-report-"+key,title:opts.report.title,type:"项目报告",createdAt:now,updated:now,version:1,favorite:false,group:"",summary:opts.report.summary,projectId:id,source:"demo" as const,projectReportRole:"final" as const}:undefined;
   if(finalReport)reports.push(finalReport);
   const status=opts.archived?"已归档":done===own.length?"已完成":current?.state==="running"?"进行中":"待确认";
   projects.push({id,name,goal,scope:store.name+" · "+store.region,category,milestone:current?.name??"全部任务完成",progress:Math.round(done/own.length*100),status,lifecycle,started,startedAt:started?now:undefined,updated:now,visited:now,lifecycleChangedAt:lifecycle!=="active"?now:undefined,lifecycleReason:lifecycle==="paused"?"暂停后续审核，等待恢复项目":lifecycle==="stopped"?"资料核对尚未结束，主动停止该轮次":undefined,archivedAt:opts.archived?now:undefined,previousStatus:opts.archived?"已完成":undefined,resources:links.map(l=>l.label),links,reports:finalReport?[finalReport.id]:[],stages:plans.map((p)=>({title:p.name,detail:p.detail,state:p.state==="completed"?"已完成":p.state==="running"?"进行中":p.state==="errors"?"异常":"待开始",resourceIds:links.map(l=>l.id)}))});
  };
  const skip=(name:string,reason:string)=>diagnostics.push(name+"："+reason);
  const batchEvidence=(b:NonNullable<typeof amazon>)=>"批次 "+b.id+"，"+b.products.length+" 款商品。"+b.products.map(p=>p.name+"（"+p.sku+"）").join("；");
  if(us&&selected&&usableBatch(selected))addProject("selection","美国站新品开发与选品项目","依据现有货盘样品核对供货条件，形成候选清单及选品报告","商品开发",us,[
   {name:"整理候选商品资料",detail:"读取原始服装采集批次的SKU、报价、起订量及可配送国家。",state:"pending",scenario:"source-backed-selection"},
   {name:"对比候选商品与上新条件",detail:"依据批次实际字段对比候选商品，不生成无依据的销量预测。",state:"pending",scenario:"source-backed-selection"},
   {name:"整理选品结论及报告",detail:"整理可复验的选品资料和待核实条件。",state:"pending",scenario:"source-backed-selection"}
  ],selectionRes(),{started:false,batch:selected});else skip("新品开发与选品","可用美国站店铺或服装批次不存在");
  if(us&&runningOrder){
   const plans:TaskPlan[]=[{name:"核对当前履约订单",detail:"读取原订单号及当前物流字段。",state:"completed",evidence:runningOrder.summary,sourceRecordId:runningOrder.id},{name:"跟踪物流并确认模拟签收",detail:"到原订单详情核对运单；仅在明确模拟签收后完成。",state:"running",source:runningOrder,milestone:"order-delivered"}];
   if(pendingOrder)plans.push({name:"处理下一笔待履约订单",detail:"到该笔原订单处理采购或发货，跟踪真实演示记录。",state:"pending",source:pendingOrder,milestone:"order-shipped"});
   addProject("fulfillment","SHEIN 美国站订单履约项目","跟踪实际演示订单物流及待履约订单，不将发货当作签收", "订单履约",us,plans,fulfillmentRes());
  }else skip("订单履约","没有可用且有运单号的在途美国站演示订单");
  if(us&&amazon&&listing&&usableBatch(amazon))addProject("listing","SHEIN 美国站商品刊登项目","完成已有商品资料优化审核及内部模拟提交","商品优化",us,[
   {name:"核对原始商品及优化资料",detail:"读取现有采集批次及对应刊登记录。",state:"completed",evidence:batchEvidence(amazon)+"；刊登记录 "+listing.id+"；已有演示优化资料待人工审核。",sourceRecordId:listing.id},
   {name:"审核商品资料",detail:"跳转到对应商品的待审核详情，核对并保存审核结论。",state:"pending",source:listing,milestone:"listing-reviewed"},
   {name:"提交商品刊登（模拟）",detail:"审核通过后，打开同一刊登记录，明确确认内部模拟提交。",state:"pending",source:listing,milestone:"listing-submitted"}
  ],listingRes(),{batch:amazon});else skip("商品刊登","独立待审核刊登记录或原始批次不存在");
  if(uk&&stock)addProject("inventory","英国站商品库存异常处理项目","修复英国站指定SKU的低库存异常，并核对保存结果","库存管理",uk,[
   {name:"定位库存异常",detail:"读取原商品库存快照，确认异常SKU。",state:"completed",evidence:stock.summary,sourceRecordId:stock.id},
   {name:"调整异常SKU库存",detail:"进入店铺商品编辑对应SKU，保存大于3的有效库存。",state:"errors",source:stock,milestone:"inventory-restored"},
   {name:"复核库存保存结果",detail:"从同一原业务记录确认库存修复，不允许跳过前置处理。",state:"pending",source:stock,milestone:"inventory-restored"}
  ],fulfillmentRes());else skip("库存异常","英国站原SKU没有未处理的库存异常");
  if(us&&pod&&print&&usableBatch(pod))addProject("pod","POD 新品开发项目","核对现存服装批次和印花审核版本，再检查SKU与上新准备","POD 商品",us,[
   {name:"核对POD服装批次与SKU",detail:"读取原始商品及变体数据。",state:"completed",evidence:batchEvidence(pod),sourceRecordId:pod.id},
   {name:"审核指定印花及关联SKU",detail:"恢复后进入POD素材管理工具的具体印花及版本，审核实际关联产品。",state:"pending",source:print,milestone:"pod-approved"},
   {name:"整理SKU图片及上新准备清单",detail:"根据原始批次核对实际存在的图片、颜色、尺码与缺失项；不宣称已生成商品图或已刊登。",state:"pending",scenario:"source-backed-selection"}
  ],podRes(),{lifecycle:"paused",batch:pod});else skip("POD 新品开发","未找到可审核印花或POD批次");
  if(ca&&amazon&&missing&&usableBatch(amazon))addProject("stopped","加拿大站商品资料完善项目","核对待补全的商品记录并保留停止前的处理结果","商品优化",ca,[
   {name:"识别商品资料缺失",detail:"读取具体刊登记录及原始商品资料。",state:"completed",evidence:missing.summary,sourceRecordId:missing.id},
   {name:"补齐缺失商品资料",detail:"仅在原刊登待补全页面填写经过核实的资料。",state:"revision",source:missing,milestone:"listing-filled"},
   {name:"复核商品审核结论",detail:"补齐资料后进入同一商品的待审核流程。",state:"pending",source:missing,milestone:"listing-reviewed"}
  ],listingRes(),{lifecycle:"stopped",batch:amazon});else skip("商品资料完善","加拿大站缺少独立待补全刊登记录");
  if(us&&finishedOrder)addProject("finished","美国站已履约订单复盘项目","核对实际已完成演示订单并整理履约复盘报告","订单履约",us,[
   {name:"核对已履约订单",detail:"读取原订单及履约阶段。",state:"completed",source:finishedOrder,evidence:finishedOrder.summary},
   {name:"整理履约记录及统计",detail:"核验单笔订单的完成状态和物流字段。",state:"completed",evidence:finishedOrder.name+"；"+finishedOrder.summary,sourceRecordId:finishedOrder.id},
   {name:"形成履约复盘报告",detail:"保存实际读取的订单数据及核验边界。",state:"completed",evidence:"已核验 1 笔本地演示已完成订单；订单ID："+finishedOrder.id,sourceRecordId:finishedOrder.id}
  ],fulfillmentRes(),{report:{title:"美国站已履约订单复盘报告",summary:"【研究范围与口径】当前账号已完成的单笔演示订单。\n【数据来源】"+finishedOrder.id+"；"+finishedOrder.name+"\n【分析结果】"+finishedOrder.summary+"\n【结论】本地记录为已完成；未获取真实第三方签收回执。"}});else skip("已履约订单复盘","未找到美国站已完成订单");
  if(ca&&analysis)addProject("archived","店铺经营分析历史项目","保留一次可追溯的经营数据读取及内部报告快照","店铺经营",ca,[
   {name:"整理店铺经营数据",detail:"读取运营驾驶舱已有演示经营指标。",state:"completed",evidence:analysis.summary,sourceRecordId:analysis.id},
   {name:"核对分析口径与边界",detail:"核实近7日曝光点击、订单、GMV与风险字段；不推断未提供的利润。",state:"completed",evidence:analysis.summary+" 数据核验仅为内部演示。",sourceRecordId:analysis.id},
   {name:"保存并归档分析报告",detail:"保留本次读取的原始业务快照及报告。",state:"completed",evidence:"已保存当前读取的经营分析快照："+analysis.id,sourceRecordId:analysis.id}
  ],fulfillmentRes(),{archived:true,report:{title:"加拿大站经营数据核验归档报告",summary:"【研究范围】当前演示店铺近7日数据。\n【数据来源】"+analysis.id+"\n【分析结果】"+analysis.summary+"\n【局限】仅模拟统计，不能证明真实经营表现或平台授权。"}});else skip("经营分析归档","不存在可用的经营指标来源");
  // Commit only the explicitly scoped workbench collections. Do not reset any
  // pre-existing user entries, and restore the previous collection values if
  // a browser storage write fails.
  const oldKnowledge=read(keys.knowledge,{groups:[] as string[],items:[] as KnowledgeItem[]});
  const oldReports=read(keys.reports,{groups:[] as string[],reports:[] as PreviewReport[]});
  sessionStorage.setItem(keys.knowledge,JSON.stringify({...oldKnowledge,items:merge(oldKnowledge.items,knowledge)}));
  sessionStorage.setItem(keys.skills,JSON.stringify(merge(read<PersonalPreviewSkill[]>(keys.skills,[]),skills)));
  sessionStorage.setItem(keys.reports,JSON.stringify({...oldReports,reports:merge(oldReports.reports,reports)}));
  const catalog=readChatResourceCatalog(org,member,[],observedTasks);
  const checked=projects.map(p=>p.started?p:{...p,...evaluationRevision(p,projectEvaluationIssues(p,tasks.filter(t=>t.projectId===p.id),catalog,stores,sources),"automatic",iso)});
  sessionStorage.setItem(keys.tasks,JSON.stringify(merge(read<ShowcaseTask[]>(keys.tasks,[]),tasks)));
  sessionStorage.setItem(keys.projects,JSON.stringify(merge(read<PreviewProject[]>(keys.projects,[]),checked)));
  sessionStorage.setItem(projectDemoV13Diagnostics,JSON.stringify({created:projects.map(p=>p.id),skipped:diagnostics,at:iso}));
  sessionStorage.setItem(projectDemoV13Key,"done");
  return true;
 }catch(error){
  for(const [key,value] of Object.entries(backup)){try{if(value===null)sessionStorage.removeItem(key);else sessionStorage.setItem(key,value)}catch{}}
  sessionStorage.removeItem(projectDemoV13Key);
  sessionStorage.setItem(projectDemoV13Diagnostics,JSON.stringify({error:String(error),at:iso}));
  throw error;
 }
}
