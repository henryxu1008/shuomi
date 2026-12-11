"use client";

import {readShowcaseUploadTasks,showcaseUploadTasksEvent,type ShowcaseUploadTask} from "./listing/showcase-upload-tasks";
import {readDemoOrders} from "./stores/showcase-order-demo";
import {readDemoStoreBindings} from "./store-binding-demo";
import {readStoreProductSnapshot,buildAdminStoreSyncDemo} from "./stores/store-product-snapshot-demo";
import {readPodPrintLineage} from "./pod-print-lineage";
import {isShowcasePODScope} from "./pod-showcase-print-demo";
import type {DemoGoal} from "./showcase-goal-form";
import {demoTraffic,summarizeTraffic,localDay,orderCnyCents,formatDemoGmv} from "./cockpit/showcase-traffic-metrics";
import {deriveLiveRisks} from "./cockpit/showcase-live-risks";
import {isProjectStepComplete,isFiniteExecutionTask,orderedProjectTasks,type ProjectBusinessEvidence} from "./project-step-order";
import type {DemoProjectTask} from "./showcase-project-data";

export type BusinessMilestone="listing-filled"|"listing-reviewed"|"listing-submitted"|"order-shipped"|"order-delivered"|"inventory-restored"|"pod-approved";
export type BusinessSourceKind="listing"|"order"|"goal"|"analysis"|"inventory"|"store"|"podPrint";
export type BusinessSourceRecord={
 kind:BusinessSourceKind;id:string;storeId:string;name:string;subtitle:string;
 path:string;state:DemoProjectTask["state"];progress:number;summary:string;platformProductId?:string;sku?:string;printId?:string;printVersion?:number;listingStage?:"missing"|"review"|"submit"|"overview";listingStatus?:string;orderStage?:number;orderTrackingNumber?:string;inventoryStock?:number;sourceVersion?:string;
};
export const businessSourceEvents=[showcaseUploadTasksEvent,"shuomi:demo-orders-updated","shuomi:store-product-snapshot-updated","shuomi:cockpit-goals-updated","storage","focus"] as const;
const goalKey=(org:string,member:string)=>"shuomi:cockpit-demo-goals-v2:"+org+":"+member;
function scopedStores(org:string,member:string){
 // Members see their own stores; the admin can see organization-wide records.
 return readDemoStoreBindings(org).filter(store=>(member==="admin"||store.ownerMemberId===member)&&!store.archived&&Boolean(store.platformStoreId));
}
export function readBusinessSourceRecords(org:string,member:string,observedTasks?:readonly ShowcaseUploadTask[]):BusinessSourceRecord[]{
 const scopedTasks=observedTasks?.filter(task=>task.organizationId===org&&task.memberId===member);
 if(typeof window==="undefined")return [];
 const stores=scopedStores(org,member);
 const allowed=new Set(stores.map(s=>s.id));
 const storeRecords:BusinessSourceRecord[]=stores.map((store):BusinessSourceRecord=>({
  kind:"store",id:"store:"+store.id,storeId:store.id,name:store.name+" · 绑定身份核验",
  subtitle:"SHEIN · "+store.region,path:"/workbench/stores?storeId="+encodeURIComponent(store.id),
  state:"completed",progress:100,
  summary:"当前演示店铺绑定记录已读取：店铺 "+store.id+"；平台ID "+store.platformStoreId+"；站点 "+store.region+"。仅验证本地绑定数据存在，不代表第三方实时授权或数据同步成功。"
 }));
 const printRows:BusinessSourceRecord[]=isShowcasePODScope(org,member)?(()=>{
  const lineage=readPodPrintLineage(org,member);
  return lineage.prints.filter(print=>print.printId&&Number.isSafeInteger(print.version)&&print.version>0&&/^[a-f0-9]{64}$/.test(print.sha256)).map(print=>{
   const review=lineage.reviews.find(row=>row.printId===print.printId&&row.version===print.version);
   const state:DemoProjectTask["state"]=review?.status==="审核通过"?"completed":review?.status==="退回重做"||review?.status==="驳回"?"revision":"pending";
   return {kind:"podPrint" as const,id:"pod-print:"+print.printId+":V"+print.version,storeId:stores.find(s=>s.region==="美国站")?.id??"",
    printId:print.printId,printVersion:print.version,name:print.name,subtitle:"POD 印花 · V"+print.version,
    path:"/workbench/tools/mine?tool=pod&tab=review&printId="+encodeURIComponent(print.printId)+"&version="+print.version,
    state,progress:state==="completed"?100:state==="revision"?25:0,
    summary:"印花 "+print.printId+" V"+print.version+"；文件SHA256："+print.sha256+"；原审核记录："+(review?review.reviewId+" · "+review.status:"尚无审核记录")+"。未审核通过不能视为产品图审核通过。"};
  });
 })():[];
 const inventory=stores.flatMap(store=>{
  if(!store.platformStoreId)return [];
  const snapshot=scopedTasks===undefined?readStoreProductSnapshot(org,store.id,store.platformStoreId)??buildAdminStoreSyncDemo(org,store.id,store.platformStoreId):buildAdminStoreSyncDemo(org,store.id,store.platformStoreId,scopedTasks);
  if(!snapshot?.simulated)return [];
  return snapshot.rows.filter(row=>Number.isSafeInteger(row.stock)&&(row.stock??0)<=3||Boolean(row.demoEditedAt)).map(row=>{
   const stock=row.stock??0;
   const resolved=Boolean(row.demoEditedAt)&&stock>3;
   const id="stock:"+store.id+":"+row.platformProductId+":"+row.sku;
   return {kind:"inventory" as const,id,storeId:store.id,name:row.name+" · "+row.sku,subtitle:store.name+" · 库存 "+stock,
    path:"/workbench/store-products",platformProductId:row.platformProductId,sku:row.sku,inventoryStock:stock,
    state:resolved?"completed" as const:"errors" as const,progress:resolved?100:25,
    summary:resolved?"演示库存异常已在店铺商品中调整；SKU "+row.sku+" 的模拟库存为 "+stock+"，不代表 SHEIN 平台库存已更新。":
     "SKU "+row.sku+" 模拟库存为 "+stock+"，需进入原店铺商品模块检查并修改。尚无真实平台回执。"};
  });
 });
 const listings=(scopedTasks??readShowcaseUploadTasks(org,member)).filter(t=>allowed.has(t.storeId)).map(task=>{
  const receipt=task.demoSubmission;
  const reviewedSubmission=task.status==="模拟已提交"&&receipt?.result==="模拟提交成功"&&receipt.externalReceiptId===null&&
   receipt.storeId===task.storeId&&Boolean(receipt.submittedAt?.trim()&&receipt.reviewedAt?.trim());
  const state:DemoProjectTask["state"]=reviewedSubmission?"completed":task.status==="待补全"?"revision":task.status==="待执行智能体"?"running":"pending";
  const progress=state==="completed"?100:state==="revision"?20:state==="running"?40:task.status==="待平台提交"?85:70;
  return {kind:"listing" as const,id:task.id,storeId:task.storeId,sourceVersion:(reviewedSubmission?receipt?.submittedAt:undefined)??task.textEdits?.updatedAt??task.createdAt,name:task.batchName+" · "+task.storeName,
   subtitle:task.status+" · "+task.productCount+" 款商品",listingStatus:task.status,listingStage:task.status==="待补全"?"missing" as const:task.status==="待审核"?"review" as const:task.status==="待平台提交"&&task.id.startsWith("WB13-LIST-")?"submit" as const:"overview" as const,path:(task.status==="待补全"?"/workbench/listing/missing":task.status==="待审核"||(task.status==="待平台提交"&&task.id.startsWith("WB13-LIST-"))?"/workbench/listing/review":"/workbench/listing")+"?taskId="+encodeURIComponent(task.id),
   state,progress,summary:"商品刊登记录状态："+task.status+"。"+(reviewedSubmission?"仅为演示提交，非外部平台正式成功。":"尚无可核对的提交结果，审核和提交仍在原刊登管理模块处理。")};
 });
 const allOrders=readDemoOrders(org,stores,scopedTasks).filter(o=>allowed.has(o.storeId));
 const orders=allOrders.map(order=>{
  const state:DemoProjectTask["state"]=order.stage>=4?"completed":order.stage===0||order.stage===2||order.stage===3&&!order.trackingNumber?"pending":"running";
  const progress=order.stage>=4?100:Math.max(0,Math.min(90,order.stage*22));
  return {kind:"order" as const,id:order.id,storeId:order.storeId,name:order.id+" · "+order.name,
   subtitle:["待处理","待采购 / 收货","待装箱 / 发货","物流运输中","已完成"][order.stage]||"履约待核对",
   path:"/workbench/store-orders?orderId="+encodeURIComponent(order.id)+"&storeId="+encodeURIComponent(order.storeId),
   state,progress,orderStage:order.stage,orderTrackingNumber:order.trackingNumber,summary:"订单履约阶段："+(["待处理","待采购 / 收货","待装箱 / 发货","物流运输中","已完成"][order.stage]||"待核对")+
   (order.trackingNumber?"；运单号已记录":"；暂无运单记录")+"。此处为店铺订单演示数据，未执行真实物流交接。"};
 });
 let goals:DemoGoal[]=[];
 try{const parsed:unknown=JSON.parse(sessionStorage.getItem(goalKey(org,member))||"[]");if(Array.isArray(parsed))goals=parsed.filter((g):g is DemoGoal=>Boolean(g&&typeof g==="object"&&typeof g.name==="string"&&Array.isArray(g.storeIds)&&g.storeIds.every((id:unknown)=>typeof id==="string")))}catch{}
 const goalRows=goals.filter(g=>!g.deleted&&g.storeIds.length>0&&g.storeIds.every(id=>allowed.has(id))).map(goal=>{
  const now=new Date();
  const day=new Date(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()));
  if(goal.period==="每周")day.setUTCDate(day.getUTCDate()-((day.getUTCDay()+6)%7));
  else day.setUTCDate(1);
  const from=day.toISOString().slice(0,10);
  const matching=allOrders.filter(o=>goal.storeIds.includes(o.storeId)&&o.created.slice(0,10)>=from&&o.created.slice(0,10)<=now.toISOString().slice(0,10));
  let ratio:number|null=null;
  if(goal.metric==="订单量"&&matching.length>0&&Number(goal.value)>0)ratio=matching.length/Number(goal.value);
  if(goal.metric==="销售额"&&matching.length>0&&goal.currencyTargets){
   const entries=Object.entries(goal.currencyTargets);
   if(entries.length===1){const [currency,target]=entries[0];const symbol:Record<string,string>={USD:"US$",CAD:"CA$",GBP:"£",EUR:"€",CNY:"¥"};const unit=symbol[currency];const amount=matching.map(o=>o.amount).filter(x=>unit&&x.startsWith(unit)).map(x=>Number(x.slice(unit.length).replace(/,/g,"")));if(unit&&amount.length===matching.length&&Number(target)>0)ratio=amount.reduce((a,b)=>a+b,0)/Number(target);}
  }
  const pct=ratio===null?0:Math.max(0,Math.min(100,Math.round(ratio*100)));
  const name=goal.name;
  return {kind:"goal" as const,id:goal.id||"goal:"+encodeURIComponent(goal.name)+":"+goal.storeIds.join(",")+":"+goal.period,storeId:goal.storeIds[0],name,subtitle:goal.metric+" · "+goal.period+" · "+goal.store,
   path:"/workbench/overview/goals?goalId="+encodeURIComponent(goal.id||"legacy:"+goal.name+":"+goal.storeIds.join(",")),state:!(goal.active??Boolean(goal.demoScenario))?"pending" as const:"running" as const,progress:pct,
   summary:ratio===null?"经营目标已引用，但当前数据不足以可靠计算完成比例；请到运营驾驶舱核对。":
   "经营目标当前演示完成比例："+Math.round(ratio*100)+"%。达到目标不代表分析任务自动完成，需另行记录复盘结论。"};
 });
 const today=new Date(),from7=new Date(today);
 from7.setDate(from7.getDate()-6);
 const earliest=localDay(from7);
 const traffic=demoTraffic(org,stores.map(store=>({...store,createdAt:store.createdAt||today.toISOString()})),today);
 const risks=deriveLiveRisks(org,member,stores,allOrders,goals,scopedTasks);
 const analytics=stores.map(store=>{
  const activity=summarizeTraffic(traffic.filter(row=>row.storeId===store.id&&row.day>=earliest));
  const recentOrders=allOrders.filter(o=>o.storeId===store.id&&typeof o.created==="string"&&localDay(o.created)>=earliest);
  const amounts=recentOrders.map(o=>orderCnyCents(o.amount));
  const gmv=amounts.every((value):value is number=>value!==null)?formatDemoGmv(amounts.reduce((total,value)=>total+(value??0),0)):"金额待核对";
  const attention=risks.filter(r=>r.storeId===store.id);
  return {kind:"analysis" as const,id:"store-analysis:"+store.id,storeId:store.id,name:store.name+" · 最近7天经营分析",
   subtitle:"运营驾驶舱 · "+store.region,path:"/workbench/overview/alerts?storeId="+encodeURIComponent(store.id),
   state:attention.length?"pending" as const:"running" as const,progress:0,
   summary:"演示经营指标（近7天）：曝光 "+activity.impressions+"、点击 "+activity.clicks+"、订单 "+recentOrders.length+"、GMV "+gmv+"；经营预警 "+attention.length+" 项。数据为模拟展示，不代表实时平台统计；经营分析任务须经人工确认报告或复盘结果后才能完成。"};
 });
 return [...storeRecords,...printRows,...inventory,...listings,...orders,...goalRows,...analytics];
}
export function projectBusinessSourceTask(record:BusinessSourceRecord,projectId:string){
 return {id:"project-source:"+record.kind+":"+record.id+":"+projectId,projectId,name:record.kind==="inventory"?"库存异常 · "+record.name:record.kind==="store"?"店铺绑定核对 · "+record.name:record.kind==="podPrint"?"POD 印花审核 · "+record.name:record.kind==="listing"?"刊登跟踪 · "+record.name:record.kind==="order"?"订单履约 · "+record.name:record.kind==="goal"?"经营目标跟踪 · "+record.name:"经营分析 · "+record.name,
 description:record.summary,scope:record.subtitle,state:record.state,progress:record.progress,time:"来源：原业务记录",
 sourceKind:record.kind,sourceId:record.id,sourceStoreId:record.storeId,businessPath:record.path,
 businessLabel:record.kind==="inventory"?"店铺商品":record.kind==="store"?"店铺中心":record.kind==="podPrint"?"POD 素材管理":record.kind==="listing"?"刊登管理":record.kind==="order"?"店铺订单":"运营驾驶舱"};
}
/** A workflow task owns a specific milestone, not the entire lifecycle of the business row.
 * Process new project tasks sequentially; never re-project historical completed
 * steps or a paused, stopped, archived or not-yet-started project. */
