/**
 * Provider commerce calculation foundation. Pure domain functions, not a payment
 * adapter, persistence layer, or authorization boundary. All amounts are integer
 * minor units of the order currency; rates are basis points (2000 = 20%).
 */
export type ProviderKind = "preferred" | "ecology";
export type MarkupRule = Readonly<{
  id: string;
  version: string;
  mode: "percent" | "fixed" | "mixed";
  basisPoints: number;
  fixedCents: number;
  fixedBasis: "unit" | "order";
}>;
export type PricingRules = Readonly<{
  platform?: MarkupRule;
  provider?: MarkupRule;
  item?: MarkupRule;
}>;
export type PriceSnapshot = Readonly<{
  kind: ProviderKind;
  providerId: string;
  itemId: string;
  currency: string;
  quantity: number;
  supplierUnitCents: number;
  supplierCents: number;
  customerCents: number;
  platformDifferenceCents: number;
  ruleId: string;
  ruleVersion: string;
  rule: MarkupRule;
}>;
function unsigned(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 0) throw Error(label + "必须为非负安全整数");
  return value;
}
function safe(value: number): number {
  if (!Number.isSafeInteger(value)) throw Error("金额超出安全计算范围");
  return value;
}
export function resolveProviderMarkup(rules: PricingRules): MarkupRule {
  const rule = rules.item ?? rules.provider ?? rules.platform;
  if (!rule) throw Error("缺少已确认的平台定价规则");
  if (!rule.id.trim() || !rule.version.trim() || !["percent","fixed","mixed"].includes(rule.mode) ||
      !["unit","order"].includes(rule.fixedBasis)) throw Error("无效定价规则");
  unsigned(rule.basisPoints,"加价比例");
  unsigned(rule.fixedCents,"固定加价");
  return {...rule};
}
export function quoteProviderOrder(input: {
  kind: ProviderKind; providerId: string; itemId: string; currency: string;
  quantity: number; supplierUnitCents: number; rules: PricingRules;
}): PriceSnapshot {
  if (!["preferred","ecology"].includes(input.kind) || !input.providerId.trim() ||
      !input.itemId.trim() || !/^[A-Z]{3}$/.test(input.currency)) throw Error("缺少有效的服务商、商品或币种");
  const quantity = unsigned(input.quantity,"数量");
  if (!quantity) throw Error("数量必须大于零");
  const supplierUnitCents = unsigned(input.supplierUnitCents,"结算单价");
  const rule = resolveProviderMarkup(input.rules);
  const supplierCents = safe(supplierUnitCents * quantity);
  // Round percentage once on the per-unit quote, so displayed unit price
  // multiplied by quantity equals the charged total.
  const unitPercent = rule.mode === "fixed" ? 0 :
    Math.floor(safe(safe(supplierUnitCents * rule.basisPoints) + 5000) / 10000);
  const percentage = safe(unitPercent * quantity);
  const fixed = rule.mode === "percent" ? 0 :
    safe(rule.fixedCents * (rule.fixedBasis === "unit" ? quantity : 1));
  const platformDifferenceCents = safe(percentage + fixed);
  return Object.freeze({
    kind:input.kind,providerId:input.providerId,itemId:input.itemId,currency:input.currency,
    quantity,supplierUnitCents,supplierCents,platformDifferenceCents,
    customerCents:safe(supplierCents+platformDifferenceCents),
    ruleId:rule.id,ruleVersion:rule.version,rule:Object.freeze(rule),
  });
}
/** Explicit allowlist; never serialize the internal snapshot to a buyer. */
export function buyerPrice(price: PriceSnapshot) {
  return {itemId:price.itemId,currency:price.currency,quantity:price.quantity,totalCents:price.customerCents};
}
export const deliveryFeeKeys=["inspection","packing","labeling","freight"] as const;
export type DeliveryFeeKey=typeof deliveryFeeKeys[number];
export type DeliveryFees=Readonly<Record<DeliveryFeeKey,number>>;
export const emptyDeliveryFees=():DeliveryFees=>({inspection:0,packing:0,labeling:0,freight:0});
export function deliveryTotal(fees?:DeliveryFees){return deliveryFeeKeys.reduce((n,k)=>safe(n+unsigned(fees?.[k]??0,"配送费")),0)}
export type ConfirmedRefund = Readonly<{
  id: string;
  customerCents: number;
  supplierCents: number;
  deliveryRefunds?:DeliveryFees;
  reason: string;
}>;
export type CommerceOrder = Readonly<{
  id: string;
  price: PriceSnapshot;
  paid: boolean;
  fulfillment: "pending" | "completed";
  /** ISO timestamp with timezone, agreed aftersales eligibility boundary. */
  eligibleAt: string | null;
  openDispute: boolean;
  refunds: readonly ConfirmedRefund[];
  deliveryFees?:DeliveryFees;
  /** Optional purchase policy: only fees verified as not incurred may be refunded. */
  deliveryRefundLimit?:DeliveryFees;
  deliveryServiceState?:Readonly<Record<DeliveryFeeKey,"pending"|"completed"|"unknown">>;
}>;
export function remainingDeliveryFees(order:CommerceOrder):DeliveryFees{
 const original=order.deliveryFees??emptyDeliveryFees();
 const remaining={...original};
 for(const k of deliveryFeeKeys){
  unsigned(original[k],"原配送费");
  for(const r of order.refunds)remaining[k]=safe(remaining[k]-unsigned(r.deliveryRefunds?.[k]??0,"配送退款"));
  if(remaining[k]<0)throw Error("累计配送退款超过原始费用："+k);
 }
 return remaining;
}
export function refundableDeliveryFees(order:CommerceOrder):DeliveryFees{const left=remainingDeliveryFees(order);return Object.fromEntries(deliveryFeeKeys.map(k=>[k,Math.min(left[k],order.deliveryRefundLimit?.[k]??left[k])])) as DeliveryFees}
export function totalRefundableCustomerCents(order:CommerceOrder){return safe(orderAmounts(order).customerCents+deliveryTotal(refundableDeliveryFees(order)))}
export function totalRemainingCustomerCents(order:CommerceOrder){return safe(orderAmounts(order).customerCents+deliveryTotal(remainingDeliveryFees(order)))}
export function orderAmounts(order: CommerceOrder) {
  const customerRefundCents=order.refunds.reduce((n,r)=>safe(n+unsigned(r.customerCents,"退款金额")),0);
  const supplierDeductionCents=order.refunds.reduce((n,r)=>safe(n+unsigned(r.supplierCents,"供货款扣减")),0);
  if(customerRefundCents>order.price.customerCents || supplierDeductionCents>order.price.supplierCents)
    throw Error("累计退款或扣减超过原订单金额");
  const customerCents=order.price.customerCents-customerRefundCents;
  const supplierCents=order.price.supplierCents-supplierDeductionCents;
  return {customerRefundCents,supplierDeductionCents,customerCents,supplierCents,
    platformDifferenceCents:customerCents-supplierCents};
}
/** Apply only a confirmed refund. Responsibility allocation is explicit, not guessed.
 * Retrying the same refund ID is harmless; conflicting reuse must be rejected.
 */
