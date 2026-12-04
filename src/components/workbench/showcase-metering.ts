"use client";
import {METER_ORG,METER_MEMBER,METER_EVENT,meterKey,emptyMeter,meterUsage,utf8Bytes,GIB,type MeterState,type MeterEvent} from "./showcase-meter-state";
import {readDemoPurchases,demoResourceTotals} from "./showcase-purchases";
import {readSuite} from "./account/showcase-account-state";
import {customDeliveryDemo,customDeliveryProducts} from "./showcase-custom-delivery-demo";
export const SAMPLE_DELIVERY_ID="meter-demo-api:"+customDeliveryDemo.id+":V"+customDeliveryDemo.version;
export const SAMPLE_AI_ID="meter-demo-ai:"+customDeliveryDemo.id+":V"+customDeliveryDemo.version;
const valid=(org:string,member:string)=>org===METER_ORG&&member===METER_MEMBER&&typeof window!=="undefined";
type Limits={points:number;rows:number;bytes:number};
const sum=(x:Record<string,number>)=>Object.values(x).reduce((s,n)=>s+(Number(n)||0),0);
function limits(org:string):Limits{
 const gross=demoResourceTotals(readDemoPurchases(org),org),suite=readSuite();
 return {points:Math.max(0,gross.aiPoints-sum(suite.pointAllocations)),rows:Math.max(0,gross.dataRows-sum(suite.dataAllocations)),bytes:Math.max(0,Math.floor((gross.storageGiB-sum(suite.allocations))*GIB))};
}
/** Demo-only synchronous local transaction; one storage write for receipt and copy.
 * Never handles real provider usage or credentials. */
function transact(org:string,member:string,change:(state:MeterState,limit:Limits)=>MeterState):boolean{
 if(!valid(org,member))return false;
 try{
  const raw=localStorage.getItem(meterKey(org)),old=raw?JSON.parse(raw) as MeterState:emptyMeter();
  if(!Array.isArray(old.events)||!old.copies||typeof old.copies!=="object")return false;
  const next=change(old,limits(org));
  if(next===old)return true;
  localStorage.setItem(meterKey(org),JSON.stringify(next));window.dispatchEvent(new Event(METER_EVENT));return true;
 }catch{return false}
}
export function applyAiSimulation(state:MeterState,limit:Limits,id:string,object:string,input:string,output:string,at:string):MeterState{
 if(state.events.some(e=>e.id===id))return state;
 const inputTokens=Math.max(1,Math.ceil(utf8Bytes(input)/4)),outputTokens=Math.max(1,Math.ceil(utf8Bytes(output)/4)),points=inputTokens+outputTokens;
 const balance=limit.points-meterUsage(state).aiPoints-points;
 if(balance<0)throw Error("演示积分不足");
 const event:MeterEvent={id,at,member:METER_MEMBER,kind:"ai",object,sourceId:id,detail:"模拟 AI 调用成功 · 输入估算 "+inputTokens+" token · 输出估算 "+outputTokens+" token；演示规则：4 UTF-8字节≈1 token，1 token=1积分，非正式计价",delta:-points,balance};
 return {...state,events:[...state.events,event]};
}
export function applyDeliverySimulation(state:MeterState,limit:Limits,at:string):MeterState{
 if(state.events.some(e=>e.id===SAMPLE_DELIVERY_ID))return state;
 const payload=JSON.stringify(customDeliveryProducts),bytes=utf8Bytes(payload),qty=customDeliveryProducts.length,used=meterUsage(state);
 if(limit.rows-used.dataRows<qty||limit.bytes-used.storageBytes<bytes)throw Error("演示数据或存储额度不足");
 const events:MeterEvent[]=[{id:SAMPLE_DELIVERY_ID,at,member:METER_MEMBER,kind:"data",object:customDeliveryDemo.name,sourceId:customDeliveryDemo.id,detail:"独立模拟 API 交付 V"+customDeliveryDemo.version+"，实际样本 "+qty+" 条；不重复扣减原定制数据订单",delta:-qty,balance:limit.rows-used.dataRows-qty},{id:SAMPLE_DELIVERY_ID+":storage",at,member:METER_MEMBER,kind:"storage",object:customDeliveryDemo.name,sourceId:customDeliveryDemo.id,detail:"保存模拟交付 JSON 副本（UTF-8 实际字节数；不含远程图片）",delta:bytes,balance:limit.bytes-used.storageBytes-bytes}];
 return {events:[...state.events,...events],copies:{...state.copies,[SAMPLE_DELIVERY_ID]:payload}};
}
export function simulateDatasetDelivery(org:string,member:string){return transact(org,member,(state,limit)=>applyDeliverySimulation(state,limit,new Date().toISOString()))}
export function recordDemoAiCall(org:string,member:string,id:string,object:string,input:string,output:string){
 if(!valid(org,member))return true; // unchanged demo interaction for other accounts, no simulated billing
 return transact(org,member,(state,limit)=>applyAiSimulation(state,limit,id,object,input,output,new Date().toISOString()))
}
export function initializeMeterDemo(org:string,member:string){
 return transact(org,member,(state,limit)=>{
  const at=new Date().toISOString(),next=applyDeliverySimulation(state,limit,at);
  const output=customDeliveryProducts.map(p=>p.title+" · "+p.brand+" · "+p.currency+" "+p.price+"（演示价格）").join("\n");
  return applyAiSimulation(next,limit,SAMPLE_AI_ID,"硕米 AI · 交付数据摘要演练","根据本地演示交付样本整理品牌和价格，不调用外部模型",output,at);
 });
}
export function releaseDemoDelivery(org:string,member:string){
 return transact(org,member,(state,limit)=>{
  const payload=state.copies[SAMPLE_DELIVERY_ID];if(payload===undefined)return state;
  const bytes=utf8Bytes(payload),copies={...state.copies};delete copies[SAMPLE_DELIVERY_ID];
  return {copies,events:[...state.events,{id:SAMPLE_DELIVERY_ID+":release",at:new Date().toISOString(),member,kind:"storage",object:customDeliveryDemo.name,sourceId:customDeliveryDemo.id,detail:"释放模拟交付 JSON 副本；保留原数据集及历史扣减",delta:-bytes,balance:limit.bytes-meterUsage(state).storageBytes+bytes}]};
 });
}
