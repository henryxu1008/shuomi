import {describe,it,expect,beforeEach,vi} from "vitest";
import {fixedCatalogDemoSnapshot,purchaseExecutor,platformMayFulfill,supplierMayFulfill} from "./showcase-procurement-model";
import {officialApprovalKey,officialCheckoutAgreement,verifyPinnedOfficialAgreement,approvedPartnerRoute} from "./provider-demo-official-agreement";
const draftKey="shuomi:admin-supply-agreements-demo-v1";
const s=()=>fixedCatalogDemoSnapshot("SM-ENT-000001","admin","SMYX-DEMO-001","SMYX-001-BK-M","美国",2)!;
function fixture(){
 const p=s(),rates={labeling:{basis:"unit",sale:p.delivery.labelingCents,settlement:0},inspection:{basis:"unit",sale:p.delivery.inspectionCents,settlement:0},packing:{basis:"unit",sale:p.delivery.packingCents,settlement:0},dispatch:{basis:"unit",sale:0,settlement:0}};
 return {p,v:{linkId:"legacy:DEMO-SHUOMI-WH-YIWU",supplierId:"DEMO-SUP-A",skuId:p.skuId,productId:p.productId,version:1,supplierCents:p.price.supplierUnitCents,customerCents:p.price.customerCents/p.price.quantity,rates}};
}
let storage:Map<string,string>;
beforeEach(()=>{storage=new Map();vi.stubGlobal("localStorage",{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v)});});
function save(v:ReturnType<typeof fixture>["v"]){storage.set(draftKey,JSON.stringify({schema:1,versions:[v]}));storage.set(officialApprovalKey,JSON.stringify([{skuId:v.skuId,productId:v.productId,version:v.version,approvedAt:"2026-12-09T00:00:00Z"}]));}
describe("compatible official warehouse checkout",()=>{
 it("does not activate draft configuration without explicit approval",()=>{const {p,v}=fixture();storage.set(draftKey,JSON.stringify({schema:1,versions:[v]}));expect(officialCheckoutAgreement(p,10)).toBeUndefined()});
 it("pins the approved agreement to an unchanged original checkout and survives withdrawal of approval",()=>{const {p,v}=fixture();save(v);const approved=officialCheckoutAgreement(p,10)!;expect(approved.totalCents).toBe(p.totalCents);expect(approved.allocation.executorCents).toBe(0);expect(approved.agreementVersion).toBe(1);storage.delete(officialApprovalKey);expect(officialCheckoutAgreement(p,10)).toBeUndefined();expect(()=>verifyPinnedOfficialAgreement({...p,officialAgreement:approved},10)).not.toThrow()});
 it("rejects changed price, additional service fees, mismatched warehouse, and insufficient stock",()=>{const {p,v}=fixture();save({...v,customerCents:v.customerCents+1});expect(()=>officialCheckoutAgreement(p,10)).toThrow();save({...v,rates:{...v.rates,dispatch:{basis:"unit",sale:100,settlement:0}}});expect(()=>officialCheckoutAgreement(p,10)).toThrow();save(v);expect(()=>officialCheckoutAgreement(p,1)).toThrow();expect(()=>officialCheckoutAgreement({...p,warehouse:{...p.warehouse!,id:"other"}},10)).toThrow()});
});

