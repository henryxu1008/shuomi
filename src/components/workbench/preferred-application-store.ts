"use client";
import {withDemoReviewLock} from "./admin-demo-review";
import {readOwnProducts,ownProductUpdated,type OwnProductRecord} from "./showcase-own-product-data";
import {SHUOMI_ADAPTATION_TEMPLATE_ID,SHUOMI_ADAPTATION_TEMPLATE_NAME} from "./showcase-agent-template-store";
import {readOptimizedDatasets,optimizedDatasetsChanged,type OptimizedDataset,type OptimizedDatasetProduct} from "./showcase-optimized-datasets";

/** Showcase-only, tenant/member scoped preferred-supplier application records.
 * A browser demo decision is not an authenticated platform moderation result.
 * Production must persist applications and authorize review/publishing server-side.
 */
export type PreferredDecision="待审核"|"已通过"|"未通过";
export type PreferredSupply={stock:string;moq:string;dispatch:string;origin:string;pricing:string;returns:string; supplyKind?:"现货"|"定制"|"POD";warehouseMode?:"硕米仓库"|"已验证自有仓"|"新增自有仓";warehouseId?:string;warehouseName?:string;warehouseAddress?:string;currency?:string;unitPrice?:string;maxQuantity?:string;dropship?:boolean;packageWeight?:string;packageSize?:string;shippingCountries?:string;skuPrices?:Record<string,{price:string;quantity:string;moq?:string;weight?:string;size?:string}>;skuOverrides?:Record<string,{price?:string;quantity?:string;moq?:string;weight?:string;size?:string}>;defaultSkuQuantity?:string;defaultSkuMoq?:string;supplierName?:string;supplierContact?:string;supplierPhone?:string;supplierLocation?:string;supplierAgreement?:boolean;productionCapacity?:string; tierPrices?:string};
export const emptyPreferredSupply:PreferredSupply={stock:"",moq:"",dispatch:"",origin:"",pricing:"",returns:""};
export type PreferredSkuSnapshot={id:number;skuCode:string;name:string;images:string[]};
export type PreferredProductSnapshot={
 sourceProductId:string;sku:string;name:string;image:string;category:string;
 batchId:string;versionId:string;versionName:string;platform:string;site:string;
 description:string;skuCount:number;
 /** Captured at application submission; never hydrate from editable source after approval. */
 skuSnapshots?:PreferredSkuSnapshot[];
};
export function preferredApprovedImages(product:PreferredProductSnapshot):string[]{
 return [...new Set([product.image,...(product.skuSnapshots??[]).flatMap(s=>s.images)].filter((s):s is string=>typeof s==="string"&&s.trim().length>0))];
}
export function preferredApprovedSku(product:PreferredProductSnapshot,offerKey:string):PreferredSkuSnapshot|undefined{
 return product.skuSnapshots?.find(s=>offerKey===product.sourceProductId+":"+String(s.id));
}
/** Legacy rows retain only their recorded main image and opaque SKU offer keys. Do not substitute live source photos. */
export function preferredApprovedSkuId(product:PreferredProductSnapshot,offerKey:string):string{
 return preferredApprovedSku(product,offerKey)?.skuCode||offerKey;
}
export type PreferredApplicationRecord={
 id:string;createdAt:string;updatedAt:string;status:PreferredDecision;
 reviewNote:string;reviewOrigin:"未审核"|"仅演示";
 products:PreferredProductSnapshot[];supply:PreferredSupply;
 secondaryOptimization?: "待二次优化"|"已完成";
};
export type PreferredCandidate={
 product:OwnProductRecord;optimized?:OptimizedDataset;
 snapshot?:PreferredProductSnapshot;
 status:"待申请"|"审核中"|"审核未通过"|"待二次优化"|"已入选";
 lastRejected?:string;
};
const key=(org:string,member:string)=>"shuomi:preferred-applications-demo-v2:"+encodeURIComponent(org)+":"+encodeURIComponent(member);
// Explicit administrator-demo workspace only. Do not share supplier contacts, phone, address, prices or documents.
export const preferredReviewBridgePrefix="shuomi:admin-review-demo-v1:selection:";
const bridgeScope=(org:string,member:string)=>org==="SM-ENT-000001"&&member==="admin";
const bridgeKey=(id:string)=>preferredReviewBridgePrefix+encodeURIComponent(id);
type BridgeReview={schema:1;section:"selectionReview";id:string;organizationId:string;memberId:string;productCount:number;skuCount:number;createdAt:string;status:PreferredDecision;updatedAt:string;reviewNote?:string;productKeys?:string[]};
function readBridge(org:string,member:string,id:string):BridgeReview|null{
 if(!bridgeScope(org,member))return null;
 try{const x=JSON.parse(localStorage.getItem(bridgeKey(id))||"null");return x?.schema===1&&x.section==="selectionReview"&&x.id===id&&x.organizationId===org&&x.memberId===member&&["待审核","已通过","未通过"].includes(x.status)?x:null}catch{return null}
}
function shareBridge(org:string,member:string,row:PreferredApplicationRecord,productKeys?:string[]){
 if(!bridgeScope(org,member))return;
 try{const old=readBridge(org,member,row.id);if(old&&old.status!=="待审核")return;
 const record:BridgeReview={schema:1,section:"selectionReview",id:row.id,organizationId:org,memberId:member,productCount:row.products.length,skuCount:row.products.reduce((n,p)=>n+p.skuCount,0),...((productKeys||old?.productKeys)?{productKeys:productKeys||old?.productKeys}:{}),createdAt:row.createdAt,status:row.status,updatedAt:row.updatedAt,...(row.status!=="待审核"?{reviewNote:row.reviewNote.slice(0,500)}:{})};
 localStorage.setItem(bridgeKey(row.id),JSON.stringify(record));}catch{throw Error("演示审核队列保存失败，请检查浏览器存储权限")}
}
export const preferredApplicationChanged="shuomi:preferred-applications-changed";
const signal=(org:string,member:string)=>{window.dispatchEvent(new CustomEvent(preferredApplicationChanged,{detail:{organizationId:org,memberId:member}}));};
export function readPreferredApplications(org:string,member:string):PreferredApplicationRecord[]{
 if(typeof window==="undefined")return [];
 try{
  const data:unknown=JSON.parse(sessionStorage.getItem(key(org,member))||"[]");
  const rows=Array.isArray(data)?data.filter((row):row is PreferredApplicationRecord=>
   Boolean(row&&typeof row==="object"&&typeof row.id==="string"&&["待审核","已通过","未通过"].includes(row.status)&&Array.isArray(row.products)&&row.supply&&typeof row.createdAt==="string")
  ):[];
  let changed=false;
  const next=rows.map(row=>{const review=readBridge(org,member,row.id);if(row.status!=="待审核"||!review||review.status==="待审核")return row;changed=true;const approved=review.status==="已通过";return {...row,status:review.status,updatedAt:review.updatedAt,reviewOrigin:"仅演示" as const,secondaryOptimization:approved?"待二次优化" as const:undefined,reviewNote:approved?"后台演示审核通过，待官方模板二次优化；尚未进入优选展示。"+(review.reviewNote?" 审核意见："+review.reviewNote:""):review.reviewNote||"后台演示审核未通过，请补充后重新申请。"}});
  if(changed)sessionStorage.setItem(key(org,member),JSON.stringify(next));
  return next;
 }catch{return []}
}
function findOptimizedProduct(own:OwnProductRecord,versions:OptimizedDataset[]){
 const matches:{dataset:OptimizedDataset;entry:OptimizedDatasetProduct}[]=[];
 for(const dataset of versions){
  if(dataset.sourceKind!=="自有商品库"||dataset.sourceBatchId!==own.batchId)continue;
  for(const entry of dataset.products){
   if(entry.sourceProductId===own.id||
    (entry.skuCodes?.length>0&&own.skus.some(sku=>Boolean(sku.skuCode)&&entry.skuCodes.includes(sku.skuCode!)))){
    matches.push({dataset,entry});
   }
  }
 }
 matches.sort((a,b)=>b.dataset.version-a.dataset.version||String(b.dataset.createdAt).localeCompare(String(a.dataset.createdAt)));
 return matches[0];
}
export function readPreferredCandidates(org:string,member:string):PreferredCandidate[]{
 const own=readOwnProducts(org,member),applications=readPreferredApplications(org,member);
 // Candidate source is the approved own-product library only.
 return own.filter(p=>p.status==="已入库"&&!p.missing.length&&p.skus.length>0).map(product=>{
  const latest=applications.filter(record=>record.products.some(p=>p.sourceProductId===product.id))
   .sort((a,b)=>b.createdAt.localeCompare(a.createdAt))[0];
  const sourceSnapshot:PreferredProductSnapshot={
   sourceProductId:product.id,
   sku:product.skus.map(p=>p.skuCode||String(p.id)).join(" / "),
   name:product.skus[0].name,
   image:product.skus[0].images.find(Boolean)||"",
   category:product.name,
   batchId:product.batchId,
   versionId:"shuomi-own-intake:"+product.id,
   versionName:"自有商品已入库",
   platform:"硕米平台",
   site:"自有商品库",
   description:product.skus[0].description,
   skuCount:product.skus.length,
   skuSnapshots:product.skus.map(s=>({id:s.id,skuCode:s.skuCode||String(s.id),name:s.name,images:[...s.images]}))
  };
  const status:PreferredCandidate["status"]=latest?.status==="已通过"
    ?latest.secondaryOptimization==="已完成"?"已入选":"待二次优化"
    :latest?.status==="待审核"?"审核中"
    :latest?.status==="未通过"?"审核未通过":"待申请";
  return {product,snapshot:sourceSnapshot,status,
   lastRejected:latest?.status==="未通过"?latest.reviewNote:undefined};
 });
}
function validateSupply(supply:PreferredSupply){
 const moq=Number(supply.moq),stock=Number(supply.stock);
 if(!Number.isSafeInteger(moq)||moq<1)throw Error("请填写有效的最小起订量");
 if(!Number.isSafeInteger(stock)||stock<1||moq>stock)throw Error("请填写有效的可售库存或可接单量，且不能小于起订量");
 if(!supply.dispatch.trim()||!supply.origin.trim())throw Error("请补充发货或生产时效及发货地");
 if(supply.supplyKind){
  if(!supply.supplierName?.trim()||!supply.supplierContact?.trim()||!supply.supplierPhone?.trim()||!supply.supplierAgreement)throw Error("请完善供应商档案并同意合作规则");
  // Each SKU owns its own price, weight and dimensions; bulk defaults are optional.
  // Destination coverage and aftersales terms are agreed with the Shuomi account manager, not collected here.
  if(supply.supplyKind==="现货"&&supply.warehouseMode==="新增自有仓"&&(!supply.warehouseName?.trim()||!supply.warehouseAddress?.trim()))throw Error("请填写新增自有仓名称与地址以提交仓库验证");
  if(supply.supplyKind==="现货"&&supply.warehouseMode==="已验证自有仓"&&!supply.warehouseId)throw Error("请选择已验证的自有仓库");
  const skuOffers=Object.values(supply.skuPrices??{});
  if(!skuOffers.length||skuOffers.some(v=>!Number.isFinite(Number(v.price))||Number(v.price)<=0||!Number.isSafeInteger(Number(v.quantity))||Number(v.quantity)<0||
   (v.moq!==undefined&&(!Number.isSafeInteger(Number(v.moq))||Number(v.moq)<1))||
   (!v.weight?.trim()||!Number.isFinite(Number(v.weight))||Number(v.weight)<=0)||
   (!v.size?.trim()||!/^\s*\d+(?:\.\d+)?\s*[x×*]\s*\d+(?:\.\d+)?\s*[x×*]\s*\d+(?:\.\d+)?\s*$/.test(v.size))))
   throw Error("请补充有效的 SKU 报价、库存、起订量及包装规格（长×宽×高）");

 }
}

