"use client";
import {readDemoStoreBindings} from "./store-binding-demo";
import {isPaidProviderPurchase,linkHistoricalApparelDemo,purchaseStatusOf,supplierMayFulfill,purchaseExecutor,purchaseWarehouse,type PurchaseServiceProgress} from "./showcase-procurement-model";
import {deliveryFeeKeys,type DeliveryFeeKey} from "@/lib/workbench/provider-commerce";
import {demoWarehouseActorAllowed} from "@/lib/workbench/provider-demo-warehouse-scope";
import {partnerPurchaseInventory,syncPartnerStockProjection} from "./provider-demo-partner-stock";
import {apparelInventory,demoInventoryLock} from "./provider-demo-inventory";
import {verifyPinnedOfficialAgreement} from "./provider-demo-official-agreement";
import {activeApparelVersion,apparelSkuQuote} from "./provider-demo-apparel-versions";
import {apparelWarehouse} from "./provider-demo-warehouse";
import {selectedCatalogFixtures} from "./showcase-selected-catalog-fixtures";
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
 return shipPurchase(org,member,storeId,orderId,purchaseId,carrier,tracking,"supplier");
}
async function shipPurchase(org:string,member:string,storeId:string,orderId:string,purchaseId:string,carrier:string,tracking:string,actor:"supplier"|"platform"|"partner",partnerIdentity?:{warehouseId:string;executorId:string;operatorId?:string}){
 if(!permitted(org,member)||!readDemoStoreBindings(org).some(s=>s.id===storeId))throw Error("无权处理该采购单");
 carrier=carrier.trim();tracking=tracking.trim();
 if(!carrier||!tracking||carrier.length>80||tracking.length>100)throw Error("请填写有效物流商和运单号");
 if(!navigator.locks?.request)throw Error("当前浏览器不支持安全的演示采购写入");
 await navigator.locks.request(aftercareKey+":write",()=>navigator.locks.request(demoInventoryLock,()=>navigator.locks.request(key(org,storeId)+":write",()=>{
  const rows=readRows(org,storeId),r=rows.find(x=>x.id===orderId&&x.purchaseId===purchaseId);
  if(!r||!paid(r,org,member)||purchaseStatusOf(r)!=="待发货"||r.stage>=3||r.platformOrderClosed)throw Error("采购单未付款或状态已变化");
  if(purchaseExecutor(r)!==actor)throw Error("当前处理方无权履约该订单");
  if(actor==="partner"&&(!partnerIdentity||r.providerPurchase?.officialAgreement?.executorId!==partnerIdentity.executorId||purchaseWarehouse(r)?.id!==partnerIdentity.warehouseId))throw Error("第三方仓执行方或仓库不匹配");
  if(partnerIdentity?.operatorId){
   const w=purchaseWarehouse(r);
   if(actor==="supplier"||!w||w.id!==partnerIdentity.warehouseId||actor==="platform"&&partnerIdentity.executorId!=="platform"||
    !demoWarehouseActorAllowed({accountId:partnerIdentity.operatorId,warehouseId:w.id,executorId:actor==="partner"?partnerIdentity.executorId:undefined,requirePlatformAssignment:actor==="platform",permissions:["warehouse.orders.read","warehouse.ship","warehouse.tracking"]}))throw Error("演示子账号已停用或不具备原仓履约权限");
  }
  const s=r.providerPurchase!,inventory=actor==="partner"?partnerPurchaseInventory(org,member,partnerIdentity!.warehouseId,s.productId,s.skuId):apparelInventory(org,member,s.productId,s.skuId);
  if(actor==="partner"&&(!inventory?.valid||inventory.onHand<s.price.quantity||inventory.reserved<s.price.quantity))throw Error("合作仓库存或原订单占用待核实");
  if(actor==="platform"&&(!inventory||!inventory.valid||inventory.onHand<s.price.quantity))throw Error("硕米仓库库存不足或待核实，无法出库");
  if(actor==="supplier"&&purchaseWarehouse(r)?.id==="DEMO-SUP-A-WH"&&(!inventory||!inventory.valid||inventory.onHand<s.price.quantity))throw Error("认证自有仓库存不足或待核实，无法发货");
  if(s.officialAgreement)verifyPinnedOfficialAgreement(s,inventory?.onHand??0);
  const scope={organizationId:org,memberId:member},source={kind:"preferred" as const,id:purchaseId,storeId,originalId:orderId};
  const order=readAftercareOrder(scope,source);
  if(!order||refundableCents(order)===0||readAftercare(scope).some(c=>sameSource(c.source,source)&&caseOpen(c)))throw Error("售后处理中或商品款已全退，禁止发货");
  const now=new Date().toISOString();
  localStorage.setItem(key(org,storeId),JSON.stringify(rows.map(x=>x.id===orderId?{...x,stage:3,purchaseStatus:"运输中",carrier,trackingNumber:tracking,shippedAt:now,platformSync:"模拟同步成功",purchaseServiceProgress:Object.fromEntries(deliveryFeeKeys.map(k=>[k,{status:"completed",at:now}]))}:x)));
  window.dispatchEvent(new Event("shuomi:demo-orders-updated"));
 })));
}

