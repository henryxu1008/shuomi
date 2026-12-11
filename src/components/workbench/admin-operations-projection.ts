"use client";
import type {ShowcaseUploadTask} from "./listing/showcase-upload-tasks";
import {useEffect,useRef} from "react";
import {readPreviewProjects,summarizeProjectWorkflow} from "./showcase-project-data";
import {readShowcaseTaskCenterTasks} from "./showcase-task-center";
import {readBusinessSourceRecords,businessSourceEvents} from "./project-business-source";
import {resolveProjectOperation} from "./project-operation-router";
import {isPreStartProject,isPreStartTask,evaluationPhase} from "./pre-start-status";
import {inheritedTaskLifecycle} from "./task-project-lifecycle";
import {projectSequentialProgress} from "./project-step-order";
import {readMeter,METER_EVENT,meterKey} from "./showcase-meter-state";
import {readDemoStoreBindings,demoStoreServiceActive,adminStoreDisplay} from "./store-binding-demo";
import {readShowcaseEnabledTools,showcaseToolsChanged,showcaseToolId,tools} from "./showcase-tool-resource-state";
import {readShowcaseEnabledAgents,showcaseAgentStateChanged,showcaseAgentId} from "./showcase-agent-demo-state";
import {readEcologyOrderMonitor,ecologyOrdersChanged} from "./showcase-ecology-services";
export const ADMIN_OPERATIONS_KEY="shuomi:admin-operations-demo-v1:SM-ENT-000001";
type Section="projects"|"tasks"|"listing"|"orders"|"recovery"|"delivery"|"calls"|"shops"|"toolGrants"|"agentGrants"|"serviceOrders";
type Row={id:string;section:Section;name:string;fields:[string,string,string];status:string;description:string;locatable?:boolean;storeSummary?:ReturnType<typeof adminStoreDisplay>};
const CHANNEL="shuomi:admin-operations-locate-v1";
let documentSessionId="";
const recoveryKey="shuomi:admin-operations-recovery-v1:SM-ENT-000001:admin";
const idSafe=(value:string)=>typeof value==="string"&&/^[a-zA-Z0-9:_.%-]{1,200}$/.test(value);
const taskLabels={pending:"待确认",running:"进行中",completed:"已完成",errors:"异常",scheduled:"定时计划",revision:"待处理"} as const;
const progress=(n:unknown)=>typeof n==="number"&&Number.isFinite(n)?Math.max(0,Math.min(100,Math.round(n)))+"%":"未记录";
export function readAdminOperationsProjection(org:string,member:string,observedTasks?:readonly ShowcaseUploadTask[]){
 if(org!=="SM-ENT-000001"||member!=="admin")return null;
 const meter=readMeter(org);
 const projects=readPreviewProjects(org,member),tasks=readShowcaseTaskCenterTasks(org,member,observedTasks),sources=readBusinessSourceRecords(org,member,observedTasks),rows:Row[]=[],seen=new Set<string>();
 const add=(section:Section,id:string,name:string,fields:Row["fields"],status:string,description:string)=>{
  if(!idSafe(id)||seen.has(section+":"+id))return;seen.add(section+":"+id);
  rows.push({id:section+":"+id,section,name,fields,status,description});
 };
 for(const p of projects){
  if(!idSafe(p.id))continue;
  const own=tasks.filter(t=>t.projectId===p.id&&!t.archivedAt),summary=summarizeProjectWorkflow(p,own);
  const status=p.status==="已归档"?"已归档":p.lifecycle==="paused"?"已暂停":p.lifecycle==="stopped"?"已停止":isPreStartProject(p)?"待启动":p.evaluationRequired||p.evaluationAwaitingConfirmation?"待确认":summary.status;
  add("projects",p.id,"项目 "+p.id,["指定演示企业",summary.completed+"/"+summary.total+" 项"+(isPreStartProject(p)?" · "+evaluationPhase(p):""),progress(summary.progress)],status,"来源：项目中心当前会话。原会话定位：/workbench/ai/projects?preview=1&projectId="+encodeURIComponent(p.id)+"；仅监控，不更改执行结果。");
 }
 for(const t of tasks){
  if(!idSafe(t.id))continue;
  const parent=projects.find(p=>p.id===t.projectId),life=inheritedTaskLifecycle(t,parent);
  const preStart=isPreStartTask(t,parent?.started),blocked=parent?projectSequentialProgress(tasks.filter(row=>row.projectId===parent.id)).blockedIds.has(t.id):false;
  const status=t.archivedAt?"已归档":t.state==="completed"?"已完成":life==="paused"?"已暂停":life==="stopped"?"已停止":preStart?"待启动":blocked?"未开始":t.evaluationRequired||t.evaluationAwaitingConfirmation?"待确认":taskLabels[t.state];
  const path="/workbench/ai/tasks?preview=1&taskId="+encodeURIComponent(t.id),operation=resolveProjectOperation(t,sources);
  const origin=t.sourceKind?operation.mode==="business"?"来源已定位":"来源待核对":"任务内处理";
  add("tasks",t.id,"任务 "+t.id,[idSafe(t.projectId??"")?t.projectId!:"无关联项目",origin+(preStart?" · "+evaluationPhase(t):""),progress(t.progress)],status,"原会话定位："+path+"；"+(t.sourceKind?"须通过原任务及现有业务路由核对记录。":"由原任务中心处理。"));
  if(!t.archivedAt&&status!=="已暂停"&&status!=="已停止"&&status!=="已完成"&&(status==="异常"||t.evaluationRequired&&evaluationPhase(t)==="需要处理"||operation.mode==="blocked")){
   add("recovery","task:"+t.id,"任务异常 "+t.id,["执行或来源核对","任务中心","原会话处理"],"需处理","原会话定位："+path+"；不自动覆盖状态或重跑业务。");
  }
 }
 for(const source of sources){
  if(!idSafe(source.id))continue;
  if(source.kind==="listing")add("listing",source.id,"刊登 "+source.id,["SHEIN",source.listingStatus??taskLabels[source.state],progress(source.progress)],taskLabels[source.state],"来源：原刊登管理；仅演示。记录编号："+source.id);
  if(source.kind==="order")add("orders",source.id,"订单 "+source.id,["店铺订单",["待处理","待采购 / 收货","待装箱 / 发货","物流运输中","已完成"][source.orderStage??-1]??"待核对",progress(source.progress)],taskLabels[source.state],"来源：原订单履约演示记录；不包含买家资料、运单或地址。记录编号："+source.id);
  if(source.kind==="inventory"&&source.state==="errors")add("recovery",source.id,"库存预警 "+source.id,["库存异常","店铺商品","原会话处理"],"需处理","来源：原演示库存记录；请在原会话店铺商品核对，未执行真实库存变更。");
 }
 for(const event of meter.events){
  if(!idSafe(event.id))continue;
  if(event.kind==="data"&&event.delta<0)add("delivery",event.id,"交付 "+event.id,["演示数据","已交付 "+(-event.delta)+" 条",meter.copies[event.id]!==undefined?"本地副本保留":"副本未保留"],"模拟交付成功","来源：已存在的数据交付计量回执；无第三方实时交付证明。");
  if(event.kind==="ai"&&event.delta<0)add("calls",event.id,"调用 "+event.id,["模拟 AI 调用","积分",String(-event.delta)],"模拟调用成功","来源：原计量回执；按演示估算扣减，不代表真实模型调用或供应商费用。");
 }
 for(const store of readDemoStoreBindings(org)){
  if(!idSafe(store.id)||store.archived)continue;
  const status=store.connectionIssue?"连接异常":!store.platformStoreId?"待核验":demoStoreServiceActive(store)?"服务有效":"未开通或已到期";
  add("shops",store.id,"店铺 "+store.id,["SHEIN","已绑定",status],status,"来源：当前演示会话店铺绑定；不共享账号、密码、代理配置或授权凭证。");
  const row=rows.find(r=>r.id==="shops:"+store.id);if(row)row.storeSummary=adminStoreDisplay(store);
  if(store.connectionIssue||!store.platformStoreId)add("recovery","store:"+store.id,"店铺异常 "+store.id,["连接或绑定核验","店铺中心","原会话处理"],"需处理","当前演示绑定记录存在连接或身份问题；在原店铺中心核对。");
 }
 for(const source of sources){
  if(source.kind==="podPrint"&&source.state==="revision"&&idSafe(source.id))add("recovery",source.id,"印花审核 "+source.id,["审核退回","POD素材管理","原会话处理"],"需处理","依据原印花版本审核状态；不代替产品图审核。");
 }
 for(const name of readShowcaseEnabledTools(org,member)){
  const tool=tools.find(t=>t.name===name&&t.status==="ready"),id=showcaseToolId(name);
  if(tool&&idSafe(id))add("toolGrants",id,"工具 "+id,[tool.name,"指定演示成员","未配置正式有效期"],"已启用（演示）","来源：当前会话已启用工具；仅演示配置，不代表正式授权或运行成功。");
 }
 for(const name of readShowcaseEnabledAgents(org)){
  const id=showcaseAgentId(name);
  if(["pod.design.agent","product.content.agent"].includes(id))add("agentGrants",id,"智能体 "+id,[name,"指定演示企业","未配置正式有效期"],"已启用（演示）","来源：当前企业会话已启用智能体；不代表模型或执行服务正常。");
 }
 for(const row of readEcologyOrderMonitor(org,member)){
  if(idSafe(row.id))add("serviceOrders",row.id,"服务 "+row.id,[row.service,row.purchaseId?row.purchaseId+" · 供货 ¥"+(row.supplierCents!/100).toFixed(2)+" · 销售 ¥"+(row.saleCents!/100).toFixed(2):row.status,row.updated],row.status,"来源：指定企业及成员已保存的生态服务订单。预置案例及归属不明的历史记录不计入；无真实服务交付或资金证明。");
 }
 // Record only observed anomalies. A missing record or paused workflow is not proof of recovery.
 const observed=rows.filter(r=>r.section==="recovery");
 type RecoveryRecord={row:Row;firstSeen:string;lastChanged:string};
 let history:RecoveryRecord[]=[];
 try{const raw=JSON.parse(sessionStorage.getItem(recoveryKey)||"[]");if(Array.isArray(raw))history=raw.filter(x=>x&&x.row?.section==="recovery"&&typeof x.row.id==="string"&&typeof x.firstSeen==="string"&&typeof x.lastChanged==="string").slice(0,200)}catch{}
 const at=new Date().toISOString(),past=new Map(history.map(x=>[x.row.id,x]));
 const evidence=(id:string)=>{
  const key=id.slice("recovery:".length);
  if(key.startsWith("task:")){
   const t=tasks.find(t=>t.id===key.slice(5));
   return Boolean(t&&t.state==="completed"&&!t.evaluationRequired&&(!t.sourceKind||resolveProjectOperation(t,sources).mode==="business"));
  }
  if(key.startsWith("store:")){
   const store=readDemoStoreBindings(org).find(x=>x.id===key.slice(6));
   return Boolean(store&&!store.archived&&store.platformStoreId&&!store.connectionIssue);
  }
  const source=sources.find(x=>x.id===key&&(x.kind==="inventory"||x.kind==="podPrint"));
  return Boolean(source&&source.state==="completed"&&(source.kind!=="inventory"||(source.inventoryStock??0)>3));
 };
 for(const row of observed){
  const old=past.get(row.id);
  past.set(row.id,{row,firstSeen:old?.firstSeen??at,lastChanged:old?.row.status===row.status?old.lastChanged:at});
 }
 for(const [id,old] of past){
  if(observed.some(r=>r.id===id))continue;
  const status=evidence(id)?"已恢复":old.row.status==="已恢复"?"已恢复":"待核对";
  const lastChanged=old.row.status===status?old.lastChanged:at;
  past.set(id,{...old,row:{...old.row,status,fields:[old.row.fields[0],old.row.fields[1],status==="已恢复"?"原业务状态已核实":"原异常未再次出现，需核对"],description:status==="已恢复"?"原业务记录已提供恢复证据；未自动执行修复。":"原异常未再次出现，但缺少明确恢复证据，不能认定恢复。"},lastChanged});
 }
 const next=[...past.values()].sort((a,b)=>b.lastChanged.localeCompare(a.lastChanged)).slice(0,200);
 try{const serialized=JSON.stringify(next);if(sessionStorage.getItem(recoveryKey)!==serialized)sessionStorage.setItem(recoveryKey,serialized)}catch{}
 const all=[...rows.filter(r=>r.section!=="recovery"),...next.map(x=>({...x.row,description:x.row.description+" 首次观察："+x.firstSeen+"；状态变更："+x.lastChanged}))];
 const locations=new Map<string,string>();
 for(const p of projects)if(idSafe(p.id))locations.set("projects:"+p.id,"/workbench/ai/projects?preview=1&projectId="+encodeURIComponent(p.id));
 for(const t of tasks)if(idSafe(t.id)){
  const path="/workbench/ai/tasks?preview=1&taskId="+encodeURIComponent(t.id);
  locations.set("tasks:"+t.id,path);locations.set("recovery:task:"+t.id,path);
 }
 for(const source of sources){
  const route=resolveProjectOperation({sourceKind:source.kind,sourceId:source.id,sourceStoreId:source.storeId},sources);
  if(route.mode!=="business"||!route.path)continue;
  const path=route.path+(route.path.includes("preview=1")?"":(route.path.includes("?")?"&":"?")+"preview=1");
  if(source.kind==="listing")locations.set("listing:"+source.id,path);
  if(source.kind==="order")locations.set("orders:"+source.id,path);
  if(source.kind==="inventory"||source.kind==="podPrint")locations.set("recovery:"+source.id,path);
 }
 for(const store of readDemoStoreBindings(org))if(idSafe(store.id)&&!store.archived){
  const path="/workbench/stores?preview=1&storeId="+encodeURIComponent(store.id);
  locations.set("shops:"+store.id,path);locations.set("recovery:store:"+store.id,path);
 }
 return {snapshot:{schema:1,organizationId:org,memberId:member,rows:all.map(r=>({...r,locatable:locations.has(r.id)&&r.status!=="已恢复"}))},locations};

}
/** Source readers use the established scoped workspace. Export only opaque IDs and derived status. */
export function useAdminOperationsProjection(org:string,member:string,pathname:string,navigate:(path:string)=>void,observedTasks?:readonly ShowcaseUploadTask[]){
 const navigateRef=useRef(navigate);navigateRef.current=navigate;
 useEffect(()=>{
  if(org!=="SM-ENT-000001"||member!=="admin")return;
  if(!documentSessionId)documentSessionId=crypto.randomUUID();
  const sessionId=documentSessionId;
  let timer:number|undefined;
  const handled=new Set<string>();
  const refresh=()=>{
   timer=undefined;
   try{
    const current=readAdminOperationsProjection(org,member,observedTasks);
    if(!current)return;
    const payload=JSON.stringify(current.snapshot),prior=JSON.parse(localStorage.getItem(ADMIN_OPERATIONS_KEY)||"null");
    if(prior?.payload===payload&&prior.sessionId===sessionId)return;
    localStorage.setItem(ADMIN_OPERATIONS_KEY,JSON.stringify({updatedAt:new Date().toISOString(),sessionId,payload}));
   }catch{/* monitoring cannot interrupt original execution */}
  };
  const schedule=()=>{if(timer===undefined)timer=window.setTimeout(refresh,100)};
  const events=[...new Set([...businessSourceEvents,"shuomi-projects-changed","shuomi-project-tasks-changed","shuomi-demo-store-bindings-changed","shuomi:pod:print-lineage:change",METER_EVENT,showcaseToolsChanged,showcaseAgentStateChanged,ecologyOrdersChanged])];
  for(const event of events)window.addEventListener(event,schedule);
  const channel=typeof BroadcastChannel==="function"?new BroadcastChannel(CHANNEL):null;
  if(channel)channel.onmessage=({data})=>{
   if(data?.kind!=="locate"||data.sessionId!==sessionId||data.organizationId!==org||data.memberId!==member||!idSafe(data.requestId)||typeof data.rowId!=="string"||data.rowId.length>220||handled.has(data.requestId))return;
   if(handled.size>=200)handled.clear();handled.add(data.requestId);
   const reply=(ok:boolean)=>channel.postMessage({kind:"located",requestId:data.requestId,sessionId,ok});
   try{
    const envelope=JSON.parse(localStorage.getItem(ADMIN_OPERATIONS_KEY)||"null");
    if(envelope?.sessionId!==sessionId){reply(false);return}
    const current=readAdminOperationsProjection(org,member,observedTasks),row=current?.snapshot.rows.find(r=>r.id===data.rowId),path=current?.locations.get(data.rowId);
    if(!row?.locatable||!path){reply(false);return}
    navigateRef.current(path);reply(true);
   }catch{reply(false)}
  };
  schedule();const clock=window.setInterval(schedule,60000);
  return()=>{channel?.close();if(timer!==undefined)window.clearTimeout(timer);window.clearInterval(clock);for(const event of events)window.removeEventListener(event,schedule)};
 },[org,member,pathname,observedTasks]);
}
