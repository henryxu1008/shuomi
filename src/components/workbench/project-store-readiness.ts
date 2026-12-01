import type {DemoStoreBinding} from "./store-binding-demo";
export type ProjectStoreReadiness={checks:{label:string;ok:boolean;description:string}[];ready:boolean;needsRealAuthorization:boolean;message:string};
/** Read-only demo diagnostic. A demo platform ID is not an API credential or proof of data access. */
export function inspectProjectStoreReadiness(stores:readonly DemoStoreBinding[],ids:readonly string[],member:string,now=Date.now()):ProjectStoreReadiness{
 const targets=[...new Set(ids)];
 if(!targets.length)return {checks:[{label:"关联店铺",ok:false,description:"当前任务尚未指定有效店铺"}],ready:false,needsRealAuthorization:true,message:"请在店铺中心关联目标店铺"};
 const checks=targets.flatMap(id=>{
  const store=stores.find(s=>s.id===id);
  if(!store)return [{label:"店铺记录",ok:false,description:"关联店铺不存在或不属于当前组织"}];
  const allowed=member==="admin"||store.ownerMemberId===member;
  const connected=Boolean(store.platformStoreId&&store.platformIdStatus!=="获取失败"&&!store.connectionIssue&&!store.archived);
  const active=Boolean(store.serviceExpiresAt&&Date.parse(store.serviceExpiresAt)>now);
  return [
   {label:store.name+" · 可见权限",ok:allowed,description:allowed?"当前账号可见该演示店铺":"当前账号无权查看该店铺"},
   {label:store.name+" · 绑定状态",ok:connected,description:connected?"演示绑定正常；不代表真实平台数据授权":"店铺绑定、连接状态或平台 ID 异常"},
   {label:store.name+" · 服务有效期",ok:active,description:active?"演示服务期有效":"服务期缺失或已到期"},
  ];
 });
 const ready=checks.every(check=>check.ok);
 return {checks,ready,needsRealAuthorization:true,message:ready?"演示店铺基础条件通过；真实经营数据接口授权与字段可用性尚未核验，不可自动认定任务完成。":"存在店铺基础条件异常，请到已设计的店铺中心处理后重新检查。"};
}
