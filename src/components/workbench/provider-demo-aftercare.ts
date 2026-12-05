"use client";
import {useEffect,useState} from "react";
import {requestAftercare,supplierRespond,submitReturn,confirmReturn,decideAftercare,recordRefundSuccess,remainingReturnQuantity,type AftercareCase,type ReturnAddress} from "@/lib/workbench/provider-aftercare";
import {orderAmounts,applyConfirmedRefund,deliveryTotal,deliveryFeeKeys,refundableDeliveryFees,totalRefundableCustomerCents,type DeliveryFees,type CommerceOrder} from "@/lib/workbench/provider-commerce";
import {isPaidProviderPurchase,linkHistoricalApparelDemo,purchaseStatusOf,purchaseDeliveryRefundLimit,purchaseDeliveryServiceState} from "./showcase-procurement-model";
import {readDemoStoreBindings} from "./store-binding-demo";
import {selectedCatalogFixtures} from "./showcase-selected-catalog-fixtures";
import type {Order} from "./stores/showcase-order-demo";
export const aftercareChanged="shuomi:provider-aftercare-demo-changed";
export const aftercareKey="shuomi:provider-aftercare-demo-v1:SM-ENT-000001:admin";
type Scope={organizationId:string;memberId:string};
export type SourceRef={kind:"preferred";id:string;storeId:string;originalId:string}|{kind:"ecology";id:string};
type AdminCommand={id:string;type:"approve";customerCents:number;supplierCents:number;note:string;deliveryRefunds?:DeliveryFees}|{id:string;type:"reject";note:string}|{id:string;type:"refund";actualCents:number};
type Snapshot={customerCents:number;supplierCents:number;platformDifferenceCents:number;remainingCustomerCents:number;remainingSupplierCents:number;remainingDelivery?:DeliveryFees;remainingTotalCents?:number};
export type DemoCase=AftercareCase&{evidence?:string;savedReturnAddress?:boolean;source:SourceRef;createdAt:string;snapshot?:Snapshot;pendingAdmin?:AdminCommand;adminError?:string;refundAt?:string};
export function snapshot(order:CommerceOrder):Snapshot{
 const net=orderAmounts(order);
 return {customerCents:order.price.customerCents,supplierCents:order.price.supplierCents,platformDifferenceCents:order.price.platformDifferenceCents,remainingCustomerCents:net.customerCents,remainingSupplierCents:net.supplierCents,remainingDelivery:refundableDeliveryFees(order),remainingTotalCents:totalRefundableCustomerCents(order)};
}
function withConfirmedCases(order:CommerceOrder,scope:Scope,source:SourceRef){
 return readAftercare(scope).filter(c=>sameSource(c.source,source)&&c.status==="completed").reduce((o,c)=>{
  if(!c.paymentReference||c.approvedCents===undefined||c.supplierCents===undefined||!c.refundAt)throw Error("退款记录不完整");
  return applyConfirmedRefund(o,{id:c.id,customerCents:c.approvedCents,supplierCents:c.supplierCents,deliveryRefunds:c.approvedDelivery,reason:c.reason});
 },order);
}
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
   const store=readDemoStoreBindings(org).find(s=>s.id===source.storeId);if(!store)return null;
   const rows=JSON.parse(localStorage.getItem("shuomi:demo-orders:"+org+":"+source.storeId)||"[]") as Order[];
   const matches=rows.map(r=>linkHistoricalApparelDemo(r,org,store.ownerMemberId,store.region.replace(/站$/,""))).filter(r=>r.id===source.originalId&&r.storeId===source.storeId&&r.purchaseId===source.id&&r.fulfillmentSource==="硕米优选"&&isPaidProviderPurchase(r,org,scope.memberId));
   if(matches.length!==1)return null;
   const r=matches[0];
   if(purchaseStatusOf(r)==="已关闭")return null;
   const p=r.providerPurchase!,q=p.price.quantity,deliveryFees={inspection:p.delivery.inspectionCents*q,packing:p.delivery.packingCents*q,labeling:p.delivery.labelingCents*q,freight:p.delivery.freightCents*q};
   if(deliveryTotal(deliveryFees)!==p.deliveryCents)return null;
   return withConfirmedCases({id:source.id,price:p.price,deliveryFees,deliveryRefundLimit:purchaseDeliveryRefundLimit(r,deliveryFees),deliveryServiceState:purchaseDeliveryServiceState(r),paid:true,fulfillment:purchaseStatusOf(r)==="已完成"?"completed":"pending",eligibleAt:null,openDispute:false,refunds:[]},scope,source);
  }
  const rows=JSON.parse(localStorage.getItem("shuomi:eco-demo-requests-v2:"+org+":"+scope.memberId)||"[]") as {id:string;commerce?:CommerceOrder&{payment?:{id:string;amountCents:number;demo:boolean}}}[];
  const matches=rows.filter(r=>r.id===source.id);
  if(matches.length!==1)return null;
  const x=matches[0].commerce;
  return x?.id===source.id&&x.paid&&x.price.kind==="ecology"&&x.price.providerId===org&&x.price.currency==="CNY"&&x.payment?.demo===true&&x.payment.id==="PAY-DEMO-"+source.id&&x.payment.amountCents===x.price.customerCents?withConfirmedCases(x,scope,source):null;
 }catch{return null}
}
export function isDemoEvidence(value:unknown):value is string{
 return typeof value==="string"&&value.length<=260000&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(value);
}
// Resolve the exact purchased product and approved application, never an
// unrelated supplier's saved address. A confirmed case keeps its own snapshot.
function addressSource(scope:Scope,source:SourceRef){
 if(!permitted(scope)||source.kind!=="preferred")return undefined;
 const store=readDemoStoreBindings(scope.organizationId).find(s=>s.id===source.storeId);
 if(!store)return undefined;
 const rows=JSON.parse(localStorage.getItem("shuomi:demo-orders:"+scope.organizationId+":"+source.storeId)||"[]") as Order[];
 const r=rows.find(x=>x.id===source.originalId&&x.storeId===source.storeId&&x.purchaseId===source.id);
 if(!r)return undefined;
 const o=linkHistoricalApparelDemo(r,scope.organizationId,store.ownerMemberId,store.region.replace(/站$/,""));
 return o.providerPurchase?.ownerMemberId===scope.memberId&&o.providerPurchase?.productId===o.supplyProductId&&o.providerPurchase?.skuId===o.supplySkuId?o.providerPurchase:undefined;
}
export function defaultDemoReturnAddress(scope:Scope,source:SourceRef):ReturnAddress|undefined{
 try{
  const p=addressSource(scope,source);if(!p)return undefined;
  const saved=readAftercare(scope).filter(c=>c.savedReturnAddress&&c.returnAddress&&c.source.kind==="preferred").reverse().find(c=>{const other=addressSource(scope,c.source);return other?.applicationId===p.applicationId&&other.productId===p.productId});
  if(saved?.returnAddress)return saved.returnAddress;
  const product=selectedCatalogFixtures.find(x=>x.id===p.productId&&x.skus.some(s=>s.id===p.skuId)&&p.applicationId==="APPAREL-DEMO-CATALOG:"+x.supplierId);
  return product?.demoReturnAddress;
 }catch{return undefined}
}
type Action={type:"request";kind:AftercareCase["kind"];reason:string;requestedCents:number;requestedDelivery?:DeliveryFees;returnQuantity?:number;evidence?:string}|{type:"respond";id:string;agree:boolean;note:string;address?:ReturnAddress;saveAddress?:boolean}|{type:"tracking";id:string;tracking:string;carrier:string;note?:string}|{type:"receipt";id:string;received:boolean;note:string};
export async function changeDemoAftercare(scope:Scope,source:SourceRef,action:Action){
 if(!permitted(scope)||!navigator.locks?.request)throw Error("当前账号或浏览器不支持演示售后操作");
 return navigator.locks.request(aftercareKey+":write",()=>{
  const order=readAftercareOrder(scope,source);
  if(!order)throw Error("无法核验原始付款订单");
  const rows=readAftercare(scope);
  let next:DemoCase;
  if(action.type==="request"){
   if(action.kind==="return_refund"&&order.fulfillment!=="completed")throw Error("仅已签收商品支持退货退款");
   if(action.kind==="return_refund"&&(!Number.isSafeInteger(action.returnQuantity)||action.returnQuantity!<=0))throw Error("请填写退货数量");
   if(action.evidence!==undefined&&!isDemoEvidence(action.evidence))throw Error("售后凭证格式或大小无效");
   if(source.kind==="preferred"&&deliveryFeeKeys.some(k=>(action.requestedDelivery?.[k]??0)!==refundableDeliveryFees(order)[k]))throw Error("履约费用已变化，请重新查看系统计算的退款金额后提交");
   next={...requestAftercare(order,rows,{id:"AF-DEMO-"+crypto.randomUUID(),kind:action.kind,reason:action.reason,requestedCents:action.requestedCents,requestedDelivery:action.requestedDelivery,returnQuantity:action.returnQuantity}),evidence:action.evidence,source,createdAt:new Date().toISOString(),snapshot:snapshot(order)};
  }else{
   const c=rows.find(x=>x.id===action.id&&sameSource(x.source,source));
   if(!c)throw Error("售后记录不存在");
   const updated=action.type==="respond"?supplierRespond(c,action.agree,action.note,action.address):action.type==="tracking"?{...submitReturn(c,action.tracking,action.carrier,action.note),returnedAt:new Date().toISOString()}:confirmReturn(c,action.received,action.note);
   next={...c,...updated,...(action.type==="respond"&&action.agree&&updated.returnAddress&&action.saveAddress?{savedReturnAddress:true}:{})};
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

/** The static admin submits an intent. Only the original scoped client can
 * validate its paid order and apply the shared domain functions. The same
 * lock and single case write make demo refund evidence and state atomic.
 * This is not production authorization or a real payment callback. */
async function reconcileAdminAftercare(scope:Scope){
 if(!permitted(scope)||!navigator.locks?.request)return;
 await navigator.locks.request(aftercareKey+":write",()=>{
  const rows=readAftercare(scope);
  for(const c of rows){
   const command=c.pendingAdmin;
   if(!command)continue;
   let next:DemoCase;
   try{
    const order=readAftercareOrder(scope,c.source);
    if(!order)continue; // original session not available; do not claim success
    if(!c.snapshot||c.snapshot.customerCents!==order.price.customerCents||c.snapshot.supplierCents!==order.price.supplierCents)throw Error("成交快照不一致");
    if(command.type==="approve"||command.type==="reject"){
     if(command.type==="approve"&&c.returnQuantity!==undefined&&c.returnQuantity>remainingReturnQuantity(order,rows.filter(x=>sameSource(x.source,c.source))))throw Error("剩余退货数量已变化");
     const updated=decideAftercare(order,c,{approved:command.type==="approve",customerCents:command.type==="approve"?command.customerCents:0,supplierCents:command.type==="approve"?command.supplierCents:0,deliveryRefunds:command.type==="approve"?command.deliveryRefunds:undefined,note:command.note});
     next={...c,...updated,snapshot:snapshot(order),pendingAdmin:undefined,adminError:undefined};
    }else if(command.type==="refund"){
     const reference="REFUND-DEMO-"+c.id;
     const updated=recordRefundSuccess(order,c,reference,command.actualCents,rows.filter(x=>x.id!==c.id&&x.status==="completed").map(x=>x.paymentReference||""));
     next={...c,...updated.aftercare,snapshot:snapshot(updated.order),refundAt:c.refundAt||new Date().toISOString(),pendingAdmin:undefined,adminError:undefined};
    }else throw Error("未知审核操作");
   }catch(e){next={...c,pendingAdmin:undefined,adminError:e instanceof Error?e.message:"审核失败"}}
   // Reload within the lock to preserve earlier commands from this batch.
   const fresh=readAftercare(scope);
   localStorage.setItem(aftercareKey,JSON.stringify(fresh.map(x=>x.id===next.id?next:x)));
   window.dispatchEvent(new Event(aftercareChanged));
  }
 });
}
export function useAdminAftercareCommands(scope:Scope,enabled:boolean){
 useEffect(()=>{
  if(!enabled||!permitted(scope))return;
  const reconcile=()=>{void reconcileAdminAftercare(scope).catch(()=>{/* retain pending command on storage failure */})};
  const onStorage=(e:StorageEvent)=>{if(e.key===aftercareKey||e.key===null)reconcile()};
  window.addEventListener("storage",onStorage);window.addEventListener("focus",reconcile);reconcile();
  return()=>{window.removeEventListener("storage",onStorage);window.removeEventListener("focus",reconcile)};
 },[scope.organizationId,scope.memberId,enabled]);
}

export function purchaseAftercareState(scope:Scope,source:SourceRef){
 const cases=readAftercare(scope).filter(c=>sameSource(c.source,source));
 const order=readAftercareOrder(scope,source);
 return {active:cases.some(caseOpen),hasCase:cases.length>0,returnPending:cases.some(c=>c.status==="return_pending"),fullyRefunded:!!order&&totalRefundableCustomerCents(order)===0};
}
