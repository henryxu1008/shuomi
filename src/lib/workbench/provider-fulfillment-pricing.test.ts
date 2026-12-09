import {describe,it,expect} from "vitest";
import {quoteProviderOrder} from "./provider-commerce";
import {quoteFulfillment,fulfillmentOrderTotals,buyerFulfillmentFees,executorFulfillmentFees,type FulfillmentAgreement} from "./provider-fulfillment-pricing";
const price=quoteProviderOrder({kind:"preferred",providerId:"supplier-a",itemId:"sku-a",currency:"CNY",quantity:2,supplierUnitCents:1000,rules:{item:{id:"rule",version:"1",mode:"fixed",basisPoints:0,fixedCents:200,fixedBasis:"unit"}}});
const agreement:FulfillmentAgreement={id:"agreement",version:"1",warehouseId:"supplier-warehouse-a",providerId:"supplier-a",mode:"delegated",executorId:"supplier-a",rates:{labeling:{saleUnitCents:50,settlementUnitCents:30,basis:"unit"},inspection:{saleUnitCents:80,settlementUnitCents:50,basis:"unit"},packing:{saleUnitCents:50,settlementUnitCents:30,basis:"unit"},dispatch:{saleUnitCents:100,settlementUnitCents:60,basis:"order"}}};
describe("dual-price fulfillment",()=>{
 it("separates product markup and per-unit/per-order services",()=>{
  const s=quoteFulfillment(price,agreement);
  expect(fulfillmentOrderTotals(price,s)).toEqual({customerCentsBeforeFreight:2860,productSupplierCents:2000,executorCents:280,platformRetainedCentsBeforeOwnCosts:580});
  expect(buyerFulfillmentFees(s)[0]).toEqual({key:"labeling",basis:"unit",units:2,amountCents:100});
  expect(executorFulfillmentFees(s)[0]).toEqual({key:"labeling",basis:"unit",units:2,amountCents:60});
  expect(Object.isFrozen(s.lines[0])).toBe(true);
 });
 it("supports platform fulfillment at supplier warehouse without external settlement",()=>{
  const rates=Object.fromEntries(Object.entries(agreement.rates).map(([k,v])=>[k,{...v,settlementUnitCents:0}])) as FulfillmentAgreement["rates"];
  const s=quoteFulfillment(price,{...agreement,mode:"platform",executorId:"shuomi",rates});
  expect(s.warehouseId).toBe(agreement.warehouseId);
  expect(s.serviceSettlementCents).toBe(0);
 });
 it("rejects incompatible supplier, negative margin and unauthorized external settlement in platform mode",()=>{
  expect(()=>quoteFulfillment(price,{...agreement,providerId:"other"})).toThrow();
  expect(()=>quoteFulfillment(price,{...agreement,mode:"platform"})).toThrow();
  expect(()=>quoteFulfillment(price,{...agreement,rates:{...agreement.rates,labeling:{saleUnitCents:50,settlementUnitCents:51,basis:"unit"}}})).toThrow();
 });
});
