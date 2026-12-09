/** Explicit compatibility lane for the existing official demo warehouse.
 * No new stock source or external settlement is enabled by this adapter.
 * Browser configuration is not production authorization.
 */
import {quoteApprovedPurchase,type PurchaseAgreement,type ApprovedPurchaseSnapshot} from "@/lib/workbench/provider-purchase-agreement";
import type {ProviderPurchaseSnapshot} from "./showcase-procurement-model";
import {fulfillmentServiceKeys} from "@/lib/workbench/provider-fulfillment-pricing";
export const officialApprovalKey="shuomi:admin-official-fulfillment-approval-demo-v1";
const draftKey="shuomi:admin-supply-agreements-demo-v1";
function existingWarehouse(productId:string){
 if(productId==="SMYX-DEMO-001")return {id:"DEMO-SHUOMI-WH-YIWU",kind:"platform" as const};
 if(productId==="SMYX-DEMO-002")return {id:"DEMO-SUP-A-WH",kind:"supplier" as const};
 return undefined;
}
function supportedSku(productId:string,skuId:string){return productId==="SMYX-DEMO-001"?/^SMYX-001-(BK|WH)-(M|L)$/.test(skuId):productId==="SMYX-DEMO-002"&&/^SMYX-002-(BK|GR)-(M|L)$/.test(skuId)}

export type OfficialApproval={skuId:string;productId:string;version:number;approvedAt:string};
export function readOfficialApprovals():OfficialApproval[]{
 const rows=JSON.parse(localStorage.getItem(officialApprovalKey)||"[]");
 if(!Array.isArray(rows)||new Set(rows.map(r=>r?.skuId)).size!==rows.length||rows.some(r=>!r||!supportedSku(r.productId,r.skuId)||!Number.isSafeInteger(r.version)||r.version<1||!Number.isFinite(Date.parse(r.approvedAt))))throw Error("履约批准记录异常");
 return rows;
}
export function validateOfficialCompatibility(a:PurchaseAgreement,s:ProviderPurchaseSnapshot,available:number){
 const w=existingWarehouse(a.productId);
 const executorOK=a.mode==="platform"&&a.executorId==="platform"||w?.kind==="supplier"&&a.mode==="delegated"&&a.executorId==="DEMO-SUP-A";
 if(!w||!supportedSku(a.productId,a.skuId)||a.supplierId!=="DEMO-SUP-A"||a.warehouseId!==w.id||a.warehouseKind!==w.kind||!executorOK||
 s.warehouse?.id!==a.warehouseId||s.warehouse.kind!==w.kind||s.applicationId!=="APPAREL-DEMO-CATALOG:"+a.supplierId||s.productId!==a.productId||s.skuId!==a.skuId||s.price.providerId!==a.providerAccountId||s.ownerMemberId!=="admin"||
 a.supplierCents!==s.price.supplierUnitCents||a.customerCents*s.price.quantity!==s.price.customerCents)throw Error("履约配置与当前成交来源不一致");
 for(const k of fulfillmentServiceKeys){
  const rate=a.rates[k],expected=k==="dispatch"?0:s.delivery[k==="labeling"?"labelingCents":k==="inspection"?"inspectionCents":"packingCents"];
  if(!rate||rate.basis!=="unit"||rate.sale!==expected||rate.settlement!==0)throw Error("当前仅支持与原配送报价一致、无新增外部服务应付的兼容配置");
 }
 const result=quoteApprovedPurchase(a,{providerAccountId:s.price.providerId,supplierId:a.supplierId,productId:s.productId,skuId:s.skuId,quantity:s.price.quantity,expectedAgreementId:a.id,expectedVersion:a.version,availableQuantity:available,freightCents:s.delivery.freightCents*s.price.quantity});
 if(result.totalCents!==s.totalCents||result.price.supplierCents!==s.price.supplierCents||result.price.customerCents!==s.price.customerCents)throw Error("新旧采购成交金额不一致");
 return result;
}
export function officialCheckoutAgreement(s:ProviderPurchaseSnapshot,available:number):ApprovedPurchaseSnapshot|undefined{
 const w=existingWarehouse(s.productId);
 if(s.price.providerId!=="SM-ENT-000001"||s.ownerMemberId!=="admin"||!w)return undefined;
 const approval=readOfficialApprovals().find(r=>r.productId===s.productId&&r.skuId===s.skuId);
 if(!approval)return undefined;
 const d=JSON.parse(localStorage.getItem(draftKey)||"null");
 if(d?.schema!==1||!Array.isArray(d.versions))throw Error("已批准履约版本缺失");
 const matches=d.versions.filter((v:Record<string,unknown>)=>v.productId===s.productId&&v.skuId===s.skuId&&v.version===approval.version);
 if(matches.length!==1)throw Error("已批准履约版本无法核验");
 const v=matches[0];
 if(v.supplierId!=="DEMO-SUP-A"||!v.rates)throw Error("履约关系无法核验");
 let mode:"platform"|"delegated",executorId:string;
 if(v.linkId==="legacy:"+w.id){mode=w.kind==="platform"?"platform":"delegated";executorId=mode==="platform"?"platform":"DEMO-SUP-A"}
 else{
  const links=Array.isArray(d.links)?d.links.filter((l:Record<string,unknown>)=>l.id===v.linkId):[];
  const l=links[0];
  if(links.length!==1||l.supplierId!==v.supplierId||l.warehouseId!==w.id||w.kind!=="supplier"||l.mode!=="platform"||l.executorId!=="platform")throw Error("仅支持既有自有仓的硕米驻仓配置");
  mode="platform";executorId="platform";
 }
 return validateOfficialCompatibility({id:v.linkId+":"+v.skuId,version:v.version,status:"approved",providerAccountId:s.price.providerId,supplierId:v.supplierId,productId:v.productId,skuId:v.skuId,warehouseId:w.id,warehouseKind:w.kind,mode,executorId,supplierCents:v.supplierCents,customerCents:v.customerCents,rates:v.rates},s,available);
}
/** Verify a pinned approved snapshot without consulting mutable approval pointers. */
export function verifyPinnedOfficialAgreement(s:ProviderPurchaseSnapshot,available:number){
 const pinned=s.officialAgreement;if(!pinned)return;
 const rates=Object.fromEntries(pinned.fulfillment.lines.map(l=>[l.key,{basis:l.basis,sale:l.saleUnitCents,settlement:l.settlementUnitCents}])) as PurchaseAgreement["rates"];
 const rebuilt=validateOfficialCompatibility({id:pinned.agreementId,version:pinned.agreementVersion,status:"approved",providerAccountId:s.price.providerId,supplierId:pinned.supplierId,productId:pinned.productId,skuId:pinned.skuId,warehouseId:pinned.warehouseId,warehouseKind:pinned.warehouseKind,mode:pinned.mode,executorId:pinned.executorId,supplierCents:pinned.price.supplierUnitCents,customerCents:pinned.price.customerCents/pinned.price.quantity,rates},s,available);
 if(JSON.stringify(rebuilt)!==JSON.stringify(pinned))throw Error("原履约成交快照异常");
}
