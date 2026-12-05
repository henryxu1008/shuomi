"use client";
import {useEffect,useState,useRef} from "react";
import {DemoAftercarePanel} from "./provider-demo-aftercare-panel";
import {useDemoSettlement} from "./provider-demo-settlement";
import {useDemoAftercare,aftercareLabel,sameSource,readAftercareOrder,caseOpen,refundableCents,type SourceRef} from "./provider-demo-aftercare";
import {PayoutConfigurator} from "./account/showcase-payout-configurator";
import {Package,Truck,Clock3,ClipboardCheck,Settings,ZoomIn,LockKeyhole} from "lucide-react";
import {readPreferredApplications,preferredApplicationChanged} from "./preferred-application-store";
import {readApprovedEcologyProvider,readProviderDemoRequests,advanceProviderDemoRequest,ecologyProviderChanged,ecologyRequestChanged} from "./showcase-ecology-services";
import {makeDemoProviderQuote,preferredDemoQuotes,projectDemoProviderQuotes,readDemoProviderSale,providerPricingChanged} from "./provider-demo-pricing";
import {readProviderPurchases,shipProviderPurchase,confirmProviderPurchaseServices} from "./provider-demo-purchases";
import {purchaseStatusOf,purchaseServiceLabels} from "./showcase-procurement-model";
import {orderAmounts,totalRefundableCustomerCents,deliveryFeeKeys} from "@/lib/workbench/provider-commerce";
import styles from "./showcase-ecology-services.module.css";
import css from "./showcase-my-supply.module.css";
export const mySupplyPath="/workbench/my-supply";
export const mySupplyPreferredPath=mySupplyPath+"/preferred",mySupplyEcologyPath=mySupplyPath+"/ecology";
export const isMySupplyPath=(path:string)=>[mySupplyPath,mySupplyPreferredPath,mySupplyEcologyPath].includes(path);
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
export function ShowcaseMySupply({organizationId,memberId,navigate,pathname=mySupplyPath}:Scope&{navigate:(path:string)=>void;pathname?:string}){
 const data=useMySupply({organizationId,memberId});
 const hasPreferred=data.preferred.length>0||data.purchases.length>0,hasEcology=!!data.ecology;
 const role=pathname===mySupplyEcologyPath?"ecology":pathname===mySupplyPreferredPath?"preferred":hasPreferred||!hasEcology?"preferred":"ecology";
 const [tab,setTab]=useState<"orders"|"items"|"aftercare"|"settlements">(pathname===mySupplyPath?"orders":"items");
 const [search,setSearch]=useState("");
 const [detail,setDetail]=useState<string|null>(null);
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const [carrier,setCarrier]=useState(""),[tracking,setTracking]=useState("");
 const dialog=useRef<HTMLDialogElement>(null),imageDialog=useRef<HTMLDialogElement>(null),accountDialog=useRef<HTMLDialogElement>(null);
 const [photo,setPhoto]=useState<{url:string;name:string}|null>(null);
 const [change,setChange]=useState(false),[changeReason,setChangeReason]=useState(""),[changePrice,setChangePrice]=useState(""),[changeTitle,setChangeTitle]=useState("");
 const accountKey="shuomi:demo:supply-account:"+encodeURIComponent(organizationId)+":"+encodeURIComponent(memberId)+":"+role;
 const [account,setAccount]=useState(()=>{try{return localStorage.getItem(accountKey)||""}catch{return ""}});
 const saveAccount=(v:string)=>{try{localStorage.setItem(accountKey,v);setAccount(v);return true}catch{return false}};
 const showImage=(url:string,name:string)=>{if(!url)return;setPhoto({url,name});imageDialog.current?.showModal()};
 const quoted=preferredDemoQuotes(organizationId,memberId,data.preferred);
 const productRows=data.preferred.flatMap(r=>r.products.map(p=>({id:r.id+":"+p.sourceProductId,name:p.name,status:r.secondaryOptimization!=="已完成"?"待二次优化":quoted.filter(q=>q.applicationId===r.id&&q.itemId.startsWith(p.sourceProductId+":")).length>0&&quoted.filter(q=>q.applicationId===r.id&&q.itemId.startsWith(p.sourceProductId+":")).every(q=>!!readDemoProviderSale(q))?"已入选":"待平台核价",price:Object.entries(r.supply.skuPrices??{}).filter(([k])=>k.startsWith(p.sourceProductId+":")).map(([,v])=>v.price).filter(Boolean).join(" / "),source:r.id,sku:p.sku,image:p.image,version:p.versionName,product:p,supply:r.supply})));
 const items=role==="preferred"?productRows:data.ecology?[{id:data.ecology.id,name:data.ecology.name,status:readDemoProviderSale(makeDemoProviderQuote(organizationId,memberId,"ecology",data.ecology.applicationId,data.ecology.quoteItemId,data.ecology.price))?"已上线":"待平台核价",price:data.ecology.price,source:data.ecology.id,sku:data.ecology.duration,image:"",version:"",product:undefined,supply:undefined}]:[];
 const orders=role==="ecology"?data.requests:[];
 const purchases=role==="preferred"?data.purchases:[];
 const cases=useDemoAftercare({organizationId,memberId});
 const sources:SourceRef[]=role==="preferred"?purchases.map(r=>({kind:"preferred",id:r.purchaseId!,storeId:r.storeId,originalId:r.id})):orders.filter(r=>r.commerce?.paid).map(r=>({kind:"ecology",id:r.id}));
 const aftercare=cases.filter(c=>sources.some(s=>sameSource(s,c.source)));
 const [aftercareDetail,setAftercareDetail]=useState<string|null>(null);
 const activeCase=aftercare.find(c=>c.id===aftercareDetail);
 const netSupplier=(source:SourceRef,original:number)=>{const o=readAftercareOrder({organizationId,memberId},source);return o?orderAmounts(o).supplierCents:original};
 const ledger=useDemoSettlement({organizationId,memberId});
 const book=ledger.books[role],positions=ledger.positions[role]||[],pendingCents=positions.reduce((n,p)=>n+p.availableCents,0);
 const purchaseBlocked=(r:typeof purchases[number])=>{const source={kind:"preferred" as const,id:r.purchaseId!,storeId:r.storeId,originalId:r.id};const o=readAftercareOrder({organizationId,memberId},source);return aftercare.some(c=>sameSource(c.source,source)&&caseOpen(c))||!!o&&refundableCents(o)===0};
 const displayPurchaseStatus=(r:typeof purchases[number])=>{const o=readAftercareOrder({organizationId,memberId},{kind:"preferred",id:r.purchaseId!,storeId:r.storeId,originalId:r.id});return o&&totalRefundableCustomerCents(o)===0?"已关闭":purchaseBlocked(r)?"售后暂停":purchaseStatusOf(r)};
 const pending=orders.filter(r=>r.status==="待确认"||r.status==="服务中").length;
 const count=role==="preferred"?purchases.filter(r=>purchaseStatusOf(r)==="待发货"&&!purchaseBlocked(r)).length:pending;
 const changeTab=(next:typeof tab)=>{setTab(next);setSearch("");setError("")};
 
 const open=(id:string)=>{setCarrier("");setTracking("");setChange(false);setChangeReason("");setChangeTitle("");setChangePrice("");setDetail(id);dialog.current?.showModal()};
 const item=items.find(x=>x.id===detail),request=orders.find(x=>x.id===detail),purchase=purchases.find(x=>x.purchaseId===detail);
 const visible=(text:string)=>text.toLowerCase().includes(search.trim().toLowerCase());
 if(role==="preferred"&&!hasPreferred||role==="ecology"&&!hasEcology)return <section className={styles.page} data-my-supply><div className={`${styles.head} ${css.applicationHead}`}><div className={css.applicationCopy}><h1>{role==="preferred"?"硕米优选":"生态服务"}</h1><p role="status">{role==="preferred"?"当前账号没有已审核通过的优选供应商品。请从自有商品库逐款发起优选申请。":"当前账号未开通生态服务商资格。"}</p></div><button className={styles.primary} onClick={()=>navigate(role==="preferred"?"/workbench/supply/applications?preview=1":"/workbench/services/join?preview=1")}>{role==="preferred"?"前往优选申请":"前往申请加入"}</button></div></section>;
 return <section className={styles.page} data-my-supply>
  <header className={styles.head}><h1>{role==="preferred"?"硕米优选":"生态服务"}</h1><p>{role==="preferred"?"管理已审核通过的供应商品、订单、售后及货款结算":"管理生态服务、订单、售后及服务费结算"} · 本地业务演示</p></header>
  <div className={css.metrics}>{[{name:role==="preferred"?"供应商品":"上线服务",value:String(items.filter(i=>["已入选","已上线"].includes(i.status)).length),icon:Package,to:"items"},{name:role==="preferred"?"待发货":"待处理需求",value:String(count),icon:role==="preferred"?Package:Truck,to:"orders"},{name:"待处理售后",value:String(aftercare.filter(c=>c.status==="supplier_pending"||c.status==="receipt_pending").length),icon:ClipboardCheck,to:"aftercare"},{name:"待结算",value:"¥"+(pendingCents/100).toFixed(2),icon:Clock3,to:"settlements"}].map((m,i)=><button key={m.name} className={css.metric} onClick={()=>changeTab(m.to as typeof tab)}><m.icon size={22} aria-hidden="true"/><span>{m.name}</span><strong>{m.value}</strong>{i===3&&<small>模拟账务 · 非实际打款</small>}</button>)}</div>
  <section className={styles.recordsPanel}>
   <div className={css.tabs} aria-label="供应业务"><button aria-pressed={tab==="items"} onClick={()=>changeTab("items")}>{role==="preferred"?"商品管理":"服务管理"}</button><button aria-pressed={tab==="orders"} onClick={()=>changeTab("orders")}>订单管理</button><button aria-pressed={tab==="aftercare"} onClick={()=>changeTab("aftercare")}>售后管理</button><button aria-pressed={tab==="settlements"} onClick={()=>changeTab("settlements")}>结算管理</button></div>
   {(tab==="orders"||tab==="items")&&<div className={styles.filterBar}><label className={styles.searchBox}><input type="search" aria-label="搜索供应记录" placeholder="搜索名称或编号" value={search} onChange={e=>setSearch(e.target.value)}/></label><button onClick={()=>setSearch("")}>重置</button></div>}
   {error&&<p role="alert">{error}</p>}
   {tab==="items"&&<div className={css.scroll}><table><thead><tr><th>{role==="preferred"?"供应商品":"服务名称"}</th><th>申请编号</th><th>申报结算价</th><th>状态</th><th>操作</th></tr></thead><tbody>{items.filter(r=>visible(r.name+" "+r.source)).map(r=><tr key={r.id}><td><div className={css.productCell}>{role==="preferred"&&(r.image?<button className={css.thumbnail} aria-label={"放大查看"+r.name} onClick={()=>showImage(r.image,r.name)}><img src={r.image} alt={r.name}/><ZoomIn size={15}/></button>:<span className={css.noImage}>暂无图片</span>)}<span>{r.name}{r.version&&<small>{r.version}</small>}</span></div></td><td>{r.source}</td><td>{r.price||"待核价"}</td><td>{r.status}</td><td>{r.status==="待二次优化"?<button className={styles.primary} onClick={()=>navigate("/workbench/supply/applications/records?preview=1")}>去处理</button>:<button onClick={()=>open(r.id)}>管理</button>}</td></tr>)}</tbody></table>{!items.filter(r=>visible(r.name+" "+r.source)).length&&<p className={css.empty}>暂无匹配记录</p>}</div>}
   {tab==="orders"&&role==="preferred"&&<div className={css.scroll}><table><thead><tr><th>采购编号</th><th>商品 / SKU</th><th>结算金额</th><th>状态</th><th>操作</th></tr></thead><tbody>{purchases.filter(r=>visible(r.name+" "+r.purchaseId+" "+r.sku)).map(r=><tr key={r.purchaseId}><td>{r.purchaseId}</td><td>{r.name} · {r.sku}</td><td>¥{(netSupplier({kind:"preferred",id:r.purchaseId!,storeId:r.storeId,originalId:r.id},r.providerPurchase!.price.supplierCents)/100).toFixed(2)}</td><td>{displayPurchaseStatus(r)}</td><td><button onClick={()=>open(r.purchaseId!)}>{purchaseStatusOf(r)==="待发货"&&!purchaseBlocked(r)?"去发货":"详情"}</button></td></tr>)}</tbody></table>{!purchases.filter(r=>visible(r.name+" "+r.purchaseId+" "+r.sku)).length&&<p className={css.empty}>暂无已付款且与供货报价关联的采购订单</p>}</div>}
   {tab==="orders"&&role==="ecology"&&<><div className={css.scroll}><table><thead><tr><th>订单 / 需求编号</th><th>名称</th><th>结算金额</th><th>更新时间</th><th>状态</th><th>操作</th></tr></thead><tbody>{orders.filter(r=>visible(r.service+" "+r.id)).map(r=><tr key={r.id}><td>{r.id}</td><td>{r.service}</td><td>{r.commerce?"¥"+(netSupplier({kind:"ecology",id:r.id},r.commerce.price.supplierCents)/100).toFixed(2):"—"}</td><td>{r.updated}</td><td>{r.status}</td><td><button onClick={()=>open(r.id)}>{["待确认","服务中"].includes(r.status)?"去处理":"详情"}</button></td></tr>)}</tbody></table>{!orders.filter(r=>visible(r.service+" "+r.id)).length&&<p className={css.empty}>暂无已关联的服务需求</p>}</div>{role==="ecology"&&<p className={css.note}>仅显示关联本账号的服务需求与已模拟付款订单；未付款商业订单不进入供应待办。</p>}</>}
   {tab==="aftercare"&&<><div className={css.scroll}><table><thead><tr><th>售后编号</th><th>原交易编号</th><th>类型</th><th>状态</th><th>操作</th></tr></thead><tbody>{aftercare.map(c=><tr key={c.id}><td>{c.id}</td><td>{c.orderId}</td><td>{c.kind==="refund"?"仅退款":"退货退款"}</td><td>{aftercareLabel[c.status]}</td><td><button onClick={()=>setAftercareDetail(c.id)}>{c.status==="supplier_pending"||c.status==="receipt_pending"?"去处理":"详情"}</button></td></tr>)}</tbody></table>{!aftercare.length&&<p className={css.empty}>暂无可核验的售后订单。</p>}</div>{activeCase&&<DemoAftercarePanel key={activeCase.id} organizationId={organizationId} memberId={memberId} source={activeCase.source} actor="supplier" caseId={activeCase.id}/>}</>}
   {tab==="settlements"&&<><div className={css.accountBar}><span>收款账户：{account||"未配置"}</span><button className={styles.primary} onClick={()=>accountDialog.current?.showModal()}><Settings size={16}/> 配置账户</button></div><p className={css.note}>{ledger.terms[role]?("演示售后保障期："+ledger.terms[role]!.days+" 天"):"未确认演示售后协议，暂不允许正向结算"} · 非真实打款</p><div className={css.scroll}><table><thead><tr><th>结算账单</th><th>截止时间</th><th>本期净应付</th><th>结转待抵扣</th></tr></thead><tbody>{book.statements.map(s=><tr key={s.id}><td>{s.id}</td><td>{s.cutoff}</td><td>¥{(s.payableCents/100).toFixed(2)}</td><td>¥{(s.carryOutCents/100).toFixed(2)}</td></tr>)}</tbody></table>{!book.statements.length&&<p className={css.empty}>暂无可核验的结算账单。</p>}</div><div className={css.scroll}><table><thead><tr><th>原交易编号</th><th>结算类型</th><th>金额</th><th>关联退款</th></tr></thead><tbody>{book.lines.map(l=><tr key={l.id}><td>{l.orderId}</td><td>{l.kind==="refund_adjustment"?"负向退款调整":"供货结算"}</td><td>¥{(l.amountCents/100).toFixed(2)}</td><td>{l.refundIds.join(" / ")||"—"}</td></tr>)}</tbody></table></div></>}
  </section>
  <dialog ref={dialog} className={css.dialog} onClose={()=>setDetail(null)} aria-label="供应记录详情"><header><h2>{item?.name||request?.service||purchase?.name||"供应记录"}</h2><button onClick={()=>dialog.current?.close()}>关闭</button></header>{purchase&&<><dl><dt>采购编号</dt><dd>{purchase.purchaseId}</dd><dt>原订单编号</dt><dd>{purchase.id}</dd><dt>结算金额</dt><dd>¥{(netSupplier({kind:"preferred",id:purchase.purchaseId!,storeId:purchase.storeId,originalId:purchase.id},purchase.providerPurchase!.price.supplierCents)/100).toFixed(2)}</dd><dt>状态</dt><dd>{displayPurchaseStatus(purchase)}</dd><dt>配送国家</dt><dd>{purchase.providerPurchase!.delivery.country}</dd>{purchase.trackingNumber&&<><dt>物流商 / 运单号</dt><dd>{purchase.carrier} · {purchase.trackingNumber}</dd></>}</dl>{purchaseStatusOf(purchase)==="待发货"&&!purchaseBlocked(purchase)&&<><section className={css.aftercarePanel}><h3>配送服务执行情况</h3><p>确认哪些服务已实际完成或费用已发生。未勾选项经确认后记为未发生；已完成不可撤销。</p><form key={purchase.purchaseId} onSubmit={async e=>{e.preventDefault();if(busy)return;const data=new FormData(e.currentTarget),completed=deliveryFeeKeys.filter(k=>purchase.purchaseServiceProgress?.[k]?.status==="completed"||data.has(k));setBusy(true);try{await confirmProviderPurchaseServices(organizationId,memberId,purchase.storeId,purchase.id,purchase.purchaseId!,completed);setError("");dialog.current?.close()}catch(error){setError(error instanceof Error?error.message:"服务进度保存失败");dialog.current?.close()}finally{setBusy(false)}}}>{deliveryFeeKeys.map(k=><label key={k}><span><input style={{width:"auto"}} type="checkbox" name={k} defaultChecked={purchase.purchaseServiceProgress?.[k]?.status==="completed"} disabled={purchase.purchaseServiceProgress?.[k]?.status==="completed"}/> {purchaseServiceLabels[k]}已发生</span><small>{purchase.purchaseServiceProgress?.[k]?.status==="completed"?"已完成":purchase.purchaseServiceProgress?.[k]?.status==="pending"?"未发生":"待核实"}</small></label>)}<button type="submit" disabled={busy}>确认服务进度（演示）</button></form></section><form onSubmit={async e=>{e.preventDefault();if(busy)return;setBusy(true);try{await shipProviderPurchase(organizationId,memberId,purchase.storeId,purchase.id,purchase.purchaseId!,carrier,tracking);setError("");dialog.current?.close()}catch(e){setError(e instanceof Error?e.message:"发货失败");dialog.current?.close()}finally{setBusy(false)}}}><label>物流商<input required maxLength={80} value={carrier} onChange={e=>setCarrier(e.target.value)}/></label><label>运单号<input required maxLength={100} value={tracking} onChange={e=>setTracking(e.target.value)}/></label><p>仅保存本地演示物流，不发送真实物流信息。</p><button type="submit" className={styles.primary} disabled={busy||!carrier.trim()||!tracking.trim()}>确认发货（演示）</button></form></>}</>}{item&&<><div className={css.manageGrid}>{item.image&&<button className={css.manageImage} onClick={()=>showImage(item.image,item.name)} aria-label={"放大查看"+item.name}><img src={item.image} alt={item.name}/></button>}<div><p className={css.locked}><LockKeyhole size={16}/> 当前已审核资料 · 不可直接修改</p><dl><dt>来源申请编号</dt><dd>{item.source}</dd><dt>商品 / 服务名称</dt><dd>{item.name}</dd><dt>审核来源版本</dt><dd>{item.version||"原服务审核记录"}</dd><dt>申报结算价</dt><dd>{item.price||"待核价"}</dd><dt>规格 / 交付周期</dt><dd>{item.sku}</dd><dt>状态</dt><dd>{item.status}</dd>{item.supply&&<><dt>最小起订量</dt><dd>{item.supply.moq||"—"}</dd><dt>发货周期</dt><dd>{item.supply.dispatch||"—"}</dd><dt>发货地</dt><dd>{item.supply.origin||"—"}</dd><dt>售后规则</dt><dd>{item.supply.returns||"—"}</dd></>}</dl></div></div>{item.product&&<section className={css.aftercarePanel}><h3>商品资料</h3><p>{item.product.description||"原审核记录未提供描述"}</p><p>规格数量：{item.product.skuCount} · 来源版本：{item.product.versionName}</p></section>}{!change?<button className={styles.primary} onClick={()=>{setChangeTitle(item.name);setChangePrice(item.price||"");setChange(true)}}>申请变更</button>:<section className={css.aftercarePanel}><h3>变更申请预览</h3><label>拟变更名称<input value={changeTitle} onChange={e=>setChangeTitle(e.target.value)}/></label><label>拟变更供货价<input value={changePrice} onChange={e=>setChangePrice(e.target.value)}/></label><label>拟变更资料及原因（含图片、SKU等）<textarea value={changeReason} onChange={e=>setChangeReason(e.target.value)} rows={4}/></label><p>原审核版本保持不变。当前正式变更审核服务尚未接通，本预览不提交、不修改在售资料。</p><button onClick={()=>setChange(false)}>返回当前资料</button></section>}</>}{request&&<><dl><dt>需求编号</dt><dd>{request.id}</dd><dt>状态</dt><dd>{request.status}</dd>{request.commerce&&<><dt>结算金额</dt><dd>¥{(netSupplier({kind:"ecology",id:request.id},request.commerce.price.supplierCents)/100).toFixed(2)}</dd><dt>支付状态</dt><dd>模拟支付成功</dd></>}<dt>需求</dt><dd>{request.detail||"—"}</dd><dt>地区</dt><dd>{request.region||"—"}</dd><dt>处理说明</dt><dd>{request.next}</dd></dl>{["待确认","服务中"].includes(request.status)&&<button className={styles.primary} disabled={busy} onClick={async()=>{if(busy)return;setBusy(true);try{await advanceProviderDemoRequest(organizationId,memberId,request.id,request.status);setError("");dialog.current?.close()}catch(e){setError(e instanceof Error?e.message:"处理失败");dialog.current?.close()}finally{setBusy(false)}}}>{request.status==="待确认"?"确认需求（演示）":"提交交付（演示）"}</button>}</>}</dialog>
  <dialog ref={imageDialog} className={css.photoDialog} onClose={()=>setPhoto(null)} aria-label="商品图片预览"><header><h2>{photo?.name||"商品图片"}</h2><button onClick={()=>imageDialog.current?.close()}>关闭</button></header>{photo&&<img src={photo.url} alt={photo.name}/>}</dialog>
  <dialog ref={accountDialog} className={css.dialog} aria-label="配置账户"><header><h2>配置账户</h2><button onClick={()=>accountDialog.current?.close()}>关闭</button></header><PayoutConfigurator key={role} organizationId={organizationId} memberId={memberId} namespace={"supply-"+role} current={account} onSave={saveAccount}/></dialog>
 </section>
}
