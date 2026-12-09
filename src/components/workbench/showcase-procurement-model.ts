import {quoteProviderOrder,deliveryFeeKeys,type DeliveryFeeKey,type DeliveryFees,type PriceSnapshot} from "@/lib/workbench/provider-commerce";
import {verifyPinnedOfficialAgreement} from "./provider-demo-official-agreement";
import type {ApprovedPurchaseSnapshot} from "@/lib/workbench/provider-purchase-agreement";
import type {DemoDeliveryTerms} from "./provider-demo-pricing";
import {selectedCatalogFixtures,type SelectedCatalogProduct} from "./showcase-selected-catalog-fixtures";
import {apparelWarehouse,historicalAftercareWarehouse,validWarehouse,type WarehouseAssignment} from "./provider-demo-warehouse";
export type PurchaseStatus="待支付"|"待发货"|"运输中"|"已完成"|"已关闭"|"售后中";
export type PurchaseCost={supplyPrice:number;inspection:number;packing:number;labeling:number;freight:number;quantity:number;country:string;total:number;currency:"CNY"};
export type PurchasePayment={id:string;method:"钱包余额"|"微信支付"|"支付宝"|"历史模拟采购";paidAt:string;amountCny:number;status:"模拟支付成功";demo:true};
export type ProviderPurchaseSnapshot={schema:1;applicationId:string;productId:string;skuId:string;price:PriceSnapshot;delivery:DemoDeliveryTerms;deliveryCents:number;totalCents:number;ownerMemberId:string;warehouse?:WarehouseAssignment;officialAgreement?:ApprovedPurchaseSnapshot};
/** Read the immutable order assignment. Compatibility is limited to exact
 * named demo lineage; other historical records stay read-only until confirmed. */
export function purchaseWarehouse(o:PurchaseFields&{id?:string;storeId?:string}):WarehouseAssignment|undefined{
 const s=o.providerPurchase;
 if(!s)return undefined;
 if(s.warehouse!==undefined)return validWarehouse(s.warehouse)?s.warehouse:undefined;
 if(s.applicationId!=="APPAREL-DEMO-CATALOG:DEMO-SUP-A"||s.price.providerId!=="SM-ENT-000001"||s.ownerMemberId!=="admin")return undefined;
 if(o.storeId==="SIM-ADMIN-01"&&/^SIM-AFTERCARE-DEMO-(PAY|SHIP|TRANSIT|DONE|CANCEL|SUPPLIER|RETURN|RECEIPT|REVIEW|REFUND|REFUNDED|REJECTED|PARTIAL)$/.test(o.id||"")&&s.productId==="SMYX-DEMO-001"&&o.purchaseId==="SIM-PURCHASE-"+o.id)return historicalAftercareWarehouse();
 if(/^SIM-APPAREL-ORDER-(01|03)-\d{3}$/.test(o.id||"")&&o.purchaseId==="SIM-PURCHASE-"+o.id)return apparelWarehouse(s.productId);
 return undefined;
}
/** The approved execution mode is separate from the stock warehouse owner.
 * Legacy orders preserve the original routing. Invalid pinned records fail closed.
 */
