import type {PriceSnapshot} from "@/lib/workbench/provider-commerce";
import type {DemoDeliveryTerms} from "./provider-demo-pricing";
import {selectedCatalogFixtures,type SelectedCatalogProduct} from "./showcase-selected-catalog-fixtures";
export type PurchaseStatus="待支付"|"待发货"|"运输中"|"已完成"|"已关闭"|"售后中";
export type PurchaseCost={supplyPrice:number;inspection:number;packing:number;labeling:number;freight:number;quantity:number;country:string;total:number;currency:"CNY"};
export type PurchasePayment={id:string;method:"微信支付"|"支付宝"|"历史模拟采购";paidAt:string;amountCny:number;status:"模拟支付成功";demo:true};
export type ProviderPurchaseSnapshot={schema:1;applicationId:string;productId:string;skuId:string;price:PriceSnapshot;delivery:DemoDeliveryTerms;deliveryCents:number;totalCents:number;ownerMemberId:string};
export type PurchaseFields={providerPurchase?:ProviderPurchaseSnapshot;purchaseId?:string;purchaseAmountCny?:number;purchaseCreatedAt?:string;purchaseStatus?:PurchaseStatus;purchasePayment?:PurchasePayment;purchaseCost?:PurchaseCost;purchaseSupplier?:string;purchaseCompletedAt?:string};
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
