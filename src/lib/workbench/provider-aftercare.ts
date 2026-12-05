import {applyConfirmedRefund,orderAmounts,settlementPosition,deliveryFeeKeys,deliveryTotal,refundableDeliveryFees,type DeliveryFees,type CommerceOrder} from "./provider-commerce";

/** Pure aftersales workflow; callers must authenticate actors and atomically
 * persist order, case, payment evidence and immutable ledger entries server-side.
 * Amounts below cover merchandise/service only; delivery and compensation
 * require a separate allocation and must not be silently included. */
export type AftercareStatus="supplier_pending"|"return_pending"|"receipt_pending"|"admin_pending"|"refund_pending"|"completed"|"rejected";
export type ReturnAddress=Readonly<{recipient:string;phone:string;address:string;instructions?:string}>;
export type AftercareCase=Readonly<{
 id:string;orderId:string;kind:"refund"|"return_refund";reason:string;
 requestedCents:number;returnQuantity?:number;requestedDelivery?:DeliveryFees;approvedDelivery?:DeliveryFees;status:AftercareStatus; supplierNote?:string;
 tracking?:string;returnCarrier?:string;returnAddress?:ReturnAddress;returnNote?:string;returnedAt?:string;received?:boolean;approvedCents?:number;
 supplierCents?:number;adminNote?:string;paymentReference?:string;
}>;
const active=(c:AftercareCase)=>c.status!=="completed"&&c.status!=="rejected";
const required=(s:string)=>{if(!s.trim())throw Error("必须填写有效说明或凭证");return s.trim()};
const amount=(n:number)=>{if(!Number.isSafeInteger(n)||n<0)throw Error("金额无效");return n};
function linked(order:CommerceOrder,c:AftercareCase){if(!order.paid||order.id!==c.orderId)throw Error("售后与已支付原订单不匹配")}
export function remainingReturnQuantity(order:CommerceOrder,cases:readonly AftercareCase[]){
 const completed=cases.filter(c=>c.orderId===order.id&&c.kind==="return_refund"&&c.status==="completed");
 if(completed.some(c=>!Number.isSafeInteger(c.returnQuantity)||c.returnQuantity!<=0))return 0;
 return Math.max(0,order.price.quantity-completed.reduce((n,c)=>n+c.returnQuantity!,0));
}
export function returnQuantityCap(order:CommerceOrder,quantity:number,remaining:number){
 if(!Number.isSafeInteger(quantity)||quantity<=0||quantity>remaining||remaining>order.price.quantity)throw Error("退货数量超过剩余可退数量");
 const used=order.price.quantity-remaining;
 const allocated=(n:number)=>Number(BigInt(order.price.customerCents)*BigInt(n)/BigInt(order.price.quantity));
 return Math.min(orderAmounts(order).customerCents,allocated(used+quantity)-allocated(used));
}
export function requestAftercare(order:CommerceOrder,existing:readonly AftercareCase[],input:{id:string;kind:AftercareCase["kind"];reason:string;requestedCents:number;requestedDelivery?:DeliveryFees;returnQuantity?:number}):AftercareCase{
 if(!order.paid||existing.some(c=>c.orderId===order.id&&active(c)))throw Error("订单未支付或已有处理中售后");
 if(existing.some(c=>c.id===input.id))throw Error("售后编号重复");
 if(!["refund","return_refund"].includes(input.kind)||!(amount(input.requestedCents)+deliveryTotal(input.requestedDelivery))||input.requestedCents>orderAmounts(order).customerCents||deliveryFeeKeys.some(k=>(input.requestedDelivery?.[k]??0)>refundableDeliveryFees(order)[k]))throw Error("退款金额或类型无效");
 if(input.kind==="return_refund"&&order.price.kind!=="preferred")throw Error("服务订单仅支持退款申请");
 if(input.returnQuantity!==undefined&&(input.kind!=="return_refund"||input.requestedCents>returnQuantityCap(order,input.returnQuantity,remainingReturnQuantity(order,existing))))throw Error("商品退款金额超过所选退货数量对应的成交金额");
 return {id:required(input.id),orderId:order.id,kind:input.kind,reason:required(input.reason),requestedCents:input.requestedCents,returnQuantity:input.returnQuantity,requestedDelivery:input.requestedDelivery,status:"supplier_pending"};
}
export function supplierRespond(c:AftercareCase,agree:boolean,note:string,address?:ReturnAddress):AftercareCase{
 if(c.status!=="supplier_pending")throw Error("当前售后不可重复处理");
 if(agree&&c.kind==="return_refund"){
  if(!address)throw Error("请确认退货收件人、电话和地址");
  const returnAddress={recipient:required(address.recipient),phone:required(address.phone),address:required(address.address),instructions:address.instructions?.trim()};
  return {...c,supplierNote:required(note),returnAddress,status:"return_pending"};
 }
 return {...c,supplierNote:required(note),status:"admin_pending"};
}
export function submitReturn(c:AftercareCase,tracking:string,carrier:string,note?:string):AftercareCase{
 if(c.status!=="return_pending")throw Error("当前售后无需提交退货物流");
 if(!c.returnAddress)throw Error("缺少已确认退货地址，请联系平台");
 return {...c,tracking:required(tracking),returnCarrier:required(carrier),returnNote:note?.trim(),status:"receipt_pending"};
}
export function confirmReturn(c:AftercareCase,received:boolean,note:string):AftercareCase{
 if(c.status!=="receipt_pending")throw Error("当前售后不在收货阶段");
 return {...c,received,supplierNote:required(note),status:"admin_pending"};
}
export function decideAftercare(order:CommerceOrder,c:AftercareCase,decision:{approved:boolean;customerCents:number;supplierCents:number;note:string;deliveryRefunds?:DeliveryFees}):AftercareCase{
 linked(order,c);
 if(c.status!=="admin_pending")throw Error("当前售后不可审核");
 const adminNote=required(decision.note);
 if(!decision.approved)return {...c,adminNote,status:"rejected"};
 const customerCents=amount(decision.customerCents),supplierCents=amount(decision.supplierCents);
 if(!(customerCents+deliveryTotal(decision.deliveryRefunds))||customerCents>c.requestedCents||supplierCents>customerCents||deliveryFeeKeys.some(k=>(decision.deliveryRefunds?.[k]??0)>Math.min(c.requestedDelivery?.[k]??0,refundableDeliveryFees(order)[k])))throw Error("退款或责任分配超出范围");
 // Validate cumulative caps without posting any monetary change.
 applyConfirmedRefund(order,{id:c.id,customerCents,supplierCents,deliveryRefunds:decision.deliveryRefunds,reason:c.reason});
 return {...c,approvedCents:customerCents,approvedDelivery:decision.deliveryRefunds,supplierCents,adminNote,status:"refund_pending"};
}
export function recordRefundSuccess(order:CommerceOrder,c:AftercareCase,paymentReference:string,actualCents:number,usedReferences:readonly string[]=[]){
 const total=(c.approvedCents??0)+deliveryTotal(c.approvedDelivery);
 linked(order,c);
 const reference=required(paymentReference);
 if(c.status==="completed"){
  if(c.paymentReference!==reference||total!==actualCents||!order.refunds.some(r=>r.id===c.id&&r.customerCents===c.approvedCents&&r.supplierCents===c.supplierCents&&deliveryFeeKeys.every(k=>(r.deliveryRefunds?.[k]??0)===(c.approvedDelivery?.[k]??0))))throw Error("重复退款凭证不一致");
  return {order,aftercare:c};
 }
 if(c.status!=="refund_pending"||total!==actualCents||c.approvedCents===undefined||c.supplierCents===undefined||usedReferences.includes(reference))throw Error("退款未审核、金额不符或凭证重复");
 if(deliveryFeeKeys.some(k=>(c.approvedDelivery?.[k]??0)>refundableDeliveryFees(order)[k]))throw Error("配送费退款超出当前履约规则，请重新审核");
 const next=applyConfirmedRefund(order,{id:c.id,customerCents:c.approvedCents,supplierCents:c.supplierCents,deliveryRefunds:c.approvedDelivery,reason:c.reason});
 return {order:next,aftercare:{...c,status:"completed" as const,paymentReference:reference}};
}
export function orderWithAftercareHold(order:CommerceOrder,cases:readonly AftercareCase[]):CommerceOrder{
 return {...order,openDispute:order.openDispute||cases.some(c=>c.orderId===order.id&&active(c))};
}
/** A candidate, not a posted statement. Persist with a unique transaction ID
 * and compare-and-swap the booked balance; never edit settled history. */
export function aftercareSettlementCandidate(order:CommerceOrder,cases:readonly AftercareCase[],now:string,bookedCents:number){
 const position=settlementPosition(orderWithAftercareHold(order,cases),now,bookedCents);
 return {...position,entry:position.availableCents===0?null:{orderId:order.id,providerId:order.price.providerId,currency:order.price.currency,amountCents:position.availableCents,kind:position.availableCents<0?"refund_adjustment" as const:"settlement" as const}};
}