export function purchaseExecutor(o:PurchaseFields&{id?:string;storeId?:string}):"supplier"|"platform"|"partner"|undefined{
 const s=o.providerPurchase,w=purchaseWarehouse(o);
 if(!w||!s)return undefined;
 if(s.officialAgreement){try{verifyPinnedOfficialAgreement(s,s.price.quantity);return s.officialAgreement.warehouseKind==="partner"?"partner":s.officialAgreement.mode==="platform"?"platform":"supplier"}catch{return undefined}}
 return w.kind==="partner"?undefined:w.kind;
}
export function supplierMayFulfill(o:PurchaseFields&{id?:string;storeId?:string}){return purchaseExecutor(o)==="supplier";}
export function platformMayFulfill(o:PurchaseFields&{id?:string;storeId?:string}){return purchaseExecutor(o)==="platform";}
export type PurchaseServiceProgress=Partial<Record<DeliveryFeeKey,{status:"pending"|"completed";at:string}>>;
export const purchaseServiceLabels:Record<DeliveryFeeKey,string>={inspection:"质检",packing:"打包",labeling:"贴标",freight:"国际运费"};
export function initialPurchaseServices(at:string):PurchaseServiceProgress{return Object.fromEntries(deliveryFeeKeys.map(k=>[k,{status:"pending",at}]))}
export function purchaseDeliveryServiceState(o:PurchaseFields&{stage?:number;shippedAt?:string}):Record<DeliveryFeeKey,"pending"|"completed"|"unknown">{
 const shipped=Boolean(o.shippedAt)||(o.stage??0)>=3||["运输中","已完成"].includes(purchaseStatusOf(o));
 return Object.fromEntries(deliveryFeeKeys.map(k=>[k,shipped?"completed":o.purchaseServiceProgress?.[k]?.status??"unknown"])) as Record<DeliveryFeeKey,"pending"|"completed"|"unknown">;
}
export function purchaseDeliveryRefundLimit(o:PurchaseFields&{stage?:number;shippedAt?:string},fees:DeliveryFees):DeliveryFees{const state=purchaseDeliveryServiceState(o);return Object.fromEntries(deliveryFeeKeys.map(k=>[k,state[k]==="pending"?fees[k]:0])) as DeliveryFees}
export type PurchaseFields={purchaseServiceProgress?:PurchaseServiceProgress;providerPurchase?:ProviderPurchaseSnapshot;purchaseId?:string;purchaseAmountCny?:number;purchaseCreatedAt?:string;purchaseStatus?:PurchaseStatus;purchasePayment?:PurchasePayment;purchaseCost?:PurchaseCost;purchaseSupplier?:string;purchaseCompletedAt?:string};
export function quotePurchase(product:SelectedCatalogProduct,skuId:string,country:string,quantity:number):PurchaseCost|null{
 const sku=product.skus.find(s=>s.id===skuId);if(!sku||!Number.isSafeInteger(quantity)||quantity<1)return null;
 const fees=sku.serviceFees??product.serviceFees,shipping=(sku.shippingQuotes??product.shippingQuotes??[]).find(s=>s.country===country);
 if(product.quotationCurrency!=="CNY"||fees?.currency!=="CNY"||shipping?.currency!=="CNY"||fees.inspection==null||fees.packing==null||fees.labeling==null||shipping.freight==null)return null;
 const values=[sku.price,fees.inspection,fees.packing,fees.labeling,shipping.freight];if(values.some(v=>!Number.isFinite(v)||v<0)||sku.price<=0)return null;
 return {supplyPrice:sku.price,inspection:fees.inspection,packing:fees.packing,labeling:fees.labeling,freight:shipping.freight,quantity,country,total:Math.round(values.reduce((a,b)=>a+b,0)*quantity*100)/100,currency:"CNY"};
}
// Existing GitHub apparel fixtures only. Explicit demonstration history, never real payment evidence.
// Preserve actual local demo payment events and user changes. Do not touch the wallet ledger.
export function enrichApparelPurchase<T extends PurchaseFields&{id:string;stage:number;created:string;supplyProductId?:string;supplySkuId?:string;shippedAt?:string}>(o:T,country:string):T{
 if(!/^SIM-APPAREL-ORDER-(01|03)-\d{3}$/.test(o.id)||!o.purchaseId||o.purchaseStatus)return o;
 const product=selectedCatalogFixtures.find(p=>p.id===o.supplyProductId),cost=product&&quotePurchase(product,o.supplySkuId||"",country,1);
 if(!cost)return o;
 const amount=o.purchaseAmountCny??o.purchasePayment?.amountCny??cost.total;
 const created=o.purchaseCreatedAt||o.purchasePayment?.paidAt||o.created;
 const payment=o.purchasePayment??{id:o.purchaseId,method:"历史模拟采购" as const,paidAt:created,amountCny:amount,status:"模拟支付成功" as const,demo:true as const};
 const purchaseStatus:PurchaseStatus=o.stage>=4?"已完成":o.stage===3?"运输中":"待发货";
 return {...o,purchaseCreatedAt:created,purchaseAmountCny:amount,purchaseCost:amount===cost.total?cost:undefined,purchaseSupplier:product?.supplierName,purchasePayment:payment,purchaseStatus,...(purchaseStatus==="已完成"?{purchaseCompletedAt:o.shippedAt||created}:{})};
}
export function purchaseStatusOf(o:PurchaseFields):PurchaseStatus{
 if(o.purchaseStatus)return o.purchaseStatus;
 return o.purchasePayment?.status==="模拟支付成功"?"待发货":"待支付";
}

/** Validate the exact checkout snapshot before writing the pending purchase or
 * charging the existing demo wallet. Never reconstruct a new price at payment.
 * This intentionally accepts only the currently supported legacy delivery
 * contract; new fulfillment agreements need the multi-party ledger adapter.
 */
