import {describe,it,expect} from "vitest";
import {quoteApprovedPurchase,matchesPurchaseExecutor,type PurchaseAgreement,type PurchaseRequest} from "./provider-purchase-agreement";
const base:PurchaseAgreement={id:"L1",version:2,status:"approved",providerAccountId:"org",supplierId:"supplier-a",productId:"P",skuId:"SKU",warehouseId:"W",warehouseKind:"supplier",mode:"delegated",executorId:"supplier-a",supplierCents:1000,customerCents:1500,rates:{labeling:{basis:"unit",sale:100,settlement:50},inspection:{basis:"unit",sale:100,settlement:50},packing:{basis:"order",sale:200,settlement:100},dispatch:{basis:"order",sale:300,settlement:150}}};
const request:PurchaseRequest={providerAccountId:"org",supplierId:"supplier-a",productId:"P",skuId:"SKU",quantity:2,availableQuantity:5,expectedAgreementId:"L1",expectedVersion:2,freightCents:400};
describe("approved purchase agreement",()=>{
 it("freezes the original SKU price and dual service price including per-order fees",()=>{
  const s=quoteApprovedPurchase(base,request);
  expect(s.totalCents).toBe(4300);
  expect(s.allocation).toEqual({customerCentsBeforeFreight:3900,productSupplierCents:2000,executorCents:450,platformRetainedCentsBeforeOwnCosts:1450});
  expect(Object.isFrozen(s.fulfillment.lines[0])).toBe(true);
  expect(quoteApprovedPurchase({...base,customerCents:1600},request).totalCents).toBe(4500);
  expect(s.totalCents).toBe(4300);
 });
 it("rejects drafts, retired versions, mismatched SKU, stock shortages and incorrect identity",()=>{
  for(const a of [{...base,status:"draft" as const},{...base,status:"retired" as const},{...base,version:3},{...base,supplierId:"other"},{...base,skuId:"other"}])expect(()=>quoteApprovedPurchase(a,request)).toThrow();
  expect(()=>quoteApprovedPurchase(base,{...request,availableQuantity:1})).toThrow();
  expect(()=>quoteApprovedPurchase(base,{...request,freightCents:-1})).toThrow();
 });
 it("supports four warehouse and executor combinations independently",()=>{
  const platformRates=Object.fromEntries(Object.entries(base.rates).map(([k,v])=>[k,{...v,settlement:0}])) as PurchaseAgreement["rates"];
  const scenarios:PurchaseAgreement[]=[{...base,warehouseKind:"platform",mode:"platform",executorId:"platform",rates:platformRates},base,{...base,mode:"platform",executorId:"platform",rates:platformRates},{...base,warehouseKind:"partner",executorId:"partner-a"}];
  for(const a of scenarios){const s=quoteApprovedPurchase(a,request);expect(s.warehouseKind).toBe(a.warehouseKind);expect(matchesPurchaseExecutor(s,{mode:a.mode,id:a.executorId,warehouseId:a.warehouseId})).toBe(true);expect(matchesPurchaseExecutor(s,{mode:a.mode,id:a.executorId,warehouseId:"other"})).toBe(false);expect(s.allocation.executorCents).toBe(a.mode==="platform"?0:450)}
 });
});
