/**
 * Project operation registry. Never route from an AI-generated URL or a task title.
 * Business-source records are resolved by ID, tenant visibility and current state.
 * Existing modules own business mutation; this registry only chooses an entry point.
 */
export type ProjectOperation="store.check"|"listing.review"|"order.fulfill"|"goal.review"|"analysis.review"|"pod.review"|"product.review"|"project.inspect";
export type ProjectRouteInput={sourceKind?:string;sourceId?:string;sourceStoreId?:string;businessPath?:string;name?:string};
export type ProjectSource={kind:string;id:string;storeId?:string;path:string;state:string};
export type ProjectRoute={operation:ProjectOperation;mode:"inline"|"business"|"blocked";label:string;path?:string;reason?:string};
const rules:Record<Exclude<ProjectOperation,"project.inspect"|"store.check">,{prefixes:readonly string[];label:string}>={
 "listing.review":{prefixes:["/workbench/listing","/workbench/listing/missing","/workbench/listing/review"],label:"前往刊登管理"},
 "order.fulfill":{prefixes:["/workbench/store-orders"],label:"前往订单履约"},
 "goal.review":{prefixes:["/workbench/overview/goals"],label:"前往目标管理"},
 "analysis.review":{prefixes:["/workbench/overview/alerts"],label:"前往经营预警"},
 "pod.review":{prefixes:["/workbench/tools/mine"],label:"前往 POD 管理工具"},
 "product.review":{prefixes:["/workbench/store-products"],label:"前往店铺商品"}
};
const bySource:Record<string,ProjectOperation>={listing:"listing.review",order:"order.fulfill",goal:"goal.review",analysis:"analysis.review"};
function knownPath(raw:string,operation:Exclude<ProjectOperation,"project.inspect"|"store.check">):string|undefined{
 if(!raw.startsWith("/")||raw.startsWith("//")||raw.includes("\\")||raw.includes("#"))return;
 try{
  const url=new URL(raw,"https://example.invalid");
  if(url.origin!=="https://example.invalid")return;
  if(!rules[operation].prefixes.includes(url.pathname))return;
  // Permit only record-specific selection parameters; ignore any arbitrary query data.
  const allowed=new Set(["storeId","orderId","taskId","goalId","tool","tab","printId","version"]);
  const clean=new URLSearchParams();
  url.searchParams.forEach((value,key)=>{if(allowed.has(key)&&value.length<=180)clean.set(key,value)});
  return url.pathname+(clean.size?"?"+clean.toString():"");
 }catch{return}
}
export function resolveProjectOperation(task:ProjectRouteInput,sources:readonly ProjectSource[]):ProjectRoute{
 if(task.sourceKind){
  const operation=bySource[task.sourceKind];
  if(!operation||!task.sourceId)return {operation:"project.inspect",mode:"blocked",label:"查看异常",reason:"未登记的业务操作或缺失来源记录"};
  const source=sources.find(s=>s.kind===task.sourceKind&&s.id===task.sourceId&&(!task.sourceStoreId||s.storeId===task.sourceStoreId));
  if(!source)return {operation,mode:"blocked",label:"检查来源",reason:"原业务记录不存在、已失效或当前账号无权访问"};
  const path=knownPath(source.path,operation as Exclude<ProjectOperation,"project.inspect"|"store.check">);
  return path?{operation,mode:"business",label:rules[operation as keyof typeof rules].label,path}:{operation,mode:"blocked",label:"检查来源",reason:"业务入口未登记，已阻止错误跳转"};
 }
 const raw=task.businessPath??"";
 // Legacy store-check task: evaluate inside project even when an old store URL exists.
 if(/^\/workbench\/stores(?:\/|\?|$)/.test(raw)&&/经营数据|权限|店铺.*检查/.test(task.name??""))
  return {operation:"store.check",mode:"inline",label:"检查店铺数据"};
 if(raw.startsWith("/workbench/tools/mine?tool=pod")){const path=knownPath(raw,"pod.review");if(path){const query=new URLSearchParams(path.split("?")[1]??"");if(query.get("tab")==="review"&&query.get("printId")&&query.get("version"))return {operation:"pod.review",mode:"business",label:"去 POD 印花审核",path};}return {operation:"pod.review",mode:"inline",label:"核对 POD 审核来源",reason:"尚未关联具体印花及审核版本，不能直接跳转到不确定的审核记录"};}
 if(raw.startsWith("/workbench/store-products"))return {operation:"product.review",mode:"inline",label:"核对商品来源",reason:"缺少具体商品或SKU来源记录，不能跳转到店铺商品首页冒充处理入口"};
 if(raw.startsWith("/workbench/listing"))return {operation:"listing.review",mode:"inline",label:"核对刊登来源",reason:"尚未绑定具体刊登审核记录；请在任务详情核对来源，不能直接跳到通用刊登列表"};
 if(raw.startsWith("/workbench/cockpit"))return {operation:"analysis.review",mode:"inline",label:"查看处理建议",reason:"无可核实的业务来源记录，先确认经营数据和业务范围"};
 if(raw)return {operation:"project.inspect",mode:"blocked",label:"检查处理入口",reason:"原任务关联了未登记的业务入口，请先确认业务模块"};
 return {operation:"project.inspect",mode:"inline",label:"查看任务条件",reason:"暂未关联可执行的业务操作；不要跳转到独立执行页面"};
}
