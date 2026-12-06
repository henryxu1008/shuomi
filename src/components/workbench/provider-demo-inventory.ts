/** Local demonstration only. Fixture stock is the opening balance; accepted
 * warehouse receipts and source-linked procurement records are the ledger. */
import {selectedCatalogFixtures,type SelectedCatalogProduct} from "./showcase-selected-catalog-fixtures";
import {readDemoStoreBindings} from "./store-binding-demo";
import {enrichApparelPurchase,linkHistoricalApparelDemo,isPaidProviderPurchase,purchaseWarehouse,purchaseStatusOf,type ProviderPurchaseSnapshot} from "./showcase-procurement-model";
import {apparelWarehouse,demoInboundAccepted,readDemoReplenishments,replenishmentActive} from "./provider-demo-warehouse";
import {readAftercare,sameSource,readAftercareOrder,refundableCents} from "./provider-demo-aftercare";
import type {Order} from "./stores/showcase-order-demo";
import {readSkuOperationsStrict,activeSkuStop,skuOperationKey,validAddress,readDispatchRate,quoteDispatchFee,type SkuOperation,type Address} from "./provider-demo-sku-operations";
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
export const warehouseReturnKey="shuomi:demo-warehouse-return-v1:SM-ENT-000001:admin";
export type WarehouseReturn={id:string;productId:"SMYX-DEMO-001";skuId:string;quantity:number;reason:string;destination:string;recipient?:string;phone?:string;createdAt:string;status:"待审核"|"待仓库退货"|"已退仓"|"已驳回";note?:string;carrier?:string;tracking?:string;shippedAt?:string};
const warehouseReturnSku=/^SMYX-001-(BK|WH)-(M|L)$/;
export function readWarehouseReturnsStrict():WarehouseReturn[]{
 const rows=JSON.parse(localStorage.getItem(warehouseReturnKey)||"[]");
 if(!Array.isArray(rows)||new Set(rows.map(r=>r?.id)).size!==rows.length||!rows.every(r=>r&&typeof r.id==="string"&&r.productId==="SMYX-DEMO-001"&&warehouseReturnSku.test(r.skuId)&&Number.isSafeInteger(r.quantity)&&r.quantity>0&&r.quantity<=100000&&typeof r.reason==="string"&&r.reason.trim()&&r.reason.length<=500&&typeof r.destination==="string"&&r.destination.trim()&&r.destination.length<=200&&typeof r.createdAt==="string"&&["待审核","待仓库退货","已退仓","已驳回"].includes(r.status)&&(r.status!=="已退仓"||typeof r.carrier==="string"&&r.carrier.trim()&&typeof r.tracking==="string"&&r.tracking.trim()&&typeof r.shippedAt==="string")))throw Error("仓库退货记录异常");
 return rows;
}
export function readWarehouseReturns(org:string,member:string){if(org!=="SM-ENT-000001"||member!=="admin"||typeof window==="undefined")return [];try{return readWarehouseReturnsStrict()}catch{return []}}
/** Validate and reserve every SKU in one write under the existing inventory lock.
 * Keep per-SKU return records compatible with existing warehouse review and dispatch. */
export async function requestWarehouseReturns(org:string,member:string,productId:string,lines:readonly {skuId:string;quantity:number}[],reason:string,destination:string,recipient?:string,phone?:string){
 reason=reason.trim();destination=destination.trim();recipient=recipient?.trim();phone=phone?.trim();
 if(recipient!==undefined||phone!==undefined){if(!validAddress({recipient,phone,address:destination}))throw Error("请填写完整退回地址、收货人及联系电话")}
 if(org!=="SM-ENT-000001"||member!=="admin"||productId!=="SMYX-DEMO-001"||!navigator.locks?.request||!Array.isArray(lines)||!lines.length||lines.length>4||new Set(lines.map(l=>l.skuId)).size!==lines.length||lines.some(l=>!warehouseReturnSku.test(l.skuId)||!Number.isSafeInteger(l.quantity)||l.quantity<=0||l.quantity>100000)||!reason||reason.length>500||!destination||destination.length>200)throw Error("请填写有效退货 SKU、数量、退回仓库及原因");
 return navigator.locks.request(demoInventoryLock,()=>{
  const rows=readWarehouseReturnsStrict();
  for(const l of lines){
   const p=apparelInventory(org,member,productId,l.skuId);
   if(!p?.valid||l.quantity>p.available)throw Error(l.skuId+"：可退库存不足或待核实，不得退回已占用库存");
   if(rows.some(r=>r.skuId===l.skuId&&["待审核","待仓库退货"].includes(r.status)))throw Error(l.skuId+"：已有退仓申请");
  }
  const createdAt=new Date().toISOString();
  const next:WarehouseReturn[]=lines.map(l=>({id:"WH-RETURN-DEMO-"+crypto.randomUUID(),productId:"SMYX-DEMO-001",skuId:l.skuId,quantity:l.quantity,reason,destination,...(recipient?{recipient,phone}:{}),createdAt,status:"待审核"}));
  localStorage.setItem(warehouseReturnKey,JSON.stringify([...next,...rows]));window.dispatchEvent(new Event(inventoryChanged));return next;
 });
}
export async function requestWarehouseReturn(org:string,member:string,productId:string,skuId:string,quantity:number,reason:string,destination:string,recipient?:string,phone?:string){
 const [row]=await requestWarehouseReturns(org,member,productId,[{skuId,quantity}],reason,destination,recipient,phone);return row;
}

