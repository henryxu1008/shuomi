/** Deterministic proportional policy for the existing per-unit delivery fee
 * contract. The customer charge is not changed. No money movement.
 * Round cumulative responsibility down in integer cents; a full service refund
 * reverses the full original executor fee, including any rounding remainder.
 */
import {fulfillmentServiceKeys,type FulfillmentServiceKey} from "./provider-fulfillment-pricing";
import type {ApprovedPurchaseSnapshot} from "./provider-purchase-agreement";
import type {AllocationRefund} from "./provider-fulfillment-settlement";
import type {ConfirmedRefund} from "./provider-commerce";
export const executorRefundPolicy="proportional-cumulative-v1" as const;
type ConfirmedSource=Readonly<{refund:ConfirmedRefund;confirmedAt:string}>;
function cents(n:number){if(!Number.isSafeInteger(n)||n<0)throw Error("履约退款金额异常");return n}
function timestamp(s:string){const n=Date.parse(s);if(!Number.isFinite(n)||!/(?:Z|[+-]\d{2}:\d{2})$/.test(s))throw Error("履约退款时间异常");return n}
function prorated(cost:number,refunded:number,sale:number){
 if(refunded>sale||cost>sale||!sale&&(cost||refunded))throw Error("履约退款超过原成交费用");
 if(!sale)return 0;
 return Number(BigInt(cost)*BigInt(refunded)/BigInt(sale));
}
export function allocateExecutorRefunds(s:ApprovedPurchaseSnapshot,sources:readonly ConfirmedSource[]):AllocationRefund[]{
 if(s.fulfillment.serviceSettlementCents>0&&s.executorRefundPolicy!==executorRefundPolicy)throw Error("履约退款政策未固定");
 const lines=s.fulfillment.lines;
 if(lines.length!==fulfillmentServiceKeys.length||new Set(lines.map(l=>l.key)).size!==lines.length||fulfillmentServiceKeys.some(k=>!lines.some(l=>l.key===k)))throw Error("履约费明细异常");
 const prior=new Map<FulfillmentServiceKey,number>(),ids=new Set<string>();
 const ordered=[...sources].sort((a,b)=>timestamp(a.confirmedAt)-timestamp(b.confirmedAt)||a.refund.id.localeCompare(b.refund.id));
 return ordered.map(({refund:r,confirmedAt})=>{
  timestamp(confirmedAt);
  if(!r.id||ids.has(r.id))throw Error("重复履约退款凭证");ids.add(r.id);
  const services:Partial<Record<FulfillmentServiceKey,{customerCents:number;executorCents:number}>>={};
  for(const l of lines){
   const n=cents(l.key==="dispatch"?0:r.deliveryRefunds?.[l.key]??0),sale=cents(l.saleCents),cost=cents(l.settlementCents),old=prior.get(l.key)??0,next=cents(old+n);
   const before=prorated(cost,old,sale),after=prorated(cost,next,sale);
   if(n)services[l.key]={customerCents:n,executorCents:after-before};
   prior.set(l.key,next);
  }
  return {id:r.id,confirmedAt,goodsCustomerCents:cents(r.customerCents),goodsSupplierCents:cents(r.supplierCents),services,freightCents:cents(r.deliveryRefunds?.freight??0)};
 });
}
