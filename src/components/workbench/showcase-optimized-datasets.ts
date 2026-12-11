"use client";
import {readShowcaseUploadTasks,type ShowcaseUploadTask} from "./listing/showcase-upload-tasks";
import {readDemoCollectionBatches} from "./showcase-collection-batches";
import {readOwnProducts} from "./showcase-own-product-data";

/** Immutable, reusable adapted-product snapshots. Never merge them into original inventory.
 * Demo session storage only. A real service must authenticate upload receipts server-side.
 */
export type VersionSkuSnapshot={sku:string;spec?:string;merchantSku?:string;platformSku?:string;originalPrice?:string;originalStock?:string;submittedPrice?:string;submittedStock?:string;listingPrice?:string;listingStock?:string};
export type OriginalPricingBaseline={sourceProductId:string;skus:VersionSkuSnapshot[]};
export function readOriginalPricingBaseline(org:string,member:string,kind:string,batchId:string,ids:string[]):OriginalPricingBaseline[]{
 if(kind==="采集批次"){
 const batch=readDemoCollectionBatches(org,member).find(b=>b.id===batchId);
 return ids.map(id=>{const p=batch?.products.find(x=>x.id===id);return {sourceProductId:id,skus:p?.variantDetails?.length?p.variantDetails.map(v=>({sku:v.sku,spec:v.label,originalPrice:v.price,originalStock:v.stock})):p?[{sku:p.sku,spec:p.variants?.join(" / "),originalPrice:p.price}]:[]}})
 }
 const own=readOwnProducts(org,member);
 return ids.map(id=>{const p=own.find(x=>x.id===id&&x.batchId===batchId);return {sourceProductId:id,skus:(p?.originalSkus??p?.skus??[]).map(v=>({sku:v.skuCode??String(v.id),spec:v.name,originalPrice:v.price,originalStock:v.stock===undefined?undefined:String(v.stock)}))}})
}
export type OptimizedDatasetProduct={
 sourceProductId:string;name:string;images:string[];description:string;
 skuCodes:string[]; skuSnapshots?:VersionSkuSnapshot[]; detailImages?:string[]; category?:string; attributes?:Record<string,string>; demoListingStatus?:PlatformListingStatus;
};
export type PlatformReviewStatus="待审核"|"审核中"|"审核通过"|"审核驳回";
export type PlatformListingStatus="未上架"|"已上架"|"已下架";
export type OptimizedDataset={
 id:string;name:string;createdAt:string;version:number;
 sourceKind:"采集批次"|"自有商品库";sourceBatchId:string;sourceBatchName:string;
 platform:string;site:string;language:string;storeName:string;
 uploadTaskId:string;externalReceiptId:string;
 /** Explicit approved optimization revision, independent of upload receipts. */
 optimizationVersionKey?:string;
 acceptedAt?:string;reviewStatus?:PlatformReviewStatus;listingStatus?:PlatformListingStatus;reviewUpdatedAt?:string;
 products:OptimizedDatasetProduct[];
 /** All local submission IDs for this reusable content version, including repeat uploads. */
 demoSubmissionTaskIds?:string[];
 demo?:true;storeType?:string;simulatedPlatformProductId?:string;simulatedReceiptId?:string;demoListingSummary?:string;versionListingSummary?:string;
};
const key=(org:string,member:string)=>"shuomi:optimized-datasets-v1:"+org+":"+member;
const statusKey=(org:string,member:string)=>"shuomi:optimized-dataset-platform-states-v1:"+org+":"+member;
export type DatasetPlatformState={datasetId:string;reviewStatus:PlatformReviewStatus;listingStatus:PlatformListingStatus;updatedAt:string};
const readStates=(org:string,member:string):DatasetPlatformState[]=>{try{const data:unknown=JSON.parse(sessionStorage.getItem(statusKey(org,member))||"[]");return Array.isArray(data)?data.filter((x):x is DatasetPlatformState=>Boolean(x&&typeof x==="object"&&"datasetId"in x&&"reviewStatus"in x&&"listingStatus"in x)):[]}catch{return []}};
export const optimizedDatasetsChanged="shuomi:optimized-datasets-changed";
export function readOptimizedDatasets(org:string,member:string):OptimizedDataset[]{
 if(typeof window==="undefined")return [];
 try{
  const value:unknown=JSON.parse(sessionStorage.getItem(key(org,member))||"[]");
  if(!Array.isArray(value))return [];
  const states=new Map(readStates(org,member).map(s=>[s.datasetId,s]));
  return value.filter((v):v is OptimizedDataset=>Boolean(v&&typeof v==="object"&&"id"in v&&typeof v.id==="string"&&"products"in v&&Array.isArray(v.products)&&"sourceBatchId"in v&&"language"in v&&"platform"in v&&"site"in v)).map(v=>({...v,acceptedAt:v.acceptedAt||v.createdAt,reviewStatus:states.get(v.id)?.reviewStatus??v.reviewStatus??"待审核",listingStatus:states.get(v.id)?.listingStatus??v.listingStatus??"未上架",reviewUpdatedAt:states.get(v.id)?.updatedAt??v.reviewUpdatedAt}));
 }catch{return [];}
}
/** Call only after a verified platform success response from a trusted service.
 * Client-submitted success flags are never adequate evidence.
 */
