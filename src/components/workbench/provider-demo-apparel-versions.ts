/** Local demo version ledger. No real platform approval or payment. */
import {selectedCatalogFixtures,type SelectedCatalogProduct} from "./showcase-selected-catalog-fixtures";
import {demoInventoryLock,inventoryChanged} from "./provider-demo-inventory";
import {parseDemoCny} from "./provider-demo-pricing";
import {quoteProviderOrder,type MarkupRule} from "@/lib/workbench/provider-commerce";
export const apparelVersionKey="shuomi:demo-apparel-version-v1:SM-ENT-000001:admin";
export const apparelVersionChanged="shuomi:demo-apparel-version-changed";
export type ApparelVersion={id:string;productId:string;version:string;baseVersion:string;name:string;supplierCents:number;skuId?:string;skuPrices?:{skuId:string;supplierCents:number}[];reason:string;createdAt:string;status:"待审核"|"待核价发布"|"已发布"|"已驳回";reviewNote?:string;reviewedAt?:string;publishedAt?:string;basisPoints?:number;customerCents?:number};
const allowed=(id:string)=>["SMYX-DEMO-001","SMYX-DEMO-002"].includes(id);
const scoped=(org:string,member:string)=>org==="SM-ENT-000001"&&member==="admin"&&typeof window!=="undefined";
export function apparelMarkup(v:ApparelVersion):MarkupRule{
 return {id:"APPAREL-DEMO-VERSION:"+v.productId,version:v.version,mode:"percent",basisPoints:v.basisPoints!,fixedCents:0,fixedBasis:"unit"};
}
function validBatchPrices(r:ApparelVersion){
 if(r.skuPrices===undefined)return true;
 const lines=r.skuPrices,p=selectedCatalogFixtures.find(p=>p.id===r.productId);
 return !r.skuId&&Array.isArray(lines)&&lines.length>0&&lines.length<=4&&new Set(lines.map(l=>l?.skuId)).size===lines.length&&lines.every(l=>l&&p?.skus.some(s=>s.id===l.skuId)&&Number.isSafeInteger(l.supplierCents)&&l.supplierCents>0&&l.supplierCents<=100000000)&&r.supplierCents===lines[0].supplierCents;
}
export function readApparelVersionsStrict():ApparelVersion[]{
 const rows=JSON.parse(localStorage.getItem(apparelVersionKey)||"[]");
 if(!Array.isArray(rows)||new Set(rows.map(r=>r?.id)).size!==rows.length||new Set(rows.map(r=>r?.productId+":"+r?.version)).size!==rows.length||!rows.every(r=>r&&typeof r.id==="string"&&allowed(r.productId)&&validBatchPrices(r)&&(r.skuId===undefined||selectedCatalogFixtures.find(p=>p.id===r.productId)?.skus.some(s=>s.id===r.skuId))&&/^DEMO-V[2-9]\d*$|^DEMO-V1\d+$/.test(r.version)&&/^DEMO-V\d+$/.test(r.baseVersion)&&typeof r.name==="string"&&r.name.trim()&&r.name.length<=120&&Number.isSafeInteger(r.supplierCents)&&r.supplierCents>0&&r.supplierCents<=100000000&&typeof r.reason==="string"&&r.reason.trim()&&r.reason.length<=500&&["待审核","待核价发布","已发布","已驳回"].includes(r.status)&&typeof r.createdAt==="string"&&(r.status!=="已发布"||Number.isSafeInteger(r.basisPoints)&&r.basisPoints>=0&&r.basisPoints<=1000000&&Number.isSafeInteger(r.customerCents)&&r.customerCents===quoteProviderOrder({kind:"preferred",providerId:"SM-ENT-000001",itemId:r.productId,currency:"CNY",quantity:1,supplierUnitCents:r.supplierCents,rules:{item:apparelMarkup(r)}}).customerCents&&typeof r.publishedAt==="string")))throw Error("商品变更记录异常");
 return rows;
}
export function readApparelVersions(org:string,member:string,id:string):ApparelVersion[]{
 if(!scoped(org,member)||!allowed(id))return [];
 try{return readApparelVersionsStrict().filter(r=>r.productId===id)}catch{return []}
}
export function activeApparelVersion(org:string,member:string,id:string,version?:string):ApparelVersion|undefined{
 if(!scoped(org,member)||!allowed(id))return undefined;
 return readApparelVersionsStrict().filter(r=>r.productId===id&&r.status==="已发布").find(r=>!version||r.version===version);
}
/** Resolve a single SKU against the exact published version chain. Legacy records apply to all SKUs. */
export function apparelSkuQuote(p:SelectedCatalogProduct,skuId:string,version?:ApparelVersion){
 const sku=p.skus.find(s=>s.id===skuId);if(!sku)throw Error("SKU 不存在");
 const rows=version?readApparelVersionsStrict():[];
 let v=version;const seen=new Set<string>();
 while(v&&(v.skuPrices?!v.skuPrices.some(l=>l.skuId===skuId):!!v.skuId&&v.skuId!==skuId)){
  if(seen.has(v.version))throw Error("商品版本链异常");seen.add(v.version);
  const previous=v.baseVersion;
  if(previous===p.version){v=undefined;break}
  v=rows.find(r=>r.productId===p.id&&r.version===previous&&r.status==="已发布");
  if(!v)throw Error("商品历史版本缺失");
 }
 const supplierCents=v?.skuPrices?.find(l=>l.skuId===skuId)?.supplierCents??v?.supplierCents??Math.round(sku.price*100),customerCents=v?.skuPrices?supplierCents+Math.round(supplierCents*v.basisPoints!/10000):v?.customerCents??supplierCents;
 const rule:MarkupRule=v?apparelMarkup(v):{id:"APPAREL-DEMO-CATALOG-ZERO-MARKUP",version:p.version,mode:"percent",basisPoints:0,fixedCents:0,fixedBasis:"unit"};
 return {supplierCents,customerCents,rule:{...rule,version:version?.version??p.version}};
}
export function versionedApparelProduct(org:string,member:string,p:SelectedCatalogProduct,side:"supplier"|"buyer",version?:string):SelectedCatalogProduct{
 if(!scoped(org,member)||!allowed(p.id)||version===p.version)return p;
 try{
  const v=activeApparelVersion(org,member,p.id,version);
  if(!v)return p;
  const original=selectedCatalogFixtures.find(x=>x.id===p.id)!;
  const skus=p.skus.map(s=>{const q=apparelSkuQuote(original,s.id,v);return {...s,price:(side==="supplier"?q.supplierCents:q.customerCents)/100}});
  return {...p,name:v.name,version:v.version,price:Math.min(...skus.map(s=>s.price)),skus};
 }catch{return {...p,stock:0,skus:p.skus.map(s=>({...s,stock:0}))}}
}
export async function submitApparelVersion(org:string,member:string,id:string,expectedVersion:string,name:string,price:string,reason:string,skuId?:string){
 if(!scoped(org,member)||!allowed(id)||!navigator.locks?.request)throw Error("当前仅支持指定服装演示商品变更");
 name=name.trim();reason=reason.trim();const supplierCents=parseDemoCny(price);
 if(!name||name.length>120||supplierCents===null||!reason||reason.length>500)throw Error("请填写有效商品名称、人民币供货价及变更原因");
 return navigator.locks.request(demoInventoryLock,()=>{
  const rows=readApparelVersionsStrict(),history=rows.filter(r=>r.productId===id);
  if(history.some(r=>r.status==="待审核"||r.status==="待核价发布"))throw Error("已有变更申请，请先完成审核");
  const original=selectedCatalogFixtures.find(p=>p.id===id)!,current=history.find(r=>r.status==="已发布");
  if(expectedVersion!==(current?.version??original.version))throw Error("生效版本已变化，请重新打开商品");
  if(skuId&&!original.skus.some(s=>s.id===skuId))throw Error("SKU 不属于该商品");
  if(skuId&&name!==(current?.name??original.name))throw Error("SKU 价格申请不可修改商品名称");
  if(name===(current?.name??original.name)&&original.skus.filter(s=>!skuId||s.id===skuId).every(s=>supplierCents===apparelSkuQuote(original,s.id,current).supplierCents))throw Error("没有资料变更");
  const n=Math.max(1,...history.map(r=>Number(r.version.slice(6))))+1;
  const row:ApparelVersion={id:"CHANGE-DEMO-"+crypto.randomUUID(),productId:id,version:"DEMO-V"+n,baseVersion:expectedVersion,name,supplierCents,...(skuId?{skuId}:{}),reason,createdAt:new Date().toISOString(),status:"待审核"};
  localStorage.setItem(apparelVersionKey,JSON.stringify([row,...rows]));window.dispatchEvent(new Event(apparelVersionChanged));window.dispatchEvent(new Event(inventoryChanged));return row;
 });
}

