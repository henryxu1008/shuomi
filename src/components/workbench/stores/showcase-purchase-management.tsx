"use client";
import {useEffect,useState,useRef} from "react";
import {ListingRepositoryReadBoundary} from "../listing/listing-repository-boundary";
import type {ShowcaseUploadTask} from "../listing/showcase-upload-tasks";
import {DemoAftercarePanel} from "../provider-demo-aftercare-panel";
import {seedProcurementAftercareScenarios} from "../provider-demo-procurement-scenarios";
import {totalRefundableCustomerCents,deliveryTotal} from "@/lib/workbench/provider-commerce";
import {useDemoAftercare,sameSource,caseOpen,readAftercareOrder,defaultDemoReturnAddress,aftercareLabel,readAftercare,aftercareKey,type SourceRef} from "../provider-demo-aftercare";
import {Clock3,Package,Truck,CheckCircle2,Search,ClipboardList,ZoomIn,ShoppingCart,Wallet,Check,X,MapPin,XCircle} from "lucide-react";
import {CommerceDialogHost} from "../commerce-dialog-host";
import {useCommerceNavigation,type EmbeddedCommerce} from "../commerce-dialog-navigation";
import {hasDemoProcurementDebit} from "../showcase-purchases";
import {purchaseStatusOf,type PurchaseFields} from "../showcase-procurement-model";
import {readDemoStoreBindings,type DemoStoreBinding} from "../store-binding-demo";
import {readDemoOrders,deriveOrderFulfillment,type Order} from "./showcase-order-demo";
import {ShowcaseStorePicker} from "./showcase-store-picker";
import css from "./showcase-store-center.module.css";
import tableCss from "./showcase-order-demo.module.css";
import purchaseCss from "./showcase-purchase-management.module.css";

