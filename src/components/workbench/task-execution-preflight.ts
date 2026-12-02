/** Preflight only: preview resources are never an authorization to invoke backend services. */
export type ExecutionResource = {id:string;name:string;kind:string;available:boolean;capability:"read"|"invoke"|"project";path?:string;version?:string};
export type ExecutionStore = {id:string;name:string;archived?:boolean;platformStoreId?:string;platformIdStatus?:string;connectionIssue?:string;serviceExpiresAt?:string};
export type ExecutionRequest = {resourceIds?:string[];resourceRefs?:{id:string;kind:string}[];storeIds?:string[];projectId?:string;businessPath?:string;sourceKind?:string};
export type ExecutionFinding = {kind:"resource"|"store"|"executor"|"business";id?:string;label:string;status:"ready"|"missing"|"blocked"|"manual";detail:string;path?:string};
export type ExecutionPreflight = {allowed:boolean;mode:"blocked"|"business"|"ready";findings:ExecutionFinding[];checkedAt:string};

/**
 * A display-only skill/tool/agent in the showcase is never an executable adapter.
 * The real runtime must supply an authenticated, task-scoped executor and return
 * an execution ID before any task may enter 'running'. No such adapter is wired here.
 */
export function inspectExecutionRequest(
 task:ExecutionRequest,
 resources:readonly ExecutionResource[],
 stores:readonly ExecutionStore[],
 options:{now?:number;executorAvailable?:boolean}={}
):ExecutionPreflight{
 const now=options.now??Date.now();
 const findings:ExecutionFinding[]=[];
 const byStore=new Map(stores.map(r=>[r.id,r]));
 const typedRefs=task.resourceRefs?.length?task.resourceRefs:(task.resourceIds??[]).map(id=>({id,kind:""}));
 const deduped=[...new Map(typedRefs.map(r=>[r.kind+":"+r.id,r])).values()];
 for(const ref of deduped){
  const id=ref.id;
  const matches=resources.filter(r=>r.id===id&&(!ref.kind||r.kind===ref.kind));
  const row=matches.length===1?matches[0]:undefined;
  if(!row||!row.available){
   findings.push({kind:"resource",id,label:ref.kind?ref.kind+" · "+id:"引用资源 · "+id,status:"missing",detail:matches.length>1?"资源 ID 存在类型歧义，请重新选择精确资源":ref.kind?"资源类型不匹配、已删除、归档或当前组织不可见":"资源已删除、归档或当前组织不可见，请重新关联"});
  }else{
   const isCallable=row.capability==="invoke";
   const kindLabel=({knowledge:"知识库",skill:"技能",report:"报告",agent:"智能体",tool:"工具",module:"生态服务",batch:"商品批次",product:"商品",data:"我的数据",store:"店铺"} as Record<string,string>)[row.kind]||"资源";
   findings.push({kind:"resource",id,label:kindLabel+" · "+row.name,status:"ready",detail:isCallable?"已找到能力定义；尚需验证真实服务调用权限":"可作为参考资料读取，不表示已调用执行能力",path:row.path});
  }
 }
 for(const id of [...new Set(task.storeIds??[])]){
  const store=byStore.get(id);
  const ok=Boolean(store&&!store.archived&&store.platformStoreId&&store.platformIdStatus!=="获取失败"&&!store.connectionIssue&&store.serviceExpiresAt&&Date.parse(store.serviceExpiresAt)>now);
  findings.push({kind:"store",id,label:store?.name||"关联店铺",status:ok?"ready":"blocked",detail:ok?"演示店铺绑定及服务期检查通过；仍须正式授权验证":"店铺不存在、已删除、连接异常或服务期无效",path:"/workbench/stores/mine"});
 }
 if(task.sourceKind||task.businessPath){
  findings.push({kind:"business",label:"原业务模块处理",status:"manual",detail:"业务记录的审批、发货、刊登必须在原模块确认，并以其实际状态回写。历史 URL 不作为可执行入口",});
  return {allowed:false,mode:"business",findings,checkedAt:new Date(now).toISOString()};
 }
 if(!options.executorAvailable){
  findings.push({kind:"executor",label:"真实执行器",status:"blocked",detail:"当前演示页尚未绑定经过授权的模型/技能/工具执行服务；不可标记进行中或已完成"});
 }
 const allowed=Boolean(options.executorAvailable)&&findings.every(f=>f.status==="ready");
 return {allowed,mode:allowed?"ready":"blocked",findings,checkedAt:new Date(now).toISOString()};
}
