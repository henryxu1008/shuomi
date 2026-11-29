"use client";
import {useEffect,useState} from "react";
import {readDemoStoreBindings} from "../store-binding-demo";
import {readDemoOrders,type Order} from "./showcase-order-demo";
import css from "./showcase-store-center.module.css";
import tableCss from "./showcase-order-demo.module.css";

type PurchaseOrder=Order&{purchaseAmountCny?:number;purchasePayment?:{method:string;amountCny:number;paidAt:string;status:string}};
export function ShowcasePurchaseManagement({organizationId,memberId,administrator}:{organizationId:string;memberId:string;administrator:boolean}){
 const [records,setRecords]=useState<PurchaseOrder[]>([]),[names,setNames]=useState<Record<string,string>>({});
 const [source,setSource]=useState("全部来源"),[query,setQuery]=useState(""),[applied,setApplied]=useState(""),[page,setPage]=useState(1);
 useEffect(()=>{
  const refresh=()=>{
   const stores=readDemoStoreBindings(organizationId).filter(s=>!s.archived&&(administrator||s.ownerMemberId===memberId));
   setNames(Object.fromEntries(stores.map(s=>[s.id,s.name])));
   setRecords(readDemoOrders(organizationId,stores).filter(o=>stores.some(s=>s.id===o.storeId)&&Boolean(o.purchaseId)&&(o.fulfillmentSource==="硕米优选"||o.fulfillmentSource==="硕米自营")));
  };
  refresh();window.addEventListener("shuomi:demo-orders-updated",refresh);window.addEventListener("storage",refresh);
  return()=>{window.removeEventListener("shuomi:demo-orders-updated",refresh);window.removeEventListener("storage",refresh)};
 },[organizationId,memberId,administrator]);
 const visible=records.filter(o=>(source==="全部来源"||o.fulfillmentSource===source)&&[o.purchaseId,o.id,o.name,o.sku,names[o.storeId]].join(" ").toLowerCase().includes(applied.toLowerCase()));
 const pages=Math.max(1,Math.ceil(visible.length/10)),current=Math.min(page,pages);
 return <main className={css.page} data-store-center-showcase="purchases"><header className={css.header}><div><span className={css.breadcrumb}>店铺中心 / 采购管理</span><h1>采购管理</h1><p>统一查看硕米优选与硕米自营采购记录。</p></div></header>
 <section className={css.metrics}>{[["采购记录",records.length],["硕米优选",records.filter(o=>o.fulfillmentSource==="硕米优选").length],["硕米自营",records.filter(o=>o.fulfillmentSource==="硕米自营").length]].map(([label,count])=><article key={label}><span>{label}</span><strong>{count}</strong></article>)}</section>
 <section className={css.panel}><header><h2>采购列表</h2><span>共 {visible.length} 条</span></header>
 <form className={tableCss.toolbar} onSubmit={e=>{e.preventDefault();setApplied(query.trim());setPage(1)}}><select aria-label="供货来源" value={source} onChange={e=>{setSource(e.target.value);setPage(1)}}>{["全部来源","硕米优选","硕米自营"].map(v=><option key={v}>{v}</option>)}</select><input aria-label="搜索采购记录" placeholder="采购单号 / 订单号 / 商品 / SKU" value={query} onChange={e=>setQuery(e.target.value)}/><button type="button" onClick={()=>{setSource("全部来源");setQuery("");setApplied("");setPage(1)}}>重置</button><button type="submit" className={css.primary}>确认</button></form>
 <div className={css.productDataTable}><table><thead><tr><th>采购单号 / 关联订单</th><th>商品 / SKU</th><th>所属店铺</th><th>供货来源</th><th>采购金额</th><th>支付记录</th><th>履约状态</th></tr></thead><tbody>{visible.slice((current-1)*10,current*10).map(o=><tr key={o.purchaseId}><td><strong>{o.purchaseId}</strong><small className={tableCss.sub}>{o.id}</small></td><td><div className={css.productCachedIdentity}>{o.image&&<img src={o.image} alt={o.name}/>}<div><strong>{o.name}</strong><small>{o.sku}</small></div></div></td><td>{names[o.storeId]}</td><td>{o.fulfillmentSource}</td><td>{typeof o.purchaseAmountCny==="number"?"¥"+o.purchaseAmountCny.toFixed(2):"未记录"}</td><td>{o.purchasePayment?.status==="模拟支付成功"?o.purchasePayment.method+" · 模拟支付成功":"未记录"}</td><td>{["待处理","待采购 / 收货","待装箱 / 发货","物流运输中","已完成"][o.stage]||"待核对"}</td></tr>)}{!visible.length&&<tr><td colSpan={7}>暂无符合条件的采购记录</td></tr>}</tbody></table><div className={tableCss.pagination}><span>第 {current} / {pages} 页 · 每页10条</span><button type="button" disabled={current<=1} onClick={()=>setPage(current-1)}>上一页</button><button type="button" disabled={current>=pages} onClick={()=>setPage(current+1)}>下一页</button></div></div>
 </section></main>
}
