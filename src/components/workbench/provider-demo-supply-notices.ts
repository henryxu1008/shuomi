/** Account-scoped live projections of existing local demo records.
 * No synthetic events, new orders, real notifications or background delivery. */
import {readProviderPurchases} from "./provider-demo-purchases";
import {readProviderDemoRequests,readEcologyExpansion} from "./showcase-ecology-services";
import {readOwnedApparelSupplyFixtures} from "./showcase-selected-catalog-fixtures";
import {readAftercare,readAftercareOrder,caseOpen,sameSource,refundableCents,aftercareLabel,type SourceRef} from "./provider-demo-aftercare";
import {purchaseStatusOf,supplierMayFulfill,purchaseWarehouse} from "./showcase-procurement-model";
import {readDemoReplenishments} from "./provider-demo-warehouse";
import {apparelInventory,demoSupplyPaused} from "./provider-demo-inventory";
import {readApparelVersions} from "./provider-demo-apparel-versions";
import {demoStatementStatus,type useDemoSettlement} from "./provider-demo-settlement";
type Scope={organizationId:string;memberId:string};
export type SupplyNoticeTarget={role:"preferred"|"ecology";tab:"items"|"orders"|"aftercare"|"settlements";id:string;restock?:boolean};
export type SupplyNotice={id:string;title:string;body:string;time:string;type:string;category:"business";target:SupplyNoticeTarget};
const allowed=(s:Scope)=>s.organizationId==="SM-ENT-000001"&&s.memberId==="admin"&&typeof window!=="undefined";
const key=(s:Scope)=>"shuomi:supply-notice-target:"+encodeURIComponent(s.organizationId)+":"+encodeURIComponent(s.memberId);
export function queueSupplyNotice(scope:Scope,target:SupplyNoticeTarget){
 if(!allowed(scope)||!target.id||target.id.length>300||!["preferred","ecology"].includes(target.role)||!["items","orders","aftercare","settlements"].includes(target.tab))return false;
 try{sessionStorage.setItem(key(scope),JSON.stringify(target));return true}catch{return false}
}
export function consumeSupplyNotice(scope:Scope,role:SupplyNoticeTarget["role"]):SupplyNoticeTarget|null{
 if(!allowed(scope))return null;
 try{const raw=sessionStorage.getItem(key(scope));if(!raw)return null;const target=JSON.parse(raw) as SupplyNoticeTarget;
  if(target.role!==role)return null;
  sessionStorage.removeItem(key(scope));
  return typeof target.id==="string"&&target.id.length>0&&target.id.length<=300&&["items","orders","aftercare","settlements"].includes(target.tab)?target:null;
 }catch{return null}
}
export function readSupplyNotices(scope:Scope,ledger:ReturnType<typeof useDemoSettlement>):SupplyNotice[]{
 if(!allowed(scope))return [];
 const {organizationId:org,memberId:member}=scope;
 const out:SupplyNotice[]=[];
 const add=(id:string,title:string,body:string,type:string,target:SupplyNoticeTarget,time?:string)=>{
  if(out.some(n=>n.id==="supply:"+id))return;
  out.push({id:"supply:"+id,title,body,type,category:"business",target,time:time&&Number.isFinite(Date.parse(time))?time.slice(0,16).replace("T"," "):"当前业务状态"});
 };
 const purchases=readProviderPurchases(org,member),requests=readProviderDemoRequests(org,member),cases=readAftercare(scope);
 for(const r of purchases){
  const source:SourceRef={kind:"preferred",id:r.purchaseId!,storeId:r.storeId,originalId:r.id},o=readAftercareOrder(scope,source);
  if(!o||refundableCents(o)===0||cases.some(c=>sameSource(c.source,source)&&caseOpen(c))||r.platformOrderClosed||purchaseStatusOf(r)!=="待发货")continue;
  if(supplierMayFulfill(r))add(r.purchaseId+":dispatch","自有仓订单待发货",r.name+" · "+r.purchaseId,"订单待办",{role:"preferred",tab:"orders",id:r.purchaseId!},r.purchaseCreatedAt);
  else if(!purchaseWarehouse(r))add(r.purchaseId+":warehouse","订单履约仓库待核实",r.name+" · "+r.purchaseId+"，请核对履约归属，暂不可发货。","履约异常",{role:"preferred",tab:"orders",id:r.purchaseId!},r.purchaseCreatedAt);
 }
 for(const r of requests.filter(r=>["待确认","服务中"].includes(r.status)))add(r.id+":"+r.status,r.status==="待确认"?"服务订单待接单":"服务订单待交付",r.service+" · "+r.id,"服务待办",{role:"ecology",tab:"orders",id:r.id});
 for(const c of cases){
  const source=c.source;
  const owned=source.kind==="preferred"?purchases.some(r=>r.purchaseId===source.id&&r.storeId===source.storeId&&r.id===source.originalId):requests.some(r=>r.id===source.id&&r.commerce?.paid);
  if(!owned||!caseOpen(c))continue;
  const title=c.status==="supplier_pending"?"售后待供应商处理":c.status==="receipt_pending"?"退货待对应仓库验收":"售后进度更新";
  add(c.id+":"+c.status,title,c.orderId+" · "+aftercareLabel[c.status],"售后通知",{role:c.source.kind,tab:"aftercare",id:c.id},c.createdAt);
 }
 const fixtures=readOwnedApparelSupplyFixtures(org,member);
 for(const f of fixtures){
  const p=f.product,id=f.applicationId+":"+p.id;
  for(const s of p.skus){
   const v=apparelInventory(org,member,p.id,s.id);
   if(!v?.valid||v.available===0&&!demoSupplyPaused(org,member,p.id))add(p.id+":"+s.id+":"+(v?.valid?"empty":"invalid"),v?.valid?"SKU 可售库存为零":"SKU 库存待核实",p.name+" · "+s.id,"库存异常",{role:"preferred",tab:"items",id});
  }
  for(const v of readApparelVersions(org,member,p.id).filter(v=>v.status!=="待审核"))add(v.id+":"+v.status,"商品变更："+v.status,v.name+" · "+v.version,"审核通知",{role:"preferred",tab:"items",id},v.publishedAt||v.reviewedAt);
 }
 for(const r of readDemoReplenishments(org,member)){
  const f=fixtures.find(f=>f.product.id===r.productId);
  if(!f||r.status==="待硕米确认")continue;
  add(r.id+":"+r.status,"补货："+r.status,r.warehouse.name+" · "+r.id,"补货通知",{role:"preferred",tab:"items",id:f.applicationId+":"+f.product.id,restock:true},r.events?.at(-1)?.at||r.createdAt);
 }
 for(const r of readEcologyExpansion(org,member).filter(r=>r.status!=="待审核"))add(r.id+":"+r.status,(r.kind==="category"?"服务类别":"服务变更")+"："+r.status,(r.kind==="category"?r.category:r.name+" · V"+r.revision)+(r.note?" · "+r.note:""),"审核通知",{role:"ecology",tab:"items",id:"__ecology_management__"},r.kind==="offer"?r.publishedAt||r.createdAt:r.createdAt);
 for(const role of ["preferred","ecology"] as const){
  for(const s of ledger.books[role].statements){
   const status=demoStatementStatus(ledger,role,s.id);
   add(s.id+":"+status,"结算账单："+status,s.id+" · ¥"+(s.payableCents/100).toFixed(2)+"（模拟账务）","结算通知",{role,tab:"settlements",id:s.id},s.at);
  }
 }
 return out.sort((a,b)=>b.time.localeCompare(a.time)||a.id.localeCompare(b.id));
}
