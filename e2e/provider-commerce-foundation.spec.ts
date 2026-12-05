import {test,expect} from "@playwright/test";
import {quoteProviderOrder,buyerPrice,applyConfirmedRefund,orderAmounts,settlementPosition, type MarkupRule,type CommerceOrder} from "../src/lib/workbench/provider-commerce";
const rule:MarkupRule={id:"default",version:"1",mode:"percent",basisPoints:2000,fixedCents:0,fixedBasis:"unit"};
const quote=(rules={platform:rule})=>quoteProviderOrder({kind:"preferred",providerId:"P1",itemId:"S1",currency:"CNY",quantity:10,supplierUnitCents:2000,rules});
const order=():CommerceOrder=>({id:"O1",price:quote(),paid:true,fulfillment:"completed",eligibleAt:"2026-12-10T00:00:00Z",openDispute:false,refunds:[]});
test("provider commerce locks price, resolves precedence, and exposes only the buyer total",()=>{
 const price=quote();
 expect(price).toMatchObject({supplierCents:20000,customerCents:24000,platformDifferenceCents:4000});
 expect(buyerPrice(price)).toEqual({itemId:"S1",currency:"CNY",quantity:10,totalCents:24000});
 const special={...rule,id:"special",mode:"mixed" as const,fixedCents:500,fixedBasis:"order" as const};
 expect(quoteProviderOrder({kind:"ecology",providerId:"P1",itemId:"E1",currency:"CNY",quantity:10,supplierUnitCents:2000,rules:{platform:rule,provider:{...rule,basisPoints:1000},item:special}})).toMatchObject({customerCents:24500,ruleId:"special"});
 expect(price.customerCents).toBe(24000);
 expect(()=>quote({platform:{...rule,basisPoints:-1}})).toThrow();
});
test("provider commerce holds before eligibility and preserves paid statements through partial returns",()=>{
 const original=order();
 const refund={id:"R1",customerCents:4800,supplierCents:4000,reason:"退货2件"};
 const next=applyConfirmedRefund(original,refund);
 expect(orderAmounts(next)).toEqual({customerRefundCents:4800,supplierDeductionCents:4000,customerCents:19200,supplierCents:16000,platformDifferenceCents:3200});
 expect(original.refunds).toHaveLength(0);
 expect(applyConfirmedRefund(next,refund)).toBe(next);
 expect(()=>applyConfirmedRefund(next,{...refund,customerCents:4900})).toThrow();
 expect(()=>applyConfirmedRefund(next,{...refund,id:"R2",customerCents:20000,supplierCents:17000})).toThrow();
 expect(settlementPosition(next,"2026-12-09T23:59:59Z",0)).toMatchObject({availableCents:0,heldCents:16000});
 expect(settlementPosition({...next,openDispute:true},"2026-12-11T00:00:00Z",0)).toMatchObject({availableCents:0,heldCents:16000});
 expect(settlementPosition(next,"2026-12-11T00:00:00Z",0)).toMatchObject({availableCents:16000,heldCents:0});
 expect(settlementPosition(next,"2026-12-11T00:00:00Z",20000)).toMatchObject({availableCents:-4000,heldCents:0});
});
test("provider commerce allocates platform-responsible refunds without deducting supplier",()=>{
 const next=applyConfirmedRefund(order(),{id:"R2",customerCents:1000,supplierCents:0,reason:"平台责任"});
 expect(orderAmounts(next)).toMatchObject({supplierCents:20000,platformDifferenceCents:3000});
 expect(settlementPosition({...next,paid:false},"2026-12-11T00:00:00Z",0).availableCents).toBe(0);
});