export function saveVerifiedOptimizedDataset(
 org:string,member:string,
 payload:Omit<OptimizedDataset,"id"|"createdAt"|"version"|"acceptedAt"|"reviewStatus"|"listingStatus"|"reviewUpdatedAt">,
 verifiedReceipt:{verifiedBy:"platform-callback";taskId:string;externalReceiptId:string;acceptedAt?:string;result?:"accepted"|"rejected"}|null
):OptimizedDataset{
 if(!verifiedReceipt||verifiedReceipt.result!=="accepted"||verifiedReceipt.verifiedBy!=="platform-callback"||verifiedReceipt.taskId!==payload.uploadTaskId||verifiedReceipt.externalReceiptId!==payload.externalReceiptId||!verifiedReceipt.externalReceiptId.trim())
  throw Error("缺少已核实的上传成功回执，不能保存为已优化数据集");
 if(typeof window==="undefined")throw Error("演示存储不可用");
 if(!payload.products.length||!payload.sourceBatchId.trim()||!payload.platform.trim()||!payload.site.trim()||!payload.language.trim())throw Error("优化版本信息不完整");
 const existing=readOptimizedDatasets(org,member);
 const duplicate=existing.find(d=>d.uploadTaskId===payload.uploadTaskId&&d.externalReceiptId===payload.externalReceiptId);
 if(duplicate)return duplicate;
 const sameLineage=existing.filter(d=>d.sourceKind===payload.sourceKind&&d.sourceBatchId===payload.sourceBatchId&&d.platform===payload.platform&&d.site===payload.site&&d.language===payload.language);
 const revisionKey=payload.optimizationVersionKey||"initial";
 const acceptedRevision=sameLineage.find(d=>(d.optimizationVersionKey||"initial")===revisionKey);
 // Each receipt remains separately auditable, but a receipt does not create a
 // new content version. Only an explicitly approved revision key can do that.
 if(payload.optimizationVersionKey&&!acceptedRevision&&sameLineage.length){
  const prior=new Map(sameLineage.flatMap(d=>d.products.map(p=>[p.sourceProductId,p] as const)));
  const changed=payload.products.some(p=>{
   const old=prior.get(p.sourceProductId);
   return old&&JSON.stringify([p.name,p.description,p.images,p.category,p.attributes,p.skuCodes])!==JSON.stringify([old.name,old.description,old.images,old.category,old.attributes,old.skuCodes]);
  });
  if(!changed)throw Error("未发现商品内容变化，不能仅凭重复上传创建新优化版本");
 }
 const revision=acceptedRevision?.version??(sameLineage.reduce((n,d)=>Math.max(n,d.version),0)+1);
 const record:OptimizedDataset={...payload,id:"OPT-"+crypto.randomUUID(),version:revision,createdAt:new Date().toLocaleString("zh-CN",{hour12:false}),acceptedAt:verifiedReceipt.acceptedAt||new Date().toISOString(),reviewStatus:"待审核",listingStatus:"未上架"};
 sessionStorage.setItem(key(org,member),JSON.stringify([record,...existing]));
 window.dispatchEvent(new CustomEvent(optimizedDatasetsChanged,{detail:{organizationId:org,memberId:member}}));
 return record;
}