export function validateProviderCheckout(s:ProviderPurchaseSnapshot,cost:PurchaseCost,context:{organizationId:string;memberId:string;productId:string;skuId:string;country:string;quantity:number}){
 const fail=()=>{throw Error("采购成交快照不一致，请重新核对商品、仓库及价格")};
 const money=(n:number)=>{const x=Math.round(n*100);if(!Number.isFinite(n)||!Number.isSafeInteger(x)||x<0||Math.abs(n*100-x)>0.000001)fail();return x};
 if(!s||s.schema!==1||s.ownerMemberId!==context.memberId||s.productId!==context.productId||s.skuId!==context.skuId||!s.applicationId||!validWarehouse(s.warehouse)||s.price.kind!=="preferred"||s.price.providerId!==context.organizationId||s.price.currency!=="CNY"||cost.currency!=="CNY"||!Number.isSafeInteger(context.quantity)||context.quantity<1||cost.quantity!==context.quantity||s.price.quantity!==context.quantity||cost.country!==context.country||s.delivery.country!==context.country)fail();
 const p=quoteProviderOrder({kind:"preferred",providerId:s.price.providerId,itemId:s.price.itemId,currency:s.price.currency,quantity:s.price.quantity,supplierUnitCents:s.price.supplierUnitCents,rules:{item:s.price.rule}});
 if(p.ruleVersion!==s.price.ruleVersion||p.ruleId!==s.price.ruleId||p.supplierCents!==s.price.supplierCents||p.customerCents!==s.price.customerCents||p.platformDifferenceCents!==s.price.platformDifferenceCents||p.customerCents!==money(cost.supplyPrice)*context.quantity)fail();
 if(![s.delivery.warehouseCountry,s.delivery.method,s.delivery.transitDays].every(x=>typeof x==="string"&&x.trim()))fail();
 const pairs=[[s.delivery.inspectionCents,cost.inspection],[s.delivery.packingCents,cost.packing],[s.delivery.labelingCents,cost.labeling],[s.delivery.freightCents,cost.freight]];
 if(pairs.some(([c,v])=>!Number.isSafeInteger(c)||c<0||c!==money(v)))fail();
 const delivery=pairs.reduce((n,[c])=>n+c,0)*context.quantity;
 if(!Number.isSafeInteger(delivery)||!Number.isSafeInteger(p.customerCents+delivery)||s.deliveryCents!==delivery||s.totalCents!==p.customerCents+delivery||s.totalCents!==money(cost.total)||s.totalCents<=0)fail();
 return s;
}

/** Existing procurement row is the only source of truth. No inferred supplier
 * from product names, no pre-existing apparel fixture treated as a new provider order. */
export function isPaidProviderPurchase(o:PurchaseFields&{supplyProductId?:string;supplySkuId?:string},org:string,member:string){
 const s=o.providerPurchase,p=o.purchasePayment;
 if(!s||!p||s.schema!==1||s.ownerMemberId!==member||s.price.kind!=="preferred"||s.price.providerId!==org||s.price.currency!=="CNY"||
  !o.purchaseId||p.id!==o.purchaseId||p.status!=="模拟支付成功"||p.demo!==true||s.productId!==o.supplyProductId||s.skuId!==o.supplySkuId)return false;
 const cost=o.purchaseCost;
 return !!(cost&&cost.currency==="CNY"&&cost.quantity===s.price.quantity&&cost.country===s.delivery.country&&
 Number.isSafeInteger(s.totalCents)&&s.totalCents>0&&Number.isSafeInteger(s.deliveryCents)&&s.deliveryCents>=0&&s.price.customerCents+s.deliveryCents===s.totalCents&&
 Math.round(cost.total*100)===s.totalCents&&Math.round((o.purchaseAmountCny??-1)*100)===s.totalCents&&Math.round(p.amountCny*100)===s.totalCents);
}

/** Compatibility ONLY for the repository's named apparel sales demo.
 * The catalog explicitly contains supplier demonstration quotes; preserve the
 * historical buyer amount with a zero-markup demo rule, never infer real costs.
 * No new payment, wallet entry, supplier approval or external order is created. */
