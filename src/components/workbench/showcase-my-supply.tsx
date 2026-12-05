"use client";
import {useEffect,useState,useRef} from "react";
import {DemoAftercarePanel} from "./provider-demo-aftercare-panel";
import {useDemoSettlement} from "./provider-demo-settlement";
import {useDemoAftercare,aftercareLabel,sameSource,readAftercareOrder,caseOpen,refundableCents,type SourceRef} from "./provider-demo-aftercare";
import {Package,Truck,Clock3,Wallet,ClipboardCheck} from "lucide-react";
import {readPreferredApplications,preferredApplicationChanged} from "./preferred-application-store";
import {readApprovedEcologyProvider,readProviderDemoRequests,advanceProviderDemoRequest,ecologyProviderChanged,ecologyRequestChanged} from "./showcase-ecology-services";
import {makeDemoProviderQuote,preferredDemoQuotes,projectDemoProviderQuotes,readDemoProviderSale,providerPricingChanged} from "./provider-demo-pricing";
import {readProviderPurchases,shipProviderPurchase,confirmProviderPurchaseServices} from "./provider-demo-purchases";
import {purchaseStatusOf,purchaseServiceLabels} from "./showcase-procurement-model";
import {orderAmounts,totalRefundableCustomerCents,deliveryFeeKeys} from "@/lib/workbench/provider-commerce";
import styles from "./showcase-ecology-services.module.css";
import css from "./showcase-my-supply.module.css";
export const mySupplyPath="/workbench/my-supply";
type Scope={organizationId:string;memberId:string};
function readSupply(scope:Scope){
 const {organizationId,memberId}=scope;
 // The review bridge currently supports the explicitly scoped administrator demo only.
 if(organizationId!=="SM-ENT-000001"||memberId!=="admin")return {preferred:[],ecology:null,requests:[],purchases:[]} as const;
 const preferred=readPreferredApplications(organizationId,memberId).filter(r=>r.status==="已通过");
 const ecology=readApprovedEcologyProvider(organizationId,memberId);
 return {preferred,ecology,requests:readProviderDemoRequests(organizationId,memberId),purchases:readProviderPurchases(organizationId,memberId)};
}
export function useMySupply(scope:Scope){
 const {organizationId,memberId}=scope;
 const [revision,setRevision]=useState(0);
 useEffect(()=>{
  const refresh=()=>setRevision(r=>r+1);
  const events=[preferredApplicationChanged,ecologyProviderChanged,ecologyRequestChanged,providerPricingChanged,"shuomi:demo-orders-updated","shuomi:admin-review-demo-changed","storage","focus"];
  events.forEach(e=>window.addEventListener(e,refresh));refresh();
  return()=>events.forEach(e=>window.removeEventListener(e,refresh));
 },[organizationId,memberId]);
 useEffect(()=>{
  const data=readSupply({organizationId,memberId});
  const quotes=preferredDemoQuotes(organizationId,memberId,data.preferred);
  const ecology=data.ecology;
  const q=ecology?makeDemoProviderQuote(organizationId,memberId,"ecology",ecology.applicationId,ecology.quoteItemId,ecology.price):null;
  projectDemoProviderQuotes(q?[...quotes,q]:quotes);
 },[organizationId,memberId,revision]);
 // Read on every render, including identity switches. Never retain another tenant's rows.
 return readSupply(scope);
}
export function ShowcaseMySupply({organizationId,memberId,navigate}:Scope&{navigate:(path:string)=>void}){
 const data=useMySupply({organizationId,memberId});
 const hasPreferred=data.preferred.length>0||data.purchases.length>0,hasEcology=!!data.ecology;
 const [selected,setSelected]=useState<"preferred"|"ecology">("preferred");
 const role=selected==="preferred"&&hasPreferred||!hasEcology?"preferred":"ecology";
 const [tab,setTab]=useState<"orders"|"items"|"aftercare"|"settlements">("orders");
 const [search,setSearch]=useState("");
 const [detail,setDetail]=useState<string|null>(null);
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const [carrier,setCarrier]=useState(""),[tracking,setTracking]=useState("");
 const dialog=useRef<HTMLDialogElement>(null);
 const quoted=preferredDemoQuotes(organizationId,memberId,data.preferred);
 const productRows=data.preferred.flatMap(r=>r.products.map(p=>({id:r.id+":"+p.sourceProductId,name:p.name,status:r.secondaryOptimization!=="已完成"?"待二次优化":quoted.filter(q=>q.applicationId===r.id&&q.itemId.startsWith(p.sourceProductId+":")).length>0&&quoted.filter(q=>q.applicationId===r.id&&q.itemId.startsWith(p.sourceProductId+":")).every(q=>!!readDemoProviderSale(q))?"已入选":"待平台核价",price:Object.entries(r.supply.skuPrices??{}).filter(([k])=>k.startsWith(p.sourceProductId+":")).map(([,v])=>v.price).filter(Boolean).join(" / "),source:r.id,sku:p.sku})));
 const items=role==="preferred"?productRows:data.ecology?[{id:data.ecology.id,name:data.ecology.name,status:readDemoProviderSale(makeDemoProviderQuote(organizationId,memberId,"ecology",data.ecology.applicationId,data.ecology.quoteItemId,data.ecology.price))?"已上线":"待平台核价",price:data.ecology.price,source:data.ecology.id,sku:data.ecology.duration}]:[];
 const orders=role==="ecology"?data.requests:[];
 const purchases=role==="preferred"?data.purchases:[];
 const cases=useDemoAftercare({organizationId,memberId});
 const sources:SourceRef[]=role==="preferred"?purchases.map(r=>({kind:"preferred",id:r.purchaseId!,storeId:r.storeId,originalId:r.id})):orders.filter(r=>r.commerce?.paid).map(r=>({kind:"ecology",id:r.id}));
 const aftercare=cases.filter(c=>sources.some(s=>sameSource(s,c.source)));
 const [aftercareDetail,setAftercareDetail]=useState<string|null>(null);
 const activeCase=aftercare.find(c=>c.id===aftercareDetail);
 const netSupplier=(source:SourceRef,original:number)=>{const o=readAftercareOrder({organizationId,memberId},source);return o?orderAmounts(o).supplierCents:original};
 const ledger=useDemoSettlement({organizationId,memberId});
 const book=ledger.books[role],positions=ledger.positions[role]||[],pendingCents=positions.reduce((n,p)=>n+p.availableCents,0),bookedCents=book.lines.reduce((n,p)=>n+p.amountCents,0);
 const purchaseBlocked=(r:typeof purchases[number])=>{const source={kind:"preferred" as const,id:r.purchaseId!,storeId:r.storeId,originalId:r.id};const o=readAftercareOrder({organizationId,memberId},source);return aftercare.some(c=>sameSource(c.source,source)&&caseOpen(c))||!!o&&refundableCents(o)===0};
 const displayPurchaseStatus=(r:typeof purchases[number])=>{const o=readAftercareOrder({organizationId,memberId},{kind:"preferred",id:r.purchaseId!,storeId:r.storeId,originalId:r.id});return o&&totalRefundableCustomerCents(o)===0?"已关闭":purchaseBlocked(r)?"售后暂停":purchaseStatusOf(r)};
 const pending=orders.filter(r=>r.status==="待确认"||r.status==="服务中").length;
 const count=role==="preferred"?purchases.filter(r=>purchaseStatusOf(r)==="待发货"&&!purchaseBlocked(r)).length:pending;
 const changeTab=(next:typeof tab)=>{setTab(next);setSearch("");setError("")};
 const changeRole=(next:typeof role)=>{setSelected(next);changeTab("orders")};
 const open=(id:string)=>{setCarrier("");setTracking("");setDetail(id);dialog.current?.showModal()};
 const item=items.find(x=>x.id===detail),request=orders.find(x=>x.id===detail),purchase=purchases.find(x=>x.purchaseId===detail);
 const visible=(text:string)=>text.toLowerCase().includes(search.trim().toLowerCase());
 if(!hasPreferred&&!hasEcology)return <section className={styles.page} data-my-supply><div className={styles.head}><h1>我的供应</h1><p role="status">当前账号没有已审核通过的供货商或生态服务商身份。</p></div></section>;
 return <section className={styles.page} data-my-supply>
  <header className={styles.head}><h1>我的供应</h1><p>{hasPreferred&&hasEcology?"管理供货商品、生态服务、履约及结算。":role==="preferred"?"硕米优选供货商":"硕米生态服务商"} · 本地业务演示</p></header>
  {hasPreferred&&hasEcology&&<div className={styles.segmentRow}><div className={styles.segments}><button aria-pressed={role==="preferred"} onClick={()=>changeRole("preferred")}>硕米优选供货商</button><button aria-pressed={role==="ecology"} onClick={()=>changeRole("ecology")}>硕米生态服务商</button></div></div>}
  <div className={css.metrics}>{[{name:role==="preferred"?"待发货":"待处理需求",value:String(count),icon:role==="preferred"?Package:Truck,to:"orders"},{name:"待处理售后",value:String(aftercare.filter(c=>c.status==="supplier_pending"||c.status==="receipt_pending").length),icon:ClipboardCheck,to:"aftercare"},{name:"待结算",value:"¥"+(pendingCents/100).toFixed(2),icon:Clock3,to:"settlements"},{name:"已结算",value:"¥"+(bookedCents/100).toFixed(2),icon:Wallet,to:"settlements"}].map((m,i)=><button key={m.name} className={css.metric} onClick={()=>changeTab(m.to as typeof tab)}><m.icon size={22} aria-hidden="true"/><span>{m.name}</span><strong>{m.value}</strong>{i>1&&<small>模拟账务 · 非实际打款</small>}</button>)}</div>
  <section className={styles.recordsPanel}>
   <div className={css.tabs} aria-label="供应业务"><button aria-pressed={tab==="orders"} onClick={()=>changeTab("orders")}>{role==="preferred"?"供货订单":"服务订单"}</button><button aria-pressed={tab==="items"} onClick={()=>changeTab("items")}>{role==="preferred"?"供货商品":"上线服务"}</button><button aria-pressed={tab==="aftercare"} onClick={()=>changeTab("aftercare")}>售后订单</button><button aria-pressed={tab==="settlements"} onClick={()=>changeTab("settlements")}>结算记录</button></div>
   {(tab==="orders"||tab==="items")&&<div className={styles.filterBar}><label className={styles.searchBox}><input type="search" aria-label="搜索供应记录" placeholder="搜索名称或编号" value={search} onChange={e=>setSearch(e.target.value)}/></label><button onClick={()=>setSearch("")}>重置</button></div>}
   {error&&<p role="alert">{error}</p>}
   {tab==="items"&&<div className={css.scroll}><table><thead><tr><th>名称</th><th>申请编号</th><th>申报结算价</th><th>状态</th><th>操作</th></tr></thead><tbody>{items.filter(r=>visible(r.name+" "+r.source)).map(r=><tr key={r.id}><td>{r.name}</td><td>{r.source}</td><td>{r.price||"待核价"}</td><td>{r.status}</td><td>{r.status==="待二次优化"?<button className={styles.primary} onClick={()=>navigate("/workbench/supply/applications/records?preview=1")}>去处理</button>:<button onClick={()=>open(r.id)}>详情</button>}</td></tr>)}</tbody></table>{!items.filter(r=>visible(r.name+" "+r.source)).length&&<p className={css.empty}>暂无匹配记录</p>}</div>}
   {tab==="orders"&&role==="preferred"&&<div className={css.scroll}><table><thead><tr><th>采购编号</th><th>商品 / SKU</th><th>结算金额</th><th>状态</th><th>操作</th></tr></thead><tbody>{purchases.filter(r=>visible(r.name+" "+r.purchaseId+" "+r.sku)).map(r=><tr key={r.purchaseId}><td>{r.purchaseId}</td><td>{r.name} · {r.sku}</td><td>¥{(netSupplier({kind:"preferred",id:r.purchaseId!,storeId:r.storeId,originalId:r.id},r.providerPurchase!.price.supplierCents)/100).toFixed(2)}</td><td>{displayPurchaseStatus(r)}</td><td><button onClick={()=>open(r.purchaseId!)}>{purchaseStatusOf(r)==="待发货"&&!purchaseBlocked(r)?"去发货":"详情"}</button></td></tr>)}</tbody></table>{!purchases.filter(r=>visible(r.name+" "+r.purchaseId+" "+r.sku)).length&&<p className={css.empty}>暂无已付款且与供货报价关联的采购订单</p>}</div>}
   {tab==="orders"&&role==="ecology"&&<><div className={css.scroll}><table><thead><tr><th>订单 / 需求编号</th><th>名称</th><th>结算金额</th><th>更新时间</th><th>状态</th><th>操作</th></tr></thead><tbody>{orders.filter(r=>visible(r.service+" "+r.id)).map(r=><tr key={r.id}><td>{r.id}</td><td>{r.service}</td><td>{r.commerce?"¥"+(netSupplier({kind:"ecology",id:r.id},r.commerce.price.supplierCents)/100).toFixed(2):"—"}</td><td>{r.updated}</td><td>{r.status}</td><td><button onClick={()=>open(r.id)}>{["待确认","服务中"].includes(r.status)?"去处理":"详情"}</button></td></tr>)}</tbody></table>{!orders.filter(r=>visible(r.service+" "+r.id)).length&&<p className={css.empty}>暂无已关联的服务需求</p>}</div>{role==="ecology"&&<p className={css.note}>仅显示关联本账号的服务需求与已模拟付款订单；未付款商业订单不进入供应待办。</p>}</>}
   {tab==="aftercare"&&<><div className={css.scroll}><table><thead><tr><th>售后编号</th><th>原交易编号</th><th>类型</th><th>状态</th><th>操作</th></tr></thead><tbody>{aftercare.map(c=><tr key={c.id}><td>{c.id}</td><td>{c.orderId}</td><td>{c.kind==="refund"?"仅退款":"退货退款"}</td><td>{aftercareLabel[c.status]}</td><td><button onClick={()=>setAftercareDetail(c.id)}>{c.status==="supplier_pending"||c.status==="receipt_pending"?"去处理":"详情"}</button></td></tr>)}</tbody></table>{!aftercare.length&&<p className={css.empty}>暂无可核验的售后订单。</p>}</div>{activeCase&&<DemoAftercarePanel key={activeCase.id} organizationId={organizationId} memberId={memberId} source={activeCase.source} actor="supplier" caseId={activeCase.id}/>}</>}
   {tab==="settlements"&&<><p className={css.note}>{ledger.terms[role]?("演示售后保障期："+ledger.terms[role]!.days+" 天"):"未确认演示售后协议，暂不允许正向结算"} · 非真实打款</p><div className={css.scroll}><table><thead><tr><th>结算账单</th><th>截止时间</th><th>本期净应付</th><th>结转待抵扣</th></tr></thead><tbody>{book.statements.map(s=><tr key={s.id}><td>{s.id}</td><td>{s.cutoff}</td><td>¥{(s.payableCents/100).toFixed(2)}</td><td>¥{(s.carryOutCents/100).toFixed(2)}</td></tr>)}</tbody></table>{!book.statements.length&&<p className={css.empty}>暂无可核验的结算账单。</p>}</div><div className={css.scroll}><table><thead><tr><th>原交易编号</th><th>结算类型</th><th>金额</th><th>关联退款</th></tr></thead><tbody>{book.lines.map(l=><tr key={l.id}><td>{l.orderId}</td><td>{l.kind==="refund_adjustment"?"负向退款调整":"供货结算"}</td><td>¥{(l.amountCents/100).toFixed(2)}</td><td>{l.refundIds.join(" / ")||"—"}</td></tr>)}</tbody></table></div></>}
  </section>
  <dialog ref={dialog} className={css.dialog} onClose={()=>setDetail(null)} aria-label="供应记录详情"><header><h2>{item?.name||request?.service||purchase?.name||"供应记录"}</h2><button onClick={()=>dialog.current?.close()}>关闭</button></header>{purchase&&<><dl><dt>采购编号</dt><dd>{purchase.purchaseId}</dd><dt>原订单编号</dt><dd>{purchase.id}</dd><dt>结算金额</dt><dd>¥{(netSupplier({kind:"preferred",id:purchase.purchaseId!,storeId:purchase.storeId,originalId:purchase.id},purchase.providerPurchase!.price.supplierCents)/100).toFixed(2)}</dd><dt>状态</dt><dd>{displayPurchaseStatus(purchase)}</dd><dt>配送国家</dt><dd>{purchase.providerPurchase!.delivery.country}</dd>{purchase.trackingNumber&&<><dt>物流商 / 运单号</dt><dd>{purchase.carrier} · {purchase.trackingNumber}</dd></>}</dl>{purchaseStatusOf(purchase)==="待发货"&&!purchaseBlocked(purchase)&&<><section className={css.aftercarePanel}><h3>配送服务执行情况</h3><p>确认哪些服务已实际完成或费用已发生。未勾选项经确认后记为未发生；已完成不可撤销。</p><form key={purchase.purchaseId} onSubmit={async e=>{e.preventDefault();if(busy)return;const data=new FormData(e.currentTarget),completed=deliveryFeeKeys.filter(k=>purchase.purchaseServiceProgress?.[k]?.status==="completed"||data.has(k));setBusy(true);try{await confirmProviderPurchaseServices(organizationId,memberId,purchase.storeId,purchase.id,purchase.purchaseId!,completed);setError("");dialog.current?.close()}catch(error){setError(error instanceof Error?error.message:"服务进度保存失败");dialog.current?.close()}finally{setBusy(false)}}}>{deliveryFeeKeys.map(k=><label key={k}><span><input style={{width:"auto"}} type="checkbox" name={k} defaultChecked={purchase.purchaseServiceProgress?.[k]?.status==="completed"} disabled={purchase.purchaseServiceProgress?.[k]?.status==="completed"}/> {purchaseServiceLabels[k]}已发生</span><small>{purchase.purchaseServiceProgress?.[k]?.status==="completed"?"已完成":purchase.purchaseServiceProgress?.[k]?.status==="pending"?"未发生":"待核实"}</small></label>)}<button type="submit" disabled={busy}>确认服务进度（演示）</button></form></section><form onSubmit={async e=>{e.preventDefault();if(busy)return;setBusy(true);try{await shipProviderPurchase(organizationId,memberId,purchase.storeId,purchase.id,purchase.purchaseId!,carrier,tracking);setError("");dialog.current?.close()}catch(e){setError(e instanceof Error?e.message:"发货失败");dialog.current?.close()}finally{setBusy(false)}}}><label>物流商<input required maxLength={80} value={carrier} onChange={e=>setCarrier(e.target.value)}/></label><label>运单号<input required maxLength={100} value={tracking} onChange={e=>setTracking(e.target.value)}/></label><p>仅保存本地演示物流，不发送真实物流信息。</p><button type="submit" className={styles.primary} disabled={busy||!carrier.trim()||!tracking.trim()}>确认发货（演示）</button></form></>}</>}{item&&<dl><dt>来源编号</dt><dd>{item.source}</dd><dt>申报结算价</dt><dd>{item.price||"待核价"}</dd><dt>规格 / 交付周期</dt><dd>{item.sku}</dd><dt>状态</dt><dd>{item.status}</dd></dl>}{request&&<><dl><dt>需求编号</dt><dd>{request.id}</dd><dt>状态</dt><dd>{request.status}</dd>{request.commerce&&<><dt>结算金额</dt><dd>¥{(netSupplier({kind:"ecology",id:request.id},request.commerce.price.supplierCents)/100).toFixed(2)}</dd><dt>支付状态</dt><dd>模拟支付成功</dd></>}<dt>需求</dt><dd>{request.detail||"—"}</dd><dt>地区</dt><dd>{request.region||"—"}</dd><dt>处理说明</dt><dd>{request.next}</dd></dl>{["待确认","服务中"].includes(request.status)&&<button className={styles.primary} disabled={busy} onClick={async()=>{if(busy)return;setBusy(true);try{await advanceProviderDemoRequest(organizationId,memberId,request.id,request.status);setError("");dialog.current?.close()}catch(e){setError(e instanceof Error?e.message:"处理失败");dialog.current?.close()}finally{setBusy(false)}}}>{request.status==="待确认"?"确认需求（演示）":"提交交付（演示）"}</button>}</>}</dialog>
 </section>
}
