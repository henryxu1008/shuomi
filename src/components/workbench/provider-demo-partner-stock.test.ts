import {beforeEach,describe,expect,it,vi} from "vitest";
import {partnerInboundKey,readPartnerStockProjection,syncPartnerStockProjection,partnerStockProjectionKey} from "./provider-demo-partner-stock";
import {fixedCatalogDemoSnapshot} from "./showcase-procurement-model";
import {quoteApprovedPurchase,type PurchaseAgreement} from "@/lib/workbench/provider-purchase-agreement";
const {cases,commerce}=vi.hoisted(()=>({cases:vi.fn(),commerce:vi.fn()}));
vi.mock("./store-binding-demo",()=>({readDemoStoreBindings:()=>[{id:"STORE",ownerMemberId:"admin",region:"美国站"}]}));
vi.mock("./provider-demo-aftercare",()=>({readAftercare:cases,readAftercareOrder:commerce,sameSource:(a:Record<string,unknown>,b:Record<string,unknown>)=>a.kind===b.kind&&a.id===b.id&&a.storeId===b.storeId&&a.originalId===b.originalId}));
const org="SM-ENT-000001",member="admin",scope={warehouseId:"W",supplierId:"DEMO-SUP-A",productId:"SMYX-DEMO-001",skuId:"SMYX-001-BK-M"};
const orderKey="shuomi:demo-orders:"+org+":STORE";
const at="2026-12-09T00:00:00Z";
let storage:Map<string,string>;
function put(k:string,v:unknown){storage.set(k,JSON.stringify(v))}
function fixture(){
 const p=fixedCatalogDemoSnapshot(org,member,scope.productId,scope.skuId,"美国",2)!;
 const a:PurchaseAgreement={...scope,id:"LINK:"+scope.skuId,version:1,status:"approved",providerAccountId:org,warehouseKind:"partner",mode:"delegated",executorId:"EXEC",supplierCents:p.price.supplierUnitCents,customerCents:p.price.customerCents/2,rates:{labeling:{basis:"unit",sale:p.delivery.labelingCents,settlement:0},inspection:{basis:"unit",sale:p.delivery.inspectionCents,settlement:0},packing:{basis:"unit",sale:p.delivery.packingCents,settlement:0},dispatch:{basis:"unit",sale:0,settlement:0}}};
 const pinned=quoteApprovedPurchase(a,{providerAccountId:org,supplierId:scope.supplierId,productId:scope.productId,skuId:scope.skuId,quantity:2,availableQuantity:10,expectedAgreementId:a.id,expectedVersion:1,freightCents:p.delivery.freightCents*2});
 const providerPurchase={...p,warehouse:{kind:"partner",id:"W",name:"合作仓",revision:"V1"},officialAgreement:pinned};
 const order={id:"ORDER",storeId:"STORE",purchaseId:"PO",supplyProductId:scope.productId,supplySkuId:scope.skuId,fulfillmentSource:"硕米优选",purchaseStatus:"待支付",stage:0,providerPurchase,purchaseAmountCny:p.totalCents/100,purchaseCost:{currency:"CNY",quantity:2,country:"美国",total:p.totalCents/100}};
 const payment={id:"PO",method:"微信支付",paidAt:at,amountCny:p.totalCents/100,status:"模拟支付成功",demo:true};
 return {order,payment};
}
beforeEach(()=>{
 storage=new Map();vi.stubGlobal("window",{});vi.stubGlobal("localStorage",{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v)});
 cases.mockReset();cases.mockReturnValue([]);commerce.mockReset();commerce.mockReturnValue(null);
 put("shuomi:admin-warehouse-registry-demo-v1",[{id:"W",kind:"partner"}]);
 put(partnerInboundKey,[{...scope,id:"I",reference:"REF",quantity:10,received:9,accepted:8,status:"已验收"}]);
});
describe("actual partner order stock projection",()=>{
 it("reserves the original pending and paid order and deducts dispatched stock",()=>{
  const {order,payment}=fixture();
  put(orderKey,[order]);expect(readPartnerStockProjection(org,member)?.rows[0].position).toMatchObject({onHand:8,reserved:2,available:6});
  put(orderKey,[{...order,purchaseStatus:"待发货",stage:1,purchasePayment:payment}]);expect(readPartnerStockProjection(org,member)?.rows[0].position.reserved).toBe(2);
  put(orderKey,[{...order,purchaseStatus:"运输中",stage:3,purchasePayment:payment,shippedAt:at}]);expect(readPartnerStockProjection(org,member)?.rows[0]).toMatchObject({position:{onHand:6,outbound:2,reserved:0},purchasable:false});
 });
 it("counts only confirmed sellable returns linked to the dispatched order",()=>{
  const {order,payment}=fixture();
  put(orderKey,[{...order,purchaseStatus:"已完成",stage:3,purchasePayment:payment,shippedAt:at}]);
  cases.mockReturnValue([{id:"R",kind:"return_refund",status:"admin_pending",source:{kind:"preferred",id:"PO",storeId:"STORE",originalId:"ORDER"},received:true,returnQuantity:2,inventoryReceipt:{warehouseId:"W",productId:scope.productId,skuId:scope.skuId,received:2,sellable:1,at}}]);
  expect(readPartnerStockProjection(org,member)?.rows[0].position).toMatchObject({returned:1,onHand:7});
  cases.mockReturnValue([{id:"R",kind:"return_refund",source:{kind:"preferred",id:"PO",storeId:"STORE",originalId:"ORDER"},received:true,returnQuantity:2,inventoryReceipt:{warehouseId:"OTHER",productId:scope.productId,skuId:scope.skuId,received:2,sellable:1,at}}]);
  expect(()=>readPartnerStockProjection(org,member)).toThrow();
 });
 it("releases cancelled unpaid stock and fails closed on invalid paid or pinned evidence",()=>{
  const {order,payment}=fixture();
  put(orderKey,[{...order,purchaseStatus:"已关闭"}]);expect(readPartnerStockProjection(org,member)?.rows[0].position.available).toBe(8);
  put(orderKey,[{...order,purchasePayment:{...payment,amountCny:0}}]);expect(()=>readPartnerStockProjection(org,member)).toThrow();
  put(orderKey,[{...order,providerPurchase:{...order.providerPurchase,officialAgreement:undefined}}]);syncPartnerStockProjection(org,member);
  expect(JSON.parse(storage.get(partnerStockProjectionKey)!)).toHaveProperty("error");
 });
});
