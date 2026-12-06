import {aftercareSettlementCandidate,type AftercareCase} from "./provider-aftercare";
import {type CommerceOrder,type ProviderKind} from "./provider-commerce";
export type SettlementLine=Readonly<{id:string;orderId:string;amountCents:number;kind:"settlement"|"refund_adjustment"|"dispatch_fee";refundIds:readonly string[];at:string}>;
export type SettlementStatement=Readonly<{id:string;cutoff:string;at:string;lineIds:readonly string[];positiveCents:number;adjustmentCents:number;carryInCents:number;payableCents:number;carryOutCents:number}>;
export type SettlementBook=Readonly<{providerId:string;kind:ProviderKind;currency:string;lines:readonly SettlementLine[];statements:readonly SettlementStatement[]}>;
export type SettlementSource={order:CommerceOrder;cases:readonly AftercareCase[]};
const sum=(ns:readonly number[])=>ns.reduce((a,b)=>{const n=a+b;if(!Number.isSafeInteger(n))throw Error("结算金额超出安全范围");return n},0);
export function emptySettlementBook(providerId:string,kind:ProviderKind,currency:string):SettlementBook{return {providerId,kind,currency,lines:[],statements:[]}}
function validSource(book:SettlementBook,source:SettlementSource){const p=source.order.price;return source.order.paid&&p.providerId===book.providerId&&p.kind===book.kind&&p.currency===book.currency}
export function bookedFor(book:SettlementBook,orderId:string){return sum(book.lines.filter(x=>x.orderId===orderId).map(x=>x.amountCents))}
export function appendRefundAdjustments(book:SettlementBook,sources:readonly SettlementSource[],now:string):SettlementBook{
 const lines=[...book.lines];
 for(const source of sources){
  if(!validSource(book,source))continue;
  const o=source.order,prior=bookedFor({...book,lines},o.id);
  const candidate=aftercareSettlementCandidate(o,source.cases,now,prior).entry;
  if(!candidate||candidate.amountCents>=0)continue;
  const refundIds=o.refunds.map(r=>r.id);
  if(!refundIds.length)throw Error("负向调整缺少已确认退款");
  const id="ADJ:"+o.id+":"+refundIds.slice().sort().join(",");
  if(lines.some(x=>x.id===id))throw Error("调整流水金额异常，请核对历史账");
  lines.push({id,orderId:o.id,amountCents:candidate.amountCents,kind:"refund_adjustment",refundIds,at:now});
 }
 return lines.length===book.lines.length?book:{...book,lines};
}
/** Charge only shipped dispatch lines; stable IDs make reconciliation idempotent. */
export function appendDispatchFees(book:SettlementBook,fees:readonly {id:string;amountCents:number;at:string}[]):SettlementBook{
 if(book.kind!=="preferred")return book;
 const lines=[...book.lines];
 for(const f of fees){
  if(!f.id||!Number.isSafeInteger(f.amountCents)||f.amountCents<0||!Number.isFinite(Date.parse(f.at)))throw Error("代发费用凭证异常");
  if(!f.amountCents)continue;
  const id="DISPATCH-FEE:"+f.id,prior=lines.find(l=>l.id===id);
  if(prior){if(prior.kind!=="dispatch_fee"||prior.amountCents!==-f.amountCents||prior.orderId!==f.id||prior.at!==f.at)throw Error("已入账代发费用不可覆盖");continue}
  lines.push({id,orderId:f.id,amountCents:-f.amountCents,kind:"dispatch_fee",refundIds:[],at:f.at});
 }
 return lines.length===book.lines.length?book:{...book,lines};
}
export function pendingSettlement(book:SettlementBook,sources:readonly SettlementSource[],cutoff:string){
 return sources.filter(s=>validSource(book,s)).flatMap(s=>{
  const entry=aftercareSettlementCandidate(s.order,s.cases,cutoff,bookedFor(book,s.order.id)).entry;
  return entry&&entry.amountCents>0?[{orderId:s.order.id,amountCents:entry.amountCents}]:[];
 });
}
export function closeSettlement(book:SettlementBook,sources:readonly SettlementSource[],input:{id:string;cutoff:string;now:string}):SettlementBook{
 if(!input.id||!Number.isFinite(Date.parse(input.cutoff))||!Number.isFinite(Date.parse(input.now))||Date.parse(input.cutoff)>Date.parse(input.now))throw Error("结算截止时间无效");
 if(book.statements.some(s=>s.id===input.id))return book;
 const next=appendRefundAdjustments(book,sources,input.now);
 const last=next.statements[next.statements.length-1];
 if(last&&Date.parse(input.cutoff)<Date.parse(last.cutoff))throw Error("结算截止日不能早于前期");
 const pending=pendingSettlement(next,sources,input.cutoff);
 const used=new Set(next.statements.flatMap(s=>s.lineIds));
 const adjustments=next.lines.filter(x=>(x.kind==="refund_adjustment"||x.kind==="dispatch_fee"&&Date.parse(x.at)<=Date.parse(input.cutoff))&&!used.has(x.id));
 if(!pending.length&&!adjustments.length)throw Error("没有新增可结算记录");
 const added:SettlementLine[]=pending.map(p=>({id:"SET:"+input.id+":"+p.orderId,orderId:p.orderId,amountCents:p.amountCents,kind:"settlement",refundIds:[],at:input.now}));
 const positiveCents=sum(added.map(x=>x.amountCents)),adjustmentCents=sum(adjustments.map(x=>x.amountCents)),carryInCents=last?.carryOutCents??0;
 const net=sum([positiveCents,adjustmentCents,-carryInCents]);
 const statement:SettlementStatement={id:input.id,cutoff:input.cutoff,at:input.now,lineIds:[...added,...adjustments].map(x=>x.id),positiveCents,adjustmentCents,carryInCents,payableCents:Math.max(0,net),carryOutCents:Math.max(0,-net)};
 return {...next,lines:[...next.lines,...added],statements:[...next.statements,statement]};
}