/** Record only explicitly confirmed demo supplier service execution, under the
 * same order/aftercare locks as dispatch. Completed service cannot be undone. */
export async function confirmProviderPurchaseServices(org:string,member:string,storeId:string,orderId:string,purchaseId:string,completed:DeliveryFeeKey[]){
 if(!permitted(org,member)||!readDemoStoreBindings(org).some(s=>s.id===storeId)||!navigator.locks?.request||completed.some(k=>!deliveryFeeKeys.includes(k)))throw Error("无权确认服务进度");
 await navigator.locks.request(aftercareKey+":write",()=>navigator.locks.request(key(org,storeId)+":write",()=>{
  const rows=readRows(org,storeId),r=rows.find(x=>x.id===orderId&&x.purchaseId===purchaseId);
  if(!r||!paid(r,org,member)||purchaseStatusOf(r)!=="待发货"||r.stage>=3||r.platformOrderClosed)throw Error("采购单状态已变化");
  if(!supplierMayFulfill(r))throw Error("此订单不是已认证自有仓履约，供应商无权发货或确认配送服务");
  const scope={organizationId:org,memberId:member},source={kind:"preferred" as const,id:purchaseId,storeId,originalId:orderId},order=readAftercareOrder(scope,source);
  if(!order||refundableCents(order)===0||readAftercare(scope).some(c=>sameSource(c.source,source)&&caseOpen(c)))throw Error("售后处理中，暂停修改服务进度");
  const now=new Date().toISOString(),progress:PurchaseServiceProgress={};
  for(const k of deliveryFeeKeys){const before=r.purchaseServiceProgress?.[k];progress[k]=before?.status==="completed"?before:{status:completed.includes(k)?"completed":"pending",at:now}}
  localStorage.setItem(key(org,storeId),JSON.stringify(rows.map(x=>x.id===orderId?{...x,purchaseServiceProgress:progress}:x)));
  window.dispatchEvent(new Event("shuomi:demo-orders-updated"));
 }));
}

/** Administrative commands are local demo instructions, never direct admin writes
 * to purchase rows. Recheck exact original paid order, warehouse, stock and aftercare
 * before using the common dispatch transaction. No real external carrier call. */
