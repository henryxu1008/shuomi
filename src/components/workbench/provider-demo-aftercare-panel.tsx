"use client";
import {useState} from "react";
import {aftercareLabel,caseOpen,changeDemoAftercare,readAftercareOrder,refundableCents,sameSource,useDemoAftercare,type SourceRef} from "./provider-demo-aftercare";
import styles from "./showcase-ecology-services.module.css";
import css from "./showcase-my-supply.module.css";
export function DemoAftercarePanel({organizationId,memberId,source,actor,caseId}:{organizationId:string;memberId:string;source:SourceRef;actor:"buyer"|"supplier";caseId?:string}){
 const scope={organizationId,memberId};
 const rows=useDemoAftercare(scope).filter(c=>sameSource(c.source,source));
 const order=readAftercareOrder(scope,source);
 const current=caseId?rows.find(c=>c.id===caseId):rows.find(caseOpen)??rows[rows.length-1];
 const [kind,setKind]=useState<"refund"|"return_refund">("refund");
 const [amount,setAmount]=useState(""),[reason,setReason]=useState(""),[note,setNote]=useState(""),[tracking,setTracking]=useState("");
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[expanded,setExpanded]=useState(false);
 if(!order)return null;
 const act=async(action:Parameters<typeof changeDemoAftercare>[2])=>{
  if(busy)return;setBusy(true);setError("");
  try{await changeDemoAftercare(scope,source,action);setExpanded(false);setAmount("");setReason("");setNote("");setTracking("")}catch(e){setError(e instanceof Error?e.message:"售后操作失败")}finally{setBusy(false)}
 };
 return <section className={css.aftercarePanel} aria-label={actor==="buyer"?"订单售后":"供货售后处理"}>
  <h3>售后记录</h3>
  {(caseId?current?[current]:[]:rows).map(c=><div key={c.id} className={styles.requestIntro}><strong>{aftercareLabel[c.status]} · {c.kind==="refund"?"仅退款":"退货退款"}</strong><p>售后编号：{c.id}</p><p>原交易：{c.orderId} · 申请退款：¥{(c.requestedCents/100).toFixed(2)}</p><p>原因：{c.reason}</p>{c.supplierNote&&<p>供货商意见：{c.supplierNote}</p>}{c.tracking&&<p>退货运单：{c.tracking}</p>}{c.adminNote&&<p>平台审核：{c.adminNote}</p>}{actor==="buyer"&&c.approvedCents!==undefined&&<p>核准退款：¥{(c.approvedCents/100).toFixed(2)}</p>}{actor==="supplier"&&c.supplierCents!==undefined&&<p>{c.status==="completed"?"已扣减供货款":"拟扣减供货款"}：¥{(c.supplierCents/100).toFixed(2)}</p>}{c.status==="completed"&&<p>模拟退款凭证：{c.paymentReference}</p>}</div>)}
  {!rows.length&&<p>暂无售后申请</p>}
  {error&&<p role="alert">{error}</p>}
  {actor==="buyer"&&!rows.some(caseOpen)&&refundableCents(order)>0&&<button type="button" onClick={()=>setExpanded(v=>!v)}>{expanded?"取消申请":"申请售后"}</button>}
  {actor==="buyer"&&expanded&&!rows.some(caseOpen)&&<form onSubmit={e=>{e.preventDefault();if(!/^\d+(?:\.\d{1,2})?$/.test(amount.trim())){setError("请输入有效退款金额");return}void act({type:"request",kind,reason,requestedCents:Math.round(Number(amount)*100)})}}>
   <label>售后类型<select value={kind} onChange={e=>setKind(e.target.value==="return_refund"?"return_refund":"refund")}><option value="refund">仅退款</option>{source.kind==="preferred"&&order.fulfillment==="completed"&&<option value="return_refund">退货退款</option>}</select></label>
   <label>申请退款金额（元）<input required inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)}/></label><p>商品 / 服务剩余可退金额：¥{(refundableCents(order)/100).toFixed(2)}。运费及赔偿另行核算。</p>
   <label>售后原因<textarea required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
   <button type="submit" className={styles.primary} disabled={busy}>提交售后申请</button>
  </form>}
  {actor==="buyer"&&current?.status==="return_pending"&&<form onSubmit={e=>{e.preventDefault();void act({type:"tracking",id:current.id,tracking})}}><label>退货运单号<input required maxLength={100} value={tracking} onChange={e=>setTracking(e.target.value)}/></label><button type="submit" className={styles.primary} disabled={busy}>提交退货物流</button></form>}
  {actor==="supplier"&&current&&(current.status==="supplier_pending"||current.status==="receipt_pending")&&<div className={css.aftercareActions}><label>处理说明<textarea required maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label><div><button type="button" className={styles.primary} disabled={busy||!note.trim()} onClick={()=>void act(current.status==="supplier_pending"?{type:"respond",id:current.id,agree:true,note}:{type:"receipt",id:current.id,received:true,note})}>{current.status==="supplier_pending"?"同意售后":"确认收货"}</button><button type="button" disabled={busy||!note.trim()} onClick={()=>void act(current.status==="supplier_pending"?{type:"respond",id:current.id,agree:false,note}:{type:"receipt",id:current.id,received:false,note})}>提交异议至平台</button></div></div>}
  <small>当前为本地演示售后，不执行真实退款。</small>
 </section>
}
