/** Fulfillment liabilities only. Merchandise stays in the existing preferred book.
 * Each recipient has its own immutable statements and carry-forward. Never
 * credits a wallet, marks a payout or authorizes a withdrawal.
 */
import {fulfillmentAllocation,type AllocationRefund,type ExecutionEvidence} from "./provider-fulfillment-settlement";
import type {ApprovedPurchaseSnapshot} from "./provider-purchase-agreement";
export type ExecutorSource=Readonly<{orderId:string;storeId:string;purchaseId:string;snapshot:ApprovedPurchaseSnapshot;paid:boolean;completed:boolean;shippedAt:string|null;completedAt:string|null;eligibleAt:string|null;openDispute:boolean;evidence:readonly ExecutionEvidence[];refunds:readonly AllocationRefund[]}>;
export type ExecutorLine=Readonly<{id:string;sourceKey:string;contractKey:string;amountCents:number;kind:"settlement"|"refund_adjustment";at:string;refundIds:readonly string[]}>;
export type ExecutorStatement=Readonly<{id:string;cutoff:string;at:string;lineIds:readonly string[];positiveCents:number;adjustmentCents:number;carryInCents:number;payableCents:number;carryOutCents:number}>;
export type ExecutorBook=Readonly<{schema:1;organizationId:string;recipientId:string;currency:"CNY";lines:readonly ExecutorLine[];statements:readonly ExecutorStatement[]}>;
export type ExecutorPosition=Readonly<{sourceKey:string;purchaseId:string;storeId:string;warehouseId:string;recipientId:string;originalCents:number;netCents:number;bookedCents:number;availableCents:number;heldCents:number}>;
const validId=(s:string)=>typeof s==="string"&&!!s.trim()&&s.length<=500;
const stamp=(s:string)=>{const n=Date.parse(s);if(!Number.isFinite(n)||!/(?:Z|[+-]\d{2}:\d{2})$/.test(s))throw Error("履约结算时间异常");return n};
const sum=(ns:readonly number[])=>ns.reduce((a,b)=>{const n=a+b;if(!Number.isSafeInteger(b)||!Number.isSafeInteger(n))throw Error("履约结算金额异常");return n},0);
const sourceKey=(s:ExecutorSource)=>JSON.stringify([s.storeId,s.orderId,s.purchaseId]);
const contractKey=(s:ExecutorSource)=>{const p=s.snapshot;return JSON.stringify([p.agreementId,p.agreementVersion,p.price.providerId,p.supplierId,p.productId,p.skuId,p.warehouseId,p.warehouseKind,p.executorId,p.mode,p.price.quantity,p.price.supplierCents,p.price.customerCents,p.freightCents,p.totalCents,p.fulfillment.lines.map(l=>[l.key,l.basis,l.units,l.saleUnitCents,l.settlementUnitCents,l.saleCents,l.settlementCents])])};
export function emptyExecutorBook(organizationId:string,recipientId:string):ExecutorBook{
 if(!validId(organizationId)||!validId(recipientId)||recipientId==="platform")throw Error("履约收款主体异常");
 return {schema:1,organizationId,recipientId,currency:"CNY",lines:[],statements:[]};
}
export function validateExecutorBook(b:ExecutorBook){
 if(b?.schema!==1||!validId(b.organizationId)||!validId(b.recipientId)||b.recipientId==="platform"||b.currency!=="CNY"||!Array.isArray(b.lines)||!Array.isArray(b.statements))throw Error("履约账本异常");
 const ids=new Set<string>(),used=new Set<string>(),statementIds=new Set<string>();let carry=0,last=-Infinity;
 for(const l of b.lines as readonly ExecutorLine[]){
  if(!l||!validId(l.id)||ids.has(l.id)||typeof l.sourceKey!=="string"||typeof l.contractKey!=="string"||!l.contractKey||l.contractKey.length>20000||!Array.isArray(l.refundIds)||new Set(l.refundIds).size!==l.refundIds.length||l.refundIds.some((x:string)=>!validId(x))||!Number.isSafeInteger(l.amountCents)||!(l.kind==="settlement"&&l.amountCents>0&&l.refundIds.length===0||l.kind==="refund_adjustment"&&l.amountCents<0&&l.refundIds.length>0))throw Error("履约结算流水异常");
  const parts=JSON.parse(l.sourceKey);if(!Array.isArray(parts)||parts.length!==3||!parts.every(validId))throw Error("履约结算来源异常");stamp(l.at);ids.add(l.id);
 }
 for(const s of b.statements as readonly ExecutorStatement[]){
  if(!s||!validId(s.id)||statementIds.has(s.id)||!Array.isArray(s.lineIds)||!s.lineIds.length||stamp(s.cutoff)<last||stamp(s.cutoff)>stamp(s.at))throw Error("履约账单异常");
  const lines:ExecutorLine[]=s.lineIds.map((id:string)=>{if(used.has(id))throw Error("履约流水重复结算");const l=b.lines.find(x=>x.id===id);if(!l||stamp(l.at)>stamp(s.at))throw Error("履约账单缺少原始流水");used.add(id);return l});
  const pos=sum(lines.filter(l=>l.kind==="settlement").map(l=>l.amountCents)),adj=sum(lines.filter(l=>l.kind==="refund_adjustment").map(l=>l.amountCents)),net=sum([pos,adj,-carry]);
  if(s.positiveCents!==pos||s.adjustmentCents!==adj||s.carryInCents!==carry||s.payableCents!==Math.max(0,net)||s.carryOutCents!==Math.max(0,-net))throw Error("履约账单金额不一致");
  carry=s.carryOutCents;last=stamp(s.cutoff);statementIds.add(s.id);
 }
 if(b.lines.some(l=>l.kind==="settlement"&&!used.has(l.id)))throw Error("正向履约流水缺少账单");
 return b;
}
function checkSources(b:ExecutorBook,sources:readonly ExecutorSource[]){
 validateExecutorBook(b);const keys=new Set<string>();
 for(const s of sources){
  if(!s||![s.orderId,s.storeId,s.purchaseId].every(validId)||keys.has(sourceKey(s))||s.snapshot.price.providerId!==b.organizationId||s.snapshot.executorId!==b.recipientId||s.snapshot.mode!=="delegated"||s.paid!==true)throw Error("履约收款主体或原始订单不一致");
  keys.add(sourceKey(s));
 }
 for(const l of b.lines){const s=sources.find(x=>sourceKey(x)===l.sourceKey);if(!s)throw Error("历史履约结算来源缺失");if(l.contractKey!==contractKey(s))throw Error("历史履约成交快照不可修改");}
}
function position(b:ExecutorBook,s:ExecutorSource,now:string):ExecutorPosition{
 const key=sourceKey(s),booked=sum(b.lines.filter(l=>l.sourceKey===key).map(l=>l.amountCents));
 const result=fulfillmentAllocation(s.snapshot,{...s,booked:{supplierCents:0,executorCents:booked},now});
 const p=result.executor;
 return {sourceKey:key,purchaseId:s.purchaseId,storeId:s.storeId,warehouseId:s.snapshot.warehouseId,recipientId:b.recipientId,originalCents:s.snapshot.fulfillment.serviceSettlementCents,netCents:p.netCents,bookedCents:booked,availableCents:p.availableCents,heldCents:p.heldCents};
}
export function executorPositions(b:ExecutorBook,sources:readonly ExecutorSource[],now:string){
 stamp(now);checkSources(b,sources);return sources.map(s=>position(b,s,now));
}
export function appendExecutorAdjustments(b:ExecutorBook,sources:readonly ExecutorSource[],now:string):ExecutorBook{
 const positions=executorPositions(b,sources,now),lines=[...b.lines];
 for(const p of positions){
  if(p.availableCents>=0)continue;
  const s=sources.find(x=>sourceKey(x)===p.sourceKey)!;
  const refundIds=s.refunds.filter(r=>Object.values(r.services).some(v=>v&&v.executorCents>0)).map(r=>r.id).sort();
  if(!refundIds.length)throw Error("负向履约调整缺少确认退款凭证");
  const id="EX-ADJ:"+JSON.stringify([p.sourceKey,refundIds]);
  if(lines.some(l=>l.id===id))throw Error("履约退款调整金额不一致");
  lines.push({id,sourceKey:p.sourceKey,contractKey:contractKey(s),amountCents:p.availableCents,kind:"refund_adjustment",at:now,refundIds});
 }
 return validateExecutorBook({...b,lines});
}
export function closeExecutorSettlement(b:ExecutorBook,sources:readonly ExecutorSource[],input:{id:string;cutoff:string;now:string}):ExecutorBook{
 const now=stamp(input.now),cutoff=stamp(input.cutoff);
 if(!validId(input.id)||cutoff>now)throw Error("履约结算截止日无效");
 checkSources(b,sources);const existing=b.statements.find(s=>s.id===input.id);
 if(existing){if(existing.cutoff!==input.cutoff)throw Error("重复结算指令不一致");return b}
 const next=appendExecutorAdjustments(b,sources,input.now),last=next.statements.at(-1);
 if(last&&cutoff<stamp(last.cutoff))throw Error("截止日不能早于上期");
 const eligible=executorPositions(next,sources,input.now).filter(p=>p.availableCents>0&&sources.some(s=>sourceKey(s)===p.sourceKey&&s.eligibleAt!==null&&stamp(s.eligibleAt)<=cutoff&&s.evidence.every(e=>e.state!=="completed"||stamp(e.at)<=cutoff)&&s.refunds.every(r=>stamp(r.confirmedAt)<=cutoff)));
 const used=new Set(next.statements.flatMap(s=>s.lineIds)),adj=next.lines.filter(l=>l.kind==="refund_adjustment"&&!used.has(l.id));
 const added:ExecutorLine[]=eligible.map(p=>({id:"EX-SET:"+JSON.stringify([input.id,p.sourceKey]),sourceKey:p.sourceKey,contractKey:contractKey(sources.find(s=>sourceKey(s)===p.sourceKey)!),amountCents:p.availableCents,kind:"settlement",at:input.now,refundIds:[]}));
 if(!added.length&&!adj.length)throw Error("暂无新增履约结算记录");
 const positiveCents=sum(added.map(l=>l.amountCents)),adjustmentCents=sum(adj.map(l=>l.amountCents)),carryInCents=last?.carryOutCents??0,net=sum([positiveCents,adjustmentCents,-carryInCents]);
 const statement:ExecutorStatement={id:input.id,cutoff:input.cutoff,at:input.now,lineIds:[...added,...adj].map(l=>l.id),positiveCents,adjustmentCents,carryInCents,payableCents:Math.max(0,net),carryOutCents:Math.max(0,-net)};
 return validateExecutorBook({...next,lines:[...next.lines,...added],statements:[...next.statements,statement]});
}
