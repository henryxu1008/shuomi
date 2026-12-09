import {describe,it,expect} from "vitest";
import {selectedCatalogFixtures} from "./showcase-selected-catalog-fixtures";
import {fixedCatalogDemoSnapshot,quotePurchase,validateProviderCheckout} from "./showcase-procurement-model";
const context={organizationId:"SM-ENT-000001",memberId:"admin",productId:"SMYX-DEMO-001",skuId:"SMYX-001-BK-M",country:"美国",quantity:2};
function fixture(){
 const product=selectedCatalogFixtures.find(p=>p.id===context.productId)!;
 const cost=quotePurchase(product,context.skuId,context.country,context.quantity)!;
 const snapshot=fixedCatalogDemoSnapshot(context.organizationId,context.memberId,context.productId,context.skuId,context.country,context.quantity)!;
 return {cost,snapshot};
}
describe("actual checkout snapshot integrity",()=>{
 it("accepts an exact existing catalog checkout without changing the snapshot",()=>{
  const {cost,snapshot}=fixture();expect(validateProviderCheckout(snapshot,cost,context)).toBe(snapshot);
 });
 it("rejects missing warehouse, wrong member, stale SKU, wrong quantity and destination",()=>{
  const {cost,snapshot}=fixture();
  expect(()=>validateProviderCheckout({...snapshot,warehouse:undefined},cost,context)).toThrow();
  for(const patch of [{memberId:"other"},{skuId:"other"},{quantity:3},{country:"英国"}])expect(()=>validateProviderCheckout(snapshot,cost,{...context,...patch})).toThrow();
 });
 it("rejects inconsistent product prices, delivery charges and total before a debit",()=>{
  const {cost,snapshot}=fixture();
  expect(()=>validateProviderCheckout({...snapshot,price:{...snapshot.price,supplierCents:snapshot.price.supplierCents+1}},cost,context)).toThrow();
  expect(()=>validateProviderCheckout({...snapshot,delivery:{...snapshot.delivery,labelingCents:snapshot.delivery.labelingCents+1}},cost,context)).toThrow();
  expect(()=>validateProviderCheckout({...snapshot,totalCents:snapshot.totalCents+1},cost,context)).toThrow();
  expect(()=>validateProviderCheckout(snapshot,{...cost,total:cost.total+1},context)).toThrow();
 });
});
