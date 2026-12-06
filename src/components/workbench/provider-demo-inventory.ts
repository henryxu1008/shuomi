/** Local demonstration only. Fixture stock is the opening balance; accepted
 * warehouse receipts and source-linked procurement records are the ledger. */
import {selectedCatalogFixtures,type SelectedCatalogProduct} from "./showcase-selected-catalog-fixtures";
import {readDemoStoreBindings} from "./store-binding-demo";
import {enrichApparelPurchase,linkHistoricalApparelDemo,isPaidProviderPurchase,purchaseWarehouse,purchaseStatusOf,type ProviderPurchaseSnapshot} from "./showcase-procurement-model";
import {apparelWarehouse,demoInboundAccepted,readDemoReplenishments,replenishmentActive} from "./provider-demo-warehouse";
import {readAftercare,sameSource,readAftercareOrder,refundableCents} from "./provider-demo-aftercare";
import type {Order} from "./stores/showcase-order-demo";
export const demoInventoryLock="shuomi:demo-apparel-inventory-v1:SM-ENT-000001:admin:write";
export type InventoryPosition={opening:number;accepted:number;returned:number;outbound:number;adjustments:number;onHand:number;reserved:number;available:number;incoming:number;valid:boolean};
const adjustmentsKey="shuomi:demo-self-warehouse-adjustments-v1:SM-ENT-000001:admin";
export const inventoryChanged="shuomi:demo-apparel-inventory-changed";
type StockAdjustment={id:string;productId:"SMYX-DEMO-002";skuId:string;warehouseId:"DEMO-SUP-A-WH";before:number;after:number;delta:number;reason:string;at:string};
function readAdjustments():StockAdjustment[]{
 const rows=JSON.parse(localStorage.getItem(adjustmentsKey)||"[]");
 const product=selectedCatalogFixtures.find(p=>p.id==="SMYX-DEMO-002");
 if(!Array.isArray(rows)||new Set(rows.map(r=>r?.id)).size!==rows.length||!rows.every(r=>r&&typeof r.id==="string"&&r.productId==="SMYX-DEMO-002"&&r.warehouseId==="DEMO-SUP-A-WH"&&product?.skus.some(s=>s.id===r.skuId)&&Number.isSafeInteger(r.before)&&r.before>=0&&Number.isSafeInteger(r.after)&&r.after>=0&&r.after<=100000&&r.delta===r.after-r.before&&typeof r.reason==="string"&&r.reason.trim()&&r.reason.length<=500&&typeof r.at==="string"))throw Error("自有仓库存流水异常");
 return rows;
}
export function readSelfWarehouseAdjustments(org:string,member:string){if(org!=="SM-ENT-000001"||member!=="admin"||typeof window==="undefined")return [];try{return readAdjustments()}catch{return []}}
export async function updateSelfWarehouseStock(org:string,member:string,productId:string,skuId:string,expectedOnHand:number,actual:number,reason:string){
 if(org!=="SM-ENT-000001"||member!=="admin"||productId!=="SMYX-DEMO-002"||apparelWarehouse(productId)?.kind!=="supplier"||!navigator.locks?.request)throw Error("仅认证自有演示仓允许更新库存");
 reason=reason.trim();if(!Number.isSafeInteger(actual)||actual<0||actual>100000||!reason||reason.length>500)throw Error("请输入有效库存与变更原因");
 return navigator.locks.request(demoInventoryLock,()=>{
  const rows=readAdjustments(),pos=apparelInventory(org,member,productId,skuId);
  if(!pos||!pos.valid||pos.onHand!==expectedOnHand)throw Error("库存已变化或待核实，请重新打开商品");
  if(actual<pos.reserved)throw Error("实际库存不能低于已占用数量，请先处理相关订单");
  if(actual===pos.onHand)throw Error("库存数量没有变化");
  const row:StockAdjustment={id:"STOCK-DEMO-"+crypto.randomUUID(),productId:"SMYX-DEMO-002",skuId,warehouseId:"DEMO-SUP-A-WH",before:pos.onHand,after:actual,delta:actual-pos.onHand,reason,at:new Date().toISOString()};
  localStorage.setItem(adjustmentsKey,JSON.stringify([row,...rows]));window.dispatchEvent(new Event(inventoryChanged));return row;
 });
}
export function apparelInventory(org:string,member:string,productId:string,skuId:string,exclude?:{storeId:string;orderId:string}):InventoryPosition|null{
 if(org!=="SM-ENT-000001"||member!=="admin"||typeof window==="undefined")return null;
 const product=selectedCatalogFixtures.find(p=>p.id===productId),sku=product?.skus.find(s=>s.id===skuId),warehouse=apparelWarehouse(productId);
 if(!sku||!warehouse)return null;
 const opening=sku.stock,accepted=demoInboundAccepted(org,member,productId,skuId);
 const incoming=readDemoReplenishments(org,member).filter(r=>r.productId===productId&&replenishmentActive(r)).reduce((n,r)=>n+(r.lines.find(l=>l.sku===skuId)?.quantity??0),0);
 let reserved=0,outbound=0,adjustments=0,returned=0,valid=true;
 const scope={organizationId:org,memberId:member};
 try{if(productId==="SMYX-DEMO-002")adjustments=readAdjustments().filter(r=>r.skuId===skuId).reduce((n,r)=>n+r.delta,0)}catch{valid=false}
 try{
  const cases=readAftercare(scope);
  for(const store of readDemoStoreBindings(org)){
   const rows=JSON.parse(localStorage.getItem("shuomi:demo-orders:"+org+":"+store.id)||"[]") as Order[];
   if(!Array.isArray(rows)||rows.some(r=>!r||typeof r.id!=="string"||r.storeId!==store.id)||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error("采购来源异常");
   for(const original of rows){
    if(original.id===exclude?.orderId&&store.id===exclude.storeId)continue;
    if(original.supplyProductId!==productId||original.supplySkuId!==skuId||!original.purchaseId)continue;
    const country=store.region.replace(/站$/,"");
    const r:Order=linkHistoricalApparelDemo<Order>(enrichApparelPurchase<Order>(original,country),org,store.ownerMemberId,country);
    const s:ProviderPurchaseSnapshot|undefined=r.providerPurchase;
    if(!s||s.productId!==productId||s.skuId!==skuId||s.applicationId!=="APPAREL-DEMO-CATALOG:DEMO-SUP-A"||s.ownerMemberId!==member||s.price.providerId!==org||purchaseWarehouse(r)?.id!==warehouse.id)continue;
    const qty=s.price.quantity;
    if(!Number.isSafeInteger(qty)||qty<1||qty!==r.purchaseCost?.quantity||s.totalCents!==Math.round((r.purchaseAmountCny??-1)*100))throw Error("库存采购快照异常");
    const status=purchaseStatusOf(r),paid=isPaidProviderPurchase(r,org,member);
    const source={kind:"preferred" as const,id:r.purchaseId!,storeId:store.id,originalId:r.id};
    if(paid&&(r.shippedAt||status==="运输中"||status==="已完成"||r.stage>=3)){
     outbound+=qty;
     const receipts=cases.filter(c=>sameSource(c.source,source)&&c.inventoryReceipt);
     let received=0,sellable=0;
     for(const c of receipts){
      const v=c.inventoryReceipt!;
      if(c.kind!=="return_refund"||c.received!==true||v.productId!==productId||v.skuId!==skuId||v.warehouseId!==warehouse.id||!Number.isSafeInteger(v.received)||!Number.isSafeInteger(v.sellable)||v.received<0||v.sellable<0||v.sellable>v.received||v.received>(c.returnQuantity??0))throw Error("退货入库凭证异常");
      received+=v.received;sellable+=v.sellable;
     }
     if(received>qty)throw Error("退货入库数量超过原订单");returned+=sellable;
    }else if(status==="待支付")reserved+=qty;
    else if(paid&&status!=="已关闭"&&!r.platformOrderClosed){
     const order=readAftercareOrder(scope,source);
     if(!order||refundableCents(order)>0)reserved+=qty;
    }
   }
  }
 }catch{valid=false}
 const balance=opening+accepted+returned+adjustments-outbound;
 if(!Number.isSafeInteger(balance)||balance<0||reserved>balance)valid=false;
 const onHand=Math.max(0,balance);
 return {opening,accepted,returned,outbound,adjustments,onHand,reserved,available:valid?Math.max(0,onHand-reserved):0,incoming,valid};
}
export function inventoryCatalogProduct(org:string,member:string,p:SelectedCatalogProduct):SelectedCatalogProduct{
 if(org!=="SM-ENT-000001"||member!=="admin"||!apparelWarehouse(p.id)||typeof window==="undefined")return p;
 const skus=p.skus.map(s=>({...s,stock:apparelInventory(org,member,p.id,s.id)?.available??0}));
 return {...p,skus,stock:skus.reduce((n,s)=>n+s.stock,0)};
}

const supplyStateKey="shuomi:demo-apparel-supply-state-v1:SM-ENT-000001:admin";
type SupplyEvent={id:string;productId:string;paused:boolean;reason:string;at:string};
function readSupplyEvents():SupplyEvent[]{
 const rows=JSON.parse(localStorage.getItem(supplyStateKey)||"[]");
 if(!Array.isArray(rows)||new Set(rows.map(r=>r?.id)).size!==rows.length||!rows.every(r=>r&&typeof r.id==="string"&&apparelWarehouse(r.productId)&&typeof r.paused==="boolean"&&typeof r.reason==="string"&&r.reason.trim()&&r.reason.length<=500&&typeof r.at==="string"))throw Error("供货状态记录异常");
 return rows;
}
export function readDemoSupplyEvents(org:string,member:string,productId:string){
 if(org!=="SM-ENT-000001"||member!=="admin"||typeof window==="undefined"||!apparelWarehouse(productId))return [];
 try{return readSupplyEvents().filter(r=>r.productId===productId)}catch{return []}
}
export function demoSupplyPaused(org:string,member:string,productId:string){
 if(org!=="SM-ENT-000001"||member!=="admin"||typeof window==="undefined"||!apparelWarehouse(productId))return false;
 try{return readSupplyEvents().find(r=>r.productId===productId)?.paused??false}catch{return true}
}
export async function changeDemoSupplyState(org:string,member:string,productId:string,expectedPaused:boolean,paused:boolean,reason:string){
 if(org!=="SM-ENT-000001"||member!=="admin"||!apparelWarehouse(productId)||!navigator.locks?.request)throw Error("无权变更供货状态");
 reason=reason.trim();if(!reason||reason.length>500||paused===expectedPaused)throw Error("请填写有效变更原因");
 return navigator.locks.request(demoInventoryLock,()=>{
  const rows=readSupplyEvents(),current=rows.find(r=>r.productId===productId)?.paused??false;
  if(current!==expectedPaused)throw Error("供货状态已变化，请刷新");
  if(!paused){const product=selectedCatalogFixtures.find(p=>p.id===productId)!;if(!product.skus.some(s=>{const p=apparelInventory(org,member,productId,s.id);return p?.valid&&p.available>0}))throw Error("没有可售库存，暂不能恢复供货")}
  const row:SupplyEvent={id:"SUPPLY-DEMO-"+crypto.randomUUID(),productId,paused,reason,at:new Date().toISOString()};
  localStorage.setItem(supplyStateKey,JSON.stringify([row,...rows]));window.dispatchEvent(new Event(inventoryChanged));return row;
 });
}
