"use client";
import {useEffect,useState} from "react";
import {appendDispatchFees,appendRefundAdjustments,bookedFor,closeSettlement,emptySettlementBook,pendingSettlement,type SettlementBook,type SettlementSource} from "@/lib/workbench/provider-settlement";
import {orderAmounts,type ProviderKind} from "@/lib/workbench/provider-commerce";
import {aftercareSettlementCandidate} from "@/lib/workbench/provider-aftercare";
import {aftercareKey,aftercareChanged,readAftercare,readAftercareOrder,sameSource,type SourceRef} from "./provider-demo-aftercare";
import {readProviderPurchases} from "./provider-demo-purchases";
import {readProviderDemoRequests,ecologyRequestChanged} from "./showcase-ecology-services";
import {readSkuOperationsStrict,skuOperationKey} from "./provider-demo-sku-operations";
export const settlementKey="shuomi:provider-settlement-demo-v1:SM-ENT-000001:admin";
const event="shuomi:provider-settlement-demo-changed";
type Scope={organizationId:string;memberId:string};
const allowed=(s:Scope)=>s.organizationId==="SM-ENT-000001"&&s.memberId==="admin";
const kinds=["preferred","ecology"] as const;
type Terms={days:number;note:string;at:string};
type Command={id:string;kind:ProviderKind;type:"terms";days:number;note:string}|{id:string;kind:ProviderKind;type:"close";cutoff:string}|{id:string;kind:ProviderKind;type:"confirm_receipt";statementId:string};
type Position={orderId:string;eligibleAt:string|null;availableCents:number;bookedCents:number;heldCents?:number;netCents?:number;originalCents?:number;reason?:string};
export type DemoSettlementReceipt={statementId:string;reference:string;amountCents:number;at:string};
type Ledger={schema:1;terms:Partial<Record<ProviderKind,Terms>>;books:Record<ProviderKind,SettlementBook>;positions:Record<ProviderKind,Position[]>;receipts?:Partial<Record<ProviderKind,DemoSettlementReceipt[]>>;command?:Command;error?:string};
const blank=():Ledger=>({schema:1,terms:{},books:{preferred:emptySettlementBook("SM-ENT-000001","preferred","CNY"),ecology:emptySettlementBook("SM-ENT-000001","ecology","CNY")},positions:{preferred:[],ecology:[]}});
function read():Ledger{
 const raw=localStorage.getItem(settlementKey);if(!raw)return blank();
 const v=JSON.parse(raw) as Ledger;
 if(v.schema!==1||!v.terms||!v.positions||!v.books||kinds.some(k=>!v.books[k]||v.books[k].providerId!=="SM-ENT-000001"||v.books[k].currency!=="CNY"||v.books[k].kind!==k||!Array.isArray(v.books[k].lines)||!Array.isArray(v.books[k].statements)))throw Error("结算账本异常，禁止覆盖");
 for(const kind of kinds){
  const receipts=v.receipts?.[kind]??[],book=v.books[kind];
  if(!Array.isArray(receipts)||new Set(receipts.map(r=>r.statementId)).size!==receipts.length||receipts.some(r=>!r||r.reference!=="PAYOUT-DEMO-"+r.statementId||!Number.isFinite(Date.parse(r.at))||!book.statements.some(s=>s.id===r.statementId&&s.payableCents>0&&s.payableCents===r.amountCents)))throw Error("结算到账凭证异常");
 }
 return v;
}
export function demoSettlementSummary(ledger:Ledger,kind:ProviderKind){
 const book=ledger.books[kind],positions=ledger.positions[kind]||[],receipts=ledger.receipts?.[kind]??[];
 const paid=new Set(receipts.map(r=>r.statementId));
 return {held:positions.reduce((n,p)=>n+(p.heldCents??0),0),pending:positions.reduce((n,p)=>n+p.availableCents,0),processing:book.statements.filter(s=>s.payableCents>0&&!paid.has(s.id)).reduce((n,s)=>n+s.payableCents,0),paid:receipts.reduce((n,r)=>n+r.amountCents,0)};
}
export function demoStatementStatus(ledger:Ledger,kind:ProviderKind,id:string){
 const s=ledger.books[kind].statements.find(x=>x.id===id);
 if(!s)return "待核实";
 return s.payableCents===0?"已抵扣":ledger.receipts?.[kind]?.some(r=>r.statementId===id)?"已模拟到账":"待模拟到账";
}
function verifiedDemoPayoutAccount(scope:Scope,kind:ProviderKind){
 const suffix=encodeURIComponent(scope.organizationId)+":"+encodeURIComponent(scope.memberId)+":"+kind;
 const selected=localStorage.getItem("shuomi:demo:supply-account:"+suffix);
 const key="shuomi-demo-payout-methods-v1-"+encodeURIComponent(scope.organizationId)+"::"+encodeURIComponent(scope.memberId)+"::"+encodeURIComponent("supply-"+kind);
 const rows=JSON.parse(localStorage.getItem(key)||"[]");
 return !!selected&&Array.isArray(rows)&&rows.some(r=>r&&["微信","支付宝","银行卡"].includes(r.kind)&&typeof r.id==="string"&&typeof r.masked==="string"&&r.masked.includes("*")&&r.kind+" · "+r.masked===selected);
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
  const old=read();let v:Ledger={...old,terms:{...old.terms},books:{...old.books},positions:{...old.positions},receipts:{...old.receipts}};
  const now=new Date().toISOString(),cmd=v.command;
  if(cmd){
   try{
    if(!kinds.includes(cmd.kind)||!cmd.id)throw Error("结算指令无效");
    if(cmd.type==="terms"){
     if(!Number.isSafeInteger(cmd.days)||cmd.days<0||cmd.days>365||!cmd.note.trim())throw Error("请确认演示协议及售后期限");
     v.terms[cmd.kind]={days:cmd.days,note:cmd.note.trim(),at:now};
    }else if(cmd.type!=="close"&&cmd.type!=="confirm_receipt")throw Error("未知结算指令");
    v.error=undefined;
   }catch(e){v.error=e instanceof Error?e.message:"结算指令失败"}
  }
  for(const kind of kinds){
   try{
   const src=sources(scope,kind,v.terms[kind]);
   v.books[kind]=appendRefundAdjustments(v.books[kind],src,now);
   if(kind==="preferred")v.books[kind]=appendDispatchFees(v.books[kind],readSkuOperationsStrict().filter(r=>r.kind==="dispatch"&&r.status==="已发货"&&r.fee&&r.shippedAt).map(r=>({id:r.id,amountCents:r.fee!.totalCents,at:r.shippedAt!})));
   if(cmd?.kind===kind&&cmd.type==="close"&&!v.error){
    try{if(!v.terms[kind])throw Error("未确认演示售后协议");v.books[kind]=closeSettlement(v.books[kind],src,{id:cmd.id,cutoff:cmd.cutoff,now})}catch(e){v.error=e instanceof Error?e.message:"结算失败"}
   }
   if(cmd?.kind===kind&&cmd.type==="confirm_receipt"&&!v.error){
    try{
     const statement=v.books[kind].statements.find(s=>s.id===cmd.statementId),receipts=v.receipts?.[kind]??[];
     if(!statement||statement.payableCents<=0||receipts.some(r=>r.statementId===statement.id))throw Error("账单不存在、无需打款或已经模拟到账");
     if(!verifiedDemoPayoutAccount(scope,kind))throw Error("未配置有效的演示收款账户，请在我的供应配置账户");
     const originalLines=v.books[kind].lines.filter(l=>statement.lineIds.includes(l.id)&&l.kind==="settlement");
     for(const line of originalLines){
      const source=src.find(s=>s.order.id===line.orderId);
      if(!source)throw Error("原交易来源不可核验");
      if(source.cases.some(c=>!["completed","rejected"].includes(c.status)))throw Error("账单关联订单存在处理中售后，暂停模拟到账");
      if(v.books[kind].lines.some(l=>l.orderId===line.orderId&&l.kind==="refund_adjustment"&&!statement.lineIds.includes(l.id)&&Date.parse(l.at)>=Date.parse(statement.at)))throw Error("账单生成后出现退款调整，需先人工核对账单，暂不可模拟到账");
     }
     v.receipts={...v.receipts,[kind]:[...receipts,{statementId:statement.id,reference:"PAYOUT-DEMO-"+statement.id,amountCents:statement.payableCents,at:now}]};
    }catch(e){v.error=e instanceof Error?e.message:"模拟到账失败"}
   }
   const pending=pendingSettlement(v.books[kind],src,now);
   v.positions[kind]=src.map(s=>{
    const bookedCents=bookedFor(v.books[kind],s.order.id),position=aftercareSettlementCandidate(s.order,s.cases,now,bookedCents);
    const reason=s.cases.some(c=>!["completed","rejected"].includes(c.status))?"售后处理中":s.order.fulfillment!=="completed"?"等待履约完成":!s.order.eligibleAt?"未确认售后期限或完成时间":Date.parse(s.order.eligibleAt)>Date.parse(now)?"售后保障期内":"已满足结算条件";
    return {orderId:s.order.id,eligibleAt:s.order.eligibleAt,availableCents:pending.find(p=>p.orderId===s.order.id)?.amountCents??0,bookedCents,heldCents:position.heldCents,netCents:orderAmounts(s.order).supplierCents,originalCents:s.order.price.supplierCents,reason};
   });
   }catch(e){v.books[kind]=old.books[kind];v.positions[kind]=old.positions[kind];v.receipts={...v.receipts,[kind]:old.receipts?.[kind]};v.error="来源核验失败："+(e instanceof Error?e.message:"未知错误");}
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
  const onStorage=(e:StorageEvent)=>{if(!e.key||e.key===settlementKey||e.key===aftercareKey||e.key===skuOperationKey||e.key.startsWith("shuomi:demo-orders:")||e.key.startsWith("shuomi:eco-demo-requests-v2:"))run()};
  const events=["shuomi:demo-apparel-inventory-changed",aftercareChanged,ecologyRequestChanged,"shuomi:demo-orders-updated","focus"];
  events.forEach(e=>window.addEventListener(e,run));window.addEventListener("storage",onStorage);
  const timer=window.setInterval(run,2000);run();
  return()=>{events.forEach(e=>window.removeEventListener(e,run));window.removeEventListener("storage",onStorage);window.clearInterval(timer)};
 },[scope.organizationId,scope.memberId,enabled]);
}