describe("existing self warehouse execution routing",()=>{
 function self(mode:"platform"|"delegated"){
  const p=fixedCatalogDemoSnapshot("SM-ENT-000001","admin","SMYX-DEMO-002","SMYX-002-BK-M","英国",2)!;
  const rates={labeling:{basis:"unit",sale:p.delivery.labelingCents,settlement:0},inspection:{basis:"unit",sale:p.delivery.inspectionCents,settlement:0},packing:{basis:"unit",sale:p.delivery.packingCents,settlement:0},dispatch:{basis:"unit",sale:0,settlement:0}};
  const linkId=mode==="platform"?"LINK-STATIONED":"legacy:DEMO-SUP-A-WH",v={linkId,supplierId:"DEMO-SUP-A",skuId:p.skuId,productId:p.productId,version:1,supplierCents:p.price.supplierUnitCents,customerCents:p.price.customerCents/p.price.quantity,rates};
  save(v);
  storage.set(draftKey,JSON.stringify({schema:1,versions:[v],links:[{id:linkId,supplierId:"DEMO-SUP-A",warehouseId:"DEMO-SUP-A-WH",mode:"platform",executorId:"platform"}]}));
  return {p,v};
 }
 it("keeps supplier fulfillment for the original self warehouse agreement",()=>{
  const {p}=self("delegated"),a=officialCheckoutAgreement(p,10)!;
  expect(a.warehouseKind).toBe("supplier");expect(a.mode).toBe("delegated");
  const o={providerPurchase:{...p,officialAgreement:a}};
  expect(supplierMayFulfill(o)).toBe(true);expect(platformMayFulfill(o)).toBe(false);
 });
 it("routes stationed execution to platform while preserving self warehouse stock identity",()=>{
  const {p}=self("platform"),a=officialCheckoutAgreement(p,10)!;
  expect(a.warehouseId).toBe("DEMO-SUP-A-WH");expect(a.mode).toBe("platform");
  const o={providerPurchase:{...p,officialAgreement:a}};
  expect(platformMayFulfill(o)).toBe(true);expect(supplierMayFulfill(o)).toBe(false);
  storage.delete(officialApprovalKey);
  expect(purchaseExecutor(o)).toBe("platform");expect(purchaseExecutor({providerPurchase:p})).toBe("supplier");
  expect(purchaseExecutor({providerPurchase:{...p,officialAgreement:{...a,executorId:"other"}}})).toBeUndefined();
 });
 it("rejects unconnected warehouse and excess external service costs",()=>{
  const {p,v}=self("platform");
  storage.set(draftKey,JSON.stringify({schema:1,versions:[v],links:[{id:v.linkId,supplierId:"DEMO-SUP-A",warehouseId:"OTHER",mode:"platform",executorId:"platform"}]}));
  expect(()=>officialCheckoutAgreement(p,10)).toThrow();
  const a=self("delegated");
  save({...a.v,rates:{...a.v.rates,labeling:{basis:"unit",sale:a.v.rates.labeling.sale,settlement:a.v.rates.labeling.sale+1}}});
  expect(()=>officialCheckoutAgreement(a.p,10)).toThrow();
  save({...a.v,rates:{...a.v.rates,labeling:{basis:"unit",sale:a.v.rates.labeling.sale,settlement:1}}});
  const priced=officialCheckoutAgreement(a.p,10)!;expect(priced.totalCents).toBe(a.p.totalCents);expect(priced.fulfillment.serviceSettlementCents).toBe(2);expect(priced.executorRefundPolicy).toBe("proportional-cumulative-v1");
 });
});

describe("compatible third-party warehouse approval",()=>{
 it("pins an approved partner route without granting supplier or platform fulfillment",()=>{
  const {p,v}=fixture(),linkId="LINK-PARTNER";
  save({...v,linkId});
  storage.set(draftKey,JSON.stringify({schema:1,versions:[{...v,linkId}],links:[{id:linkId,supplierId:"DEMO-SUP-A",warehouseId:"W3",mode:"delegated",executorId:"PARTNER-X"}]}));
  storage.set("shuomi:admin-warehouse-registry-demo-v1",JSON.stringify([{id:"W3",kind:"partner",name:"合作仓",executor:"delegated",owner:"合作方",address:"仓库地址",contact:"联系人"}]));
  const route=approvedPartnerRoute(p.price.providerId,p.ownerMemberId,p.productId,p.skuId)!;
  const snapshot={...p,warehouse:route.warehouse};
  const a=officialCheckoutAgreement(snapshot,10)!;
  expect(a.warehouseKind).toBe("partner");expect(a.executorId).toBe("PARTNER-X");expect(a.totalCents).toBe(p.totalCents);
  const order={providerPurchase:{...snapshot,officialAgreement:a}};
  expect(purchaseExecutor(order)).toBe("partner");expect(platformMayFulfill(order)).toBe(false);expect(supplierMayFulfill(order)).toBe(false);
  expect(()=>officialCheckoutAgreement(snapshot,1)).toThrow();
  storage.delete(officialApprovalKey);
  expect(approvedPartnerRoute(p.price.providerId,p.ownerMemberId,p.productId,p.skuId)).toBeUndefined();
  expect(purchaseExecutor(order)).toBe("partner");
 });
});
