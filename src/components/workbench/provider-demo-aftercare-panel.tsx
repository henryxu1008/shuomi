"use client";
import {useEffect,useState} from "react";
import {remainingReturnQuantity,returnQuantityCap} from "@/lib/workbench/provider-aftercare";
import {deliveryFeeKeys,deliveryTotal,refundableDeliveryFees,totalRefundableCustomerCents,type DeliveryFeeKey} from "@/lib/workbench/provider-commerce";
const feeLabels:Record<DeliveryFeeKey,string>={inspection:"质检费",packing:"打包费",labeling:"贴标费",freight:"国际运费"};
import {aftercareLabel,caseOpen,changeDemoAftercare,readAftercareOrder,refundableCents,sameSource,useDemoAftercare,defaultDemoReturnAddress,isDemoEvidence,type SourceRef} from "./provider-demo-aftercare";
import styles from "./showcase-ecology-services.module.css";
import css from "./showcase-my-supply.module.css";
export function DemoAftercarePanel({organizationId,memberId,source,actor,caseId,compact=false,openRequest=0,requestOnly=false,unshipped=false,onRequestClose,separateReturnInfo=false}:{organizationId:string;memberId:string;source:SourceRef;actor:"buyer"|"supplier";caseId?:string;compact?:boolean;openRequest?:number;requestOnly?:boolean;unshipped?:boolean;onRequestClose?:()=>void;separateReturnInfo?:boolean}){
 const scope={organizationId,memberId};
 const rows=useDemoAftercare(scope).filter(c=>sameSource(c.source,source));
 const order=readAftercareOrder(scope,source);
 const current=caseId?rows.find(c=>c.id===caseId):rows.find(caseOpen)??rows[rows.length-1];
 const [reasonCategory,setReasonCategory]=useState("");
 const [quantity,setQuantity]=useState("1"),[evidence,setEvidence]=useState<string|undefined>(),[encoding,setEncoding]=useState(false),[saveAddress,setSaveAddress]=useState(false);
 const [kind,setKind]=useState<"refund"|"return_refund">("refund");
 const [amount,setAmount]=useState(()=>requestOnly&&order?(refundableCents(order)/100).toFixed(2):""),[reason,setReason]=useState(""),[note,setNote]=useState(""),[tracking,setTracking]=useState("");
 const [carrier,setCarrier]=useState(""),[recipient,setRecipient]=useState(""),[phone,setPhone]=useState(""),[address,setAddress]=useState(""),[instructions,setInstructions]=useState("");
 useEffect(()=>{if(openRequest>0)setExpanded(true)},[openRequest]);
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[expanded,setExpanded]=useState(requestOnly);
 if(!order||compact&&!rows.length&&!expanded)return null;
 const systemCalculated=source.kind==="preferred",systemFees=refundableDeliveryFees(order);
 const remainingQuantity=remainingReturnQuantity(order,rows);
 let systemGoods=refundableCents(order);if(kind==="return_refund"){try{systemGoods=returnQuantityCap(order,Number(quantity),remainingQuantity)}catch{systemGoods=0}}
 const savedAddress=actor==="supplier"?defaultDemoReturnAddress(scope,source):undefined;
 const imageEvidence=async(file?:File)=>{
  if(!file)return;setError("");setEncoding(true);setEvidence(undefined);
  try{
   if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024)throw Error("请选择5MB以内的 JPG、PNG 或 WebP 图片");
   const bitmap=await createImageBitmap(file);
   try{
    const scale=Math.min(1,800/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const ctx=canvas.getContext("2d");if(!ctx)throw Error("无法读取凭证图片");ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    let value=canvas.toDataURL("image/jpeg",0.75);if(!isDemoEvidence(value))value=canvas.toDataURL("image/jpeg",0.4);
    if(!isDemoEvidence(value))throw Error("凭证图片压缩后仍过大");setEvidence(value);
   }finally{bitmap.close()}
  }catch(e){setError(e instanceof Error?e.message:"无法读取图片")}finally{setEncoding(false)}
 };
 const act=async(action:Parameters<typeof changeDemoAftercare>[2])=>{
  if(busy)return;setBusy(true);setError("");
  try{await changeDemoAftercare(scope,source,action);setExpanded(false);setQuantity("1");setEvidence(undefined);setSaveAddress(false);setAmount("");setReason("");setNote("");setTracking("");setCarrier("");setRecipient("");setPhone("");setAddress("");setInstructions("");if(action.type==="request"&&requestOnly)onRequestClose?.()}catch(e){setError(e instanceof Error?e.message:"售后操作失败")}finally{setBusy(false)}
 };
 return <section className={css.aftercarePanel+(requestOnly?" "+css.requestOnly:"")} aria-label={requestOnly?"退款申请表":actor==="buyer"?"订单售后":"供货售后处理"}>
  {!requestOnly&&<><h3>售后记录</h3>
  {(caseId?current?[current]:[]:rows).map(c=><div key={c.id} className={styles.requestIntro}><strong>{aftercareLabel[c.status]} · {c.kind==="refund"?"仅退款":"退货退款"}</strong><p>售后编号：{c.id}</p><p>原交易：{c.orderId} · 申请退款：¥{((c.requestedCents+deliveryTotal(c.requestedDelivery))/100).toFixed(2)}</p><p>原因：{c.reason}</p>{c.returnQuantity!==undefined&&<p>退货数量：{c.returnQuantity} 件</p>}{isDemoEvidence(c.evidence)&&<img src={c.evidence} alt="售后凭证" style={{maxWidth:180,maxHeight:180,objectFit:"contain"}}/>}{c.supplierNote&&<p>供货商意见：{c.supplierNote}</p>}{c.returnAddress&&(!separateReturnInfo||c.id!==current?.id)&&<div><strong>退货地址</strong><p>{c.returnAddress.recipient} · {c.returnAddress.phone}</p><p>{c.returnAddress.address}</p>{c.returnAddress.instructions&&<p>{c.returnAddress.instructions}</p>}</div>}{c.tracking&&(!separateReturnInfo||c.id!==current?.id)&&<div><p>退货物流商：{c.returnCarrier||"未记录"}</p><p>退货运单：{c.tracking}</p>{c.returnNote&&<p>退货说明：{c.returnNote}</p>}</div>}{c.requestedDelivery&&deliveryTotal(c.requestedDelivery)>0&&<p>申请配送费退款：¥{(deliveryTotal(c.requestedDelivery)/100).toFixed(2)}</p>}{c.approvedDelivery&&deliveryTotal(c.approvedDelivery)>0&&<p>核准配送费退款：¥{(deliveryTotal(c.approvedDelivery)/100).toFixed(2)}</p>}{c.adminNote&&<p>平台审核：{c.adminNote}</p>}{actor==="buyer"&&c.approvedCents!==undefined&&<p>核准退款：¥{((c.approvedCents+deliveryTotal(c.approvedDelivery))/100).toFixed(2)}</p>}{actor==="supplier"&&c.supplierCents!==undefined&&<p>{c.status==="completed"?"已扣减供货款":"拟扣减供货款"}：¥{(c.supplierCents/100).toFixed(2)}</p>}{c.status==="completed"&&<p>模拟退款凭证：{c.paymentReference}</p>}</div>)}
  {!rows.length&&<p>暂无售后申请</p>}</>}
  {error&&<p role="alert">{error}</p>}
  {actor==="buyer"&&!requestOnly&&!compact&&!rows.some(caseOpen)&&totalRefundableCustomerCents(order)>0&&<button type="button" onClick={()=>setExpanded(v=>!v)}>{expanded?"取消申请":"申请售后"}</button>}
  {actor==="buyer"&&expanded&&!rows.some(caseOpen)&&<form onSubmit={e=>{e.preventDefault();const valid=(v:string)=>/^\d+(?:\.\d{1,2})?$/.test(v.trim());if(!systemCalculated&&!valid(amount)){setError("请输入有效退款金额");return}const requestedDelivery=systemCalculated?systemFees:undefined;if(requestOnly&&!reasonCategory){setError("请选择退款原因");return}void act({type:"request",kind,reason:requestOnly?reasonCategory+(reason.trim()?"："+reason.trim():""):reason,requestedCents:systemCalculated?systemGoods:Math.round(Number(amount)*100),requestedDelivery,returnQuantity:kind==="return_refund"?Number(quantity):undefined,evidence})}}>
   {requestOnly&&<div className={css.refundTotal}><span>本次申请退款</span><strong>¥{(systemCalculated?(systemGoods+deliveryTotal(systemFees))/100:Number(amount)||0).toFixed(2)}</strong><small>最多可退 ¥{(totalRefundableCustomerCents(order)/100).toFixed(2)}，以实际责任审核为准</small></div>}
   <label>售后类型<select value={kind} onChange={e=>{const next=e.target.value==="return_refund"?"return_refund":"refund";setKind(next);if(next==="return_refund"){setQuantity("1");try{setAmount((returnQuantityCap(order,1,remainingQuantity)/100).toFixed(2))}catch{setAmount("")}}}}><option value="refund">仅退款</option>{source.kind==="preferred"&&order.fulfillment==="completed"&&remainingQuantity>0&&<option value="return_refund">退货退款</option>}</select></label>
   {kind==="return_refund"&&<label>退货数量（剩余 {remainingQuantity} 件）<input type="number" min="1" max={remainingQuantity} step="1" required value={quantity} onChange={e=>{setQuantity(e.target.value);try{setAmount((returnQuantityCap(order,Number(e.target.value),remainingQuantity)/100).toFixed(2))}catch{setAmount("")}}}/></label>}
   {systemCalculated?<section className={css.refundBreakdown} aria-label="退款费用明细"><h3>退款费用明细</h3><small>根据供货商履约记录自动计算，采购商无需选择或填写金额。</small><dl><div><dt>商品采购价</dt><dd>可退</dd><dd>¥{(systemGoods/100).toFixed(2)}</dd></div>{deliveryFeeKeys.map(k=>{const state=order.deliveryServiceState?.[k]??"unknown",remaining=systemFees[k],original=order.deliveryFees?.[k]??0;return <div key={k}><dt>{feeLabels[k]}</dt><dd>{state==="pending"?(remaining>0?"未发生，可退":"无剩余可退金额"):state==="completed"?"已发生，不退":"待核实，暂不退"}</dd><dd>¥{(remaining/100).toFixed(2)}{remaining!==original&&<small>原 ¥{(original/100).toFixed(2)}</small>}</dd></div>})}</dl><small>{unshipped?"已发生费用不可退；待核实费用由平台核实。":"已发货仅退商品采购价，配送服务费用不退。"}</small></section>:<><label>申请退款金额（元）<input aria-label="申请退款金额（元）" required inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)}/></label>{!requestOnly&&<p>服务剩余可退金额：¥{(refundableCents(order)/100).toFixed(2)}。</p>}</>}
   {requestOnly&&<label>退款原因<select aria-label="退款原因" required value={reasonCategory} onChange={e=>setReasonCategory(e.target.value)}><option value="">请选择退款原因</option>{["不想要了","信息填错","价格或时效原因","商品质量问题","商品与描述不符","其他"].map(v=><option key={v}>{v}</option>)}</select></label>}
   <label>{requestOnly?"原因说明（选填）":"售后原因"}<textarea aria-label="售后原因" required={!requestOnly} rows={2} maxLength={450} value={reason} onChange={e=>setReason(e.target.value)}/></label>
   {source.kind==="preferred"&&<><label>售后凭证（选填）<input type="file" accept="image/jpeg,image/png,image/webp" disabled={encoding} onChange={e=>void imageEvidence(e.target.files?.[0])}/></label>{evidence&&<div><img src={evidence} alt="待提交售后凭证" style={{maxWidth:120,maxHeight:120}}/><button type="button" onClick={()=>setEvidence(undefined)}>移除凭证</button></div>}<small>仅保存在本浏览器演示记录中，不上传外部服务器。</small></>}
   {requestOnly?<footer className={css.requestFooter}><button type="button" disabled={busy||encoding} onClick={onRequestClose}>取消</button><button type="submit" className={styles.primary} disabled={busy||encoding}>提交申请</button></footer>:<button type="submit" className={styles.primary} disabled={busy||encoding}>提交售后申请</button>}
  </form>}
  {actor==="buyer"&&!requestOnly&&current?.status==="return_pending"&&<form onSubmit={e=>{e.preventDefault();void act({type:"tracking",id:current.id,tracking,carrier,note})}}><label>退货物流商<input required maxLength={80} value={carrier} onChange={e=>setCarrier(e.target.value)} placeholder="例如 顺丰、DHL、UPS"/></label><label>退货运单号<input required maxLength={100} value={tracking} onChange={e=>setTracking(e.target.value)}/></label><label>退货说明（选填）<textarea maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label><button type="submit" className={styles.primary} disabled={busy||!tracking.trim()||!carrier.trim()}>提交退货物流</button></form>}
  {actor==="supplier"&&current&&(current.status==="supplier_pending"||current.status==="receipt_pending")&&<div className={css.aftercareActions}>{current.status==="supplier_pending"&&current.kind==="return_refund"&&<><h3>确认退货地址</h3>{savedAddress&&<button type="button" onClick={()=>{setRecipient(savedAddress.recipient);setPhone(savedAddress.phone);setAddress(savedAddress.address);setInstructions(savedAddress.instructions||"")}}>使用商品默认退货地址</button>}<label>收件人<input required maxLength={80} value={recipient} onChange={e=>setRecipient(e.target.value)}/></label><label>联系电话<input required maxLength={40} value={phone} onChange={e=>setPhone(e.target.value)}/></label><label>退货地址<textarea required maxLength={500} value={address} onChange={e=>setAddress(e.target.value)}/></label><label>退货要求（选填）<textarea maxLength={500} value={instructions} onChange={e=>setInstructions(e.target.value)}/></label><label><input type="checkbox" checked={saveAddress} onChange={e=>setSaveAddress(e.target.checked)}/>保存为常用退货地址</label></>}<label>处理说明<textarea required maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label><div><button type="button" className={styles.primary} disabled={busy||!note.trim()||current.status==="supplier_pending"&&current.kind==="return_refund"&&(!recipient.trim()||!phone.trim()||!address.trim())} onClick={()=>void act(current.status==="supplier_pending"?{type:"respond",id:current.id,agree:true,note,address:{recipient,phone,address,instructions},saveAddress}:{type:"receipt",id:current.id,received:true,note})}>{current.status==="supplier_pending"?current.kind==="return_refund"?"同意退货":"同意售后":"确认收货"}</button><button type="button" disabled={busy||!note.trim()} onClick={()=>void act(current.status==="supplier_pending"?{type:"respond",id:current.id,agree:false,note}:{type:"receipt",id:current.id,received:false,note})}>提交异议至平台</button></div></div>}
  {!requestOnly&&<small>当前为本地演示售后，不执行真实退款。</small>}
 </section>
}
