/** Contract between a verified, approved SKU agreement and future checkout.
 * No browser-local configuration is authorization. Drafts cannot create a purchase.
 * The caller must verify approval, stock, identity and current version transactionally.
 */
import {quoteProviderOrder} from "./provider-commerce";
import {quoteFulfillment,fulfillmentOrderTotals,fulfillmentServiceKeys,type FulfillmentAgreement,type FulfillmentServiceKey} from "./provider-fulfillment-pricing";
export type PurchaseAgreement = Readonly<{
 id:string;version:number;status:"draft"|"approved"|"retired";
 providerAccountId:string;supplierId:string;productId:string;skuId:string;
 warehouseId:string;warehouseKind:"platform"|"supplier"|"partner";
 mode:"platform"|"delegated";executorId:string;
 supplierCents:number;customerCents:number;
 rates:Readonly<Record<FulfillmentServiceKey,Readonly<{basis:"unit"|"order";sale:number;settlement:number}>>>;
}>;
export type PurchaseRequest=Readonly<{providerAccountId:string;supplierId:string;productId:string;skuId:string;quantity:number;expectedAgreementId:string;expectedVersion:number;availableQuantity:number;freightCents:number}>;
function amount(n:number){if(!Number.isSafeInteger(n)||n<0)throw Error("无效金额或数量");return n}
function nonempty(v:string){return typeof v==="string"&&!!v.trim()}
export function quoteApprovedPurchase(a:PurchaseAgreement,r:PurchaseRequest){
 if(a.status!=="approved"||a.id!==r.expectedAgreementId||a.version!==r.expectedVersion||!Number.isSafeInteger(a.version)||a.version<1||
 ![a.id,a.providerAccountId,a.supplierId,a.productId,a.skuId,a.warehouseId,a.executorId].every(nonempty)||
 a.providerAccountId!==r.providerAccountId||a.supplierId!==r.supplierId||a.productId!==r.productId||a.skuId!==r.skuId||
 !["platform","supplier","partner"].includes(a.warehouseKind)||!["platform","delegated"].includes(a.mode)||(a.mode==="platform")!==(a.executorId==="platform"))throw Error("履约配置未批准、已变化或不匹配");
 if(!amount(r.quantity)||r.quantity>amount(r.availableQuantity))throw Error("库存不足或数量无效");
 if(!amount(a.supplierCents)||amount(a.customerCents)<a.supplierCents)throw Error("商品价格无效");
 const price=quoteProviderOrder({kind:"preferred",providerId:a.providerAccountId,itemId:a.productId+":"+a.skuId,currency:"CNY",quantity:r.quantity,supplierUnitCents:a.supplierCents,rules:{item:{id:a.id,version:String(a.version),mode:"fixed",basisPoints:0,fixedCents:a.customerCents-a.supplierCents,fixedBasis:"unit"}}});
 const rates=Object.fromEntries(fulfillmentServiceKeys.map(k=>{const v=a.rates[k];if(!v)throw Error("缺少服务费规则");return [k,{basis:v.basis,saleUnitCents:v.sale,settlementUnitCents:v.settlement}]})) as FulfillmentAgreement["rates"];
 const fulfillment=quoteFulfillment(price,{id:a.id,version:String(a.version),warehouseId:a.warehouseId,providerId:a.providerAccountId,mode:a.mode,executorId:a.executorId,rates});
 const totals=fulfillmentOrderTotals(price,fulfillment),freightCents=amount(r.freightCents);
 return Object.freeze({schema:1 as const,agreementId:a.id,agreementVersion:a.version,supplierId:a.supplierId,productId:a.productId,skuId:a.skuId,warehouseId:a.warehouseId,warehouseKind:a.warehouseKind,executorId:a.executorId,mode:a.mode,price,fulfillment,freightCents,totalCents:amount(totals.customerCentsBeforeFreight+freightCents),allocation:Object.freeze(totals),...(fulfillment.serviceSettlementCents>0?{executorRefundPolicy:"proportional-cumulative-v1" as const}:{})});
}
export type ApprovedPurchaseSnapshot=ReturnType<typeof quoteApprovedPurchase>;
/** Identity matching only, not a standalone permission boundary. A caller must
 * additionally authorize the authenticated actor and its warehouse scope.
 */
export function matchesPurchaseExecutor(s:ApprovedPurchaseSnapshot,actor:{mode:"platform"|"delegated";id:string;warehouseId:string}){
 return s.mode===actor.mode&&s.executorId===actor.id&&s.warehouseId===actor.warehouseId;
}
