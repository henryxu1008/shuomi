"use client";
import {useEffect,useState} from "react";
import {appendRefundAdjustments,bookedFor,closeSettlement,emptySettlementBook,pendingSettlement,type SettlementBook,type SettlementSource} from "@/lib/workbench/provider-settlement";
import type {ProviderKind} from "@/lib/workbench/provider-commerce";
import {aftercareKey,aftercareChanged,readAftercare,readAftercareOrder,sameSource,type SourceRef} from "./provider-demo-aftercare";
import {readProviderPurchases} from "./provider-demo-purchases";
import {readProviderDemoRequests,ecologyRequestChanged} from "./showcase-ecology-services";
export const settlementKey="shuomi:provider-settlement-demo-v1:SM-ENT-000001:admin";
const event="shuomi:provider-settlement-demo-changed";
type Scope={organizationId:string;memberId:string};
const allowed=(s:Scope)=>s.organizationId==="SM-ENT-000001"&&s.memberId==="admin";
const kinds=["preferred","ecology"] as const;
type Terms={days:number;note:string;at:string};
type Command={id:string;kind:ProviderKind;type:"terms";days:number;note:string}|{id:string;kind:ProviderKind;type:"close";cutoff:string};
type Position={orderId:string;eligibleAt:string|null;availableCents:number;bookedCents:number};
type Ledger={schema:1;terms:Partial<Record<ProviderKind,Terms>>;books:Record<ProviderKind,SettlementBook>;positions:Record<ProviderKind,Position[]>;command?:Command;error?:string};
const blank=():Ledger=>({schema:1,terms:{},books:{preferred:emptySettlementBook("SM-ENT-000001","preferred","CNY"),ecology:emptySettlementBook("SM-ENT-000001","ecology","CNY")},positions:{preferred:[],ecology:[]}});
function read():Ledger{
 const raw=localStorage.getItem(settlementKey);if(!raw)return blank();
 const v=JSON.parse(raw) as Ledger;
 if(v.schema!==1||!v.terms||!v.positions||!v.books||kinds.some(k=>!v.books[k]||v.books[k].providerId!=="SM-ENT-000001"||v.books[k].currency!=="CNY"||v.books[k].kind!==k||!Array.isArray(v.books[k].lines)||!Array.isArray(v.books[k].statements)))throw Error("结算账本异常，禁止覆盖");
 return v;
}
export function readDemoSettlement(scope:Scope):Ledger{
 if(typeof window==="undefined"||!allowed(scope))return blank();
 try{return read()}catch{return {...blank(),error:"结算账本异常"}}
}
function sources(scope:Scope,kind:ProviderKind,terms?:Terms):SettlementSource[]{
 const org=scope.organizationId,member=scope.memberId;
 const cases=readAftercare(scope);
 const refs:{ref:SourceRef;completedAt?:string}[]=kind==="preferred"?readProviderPurchases(org,member).map(r=>({ref:{kind:"preferred",id:r.purchaseId!,storeId:r.storeId,originalId:r.id},completedAt:r.purchaseCompletedAt})):readProviderDemoRequests(org,member).filter(r=>r.commerce?.paid).map(r=>({ref:{kind:"ecology",id:r.id},completedAt:r.commerce?.acceptedAt}));
 // Already-created cases remain linked even if provider offer is no longer active.
 for(const c of cases.filter(x=>x.source.kind===kind))if(!refs.some(r=>sameSource(r.ref,c.source)))refs.push({ref:c.source});
 const seen=new Set<string>();
 return refs.flatMap(({ref,completedAt})=>{
  const order=readAftercareOrder(scope,ref);
  if(!order||seen.has(order.id))return [];
  seen.add(order.id);
  const at=completedAt?Date.parse(completedAt):NaN;
  // Agreement explicitly confirmed in this demo. No invented default.
  const eligibleAt=terms&&Number.isFinite(at)?new Date(at+terms.days*86400000).toISOString():null;
  return [{order:{...order,eligibleAt},cases:cases.filter(c=>sameSource(c.source,ref))}];
 });
}
async function reconcile(scope:Scope){
 if(!allowed(scope)||!navigator.locks?.request)return;
 await navigator.locks.request(aftercareKey+":write",()=>{
  const old=read();let v:Ledger={...old,terms:{...old.terms},books:{...old.books},positions:{...old.positions}};
  const now=new Date().toISOString(),cmd=v.command;
  if(cmd){
   try{
    if(!kinds.includes(cmd.kind)||!cmd.id)throw Error("结算指令无效");
    if(cmd.type==="terms"){
     if(!Number.isSafeInteger(cmd.days)||cmd.days<0||cmd.days>365||!cmd.note.trim())throw Error("请确认演示协议及售后期限");
     v.terms[cmd.kind]={days:cmd.days,note:cmd.note.trim(),at:now};
    }else if(cmd.type!=="close")throw Error("未知结算指令");
    v.error=undefined;
   }catch(e){v.error=e instanceof Error?e.message:"结算指令失败"}
  }
  for(const kind of kinds){
   try{
   const src=sources(scope,kind,v.terms[kind]);
   v.books[kind]=appendRefundAdjustments(v.books[kind],src,now);
   if(cmd?.kind===kind&&cmd.type==="close"&&!v.error){
    try{if(!v.terms[kind])throw Error("未确认演示售后协议");v.books[kind]=closeSettlement(v.books[kind],src,{id:cmd.id,cutoff:cmd.cutoff,now})}catch(e){v.error=e instanceof Error?e.message:"结算失败"}
   }
   const pending=pendingSettlement(v.books[kind],src,now);
   v.positions[kind]=src.map(s=>({orderId:s.order.id,eligibleAt:s.order.eligibleAt,availableCents:pending.find(p=>p.orderId===s.order.id)?.amountCents??0,bookedCents:bookedFor(v.books[kind],s.order.id)}));
   }catch(e){v.books[kind]=old.books[kind];v.positions[kind]=old.positions[kind];v.error="来源核验失败："+(e instanceof Error?e.message:"未知错误");}
  }
  v.command=undefined;
  if(!localStorage.getItem(settlementKey)||JSON.stringify(v)!==JSON.stringify(old)){localStorage.setItem(settlementKey,JSON.stringify(v));window.dispatchEvent(new Event(event))}
 });
}
export function useDemoSettlement(scope:Scope){
 const [,refresh]=useState(0);
 useEffect(()=>{const update=()=>refresh(x=>x+1);window.addEventListener(event,update);window.addEventListener("storage",update);return()=>{window.removeEventListener(event,update);window.removeEventListener("storage",update)}},[scope.organizationId,scope.memberId]);
 return readDemoSettlement(scope);
}
export function useSettlementReconcile(scope:Scope,enabled:boolean){
 useEffect(()=>{
  if(!enabled||!allowed(scope))return;
  const run=()=>{void reconcile(scope).catch(()=>{/* invalid or unavailable ledger stays unchanged */})};
  const onStorage=(e:StorageEvent)=>{if(!e.key||e.key===settlementKey||e.key===aftercareKey||e.key.startsWith("shuomi:demo-orders:")||e.key.startsWith("shuomi:eco-demo-requests-v2:"))run()};
  const events=[aftercareChanged,ecologyRequestChanged,"shuomi:demo-orders-updated","focus"];
  events.forEach(e=>window.addEventListener(e,run));window.addEventListener("storage",onStorage);
  const timer=window.setInterval(run,2000);run();
  return()=>{events.forEach(e=>window.removeEventListener(e,run));window.removeEventListener("storage",onStorage);window.clearInterval(timer)};
 },[scope.organizationId,scope.memberId,enabled]);
}
