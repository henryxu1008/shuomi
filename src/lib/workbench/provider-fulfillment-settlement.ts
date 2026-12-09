/** Independent fulfillment liability calculation. No payout, ledger mutation,
 * or authorization. Use confirmed source evidence and previously booked amounts.
 * Freight is a separate existing charge, not automatically executor income.
 */
import {fulfillmentServiceKeys,type FulfillmentServiceKey} from "./provider-fulfillment-pricing";
import {type ApprovedPurchaseSnapshot,matchesPurchaseExecutor} from "./provider-purchase-agreement";
type ServiceState="pending"|"completed"|"unknown";
export type ExecutionEvidence=Readonly<{
 key:FulfillmentServiceKey;state:ServiceState;executorId:string;warehouseId:string;at:string;
}>;
export type AllocationRefund=Readonly<{
 id:string;confirmedAt:string;goodsCustomerCents:number;goodsSupplierCents:number;
 services:Readonly<Partial<Record<FulfillmentServiceKey,Readonly<{customerCents:number;executorCents:number}>>>>;
 freightCents:number;
}>;
export type BookedAllocation=Readonly<{supplierCents:number;executorCents:number}>;
const cents=(n:number)=>{if(!Number.isSafeInteger(n)||n<0)throw Error("无效结算金额");return n};
const sum=(n:number,m:number)=>cents(n+m);
const time=(v:string)=>{const n=Date.parse(v);if(!Number.isFinite(n)||!/(?:Z|[+-]\d{2}:\d{2})$/.test(v))throw Error("凭证时间异常");return n};
export function fulfillmentAllocation(s:ApprovedPurchaseSnapshot,input:{
 paid:boolean;completed:boolean;shippedAt:string|null;completedAt:string|null;eligibleAt:string|null;openDispute:boolean;
 evidence:readonly ExecutionEvidence[];refunds:readonly AllocationRefund[];booked:BookedAllocation;now:string;
}){
 const now=time(input.now),shippedAt=input.shippedAt===null?null:time(input.shippedAt);
 if(shippedAt!==null&&shippedAt>now||input.completed&&shippedAt===null)throw Error("发货凭证异常");
 if(!input.paid||!s.supplierId||!s.executorId||!s.warehouseId||s.fulfillment.warehouseId!==s.warehouseId||s.fulfillment.executorId!==s.executorId||s.fulfillment.mode!==s.mode||s.price.quantity!==s.fulfillment.quantity)throw Error("未付款或履约来源异常");
 const goodsSale=cents(s.price.customerCents),goodsCost=cents(s.price.supplierCents),freight=cents(s.freightCents);
 if(goodsCost>goodsSale||s.totalCents!==sum(sum(goodsSale,s.fulfillment.serviceSaleCents),freight))throw Error("订单原始金额异常");
 const lines=s.fulfillment.lines;
 if(lines.length!==fulfillmentServiceKeys.length||new Set(lines.map(l=>l.key)).size!==lines.length||fulfillmentServiceKeys.some(k=>!lines.some(l=>l.key===k)))throw Error("履约费用明细异常");
 for(const l of lines){if(cents(l.settlementCents)>cents(l.saleCents)||s.mode==="platform"&&l.settlementCents!==0)throw Error("履约原始结算金额异常")}
 if(lines.reduce((n,l)=>sum(n,l.saleCents),0)!==s.fulfillment.serviceSaleCents||lines.reduce((n,l)=>sum(n,l.settlementCents),0)!==s.fulfillment.serviceSettlementCents)throw Error("履约费用合计异常");
 const states=new Map<FulfillmentServiceKey,ExecutionEvidence>();
 for(const e of input.evidence){
  if(!fulfillmentServiceKeys.includes(e.key)||states.has(e.key)||!["pending","completed","unknown"].includes(e.state)||time(e.at)>now||!matchesPurchaseExecutor(s,{mode:s.mode,id:e.executorId,warehouseId:e.warehouseId}))throw Error("履约执行凭证不一致");
  states.set(e.key,e);
 }
 let customerGoodsRefund=0,supplierDeduction=0,freightRefund=0;
 const seen=new Set<string>(),serviceRefunds=new Map<FulfillmentServiceKey,{customerCents:number;executorCents:number}>();
 for(const r of input.refunds){
  const at=time(r.confirmedAt);
  if(!r.id||seen.has(r.id)||at>now)throw Error("退款凭证重复或异常");seen.add(r.id);
  if(cents(r.goodsSupplierCents)>cents(r.goodsCustomerCents))throw Error("商品退款责任异常");
  customerGoodsRefund=sum(customerGoodsRefund,r.goodsCustomerCents);supplierDeduction=sum(supplierDeduction,r.goodsSupplierCents);
  if(cents(r.freightCents)>0&&shippedAt!==null&&at>=shippedAt)throw Error("已发货订单不可退运费");
  freightRefund=sum(freightRefund,r.freightCents);
  for(const [key,entry] of Object.entries(r.services)){
   const k=key as FulfillmentServiceKey,l=lines.find(x=>x.key===k),e=states.get(k);
   if(!l||!entry||cents(entry.executorCents)>cents(entry.customerCents))throw Error("服务退款责任异常");
   if(!entry.customerCents&&!entry.executorCents)continue;
   // A later completion must not invalidate a prior confirmed refund. For a
   // completed service, only refunds strictly earlier than execution qualify.
   if(!e||e.state==="unknown"||e.state==="pending"&&time(e.at)>at||e.state==="completed"&&at>=time(e.at)||shippedAt!==null&&at>=shippedAt)throw Error("已履约或未核实服务不可退款");
   const old=serviceRefunds.get(k)??{customerCents:0,executorCents:0};
   const next={customerCents:sum(old.customerCents,entry.customerCents),executorCents:sum(old.executorCents,entry.executorCents)};
   if(next.customerCents>l.saleCents||next.executorCents>l.settlementCents)throw Error("累计服务退款超过原始费用");
   serviceRefunds.set(k,next);
  }
 }
 if(customerGoodsRefund>goodsSale||supplierDeduction>goodsCost||freightRefund>freight)throw Error("累计退款超过原始费用");
 const completedAt=input.completedAt===null?null:time(input.completedAt),eligibleAt=input.eligibleAt===null?null:time(input.eligibleAt);
 if(input.completed&&(completedAt===null||completedAt>now||completedAt<shippedAt!)||eligibleAt!==null&&(completedAt===null||eligibleAt<completedAt))throw Error("履约完成或保障期凭证异常");
 const eligible=input.completed&&!input.openDispute&&eligibleAt!==null&&eligibleAt<=now;
 const allServicesVerified=lines.every(l=>l.settlementCents===0||states.get(l.key)?.state==="completed"||serviceRefunds.get(l.key)?.executorCents===l.settlementCents);
 const supplierNet=goodsCost-supplierDeduction;
 const executorNet=lines.reduce((n,l)=>sum(n,l.settlementCents-(serviceRefunds.get(l.key)?.executorCents??0)),0);
 const bookedSupplier=cents(input.booked.supplierCents),bookedExecutor=cents(input.booked.executorCents);
 if(bookedSupplier>goodsCost||bookedExecutor>s.fulfillment.serviceSettlementCents)throw Error("历史结算超过原始应付");
 const position=(role:"supplier"|"executor",recipientId:string,net:number,booked:number,ready:boolean)=>{const delta=net-booked;return {role,recipientId,netCents:net,bookedCents:booked,availableCents:delta<0?delta:ready?delta:0,heldCents:ready?0:Math.max(0,delta)}};
 const remainingServiceSale=lines.reduce((n,l)=>sum(n,l.saleCents-(serviceRefunds.get(l.key)?.customerCents??0)),0);
 const customerNetBeforeFreight=sum(goodsSale-customerGoodsRefund,remainingServiceSale);
 return {supplier:position("supplier",s.supplierId,supplierNet,bookedSupplier,eligible),executor:position("executor",s.executorId,executorNet,bookedExecutor,eligible&&allServicesVerified),customerNetCents:sum(customerNetBeforeFreight,freight-freightRefund),freightNetCents:freight-freightRefund,platformRetainedBeforeFreightAndOwnCostsCents:customerNetBeforeFreight-supplierNet-executorNet};
}
