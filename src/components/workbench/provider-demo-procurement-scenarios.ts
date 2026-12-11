"use client";
import {aftercareKey,aftercareChanged,readAftercare,snapshot,type DemoCase} from "./provider-demo-aftercare";
import {fixedCatalogDemoSnapshot,quotePurchase,initialPurchaseServices,purchaseDeliveryRefundLimit,type PurchaseStatus} from "./showcase-procurement-model";
import {historicalAftercareWarehouse} from "./provider-demo-warehouse";
import {apparelDemoEntries} from "./showcase-apparel-sales-demo";
import {buildAdminStoreSyncDemo} from "./stores/store-product-snapshot-demo";
import type {ShowcaseUploadTask} from "./listing/showcase-upload-tasks";
import type {Order} from "./stores/showcase-order-demo";
import {requestAftercare,supplierRespond,submitReturn,confirmReturn,decideAftercare,recordRefundSuccess,type AftercareStatus} from "@/lib/workbench/provider-aftercare";
import {deliveryTotal,deliveryFeeKeys,type CommerceOrder,type DeliveryFees} from "@/lib/workbench/provider-commerce";

export const procurementDemoSeedKey="shuomi:procurement-aftercare-scenarios-v1:SM-ENT-000001:admin";
const plans:readonly {code:string;status:PurchaseStatus;caseStatus?:AftercareStatus;partial?:boolean}[]=[
 {code:"PAY",status:"待支付"},{code:"SHIP",status:"待发货"},{code:"TRANSIT",status:"运输中"},{code:"DONE",status:"已完成"},{code:"CANCEL",status:"已关闭"},
 {code:"SUPPLIER",status:"待发货",caseStatus:"supplier_pending"},
 {code:"RETURN",status:"已完成",caseStatus:"return_pending"},
 {code:"RECEIPT",status:"已完成",caseStatus:"receipt_pending"},
 {code:"REVIEW",status:"已完成",caseStatus:"admin_pending"},
 {code:"REFUND",status:"已完成",caseStatus:"refund_pending"},
 {code:"REFUNDED",status:"已完成",caseStatus:"completed"},
 {code:"REJECTED",status:"已完成",caseStatus:"rejected"},
 {code:"PARTIAL",status:"已完成",caseStatus:"completed",partial:true}
];
/** One-time, append-only browser demo setup. All samples originate from a
 * repository-backed listing, use the same purchase price calculation, and
 * advance through the actual pure aftercare state machine. No wallet writes. */
