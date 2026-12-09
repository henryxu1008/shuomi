import {describe,it,expect} from "vitest";
import {partnerStockPosition,type PartnerReceipt,type PartnerStockOrder,type PartnerReturn} from "./provider-partner-stock";
const scope={warehouseId:"PARTNER-1",supplierId:"S",productId:"P",skuId:"SKU"};
const receipt:PartnerReceipt={...scope,id:"I1",reference:"REF1",status:"已验收",quantity:20,received:18,accepted:16};
const order:PartnerStockOrder={...scope,storeId:"STORE",orderId:"O1",purchaseId:"PO1",quantity:4,state:"pending_payment",paid:false,refundedGoodsFully:false};
const returned:PartnerReturn={...scope,id:"R1",storeId:order.storeId,orderId:order.orderId,purchaseId:order.purchaseId,received:2,sellable:1,requestedQuantity:2,confirmed:true};
describe("partner receipt-backed stock",()=>{
 it("counts only qualified inbound, never original warehouse opening or pending receipts",()=>{
 const p=partnerStockPosition(scope,[receipt,{...receipt,id:"I2",reference:"REF2",status:"待验收",received:undefined,accepted:undefined},{...receipt,id:"I3",reference:"REF3",warehouseId:"OTHER"}],[],[]);
 expect(p).toMatchObject({opening:0,accepted:16,onHand:16,available:16,incoming:20});
 });
 it("reserves pending and paid orders and excludes only the exact retry",()=>{
 const paid={...order,orderId:"O2",purchaseId:"PO2",state:"paid" as const,paid:true};
 expect(partnerStockPosition(scope,[receipt],[order,paid],[]).available).toBe(8);
 expect(partnerStockPosition(scope,[receipt],[order,paid],[],order).available).toBe(12);
 expect(partnerStockPosition(scope,[receipt],[order,paid],[],{...order,purchaseId:"other"}).available).toBe(8);
 });
 it("deducts shipped stock once and credits only confirmed sellable returns",()=>{
 const shipped={...order,state:"shipped" as const,paid:true};
 expect(partnerStockPosition(scope,[receipt],[shipped],[returned])).toMatchObject({outbound:4,returned:1,onHand:13,reserved:0,available:13});
 expect(partnerStockPosition(scope,[receipt],[shipped],[returned],order).outbound).toBe(4);
 });
 it("releases unshipped cancelled or fully refunded stock, not shipped stock",()=>{
 expect(partnerStockPosition(scope,[receipt],[{...order,state:"cancelled"}],[]).available).toBe(16);
 expect(partnerStockPosition(scope,[receipt],[{...order,state:"refunded_before_shipping",paid:true,refundedGoodsFully:true}],[]).available).toBe(16);
 expect(partnerStockPosition(scope,[receipt],[{...order,state:"shipped",paid:true,refundedGoodsFully:true}],[]).available).toBe(12);
 });
 it("rejects duplicates, invalid receipts, unpaid shipments, excess reservation and unrelated returns",()=>{
 expect(()=>partnerStockPosition(scope,[receipt,{...receipt,id:"I2",warehouseId:"OTHER"}],[],[])).toThrow();
 expect(()=>partnerStockPosition(scope,[{...receipt,accepted:19}],[],[])).toThrow();
 expect(()=>partnerStockPosition(scope,[receipt],[order,order],[])).toThrow();
 expect(()=>partnerStockPosition(scope,[receipt],[{...order,state:"shipped"}],[])).toThrow();
 expect(()=>partnerStockPosition(scope,[receipt],[{...order,quantity:17}],[])).toThrow();
 expect(()=>partnerStockPosition(scope,[receipt],[],[returned])).toThrow();
 const shipped={...order,state:"shipped" as const,paid:true};
 expect(()=>partnerStockPosition(scope,[receipt],[shipped],[{...returned,received:5,requestedQuantity:5}])).toThrow();
 });
});