export function submitPreferredDemoApplication(org:string,member:string,productIds:string[],supply:PreferredSupply,productKeys?:string[]):PreferredApplicationRecord{
 if(typeof window==="undefined")throw Error("演示申请只能在浏览器中操作");
 const ids=[...new Set(productIds)];
 if(!ids.length)throw Error("请先选择至少一件可申请商品");
 validateSupply(supply);
 const candidates=readPreferredCandidates(org,member);
 const eligible=ids.map(id=>candidates.find(c=>c.product.id===id));
 if(eligible.some(c=>!c||!["待申请","审核未通过"].includes(c.status)||!c.snapshot))throw Error("所选商品已变化或尚未完成自有商品入库审核或已发起优选申请，请刷新商品列表");
 const now=new Date().toISOString();
 const row:PreferredApplicationRecord={
  id:"SQ-DEMO-"+Date.now().toString(36).toUpperCase()+"-"+Math.random().toString(36).slice(2,6).toUpperCase(),
  createdAt:now,updatedAt:now,status:"待审核",
  reviewNote:"演示申请已记录，等待审核。正式业务需要服务端审核与通知。",
  reviewOrigin:"未审核",
  products:eligible.map(c=>({...c!.snapshot!})),supply:{...supply}
 };
 const records=readPreferredApplications(org,member);
 sessionStorage.setItem(key(org,member),JSON.stringify([row,...records]));
 try{shareBridge(org,member,row,productKeys)}catch(e){sessionStorage.setItem(key(org,member),JSON.stringify(records));throw e}
 signal(org,member);
 return row;
}
/** Hash only opaque demo source IDs; no product names, supplier data or prices enter the shared queue. */
export async function submitPreferredDemoApplicationLocked(org:string,member:string,productIds:string[],supply:PreferredSupply){
 if(!bridgeScope(org,member))return submitPreferredDemoApplication(org,member,productIds,supply);
 const fingerprints=await Promise.all([...new Set(productIds)].map(async id=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(org+":"+member+":"+id)))).map(x=>x.toString(16).padStart(2,"0")).join("")));
 return withDemoReviewLock(()=>{
  for(let i=0;i<localStorage.length;i++){
   const k=localStorage.key(i);if(!k?.startsWith(preferredReviewBridgePrefix))continue;
   const id=decodeURIComponent(k.slice(preferredReviewBridgePrefix.length)),row=readBridge(org,member,id);
   if(row&&row.status!=="未通过"&&Array.isArray(row.productKeys)&&row.productKeys.some(p=>fingerprints.includes(p)))throw Error("所选商品已有待审核或已通过的申请，请在原申请页面查看。");
  }
  return submitPreferredDemoApplication(org,member,productIds,supply,fingerprints);
 });
}
/** Explicit demo review controls; never imply the browser has authority to approve real suppliers. */
export function simulatePreferredReview(org:string,member:string,id:string,decision:"已通过"|"未通过",reason?:string):PreferredApplicationRecord{
 if(typeof window==="undefined")throw Error("当前无法执行演示审核");
 const rows=readPreferredApplications(org,member),row=rows.find(item=>item.id===id);
 if(!row||row.status!=="待审核")throw Error("仅允许审核当前账号下的待审核演示申请");
 const next={...row,status:decision,secondaryOptimization:decision==="已通过"?"待二次优化" as const:undefined,updatedAt:new Date().toISOString(),reviewOrigin:"仅演示" as const,
  reviewNote:decision==="已通过"?"演示申请审核通过，待使用官方「硕米适配」模板完成二次优化；尚未进入优选展示。":reason?.trim()||"演示审核未通过：请补充资料后重新发起申请。"};
 shareBridge(org,member,next);
 sessionStorage.setItem(key(org,member),JSON.stringify(rows.map(item=>item.id===id?next:item)));
 signal(org,member);
 return next;
}
export async function simulatePreferredReviewLocked(org:string,member:string,id:string,decision:"已通过"|"未通过",reason?:string){
 return bridgeScope(org,member)?withDemoReviewLock(()=>simulatePreferredReview(org,member,id,decision,reason)):simulatePreferredReview(org,member,id,decision,reason);
}
/** Explicit second-stage demo operation after a distinct preferred application approval.
 * It preserves the source-product version and never pretends that an AI model ran.
 */
