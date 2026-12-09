/** Read-only bridge from existing partner receipt records. The current order
 * writer does not support partner assignments yet; never guess a missing order.
 * This projection must not be used as a checkout availability authorization.
 */
import {partnerStockPosition,type PartnerReceipt,type PartnerStockScope} from "@/lib/workbench/provider-partner-stock";
import {selectedCatalogFixtures} from "./showcase-selected-catalog-fixtures";
import {readDemoStoreBindings} from "./store-binding-demo";
export const partnerInboundKey="shuomi:admin-partner-inbound-demo-v1:SM-ENT-000001:admin";
export const partnerStockProjectionKey="shuomi:admin-partner-stock-projection-v1:SM-ENT-000001:admin";
export function readPartnerStockProjection(org:string,member:string){
 if(org!=="SM-ENT-000001"||member!=="admin"||typeof window==="undefined")return null;
 const raw:unknown=JSON.parse(localStorage.getItem(partnerInboundKey)||"[]");
 if(!Array.isArray(raw))throw Error("合作仓入库记录异常");
 const receipts=raw as PartnerReceipt[];
 const registry:unknown=JSON.parse(localStorage.getItem("shuomi:admin-warehouse-registry-demo-v1")||"null");
 if(receipts.length&&(!Array.isArray(registry)||receipts.some(r=>!r||!registry.some(w=>w&&w.kind==="partner"&&w.id===r.warehouseId))))throw Error("合作仓登记来源缺失");
 const scopes=new Map<string,PartnerStockScope>();
 for(const r of receipts){
  if(!r||!selectedCatalogFixtures.some(p=>p.id===r.productId&&p.supplierId===r.supplierId&&p.skus.some(s=>s.id===r.skuId)))throw Error("合作仓商品来源不存在");
  const scope={warehouseId:r.warehouseId,supplierId:r.supplierId,productId:r.productId,skuId:r.skuId};scopes.set(JSON.stringify(scope),scope);
 }
 // Refuse to claim a live stock balance if a partner order already exists:
 // until the order adapter is implemented, its reservation/return cannot be verified.
 const partnerIds=new Set(Array.from(scopes.values()).map(s=>s.warehouseId));
 if(Array.isArray(registry))for(const w of registry){if(w?.kind==="partner"&&typeof w.id==="string")partnerIds.add(w.id)}
 for(const store of readDemoStoreBindings(org)){
  const rows=JSON.parse(localStorage.getItem("shuomi:demo-orders:"+org+":"+store.id)||"[]");
  if(!Array.isArray(rows)||rows.some(o=>!o||o.storeId!==store.id||typeof o.id!=="string"))throw Error("采购记录异常");
  if(rows.some(o=>o.providerPurchase?.warehouse?.kind==="partner"||partnerIds.has(o.providerPurchase?.warehouse?.id)))throw Error("发现合作仓采购记录，须先接入订单占用与退货来源");
 }
 return {schema:1,organizationId:org,memberId:member,source:JSON.stringify(receipts),rows:Array.from(scopes.values()).map(s=>({...s,position:partnerStockPosition(s,receipts,[],[]),purchasable:false}))};
}
export function syncPartnerStockProjection(org:string,member:string){
 if(org!=="SM-ENT-000001"||member!=="admin"||typeof window==="undefined")return;
 let data:ReturnType<typeof readPartnerStockProjection>;try{data=readPartnerStockProjection(org,member)}catch{
  const error=JSON.stringify({schema:1,organizationId:org,memberId:member,error:"合作仓库存来源待核实"});
  if(localStorage.getItem(partnerStockProjectionKey)!==error)localStorage.setItem(partnerStockProjectionKey,error);return;
 }
 const payload=JSON.stringify(data);if(localStorage.getItem(partnerStockProjectionKey)!==payload)localStorage.setItem(partnerStockProjectionKey,payload);
}
