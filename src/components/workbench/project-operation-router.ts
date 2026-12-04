/**
 * Project operation registry. Never route from an AI-generated URL or a task title.
 * Business-source records are resolved by ID, tenant visibility and current state.
 * Existing modules own business mutation; this registry only chooses an entry point.
 */
export type ProjectOperation="store.check"|"listing.review"|"order.fulfill"|"goal.review"|"analysis.review"|"inventory.review"|"pod.review"|"product.review"|"project.inspect";
export type ProjectRouteInput={sourceKind?:string;sourceId?:string;sourceStoreId?:string;businessPath?:string;name?:string};
export type ProjectSource={kind:string;id:string;storeId?:string;path:string;state:string;platformProductId?:string;sku?:string;printId?:string;printVersion?:number;listingStage?:"missing"|"review"|"submit"|"overview"};
export type ProjectRoute={operation:ProjectOperation;mode:"inline"|"business"|"blocked";label:string;path?:string;reason?:string};
/**
 * Central, typed destination registry. Persisted businessPath is NEVER executable.
 * Source records must already be tenant/permission filtered by their readers.
 */
const bySource:Record<string,ProjectOperation>={listing:"listing.review",order:"order.fulfill",goal:"goal.review",analysis:"analysis.review",inventory:"inventory.review",store:"store.check",podPrint:"pod.review"};
const businessLabels:Record<string,string>={listing:"前往刊登记录",order:"前往订单履约记录",goal:"前往经营目标",analysis:"前往经营预警",inventory:"前往商品库存",store:"前往绑定店铺",podPrint:"前往印花审核记录"};
const validId=(id:string)=>id.length>0&&id.length<=180&&!/\p{Cc}/u.test(id);
function destination(source:ProjectSource):string|undefined{
 if(!validId(source.id)||!source.storeId||!validId(source.storeId))return;
 const id=encodeURIComponent(source.id),storeId=encodeURIComponent(source.storeId);
 switch(source.kind){
  case "listing": return (source.listingStage==="missing"?"/workbench/listing/missing":(source.listingStage==="review"||source.listingStage==="submit")?"/workbench/listing/review":source.listingStage==="overview"?"/workbench/listing":undefined)?.concat("?taskId=",id);
  case "store": return source.id==="store:"+source.storeId?"/workbench/stores?storeId="+storeId:undefined;
   case "podPrint": return source.printId&&validId(source.printId)&&source.printVersion&&Number.isSafeInteger(source.printVersion)&&source.printVersion>0?
    "/workbench/tools/mine?tool=pod&tab=review&printId="+encodeURIComponent(source.printId)+"&version="+source.printVersion:undefined;
   case "inventory": return source.platformProductId&&source.sku&&validId(source.platformProductId)&&validId(source.sku)?"/workbench/store-products?preview=1&storeId="+storeId+"&productId="+encodeURIComponent(source.platformProductId)+"&sku="+encodeURIComponent(source.sku):undefined;
   case "order": return "/workbench/store-orders?orderId="+id+"&storeId="+storeId;
  case "goal": return "/workbench/overview/goals?goalId="+id;
  case "analysis": return source.id==="store-analysis:"+source.storeId?"/workbench/overview/alerts?storeId="+storeId:undefined;
  default:return;
 }
}

export function resolveProjectOperation(task:ProjectRouteInput,sources:readonly ProjectSource[]):ProjectRoute{
 if(task.sourceKind){
  const operation=bySource[task.sourceKind];
  if(!operation||!task.sourceId)return {operation:"project.inspect",mode:"blocked",label:"检查来源",reason:"业务类型或原始记录 ID 缺失，请重新绑定业务记录"};
  const matches=sources.filter(source=>source.kind===task.sourceKind&&source.id===task.sourceId&&(!task.sourceStoreId||source.storeId===task.sourceStoreId));
  if(matches.length!==1)return {operation,mode:"blocked",label:"检查来源",reason:"业务来源不存在、存在重复、已失效或无访问权限，已阻止跳转"};
  const path=destination(matches[0]);
  return path?{operation,mode:"business",label:businessLabels[task.sourceKind],path}:{operation,mode:"blocked",label:"检查来源",reason:"缺少准确的业务记录定位信息，已阻止跳转"};
 }
 // Legacy URL strings are untrusted historical metadata. They cannot authorize navigation.
 // Even apparently specific print IDs/versions must be checked against current POD records.
 if(task.businessPath)return {operation:"project.inspect",mode:"inline",label:"核对业务来源",reason:"任务保存了旧业务入口，但未绑定经过验证的业务记录 ID。请先补充来源，不会跳转到老页面。"};
 return {operation:"project.inspect",mode:"inline",label:"在任务内确认",reason:"未关联独立业务记录，按当前任务的确认流程处理"};
}