const outboundKey="shuomi:demo-platform-outbound-v1:SM-ENT-000001:admin";
type OutboundRow={executorMode?:"platform"|"partner";executorId?:string;warehouseId?:string;purchaseId:string;storeId:string;orderId:string;productId:string;skuId:string;warehouse:string;quantity:number;status:string;blocked:boolean;tracking?:string;carrier?:string};
type OutboundCommand={operatorId?:string;actor?:"platform"|"partner";warehouseId?:string;executorId?:string;id:string;purchaseId:string;storeId:string;orderId:string;carrier:string;tracking:string};
type OutboundBook={schema:1;rows:OutboundRow[];command?:OutboundCommand;result?:{id:string;ok:boolean;message:string}};
function readOutboundBook():OutboundBook{
 const raw=localStorage.getItem(outboundKey);if(raw===null)return {schema:1,rows:[]};
 const x=JSON.parse(raw);if(x?.schema!==1||!Array.isArray(x.rows))throw Error("出库演示记录异常");
 return x;
}
export async function syncDemoPlatformOutbound(org:string,member:string){
 if(typeof window==="undefined"||!permitted(org,member)||!navigator.locks?.request)return;
 return navigator.locks.request(outboundKey+":write",async()=>{
  let book=readOutboundBook();
  const scope={organizationId:org,memberId:member};
  if(book.command){
   const c=book.command;let message="",ok=false;
   try{
    if(!c||![c.id,c.purchaseId,c.storeId,c.orderId,c.carrier,c.tracking].every(v=>typeof v==="string"&&v.trim())||c.id.length>120)throw Error("出库指令无效");
    if(c.actor!==undefined&&c.actor!=="platform"&&c.actor!=="partner")throw Error("履约指令类型异常");
    if(c.operatorId!==undefined&&(!["platform","partner"].includes(c.actor??"")||typeof c.operatorId!=="string"||!c.operatorId.trim()||!c.warehouseId||!c.executorId))throw Error("演示操作人或仓库范围无效");
    if(c.actor==="partner"&&(!c.warehouseId||!c.executorId))throw Error("合作仓履约指令缺少执行方");
    await shipPurchase(org,member,c.storeId,c.orderId,c.purchaseId,c.carrier,c.tracking,c.actor??"platform",c.actor==="partner"||c.operatorId?{warehouseId:c.warehouseId!,executorId:c.executorId!,operatorId:c.operatorId}:undefined);ok=true;message=c.actor==="partner"?"第三方合作仓演示出库成功":"硕米仓库演示出库成功";
   }catch(e){message=e instanceof Error?e.message:"出库失败"}
   book={...book,command:undefined,result:{id:c.id,ok,message}};
  }
  const purchases=readProviderPurchases(org,member);
  // Project existing paid purchase evidence, not a new order or settlement ledger.
  const purchaseRows=purchases.map(r=>{
   const s=r.providerPurchase!,w=purchaseWarehouse(r),source={kind:"preferred" as const,id:r.purchaseId!,storeId:r.storeId,originalId:r.id};
   const order=readAftercareOrder(scope,source);
   const blocked=!order||refundableCents(order)===0||readAftercare(scope).some(c=>sameSource(c.source,source)&&caseOpen(c))||!!r.platformOrderClosed;
   return {purchaseId:r.purchaseId!,orderId:r.id,storeId:r.storeId,productId:s.productId,skuId:s.skuId,providerId:s.price.providerId,applicationId:s.applicationId,warehouseId:w?.id??null,warehouseName:w?.name??null,warehouseKind:w?.kind??null,warehouseRevision:w?.revision??null,executorMode:purchaseExecutor(r)??null,quantity:s.price.quantity,status:purchaseStatusOf(r),blocked,paidAt:r.purchasePayment!.paidAt,customerGoodsCents:s.price.customerCents,supplierGoodsCents:s.price.supplierCents,deliveryCents:s.deliveryCents,totalCents:s.totalCents,ruleVersion:s.price.ruleVersion,officialAgreementVersion:s.officialAgreement?.agreementVersion??null,carrier:r.carrier??"",tracking:r.trackingNumber??""};
  });
  const purchaseKey="shuomi:admin-purchase-projection-v1:"+org+":"+member;
  const purchasePayload=JSON.stringify(purchaseRows);
  let previousPurchase:unknown;try{previousPurchase=JSON.parse(localStorage.getItem(purchaseKey)||"null")}catch{}
  if(!previousPurchase||typeof previousPurchase!=="object"||!("payload" in previousPurchase)||previousPurchase.payload!==purchasePayload)
   localStorage.setItem(purchaseKey,JSON.stringify({schema:1,organizationId:org,memberId:member,payload:purchasePayload,updatedAt:new Date().toISOString()}));
  const rows=purchases.filter(r=>["platform","partner"].includes(purchaseExecutor(r)??"")).map(r=>{
   const s=r.providerPurchase!,source={kind:"preferred" as const,id:r.purchaseId!,storeId:r.storeId,originalId:r.id};
   const order=readAftercareOrder(scope,source),blocked=!order||refundableCents(order)===0||readAftercare(scope).some(c=>sameSource(c.source,source)&&caseOpen(c))||!!r.platformOrderClosed;
   return {executorMode:purchaseExecutor(r) as "platform"|"partner",executorId:s.officialAgreement?.executorId,warehouseId:purchaseWarehouse(r)!.id,purchaseId:r.purchaseId!,storeId:r.storeId,orderId:r.id,productId:s.productId,skuId:s.skuId,warehouse:purchaseWarehouse(r)!.name,quantity:s.price.quantity,status:purchaseStatusOf(r),blocked,tracking:r.trackingNumber,carrier:r.carrier};
  });
  // A read-only inventory projection, from the existing SKU ledger, not a second stock book.
  await navigator.locks.request(demoInventoryLock,()=>{
   try{syncPartnerStockProjection(org,member)}catch{/* optional partner projection cannot interrupt existing warehouse operations */}
   const inventoryRows=selectedCatalogFixtures.filter(p=>apparelWarehouse(p.id)).flatMap(p=>p.skus.map(sku=>{
    const warehouse=apparelWarehouse(p.id)!;
    const position=apparelInventory(org,member,p.id,sku.id);
    const fees=sku.serviceFees??p.serviceFees;
    let q:ReturnType<typeof apparelSkuQuote>|null=null;try{q=apparelSkuQuote(p,sku.id,activeApparelVersion(org,member,p.id))}catch{/* price snapshot unavailable; do not disrupt original stock projection */}
    const checkout=q&&fees?.currency==="CNY"&&[fees.inspection,fees.packing,fees.labeling].every(n=>typeof n==="number"&&Number.isFinite(n)&&n>=0)?{supplierCents:q.supplierCents,customerCents:q.customerCents,labeling:Math.round(fees.labeling!*100),inspection:Math.round(fees.inspection!*100),packing:Math.round(fees.packing!*100),priceVersion:q.rule.version}:null;
    return {productId:p.id,productName:p.name,supplierId:p.supplierId,supplierName:p.supplierName,skuId:sku.id,skuLabel:sku.label,warehouseId:warehouse.id,position,checkout};
   }));
   const inventoryKey="shuomi:admin-inventory-projection-v1:"+org+":"+member;
   const payload=JSON.stringify(inventoryRows);
   let previous:unknown;try{previous=JSON.parse(localStorage.getItem(inventoryKey)||"null")}catch{}
   if(!previous||typeof previous!=="object"||!("payload" in previous)||previous.payload!==payload)
    localStorage.setItem(inventoryKey,JSON.stringify({schema:1,organizationId:org,memberId:member,payload,updatedAt:new Date().toISOString()}));
  });
  const next:OutboundBook={...book,rows};const raw=JSON.stringify(next);if(localStorage.getItem(outboundKey)!==raw)localStorage.setItem(outboundKey,raw);
 });
}
