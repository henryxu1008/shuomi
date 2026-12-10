"use client";
import {useEffect} from "react";
import {plansDemoFacts,plansDemoPurchases,plansDemoWalletCredit,plansDemoRates,demoTariffs,demoTariffVersion} from "./plans-demo-facts";
import {readDemoPurchases,demoResourceTotals,reconcileDemoPurchases,demoStoragePeriods,DEMO_PURCHASES_EVENT,demoPurchaseKey,type DemoPurchase} from "./showcase-purchases";
import {readSuite,type SuiteState} from "./account/showcase-account-state";
import {readDemoStoreBindings,countPoolConsumedStorePeriods,demoStoreServiceActive,demoStoreKey,adminStoreDisplay,type DemoStoreBinding} from "./store-binding-demo";
import {meterUsage,formatMeterBytes,readMeter,meterKey,METER_EVENT,GIB,type MeterState} from "./showcase-meter-state";

/** Read-only projection of the existing demonstration ledger, not a second ledger.
 * No raw store data, payloads, contacts, credentials or free-text AI content. */
export const ADMIN_COMMERCIAL_KEY="shuomi:admin-commercial-demo-v1:SM-ENT-000001";
export type CommercialSection="grants"|"metering"|"storage"|"topup"|"consumption"|"billing"|"renewal"|"enterpriseResources"|"pricing"|"entitlements"|"cost"|"withdrawal"|"refund"|"settlement"|"payment"|"resourceChanges";
type Row={id:string;section:CommercialSection;name:string;fields:[string,string,string];status:string;at:string;description:string;balanceAfter?:number;actorId?:string;expiresAt?:string;usedBytes?:number;targetName?:string};
const money=(n:number)=>"¥"+n.toFixed(2);
const count=(n:number)=>n.toLocaleString("zh-CN");
const knownTypes=new Set(["店铺服务","token 积分","数据资源","企业存储","账户充值","生态服务","商品采购"]);
const safeId=(id:string)=>/^[A-Za-z0-9:_-]{1,160}$/.test(id)?id:null;
const validTime=(at:string)=>typeof at==="string"&&at.length<=40&&Number.isFinite(Date.parse(at.replace(" ","T")));
function grant(type:string,quantity:number){
 return type==="店铺服务"?count(quantity)+" 期（30 天/期）":type==="token 积分"?count(quantity)+" 积分":type==="数据资源"?count(quantity)+" 条":count(quantity)+" GiB / 30 天";
}
export function buildAdminCommercialProjection(purchases:readonly DemoPurchase[],meter:MeterState,capacityGiB:number,stores:readonly DemoStoreBinding[]=[],suite?:SuiteState){
 const rows:Row[]=[],seen=new Set<string>();
 const add=(section:CommercialSection,id:string,name:string,fields:Row["fields"],status:string,at:string,description:string)=>{
  const key=section+":"+id;if(seen.has(key))return;seen.add(key);rows.push({id:key,section,name,fields,status,at,description});
 };
 const payment=(id:string,at:string,type:string,amount:number,quantity:number,topup:boolean)=>{
  if(!safeId(id)||!validTime(at)||!knownTypes.has(type)||!Number.isFinite(amount)||amount<=0||!Number.isFinite(quantity)||quantity<=0)return;
  const name=(topup?"充值 ":"购买 ")+id,description="来源：客户端原有模拟交易；非真实资金。";
  if(topup)add("topup",id,name,["模拟钱包",money(amount),"模拟已到账"],"模拟已到账",at,description);
  else{
   if(type!=="生态服务"&&type!=="商品采购")add("grants",id,name,[type,grant(type,quantity),"已发放（演示）"],"已发放",at,description);
   add("consumption",id,name,[type,"一次购买",money(amount)],"模拟扣款",at,description);
  }
  add("billing",id,name,[topup?"账户充值":type,money(amount),"模拟成功"],"模拟成功",at,description);
 };
 for(const tariff of demoTariffs){
  add("pricing",tariff.id,tariff.name,[tariff.object,tariff.unit,tariff.price],"生效 "+demoTariffVersion,"","统一现行演示计费；修改价格须单独确认和版本化，不使用自由文本直接扣费。");
  add("entitlements",tariff.id,tariff.name,[tariff.object,tariff.price,tariff.validity],"现行规则","",tariff.validity+"；仅演示。");
 }
 const seed=plansDemoWalletCredit;payment(seed.id,seed.occurredAt,"账户充值",seed.amountCny,seed.amountCny,true);
 let historicBalance=seed.amountCny;
 const attachBalance=(id:string,balance:number)=>{for(const r of rows)if(["topup","consumption","billing"].includes(r.section)&&r.id===r.section+":"+id)r.balanceAfter=balance};
 attachBalance(seed.id,historicBalance);
 for(const p of plansDemoPurchases){payment(p.id,p.at,p.type,p.amountCny,p.quantity,false);historicBalance=Math.round((historicBalance-p.amountCny)*100)/100;attachBalance(p.id,historicBalance);}
 for(const p of purchases){
  if(p.status==="模拟收益转入"&&p.type==="收益转入钱包"&&safeId(p.id)&&validTime(p.at))add("billing",p.id,"收益转入 "+p.id,["收益转入钱包",money(p.amountCny),"已转入钱包"],"模拟成功",p.at,"非外部充值，来源凭证："+p.creditSource?.sourceId);
  else if(p.status==="模拟充值成功"&&p.type==="账户充值")payment(p.id,p.at,p.type,p.amountCny,p.quantity,true);
  else if(p.status==="模拟购买成功"&&p.type!=="账户充值"){
   const q=p.type==="token 积分"?Math.round(p.quantity*plansDemoRates.aiPointsPerCny):p.type==="数据资源"?Math.round(p.quantity/plansDemoRates.dataCnyPerRow):p.quantity;
   payment(p.id,p.at,p.type,p.amountCny,q,false);
  }
  if(Number.isFinite(p.balanceAfter))attachBalance(p.id,p.balanceAfter);
 }
 for(const e of meter.events){
  if(!safeId(e.id)||!validTime(e.at)||!Number.isSafeInteger(e.delta))continue;
  const kind=e.kind==="ai"?"AI积分":e.kind==="data"?"数据交付":"存储";
  const unit=e.kind==="ai"?"积分":e.kind==="data"?"条":"字节";
  const delta=(e.delta>0?"+":"")+count(e.delta);
  add("metering",e.id,kind+" "+e.id,[kind,unit,delta],"已计量",e.at,"来源：客户端已有计量事件，不产生额外扣费。");
  const row=rows.find(r=>r.id==="metering:"+e.id);if(row&&safeId(e.member))row.actorId=e.member;
 }
 const usage=meterUsage(meter);
 if(Number.isFinite(capacityGiB)&&capacityGiB>=0){
  add("storage","capacity","企业存储容量",["SM-ENT-000001","GiB",capacityGiB.toFixed(2)],"当前容量","", "来源：默认容量及已购买扩容，不推断真实账单。");
  add("storage","used","实际演示副本占用",["SM-ENT-000001","字节",count(usage.storageBytes)],"当前用量","", "实际 JSON UTF-8 副本占用："+formatMeterBytes(usage.storageBytes)+"；不包含远程图片。");
 }
 for(const period of demoStoragePeriods(purchases)){
  if(!safeId(period.id)||!Number.isFinite(period.expiresAt))continue;
  add("storage",period.id,"扩容 "+period.id,["SM-ENT-000001","GiB",count(period.quantity)],period.active?"有效":"已到期",new Date(period.startedAt).toISOString(),"扩容到期："+new Date(period.expiresAt).toISOString()+"；到期仅收回容量，保留原文件及历史记录。");
  const row=rows.find(r=>r.id==="storage:"+period.id);if(row)row.expiresAt=new Date(period.expiresAt).toISOString();
 }
 if(usage.storageBytes>capacityGiB*GIB)add("storage","over-limit","存储超额",["SM-ENT-000001","字节",count(usage.storageBytes-capacityGiB*GIB)],"需处理","","保留文件；不得新增占用，需扩容或主动释放。");
 const gross=demoResourceTotals(purchases,"SM-ENT-000001");
 const sum=(items:Record<string,number>)=>Object.values(items).filter(n=>Number.isFinite(n)&&n>=0).reduce((a,b)=>a+b,0);
 if(suite){
  for(const item of suite.withdrawals){
   if(!safeId(item.id)||!Number.isFinite(item.at)||!Number.isFinite(item.amount)||item.amount<=0||!["模拟审核通过","已转入钱包","提现中","已驳回"].includes(item.status))continue;
   const at=new Date(item.at);if(!Number.isFinite(at.getTime()))continue;
   add("withdrawal",item.id,"提现 "+item.id,["推广佣金 · "+(item.status==="已转入钱包"?"企业钱包":"收款账户"),money(item.amount),item.status],item.status,at.toISOString(),"来源：指定演示企业推广佣金提现；仅模拟，不代表真实打款。"+(item.reason?" 核对说明："+item.reason:""));
  }
  // Existing account audit events explicitly record each allocation and reclaim. Do not infer historical events from current balances.
  for(const event of suite.audit??[]){
   if(!safeId(event.id)||!Number.isFinite(event.at)||typeof event.message!=="string")continue;
   const allocation=event.category==="资源与额度"?/^追加分配成员 (.+) 资源额度：续费期数 (\d+)，AI 积分 (\d+)，数据 (\d+) 条，存储 (\d+(?:\.\d+)?) GiB$/.exec(event.message):null;
   const reclaim=event.category==="成员与权限"?/^(.+) 已已停用；已回收未使用额度：续费 (\d+) 期、AI 积分 (\d+)、数据 (\d+) 条、存储 (\d+(?:\.\d+)?) GiB$/.exec(event.message):null;
   const m=allocation||reclaim;if(!m)continue;
   const when=new Date(event.at);if(!Number.isFinite(when.getTime()))continue;
   const names=["店铺续费期数","AI积分","数据额度","存储空间"],units=["期","积分","条","GiB"];
   for(let i=0;i<4;i++){const n=Number(m[i+2]);if(!Number.isFinite(n)||n<=0)continue;
    const id=event.id+":"+i;add("resourceChanges",id,"资源变动 "+id,[names[i],allocation?"分配":"收回",(allocation?"-":"+")+count(n)+" "+units[i]],"已记录",when.toISOString(),"");
    const row=rows.find(r=>r.id==="resourceChanges:"+id);if(row){const actor=suite.members.find(x=>x.name===event.actor&&x.id==="admin");if(actor)row.actorId=actor.id;row.targetName=m[1].slice(0,160)}
   }
  }
  const resources=[["store","店铺续费期数",gross.renewalPeriods,sum(suite.storeAllocations),countPoolConsumedStorePeriods(stores),"期"],["ai","AI积分",gross.aiPoints,sum(suite.pointAllocations),usage.aiPoints,"积分"],["data","数据额度",gross.dataRows,sum(suite.dataAllocations),usage.dataRows,"条"],["storage","企业存储",gross.storageGiB,sum(suite.allocations),usage.storageBytes/GIB,"GiB"]] as const;
  for(const [id,label,total,allocated,used,unit] of resources){
   const fmt=(v:number)=>unit==="GiB"?v.toFixed(3):count(v);
   add("enterpriseResources",id,label,["企业资源 · "+unit,"总量 "+fmt(total)+" / 分配 "+fmt(allocated),"可分配 "+fmt(Math.max(0,total-allocated-used))],"当前额度","", "指定演示会话汇总：已消耗 "+fmt(used)+" "+unit+"；不是实时生产授权。");
   const row=rows.find(r=>r.id==="enterpriseResources:"+id);if(row&&id==="storage")row.usedBytes=usage.storageBytes;
  }
 }
 for(const store of stores){
  if(!safeId(store.id))continue;
  for(const event of store.serviceEvents??[]){
   if(!safeId(event.id)||!validTime(event.at)||!["开通","续费"].includes(event.kind))continue;
   add("renewal",event.id,"店铺 "+store.id+" · "+event.kind,["SHEIN",event.kind,"已扣减 1 期"],"已记录",event.at,"消耗已购期数，不产生第二笔钱包扣款。");
  }
 }
 add("renewal","summary","店铺服务期数汇总",["SHEIN","已购 "+count(gross.renewalPeriods)+" 期","池内已扣减 "+count(countPoolConsumedStorePeriods(stores))+" 期"],"当前会话","", "当前演示会话有效店铺 "+count(stores.filter(s=>demoStoreServiceActive(s)).length)+" 家；不同标签页的店铺记录可能不同。");
 // No refund or service settlement source exists. Do not create speculative cash movements.
 add("payment","demo-wallet","演示钱包",["本地模拟","CNY","无外部支付接口"],"仅模拟","","本地演示交易不调用支付渠道、不保存支付密钥、不支持真实退款或结算。");
 const topups=plansDemoFacts.walletTopUpsCny+purchases.filter(p=>p.type==="账户充值"&&p.status==="模拟充值成功").reduce((n,p)=>n+p.amountCny,0);
 const credits=purchases.filter(p=>p.type==="收益转入钱包"&&p.status==="模拟收益转入").reduce((n,p)=>n+p.amountCny,0);
 const spent=plansDemoFacts.walletSpentCny+purchases.filter(p=>p.type!=="账户充值"&&p.status==="模拟购买成功").reduce((n,p)=>n+p.amountCny,0);
 const wallet=purchases.length?purchases[0].balanceAfter:plansDemoFacts.walletBalanceCny;
 const reconciliation=reconcileDemoPurchases(purchases);
 add("cost","wallet-reconcile","演示钱包对账",["模拟钱包","累计至当前快照",money(wallet)],reconciliation.ok?"对账一致":"对账异常","", "累计充值 "+money(topups)+" · 收益转入 "+money(credits)+" · 累计支出 "+money(spent)+" · 应有余额 "+money(reconciliation.expectedBalance)+"；"+(reconciliation.ok?"逐笔余额校验一致":reconciliation.issues.length+" 条异常；暂停新增模拟交易"));
 add("cost","gross-purchases","模拟购买支出",["资源购买","累计至当前快照",money(spent)],"仅模拟","","不计为平台真实收入、成本或利润；退款和结算未接入。");
 return {schema:1,organizationId:"SM-ENT-000001",memberId:"admin",rows,summary:{wallet,topups,credits,spent,aiUsed:usage.aiPoints,dataUsed:usage.dataRows,storageBytes:usage.storageBytes,reconciled:reconciliation.ok,reconciliationIssues:reconciliation.issues.length}};
}
export function useAdminCommercialProjection(org:string,member:string,revision:string){
 useEffect(()=>{
  if(org!=="SM-ENT-000001"||member!=="admin")return;
  const refresh=()=>{
   try{
    const purchases=readDemoPurchases(org),meter=readMeter(org),gross=demoResourceTotals(purchases,org);
    const payload=JSON.stringify(buildAdminCommercialProjection(purchases,meter,gross.storageGiB,readDemoStoreBindings(org),readSuite()));
    const old=JSON.parse(localStorage.getItem(ADMIN_COMMERCIAL_KEY)||"null");
    if(old?.payload===payload)return;
    localStorage.setItem(ADMIN_COMMERCIAL_KEY,JSON.stringify({updatedAt:new Date().toISOString(),payload}));
   }catch{/* read-only projection never interrupts a merchant transaction */}
  };
  const changed=(e:StorageEvent)=>{if(e.key===null||e.key===meterKey(org)||e.key===demoPurchaseKey(org)||e.key===demoStoreKey(org)||e.key==="shuomi-demo-account-suite-SM-ENT-000001-v1")refresh()};
  refresh();
  window.addEventListener("storage",changed);window.addEventListener(DEMO_PURCHASES_EVENT,refresh);window.addEventListener(METER_EVENT,refresh);window.addEventListener("shuomi-suite-updated",refresh);window.addEventListener("focus",refresh);
  const clock=window.setInterval(refresh,60000);
  return()=>{window.clearInterval(clock);window.removeEventListener("storage",changed);window.removeEventListener(DEMO_PURCHASES_EVENT,refresh);window.removeEventListener(METER_EVENT,refresh);window.removeEventListener("shuomi-suite-updated",refresh);window.removeEventListener("focus",refresh)};
 },[org,member,revision]);
}