export function applyConfirmedRefund(order: CommerceOrder, refund: ConfirmedRefund): CommerceOrder {
  if (!order.paid || !refund.id.trim() || !refund.reason.trim() || !safe(unsigned(refund.customerCents,"退款金额")+deliveryTotal(refund.deliveryRefunds)))
    throw Error("仅已支付订单可记录有凭证的有效退款");
  unsigned(refund.supplierCents,"供货款扣减");
  if(refund.supplierCents>refund.customerCents) throw Error("赔偿及额外费用需独立核算");
  const previous=order.refunds.find(r=>r.id===refund.id);
  if(previous){
    if(previous.customerCents!==refund.customerCents || previous.supplierCents!==refund.supplierCents ||
       previous.reason!==refund.reason||deliveryFeeKeys.some(k=>(previous.deliveryRefunds?.[k]??0)!==(refund.deliveryRefunds?.[k]??0))) throw Error("退款编号已存在且内容不一致");
    return order;
  }
  const next={...order,refunds:[...order.refunds,Object.freeze({...refund})]};
  orderAmounts(next);remainingDeliveryFees(next);
  return next;
}
export function settlementEligible(order: CommerceOrder, now: string): boolean {
  if(!order.paid || order.fulfillment!=="completed" || order.openDispute || !order.eligibleAt) return false;
  const boundary=Date.parse(order.eligibleAt), at=Date.parse(now);
  return /(?:Z|[+-]\d{2}:\d{2})$/.test(order.eligibleAt) &&
    /(?:Z|[+-]\d{2}:\d{2})$/.test(now) && Number.isFinite(boundary) && Number.isFinite(at) && at>=boundary;
}
/** Compare net supplier liability with previously booked immutable statement lines.
 * Negative differences are adjustment entries, never edits to old statements.
 * Caller must atomically reserve entries and verify authorization/payment server-side.
 */
export function settlementPosition(order: CommerceOrder, now: string, bookedCents: number) {
  unsigned(bookedCents,"已入账结算金额");
  if(bookedCents>order.price.supplierCents) throw Error("历史结算金额超过原订单");
  const net=orderAmounts(order).supplierCents;
  const delta=net-bookedCents;
  const eligible=settlementEligible(order,now);
  return {
    eligible,
    netSupplierCents:net,
    availableCents:delta<0?delta:eligible?delta:0,
    heldCents:!eligible?Math.max(0,delta):0,
  };
}
