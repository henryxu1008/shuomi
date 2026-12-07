"use client";
import {useEffect,useState} from "react";
import {plansDemoFacts,plansDemoRates,plansDemoPurchases,demoPriceCny,demoTariffVersion} from "./plans-demo-facts";
import {useShowcaseMeter,meterUsage} from "./showcase-meter-state";

/** Shared ledger for the single configured showcase tenant. Not a real payment system. */
export const DEMO_PURCHASES_KEY="shuomi-showcase-plans-direct-purchases-v1";
export const DEMO_PURCHASES_EVENT="shuomi-demo-purchases-changed";
export const PRIMARY_DEMO_ORG="SM-ENT-000001";
export function demoPurchaseKey(organizationId=PRIMARY_DEMO_ORG){return organizationId===PRIMARY_DEMO_ORG?DEMO_PURCHASES_KEY:DEMO_PURCHASES_KEY+"-"+organizationId;}
export type DemoPurchase={id:string;at:string;type:string;quantity:number;amountCny:number;detail:string;balanceAfter:number;tariffVersion?:string;bundleId?:string;status:"模拟购买成功"|"模拟充值成功"};
export function readDemoPurchases(organizationId=PRIMARY_DEMO_ORG):DemoPurchase[]{
 if(typeof window==="undefined")return [];
 try{
  const raw=JSON.parse(window.localStorage.getItem(demoPurchaseKey(organizationId))||"[]");
  return Array.isArray(raw)?raw.filter((x):x is DemoPurchase=>Boolean(x)&&typeof x.id==="string"&&typeof x.type==="string"&&Number.isFinite(x.amountCny)&&Number.isFinite(x.quantity)&&x.quantity>0&&Number.isFinite(x.balanceAfter)).slice(0,200):[];
 }catch{return []}
}
export function writeDemoPurchases(purchases:DemoPurchase[],organizationId=PRIMARY_DEMO_ORG):boolean{
 try{
  window.localStorage.setItem(demoPurchaseKey(organizationId),JSON.stringify(purchases.slice(0,200)));
  window.dispatchEvent(new CustomEvent(DEMO_PURCHASES_EVENT,{detail:organizationId}));
  return true;
 }catch{return false}
}
/** Compare the existing demo ledger in integer cents; never modify past entries. */
export function reconcileDemoPurchases(purchases:readonly DemoPurchase[],organizationId=PRIMARY_DEMO_ORG){
 const cents=(value:number)=>Math.round(value*100),seen=new Set<string>(),issues:string[]=[];
 let balance=organizationId===PRIMARY_DEMO_ORG?cents(plansDemoFacts.walletBalanceCny):0;
 for(const row of [...purchases].reverse()){
  if(seen.has(row.id)){issues.push("重复交易编号："+row.id);continue}seen.add(row.id);
  const topup=row.type==="账户充值"&&row.status==="模拟充值成功";
  const purchase=["店铺服务","token 积分","数据资源","企业存储","生态服务"].includes(row.type)&&row.status==="模拟购买成功";
  if(!topup&&!purchase||!Number.isSafeInteger(cents(row.amountCny))||row.amountCny<=0||!Number.isFinite(row.balanceAfter)){issues.push("无效交易："+row.id);continue}
  balance+=topup?cents(row.amountCny):-cents(row.amountCny);
  if(balance<0||balance!==cents(row.balanceAfter))issues.push("余额不一致："+row.id);
  if(row.tariffVersion===demoTariffVersion&&cents(row.amountCny)!==cents(demoPriceCny(row.type,row.quantity)))issues.push("计费不一致："+row.id);
 }
 return {ok:issues.length===0,issues,expectedBalance:balance/100,recordedBalance:purchases[0]?.balanceAfter??(organizationId===PRIMARY_DEMO_ORG?plansDemoFacts.walletBalanceCny:0)};
}
/** Serialize demo wallet changes across tabs. No actual payments. */
export type DemoPurchaseItem={type:string;quantity:number;detail:string};
export async function commitDemoPurchase(organizationId:string,type:string,quantity:number,detail:string,requestId:string){
 return commitDemoPurchaseItems(organizationId,[{type,quantity,detail}],requestId);
}
/** A bundle is an all-or-nothing group of individually itemized existing services. */
export async function commitDemoPurchaseItems(organizationId:string,items:readonly DemoPurchaseItem[],requestId:string){
 if(!navigator.locks?.request)throw Error("当前浏览器不支持安全的模拟交易，请使用新版浏览器。");
 return navigator.locks.request("shuomi:demo-wallet:"+organizationId,{mode:"exclusive"},()=>{
  const fresh=readDemoPurchases(organizationId),raw=localStorage.getItem(demoPurchaseKey(organizationId));
  if(raw!==null){const parsed=JSON.parse(raw);if(!Array.isArray(parsed)||parsed.length!==fresh.length)throw Error("演示账本不完整，请先核对记录。")}
  const bundle=items.length>1;
  if(!items.length||items.length>4||new Set(items.map(p=>p.type)).size!==items.length||bundle&&items.some(p=>p.type==="账户充值"))throw Error("组合购买资源无效。");
  const ids=items.map((_,index)=>bundle?requestId+":"+index:requestId),existing=ids.filter(id=>fresh.some(p=>p.id===id));
  if(existing.length===ids.length)return fresh;
  if(existing.length)throw Error("组合交易记录不完整，请先核对账本。");
  if(fresh.length+items.length>200)throw Error("演示账本达到记录上限，禁止覆盖历史交易。");
  if(items.some(({type,quantity})=>!["账户充值","店铺服务","token 积分","数据资源","企业存储"].includes(type)||!Number.isFinite(quantity)||quantity<=0||Math.abs(quantity*100-Math.round(quantity*100))>0.000001||(["店铺服务","企业存储"].includes(type)&&!Number.isInteger(quantity))))throw Error("无效的购买数量或金额。");
  const reconciliation=reconcileDemoPurchases(fresh,organizationId);if(!reconciliation.ok)throw Error("演示账本对账异常，未执行交易。");
  let balanceCents=Math.round(reconciliation.recordedBalance*100);
  const at=new Date().toISOString(),entries:DemoPurchase[]=[];
  for(const [index,{type,quantity,detail}] of items.entries()){
   const amountCny=demoPriceCny(type,quantity),cents=Math.round(amountCny*100);
   if(!Number.isSafeInteger(cents)||cents<=0)throw Error("金额超出有效范围。");
   balanceCents+=type==="账户充值"?cents:-cents;
   if(!Number.isSafeInteger(balanceCents)||balanceCents<0)throw Error("钱包余额不足，未执行购买。");
   entries.push({id:ids[index],at,type,quantity,amountCny,detail:bundle?detail+" · 组合 "+requestId:detail,balanceAfter:balanceCents/100,status:type==="账户充值"?"模拟充值成功":"模拟购买成功",tariffVersion:demoTariffVersion,...(bundle?{bundleId:requestId}:{})});
  }
  const next=[...entries.reverse(),...fresh];if(!writeDemoPurchases(next,organizationId))throw Error("当前浏览器无法保存交易，未扣款。");return next;
 });
}
/** Shared wallet ledger: only an exact approved showcase service tariff can debit a wallet. */
export async function commitDemoEcologyWalletPayment(organizationId:string,service:string,cents:number,requestId:string){
 const price:Record<string,number>={"中国公司注册":50000,"美国公司注册":80000,"中国商标注册":60000};
 if(organizationId!==PRIMARY_DEMO_ORG||price[service]!==cents||!requestId.startsWith("ECO-WALLET-DEMO-")||!navigator.locks?.request)throw Error("无效的演示服务交易");
 return navigator.locks.request("shuomi:demo-wallet:"+organizationId,{mode:"exclusive"},()=>{
  const fresh=readDemoPurchases(organizationId),raw=localStorage.getItem(demoPurchaseKey(organizationId));
  if(raw!==null){const parsed=JSON.parse(raw);if(!Array.isArray(parsed)||parsed.length!==fresh.length)throw Error("演示账本不完整");}
  const reconciliation=reconcileDemoPurchases(fresh,organizationId);if(!reconciliation.ok)throw Error("演示账本对账异常");
  const existing=fresh.find(p=>p.id===requestId);
  if(existing){if(existing.type!=="生态服务"||Math.round(existing.amountCny*100)!==cents||existing.detail!==service)throw Error("交易编号冲突");return fresh;}
  if(fresh.length>=200)throw Error("演示账本达到上限");
  const balance=Math.round(reconciliation.recordedBalance*100)-cents;
  if(balance<0)throw Error("钱包余额不足");
  const row:DemoPurchase={id:requestId,at:new Date().toISOString(),type:"生态服务",quantity:cents/100,amountCny:cents/100,detail:service,balanceAfter:balance/100,status:"模拟购买成功",tariffVersion:demoTariffVersion};
  const next=[row,...fresh];if(!writeDemoPurchases(next,organizationId))throw Error("模拟扣款保存失败");return next;
 });
}
/** Existing recorded purchase time is the demo activation time. Never delete expired files or payment records. */
export function demoStoragePeriods(purchases:readonly DemoPurchase[],organizationId=PRIMARY_DEMO_ORG,now=Date.now()){
 const historical=organizationId===PRIMARY_DEMO_ORG?plansDemoPurchases.filter(p=>p.type==="企业存储"):[];
 const rows=[...historical,...purchases.filter(p=>p.type==="企业存储"&&p.status==="模拟购买成功")];
 return rows.map(p=>{
  const startedAt=Date.parse(p.at.includes("T")?p.at:p.at.replace(" ","T")+":00+08:00");
  const expiresAt=startedAt+plansDemoRates.storagePeriodDays*86400000;
  return {id:p.id,quantity:p.quantity,startedAt,expiresAt,active:Number.isFinite(expiresAt)&&now<expiresAt};
 });
}
export function demoResourceTotals(purchases:readonly DemoPurchase[],organizationId=PRIMARY_DEMO_ORG,now=Date.now()){
 const primary=organizationId===PRIMARY_DEMO_ORG;
 const purchased=(name:string)=>purchases.filter(p=>p.type===name&&p.status==="模拟购买成功").reduce((total,p)=>total+p.quantity,0);
 const money=(name:string)=>purchased(name);
 return {
  renewalPeriods:(primary?plansDemoFacts.renewalPeriods:0)+purchased("店铺服务"),
  aiPoints:(primary?plansDemoFacts.aiPoints:0)+Math.round(money("token 积分")*plansDemoRates.aiPointsPerCny),
  dataRows:(primary?plansDemoFacts.dataRows:0)+Math.round(money("数据资源")/plansDemoRates.dataCnyPerRow),
  storageGiB:plansDemoRates.defaultStorageGiB+demoStoragePeriods(purchases,organizationId,now).filter(p=>p.active).reduce((n,p)=>n+p.quantity,0)
 };
}
export function useDemoPurchases(organizationId=PRIMARY_DEMO_ORG){
 const [purchases,setPurchases]=useState<DemoPurchase[]>([]);
 const meter=useShowcaseMeter(organizationId);
 const [now,setNow]=useState(()=>Date.now());
 useEffect(()=>{
  const refresh=()=>setPurchases(readDemoPurchases(organizationId));
  refresh();
  const clock=window.setInterval(()=>setNow(Date.now()),60000);
  window.addEventListener("focus",refresh);
  const onStorage=(event:StorageEvent)=>{if(event.key===demoPurchaseKey(organizationId))refresh()};
  window.addEventListener("storage",onStorage);
  const onChange=(event:Event)=>{if((event as CustomEvent<string>).detail===organizationId)refresh()};
  window.addEventListener(DEMO_PURCHASES_EVENT,onChange);
  return()=>{window.clearInterval(clock);window.removeEventListener("focus",refresh);window.removeEventListener("storage",onStorage);window.removeEventListener(DEMO_PURCHASES_EVENT,onChange)};
 },[organizationId]);
 const gross=demoResourceTotals(purchases,organizationId,now),usage=meterUsage(meter);
 return {purchases,setPurchases,meter,usage,gross,totals:{...gross,aiPoints:Math.max(0,gross.aiPoints-usage.aiPoints),dataRows:Math.max(0,gross.dataRows-usage.dataRows)}};
}
