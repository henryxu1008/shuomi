import {plansDemoFacts,plansDemoRates,plansDemoPurchases,plansDemoWalletCredit} from "./plans-demo-facts";
import {ledgerTimestamp,ledgerDay} from "@/lib/workbench/business-ledger-display";
import {demoResourceTotals,type DemoPurchase} from "./showcase-purchases";
import type {DemoStoreBinding} from "./store-binding-demo";
import {emptyMeter,meterUsage,formatMeterBytes,type MeterState} from "./showcase-meter-state";
const money=(n:number)=>"¥"+n.toFixed(2);
const count=(n:number)=>n.toLocaleString("zh-CN");
const time=ledgerTimestamp;
export type UsageRow=[string,string,string,string,string,string];
export function buildShowcaseResourceLedger(org:string,purchases:readonly DemoPurchase[],stores:readonly DemoStoreBinding[],admin:boolean,member:string,now=Date.now(),meter:MeterState=emptyMeter()){
 const primary=org==="SM-ENT-000001",rows:UsageRow[]=[];
 const period={storeFees:0,allFees:0};
 const month=ledgerDay(new Date(now).toISOString()).slice(0,7);
 const inMonth=(s:string)=>ledgerDay(s).slice(0,7)===month&&time(s)<=now;
 let points=0,data=0,capacity=5,periods=0;
 const grants=(id:string,at:string,type:string,q:number,fee:number,detail:string)=>{
  if(inMonth(at)){period.allFees+=fee;if(type==="店铺服务")period.storeFees+=fee;}
  if(type==="店铺服务"){periods+=q;rows.push([at,"店铺费用","企业续费期数池",detail+" · "+id+" · 已购买 "+money(fee),"+"+count(q)+" 期","累计到账 "+count(periods)+" 期"])}
  else if(type==="token 积分"){points+=q;rows.push([at,"token 积分","企业积分",detail+" · "+id,"+"+count(q)+" 积分","累计到账 "+count(points)+" 积分"])}
  else if(type==="数据资源"){data+=q;rows.push([at,"数据额度","企业数据额度",detail+" · "+id,"+"+count(q)+" 条","累计到账 "+count(data)+" 条"])}
  else if(type==="生态服务"){rows.push([at,"生态服务","服务订单",detail+" · "+id,"-"+money(fee),"已支付"])}
  else if(type==="企业存储"){capacity+=q;rows.push([at,"企业存储","企业扩容",detail+" · "+id,"+"+q.toFixed(2)+" GiB","购买容量 "+capacity.toFixed(2)+" GiB"])}
 };
 if(admin){
  if(primary){const c=plansDemoWalletCredit;rows.push([c.occurredAt,"钱包充值","企业钱包",c.description+" · "+c.id,"+"+money(c.amountCny),money(c.amountCny)]);for(const p of plansDemoPurchases)grants(p.id,p.at,p.type,p.quantity,p.amountCny,p.detail);}
  for(const p of [...purchases].reverse()){
   if(p.type==="商品采购"&&p.status==="模拟购买成功"){rows.push([p.at,"商品采购","企业钱包",p.detail+" · "+p.id,"-"+money(p.amountCny),money(p.balanceAfter)]);continue}
   if(p.status==="模拟收益转入"&&p.type==="收益转入钱包"){rows.push([p.at,"收益转入钱包","企业钱包",p.detail+" · "+p.id,"+"+money(p.amountCny),money(p.balanceAfter)]);continue}
   if(p.status==="模拟充值成功"&&p.type==="账户充值"){rows.push([p.at,"钱包充值","企业钱包",p.detail+" · "+p.id,"+"+money(p.amountCny),money(p.balanceAfter)]);continue}
   if(p.status!=="模拟购买成功")continue;
   const quantity=p.type==="token 积分"?Math.round(p.quantity*plansDemoRates.aiPointsPerCny):p.type==="数据资源"?Math.round(p.quantity/plansDemoRates.dataCnyPerRow):p.quantity;
   grants(p.id,p.at,p.type,quantity,p.amountCny,p.detail);
  }
 }
 // Each persisted renewal is a consumption of purchased periods, not another monetary charge.
 // No historical date or running balance is inferred for older records without an event.
 const seen=new Set<string>();
 for(const s of stores.filter(s=>admin||s.ownerMemberId===member)){
  for(const event of s.serviceEvents??[]){
   if(seen.has(event.id)||!Number.isFinite(time(event.at)))continue;seen.add(event.id);
   rows.push([event.at,"店铺费用",s.name,event.kind+" · "+s.id+" · "+event.id+"（已购期数扣减）","-1 期",typeof event.balanceAfter==="number"&&Number.isSafeInteger(event.balanceAfter)&&event.balanceAfter>=0&&(event.balanceScope==="enterprise"||event.balanceScope==="member")?count(event.balanceAfter)+" 期 "+(event.balanceScope==="member"?"成员可用":"可分配"):"—（未记录历史余额）"]);
  }
 }
 const events=meter.events.filter(e=>admin||e.member===member);
 for(const e of events){const unit=e.kind==="ai"?" 积分":e.kind==="data"?" 条":"";const change=e.kind==="storage"?formatMeterBytes(Math.abs(e.delta)):count(Math.abs(e.delta))+unit;rows.push([e.at,e.kind==="ai"?"token 积分":e.kind==="data"?"数据额度":"企业存储",e.object,e.detail+" · "+e.sourceId,(e.delta<0?"-":"+")+change,e.kind==="storage"?formatMeterBytes(e.balance)+" 可分配":count(e.balance)+unit+" 可分配"]);}
 rows.sort((a,b)=>(time(b[0])||0)-(time(a[0])||0));
 return {rows,storeFeesThisMonth:period.storeFees,allFeesThisMonth:period.allFees,recordedAiConsumption:events.filter(e=>e.kind==="ai"&&inMonth(e.at)).reduce((s,e)=>s-e.delta,0),recordedDataConsumption:events.filter(e=>e.kind==="data"&&inMonth(e.at)).reduce((s,e)=>s-e.delta,0),storageUsedGiB:events.length&&admin?meterUsage(meter).storageBytes/1024**3:null,storageCapacityGiB:admin?demoResourceTotals(purchases,org,now).storageGiB:null,hasUnmeteredUsage:true};
}
