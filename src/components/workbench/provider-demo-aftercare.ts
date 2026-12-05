"use client";
import {useEffect,useState} from "react";
import {requestAftercare,supplierRespond,submitReturn,confirmReturn,type AftercareCase} from "@/lib/workbench/provider-aftercare";
import {orderAmounts,type CommerceOrder} from "@/lib/workbench/provider-commerce";
import {isPaidProviderPurchase,purchaseStatusOf} from "./showcase-procurement-model";
import {readDemoStoreBindings} from "./store-binding-demo";
import type {Order} from "./stores/showcase-order-demo";
export const aftercareChanged="shuomi:provider-aftercare-demo-changed";
export const aftercareKey="shuomi:provider-aftercare-demo-v1:SM-ENT-000001:admin";
type Scope={organizationId:string;memberId:string};
export type SourceRef={kind:"preferred";id:string;storeId:string;originalId:string}|{kind:"ecology";id:string};
export type DemoCase=AftercareCase&{source:SourceRef;createdAt:string};
const permitted=(s:Scope)=>s.organizationId==="SM-ENT-000001"&&s.memberId==="admin";
export const caseOpen=(c:AftercareCase)=>c.status!=="completed"&&c.status!=="rejected";
export const aftercareLabel:Record<AftercareCase["status"],string>={supplier_pending:"待供货商处理",return_pending:"待退货",receipt_pending:"待收货",admin_pending:"待平台审核",refund_pending:"待退款",completed:"已完成",rejected:"已驳回"};
export const sameSource=(a:SourceRef,b:SourceRef)=>a.kind===b.kind&&a.id===b.id&&(a.kind==="ecology"||b.kind==="preferred"&&a.storeId===b.storeId&&a.originalId===b.originalId);
export function readAftercare(scope:Scope):DemoCase[]{
 if(typeof window==="undefined"||!permitted(scope))return [];
 const rows:unknown=JSON.parse(localStorage.getItem(aftercareKey)||"[]");
 if(!Array.isArray(rows)||rows.some(r=>!r||typeof r.id!=="string"||!r.source||!Object.prototype.hasOwnProperty.call(aftercareLabel,r.status)))throw Error("售后记录格式异常，禁止覆盖");
 return rows as DemoCase[];
}
export function readAftercareOrder(scope:Scope,source:SourceRef):CommerceOrder|null{
 if(typeof window==="undefined"||!permitted(scope))return null;
 try{
  const org=scope.organizationId;
  if(source.kind==="preferred"){
   if(!readDemoStoreBindings(org).some(s=>s.id===source.storeId))return null;
   const rows=JSON.parse(localStorage.getItem("shuomi:demo-orders:"+org+":"+source.storeId)||"[]") as Order[];
   const matches=rows.filter(r=>r.id===source.originalId&&r.storeId===source.storeId&&r.purchaseId===source.id&&r.fulfillmentSource==="硕米优选"&&isPaidProviderPurchase(r,org,scope.memberId));
   if(matches.length!==1)return null;
   const r=matches[0];
   if(purchaseStatusOf(r)==="已关闭")return null;
   return {id:source.id,price:r.providerPurchase!.price,paid:true,fulfillment:purchaseStatusOf(r)==="已完成"?"completed":"pending",eligibleAt:null,openDispute:false,refunds:[]};
  }
  const rows=JSON.parse(localStorage.getItem("shuomi:eco-demo-requests-v2:"+org+":"+scope.memberId)||"[]") as {id:string;commerce?:CommerceOrder&{payment?:{id:string;amountCents:number;demo:boolean}}}[];
  const matches=rows.filter(r=>r.id===source.id);
  if(matches.length!==1)return null;
  const x=matches[0].commerce;
  return x?.id===source.id&&x.paid&&x.price.kind==="ecology"&&x.price.providerId===org&&x.price.currency==="CNY"&&x.payment?.demo===true&&x.payment.id==="PAY-DEMO-"+source.id&&x.payment.amountCents===x.price.customerCents?x:null;
 }catch{return null}
}
type Action={type:"request";kind:AftercareCase["kind"];reason:string;requestedCents:number}|{type:"respond";id:string;agree:boolean;note:string}|{type:"tracking";id:string;tracking:string}|{type:"receipt";id:string;received:boolean;note:string};
export async function changeDemoAftercare(scope:Scope,source:SourceRef,action:Action){
 if(!permitted(scope)||!navigator.locks?.request)throw Error("当前账号或浏览器不支持演示售后操作");
 return navigator.locks.request(aftercareKey+":write",()=>{
  const order=readAftercareOrder(scope,source);
  if(!order)throw Error("无法核验原始付款订单");
  const rows=readAftercare(scope);
  let next:DemoCase;
  if(action.type==="request"){
   if(action.kind==="return_refund"&&order.fulfillment!=="completed")throw Error("仅已签收商品支持退货退款");
   next={...requestAftercare(order,rows,{id:"AF-DEMO-"+crypto.randomUUID(),kind:action.kind,reason:action.reason,requestedCents:action.requestedCents}),source,createdAt:new Date().toISOString()};
  }else{
   const c=rows.find(x=>x.id===action.id&&sameSource(x.source,source));
   if(!c)throw Error("售后记录不存在");
   const updated=action.type==="respond"?supplierRespond(c,action.agree,action.note):action.type==="tracking"?submitReturn(c,action.tracking):confirmReturn(c,action.received,action.note);
   next={...c,...updated};
  }
  localStorage.setItem(aftercareKey,JSON.stringify(action.type==="request"?[...rows,next]:rows.map(x=>x.id===next.id?next:x)));
  window.dispatchEvent(new Event(aftercareChanged));
  return next;
 });
}
export function useDemoAftercare(scope:Scope){
 const [,refresh]=useState(0);
 useEffect(()=>{
  const update=()=>refresh(x=>x+1);
  const events=[aftercareChanged,"storage","shuomi:demo-orders-updated","focus"];
  events.forEach(e=>window.addEventListener(e,update));return()=>events.forEach(e=>window.removeEventListener(e,update));
 },[scope.organizationId,scope.memberId]);
 try{return readAftercare(scope)}catch{return []}
}
export function refundableCents(order:CommerceOrder){return orderAmounts(order).customerCents}
