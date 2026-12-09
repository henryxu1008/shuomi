"use client";
import {useEffect,useState} from "react";
import {appendDispatchFees,appendRefundAdjustments,bookedFor,closeSettlement,emptySettlementBook,pendingSettlement,type SettlementBook,type SettlementSource} from "@/lib/workbench/provider-settlement";
import {appendExecutorAdjustments,closeExecutorSettlement,emptyExecutorBook,executorPositions,validateExecutorBook,type ExecutorBook,type ExecutorPosition,type ExecutorSource} from "@/lib/workbench/provider-executor-settlement";
import {applyExecutorPayout,emptyExecutorPayout,validateExecutorPayout,type ExecutorPayoutState,type ExecutorPayoutCommand} from "@/lib/workbench/provider-executor-payout";
import {allocateExecutorRefunds} from "@/lib/workbench/provider-executor-refund";
import {fulfillmentServiceKeys} from "@/lib/workbench/provider-fulfillment-pricing";
import {verifyPinnedOfficialAgreement} from "./provider-demo-official-agreement";
import {orderAmounts,type ProviderKind} from "@/lib/workbench/provider-commerce";
import {aftercareSettlementCandidate} from "@/lib/workbench/provider-aftercare";
import {ecologyProcurementAssigned,aftercareKey,aftercareChanged,readAftercare,readAftercareOrder,sameSource,type SourceRef} from "./provider-demo-aftercare";
import {readProviderPurchases} from "./provider-demo-purchases";
import {readProviderDemoRequests,ecologyRequestChanged,ecologyCostClosureAt} from "./showcase-ecology-services";
import {commitDemoWalletCredit,demoWalletCredits,DEMO_PURCHASES_EVENT,demoPurchaseKey} from "./showcase-purchases";
import {readSkuOperationsStrict,skuOperationKey} from "./provider-demo-sku-operations";
export const settlementKey="shuomi:provider-settlement-demo-v1:SM-ENT-000001:admin";
const event="shuomi:provider-settlement-demo-changed";
type Scope={organizationId:string;memberId:string};
const allowed=(s:Scope)=>s.organizationId==="SM-ENT-000001"&&s.memberId==="admin";
const kinds=["preferred","ecology"] as const;
type Terms={days:number;note:string;at:string};
type Command={id:string;kind:ProviderKind;type:"terms";days:number;note:string}|{id:string;kind:ProviderKind;type:"close";cutoff:string}|{id:string;kind:ProviderKind;type:"confirm_receipt";statementId:string}|{id:string;kind:ProviderKind;type:"reject_withdrawal";withdrawalId:string;reason:string};
type Position={orderId:string;eligibleAt:string|null;availableCents:number;bookedCents:number;heldCents?:number;netCents?:number;originalCents?:number;reason?:string};
export type DemoSettlementReceipt={statementId:string;reference:string;amountCents:number;at:string};
export type DemoWithdrawal={id:string;statementId:string;amountCents:number;accountId:string;accountLabel:string;method?:"wallet"|"account";at:string;status:"pending"|"rejected"|"paid";resolvedAt?:string;reason?:string};
type ExecutorLedger={books:ExecutorBook[];positions:ExecutorPosition[];payout?:ExecutorPayoutState;payoutCommand?:ExecutorPayoutCommand;payoutError?:string;command?:{id:string;recipientId:string;cutoff:string};error?:string};
type Ledger={schema:1;executorLedger?:ExecutorLedger;withdrawals?:Partial<Record<ProviderKind,DemoWithdrawal[]>>;terms:Partial<Record<ProviderKind,Terms>>;books:Record<ProviderKind,SettlementBook>;positions:Record<ProviderKind,Position[]>;receipts?:Partial<Record<ProviderKind,DemoSettlementReceipt[]>>;command?:Command;error?:string};
const blank=():Ledger=>({schema:1,terms:{},books:{preferred:emptySettlementBook("SM-ENT-000001","preferred","CNY"),ecology:emptySettlementBook("SM-ENT-000001","ecology","CNY")},positions:{preferred:[],ecology:[]}});
function read():Ledger{
 const raw=localStorage.getItem(settlementKey);if(!raw){if(kinds.some(k=>demoWalletCredits("SM-ENT-000001",k).length))throw Error("结算来源缺失");return blank()}
 const v=JSON.parse(raw) as Ledger;
 if(v.schema!==1||!v.terms||!v.positions||!v.books||kinds.some(k=>!v.books[k]||v.books[k].providerId!=="SM-ENT-000001"||v.books[k].currency!=="CNY"||v.books[k].kind!==k||!Array.isArray(v.books[k].lines)||!Array.isArray(v.books[k].statements)))throw Error("结算账本异常，禁止覆盖");
 if(v.executorLedger){const e=v.executorLedger;if(!Array.isArray(e.books)||!Array.isArray(e.positions)||new Set(e.books.map(b=>b?.recipientId)).size!==e.books.length||e.books.some(b=>b?.organizationId!=="SM-ENT-000001"))throw Error("履约方结算账本异常");e.books.forEach(validateExecutorBook);if(e.payout)validateExecutorPayout(e.payout,e.books)}
 for(const kind of kinds){
  const receipts=v.receipts?.[kind]??[],book=v.books[kind];
  if(!Array.isArray(receipts)||new Set(receipts.map(r=>r.statementId)).size!==receipts.length||receipts.some(r=>!r||r.reference!=="PAYOUT-DEMO-"+r.statementId||!Number.isFinite(Date.parse(r.at))||!book.statements.some(s=>s.id===r.statementId&&s.payableCents>0&&s.payableCents===r.amountCents)))throw Error("结算到账凭证异常");
  const requests=v.withdrawals?.[kind]??[];
  if(!Array.isArray(requests)||new Set(requests.map(w=>w?.id)).size!==requests.length||requests.some(w=>!w||typeof w.id!=="string"||!w.id||typeof w.accountId!=="string"||!w.accountId||typeof w.accountLabel!=="string"||!(w.method==="wallet"?w.accountId==="enterprise-wallet"&&w.accountLabel==="硕米钱包"&&w.status==="paid":w.accountLabel.includes("*"))||!Number.isFinite(Date.parse(w.at))||!["pending","rejected","paid"].includes(w.status)||!book.statements.some(s=>s.id===w.statementId&&s.payableCents>0&&s.payableCents===w.amountCents)||(w.status==="pending"&&receipts.some(r=>r.statementId===w.statementId))||(w.status==="paid"&&!receipts.some(r=>r.statementId===w.statementId))||(w.status!=="pending"&&!Number.isFinite(Date.parse(w.resolvedAt??"")))||(w.status==="rejected"&&(!w.reason||!w.reason.trim()))))throw Error("提现申请账本异常");
  const active=requests.filter(w=>w.status!=="rejected");
  if(new Set(active.map(w=>w.statementId)).size!==active.length)throw Error("提现申请重复");
  for(const credit of demoWalletCredits("SM-ENT-000001",kind)){
   const statementId=credit.creditSource!.sourceId,amountCents=Math.round(credit.amountCny*100);
   const st=book.statements.find(s=>s.id===statementId),existing=requests.find(w=>w.id===credit.id),receipt=receipts.find(r=>r.statementId===statementId);
   if(!st||st.payableCents!==amountCents||amountCents<=0)throw Error("收益转入账单来源异常");
   if(existing){if(existing.method!=="wallet"||existing.statementId!==statementId||existing.amountCents!==amountCents||!receipt||receipt.at!==credit.at)throw Error("收益转入凭证不一致");continue}
   if(receipt||active.some(w=>w.statementId===statementId))throw Error("结算账单重复到账");
   v.receipts={...v.receipts,[kind]:[...(v.receipts?.[kind]??[]),{statementId,reference:"PAYOUT-DEMO-"+statementId,amountCents,at:credit.at}]};
   v.withdrawals={...v.withdrawals,[kind]:[...(v.withdrawals?.[kind]??[]),{id:credit.id,statementId,amountCents,accountId:"enterprise-wallet",accountLabel:"硕米钱包",method:"wallet",at:credit.at,status:"paid",resolvedAt:credit.at}]};
  }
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
 return s.payableCents===0?"已抵扣":ledger.receipts?.[kind]?.some(r=>r.statementId===id)?"已模拟到账":ledger.withdrawals?.[kind]?.some(w=>w.statementId===id&&w.status==="pending")?"提现中":"待申请提现";
}
export function verifiedDemoPayoutAccount(scope:Scope,kind:ProviderKind):{id:string;label:string}|null{
 if(typeof window==="undefined"||!allowed(scope))return null;
 try{
 const suffix=encodeURIComponent(scope.organizationId)+":"+encodeURIComponent(scope.memberId)+":"+kind;
 const selected=localStorage.getItem("shuomi:demo:supply-account:"+suffix);
 const key="shuomi-demo-payout-methods-v1-"+encodeURIComponent(scope.organizationId)+"::"+encodeURIComponent(scope.memberId)+"::"+encodeURIComponent("supply-"+kind);
 const rows=JSON.parse(localStorage.getItem(key)||"[]");
 const matches=selected&&Array.isArray(rows)?rows.filter(r=>r&&["微信","支付宝","银行卡"].includes(r.kind)&&typeof r.id==="string"&&r.id&&typeof r.masked==="string"&&r.masked.includes("*")&&r.kind+" · "+r.masked===selected):[];
 return matches.length===1?{id:matches[0].id,label:selected!}:null;
 }catch{return null}
}
export function readDemoSettlement(scope:Scope):Ledger{
 if(typeof window==="undefined"||!allowed(scope))return blank();
 try{return read()}catch{return {...blank(),error:"结算账本异常"}}
}
function sources(scope:Scope,kind:ProviderKind,terms?:Terms):SettlementSource[]{
 const org=scope.organizationId,member=scope.memberId;
 const cases=readAftercare(scope);
 const refs:{ref:SourceRef;completedAt?:string}[]=kind==="preferred"?readProviderPurchases(org,member).map(r=>({ref:{kind:"preferred",id:r.purchaseId!,storeId:r.storeId,originalId:r.id},completedAt:r.purchaseCompletedAt})):readProviderDemoRequests(org,member).filter(r=>r.commerce?.paid&&(!r.procurement||r.procurement.assignee?.organizationId===org&&r.procurement.assignee.memberId===member)).map(r=>({ref:{kind:"ecology",id:r.id},completedAt:r.commerce?.acceptedAt}));
 // Already-created cases remain linked even if provider offer is no longer active.
 for(const c of cases.filter(x=>x.source.kind===kind))if(!refs.some(r=>sameSource(r.ref,c.source))){if(c.source.kind==="ecology"){try{if(ecologyProcurementAssigned(scope,c.source)===false)continue}catch{continue}}refs.push({ref:c.source})}
 const seen=new Set<string>();
 return refs.flatMap(({ref,completedAt})=>{
  const order=readAftercareOrder(scope,ref);
  if(!order||seen.has(order.id))return [];
  seen.add(order.id);
  const costClosureAt=ref.kind==="ecology"&&order.fulfillment!=="completed"?ecologyCostClosureAt(org,member,ref.id):undefined;
  const completion=completedAt??costClosureAt;
  const at=completion?Date.parse(completion):NaN;
  // Agreement explicitly confirmed in this demo. No invented default.
  const eligibleAt=terms&&Number.isFinite(at)?new Date(at+terms.days*86400000).toISOString():null;
  return [{order:{...order,eligibleAt,...(costClosureAt?{fulfillment:"completed" as const}:{})},cases:cases.filter(c=>sameSource(c.source,ref))}];
 });
}
/** Only source-verified paid purchases with pinned agreements are eligible.
 * Explicit pinned proportional policy allocates confirmed service refunds.
 */
function executorSources(scope:Scope,terms?:Terms):ExecutorSource[]{
 const cases=readAftercare(scope);
 return readProviderPurchases(scope.organizationId,scope.memberId).flatMap(r=>{
  const s=r.providerPurchase!,p=s.officialAgreement;
  if(!p||p.mode!=="delegated")return [];
  // The immutable checkout contract remains the authority.
  verifyPinnedOfficialAgreement(s,s.price.quantity);
  const ref={kind:"preferred" as const,id:r.purchaseId!,storeId:r.storeId,originalId:r.id};
  const order=readAftercareOrder(scope,ref,{includeClosedForAccounting:true});
  if(!order)throw Error("履约结算原订单或已确认退款无法核验");
  if(order.price.customerCents!==p.price.customerCents||order.price.supplierCents!==p.price.supplierCents)throw Error("履约结算商品快照不一致");
  const related=cases.filter(c=>sameSource(c.source,ref));
  const evidence:ExecutorSource["evidence"]=fulfillmentServiceKeys.flatMap(key=>{
   const progress=key==="dispatch"?undefined:r.purchaseServiceProgress?.[key];
   const at=progress?.status==="completed"?progress.at:r.shippedAt??r.purchasePayment?.paidAt;
   if(!at)return [];
   return [{key,state:r.shippedAt?"completed":progress?.status??"unknown",at,executorId:p.executorId,warehouseId:p.warehouseId}];
  });
  const refunds=allocateExecutorRefunds(p,order.refunds.map(refund=>{
   const c=related.find(c=>c.id===refund.id&&c.status==="completed");
   if(!c?.refundAt||!c.paymentReference)throw Error("履约结算退款凭证缺失");
   return {refund,confirmedAt:c.refundAt};
  }));
  const completedAt=r.purchaseCompletedAt??null,ms=completedAt?Date.parse(completedAt):NaN;
  const eligibleAt=terms&&Number.isFinite(ms)?new Date(ms+terms.days*86400000).toISOString():null;
  return [{orderId:r.id,storeId:r.storeId,purchaseId:r.purchaseId!,snapshot:p,paid:true,completed:order.fulfillment==="completed",shippedAt:r.shippedAt??null,completedAt,eligibleAt,openDispute:related.some(c=>!["completed","rejected"].includes(c.status)),evidence,refunds}];
 });
}
function reconcileExecutorLedger(scope:Scope,prior:ExecutorLedger|undefined,terms:Terms|undefined,now:string):ExecutorLedger|undefined{
 const src=executorSources(scope,terms);
 if(!prior&&!src.length)return undefined;
 const recipients=[...new Set([...(prior?.books??[]).map(b=>b.recipientId),...src.map(s=>s.snapshot.executorId)])];
 if(prior?.command&&!recipients.includes(prior.command.recipientId))throw Error("履约收款主体不存在");
 const books:ExecutorBook[]=[],positions:ExecutorPosition[]=[];
 for(const recipientId of recipients){
  const sources=src.filter(s=>s.snapshot.executorId===recipientId);
  let book=prior?.books.find(b=>b.recipientId===recipientId)??emptyExecutorBook(scope.organizationId,recipientId);
  book=appendExecutorAdjustments(book,sources,now);
  const cmd=prior?.command;
  if(cmd?.recipientId===recipientId){if(!terms)throw Error("未确认演示售后保障期");book=closeExecutorSettlement(book,sources,{id:cmd.id,cutoff:cmd.cutoff,now})}
  positions.push(...executorPositions(book,sources,now));books.push(book);
 }
 let payout=prior?.payout,payoutError=prior?.payoutError;
 if(prior?.payoutCommand){
  try{payout=applyExecutorPayout(payout??emptyExecutorPayout(),books,src,prior.payoutCommand,now);payoutError=undefined}
  catch(e){payoutError=e instanceof Error?e.message:"履约提现指令核验失败"}
 }
 return {books,positions,payout,payoutError};
}
/** An explicit local-demo instruction; never credits the supplier wallet or
 * authorizes a real executor payout. Client reconciler rechecks source evidence.
 */
export async function requestDemoExecutorSettlement(scope:Scope,recipientId:string,cutoff:string){
 if(!allowed(scope)||!navigator.locks?.request||typeof recipientId!=="string"||!recipientId.trim()||!Number.isFinite(Date.parse(cutoff))||Date.parse(cutoff)>Date.now())throw Error("履约结算指令无效");
 return navigator.locks.request(aftercareKey+":write",()=>{
  const v=read(),e=v.executorLedger;if(!e||e.command||e.payoutCommand||!e.books.some(b=>b.recipientId===recipientId)||!v.terms.preferred)throw Error("履约方账本或售后协议待核实");
  const id="EX-DEMO-"+crypto.randomUUID();
  localStorage.setItem(settlementKey,JSON.stringify({...v,executorLedger:{...e,command:{id,recipientId,cutoff},error:undefined}}));
  window.dispatchEvent(new Event(event));return id;
 });
}
function withdrawalBlock(book:SettlementBook,statement:SettlementBook["statements"][number],src:readonly SettlementSource[]){
 const originalLines=book.lines.filter(l=>statement.lineIds.includes(l.id)&&l.kind==="settlement");
 if(!originalLines.length)return "原交易来源不可核验";
 for(const line of originalLines){
  const source=src.find(s=>s.order.id===line.orderId);
  if(!source)return "原交易来源不可核验";
  if(source.cases.some(c=>!["completed","rejected"].includes(c.status)))return "账单关联订单存在处理中售后";
  if(book.lines.some(l=>l.orderId===line.orderId&&l.kind==="refund_adjustment"&&!statement.lineIds.includes(l.id)&&Date.parse(l.at)>=Date.parse(statement.at)))return "账单生成后出现退款调整，需人工核对账单";
 }
 return "";
}
export function demoWithdrawalOptions(scope:Scope,ledger:Ledger,kind:ProviderKind){
 if(!allowed(scope))return [];
 try{
  const book=ledger.books[kind],src=sources(scope,kind,ledger.terms[kind]),updated=appendRefundAdjustments(book,src,new Date().toISOString());
  return book.statements.filter(s=>demoStatementStatus(ledger,kind,s.id)==="待申请提现").map(s=>({statement:s,blocked:!ledger.terms[kind]?"未确认演示售后协议":withdrawalBlock(updated,s,src)}));
 }catch{return []}
}
/** Whole-statement withdrawal only; write once under the settlement lock. */
export async function requestDemoWithdrawal(scope:Scope,kind:ProviderKind,statementId:string,expectedAccountId:string,expectedAccountLabel:string,expectedAmountCents:number,method:"wallet"|"account"="account"){
 if(!allowed(scope)||!kinds.includes(kind)||!navigator.locks?.request)throw Error("当前环境不可提交演示提现");
 return navigator.locks.request(aftercareKey+":write",async()=>{
  const v=read();if(v.command)throw Error("已有待核验结算指令，请稍后重试");
  const account=verifiedDemoPayoutAccount(scope,kind);if(method==="account"&&(!account||account.id!==expectedAccountId||account.label!==expectedAccountLabel))throw Error("收款账户未配置或已变化，请重新确认");
  if(method!=="account"&&method!=="wallet")throw Error("提现方式无效");
  const statement=v.books[kind].statements.find(s=>s.id===statementId);
  if(!statement||statement.payableCents!==expectedAmountCents||demoStatementStatus(v,kind,statementId)!=="待申请提现")throw Error("账单已变更、已申请或已到账");
  if(!v.terms[kind])throw Error("未确认演示售后协议");
  const src=sources(scope,kind,v.terms[kind]),book=appendRefundAdjustments(v.books[kind],src,new Date().toISOString());
  const blocked=withdrawalBlock(book,statement,src);if(blocked)throw Error(blocked);
  if(method==="wallet"){
   const credit=await commitDemoWalletCredit(scope.organizationId,{kind,sourceId:statementId},expectedAmountCents,()=>{
    const latest=read();if(latest.command||demoStatementStatus(latest,kind,statementId)!=="待申请提现"||latest.books[kind].statements.find(s=>s.id===statementId)?.payableCents!==expectedAmountCents)throw Error("账单已变化，请重新确认");
   });
   window.dispatchEvent(new Event(event));
   return {id:credit.id,statementId,amountCents:expectedAmountCents,accountId:"enterprise-wallet",accountLabel:"硕米钱包",method:"wallet",at:credit.at,status:"paid",resolvedAt:credit.at} as DemoWithdrawal;
  }
  if(!account)throw Error("收款账户待核实");
  const item:DemoWithdrawal={id:"WD-DEMO-"+crypto.randomUUID(),statementId,amountCents:statement.payableCents,accountId:account.id,accountLabel:account.label,method:"account",at:new Date().toISOString(),status:"pending"};
  localStorage.setItem(settlementKey,JSON.stringify({...v,withdrawals:{...v.withdrawals,[kind]:[...(v.withdrawals?.[kind]??[]),item]},error:undefined}));window.dispatchEvent(new Event(event));return item;
 });
}
async function reconcile(scope:Scope){
 if(!allowed(scope)||!navigator.locks?.request)return;
 await navigator.locks.request(aftercareKey+":write",()=>{
  const old=read();let v:Ledger={...old,terms:{...old.terms},books:{...old.books},positions:{...old.positions},receipts:{...old.receipts},withdrawals:{...old.withdrawals}};
  const now=new Date().toISOString(),cmd=v.command;
  if(cmd){
   try{
    if(!kinds.includes(cmd.kind)||!cmd.id)throw Error("结算指令无效");
    if(cmd.type==="terms"){
     if(!Number.isSafeInteger(cmd.days)||cmd.days<0||cmd.days>365||!cmd.note.trim())throw Error("请确认演示协议及售后期限");
     v.terms[cmd.kind]={days:cmd.days,note:cmd.note.trim(),at:now};
    }else if(cmd.type!=="close"&&cmd.type!=="confirm_receipt"&&cmd.type!=="reject_withdrawal")throw Error("未知结算指令");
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
   if(cmd?.kind===kind&&cmd.type==="reject_withdrawal"&&!v.error){
    try{
     const rows=v.withdrawals?.[kind]??[],request=rows.find(w=>w.id===cmd.withdrawalId&&w.status==="pending");
     if(!request||typeof cmd.reason!=="string"||!cmd.reason.trim()||cmd.reason.length>500)throw Error("提现申请或驳回原因无效");
     v.withdrawals={...v.withdrawals,[kind]:rows.map(w=>w.id===request.id?{...w,status:"rejected",resolvedAt:now,reason:cmd.reason.trim()}:w)};
    }catch(e){v.error=e instanceof Error?e.message:"提现驳回失败"}
   }
   if(cmd?.kind===kind&&cmd.type==="confirm_receipt"&&!v.error){
    try{
     const statement=v.books[kind].statements.find(s=>s.id===cmd.statementId),receipts=v.receipts?.[kind]??[];
     if(!statement||statement.payableCents<=0||receipts.some(r=>r.statementId===statement.id))throw Error("账单不存在、无需打款或已经模拟到账");
     const requests=v.withdrawals?.[kind]??[],request=requests.find(w=>w.statementId===statement.id&&w.status==="pending");
     if(!request)throw Error("尚无有效提现申请");
     const account=verifiedDemoPayoutAccount(scope,kind);
     if(!account||account.id!==request.accountId||account.label!==request.accountLabel)throw Error("收款账户已变化，请驳回后重新申请");
     const blocked=withdrawalBlock(v.books[kind],statement,src);if(blocked)throw Error(blocked);
     v.receipts={...v.receipts,[kind]:[...receipts,{statementId:statement.id,reference:"PAYOUT-DEMO-"+statement.id,amountCents:statement.payableCents,at:now}]};
     v.withdrawals={...v.withdrawals,[kind]:requests.map(w=>w.id===request.id?{...w,status:"paid",resolvedAt:now}:w)};
    }catch(e){v.error=e instanceof Error?e.message:"模拟到账失败"}
   }
   const pending=pendingSettlement(v.books[kind],src,now);
   v.positions[kind]=src.map(s=>{
    const bookedCents=bookedFor(v.books[kind],s.order.id),position=aftercareSettlementCandidate(s.order,s.cases,now,bookedCents);
    const reason=s.cases.some(c=>!["completed","rejected"].includes(c.status))?"售后处理中":s.order.fulfillment!=="completed"?(kind==="ecology"&&orderAmounts(s.order).customerCents===0&&orderAmounts(s.order).supplierCents>0?"全额退款，服务成本待核准":"等待履约完成"):!s.order.eligibleAt?"未确认售后期限或完成时间":Date.parse(s.order.eligibleAt)>Date.parse(now)?"售后保障期内":"已满足结算条件";
    return {orderId:s.order.id,eligibleAt:s.order.eligibleAt,availableCents:pending.find(p=>p.orderId===s.order.id)?.amountCents??0,bookedCents,heldCents:position.heldCents,netCents:orderAmounts(s.order).supplierCents,originalCents:s.order.price.supplierCents,reason};
   });
   }catch(e){v.books[kind]=old.books[kind];v.positions[kind]=old.positions[kind];v.receipts={...v.receipts,[kind]:old.receipts?.[kind]};v.withdrawals={...v.withdrawals,[kind]:old.withdrawals?.[kind]};v.error="来源核验失败："+(e instanceof Error?e.message:"未知错误");}
  }
  try{v.executorLedger=reconcileExecutorLedger(scope,old.executorLedger,v.terms.preferred,now)}
  catch(e){v.executorLedger={books:old.executorLedger?.books??[],positions:old.executorLedger?.positions??[],payout:old.executorLedger?.payout,payoutError:old.executorLedger?.payoutError,error:e instanceof Error?e.message:"履约方结算来源待核实"}}
  v.command=undefined;
  if(localStorage.getItem(settlementKey)!==JSON.stringify(v)){localStorage.setItem(settlementKey,JSON.stringify(v));window.dispatchEvent(new Event(event))}
 });
}
export function useDemoSettlement(scope:Scope){
 const [,refresh]=useState(0);
 useEffect(()=>{const update=()=>refresh(x=>x+1);window.addEventListener(event,update);window.addEventListener(DEMO_PURCHASES_EVENT,update);window.addEventListener("storage",update);return()=>{window.removeEventListener(event,update);window.removeEventListener(DEMO_PURCHASES_EVENT,update);window.removeEventListener("storage",update)}},[scope.organizationId,scope.memberId]);
 return readDemoSettlement(scope);
}
export function useSettlementReconcile(scope:Scope,enabled:boolean){
 useEffect(()=>{
  if(!enabled||!allowed(scope))return;
  const run=()=>{void reconcile(scope).catch(()=>{/* invalid or unavailable ledger stays unchanged */})};
  const onStorage=(e:StorageEvent)=>{if(!e.key||e.key===settlementKey||e.key===aftercareKey||e.key===skuOperationKey||e.key===demoPurchaseKey(scope.organizationId)||e.key.startsWith("shuomi:demo-orders:")||e.key.startsWith("shuomi:eco-demo-requests-v2:"))run()};
  const events=[DEMO_PURCHASES_EVENT,"shuomi:demo-apparel-inventory-changed",aftercareChanged,ecologyRequestChanged,"shuomi:demo-orders-updated","focus"];
  events.forEach(e=>window.addEventListener(e,run));window.addEventListener("storage",onStorage);
  const timer=window.setInterval(run,2000);run();
  return()=>{events.forEach(e=>window.removeEventListener(e,run));window.removeEventListener("storage",onStorage);window.clearInterval(timer)};
 },[scope.organizationId,scope.memberId,enabled]);
}
