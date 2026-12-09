/** Immutable fulfillment pricing foundation. No payment, ledger write or auth.
 * Reuse the existing product quote; warehouse ownership is independent of executor.
 * Integer minor units. Freight remains in the existing delivery contract.
 */
import type { PriceSnapshot } from "./provider-commerce";
export const fulfillmentServiceKeys = ["labeling","inspection","packing","dispatch"] as const;
export type FulfillmentServiceKey = typeof fulfillmentServiceKeys[number];
export type FulfillmentRate = Readonly<{saleUnitCents:number; settlementUnitCents:number; basis:"unit"|"order"}>;
export type FulfillmentAgreement = Readonly<{
 id:string; version:string; warehouseId:string; providerId:string;
 mode:"platform"|"delegated"; executorId:string;
 rates:Readonly<Record<FulfillmentServiceKey,FulfillmentRate>>;
}>;
function cents(n:number){if(!Number.isSafeInteger(n)||n<0)throw Error("无效金额或数量");return n}
function nonblank(v:string){return typeof v==="string"&&v.trim().length>0}
export function quoteFulfillment(price:PriceSnapshot,agreement:FulfillmentAgreement){
 if(price.kind!=="preferred"||price.providerId!==agreement.providerId||!cents(price.quantity)||
 ![agreement.id,agreement.version,agreement.warehouseId,agreement.executorId].every(nonblank)||
 !["platform","delegated"].includes(agreement.mode))throw Error("履约协议与商品不匹配");
 const lines=Object.freeze(fulfillmentServiceKeys.map(key=>{
  const r=agreement.rates[key];
  if(!r||!["unit","order"].includes(r.basis))throw Error("缺少履约服务计费规则");
  const units=r.basis==="unit"?price.quantity:1;
  const saleCents=cents(cents(r.saleUnitCents)*units);
  const settlementCents=cents(cents(r.settlementUnitCents)*units);
  if(settlementCents>saleCents||agreement.mode==="platform"&&settlementCents!==0)throw Error("无效履约结算价格");
  return Object.freeze({key,basis:r.basis,units,saleUnitCents:r.saleUnitCents,settlementUnitCents:r.settlementUnitCents,saleCents,settlementCents});
 }));
 const serviceSaleCents=lines.reduce((n,l)=>cents(n+l.saleCents),0);
 const serviceSettlementCents=lines.reduce((n,l)=>cents(n+l.settlementCents),0);
 return Object.freeze({schema:1 as const,agreementId:agreement.id,agreementVersion:agreement.version,warehouseId:agreement.warehouseId,providerId:agreement.providerId,executorId:agreement.executorId,mode:agreement.mode,currency:price.currency,itemId:price.itemId,quantity:price.quantity,lines,serviceSaleCents,serviceSettlementCents,serviceDifferenceCents:serviceSaleCents-serviceSettlementCents});
}
export type FulfillmentSnapshot=ReturnType<typeof quoteFulfillment>;
/** Keep recipient amounts separate even when the executor is the product supplier. */
export function fulfillmentOrderTotals(price:PriceSnapshot,service:FulfillmentSnapshot){
 if(price.kind!=="preferred"||price.providerId!==service.providerId||price.itemId!==service.itemId||price.quantity!==service.quantity||price.currency!==service.currency)throw Error("成交快照不匹配");
 return {customerCentsBeforeFreight:cents(price.customerCents+service.serviceSaleCents),productSupplierCents:cents(price.supplierCents),executorCents:cents(service.serviceSettlementCents),platformRetainedCentsBeforeOwnCosts:cents(price.platformDifferenceCents+service.serviceDifferenceCents)};
}
/** Separate projections. Never return internal agreement or margin to other parties. */
export function buyerFulfillmentFees(s:FulfillmentSnapshot){return s.lines.map(l=>({key:l.key,basis:l.basis,units:l.units,amountCents:l.saleCents}))}
export function executorFulfillmentFees(s:FulfillmentSnapshot){return s.lines.map(l=>({key:l.key,basis:l.basis,units:l.units,amountCents:l.settlementCents}))}
