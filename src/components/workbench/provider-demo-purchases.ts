"use client";
import {readDemoStoreBindings} from "./store-binding-demo";
import {isPaidProviderPurchase,linkHistoricalApparelDemo,purchaseStatusOf,type PurchaseServiceProgress} from "./showcase-procurement-model";
import {deliveryFeeKeys,type DeliveryFeeKey} from "@/lib/workbench/provider-commerce";
import type {Order} from "./stores/showcase-order-demo";
import {aftercareKey,readAftercare,sameSource,caseOpen,readAftercareOrder,refundableCents} from "./provider-demo-aftercare";
const key=(org:string,storeId:string)=>"shuomi:demo-orders:"+org+":"+storeId;
const permitted=(org:string,member:string)=>org==="SM-ENT-000001"&&member==="admin";
function readRows(org:string,storeId:string):Order[]{
 try{const rows:unknown=JSON.parse(localStorage.getItem(key(org,storeId))||"[]");const store=readDemoStoreBindings(org).find(s=>s.id===storeId);return Array.isArray(rows)?rows.filter((r):r is Order=>r&&typeof r.id==="string"&&r.storeId===storeId).map(r=>store?linkHistoricalApparelDemo(r,org,store.ownerMemberId,store.region.replace(/站$/,"")):r):[]}catch{return []}
}
function paid(r:Order,org:string,member:string){try{return r.fulfillmentSource==="硕米优选"&&isPaidProviderPurchase(r,org,member)}catch{return false}}
export function readProviderPurchases(org:string,member:string){
 if(typeof window==="undefined"||!permitted(org,member))return [];
 // Historical paid orders remain visible when the original store is archived.
 return readDemoStoreBindings(org).flatMap(store=>readRows(org,store.id).filter(r=>paid(r,org,member)));
}
export async function shipProviderPurchase(org:string,member:string,storeId:string,orderId:string,purchaseId:string,carrier:string,tracking:string){
 if(!permitted(org,member)||!readDemoStoreBindings(org).some(s=>s.id===storeId))throw Error("无权处理该采购单");
 carrier=carrier.trim();tracking=tracking.trim();
 if(!carrier||!tracking||carrier.length>80||tracking.length>100)throw Error("请填写有效物流商和运单号");
 if(!navigator.locks?.request)throw Error("当前浏览器不支持安全的演示采购写入");
 await navigator.locks.request(aftercareKey+":write",()=>navigator.locks.request(key(org,storeId)+":write",()=>{
  const rows=readRows(org,storeId),r=rows.find(x=>x.id===orderId&&x.purchaseId===purchaseId);
  if(!r||!paid(r,org,member)||purchaseStatusOf(r)!=="待发货"||r.stage>=3||r.platformOrderClosed)throw Error("采购单未付款或状态已变化");
  const scope={organizationId:org,memberId:member},source={kind:"preferred" as const,id:purchaseId,storeId,originalId:orderId};
  const order=readAftercareOrder(scope,source);
  if(!order||refundableCents(order)===0||readAftercare(scope).some(c=>sameSource(c.source,source)&&caseOpen(c)))throw Error("售后处理中或商品款已全退，禁止发货");
  const now=new Date().toISOString();
  localStorage.setItem(key(org,storeId),JSON.stringify(rows.map(x=>x.id===orderId?{...x,stage:3,purchaseStatus:"运输中",carrier,trackingNumber:tracking,shippedAt:now,platformSync:"模拟同步成功",purchaseServiceProgress:Object.fromEntries(deliveryFeeKeys.map(k=>[k,{status:"completed",at:now}]))}:x)));
  window.dispatchEvent(new Event("shuomi:demo-orders-updated"));
 }));
}

/** Record only explicitly confirmed demo supplier service execution, under the
 * same order/aftercare locks as dispatch. Completed service cannot be undone. */
export async function confirmProviderPurchaseServices(org:string,member:string,storeId:string,orderId:string,purchaseId:string,completed:DeliveryFeeKey[]){
 if(!permitted(org,member)||!readDemoStoreBindings(org).some(s=>s.id===storeId)||!navigator.locks?.request||completed.some(k=>!deliveryFeeKeys.includes(k)))throw Error("无权确认服务进度");
 await navigator.locks.request(aftercareKey+":write",()=>navigator.locks.request(key(org,storeId)+":write",()=>{
  const rows=readRows(org,storeId),r=rows.find(x=>x.id===orderId&&x.purchaseId===purchaseId);
  if(!r||!paid(r,org,member)||purchaseStatusOf(r)!=="待发货"||r.stage>=3||r.platformOrderClosed)throw Error("采购单状态已变化");
  const scope={organizationId:org,memberId:member},source={kind:"preferred" as const,id:purchaseId,storeId,originalId:orderId},order=readAftercareOrder(scope,source);
  if(!order||refundableCents(order)===0||readAftercare(scope).some(c=>sameSource(c.source,source)&&caseOpen(c)))throw Error("售后处理中，暂停修改服务进度");
  const now=new Date().toISOString(),progress:PurchaseServiceProgress={};
  for(const k of deliveryFeeKeys){const before=r.purchaseServiceProgress?.[k];progress[k]=before?.status==="completed"?before:{status:completed.includes(k)?"completed":"pending",at:now}}
  localStorage.setItem(key(org,storeId),JSON.stringify(rows.map(x=>x.id===orderId?{...x,purchaseServiceProgress:progress}:x)));
  window.dispatchEvent(new Event("shuomi:demo-orders-updated"));
 }));
}