/** Apply subsequent review / listing callbacks separately: never create new versions.
 * This store is a showcase. Production must authenticate callbacks and enforce tenant permissions on the server.
 */
export function updateOptimizedDatasetPlatformState(
 org:string,member:string,datasetId:string,
 next:Pick<DatasetPlatformState,"reviewStatus"|"listingStatus">,
 verified:{verifiedBy:"platform-callback";externalReceiptId:string}|null
):OptimizedDataset{
 if(!verified||verified.verifiedBy!=="platform-callback")throw Error("必须收到经验证的平台状态回执");
 const records=readOptimizedDatasets(org,member),record=records.find(d=>d.id===datasetId);
 if(!record||verified.externalReceiptId!==record.externalReceiptId)throw Error("平台回执与商品版本不匹配");
 const validReview:PlatformReviewStatus[]=["待审核","审核中","审核通过","审核驳回"];
 const validListing:PlatformListingStatus[]=["未上架","已上架","已下架"];
 if(!validReview.includes(next.reviewStatus)||!validListing.includes(next.listingStatus))throw Error("平台状态不合法");
 if(next.listingStatus==="已上架"&&next.reviewStatus!=="审核通过")throw Error("尚未审核通过，不能标记为已上架");
 if(next.reviewStatus==="审核驳回"&&next.listingStatus==="已上架")throw Error("审核驳回不能保持已上架");
 const states=readStates(org,member).filter(s=>s.datasetId!==datasetId);
 const state:DatasetPlatformState={datasetId,reviewStatus:next.reviewStatus,listingStatus:next.listingStatus,updatedAt:new Date().toISOString()};
 sessionStorage.setItem(statusKey(org,member),JSON.stringify([...states,state]));
 window.dispatchEvent(new CustomEvent(optimizedDatasetsChanged,{detail:{organizationId:org,memberId:member}}));
 return {...record,...state};
}

/** Browser-only accepted snapshots. Never pass these to verified callback APIs. Stable task IDs
 * backfill previously accepted demo submissions without re-running listing or inventing receipts. */