/** One reviewed version can change several independent SKU prices, leaving others intact. */
export async function submitApparelSkuPrices(org:string,member:string,id:string,expectedVersion:string,lines:readonly {skuId:string;price:string}[],reason:string){
 reason=reason.trim();
 if(!scoped(org,member)||!allowed(id)||!navigator.locks?.request||!reason||reason.length>500||!lines.length||lines.length>4||new Set(lines.map(l=>l.skuId)).size!==lines.length)throw Error("请填写有效 SKU 价格及变更原因");
 return navigator.locks.request(demoInventoryLock,()=>{
  const rows=readApparelVersionsStrict(),history=rows.filter(r=>r.productId===id),original=selectedCatalogFixtures.find(p=>p.id===id)!,current=history.find(r=>r.status==="已发布");
  if(history.some(r=>r.status==="待审核"||r.status==="待核价发布"))throw Error("已有变更申请，请先完成审核");
  if(expectedVersion!==(current?.version??original.version))throw Error("生效版本已变化，请重新打开商品");
  const prices=lines.map(l=>{const supplierCents=parseDemoCny(l.price);if(!original.skus.some(s=>s.id===l.skuId)||supplierCents===null)throw Error("SKU 或供货价无效");return {skuId:l.skuId,supplierCents}}).filter(l=>l.supplierCents!==apparelSkuQuote(original,l.skuId,current).supplierCents);
  if(!prices.length)throw Error("没有价格变更");
  const n=Math.max(1,...history.map(r=>Number(r.version.slice(6))))+1;
  const row:ApparelVersion={id:"CHANGE-DEMO-"+crypto.randomUUID(),productId:id,version:"DEMO-V"+n,baseVersion:expectedVersion,name:current?.name??original.name,supplierCents:prices[0].supplierCents,...(prices.length===1?{skuId:prices[0].skuId}:{skuPrices:prices}),reason,createdAt:new Date().toISOString(),status:"待审核"};
  localStorage.setItem(apparelVersionKey,JSON.stringify([row,...rows]));window.dispatchEvent(new Event(apparelVersionChanged));window.dispatchEvent(new Event(inventoryChanged));return row;
 });
}
