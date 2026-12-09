/** Read-only stock projection from partner receipts, pinned purchase records and
 * confirmed return receipts. No authorization or checkout activation. */
import {partnerStockPosition,type PartnerReceipt,type PartnerStockScope,type PartnerStockOrder,type PartnerReturn} from "@/lib/workbench/provider-partner-stock";
import {selectedCatalogFixtures} from "./showcase-selected-catalog-fixtures";
import {readAftercare,readAftercareOrder,sameSource} from "./provider-demo-aftercare";
import {isPaidProviderPurchase,purchaseStatusOf,type ProviderPurchaseSnapshot} from "./showcase-procurement-model";
import {verifyPinnedOfficialAgreement} from "./provider-demo-official-agreement";
import {orderAmounts} from "@/lib/workbench/provider-commerce";
import {readDemoStoreBindings} from "./store-binding-demo";
export const partnerInboundKey="shuomi:admin-partner-inbound-demo-v1:SM-ENT-000001:admin";
export const partnerStockProjectionKey="shuomi:admin-partner-stock-projection-v1:SM-ENT-000001:admin";
export function readPartnerStockProjection(org:string,member:string,exclude?:{storeId:string;orderId:string;purchaseId:string}){
 if(org!=="SM-ENT-000001"||member!=="admin"||typeof window==="undefined")return null;
 const raw:unknown=JSON.parse(localStorage.getItem(partnerInboundKey)||"[]");
 if(!Array.isArray(raw))throw Error("合作仓入库记录异常");
 const receipts=raw as PartnerReceipt[];
 const registry:unknown=JSON.parse(localStorage.getItem("shuomi:admin-warehouse-registry-demo-v1")||"null");
 if(receipts.length&&(!Array.isArray(registry)||receipts.some(r=>!r||!registry.some(w=>w&&w.kind==="partner"&&w.id===r.warehouseId))))throw Error("合作仓登记来源缺失");
 const scopes=new Map<string,PartnerStockScope>();
 for(const r of receipts){
  if(!r||!selectedCatalogFixtures.some(p=>p.id===r.productId&&p.supplierId===r.supplierId&&p.skus.some(s=>s.id===r.skuId)))throw Error("合作仓商品来源不存在");
  const scope={warehouseId:r.warehouseId,supplierId:r.supplierId,productId:r.productId,skuId:r.skuId};scopes.set(JSON.stringify(scope),scope);
 }
 const orders:PartnerStockOrder[]=[],returns:PartnerReturn[]=[];
 const partnerIds=new Set(Array.from(scopes.values()).map(s=>s.warehouseId));
 if(Array.isArray(registry))for(const w of registry){if(w?.kind==="partner"&&typeof w.id==="string")partnerIds.add(w.id)}
 const owner={organizationId:org,memberId:member},cases=readAftercare(owner);
 for(const store of readDemoStoreBindings(org)){
  const rows=JSON.parse(localStorage.getItem("shuomi:demo-orders:"+org+":"+store.id)||"[]");
  if(!Array.isArray(rows)||rows.some(o=>!o||o.storeId!==store.id||typeof o.id!=="string")||new Set(rows.map(o=>o.id)).size!==rows.length)throw Error("采购记录异常");
  for(const o of rows){
   const p=o.providerPurchase as ProviderPurchaseSnapshot|undefined,w=p?.warehouse;
   if(!w||!partnerIds.has(w.id)&&(w.kind as string)!=="partner"){if(p?.officialAgreement?.warehouseKind==="partner")throw Error("合作仓成交快照缺少原仓库");continue}
   // Require a pinned partner agreement. No inference from mutable warehouse configuration.
   const pinned=p?.officialAgreement;
   if(!p||!pinned||pinned.warehouseKind!=="partner"||pinned.warehouseId!==w.id||pinned.mode!=="delegated"||!pinned.executorId||pinned.executorId==="platform"||
    (w.kind as string)!=="partner"||!partnerIds.has(w.id)||pinned.productId!==p.productId||pinned.skuId!==p.skuId||pinned.price.providerId!==org||p.ownerMemberId!==member||pinned.price.quantity!==p.price.quantity||pinned.fulfillment.warehouseId!==w.id||pinned.fulfillment.executorId!==pinned.executorId||pinned.fulfillment.mode!==pinned.mode||
    pinned.totalCents!==p.totalCents||pinned.price.customerCents!==p.price.customerCents||pinned.price.supplierCents!==p.price.supplierCents||
    o.fulfillmentSource!=="硕米优选"||o.supplyProductId!==p.productId||o.supplySkuId!==p.skuId||typeof o.purchaseId!=="string"||!o.purchaseId||
    !Number.isSafeInteger(p.price.quantity)||p.price.quantity<1||o.purchaseCost?.quantity!==p.price.quantity||Math.round(o.purchaseAmountCny*100)!==p.totalCents)throw Error("合作仓原采购凭证待核实");
   verifyPinnedOfficialAgreement(p,p.price.quantity);
   const scope={warehouseId:w.id,supplierId:pinned.supplierId,productId:p.productId,skuId:p.skuId};
   if(!scopes.has(JSON.stringify(scope)))throw Error("合作仓采购缺少入库来源");
   const source={kind:"preferred" as const,id:o.purchaseId,storeId:store.id,originalId:o.id};
   const paid=isPaidProviderPurchase(o,org,member),status=purchaseStatusOf(o);
   if(o.purchasePayment&&!paid)throw Error("合作仓付款凭证异常");
   const shipped=Boolean(o.shippedAt)||status==="运输中"||status==="已完成"||o.stage>=3;
   const related=cases.filter(c=>sameSource(c.source,source));
   let refundedGoodsFully=false;
   if(paid){
    // Closed orders are not returned by the existing aftercare reader. Keep their
    // stock reserved until a confirmed refund can be reconstructed.
    const commerce=readAftercareOrder(owner,source);
    if(commerce)refundedGoodsFully=orderAmounts(commerce).customerCents===0;
    else if(related.some(c=>c.status==="completed"))throw Error("已关闭合作仓退款来源无法核验");
   }
   let state:PartnerStockOrder["state"];
   if(shipped){if(!paid||!o.shippedAt||!Number.isFinite(Date.parse(o.shippedAt)))throw Error("合作仓发货凭证异常");state="shipped"}
   else if(status==="待支付"&&!paid)state="pending_payment";
   else if(status==="已关闭"&&!paid&&!o.purchasePayment)state="cancelled";
   else if(paid&&refundedGoodsFully)state="refunded_before_shipping";
   else if(paid)state="paid"; // includes closed/disputed but not verified refunded
   else throw Error("合作仓采购状态待核实");
   const order:PartnerStockOrder={...scope,storeId:store.id,orderId:o.id,purchaseId:o.purchaseId,quantity:p.price.quantity,state,paid,refundedGoodsFully};
   orders.push(order);
   for(const c of related.filter(c=>c.inventoryReceipt)){
    const v=c.inventoryReceipt!;
    if(c.kind!=="return_refund"||c.received!==true||v.warehouseId!==scope.warehouseId||v.productId!==scope.productId||v.skuId!==scope.skuId||!Number.isSafeInteger(c.returnQuantity)||!Number.isFinite(Date.parse(v.at)))throw Error("合作仓退货来源异常");
    returns.push({...scope,id:c.id,storeId:store.id,orderId:o.id,purchaseId:o.purchaseId,received:v.received,sellable:v.sellable,requestedQuantity:c.returnQuantity!,confirmed:true});
   }
  }
 }
 return {schema:1,organizationId:org,memberId:member,source:JSON.stringify(receipts),rows:Array.from(scopes.values()).map(s=>({...s,position:partnerStockPosition(s,receipts,orders,returns,exclude),purchasable:false}))};
}
export function syncPartnerStockProjection(org:string,member:string){
 if(org!=="SM-ENT-000001"||member!=="admin"||typeof window==="undefined")return;
 let data:ReturnType<typeof readPartnerStockProjection>;try{data=readPartnerStockProjection(org,member)}catch{
  const error=JSON.stringify({schema:1,organizationId:org,memberId:member,error:"合作仓库存来源待核实"});
  if(localStorage.getItem(partnerStockProjectionKey)!==error)localStorage.setItem(partnerStockProjectionKey,error);return;
 }
 const payload=JSON.stringify(data);if(localStorage.getItem(partnerStockProjectionKey)!==payload)localStorage.setItem(partnerStockProjectionKey,payload);
}

/** Call under existing inventory lock before creating or paying a purchase. */
export function partnerPurchaseInventory(org:string,member:string,warehouseId:string,productId:string,skuId:string,exclude?:{storeId:string;orderId:string;purchaseId:string}){
 return readPartnerStockProjection(org,member,exclude)?.rows.find(r=>r.warehouseId===warehouseId&&r.supplierId==="DEMO-SUP-A"&&r.productId===productId&&r.skuId===skuId)?.position??null;
}