export function linkHistoricalApparelDemo<T extends PurchaseFields&{id:string;storeId:string;productId:string;sku:string;stage:number;origin:string;fulfillmentSource?:string;supplyProductId?:string;supplySkuId?:string}>(o:T,org:string,member:string,country:string):T{
 if(org!=="SM-ENT-000001"||member!=="admin"||o.providerPurchase||o.fulfillmentSource!=="硕米优选"||o.origin!=="shuomi")return o;
 const m=/^SIM-APPAREL-ORDER-(01|03)-(\d{3})$/.exec(o.id);
 if(!m||o.storeId!=="SIM-ADMIN-"+m[1]||o.purchaseId!=="SIM-PURCHASE-"+o.id)return o;
 const n=Number(m[2]),pid=m[1]==="01"?"SMYX-DEMO-001":"SMYX-DEMO-002";
 if(n<1||n>(m[1]==="01"?8:4)||country!==(m[1]==="01"?"美国":"英国")||o.supplyProductId!==pid||o.productId!=="SIM-SHEIN-ADMIN-"+m[1]+"-"+pid)return o;
 const product=selectedCatalogFixtures.find(p=>p.id===pid),sku=product?.skus[(n-1)%4];
 const p=o.purchasePayment,c=o.purchaseCost;
 if(!product||!sku||sku.id!==o.supplySkuId||sku.id!==o.sku||o.purchaseSupplier!==product.supplierName||!p||p.method!=="历史模拟采购"||p.id!==o.purchaseId||p.demo!==true||p.status!=="模拟支付成功"||!Number.isFinite(Date.parse(p.paidAt))||!c||!["待发货","运输中","已完成"].includes(purchaseStatusOf(o)))return o;
 const expected=quotePurchase(product,sku.id,country,1);
 if(!expected||Object.keys(expected).some(k=>expected[k as keyof PurchaseCost]!==c[k as keyof PurchaseCost])||o.purchaseAmountCny!==expected.total||p.amountCny!==expected.total)return o;
 const shipping=(sku.shippingQuotes??product.shippingQuotes??[]).find(x=>x.country===country);
 if(!shipping?.transitDays||!shipping.method||!product.warehouseCountry)return o;
 const price=quoteProviderOrder({kind:"preferred",providerId:org,itemId:pid+":"+sku.id,currency:"CNY",quantity:1,supplierUnitCents:Math.round(c.supplyPrice*100),rules:{item:{id:"APPAREL-DEMO-CATALOG-ZERO-MARKUP",version:product.version,mode:"percent",basisPoints:0,fixedCents:0,fixedBasis:"unit"}}});
 const delivery={warehouseCountry:product.warehouseCountry,country,inspectionCents:Math.round(c.inspection*100),packingCents:Math.round(c.packing*100),labelingCents:Math.round(c.labeling*100),freightCents:Math.round(c.freight*100),method:shipping.method,transitDays:shipping.transitDays};
 const deliveryCents=delivery.inspectionCents+delivery.packingCents+delivery.labelingCents+delivery.freightCents,totalCents=Math.round(c.total*100);
 if(price.customerCents+deliveryCents!==totalCents)return o;
 return {...o,providerPurchase:{schema:1,applicationId:"APPAREL-DEMO-CATALOG:"+product.supplierId,productId:pid,skuId:sku.id,price,delivery,deliveryCents,totalCents,ownerMemberId:"admin",warehouse:apparelWarehouse(pid)}};
}

/** Explicit zero-markup demonstration offer for the repository's fixed catalog.
 * Never use this rule for provider-submitted or non-demo transactions. */
export function fixedCatalogDemoSnapshot(org:string,member:string,productId:string,skuId:string,country:string,quantity:number):ProviderPurchaseSnapshot|null{
 if(org!=="SM-ENT-000001"||member!=="admin")return null;
 const product=selectedCatalogFixtures.find(p=>p.id===productId),sku=product?.skus.find(s=>s.id===skuId);
 if(!product||!sku||!Number.isSafeInteger(quantity)||quantity<(sku.moq??product.moq)||quantity>sku.stock)return null;
 const cost=quotePurchase(product,skuId,country,quantity),shipping=(sku.shippingQuotes??product.shippingQuotes??[]).find(x=>x.country===country);
 if(!cost||!shipping?.transitDays||!shipping.method||!product.warehouseCountry)return null;
 const price=quoteProviderOrder({kind:"preferred",providerId:org,itemId:productId+":"+skuId,currency:"CNY",quantity,supplierUnitCents:Math.round(cost.supplyPrice*100),rules:{item:{id:"APPAREL-DEMO-CATALOG-ZERO-MARKUP",version:product.version,mode:"percent",basisPoints:0,fixedCents:0,fixedBasis:"unit"}}});
 const delivery={warehouseCountry:product.warehouseCountry,country,inspectionCents:Math.round(cost.inspection*100),packingCents:Math.round(cost.packing*100),labelingCents:Math.round(cost.labeling*100),freightCents:Math.round(cost.freight*100),method:shipping.method,transitDays:shipping.transitDays};
 const deliveryCents=(delivery.inspectionCents+delivery.packingCents+delivery.labelingCents+delivery.freightCents)*quantity,totalCents=Math.round(cost.total*100);
 return price.customerCents+deliveryCents===totalCents?{schema:1,applicationId:"APPAREL-DEMO-CATALOG:"+product.supplierId,productId,skuId,price,delivery,deliveryCents,totalCents,ownerMemberId:member,warehouse:apparelWarehouse(productId)}:null;
}