export function readReusableOptimizedDatasets(org:string,member:string,observedTasks?:readonly ShowcaseUploadTask[]):OptimizedDataset[]{
 const verified=readOptimizedDatasets(org,member);
 const names=new Map(readDemoCollectionBatches(org,member).map(b=>[b.id,b.name]));
 const tasks=(observedTasks??readShowcaseUploadTasks(org,member)).filter(t=>t.organizationId===org&&t.memberId===member&&t.status==="模拟已提交"&&t.demoSubmission?.result==="模拟提交成功"&&t.demoProduct&&t.source!=="数据集").sort((a,b)=>a.demoSubmission!.submittedAt.localeCompare(b.demoSubmission!.submittedAt)||a.id.localeCompare(b.id));
 const result:OptimizedDataset[]=[];
 const verifiedGroups=new Map<string,OptimizedDataset>();
 // Keep the original platform receipt records intact in storage. The data
 // library groups their products into one version per approved content revision.
 for(const d of [...verified].sort((a,b)=>(a.acceptedAt||a.createdAt).localeCompare(b.acceptedAt||b.createdAt))){
  const identity=JSON.stringify([d.sourceKind,d.sourceBatchId,d.platform,d.site,d.language,d.optimizationVersionKey||"initial"]);
  const existing=verifiedGroups.get(identity);
  if(existing){
   const known=new Set(existing.products.map(p=>p.sourceProductId));
   existing.products.push(...d.products.filter(p=>!known.has(p.sourceProductId)));
   const same=verified.filter(v=>v.sourceKind===d.sourceKind&&v.sourceBatchId===d.sourceBatchId&&v.platform===d.platform&&v.site===d.site&&v.language===d.language&&(v.optimizationVersionKey||"initial")===(d.optimizationVersionKey||"initial"));
   const listed=same.filter(v=>v.listingStatus==="已上架").length;
   existing.versionListingSummary=listed===0?"未上架":listed===same.length?"已上架":"部分已上架（"+listed+"/"+same.length+" 个回执）";
   continue;
  }
  const clone={...d,sourceBatchName:d.sourceKind==="采集批次"?names.get(d.sourceBatchId)??d.sourceBatchName:d.sourceBatchName,products:[...d.products],versionListingSummary:d.listingStatus??"未上架"};
  verifiedGroups.set(identity,clone);
  result.push(clone);
 }
 // Upload task IDs / receipts describe submissions, not data revisions. One source
 // batch, source version, marketplace, site and explicit optimization revision
 // forms a reusable snapshot. Re-uploading it must not generate V3, V4, etc.
 const groups=new Map<string,OptimizedDataset>();
 for(const t of tasks){
  if(verified.some(d=>d.uploadTaskId===t.id))continue;
  const p=t.demoProduct!;
  const language=t.region==="美国站"?"英语":"站点适配";
  const batchName=t.source==="采集批次"?names.get(t.batchId)??t.batchName:t.batchName;
  const revisionKey=t.optimizationVersionKey||"initial";
  const identity=JSON.stringify([t.source,t.batchId,t.platform,t.region,language,revisionKey]);
  const images=[...new Set([...Object.values(t.imageEdits??{}).flatMap(x=>x.main??[]),...p.optimizedImages,...(p.variantImageGroups??[]).flatMap(g=>g.optimizedImages.map(x=>x.url))])];
  const skus=p.variantDetails?.map(v=>t.textEdits?.merchantSkuCodes?.[v.sku]??v.sku)??t.productIds;
  const baseline=t.originalPricingBaseline??readOriginalPricingBaseline(org,member,t.source,t.batchId,t.productIds);
  const products:OptimizedDatasetProduct[]=t.productIds.map(id=>({demoListingStatus:t.demoSubmission!.listingStatus??"未上架",sourceProductId:id,name:t.textEdits?.title??p.optimizedName,description:t.textEdits?.description??p.optimizedDescription,images:[...images],skuCodes:[...skus],category:t.textEdits?.categoryPath,detailImages:Object.values(t.imageEdits??{}).flatMap(x=>x.detail??[]),skuSnapshots:(baseline.find(x=>x.sourceProductId===id)?.skus??[]).map(v=>({...v,merchantSku:t.textEdits?.merchantSkuCodes?.[v.sku]}))}));
  const grouped=groups.get(identity);
  if(grouped){
   grouped.demoSubmissionTaskIds!.push(t.id);
   // Append only new source products. Repeated uploads of an already included
   // product are execution history, not changes to the version snapshot.
   const known=new Set(grouped.products.map(item=>item.sourceProductId));
   grouped.products.push(...products.filter(item=>!known.has(item.sourceProductId)));
   const listed=grouped.products.filter(item=>item.demoListingStatus==="已上架").length;
   const delisted=grouped.products.filter(item=>item.demoListingStatus==="已下架").length;
    grouped.demoListingSummary=listed===0?(delisted===grouped.products.length?"已下架":delisted>0?"部分已下架（"+delisted+"/"+grouped.products.length+"）":"未上架"):listed===grouped.products.length?"已上架":"部分已上架（"+listed+"/"+grouped.products.length+"）";grouped.versionListingSummary=grouped.demoListingSummary;
   continue;
  }
  const version=result.filter(d=>d.sourceKind===t.source&&d.sourceBatchId===t.batchId&&d.platform===t.platform&&d.site===t.region&&d.language===language).reduce((n,d)=>Math.max(n,d.version),0)+1;
  const snapshot:OptimizedDataset={id:"DEMO-OPT-"+t.id,name:batchName+" · "+t.platform+" "+t.region+"优化版（演示）",createdAt:t.demoSubmission!.submittedAt,acceptedAt:t.demoSubmission!.submittedAt,version,sourceKind:t.source as OptimizedDataset["sourceKind"],sourceBatchId:t.batchId,sourceBatchName:batchName,platform:t.platform,site:t.region,language,storeName:t.storeName,storeType:t.storeType,uploadTaskId:t.id,externalReceiptId:"",reviewStatus:"审核通过",listingStatus:t.demoSubmission!.listingStatus??"未上架",simulatedPlatformProductId:t.demoSubmission!.simulatedPlatformProductId,simulatedReceiptId:t.demoSubmission!.simulatedReceiptId,demo:true,demoSubmissionTaskIds:[t.id],demoListingSummary:t.demoSubmission!.listingStatus??"未上架",versionListingSummary:t.demoSubmission!.listingStatus??"未上架",products};
  groups.set(identity,snapshot);
  result.push(snapshot);
 }
 return result;
}