/** Minimal customer-directory projection; never a second ledger. The shell calls
 * this for the active authorized demo administrator, including the cockpit.
 * Only derived amounts and public demo store identifiers leave the workbench. */
export const ADMIN_CUSTOMER_SUMMARY_PREFIX="shuomi:admin-customer-summary-v1:";
export function useAdminCustomerSummary(org:string,authorized:boolean){
 useEffect(()=>{
  if(!authorized||! /^(SM-ENT-000001|SIM-ORG-COLLEAGUE-ADMIN)$/.test(org))return;
  const key=ADMIN_CUSTOMER_SUMMARY_PREFIX+org;
  const refresh=()=>{
   try{
    let wallet:number|null=null,spent:number|null=null,topups:number|null=null,credits:number|null=null,issues:string[]=[],expectedBalance:number|null=null,recordedBalance:number|null=null,walletStatus:"verified"|"mismatch"|"unavailable"="unavailable";
    let transactions: {id:string;at:string;type:string;amount:number;kind:"topup"|"consumption"}[]|null=null;
    try{
     const raw=localStorage.getItem(demoPurchaseKey(org)),parsed=raw===null?[]:JSON.parse(raw);
     const purchases=readDemoPurchases(org);
     if(!Array.isArray(parsed)||parsed.length>200||parsed.length!==purchases.length)throw Error("invalid ledger");
     const checked=reconcileDemoPurchases(purchases,org);
     issues=checked.issues.slice(0,20);expectedBalance=Number.isFinite(checked.expectedBalance)?checked.expectedBalance:null;recordedBalance=Number.isFinite(checked.recordedBalance)?checked.recordedBalance:null;
     const gross=(org==="SM-ENT-000001"?plansDemoFacts.walletSpentCny:0)+purchases.filter(p=>p.status==="模拟购买成功"&&p.type!=="账户充值").reduce((sum,p)=>sum+Math.round(p.amountCny*100)/100,0);
     if(checked.ok&&Number.isFinite(checked.recordedBalance)&&checked.recordedBalance>=0){wallet=checked.recordedBalance;walletStatus="verified"}
     else walletStatus="mismatch";
     // A balance discrepancy does not by itself invalidate individual purchase amounts.
     if((checked.ok||checked.issues.every(x=>x.startsWith("余额不一致：")))&&Number.isFinite(gross)&&gross>=0){
      spent=Math.round(gross*100)/100;
      topups=Math.round(((org==="SM-ENT-000001"?plansDemoFacts.walletTopUpsCny:0)+purchases.filter(p=>p.type==="账户充值"&&p.status==="模拟充值成功").reduce((n,p)=>n+p.amountCny,0))*100)/100;
      credits=Math.round(purchases.filter(p=>p.type==="收益转入钱包"&&p.status==="模拟收益转入").reduce((n,p)=>n+p.amountCny,0)*100)/100;
      if(org!=="SM-ENT-000001"&&purchases.every(p=>safeId(p.id)&&validTime(p.at)&&knownTypes.has(p.type)&&Number.isFinite(p.amountCny)&&p.amountCny>0&&["模拟充值成功","模拟购买成功"].includes(p.status)))transactions=purchases.map(p=>({id:p.id,at:p.at,type:p.type,amount:Math.round(p.amountCny*100)/100,kind:p.status==="模拟充值成功"?"topup":"consumption"}));
     }
    }catch{/* invalid ledger is never replaced by a fake zero balance */}
    let shops:null|{id:string;name:string;platform:string;region:string;type:string;ownerMemberId:string;connection:string;service:string;expiresAt:string|null;status:string}[]=null;
    try{
     const raw=sessionStorage.getItem(demoStoreKey(org));
     if(raw!==null){const parsed=JSON.parse(raw);if(!Array.isArray(parsed)||parsed.some(s=>!s||typeof s.id!=="string"||typeof s.name!=="string"||s.platform!=="SHEIN"||!["已绑定","待授权"].includes(s.status)||typeof s.ownerMemberId!=="string")||new Set(parsed.map(s=>s.id)).size!==parsed.length)throw Error("invalid stores");}
     const stores=readDemoStoreBindings(org);
     const now=Date.now();
     shops=stores.filter(s=>!s.archived&&safeId(s.id)).map(s=>adminStoreDisplay(s,now));
    }catch{/* unknown is not zero */}
    const payload=JSON.stringify({schema:1,organizationId:org,wallet,spent,walletStatus,shops,topups,credits,issues,expectedBalance,recordedBalance,...(org!=="SM-ENT-000001"?{transactions}: {})});
    const previous=JSON.parse(localStorage.getItem(key)||"null");
    if(previous?.payload!==payload)localStorage.setItem(key,JSON.stringify({updatedAt:new Date().toISOString(),payload}));
   }catch{/* projection never interrupts the client */}
  };
  const changed=(e:StorageEvent)=>{if(e.key===null||e.key===demoPurchaseKey(org)||e.key===demoStoreKey(org))refresh()};
  refresh();
  window.addEventListener("storage",changed);window.addEventListener(DEMO_PURCHASES_EVENT,refresh);window.addEventListener("shuomi-demo-store-bindings-changed",refresh);window.addEventListener("focus",refresh);
  const clock=window.setInterval(refresh,60000);
  return()=>{window.clearInterval(clock);window.removeEventListener("storage",changed);window.removeEventListener(DEMO_PURCHASES_EVENT,refresh);window.removeEventListener("shuomi-demo-store-bindings-changed",refresh);window.removeEventListener("focus",refresh)};
 },[org,authorized]);
}