export async function requestSkuOperation(org:string,member:string,productId:string,skuId:string,kind:SkuOperation["kind"],quantity:number,reason:string,address?:Address,externalOrder?:string){
 if(org!=="SM-ENT-000001"||member!=="admin"||productId!=="SMYX-DEMO-001"||!/^SMYX-001-(BK|WH)-(M|L)$/.test(skuId)||!navigator.locks?.request||!["dispatch","stop_return","stop_sell"].includes(kind))throw Error("无权申请当前仓库操作");
 reason=reason.trim();externalOrder=externalOrder?.trim();
 if(!reason||reason.length>500||kind!=="stop_sell"&&!validAddress(address)||kind==="dispatch"&&(!externalOrder||externalOrder.length>100||!Number.isSafeInteger(quantity)||quantity<1))throw Error("请填写完整地址、数量、订单编号及申请说明");
 return navigator.locks.request(demoInventoryLock,()=>{
  const rows=readSkuOperationsStrict(),p=apparelInventory(org,member,productId,skuId);
  if(!p?.valid)throw Error("库存待核实");
  const stop=activeSkuStop(org,member,productId,skuId);
  if(kind!=="dispatch"&&stop)throw Error("该 SKU 已有停售申请");
  if(kind==="dispatch"&&(stop?.kind==="stop_return"||rows.some(r=>r.kind==="dispatch"&&r.externalOrder===externalOrder&&r.skuId===skuId&&!["已取消","已驳回"].includes(r.status))))throw Error("停售退仓中或该外部订单已提交");
  const qty=kind==="stop_sell"?0:kind==="stop_return"?p.available:quantity;
  if(qty>p.available||qty>100000)throw Error("可售库存不足");
  const row:SkuOperation={id:"SKU-OP-DEMO-"+crypto.randomUUID(),productId,skuId,kind,quantity:qty,reason,address,externalOrder,status:"待审核",createdAt:new Date().toISOString()};
  localStorage.setItem(skuOperationKey,JSON.stringify([row,...rows]));window.dispatchEvent(new Event(inventoryChanged));return row;
 });
}
/** Batch stop requests reserve all selected SKUs in one atomic ledger write. */
/** One external order may contain several SKU lines; reserve all or none. */
export async function requestSkuDispatches(org:string,member:string,productId:string,lines:readonly {skuId:string;quantity:number}[],reason:string,address:Address,externalOrder:string,expectedRateVersion:string){
 reason=reason.trim();externalOrder=externalOrder.trim();
 if(org!=="SM-ENT-000001"||member!=="admin"||productId!=="SMYX-DEMO-001"||!navigator.locks?.request||!Array.isArray(lines)||!lines.length||lines.length>4||new Set(lines.map(l=>l.skuId)).size!==lines.length||lines.some(l=>!warehouseReturnSku.test(l.skuId)||!Number.isSafeInteger(l.quantity)||l.quantity<1||l.quantity>100000)||!reason||reason.length>500||!validAddress(address)||!externalOrder||externalOrder.length>100)throw Error("请检查调货规格、数量、订单编号及收货信息");
 return navigator.locks.request(demoInventoryLock,()=>{
  const rate=readDispatchRate();if(!rate||rate.version!==expectedRateVersion)throw Error("代发收费标准未配置或已变化，请重新确认费用");
  const rows=readSkuOperationsStrict(),createdAt=new Date().toISOString();
  const next:SkuOperation[]=lines.map(l=>{
   const p=apparelInventory(org,member,productId,l.skuId);
   if(!p?.valid||l.quantity>p.available)throw Error(l.skuId+"：可用库存不足或待核实");
   if(activeSkuStop(org,member,productId,l.skuId)?.kind==="stop_return"||rows.some(r=>r.kind==="dispatch"&&r.externalOrder===externalOrder&&r.skuId===l.skuId&&!["已取消","已驳回"].includes(r.status)))throw Error(l.skuId+"：停售退仓中或该外部订单已提交");
   return {id:"SKU-OP-DEMO-"+crypto.randomUUID(),productId:"SMYX-DEMO-001",skuId:l.skuId,kind:"dispatch",quantity:l.quantity,reason,address,externalOrder,status:"待审核",createdAt,fee:quoteDispatchFee(rate,l.quantity)};
  });
  localStorage.setItem(skuOperationKey,JSON.stringify([...next,...rows]));window.dispatchEvent(new Event(inventoryChanged));return next;
 });
}
export async function requestSkuStops(org:string,member:string,productId:string,skuIds:readonly string[],kind:"stop_return"|"stop_sell",reason:string,address?:Address){
 reason=reason.trim();
 if(org!=="SM-ENT-000001"||member!=="admin"||productId!=="SMYX-DEMO-001"||!navigator.locks?.request||!["stop_return","stop_sell"].includes(kind)||!skuIds.length||skuIds.length>4||new Set(skuIds).size!==skuIds.length||skuIds.some(s=>!warehouseReturnSku.test(s))||!reason||reason.length>500||kind==="stop_return"&&!validAddress(address))throw Error("请核对停售规格、方式、地址及原因");
 return navigator.locks.request(demoInventoryLock,()=>{
  const rows=readSkuOperationsStrict(),createdAt=new Date().toISOString();
  const next:SkuOperation[]=skuIds.map(skuId=>{
   const p=apparelInventory(org,member,productId,skuId);
   if(!p?.valid)throw Error(skuId+"：库存待核实");
   if(activeSkuStop(org,member,productId,skuId))throw Error(skuId+"：已有停售申请");
   const quantity=kind==="stop_return"?p.available:0;
   if(!Number.isSafeInteger(quantity)||quantity<0||quantity>100000)throw Error(skuId+"：可退库存异常");
   return {id:"SKU-OP-DEMO-"+crypto.randomUUID(),productId:"SMYX-DEMO-001",skuId,kind,quantity,reason,address:kind==="stop_return"?address:undefined,status:"待审核",createdAt};
  });
  localStorage.setItem(skuOperationKey,JSON.stringify([...next,...rows]));window.dispatchEvent(new Event(inventoryChanged));return next;
 });
}
export function skuSaleState(org:string,member:string,product:string,sku:string){
 try{const stop=activeSkuStop(org,member,product,sku);if(!stop)return demoSupplyPaused(org,member,product)?"已停售":"正常销售";
 const p=apparelInventory(org,member,product,sku);
 if(stop.status==="待审核")return "停售处理中";
 if(p?.valid&&p.onHand===0&&p.incoming===0)return "已停售";
 return stop.kind==="stop_sell"?"售完即止":"停售处理中";
 }catch{return "停售处理中"}
}
export function apparelInventory(org:string,member:string,productId:string,skuId:string,exclude?:{storeId:string;orderId:string}):InventoryPosition|null{
 if(org!=="SM-ENT-000001"||member!=="admin"||typeof window==="undefined")return null;
 const product=selectedCatalogFixtures.find(p=>p.id===productId),sku=product?.skus.find(s=>s.id===skuId),warehouse=apparelWarehouse(productId);
 if(!sku||!warehouse)return null;
 const opening=sku.stock,accepted=demoInboundAccepted(org,member,productId,skuId);
 const incoming=readDemoReplenishments(org,member).filter(r=>r.productId===productId&&replenishmentActive(r)).reduce((n,r)=>n+(r.lines.find(l=>l.sku===skuId)?.quantity??0),0);
 let reserved=0,outbound=0,adjustments=0,returned=0,valid=true;
 try{if(productId==="SMYX-DEMO-001"){for(const r of readWarehouseReturnsStrict().filter(r=>r.skuId===skuId)){if(r.status==="已退仓")outbound+=r.quantity;else if(["待审核","待仓库退货"].includes(r.status))reserved+=r.quantity}}}catch{valid=false}
 try{if(productId==="SMYX-DEMO-001"){for(const r of readSkuOperationsStrict().filter(r=>r.skuId===skuId)){if(r.kind!=="stop_sell"){if(r.status==="已发货")outbound+=r.quantity;else if(["待审核","待发货"].includes(r.status))reserved+=r.quantity}}}}catch{valid=false}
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
