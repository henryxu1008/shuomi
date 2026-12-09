/** Simulated external recipient payouts. A masked demo label is not bank
 * verification. Never credits the enterprise wallet or contacts a payment rail.
 */
import {executorPositions,validateExecutorBook,type ExecutorBook,type ExecutorSource} from "./provider-executor-settlement";
export type DemoExecutorAccount=Readonly<{recipientId:string;id:string;label:string;at:string}>;
export type DemoExecutorWithdrawal=Readonly<{id:string;recipientId:string;statementId:string;amountCents:number;account:DemoExecutorAccount;at:string;status:"pending"|"paid"|"rejected";resolvedAt?:string;reason?:string;reference?:string}>;
export type ExecutorPayoutState=Readonly<{accounts:readonly DemoExecutorAccount[];withdrawals:readonly DemoExecutorWithdrawal[]}>;
export type ExecutorPayoutCommand=
 |{type:"configure_account";id:string;recipientId:string;label:string}
 |{type:"withdraw";id:string;recipientId:string;statementId:string;accountId:string}
 |{type:"confirm_receipt";id:string;recipientId:string;withdrawalId:string}
 |{type:"reject_withdrawal";id:string;recipientId:string;withdrawalId:string;reason:string};
const nonempty=(s:string)=>typeof s==="string"&&!!s.trim()&&s.length<=300;
const date=(s:string)=>Number.isFinite(Date.parse(s))&&/(?:Z|[+-]\d{2}:\d{2})$/.test(s);
function accountValid(a:DemoExecutorAccount){return !!a&&nonempty(a.recipientId)&&nonempty(a.id)&&typeof a.label==="string"&&/^[\u4e00-\u9fa5A-Za-z0-9 *·_-]{3,60}$/.test(a.label)&&a.label.includes("*")&&!/\d{5,}/.test(a.label)&&date(a.at)}
export const emptyExecutorPayout=():ExecutorPayoutState=>({accounts:[],withdrawals:[]});
export function validateExecutorPayout(p:ExecutorPayoutState,books:readonly ExecutorBook[]){
 if(!p||!Array.isArray(p.accounts)||!Array.isArray(p.withdrawals)||new Set(p.accounts.map((a:DemoExecutorAccount)=>a.recipientId)).size!==p.accounts.length||new Set(p.accounts.map((a:DemoExecutorAccount)=>a.id)).size!==p.accounts.length||new Set(p.withdrawals.map((w:DemoExecutorWithdrawal)=>w.id)).size!==p.withdrawals.length)throw Error("履约提现账本异常");
 books.forEach(validateExecutorBook);
 for(const a of p.accounts as readonly DemoExecutorAccount[]){if(!accountValid(a)||!books.some(b=>b.recipientId===a.recipientId))throw Error("履约收款账户异常")}
 const active=new Set<string>();
 for(const w of p.withdrawals as readonly DemoExecutorWithdrawal[]){
  if(!w)throw Error("履约提现凭证异常");
  const s=books.find(b=>b.recipientId===w.recipientId)?.statements.find(s=>s.id===w.statementId),key=JSON.stringify([w.recipientId,w.statementId]);
  if(!w||!nonempty(w.id)||!s||s.payableCents<=0||w.amountCents!==s.payableCents||!accountValid(w.account)||w.account.recipientId!==w.recipientId||!date(w.at)||Date.parse(w.at)<Date.parse(s.at)||Date.parse(w.account.at)>Date.parse(w.at)||!["pending","paid","rejected"].includes(w.status)||w.status==="pending"&&(w.resolvedAt!==undefined||w.reference!==undefined)||w.status!=="pending"&&(!w.resolvedAt||!date(w.resolvedAt)||Date.parse(w.resolvedAt)<Date.parse(w.at))||w.status==="paid"&&w.reference!=="EX-PAYOUT-DEMO-"+w.id||w.status==="rejected"&&(!nonempty(w.reason!)||w.reference!==undefined))throw Error("履约提现凭证异常");
  if(w.status!=="rejected"){if(active.has(key))throw Error("重复履约提现");active.add(key)}
 }
 return p;
}
function assertPayable(b:ExecutorBook,sources:readonly ExecutorSource[],statementId:string,now:string){
 const s=b.statements.find(x=>x.id===statementId);
 if(!s||s.payableCents<=0)throw Error("履约账单不可提现");
 const positions=executorPositions(b,sources,now),used=new Set(b.statements.flatMap(x=>x.lineIds));
 const pendingAdjustment=b.lines.some(l=>l.kind==="refund_adjustment"&&!used.has(l.id))||positions.some(p=>p.availableCents<0);
 if(pendingAdjustment||(b.statements.at(-1)?.carryOutCents??0)>0)throw Error("该履约主体仍有退款待抵扣");
 const keys=new Set(b.lines.filter(l=>s.lineIds.includes(l.id)&&l.kind==="settlement").map(l=>l.sourceKey));
 if(!keys.size||sources.some(o=>keys.has(JSON.stringify([o.storeId,o.orderId,o.purchaseId]))&&(o.openDispute||!o.completed||!o.eligibleAt||Date.parse(o.eligibleAt)>Date.parse(now))))throw Error("原订单售后或履约条件变化，暂不能提现");
 return s;
}
export function applyExecutorPayout(p:ExecutorPayoutState,books:readonly ExecutorBook[],sources:readonly ExecutorSource[],cmd:ExecutorPayoutCommand,now:string):ExecutorPayoutState{
 validateExecutorPayout(p,books);
 if(!date(now)||!nonempty(cmd.id)||!nonempty(cmd.recipientId))throw Error("履约提现指令异常");
 const b=books.find(b=>b.recipientId===cmd.recipientId);
 if(!b)throw Error("履约收款主体不存在");
 const scoped=sources.filter(s=>s.snapshot.executorId===cmd.recipientId);
 const account=p.accounts.find(a=>a.recipientId===cmd.recipientId);
 let next:ExecutorPayoutState;
 if(cmd.type==="configure_account"){
  if(p.withdrawals.some(w=>w.recipientId===cmd.recipientId&&w.status==="pending"))throw Error("存在待处理提现，请先处理再更换账户");
  const a={recipientId:cmd.recipientId,id:cmd.id,label:cmd.label.trim(),at:now};
  if(!accountValid(a)||p.accounts.some(x=>x.id===a.id)||p.withdrawals.some(w=>w.account.id===a.id))throw Error("请使用唯一的脱敏演示账户标签");
  next={...p,accounts:[...p.accounts.filter(x=>x.recipientId!==cmd.recipientId),a]};
 }else if(cmd.type==="withdraw"){
  const s=assertPayable(b,scoped,cmd.statementId,now);
  if(!account||account.id!==cmd.accountId||p.withdrawals.some(w=>w.id===cmd.id||w.recipientId===cmd.recipientId&&w.statementId===cmd.statementId&&w.status!=="rejected"))throw Error("收款账户变化或账单已申请提现");
  next={...p,withdrawals:[...p.withdrawals,{id:cmd.id,recipientId:cmd.recipientId,statementId:s.id,amountCents:s.payableCents,account:{...account},at:now,status:"pending"}]};
 }else{
  const w=p.withdrawals.find(w=>w.id===cmd.withdrawalId&&w.recipientId===cmd.recipientId&&w.status==="pending");
  if(!w)throw Error("提现申请不存在或已处理");
  if(cmd.type==="confirm_receipt"){
   if(!account||account.id!==w.account.id||account.label!==w.account.label)throw Error("原收款账户已变化");
   assertPayable(b,scoped,w.statementId,now);
   next={...p,withdrawals:p.withdrawals.map(x=>x.id===w.id?{...x,status:"paid",resolvedAt:now,reference:"EX-PAYOUT-DEMO-"+w.id}:x)};
  }else if(cmd.type==="reject_withdrawal"&&nonempty(cmd.reason.trim())){
   next={...p,withdrawals:p.withdrawals.map(x=>x.id===w.id?{...x,status:"rejected",resolvedAt:now,reason:cmd.reason.trim()}:x)};
  }else throw Error("未知提现指令或缺少驳回原因");
 }
 return validateExecutorPayout(next,books);
}
