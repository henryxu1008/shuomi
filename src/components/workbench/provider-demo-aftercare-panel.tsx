"use client";
import {useEffect,useState} from "react";
import {remainingReturnQuantity,returnQuantityCap} from "@/lib/workbench/provider-aftercare";
import {deliveryFeeKeys,deliveryTotal,remainingDeliveryFees,totalRemainingCustomerCents,type DeliveryFeeKey,type DeliveryFees} from "@/lib/workbench/provider-commerce";
const feeLabels:Record<DeliveryFeeKey,string>={inspection:"质检费",packing:"打包费",labeling:"贴标费",freight:"国际运费"};
import {aftercareLabel,caseOpen,changeDemoAftercare,readAftercareOrder,refundableCents,sameSource,useDemoAftercare,savedDemoReturnAddress,isDemoEvidence,type SourceRef} from "./provider-demo-aftercare";
import styles from "./showcase-ecology-services.module.css";
import css from "./showcase-my-supply.module.css";
export function DemoAftercarePanel({organizationId,memberId,source,actor,caseId,compact=false,openRequest=0}:{organizationId:string;memberId:string;source:SourceRef;actor:"buyer"|"supplier";caseId?:string;compact?:boolean;openRequest?:number}){
 const scope={organizationId,memberId};
 const rows=useDemoAftercare(scope).filter(c=>sameSource(c.source,source));
 const order=readAftercareOrder(scope,source);
 const current=caseId?rows.find(c=>c.id===caseId):rows.find(caseOpen)??rows[rows.length-1];
 const [fees,setFees]=useState<Record<DeliveryFeeKey,string>>({inspection:"0",packing:"0",labeling:"0",freight:"0"});
 const [quantity,setQuantity]=useState("1"),[evidence,setEvidence]=useState<string|undefined>(),[encoding,setEncoding]=useState(false),[saveAddress,setSaveAddress]=useState(false);
 const [kind,setKind]=useState<"refund"|"return_refund">("refund");
 const [amount,setAmount]=useState(""),[reason,setReason]=useState(""),[note,setNote]=useState(""),[tracking,setTracking]=useState("");
 const [carrier,setCarrier]=useState(""),[recipient,setRecipient]=useState(""),[phone,setPhone]=useState(""),[address,setAddress]=useState(""),[instructions,setInstructions]=useState("");
 useEffect(()=>{if(openRequest>0)setExpanded(true)},[openRequest]);
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[expanded,setExpanded]=useState(false);
 if(!order||compact&&!rows.length&&!expanded)return null;
 const remainingQuantity=remainingReturnQuantity(order,rows),savedAddress=actor==="supplier"?savedDemoReturnAddress(scope):undefined;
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
  try{await changeDemoAftercare(scope,source,action);setExpanded(false);setQuantity("1");setEvidence(undefined);setSaveAddress(false);setFees({inspection:"0",packing:"0",labeling:"0",freight:"0"});setAmount("");setReason("");setNote("");setTracking("");setCarrier("");setRecipient("");setPhone("");setAddress("");setInstructions("")}catch(e){setError(e instanceof Error?e.message:"售后操作失败")}finally{setBusy(false)}
 };
 return <section className={css.aftercarePanel} aria-label={actor==="buyer"?"订单售后":"供货售后处理"}>
  <h3>售后记录</h3>
  {(caseId?current?[current]:[]:rows).map(c=><div key={c.id} className={styles.requestIntro}><strong>{aftercareLabel[c.status]} · {c.kind==="refund"?"仅退款":"退货退款"}</strong><p>售后编号：{c.id}</p><p>原交易：{c.orderId} · 申请退款：¥{((c.requestedCents+deliveryTotal(c.requestedDelivery))/100).toFixed(2)}</p><p>原因：{c.reason}</p>{c.returnQuantity!==undefined&&<p>退货数量：{c.returnQuantity} 件</p>}{isDemoEvidence(c.evidence)&&<img src={c.evidence} alt="售后凭证" style={{maxWidth:180,maxHeight:180,objectFit:"contain"}}/>}{c.supplierNote&&<p>供货商意见：{c.supplierNote}</p>}{c.returnAddress&&<div><strong>退货地址</strong><p>{c.returnAddress.recipient} · {c.returnAddress.phone}</p><p>{c.returnAddress.address}</p>{c.returnAddress.instructions&&<p>{c.returnAddress.instructions}</p>}</div>}{c.tracking&&<div><p>退货物流商：{c.returnCarrier||"未记录"}</p><p>退货运单：{c.tracking}</p>{c.returnNote&&<p>退货说明：{c.returnNote}</p>}</div>}{c.requestedDelivery&&deliveryTotal(c.requestedDelivery)>0&&<p>申请配送费退款：¥{(deliveryTotal(c.requestedDelivery)/100).toFixed(2)}</p>}{c.approvedDelivery&&deliveryTotal(c.approvedDelivery)>0&&<p>核准配送费退款：¥{(deliveryTotal(c.approvedDelivery)/100).toFixed(2)}</p>}{c.adminNote&&<p>平台审核：{c.adminNote}</p>}{actor==="buyer"&&c.approvedCents!==undefined&&<p>核准退款：¥{((c.approvedCents+deliveryTotal(c.approvedDelivery))/100).toFixed(2)}</p>}{actor==="supplier"&&c.supplierCents!==undefined&&<p>{c.status==="completed"?"已扣减供货款":"拟扣减供货款"}：¥{(c.supplierCents/100).toFixed(2)}</p>}{c.status==="completed"&&<p>模拟退款凭证：{c.paymentReference}</p>}</div>)}
  {!rows.length&&<p>暂无售后申请</p>}
  {error&&<p role="alert">{error}</p>}
  {actor==="buyer"&&!compact&&!rows.some(caseOpen)&&totalRemainingCustomerCents(order)>0&&<button type="button" onClick={()=>setExpanded(v=>!v)}>{expanded?"取消申请":"申请售后"}</button>}
  {actor==="buyer"&&expanded&&!rows.some(caseOpen)&&<form onSubmit={e=>{e.preventDefault();const valid=(v:string)=>/^\d+(?:\.\d{1,2})?$/.test(v.trim());if(!valid(amount)||deliveryFeeKeys.some(k=>!valid(fees[k]))){setError("请输入有效退款金额");return}const requestedDelivery=source.kind==="preferred"?Object.fromEntries(deliveryFeeKeys.map(k=>[k,Math.round(Number(fees[k])*100)])) as DeliveryFees:undefined;void act({type:"request",kind,reason,requestedCents:Math.round(Number(amount)*100),requestedDelivery,returnQuantity:kind==="return_refund"?Number(quantity):undefined,evidence})}}>
   <label>售后类型<select value={kind} onChange={e=>{const next=e.target.value==="return_refund"?"return_refund":"refund";setKind(next);if(next==="return_refund"){setQuantity("1");try{setAmount((returnQuantityCap(order,1,remainingQuantity)/100).toFixed(2))}catch{setAmount("")}}}}><option value="refund">仅退款</option>{source.kind==="preferred"&&order.fulfillment==="completed"&&remainingQuantity>0&&<option value="return_refund">退货退款</option>}</select></label>
   {kind==="return_refund"&&<label>退货数量（剩余 {remainingQuantity} 件）<input type="number" min="1" max={remainingQuantity} step="1" required value={quantity} onChange={e=>{setQuantity(e.target.value);try{setAmount((returnQuantityCap(order,Number(e.target.value),remainingQuantity)/100).toFixed(2))}catch{setAmount("")}}}/></label>}
   <label>申请退款金额（元）<input required inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)}/></label><p>商品 / 服务剩余可退金额：¥{(refundableCents(order)/100).toFixed(2)}。</p>{source.kind==="preferred"&&order.deliveryFees&&<><h3>采购配送费用（按实际责任审核）</h3>{deliveryFeeKeys.map(k=><label key={k}>{feeLabels[k]}（元，剩余 ¥{(remainingDeliveryFees(order)[k]/100).toFixed(2)}）<input required inputMode="decimal" value={fees[k]} onChange={e=>setFees(p=>({...p,[k]:e.target.value}))}/></label>)}<p>配送费用单独核算，不自动扣减供货商商品款；退货运费和赔偿暂不纳入。</p></>}
   <label>售后原因<textarea required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
   {source.kind==="preferred"&&<><label>售后凭证（选填）<input type="file" accept="image/jpeg,image/png,image/webp" disabled={encoding} onChange={e=>void imageEvidence(e.target.files?.[0])}/></label>{evidence&&<div><img src={evidence} alt="待提交售后凭证" style={{maxWidth:120,maxHeight:120}}/><button type="button" onClick={()=>setEvidence(undefined)}>移除凭证</button></div>}<small>仅保存在本浏览器演示记录中，不上传外部服务器。</small></>}
   <button type="submit" className={styles.primary} disabled={busy||encoding}>提交售后申请</button>
  </form>}
  {actor==="buyer"&&current?.status==="return_pending"&&<form onSubmit={e=>{e.preventDefault();void act({type:"tracking",id:current.id,tracking,carrier,note})}}><label>退货物流商<input required maxLength={80} value={carrier} onChange={e=>setCarrier(e.target.value)} placeholder="例如 顺丰、DHL、UPS"/></label><label>退货运单号<input required maxLength={100} value={tracking} onChange={e=>setTracking(e.target.value)}/></label><label>退货说明（选填）<textarea maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label><button type="submit" className={styles.primary} disabled={busy||!tracking.trim()||!carrier.trim()}>提交退货物流</button></form>}
  {actor==="supplier"&&current&&(current.status==="supplier_pending"||current.status==="receipt_pending")&&<div className={css.aftercareActions}>{current.status==="supplier_pending"&&current.kind==="return_refund"&&<><h3>确认退货地址</h3>{savedAddress&&<button type="button" onClick={()=>{setRecipient(savedAddress.recipient);setPhone(savedAddress.phone);setAddress(savedAddress.address);setInstructions(savedAddress.instructions||"")}}>使用上次保存的退货地址</button>}<label>收件人<input required maxLength={80} value={recipient} onChange={e=>setRecipient(e.target.value)}/></label><label>联系电话<input required maxLength={40} value={phone} onChange={e=>setPhone(e.target.value)}/></label><label>退货地址<textarea required maxLength={500} value={address} onChange={e=>setAddress(e.target.value)}/></label><label>退货要求（选填）<textarea maxLength={500} value={instructions} onChange={e=>setInstructions(e.target.value)}/></label><label><input type="checkbox" checked={saveAddress} onChange={e=>setSaveAddress(e.target.checked)}/>保存为常用退货地址</label></>}<label>处理说明<textarea required maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label><div><button type="button" className={styles.primary} disabled={busy||!note.trim()||current.status==="supplier_pending"&&current.kind==="return_refund"&&(!recipient.trim()||!phone.trim()||!address.trim())} onClick={()=>void act(current.status==="supplier_pending"?{type:"respond",id:current.id,agree:true,note,address:{recipient,phone,address,instructions},saveAddress}:{type:"receipt",id:current.id,received:true,note})}>{current.status==="supplier_pending"?current.kind==="return_refund"?"同意退货":"同意售后":"确认收货"}</button><button type="button" disabled={busy||!note.trim()} onClick={()=>void act(current.status==="supplier_pending"?{type:"respond",id:current.id,agree:false,note}:{type:"receipt",id:current.id,received:false,note})}>提交异议至平台</button></div></div>}
  <small>当前为本地演示售后，不执行真实退款。</small>
 </section>
}
