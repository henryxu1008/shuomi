/** Canonical calculation for external warehouse stock. No opening fixture stock:
 * only accepted independent inbound receipts are supply. No mutation or authorization.
 */
export type PartnerReceipt=Readonly<{id:string;warehouseId:string;supplierId:string;productId:string;skuId:string;reference:string;status:"待验收"|"已验收"|"已驳回";quantity:number;received?:number;accepted?:number}>;
export type PartnerStockScope=Readonly<{warehouseId:string;supplierId:string;productId:string;skuId:string}>;
export type PartnerStockOrder=Readonly<PartnerStockScope&{storeId:string;orderId:string;purchaseId:string;quantity:number;state:"pending_payment"|"paid"|"shipped"|"cancelled"|"refunded_before_shipping";paid:boolean;refundedGoodsFully:boolean}>;
export type PartnerReturn=Readonly<PartnerStockScope&{id:string;storeId:string;orderId:string;purchaseId:string;received:number;sellable:number;requestedQuantity:number;confirmed:boolean}>;
const match=(a:PartnerStockScope,b:PartnerStockScope)=>a.warehouseId===b.warehouseId&&a.supplierId===b.supplierId&&a.productId===b.productId&&a.skuId===b.skuId;
const orderKey=(o:{storeId:string;orderId:string;purchaseId:string})=>JSON.stringify([o.storeId,o.orderId,o.purchaseId]);
const text=(s:string)=>typeof s==="string"&&!!s.trim()&&s.length<=200;
const count=(n:number)=>{if(!Number.isSafeInteger(n)||n<0)throw Error("合作仓数量异常");return n};
const add=(a:number,b:number)=>count(a+b);
export function partnerStockPosition(scope:PartnerStockScope,receipts:readonly PartnerReceipt[],orders:readonly PartnerStockOrder[],returns:readonly PartnerReturn[],exclude?:{storeId:string;orderId:string;purchaseId:string}){
 if(![scope.warehouseId,scope.supplierId,scope.productId,scope.skuId].every(text))throw Error("合作仓库存范围异常");
 let accepted=0,incoming=0,reserved=0,outbound=0,returned=0;
 const receiptIds=new Set<string>(),references=new Set<string>();
 for(const r of receipts){
  const ref=JSON.stringify([r.supplierId,r.reference,r.skuId]);
  if(![r.id,r.warehouseId,r.supplierId,r.productId,r.skuId,r.reference].every(text)||receiptIds.has(r.id)||references.has(ref)||!count(r.quantity)||r.quantity>100000)throw Error("合作仓入库来源重复或异常");
  receiptIds.add(r.id);references.add(ref);
  if(r.status==="待验收"){if(r.received!==undefined||r.accepted!==undefined)throw Error("待验收凭证不得计入库存");if(match(scope,r))incoming=add(incoming,r.quantity);continue}
  if(!["已验收","已驳回"].includes(r.status)||count(r.received!)>r.quantity||count(r.accepted!)>r.received!||(r.status==="已验收")!==(r.accepted!>0))throw Error("入库验收数量异常");
  if(match(scope,r))accepted=add(accepted,r.accepted!);
 }
 const seen=new Map<string,PartnerStockOrder>();
 for(const o of orders){
  const key=orderKey(o);
  if(![o.storeId,o.orderId,o.purchaseId,o.warehouseId,o.supplierId,o.productId,o.skuId].every(text)||seen.has(key)||!count(o.quantity)||typeof o.paid!=="boolean"||typeof o.refundedGoodsFully!=="boolean"||!["pending_payment","paid","shipped","cancelled","refunded_before_shipping"].includes(o.state)||(["paid","shipped","refunded_before_shipping"].includes(o.state)&&!o.paid)||o.state==="pending_payment"&&o.paid||o.state==="refunded_before_shipping"&&!o.refundedGoodsFully||o.state==="cancelled"&&o.paid&&!o.refundedGoodsFully)throw Error("合作仓采购来源异常");
  seen.set(key,o);
  if(!match(scope,o))continue;
  if(o.state==="shipped")outbound=add(outbound,o.quantity);
  else if((o.state==="pending_payment"||o.state==="paid")&&(!exclude||key!==orderKey(exclude)))reserved=add(reserved,o.quantity);
 }
 const returnIds=new Set<string>(),receivedByOrder=new Map<string,number>();
 for(const r of returns){
  const key=orderKey(r),o=seen.get(key);
  if(!text(r.id)||returnIds.has(r.id)||!o||o.state!=="shipped"||!match(o,r)||r.confirmed!==true||count(r.sellable)>count(r.received)||r.received>count(r.requestedQuantity))throw Error("合作仓退货凭证异常");
  returnIds.add(r.id);
  const received=add(receivedByOrder.get(key)??0,r.received);
  if(received>o.quantity)throw Error("累计退货超过原订单");
  receivedByOrder.set(key,received);
  if(match(scope,r))returned=add(returned,r.sellable);
 }
 const onHand=accepted+returned-outbound;
 if(!Number.isSafeInteger(onHand)||onHand<0||reserved>onHand)throw Error("合作仓库存不足或账实不一致");
 return {opening:0,accepted,returned,outbound,adjustments:0,onHand,reserved,available:onHand-reserved,incoming,valid:true};
}