export function projectMilestoneSatisfied(milestone:BusinessMilestone,source:BusinessSourceRecord):boolean{
 switch(milestone){
  case "listing-filled":return source.kind==="listing"&&["待审核","待平台提交","模拟已提交"].includes(source.listingStatus??"");
  case "listing-reviewed":return source.kind==="listing"&&["待平台提交","模拟已提交"].includes(source.listingStatus??"");
  case "listing-submitted":return source.kind==="listing"&&source.listingStatus==="模拟已提交"&&source.state==="completed";
  case "order-shipped":return source.kind==="order"&&(source.orderStage??0)>=3&&Boolean(source.orderTrackingNumber);
  case "order-delivered":return source.kind==="order"&&(source.orderStage??0)>=4;
  case "inventory-restored":return source.kind==="inventory"&&source.state==="completed"&&(source.inventoryStock??0)>3;
  case "pod-approved":return source.kind==="podPrint"&&source.state==="completed";
 }
}
function exactSourceEvidence(task:DemoProjectTask,source:BusinessSourceRecord):ProjectBusinessEvidence|undefined{
 const milestone=task.sourceMilestone;
 if(milestone?!projectMilestoneSatisfied(milestone,source):source.state!=="completed")return;
 const version=source.sourceVersion??
  (source.kind==="podPrint"?String(source.printVersion??""):source.kind==="order"&&source.orderStage!==undefined?"stage:"+source.orderStage+":"+(source.orderTrackingNumber??""):source.kind==="inventory"&&source.inventoryStock!==undefined?"stock:"+source.inventoryStock:source.kind==="store"?"bound:"+source.storeId:"");
 return version.trim()?{kind:source.kind,id:source.id,storeId:source.storeId,version,milestone,demo:true}:undefined;
}
export function withBusinessSourceState<T extends DemoProjectTask>(tasks:T[],org:string,member:string,observedTasks?:readonly ShowcaseUploadTask[]):T[]{
 const records=readBusinessSourceRecords(org,member,observedTasks);
 const projected=new Map<string,T>();
 let projects:{id:string;started?:boolean;status?:string;lifecycle?:string}[]=[];
 try{projects=JSON.parse(sessionStorage.getItem("shuomi-preview-projects-clean-v1:"+encodeURIComponent(org)+":"+encodeURIComponent(member))||"[]");}catch{}
 for(const project of projects){
  const ordered=orderedProjectTasks(tasks.filter(t=>t.projectId===project.id&&isFiniteExecutionTask(t)));
  if(!ordered.some(t=>t.sourceMilestone))continue;
  if(!project.started||project.lifecycle==="paused"||project.lifecycle==="stopped"||project.status==="已归档"){
   for(const t of ordered){
    const source=records.filter(r=>r.kind===t.sourceKind&&r.id===t.sourceId&&r.storeId===t.sourceStoreId);
    projected.set(t.id,{...t,sourceEvidence:t.state==="completed"&&source.length===1?exactSourceEvidence(t,source[0]):undefined});
   }
   continue;
  }
  let blocked=false;
  for(const t of ordered){
   const matches=records.filter(r=>r.kind===t.sourceKind&&r.id===t.sourceId&&r.storeId===t.sourceStoreId);
   const source=matches.length===1?matches[0]:undefined;
   if(blocked||t.state==="completed"||!t.sourceMilestone||t.evaluationRequired||t.evaluationAwaitingConfirmation){
    const next={...t,sourceEvidence:t.state==="completed"&&source?exactSourceEvidence(t,source):undefined};
    projected.set(t.id,next);
    blocked=blocked||!isProjectStepComplete(next,Array.from(projected.values()));
    continue;
   }
   if(!source){projected.set(t.id,{...t,sourceEvidence:undefined,state:"errors",progress:0,result:"原业务记录已失效，需要重新评估",executionSteps:t.executionSteps?.map(step=>step.state==="completed"?step:{...step,state:"errors",result:"原业务记录已失效，需要重新评估"})} as T);blocked=true;continue;}
   const evidence=exactSourceEvidence(t,source);
   const complete=Boolean(evidence)&&(!t.previousOutputTaskId||Array.from(projected.values()).some(previous=>previous.id===t.previousOutputTaskId&&isProjectStepComplete(previous,Array.from(projected.values()))));
   const state=complete?"completed":source.state==="completed"?"pending":source.state;
   const at=new Date().toISOString();
   const steps=t.executionSteps?.map(step=>({...step,state,result:source.summary,completedAt:complete?step.completedAt??at:undefined,logs:complete?[...(step.logs??[]),{at,event:"原业务记录已达到本任务的完成条件",sourceRecordId:source.id}]:step.logs}));
   projected.set(t.id,{...t,sourceEvidence:complete?evidence:undefined,state,progress:complete?100:source.progress,description:source.summary,result:source.summary,executionSteps:steps,history:complete?[...(t.history??[]),{time:at,event:"已读取完成证据："+source.id}]:t.history} as T);
   blocked=!complete;
  }
 }
 return tasks.map(original=>{
  if(projected.has(original.id))return projected.get(original.id)!;
  // Upgrade only the exact seeded UK inventory exercise; never infer a source from arbitrary titles.
  const legacy=org==="SM-ENT-000001"&&member==="admin"&&original.id==="suite-review-task-stopped-1"&&!original.sourceKind;
  const match=legacy?records.find(record=>record.kind==="inventory"&&record.sku==="UK-CLOG-NAVY"&&record.storeId==="SIM-ADMIN-03"):undefined;
  const task=(match?{...original,sourceKind:"inventory" as const,sourceId:match.id,sourceStoreId:match.storeId}:original) as T;
  const projectedSteps=task.executionSteps?.map(step=>{
   if(!step.sourceKind&&!step.sourceId)return step;
   const matches=records.filter(record=>record.kind===step.sourceKind&&record.id===step.sourceId&&(!step.sourceStoreId||record.storeId===step.sourceStoreId));
   if(matches.length!==1)return {...step,state:"errors" as const,result:"业务记录未找到、无权限或存在重复；需核对来源，不能自动完成。"};
   const source=matches[0];
   return {...step,state:source.state,result:source.summary};
  });
  if(!task.sourceKind||!task.sourceId){
   if(!projectedSteps?.some(step=>step.sourceKind||step.sourceId))return task;
   const active=projectedSteps.find(step=>step.state!=="completed");
   const state=active?(active.state==="scheduled"?"pending" as const:active.state):"completed" as const;
   const completed=projectedSteps.filter(step=>step.state==="completed").length;
   return {...task,executionSteps:projectedSteps,state,progress:Math.round(completed/projectedSteps.length*100),
    result:state==="completed"?projectedSteps.map(step=>step.title+"："+(step.result||"已记录完成")).join("\n"):task.result};
  }
  const matches=records.filter(record=>record.kind===task.sourceKind&&record.id===task.sourceId&&(!task.sourceStoreId||task.sourceStoreId===record.storeId));
  const source=matches.length===1?matches[0]:undefined;
  if(!source)return {...task,sourceEvidence:undefined,state:"errors" as const,progress:0,result:"关联业务记录无法读取；可能已删除、无权限或来源已失效。任务历史仍保留。",description:"需要在原业务模块重新选择有效记录。"};
  const executionSteps=projectedSteps;
  return {...task,sourceEvidence:exactSourceEvidence(task,source),state:source.state,progress:source.progress,description:source.summary,result:source.summary,time:"来源：原业务记录",businessPath:source.path,businessLabel:task.businessLabel||source.kind,executionSteps};
 });
}