type PurchaseOrder=Order&PurchaseFields;
const statusTabs=["全部采购","待支付","待发货","运输中","已完成","售后中","已关闭"] as const;
type StatusTab=typeof statusTabs[number];
const cards=[{label:"待支付",icon:Clock3,tone:"orange"},{label:"待发货",icon:Package,tone:"purple"},{label:"运输中",icon:Truck,tone:"blue"},{label:"已完成",icon:CheckCircle2,tone:"green"},{label:"售后中",icon:ClipboardList,tone:"red"},{label:"已关闭",icon:XCircle,tone:"neutral"}] as const;
const sourceOf=(o:PurchaseOrder):SourceRef=>({kind:"preferred",id:o.purchaseId||"",storeId:o.storeId,originalId:o.id});
const money=(v:number|undefined)=>typeof v==="number"&&Number.isFinite(v)?"¥"+v.toFixed(2):"未记录";
const localDay=(v:string)=>{const d=new Date(v);if(!Number.isFinite(d.getTime()))return "";return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
const purchaseDate=(o:PurchaseOrder)=>o.purchaseCreatedAt||o.purchasePayment?.paidAt||"";
const blank={store:"全部店铺",source:"全部来源",from:"",until:"",query:""};
type PurchaseManagementProps={organizationId:string;memberId:string;administrator:boolean;embedded?:EmbeddedCommerce};
export function ShowcasePurchaseManagement(props:PurchaseManagementProps){
 return <ListingRepositoryReadBoundary organizationId={props.organizationId} memberId={props.memberId}>{observedTasks=><ShowcasePurchaseManagementContent key={JSON.stringify([props.organizationId,props.memberId])} {...props} observedTasks={observedTasks}/>}</ListingRepositoryReadBoundary>;
}
function ShowcasePurchaseManagementContent({organizationId,memberId,administrator,embedded,observedTasks}:PurchaseManagementProps&{observedTasks?:readonly ShowcaseUploadTask[]}){
 const [records,setRecords]=useState<PurchaseOrder[]>([]),[stores,setStores]=useState<DemoStoreBinding[]>([]);
 const [tab,setTab]=useState<StatusTab>("全部采购"),[draft,setDraft]=useState(blank),[applied,setApplied]=useState(blank),[page,setPage]=useState(1),[error,setError]=useState("");
 const [loaded,setLoaded]=useState(false),[storePickerOpen,setStorePickerOpen]=useState(false);
 useEffect(()=>{setStorePickerOpen(false)},[organizationId,memberId]);
 const [selected,setSelected]=useState<string|null>(embedded?.view.kind==="purchase"?embedded.view.purchaseId:null);const dialog=useRef<HTMLDialogElement>(null);
 const [actionError,setActionError]=useState("");
 const [openRequest,setOpenRequest]=useState(false),requestDialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=requestDialog.current;if(openRequest&&d&&!d.open)d.showModal();else if(!openRequest&&d?.open)d.close()},[openRequest]);
 const cases=useDemoAftercare({organizationId,memberId});
 const casesOf=(o:PurchaseOrder)=>cases.filter(c=>sameSource(c.source,sourceOf(o)));
 const statusOf=(o:PurchaseOrder)=>{const history=casesOf(o);if(history.some(caseOpen))return "售后中";const order=history.length?readAftercareOrder({organizationId,memberId},sourceOf(o)):null;return order&&totalRefundableCustomerCents(order)===0?"已关闭":purchaseStatusOf(o)};
 const [viewAftercare,setViewAftercare]=useState(false),aftercareDialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=aftercareDialog.current;if(viewAftercare&&d&&!d.open)d.showModal();else if(!viewAftercare&&d?.open)d.close()},[viewAftercare]);
 const [zoom,setZoom]=useState(false);const imageDialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=imageDialog.current;if(zoom&&d&&!d.open)d.showModal();else if(!zoom&&d?.open)d.close()},[zoom]);
 useEffect(()=>{
  const refresh=()=>{
   const accessible=readDemoStoreBindings(organizationId).filter(s=>!s.archived&&(administrator||s.ownerMemberId===memberId));
   setStores(accessible);
   const all=readDemoOrders(organizationId,accessible,observedTasks);
   const rows=all.filter(o=>accessible.some(s=>s.id===o.storeId)&&Boolean(o.purchaseId)&&(o.fulfillmentSource==="硕米优选"||o.fulfillmentSource==="硕米自营"));
   setRecords(rows);setLoaded(true);
  };
  refresh();window.addEventListener("shuomi:demo-orders-updated",refresh);window.addEventListener("storage",refresh);
  if(!embedded&&administrator&&memberId==="admin")void seedProcurementAftercareScenarios(organizationId,memberId,observedTasks).catch(e=>setActionError(e instanceof Error?e.message:"演示订单生成失败"));
  return()=>{window.removeEventListener("shuomi:demo-orders-updated",refresh);window.removeEventListener("storage",refresh)};
 },[organizationId,memberId,administrator,embedded,observedTasks]);
 const storeOf=(o:PurchaseOrder)=>stores.find(s=>s.id===o.storeId);
 const detail=records.find(o=>o.purchaseId===selected&&(!embedded||embedded.view.kind==="purchase"&&o.storeId===embedded.view.storeId));
 const local=useCommerceNavigation(detail?.purchaseId?{kind:"purchase",storeId:detail.storeId,purchaseId:detail.purchaseId}:undefined,()=>{setOpenRequest(false);setViewAftercare(false);setZoom(false);setSelected(null);setActionError("")}),nav=embedded?.navigation??local.navigation;
 useEffect(()=>{if(embedded||!loaded)return;try{const key="shuomi:purchase-detail:"+organizationId+":"+memberId;const id=sessionStorage.getItem(key);if(id&&records.some(o=>o.purchaseId===id)){sessionStorage.removeItem(key);setSelected(id);setActionError("")}}catch{}},[loaded,records,organizationId,memberId]);
 useEffect(()=>{const d=dialog.current,show=Boolean(selected&&(detail||embedded&&loaded)&&!local.view);if(show&&d&&!d.open)d.showModal();else if(!show&&d?.open)d.close()},[selected,detail,loaded,local.view]);
 const close=()=>{setOpenRequest(false);setViewAftercare(false);setZoom(false);dialog.current?.close();nav.close()};
 const relatedOrder=(o:PurchaseOrder)=>nav.open({kind:"order",storeId:o.storeId,orderId:o.id});
 const resume=(o:PurchaseOrder)=>{const store=storeOf(o);if(!store||!o.supplyProductId||!o.supplySkuId){setActionError("采购关联商品或店铺不可用");return}if(o.fulfillmentSource!=="硕米优选"){setActionError("硕米自营支付接口待接入。");return}nav.open({kind:"market",intent:{orderId:o.id,storeId:o.storeId,productId:o.supplyProductId,skuId:o.supplySkuId,quantity:o.purchaseCost?.quantity??1,pendingPurchaseId:o.purchaseId,source:o.fulfillmentSource,org:organizationId,member:memberId,storeName:store.name,region:store.region,destinationCountry:store.region.replace(/站$/,""),orderAmount:o.amount,orderCreated:o.created}})};
 const changeStatus=async(o:PurchaseOrder,next:"已关闭"|"已完成")=>{
  setActionError("");
  try{const store=storeOf(o);if(!store)throw Error("无权操作该采购单");const key="shuomi:demo-orders:"+organizationId+":"+o.storeId;if(!navigator.locks?.request)throw Error("浏览器不支持安全的演示写入");await navigator.locks.request(aftercareKey+":write",()=>navigator.locks.request(key+":write",()=>{const rows=JSON.parse(localStorage.getItem(key)||"[]") as PurchaseOrder[];const fresh=rows.find(r=>r.id===o.id&&r.purchaseId===o.purchaseId);if(!fresh)throw Error("采购单不存在");const before=purchaseStatusOf(fresh);if(next==="已关闭"&&fresh.purchaseId&&hasDemoProcurementDebit(organizationId,fresh.storeId,fresh.purchaseId))throw Error("采购单已有钱包扣款凭证，请继续钱包支付完成原交易，不可取消");if(readAftercare({organizationId,memberId}).some(c=>sameSource(c.source,sourceOf(fresh))&&caseOpen(c)))throw Error("售后处理中，暂停履约状态变更");if(next==="已关闭"?before!=="待支付":before!=="运输中")throw Error("当前状态不允许该操作");const now=new Date().toISOString();if(next==="已完成"&&(fresh.stage!==3||!fresh.trackingNumber||deriveOrderFulfillment(organizationId,memberId,fresh,readAftercare({organizationId,memberId}),observedTasks).issues.length))throw Error("物流记录不完整或存在履约异常，请先处理");const patch=next==="已完成"?{stage:4,purchaseCompletedAt:now,deliveredAt:now}:{};localStorage.setItem(key,JSON.stringify(rows.map(r=>r.id===fresh.id?{...r,...patch,purchaseStatus:next}:r)));window.dispatchEvent(new Event("shuomi:demo-orders-updated"))}));}catch(e){setActionError(e instanceof Error?e.message:"保存失败")}
 };
 const base=records.filter(o=>{
  const date=localDay(purchaseDate(o)),store=storeOf(o);
  return (applied.store==="全部店铺"||o.storeId===applied.store)&&(applied.source==="全部来源"||o.fulfillmentSource===applied.source)&&(!applied.from||Boolean(date)&&date>=applied.from)&&(!applied.until||Boolean(date)&&date<=applied.until)&&[o.purchaseId,o.id,o.name,o.sku,store?.name,o.fulfillmentSource].join(" ").toLowerCase().includes(applied.query.toLowerCase());
 });
 const visible=base.filter(o=>tab==="全部采购"||statusOf(o)===tab).sort((a,b)=>purchaseDate(b).localeCompare(purchaseDate(a))||String(a.purchaseId).localeCompare(String(b.purchaseId)));
 const pages=Math.max(1,Math.ceil(visible.length/10)),current=Math.min(page,pages);
 const chooseTab=(value:StatusTab)=>{setTab(value);setPage(1)};
 const reset=()=>{setDraft(blank);setApplied(blank);chooseTab("全部采购");setError("")};
 const update=(key:keyof typeof blank,value:string)=>setDraft(old=>({...old,[key]:value}));
 const apply=()=>{if(draft.from&&draft.until&&draft.from>draft.until){setError("开始日期不能晚于结束日期");return}setError("");setApplied({...draft,query:draft.query.trim()});setPage(1)};
 return <div className={css.page+" "+purchaseCss.page+(embedded?" "+css.commerceEmbedded:"")} data-store-center-showcase={embedded?undefined:"purchases"}>
 {!embedded&&<><header className={css.header}><div><span className={css.breadcrumb}>店铺中心 / 采购管理</span><h1>采购管理</h1><p>统一管理硕米优选与硕米自营采购、支付及供货履约记录。</p></div></header>
 <section className={purchaseCss.metrics} aria-label="采购状态统计">{cards.map(({label,icon:Icon,tone})=><button type="button" key={label} data-tone={tone} aria-pressed={tab===label} onClick={()=>chooseTab(tab===label?"全部采购":label)}><span className={purchaseCss.metricIcon}><Icon size={23}/></span><span className={purchaseCss.metricText}><span>{label}</span><strong>{base.filter(o=>statusOf(o)===label).length}</strong></span></button>)}</section>
 <section className={css.panel+" "+purchaseCss.panel}>
 <nav className={purchaseCss.tabs} aria-label="采购状态">{statusTabs.map(t=><button key={t} type="button" aria-pressed={tab===t} onClick={()=>chooseTab(t)}>{t}<span>{t==="全部采购"?base.length:base.filter(o=>statusOf(o)===t).length}</span></button>)}</nav>
 <form className={purchaseCss.filters} onSubmit={e=>{e.preventDefault();apply()}}>
 <button type="button" className={purchaseCss.storePickerTrigger} aria-haspopup="dialog" aria-expanded={storePickerOpen} onClick={()=>setStorePickerOpen(true)} title={draft.store==="全部店铺"?"切换店铺":stores.find(s=>s.id===draft.store)?.name||"店铺不可用"}>{draft.store==="全部店铺"?"切换店铺":stores.find(s=>s.id===draft.store)?.name||"店铺不可用"}</button>
 <select aria-label="供货来源" value={draft.source} onChange={e=>update("source",e.target.value)}>{["全部来源","硕米优选","硕米自营"].map(v=><option key={v}>{v}</option>)}</select>
 <div className={purchaseCss.dateRange}><input type="date" aria-label="采购开始日期" value={draft.from} onChange={e=>update("from",e.target.value)}/><span>至</span><input type="date" aria-label="采购结束日期" value={draft.until} onChange={e=>update("until",e.target.value)}/></div>
 <label className={purchaseCss.search}><Search size={17}/><input aria-label="搜索采购记录" placeholder="采购单号 / 订单号 / 商品 / SKU" value={draft.query} onChange={e=>update("query",e.target.value)}/></label>
 <button type="button" onClick={reset}>重置</button><button type="submit" className={css.primary}>确认</button>
 </form>{error&&<p role="alert" className={purchaseCss.error}>{error}</p>}
 <header className={purchaseCss.listHead}><h2>采购列表</h2><span>共 {visible.length} 条</span></header>
 <div className={css.productDataTable+" "+purchaseCss.table}><table><thead><tr><th>采购单号 / 采购时间</th><th>商品 / SKU</th><th>关联销售订单</th><th>所属店铺 / 站点</th><th>供货来源</th><th>采购金额</th><th>支付记录</th><th>采购状态</th><th>操作</th></tr></thead><tbody>
 {visible.slice((current-1)*10,current*10).map(o=>{const store=storeOf(o),status=statusOf(o);return <tr key={o.storeId+":"+o.purchaseId}><td><strong title={o.purchaseId}>{o.purchaseId}</strong><small className={tableCss.sub}>{purchaseDate(o)?new Date(purchaseDate(o)).toLocaleString("zh-CN",{hour12:false}):"时间未记录"}</small></td><td><div className={css.productCachedIdentity}>{o.image?<img src={o.image} alt={o.name} loading="lazy"/>:<span className={purchaseCss.placeholder}><Package size={20}/></span>}<div><strong>{o.name}</strong><small>{o.sku}</small></div></div></td><td>{o.id}</td><td><strong>{store?.name||"未记录"}</strong><small className={tableCss.sub}>{store?.platform} · {store?.region}</small></td><td>{o.fulfillmentSource}</td><td className={purchaseCss.amount}>{money(o.purchaseAmountCny??o.purchasePayment?.amountCny)}</td><td>{o.purchasePayment?.status==="模拟支付成功"?<><strong>{o.purchasePayment.method}</strong><small className={tableCss.sub}>模拟支付成功</small></>:"未记录"}</td><td><span className={purchaseCss.status} data-status={status}>{status}</span></td><td><button type="button" className={purchaseCss.viewButton} onClick={()=>{setSelected(o.purchaseId||null);setActionError("")}}>查看详情</button></td></tr>})}
 {!visible.length&&<tr><td colSpan={9}><div className={purchaseCss.empty}><ClipboardList size={28}/><strong>{loaded?"暂无符合条件的采购记录":"正在读取采购记录"}</strong><span>{loaded?"可调整筛选条件，或从订单履约发起采购。":""}</span></div></td></tr>}
 </tbody></table></div>
 <div className={tableCss.pagination+" "+purchaseCss.pagination}><span>共 {visible.length} 条 · 每页10条 · 第 {current} / {pages} 页</span><button type="button" disabled={current<=1} onClick={()=>setPage(current-1)}>上一页</button><button type="button" disabled={current>=pages} onClick={()=>setPage(current+1)}>下一页</button></div>
 </section>{storePickerOpen&&<ShowcaseStorePicker stores={stores} selectedId={draft.store==="全部店铺"?"":draft.store} title="切换店铺" allowAll allDescription="查看当前账号有权限的全部店铺采购" onSelect={id=>update("store",id||"全部店铺")} onClose={()=>setStorePickerOpen(false)}/>}</>}
 <dialog ref={dialog} className={purchaseCss.detail} aria-label="采购详情" onCancel={e=>{e.preventDefault();if(embedded&&nav.canBack)nav.back();else close()}} onClick={e=>{if(e.target===e.currentTarget)close()}}>{embedded&&loaded&&!detail&&<><header><h2>采购单详情</h2><button type="button" onClick={close}>关闭</button></header><p role="alert">关联采购单不存在或当前账号无权查看。</p></>}{detail&&<div className={purchaseCss.detailBody}>
 <header className={purchaseCss.detailTitle}><h2><ShoppingCart size={21}/>采购单详情</h2><div>{embedded&&nav.canBack&&<button type="button" onClick={nav.back}>返回上一级</button>}<button type="button" onClick={close}>关闭</button></div></header>
 <section className={purchaseCss.overview}><div className={purchaseCss.detailHead}><strong>{detail.purchaseId}</strong><span className={purchaseCss.status} data-status={statusOf(detail)}>{statusOf(detail)}</span></div><dl className={purchaseCss.facts}>{[["关联销售订单",detail.id],["所属店铺",storeOf(detail)?.name],["平台 / 站点",[storeOf(detail)?.platform,storeOf(detail)?.region].filter(Boolean).join(" · ")],["供货来源",detail.fulfillmentSource],["供应商",detail.purchaseSupplier],["采购时间",purchaseDate(detail)?new Date(purchaseDate(detail)).toLocaleString("zh-CN",{hour12:false}):"未记录"]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v||"未记录"}</dd></div>)}</dl></section>
 <div className={purchaseCss.detailColumns}><div className={purchaseCss.detailLeft}>
 <section className={purchaseCss.detailSection}><h3><Package size={18}/>商品及配送信息</h3><div className={purchaseCss.productPreview}>{detail.image?<button type="button" className={purchaseCss.zoomThumb} aria-label="放大商品图片" onClick={()=>setZoom(true)}><img src={detail.image} alt={detail.name}/><span><ZoomIn size={15}/>放大</span></button>:<span className={purchaseCss.placeholder}><Package size={22}/></span>}<div><strong>{detail.name}</strong><small>SKU：{detail.sku}</small><small>数量：{detail.purchaseCost?.quantity??1} 件 · 配送国家：{detail.purchaseCost?.country||storeOf(detail)?.region.replace(/站$/,"")||"未记录"}</small></div></div></section>
 <section className={purchaseCss.detailSection}><h3><Wallet size={18}/>采购费用及支付</h3><dl className={purchaseCss.costRows}>{(detail.purchaseCost?[["商品供货价",money(detail.purchaseCost.supplyPrice*detail.purchaseCost.quantity)],["质检 / 打包 / 贴标",money((detail.purchaseCost.inspection+detail.purchaseCost.packing+detail.purchaseCost.labeling)*detail.purchaseCost.quantity)],["国际运费",money(detail.purchaseCost.freight*detail.purchaseCost.quantity)]]:[]).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}<div className={purchaseCss.totalRow}><dt>采购金额</dt><dd>{money(detail.purchaseAmountCny)}</dd></div>{casesOf(detail).some(c=>c.status==="completed")&&(()=>{const total=casesOf(detail).filter(c=>c.status==="completed").reduce((n,c)=>n+(c.approvedCents??0)+deliveryTotal(c.approvedDelivery),0);return <><div><dt>累计退款</dt><dd>{money(total/100)}</dd></div><div><dt>实际净支付</dt><dd>{money((detail.purchaseAmountCny??0)-total/100)}</dd></div></>})()}</dl><dl className={purchaseCss.costRows}>{[["支付方式",detail.purchasePayment?.method||"未支付"],["支付状态",detail.purchasePayment?.status||"未支付"],["支付时间",detail.purchasePayment?.paidAt?new Date(detail.purchasePayment.paidAt).toLocaleString("zh-CN",{hour12:false}):"未支付"]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>
 </div><section className={purchaseCss.detailSection+" "+purchaseCss.fulfillment}><h3><Truck size={18}/>采购履约进度</h3>
 <ol className={purchaseCss.progress}>{[{label:"采购下单",done:Boolean(detail.purchaseId),at:purchaseDate(detail)},{label:"待发货",done:Boolean(detail.purchasePayment),at:detail.purchasePayment?.paidAt},{label:"运输中",done:Boolean(detail.shippedAt),at:detail.shippedAt},{label:"已完成",done:purchaseStatusOf(detail)==="已完成",at:detail.purchaseCompletedAt}].map((step,i)=>{const state=purchaseStatusOf(detail);const active=state==="待支付"?0:state==="待发货"?1:state==="运输中"?2:state==="已完成"?3:-1;return <li key={step.label} data-done={step.done} data-active={active===i}><span className={purchaseCss.stepDot}>{step.done&&active!==i?<Check size={15}/>:active===i?<span/>:null}</span><strong>{step.label}</strong>{step.at&&<small>{new Date(step.at).toLocaleDateString("zh-CN")}</small>}</li>})}</ol>
 <dl className={purchaseCss.logisticsRows}>{[["当前状态",statusOf(detail)],["物流商",detail.carrier||"未发货"],["运单号",detail.trackingNumber||"未发货"],["发货时间",detail.shippedAt?new Date(detail.shippedAt).toLocaleString("zh-CN",{hour12:false}):"未发货"],["完成时间",detail.purchaseCompletedAt?new Date(detail.purchaseCompletedAt).toLocaleString("zh-CN",{hour12:false}):"未完成"],["平台同步",detail.platformSync||"尚未同步"]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{k==="当前状态"?<span className={purchaseCss.status} data-status={v}>{v}</span>:v}</dd></div>)}</dl>
 {(()=>{const history=casesOf(detail),latest=history.find(caseOpen)??history.at(-1),confirmed=latest?.kind==="return_refund"&&latest.returnAddress?latest.returnAddress:undefined,addr=confirmed??defaultDemoReturnAddress({organizationId,memberId},sourceOf(detail));return <section className={purchaseCss.returnCard} aria-label={confirmed?"退货处理信息":"默认退货地址"}><h3><MapPin size={17}/>{confirmed?"退货处理信息":"默认退货地址"}</h3>{addr?<dl className={purchaseCss.returnFacts}><div><dt>收件人</dt><dd>{addr.recipient}</dd></div><div><dt>联系电话</dt><dd>{addr.phone}</dd></div><div><dt>退货地址</dt><dd>{addr.address}</dd></div>{addr.instructions&&<div><dt>备注</dt><dd>{addr.instructions}</dd></div>}{confirmed&&latest&&<><div><dt>退货状态</dt><dd>{aftercareLabel[latest.status]}</dd></div>{latest.tracking&&<><div><dt>退货物流</dt><dd>{latest.returnCarrier||"未记录"}</dd></div><div><dt>退货运单</dt><dd>{latest.tracking}</dd></div></>}</>}</dl>:<p>该商品尚未配置默认退货地址，请在售后审核通过后确认。</p>}<small>{confirmed?latest?.status==="return_pending"?"供货商已确认退货地址，请按售后要求寄回。":"已确认的本次售后地址，仅用于该售后记录。":purchaseStatusOf(detail)==="待发货"?"当前未发货，申请退款通常无需退货。":"请先申请售后，供货商确认后再寄回。"} 所有地址均为演示数据。</small></section>})()}
 
 </section></div>
 {!detail.providerPurchase&&detail.purchasePayment&&<p className={purchaseCss.error}>历史演示采购缺少可核验的成交及供货结算快照，暂不支持退款；请使用新版采购流程验证售后。</p>}{actionError&&<p role="alert">{actionError}</p>}<footer className={purchaseCss.detailFooter}><small>演示采购记录，不产生真实支付、发货或平台回传。</small><div><button type="button" onClick={()=>relatedOrder(detail)}>查看订单</button>{detail.providerPurchase&&detail.purchaseId&&(()=>{const order=readAftercareOrder({organizationId,memberId},sourceOf(detail)),history=casesOf(detail),active=history.find(caseOpen);if(!order)return null;return <>{history.length>0&&<button type="button" className={active||totalRefundableCustomerCents(order)===0?css.primary:undefined} onClick={()=>setViewAftercare(true)}>{active?"查看售后": "查看售后结果"}</button>}{!active&&totalRefundableCustomerCents(order)>0&&["待发货","运输中","已完成"].includes(purchaseStatusOf(detail))&&<button type="button" className={css.primary} onClick={()=>setOpenRequest(true)}>{purchaseStatusOf(detail)==="运输中"?"申请售后":"申请退款"}</button>}</>})()}{statusOf(detail)==="待支付"&&<><button type="button" onClick={()=>changeStatus(detail,"已关闭")}>取消采购</button>{detail.fulfillmentSource==="硕米优选"&&<button type="button" className={css.primary} onClick={()=>resume(detail)}>去支付</button>}</>}{statusOf(detail)==="运输中"&&<button type="button" className={css.primary} onClick={()=>changeStatus(detail,"已完成")}>模拟签收完成</button>}</div></footer>
 </div>}</dialog>
 <dialog ref={aftercareDialog} className={purchaseCss.requestDialog} aria-label="售后详情" onCancel={e=>{e.preventDefault();setViewAftercare(false)}}>{viewAftercare&&detail&&<><header><h2>售后详情</h2><button type="button" aria-label="关闭售后详情" onClick={()=>setViewAftercare(false)}><X size={18}/></button></header><DemoAftercarePanel key={detail.purchaseId} organizationId={organizationId} memberId={memberId} source={sourceOf(detail)} actor="buyer" compact/><footer className={purchaseCss.detailFooter}><button type="button" onClick={()=>setViewAftercare(false)}>关闭</button></footer></>}</dialog>
 <dialog ref={requestDialog} className={purchaseCss.requestDialog} aria-label={detail&&purchaseStatusOf(detail)==="运输中"?"申请售后":"申请退款"} onCancel={e=>{e.preventDefault();setOpenRequest(false)}}>{openRequest&&detail&&<><header><h2>{purchaseStatusOf(detail)==="运输中"?"申请售后":"申请退款"}</h2><button type="button" aria-label="关闭退款申请" onClick={()=>setOpenRequest(false)}><X size={18}/></button></header><DemoAftercarePanel key={detail.purchaseId} organizationId={organizationId} memberId={memberId} source={sourceOf(detail)} actor="buyer" requestOnly unshipped={purchaseStatusOf(detail)==="待发货"} onRequestClose={()=>setOpenRequest(false)}/></>}</dialog>
 <dialog ref={imageDialog} className={purchaseCss.imageDialog} aria-label="商品原图预览" onCancel={e=>{e.preventDefault();setZoom(false)}} onClick={e=>{if(e.target===e.currentTarget)setZoom(false)}}>{zoom&&detail?.image&&<><header><strong>{detail.name} · {detail.sku}</strong><button type="button" aria-label="关闭图片预览" onClick={()=>setZoom(false)}><X size={20}/></button></header><img src={detail.image} alt={detail.name+" 原图"}/></>}</dialog>
 {!embedded&&local.view&&<CommerceDialogHost organizationId={organizationId} memberId={memberId} view={local.view} navigation={local.navigation}/>}
 </div>
}