export async function seedProcurementAftercareScenarios(org:string,member:string,observedTasks?:readonly ShowcaseUploadTask[]){
 if(org!=="SM-ENT-000001"||member!=="admin"||!navigator.locks?.request||localStorage.getItem(procurementDemoSeedKey))return false;
 const e=apparelDemoEntries(org,member).find(x=>x.store.id==="SIM-ADMIN-01");if(!e)return false;
 const listing=buildAdminStoreSyncDemo(org,e.store.id,e.store.platformStoreId!,observedTasks?.filter(task=>task.organizationId===org&&task.memberId===member))?.rows.find(x=>x.platformProductId===e.platformProductId&&x.platformStatus==="模拟已上架");
 if(!listing)return false;
 const key="shuomi:demo-orders:"+org+":"+e.store.id;
 return navigator.locks.request(aftercareKey+":write",()=>navigator.locks.request(key+":write",()=>{
  if(localStorage.getItem(procurementDemoSeedKey))return false;
  const oldOrders=localStorage.getItem(key),oldCases=localStorage.getItem(aftercareKey);
  const rows=JSON.parse(oldOrders||"[]") as Order[],cases=readAftercare({organizationId:org,memberId:member});
  if(!Array.isArray(rows)||rows.some(o=>!o||o.storeId!==e.store.id))throw Error("演示采购来源格式异常，未生成样本");
  const added:Order[]=[],addedCases:DemoCase[]=[];
  const clock=Date.now(),at=(minutesAgo:number)=>new Date(clock-minutesAgo*60000).toISOString(),now=at(0);
  // Explicitly simulated chronology, not external platform timestamps.
  for(const [i,plan] of plans.entries()){
   const sku=e.product.skus[i%e.product.skus.length],id="SIM-AFTERCARE-DEMO-"+plan.code,purchaseId="SIM-PURCHASE-"+id;
   if(rows.some(r=>r.id===id||r.purchaseId===purchaseId)||cases.some(c=>c.id==="AF-DEMO-SCENARIO-"+plan.code||c.orderId===purchaseId))throw Error("演示编号已存在，保留现有记录，不重复生成");
   // The existing platform sale representation is one item per order.
   const cost=quotePurchase(e.product,sku.id,"美国",1),providerPurchase=fixedCatalogDemoSnapshot(org,member,e.product.id,sku.id,"美国",1);
   if(!cost||!providerPurchase)throw Error("演示商品报价不完整");
   // First simulate a sale of the existing listing and synchronize its
   // platform order to the one canonical store order record. Then simulate
   // procurement creation, payment, dispatch and receipt in sequence.
   const sale:Order={id,storeId:e.store.id,productId:listing.platformProductId,sku:sku.id,name:e.product.name,image:sku.images?.[0],origin:"shuomi",amount:e.plan.price,created:at(180),stage:0,fulfillmentSource:"硕米优选",supplyProductId:e.product.id,supplySkuId:sku.id,demoSaleSync:{kind:"SHEIN_DEMO",listingReceiptId:e.receiptId,syncedAt:at(179)}};
   let o:Order={...sale,purchaseId,purchaseCreatedAt:at(120),purchaseStatus:"待支付",purchaseAmountCny:cost.total,purchaseCost:cost,purchaseSupplier:e.product.supplierName,providerPurchase:{...providerPurchase,warehouse:historicalAftercareWarehouse()}};
   if(plan.status==="已关闭")o={...o,purchaseStatus:"已关闭"};
   else if(plan.status!=="待支付"){
    o={...o,stage:1,purchaseStatus:"待发货",purchaseServiceProgress:initialPurchaseServices(at(90)),purchasePayment:{id:purchaseId,method:"支付宝",paidAt:at(90),amountCny:cost.total,status:"模拟支付成功",demo:true}};
    if(plan.status==="运输中"||plan.status==="已完成"){
     o={...o,stage:3,purchaseStatus:"运输中",purchaseServiceProgress:Object.fromEntries(deliveryFeeKeys.map(k=>[k,{status:"completed",at:at(60)}])),carrier:"演示物流",trackingNumber:"SIM-OUTBOUND-"+plan.code,shippedAt:at(60),platformSync:"模拟同步成功"};
     if(plan.status==="已完成")o={...o,stage:4,purchaseStatus:"已完成",purchaseCompletedAt:at(30)};
    }
   }
   added.push(o);
   if(!plan.caseStatus)continue;
   const p=providerPurchase,deliveryFees:DeliveryFees={inspection:p.delivery.inspectionCents,packing:p.delivery.packingCents,labeling:p.delivery.labelingCents,freight:p.delivery.freightCents};
   const order:CommerceOrder={id:purchaseId,price:p.price,paid:true,fulfillment:plan.status==="已完成"?"completed":"pending",eligibleAt:null,openDispute:false,refunds:[],deliveryFees,deliveryRefundLimit:purchaseDeliveryRefundLimit(o,deliveryFees)};
   const returning=["return_pending","receipt_pending","admin_pending","refund_pending","completed"].includes(plan.caseStatus)&&!plan.partial;
   const requestedCents=plan.partial?Math.floor(p.price.customerCents/2):p.price.customerCents;
   const requestedDelivery=plan.caseStatus==="supplier_pending"?purchaseDeliveryRefundLimit(o,deliveryFees):undefined;
   let c=requestAftercare(order,[],{id:"AF-DEMO-SCENARIO-"+plan.code,kind:returning?"return_refund":"refund",returnQuantity:returning?1:undefined,reason:plan.partial?"演示：部分商品款补偿":"演示：采购售后流程",requestedCents,requestedDelivery});
   if(plan.caseStatus!=="supplier_pending")c=supplierRespond(c,plan.caseStatus!=="rejected","演示供货商处理意见",returning?{recipient:"演示退货仓",phone:"DEMO-ONLY",address:"演示退货地址（非实际收货地址）"}:undefined);
   if(returning&&plan.caseStatus!=="return_pending")c=submitReturn(c,"SIM-RETURN-"+plan.code,"演示物流","演示退货");
   if(returning&&!["return_pending","receipt_pending"].includes(plan.caseStatus))c=confirmReturn(c,true,"演示确认收货");
   if(plan.caseStatus==="rejected")c=decideAftercare(order,c,{approved:false,customerCents:0,supplierCents:0,note:"演示审核驳回"});
   if(["refund_pending","completed"].includes(plan.caseStatus))c=decideAftercare(order,c,{approved:true,customerCents:requestedCents,supplierCents:requestedCents,deliveryRefunds:requestedDelivery,note:"演示：供货商承担商品款，配送费独立核算"});
   let net=order;
   if(plan.caseStatus==="completed"){const result=recordRefundSuccess(order,c,"REFUND-DEMO-"+c.id,requestedCents+deliveryTotal(requestedDelivery));c=result.aftercare;net=result.order}
   if(c.status!==plan.caseStatus)throw Error("演示售后状态不一致");
   addedCases.push({...c,source:{kind:"preferred",id:purchaseId,storeId:e.store.id,originalId:id},createdAt:at(20),snapshot:snapshot(net),...(c.tracking?{returnedAt:at(15)}:{}),...(c.status==="completed"?{refundAt:now}:{})});
  }
  // Both stores are under their existing write locks; restore the old values on failure.
  try{localStorage.setItem(key,JSON.stringify([...rows,...added]));localStorage.setItem(aftercareKey,JSON.stringify([...cases,...addedCases]));localStorage.setItem(procurementDemoSeedKey,"1")}
  catch(error){if(oldOrders===null)localStorage.removeItem(key);else localStorage.setItem(key,oldOrders);if(oldCases===null)localStorage.removeItem(aftercareKey);else localStorage.setItem(aftercareKey,oldCases);throw error}
  window.dispatchEvent(new Event("shuomi:demo-orders-updated"));window.dispatchEvent(new Event(aftercareChanged));return true;
 }));
}
