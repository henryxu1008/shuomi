import type {ListingVariantDetail,ListingVariantImageGroup,ShowcaseUploadTask} from "./showcase-upload-tasks";

export function buildListingVariantGroups(details:ListingVariantDetail[]):ListingVariantImageGroup[]{
 const groups=new Map<string,ListingVariantImageGroup>();
 for(const variant of details){
  const id=variant.color.trim().toLowerCase();
  if(!groups.has(id))groups.set(id,{id,color:variant.color,skuIds:[],originalImages:[],optimizedImages:[],version:1});
  const group=groups.get(id)!;
  if(!group.skuIds.includes(variant.sku))group.skuIds.push(variant.sku);
  if(variant.image&&!group.originalImages.includes(variant.image))group.originalImages.push(variant.image);
 }
 return [...groups.values()];
}

export function upgradeLegacyListingTask(task:ShowcaseUploadTask):ShowcaseUploadTask{
 const data=task.demoProduct;
 // Upgrade previous multi-variant sessions without resetting the original status or review fields.
 if(!task.id.startsWith("SHUOMI-AMZ-AI-MULTI:")||!data?.variantDetails?.length)return task;
 const groups=buildListingVariantGroups(data.variantDetails).map(base=>{
  const prior=data.variantImageGroups?.find(item=>item.id===base.id);
  if(!prior)return base;
  return {...base,optimizedImages:prior.optimizedImages??[],version:prior.version??1,reviewedAt:prior.reviewedAt};
 });
 return {...task,demoProduct:{...data,variantImageGroups:groups,
   // Old fixture mistakenly copied original photos into optimizedImages; never present them as generated output.
   optimizedImages:[]}};
}