export function completePreferredSecondaryOptimizationDemo(org:string,member:string,id:string):PreferredApplicationRecord{
 const rows=readPreferredApplications(org,member);
 const row=rows.find(item=>item.id===id);
 if(!row||row.status!=="已通过")throw Error("优选申请审核通过后才可执行二次优化");
 if(row.secondaryOptimization==="已完成")return row;
 const own=readOwnProducts(org,member);
 if(row.products.some(p=>!own.some(source=>source.id===p.sourceProductId&&source.status==="已入库")))
  throw Error("原始自有商品已不存在或未入库，无法完成二次优化");
 const next:PreferredApplicationRecord={
  ...row,secondaryOptimization:"已完成",updatedAt:new Date().toISOString(),
  products:row.products.map(product=>({
   ...product,
   versionId:"shuomi-official-secondary-demo:"+SHUOMI_ADAPTATION_TEMPLATE_ID+":"+product.sourceProductId,
   versionName:SHUOMI_ADAPTATION_TEMPLATE_NAME+" · 二次优化（演示）"
  })),
  reviewNote:"申请审核已通过；已使用官方「硕米适配」模板完成本地演示字段整理，非真实 AI 生成或正式平台发布。"
 };
 sessionStorage.setItem(key(org,member),JSON.stringify(rows.map(item=>item.id===id?next:item)));
 signal(org,member);
 return next;
}
/** Only approved snapshots appear in the preferred showcase; originals are untouched. */
export function readDemoSelectedCatalog(org:string,member:string):{applicationId:string;product:PreferredProductSnapshot;supply:PreferredSupply;reviewOrigin:string}[]{
 const map=new Map<string,{applicationId:string;product:PreferredProductSnapshot;supply:PreferredSupply;reviewOrigin:string}>();
 for(const record of readPreferredApplications(org,member).filter(row=>row.status==="已通过"&&row.secondaryOptimization==="已完成")){
  for(const product of record.products)if(!map.has(product.sourceProductId))map.set(product.sourceProductId,{
   applicationId:record.id,product,supply:record.supply,reviewOrigin:record.reviewOrigin
  });
 }
 return [...map.values()];
}
export {ownProductUpdated,optimizedDatasetsChanged};
