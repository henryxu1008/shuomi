/** Local demo warehouse operations; never actual shipping or payment. */
export const skuOperationKey="shuomi:demo-sku-operations-v1:SM-ENT-000001:admin";
export const skuOperationLock="shuomi:demo-apparel-inventory-v1:SM-ENT-000001:admin:write";
export type Address={recipient:string;phone:string;address:string};
export const dispatchRateKey="shuomi:demo-dispatch-rates-v1:SM-ENT-000001:admin";
export type DispatchRate={version:string;handlingCents:number;shippingCents:number;packingCents:number;extraCents:number};
export type DispatchFee=DispatchRate&{totalCents:number};
const rateKeys=["handlingCents","shippingCents","packingCents","extraCents"] as const;
export function validDispatchRate(v:unknown):v is DispatchRate{
 const r=v as DispatchRate;return !!r&&typeof r.version==="string"&&r.version.length>0&&r.version.length<=100&&rateKeys.every(k=>Number.isSafeInteger(r[k])&&r[k]>=0&&r[k]<=1000000);
}
export function readDispatchRate():DispatchRate|null{try{const r=JSON.parse(localStorage.getItem(dispatchRateKey)||"null");return validDispatchRate(r)?r:null}catch{return null}}
export function quoteDispatchFee(rate:DispatchRate,quantity:number):DispatchFee{
 if(!validDispatchRate(rate)||!Number.isSafeInteger(quantity)||quantity<1||quantity>100000)throw Error("代发计费参数无效");
 return {...rate,totalCents:rateKeys.reduce((n,k)=>n+rate[k]*quantity,0)};
}
export function validDispatchFee(r:SkuOperation){return r.fee===undefined||r.kind==="dispatch"&&validDispatchRate(r.fee)&&r.fee.totalCents===quoteDispatchFee(r.fee,r.quantity).totalCents&&(r.status!=="已发货"||!!r.shippedAt&&Number.isFinite(Date.parse(r.shippedAt)))}
export type SkuOperation={id:string;productId:"SMYX-DEMO-001";skuId:string;kind:"dispatch"|"stop_return"|"stop_sell";quantity:number;reason:string;externalOrder?:string;address?:Address;status:"待审核"|"待发货"|"已发货"|"已通过"|"已驳回"|"已取消";createdAt:string;note?:string;carrier?:string;tracking?:string;fee?:DispatchFee;shippedAt?:string};
const skuPattern=/^SMYX-001-(BK|WH)-(M|L)$/;
const str=(v:unknown,n:number)=>typeof v==="string"&&v.trim().length>0&&v.length<=n;
export const validAddress=(a:unknown):a is Address=>!!a&&typeof a==="object"&&str((a as Address).recipient,80)&&str((a as Address).phone,40)&&str((a as Address).address,300);
export function readSkuOperationsStrict():SkuOperation[]{
 const rows=JSON.parse(localStorage.getItem(skuOperationKey)||"[]");
 if(!Array.isArray(rows)||new Set(rows.map(r=>r?.id)).size!==rows.length||!rows.every(r=>r&&str(r.id,150)&&r.productId==="SMYX-DEMO-001"&&skuPattern.test(r.skuId)&&["dispatch","stop_return","stop_sell"].includes(r.kind)&&Number.isSafeInteger(r.quantity)&&r.quantity>=0&&r.quantity<=100000&&(r.kind==="dispatch"?r.quantity>0&&str(r.externalOrder,100):r.kind==="stop_sell"?r.quantity===0:true)&&str(r.reason,500)&&(r.kind==="stop_sell"||validAddress(r.address))&&["待审核","待发货","已发货","已通过","已驳回","已取消"].includes(r.status)&&str(r.createdAt,50)&&validDispatchFee(r)&&(r.status!=="已发货"||str(r.carrier,80)&&str(r.tracking,100))))throw Error("SKU 仓库操作记录异常");
 return rows;
}
export function readSkuOperations(org:string,member:string){if(org!=="SM-ENT-000001"||member!=="admin"||typeof window==="undefined")return [];try{return readSkuOperationsStrict()}catch{return []}}
export function activeSkuStop(org:string,member:string,product:string,sku:string){
 if(org!=="SM-ENT-000001"||member!=="admin"||product!=="SMYX-DEMO-001")return undefined;
 return readSkuOperationsStrict().find(r=>r.skuId===sku&&r.kind!=="dispatch"&&!["已驳回","已取消"].includes(r.status));
}
export function skuPurchaseStopped(org:string,member:string,product:string,sku:string){try{return activeSkuStop(org,member,product,sku)?.kind==="stop_return"}catch{return true}}
export function skuReplenishmentStopped(org:string,member:string,product:string,sku:string){try{return !!activeSkuStop(org,member,product,sku)}catch{return true}}
export type WarehouseAddress=Address&{warehouseId:string};
export const demoWarehouseAddressKey="shuomi:demo-platform-warehouse-address:SM-ENT-000001";
export function readDemoWarehouseAddress():WarehouseAddress|null{
 try{const a=JSON.parse(localStorage.getItem(demoWarehouseAddressKey)||"null");return a?.warehouseId==="DEMO-SHUOMI-WH-YIWU"&&validAddress(a)?{...a,warehouseId:"DEMO-SHUOMI-WH-YIWU"}:null}catch{return null}
}
