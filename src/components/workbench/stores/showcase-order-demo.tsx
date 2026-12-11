"use client";
import {ListingRepositoryReadBoundary} from "../listing/listing-repository-boundary";
import {useEffect,useRef,useState} from "react";
import {seedProcurementAftercareScenarios} from "../provider-demo-procurement-scenarios";
import {useDemoAftercare,readAftercare,sameSource,caseOpen,readAftercareOrder,aftercareKey,type SourceRef} from "../provider-demo-aftercare";
import {totalRefundableCustomerCents} from "@/lib/workbench/provider-commerce";
import {Truck,ClipboardList,Package,CheckCircle2,RotateCcw,XCircle} from "lucide-react";
import type {DemoStoreBinding} from "../store-binding-demo";
import {buildAdminStoreSyncDemo,readStoreProductSnapshot} from "./store-product-snapshot-demo";
import {readShowcaseUploadTasks,type ShowcaseUploadTask} from "../listing/showcase-upload-tasks";
import {apparelDemoEntries,apparelDemoTime} from "../showcase-apparel-sales-demo";
import {readDemoCollectionBatches} from "../showcase-collection-batches";
import css from "./showcase-store-center.module.css";
import {enrichApparelPurchase,linkHistoricalApparelDemo,purchaseStatusOf,type PurchaseFields} from "../showcase-procurement-model";
import orderCss from "./showcase-order-demo.module.css";
import {CommerceDialogHost} from "../commerce-dialog-host";
import {useCommerceNavigation,type EmbeddedCommerce} from "../commerce-dialog-navigation";
export type Order=PurchaseFields&{id:string;storeId:string;productId:string;sku:string;name:string;image?:string;origin:string;amount:string;created:string;stage:number;fulfillmentSource?:"硕米自营"|"硕米优选"|"商家自行供货";supplyProductId?:string;supplySkuId?:string;carrier?:string;trackingNumber?:string;shippedAt?:string;platformSync?:"模拟同步成功"|"待同步"|"模拟同步失败";deliveredAt?:string;platformOrderClosed?:boolean;platformOrderStatus?:PlatformOrderStatus;fulfillmentIssue?:{kind:"采购异常"|"发货异常"|"物流异常"|"同步异常"|"订单异常";reason:string};purchaseId?:string;demoSaleSync?:{kind:"SHEIN_DEMO";listingReceiptId:string;syncedAt:string}};
const stages=["待采购","待支付","待发货","运输中","已完成","售后中","已关闭"] as const;
export type FulfillmentStatus=typeof stages[number];
export type FulfillmentIssue={kind:NonNullable<Order["fulfillmentIssue"]>["kind"];reason:string;action:"retry"|"purchase"|"detail"};
const platformStatuses=["待发货","运输中","已完成","售后中","已关闭"] as const;
export type PlatformOrderStatus=typeof platformStatuses[number];
/** Card-only platform projection. The independent normalized platform status,
 * when supplied, wins. Legacy demo orders use simulated platform events, not
 * purchase statuses, payment, supplier refunds or procurement aftercare. */
export function platformOrderStatusOf(o:Order):PlatformOrderStatus{
 if(o.platformOrderClosed)return "已关闭";
 if(o.platformOrderStatus&&platformStatuses.includes(o.platformOrderStatus))return o.platformOrderStatus;
 // Store 02's original seeded orders model platform stages directly; newer
 // shipments require a successful simulated platform sync.
 const legacyPlatformFixture=o.storeId==="SIM-ADMIN-02"&&/^SIM-ORDER-02-00[1-6]$/.test(o.id)&&!o.platformSync;
 if(o.platformSync==="模拟同步成功"||legacyPlatformFixture){
  if(o.stage>=4)return "已完成";
  if(o.stage>=3)return "运输中";
 }
 return "待发货";
}
const statusCards=[{label:"全部订单",value:"全部状态",icon:ClipboardList,tone:"purple"},{label:"待发货",value:"待发货",icon:Package,tone:"purple"},{label:"运输中",value:"运输中",icon:Truck,tone:"blue"},{label:"已完成",value:"已完成",icon:CheckCircle2,tone:"green"},{label:"售后中",value:"售后中",icon:RotateCcw,tone:"orange"},{label:"已关闭",value:"已关闭",icon:XCircle,tone:"neutral"}] as const;
function supplyFor(org:string,o:Order,observedTasks?:readonly ShowcaseUploadTask[]):{source:"硕米自营"|"硕米优选"|"商家自行供货";productId?:string;skuId?:string}{
 if(o.fulfillmentSource)return {source:o.fulfillmentSource,productId:o.supplyProductId,skuId:o.supplySkuId};
 if(o.origin!=="shuomi")return {source:"商家自行供货"};
 // Listing attribution is not supply provenance. Only exact task/product/SKU lineage qualifies.
 const task=(observedTasks===undefined?readShowcaseUploadTasks(org,"admin"):observedTasks.filter(t=>t.organizationId===org)).find(t=>t.storeId===o.storeId&&t.demoSubmission?.simulatedPlatformProductId===o.productId&&t.productIds.length===1);
 const batch=task&&readDemoCollectionBatches(org,"admin").find(b=>b.id===task.batchId);
 const p=batch?.products.find(p=>task?.productIds.includes(p.id));
 if(p?.supplyProductId&&p.supplySkuId&&batch?.source==="硕米优选")return {source:"硕米优选",productId:p.supplyProductId,skuId:p.supplySkuId};
 return {source:"商家自行供货"};
}
/** Shared order projection; a procurement refund never cancels the external sale. */
export function deriveOrderFulfillment(org:string,member:string,o:Order,aftercare:ReturnType<typeof useDemoAftercare>,observedTasks?:readonly ShowcaseUploadTask[]){
 const supply=supplyFor(org,o,observedTasks?.filter(task=>task.memberId===member)),preferred=supply.source!=="商家自行供货";
 const source:SourceRef={kind:"preferred",id:o.purchaseId||"",storeId:o.storeId,originalId:o.id};
 const cases=o.purchaseId?aftercare.filter(c=>sameSource(c.source,source)):[];
 const active=cases.some(caseOpen),net=cases.length?readAftercareOrder({organizationId:org,memberId:member},source):null;
 const refunded=Boolean(net&&totalRefundableCustomerCents(net)===0),purchase=o.purchaseId?purchaseStatusOf(o):null;
 const dispatched=o.stage>=3||Boolean(o.shippedAt)||purchase==="运输中"||purchase==="已完成";
 const base:FulfillmentStatus=o.platformOrderClosed?"已关闭":o.stage>=4||purchase==="已完成"?"已完成":dispatched?"运输中":!preferred?"待发货":purchase==="待支付"?"待支付":purchase==="待发货"&&!refunded?"待发货":"待采购";
 const status:FulfillmentStatus=active&&!o.platformOrderClosed?"售后中":base;
 const issues:FulfillmentIssue[]=[];
 const add=(kind:FulfillmentIssue["kind"],reason:string,action:FulfillmentIssue["action"]="detail")=>{if(!issues.some(x=>x.kind===kind&&x.reason===reason))issues.push({kind,reason,action})};
 if(o.fulfillmentIssue?.reason)add(o.fulfillmentIssue.kind,o.fulfillmentIssue.reason);
 if(!o.platformOrderClosed){
  if(refunded&&!active&&base!=="已完成")add("订单异常","采购可退金额已退完，销售订单尚未关闭，请核实平台订单或重新安排供货。","purchase");
  if(!dispatched&&!active&&preferred&&(!supply.productId||!supply.skuId))add("采购异常","缺少可核验的供货商品或 SKU，请核对商品供货来源。");
  if(!dispatched&&!active&&supply.source==="硕米自营")add("采购异常","硕米自营采购服务未接入，需核实供货安排。");
  if(dispatched&&(!o.carrier?.trim()||!o.trackingNumber?.trim()||!o.shippedAt))add("物流异常","订单已进入发货阶段，但缺少完整的物流商、运单或发货时间。");
  if(dispatched&&o.carrier?.trim()&&o.trackingNumber?.trim()&&o.shippedAt&&o.platformSync!=="模拟同步成功")add("同步异常",o.platformSync==="模拟同步失败"?"物流信息模拟回传失败，可重新同步。":"物流信息尚未确认平台同步，可重新同步。","retry");
  if(preferred&&o.purchaseId&&((purchase==="已完成"&&o.stage!==4)||(purchase==="运输中"&&o.stage<3)||(o.stage>=3&&purchase==="待发货")))add("订单异常","采购与销售订单履约状态不一致，请核对关联采购单。","purchase");
 }else if(dispatched)add("订单异常","销售订单已关闭但存在发货记录，请核实物流及售后。");
 return {base,status,purchaseStatus:active?"售后中":refunded?"已关闭":purchase??"未采购",issues,supply,refunded,pending:!active&&!issues.length&&["待采购","待支付","待发货"].includes(status)};
}
const targetIds=["SIM-SHEIN-ADMIN-01-B0CFPJYX7P","SIM-SHEIN-ADMIN-01-MERCHANT-0001"];
function readOriginalOrders(org:string,stores:DemoStoreBinding[],observedTasks?:readonly ShowcaseUploadTask[]):Order[]{
 if(typeof window==="undefined"||org!=="SM-ENT-000001"||!stores.some(s=>s.id==="SIM-ADMIN-01"&&s.platformStoreId==="SIM-SHEIN-ADMIN-01"))return [];
 const key="shuomi:demo-orders:"+org+":SIM-ADMIN-01";
 try{const raw=localStorage.getItem(key);if(raw){const parsed=JSON.parse(raw);if(Array.isArray(parsed)&&parsed.every(o=>o.storeId==="SIM-ADMIN-01"))return parsed}}
 catch{}
 const snapshot=observedTasks===undefined?readStoreProductSnapshot(org,"SIM-ADMIN-01","SIM-SHEIN-ADMIN-01")??buildAdminStoreSyncDemo(org,"SIM-ADMIN-01","SIM-SHEIN-ADMIN-01"):buildAdminStoreSyncDemo(org,"SIM-ADMIN-01","SIM-SHEIN-ADMIN-01",observedTasks);
 const rows=targetIds.map(id=>snapshot?.rows.find(r=>r.platformProductId===id&&(observedTasks===undefined||r.platformStatus==="模拟已上架")));
 if(!rows.every(Boolean))return [];
 const orders=rows.flatMap((r,i)=>[0,1].map(j=>({id:"SIM-ORDER-20261127-"+String(i*2+j+1).padStart(3,"0"),storeId:"SIM-ADMIN-01",productId:r!.platformProductId,sku:r!.sku,name:r!.name,image:r!.imageUrl,origin:r!.origin,amount:r!.price??"未记录",created:"2026-11-27T"+(i===0?"08":"09")+":"+(j===0?"10":"25")+":00Z",stage:0})));
 try{localStorage.setItem(key,JSON.stringify(orders))}catch{}
 return orders;
}
export function readDemoOrders(org:string,stores:DemoStoreBinding[],observedTasks?:readonly ShowcaseUploadTask[]):Order[]{
 const original=readOriginalOrders(org,stores,observedTasks);
 if(typeof window==="undefined"||org!=="SM-ENT-000001")return original;
 const extra=stores.filter(s=>["SIM-ADMIN-02","SIM-ADMIN-03"].includes(s.id)&&s.platformStoreId==="SIM-SHEIN-ADMIN-"+s.id.slice(-2)).flatMap(s=>{
 const key="shuomi:demo-orders:"+org+":"+s.id;
 try{const saved=JSON.parse(localStorage.getItem(key)||"null");if(Array.isArray(saved)&&saved.every(o=>o.storeId===s.id))return saved as Order[]}catch{}
 const snapshot=observedTasks===undefined?readStoreProductSnapshot(org,s.id,s.platformStoreId!)??buildAdminStoreSyncDemo(org,s.id,s.platformStoreId!):buildAdminStoreSyncDemo(org,s.id,s.platformStoreId!,observedTasks);
 const p=snapshot?.rows.find(r=>r.origin==="merchant");if(!p)return [];
 const rows:Order[]=Array.from({length:s.id.endsWith("02")?6:2},(_,i)=>({id:"SIM-ORDER-"+s.id.slice(-2)+"-"+String(i+1).padStart(3,"0"),storeId:s.id,productId:p.platformProductId,sku:p.sku,name:p.name,image:p.imageUrl,origin:p.origin,amount:p.price??"未记录",created:"2026-11-"+(24+i%4)+"T09:00:00Z",stage:s.id.endsWith("02")?i%5:0}));
 try{localStorage.setItem(key,JSON.stringify(rows))}catch{}return rows;
 });const all=[...original,...extra];
 for(const e of apparelDemoEntries(org).filter(e=>stores.some(s=>s.id===e.store.id))){
  const snapshot=buildAdminStoreSyncDemo(org,e.store.id,e.store.platformStoreId!,observedTasks);
  const row=snapshot?.rows.find(r=>r.platformProductId===e.platformProductId);
  if(!row&&observedTasks===undefined)continue;
  const key="shuomi:demo-orders:"+org+":"+e.store.id;
  let saved:Order[]=[];try{const raw=JSON.parse(localStorage.getItem(key)||"[]");if(Array.isArray(raw))saved=raw.filter(o=>o.storeId===e.store.id)}catch{}
  const additions:Order[]=row?.platformStatus==="模拟已上架"?e.plan.stages.map((stage,i):Order=>{
   const sku=e.product.skus[i%e.product.skus.length];
   const id="SIM-APPAREL-ORDER-"+e.store.id.slice(-2)+"-"+String(i+1).padStart(3,"0");
   return {id,storeId:e.store.id,productId:e.platformProductId,sku:sku.id,name:e.product.name,image:sku.images?.[0],origin:"shuomi",amount:e.plan.price,created:apparelDemoTime,stage,fulfillmentSource:"硕米优选",supplyProductId:e.product.id,supplySkuId:sku.id,...(stage>=2?{purchaseId:"SIM-PURCHASE-"+id}:{}),...(stage>=3?{carrier:"演示物流",trackingNumber:"SIM-TRACK-"+id,shippedAt:apparelDemoTime,platformSync:"模拟同步成功" as const}:{})};
  }).filter(x=>!saved.some(y=>y.id===x.id)):[];
  const country=e.store.region.replace(/站$/,"");const merged=[...saved,...additions].map(o=>linkHistoricalApparelDemo(enrichApparelPurchase(o,country),org,e.store.ownerMemberId,country));try{if(JSON.stringify(saved)!==JSON.stringify(merged))localStorage.setItem(key,JSON.stringify(merged))}catch{}
  for(const item of merged){const index=all.findIndex(x=>x.id===item.id);if(index<0)all.push(item);else all[index]=item;}
 }
 return all;
}
type ShowcaseOrderDemoProps={organizationId:string;memberId:string;stores:DemoStoreBinding[];onStores:()=>void;onPurchase:(path:string)=>void;embedded?:EmbeddedCommerce;storeFilter?:string};
export function ShowcaseOrderDemo(props:ShowcaseOrderDemoProps){
 return <ListingRepositoryReadBoundary organizationId={props.organizationId} memberId={props.memberId}>{observedTasks=><ShowcaseOrderDemoContent key={JSON.stringify([props.organizationId,props.memberId])} {...props} observedTasks={observedTasks}/>}</ListingRepositoryReadBoundary>;
}
function ShowcaseOrderDemoContent({organizationId,memberId,stores,onStores,onPurchase,embedded,storeFilter="",observedTasks}:ShowcaseOrderDemoProps&{observedTasks?:readonly ShowcaseUploadTask[]}){
 const [orders,setOrders]=useState<Order[]>(()=>readDemoOrders(organizationId,stores,observedTasks)),[query,setQuery]=useState(""),[search,setSearch]=useState(""),[filter,setFilter]=useState("全部状态"),[selected,setSelected]=useState<string|null>(embedded?.view.kind==="order"?embedded.view.orderId:null),[notice,setNotice]=useState("");
 const ref=useRef<HTMLDialogElement>(null);
 const [sourceFilter,setSourceFilter]=useState("全部来源"),[carrier,setCarrier]=useState(""),[tracking,setTracking]=useState("");
 const [page,setPage]=useState(1);
 const [platformCard,setPlatformCard]=useState<PlatformOrderStatus|"全部状态">("全部状态");
 useEffect(()=>setPage(1),[storeFilter]);
 const [shipping,setShipping]=useState(false);
 const allowed=organizationId==="SM-ENT-000001"&&stores.some(s=>/^SIM-ADMIN-0[1-3]$/.test(s.id)&&s.platformStoreId==="SIM-SHEIN-ADMIN-"+s.id.slice(-2));
 const scope=stores.map(s=>s.id).join(",");
 const aftercare=useDemoAftercare({organizationId,memberId});
 const sourceOf=(o:Order):SourceRef=>({kind:"preferred",id:o.purchaseId||"",storeId:o.storeId,originalId:o.id});
 const fulfillment=(o:Order)=>deriveOrderFulfillment(organizationId,memberId,o,aftercare,observedTasks);
 const procurementStatus=(o:Order)=>fulfillment(o).purchaseStatus;
 const orderStatus=(o:Order)=>fulfillment(o).status;
 const rootRecord=orders.find(o=>o.id===selected);
 const local=useCommerceNavigation(rootRecord?{kind:"order",storeId:rootRecord.storeId,orderId:rootRecord.id}:undefined,()=>{setSelected(null);setShipping(false);setNotice("")}),nav=embedded?.navigation??local.navigation;
 const closeDetail=()=>{ref.current?.close();nav.close()};
 const goPurchaseDetail=(o:Order)=>{if(o.purchaseId)nav.open({kind:"purchase",storeId:o.storeId,purchaseId:o.purchaseId})};
  useEffect(()=>{const refresh=()=>setOrders(readDemoOrders(organizationId,stores,observedTasks));refresh();window.addEventListener("shuomi:demo-orders-updated",refresh);window.addEventListener("storage",refresh);return()=>{window.removeEventListener("shuomi:demo-orders-updated",refresh);window.removeEventListener("storage",refresh)}},[organizationId,memberId,allowed,scope,observedTasks]);
  useEffect(()=>{if(!embedded)setSelected(null)},[organizationId,memberId,allowed,scope]);
  useEffect(()=>{if(!embedded&&memberId==="admin"&&stores.some(s=>s.id==="SIM-ADMIN-01"&&s.ownerMemberId==="admin"&&!s.archived))void seedProcurementAftercareScenarios(organizationId,memberId,observedTasks).catch(e=>setNotice(e instanceof Error?e.message:"模拟订单同步失败"));},[organizationId,memberId,allowed,scope,observedTasks]);
 const visible=allowed?orders.filter(o=>stores.some(s=>s.id===o.storeId)):[],storeOrders=visible.filter(o=>!storeFilter||o.storeId===storeFilter),scoped=storeOrders.filter(o=>[o.id,o.name,o.sku].join(" ").toLowerCase().includes(search.toLowerCase())&&(sourceFilter==="全部来源"||supplyFor(organizationId,o,observedTasks).source===sourceFilter)),filtered=scoped.filter(o=>{if(platformCard!=="全部状态"&&platformOrderStatusOf(o)!==platformCard)return false;const f=fulfillment(o);return filter==="全部状态"||filter==="履约异常"&&f.issues.length>0||f.status===filter}),record=visible.find(o=>o.id===selected&&(!embedded||embedded.view.kind==="order"&&o.storeId===embedded.view.storeId));
 useEffect(()=>{const d=ref.current,show=Boolean(selected&&!local.view);if(show&&d&&!d.open)d.showModal();else if(!show&&d?.open)d.close()},[selected,local.view]);
 const saveShipment=async()=>{
  if(!record||!allowed||!carrier.trim()||!tracking.trim())return;
  try{
   const key="shuomi:demo-orders:"+organizationId+":"+record.storeId;
   if(!navigator.locks?.request)throw Error("浏览器不支持安全的演示写入");
   await navigator.locks.request(aftercareKey+":write",()=>navigator.locks.request(key+":write",()=>{
   const rows=JSON.parse(localStorage.getItem(key)||"[]") as Order[];
   const fresh=rows.find(o=>o.id===record.id&&o.storeId===record.storeId);
   if(!fresh||fresh.stage>=3||fresh.platformOrderClosed||fresh.purchaseId||supplyFor(organizationId,fresh,observedTasks).source!=="商家自行供货")throw Error("订单状态已变化，请重新查看。");
   const next=rows.map(o=>o.id===fresh.id?{...o,fulfillmentSource:"商家自行供货" as const,stage:3,carrier:carrier.trim(),trackingNumber:tracking.trim(),shippedAt:new Date().toISOString(),platformSync:"模拟同步成功" as const}:o);
   localStorage.setItem(key,JSON.stringify(next));window.dispatchEvent(new Event("shuomi:demo-orders-updated"));}));setNotice("发货信息已保存，模拟平台订单同步成功。");setShipping(false);
  }catch(e){setNotice(e instanceof Error?e.message:"保存失败，请检查浏览器存储后重试")}
 };
 const confirmSimulatedDelivery=async(o:Order)=>{try{
  if(organizationId!=="SM-ENT-000001"||memberId!=="admin"||!o.id.startsWith("SIM-")||!stores.some(s=>s.id===o.storeId)||!navigator.locks?.request)throw Error("仅允许模拟订单确认签收");
  const key="shuomi:demo-orders:"+organizationId+":"+o.storeId;
  await navigator.locks.request(aftercareKey+":write",()=>navigator.locks.request(key+":write",()=>{
   const rows=JSON.parse(localStorage.getItem(key)||"[]") as Order[],fresh=rows.find(x=>x.id===o.id&&x.storeId===o.storeId);
   if(!fresh||fresh.stage!==3||!fresh.trackingNumber||fresh.platformOrderClosed||deriveOrderFulfillment(organizationId,memberId,fresh,readAftercare({organizationId,memberId}),observedTasks).issues.length)throw Error("订单未处于有运单的运输中状态");
   if(fresh.purchaseId&&readAftercare({organizationId,memberId}).some(c=>sameSource(c.source,sourceOf(fresh))&&caseOpen(c)))throw Error("采购售后处理中，暂停签收");
   localStorage.setItem(key,JSON.stringify(rows.map(x=>x.id===fresh.id?{...x,stage:4,deliveredAt:new Date().toISOString(),...(x.purchaseId&&x.purchaseStatus==="运输中"?{purchaseStatus:"已完成",purchaseCompletedAt:new Date().toISOString()}: {})}:x)));
   window.dispatchEvent(new Event("shuomi:demo-orders-updated"));
  }));setNotice("已保存本地模拟签收状态，不代表真实物流签收。");
 }catch(e){setNotice(e instanceof Error?e.message:"模拟签收失败")}};
 const openShipment=(o:Order)=>{setSelected(o.id);setCarrier(o.carrier??"");setTracking(o.trackingNumber??"");setNotice("");setShipping(true)};
 const purchase=(o:Order)=>{const supply=supplyFor(organizationId,o,observedTasks),store=stores.find(s=>s.id===o.storeId);if(!supply.productId||!supply.skuId||!store)return;if(supply.source!=="硕米优选"){setNotice("该供货来源暂不能发起采购");return}nav.open({kind:"market",intent:{orderId:o.id,storeId:o.storeId,productId:supply.productId,skuId:supply.skuId,quantity:o.purchaseCost?.quantity??1,pendingPurchaseId:purchaseStatusOf(o)==="待支付"?o.purchaseId:undefined,source:supply.source,org:organizationId,member:memberId,storeName:store.name,region:store.region,destinationCountry:store.region.replace(/站$/,""),orderAmount:o.amount,orderCreated:o.created}})};
 const openDetail=(o:Order)=>{setSelected(o.id);setShipping(false);setNotice("")};
 const retrySync=async(o:Order)=>{try{if(!allowed||!navigator.locks?.request||!stores.some(s=>s.id===o.storeId))throw Error("无法同步该订单");const key="shuomi:demo-orders:"+organizationId+":"+o.storeId;await navigator.locks.request(aftercareKey+":write",()=>navigator.locks.request(key+":write",()=>{const rows=JSON.parse(localStorage.getItem(key)||"[]") as Order[],fresh=rows.find(x=>x.id===o.id&&x.storeId===o.storeId);if(!fresh||fresh.platformOrderClosed||!deriveOrderFulfillment(organizationId,memberId,fresh,readAftercare({organizationId,memberId}),observedTasks).issues.some(i=>i.action==="retry"))throw Error("订单同步状态已变化");localStorage.setItem(key,JSON.stringify(rows.map(x=>x.id===o.id?{...x,platformSync:"模拟同步成功",...(x.fulfillmentIssue?.kind==="同步异常"?{fulfillmentIssue:undefined}:{})}:x)));window.dispatchEvent(new Event("shuomi:demo-orders-updated"))}));setNotice("物流已模拟重新同步，未调用真实平台接口。")}catch(e){setNotice(e instanceof Error?e.message:"同步失败")}};
 useEffect(()=>{
  if(embedded||typeof window==="undefined")return;
  const params=new URLSearchParams(window.location.hash.split("?").slice(1).join("?")||window.location.search.slice(1));
  const orderId=params.get("orderId"),storeId=params.get("storeId");
  if(!orderId||!storeId)return;
  const match=visible.find(row=>row.id===orderId&&row.storeId===storeId);
  if(match){setSelected(match.id);setShipping(false);setNotice("");}
  else setNotice("当前成员无权查看该订单，或来源订单记录已失效。");
 },[orders,organizationId,memberId,scope]);
 useEffect(()=>{if(embedded)return;try{const key="shuomi:order-detail:"+organizationId+":"+memberId;const raw=sessionStorage.getItem(key);if(!raw)return;const link=JSON.parse(raw);const match=visible.find(o=>o.id===link.id&&o.storeId===link.storeId);if(match){sessionStorage.removeItem(key);setSelected(match.id);setShipping(false);setNotice("")}}catch{}},[orders,organizationId,memberId,scope]);
 const pageCount=Math.max(1,Math.ceil(filtered.length/10)),currentPage=Math.min(page,pageCount);
 const recordSource=record?supplyFor(organizationId,record,observedTasks):null;
 const recordState=record?fulfillment(record):null;
 const date=(s:string)=>new Date(s).toLocaleString("zh-CN",{hour12:false});
 return <>{!embedded&&<><section className={orderCss.orderMetrics} aria-label="订单状态统计">{statusCards.map(({label,value,icon:Icon,tone})=><button type="button" key={label} data-tone={tone} aria-pressed={platformCard===value} onClick={()=>{setPlatformCard(platformCard===value?"全部状态":value);setPage(1)}}><span className={orderCss.metricIcon}><Icon size={23}/></span><span className={orderCss.metricText}><span>{label}</span><strong>{scoped.filter(o=>value==="全部状态"||platformOrderStatusOf(o)===value).length}</strong></span></button>)}</section>
 <section className={css.panel}><header><h2>平台订单记录</h2><span>共 {storeOrders.length} 条 · 模拟订单</span></header>
 <form className={orderCss.toolbar} onSubmit={e=>{e.preventDefault();setSearch(query.trim());setPage(1)}}><input aria-label="搜索订单" placeholder="搜索订单编号 / 商品名称 / SKU" value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="供货来源" value={sourceFilter} onChange={e=>{setSourceFilter(e.target.value);setPage(1)}}>{["全部来源","硕米自营","硕米优选","商家自行供货"].map(v=><option key={v}>{v}</option>)}</select><select aria-label="订单状态" value={filter} onChange={e=>{setFilter(e.target.value);setPage(1)}}>{["全部状态",...stages,"履约异常"].map(v=><option key={v}>{v}</option>)}</select><button type="button" onClick={()=>{setQuery("");setSearch("");setPlatformCard("全部状态");setFilter("全部状态");setSourceFilter("全部来源");setPage(1)}}>重置</button><button type="submit" className={css.primary}>确认</button></form>
 {visible.length?<div className={css.productDataTable+" "+orderCss.orderTable}><table><thead><tr><th>订单编号 / 时间</th><th>商品信息</th><th>所属店铺</th><th>供货来源</th><th>数量</th><th>订单金额</th><th>平台订单状态</th><th>履约状态</th><th>操作</th></tr></thead><tbody>{filtered.slice((currentPage-1)*10,currentPage*10).map(o=><tr key={o.id}><td><strong>{o.id}</strong><small className={orderCss.sub}>{date(o.created)}</small></td><td><div className={css.productCachedIdentity}>{o.image&&<img src={o.image} alt={o.name} onError={e=>{e.currentTarget.style.visibility="hidden"}}/>}<div><strong>{o.name}</strong><small>{o.sku} · {o.origin==="shuomi"?"硕米刊登":"商家原有"}</small></div></div></td><td>{stores.find(s=>s.id===o.storeId)?.name}</td><td>{supplyFor(organizationId,o,observedTasks).source}</td><td>1</td><td>{o.amount}</td><td><span className={orderCss.orderStatus} data-platform-status={platformOrderStatusOf(o)}>{platformOrderStatusOf(o)}</span></td><td><div className={orderCss.statusStack}><span className={orderCss.orderStatus}>{orderStatus(o)}</span>{fulfillment(o).issues.length>0&&<small className={orderCss.issueTag}>{fulfillment(o).issues[0].kind}</small>}</div></td><td><div className={orderCss.rowActions}><button type="button" onClick={()=>openDetail(o)}>查看详情</button>{(()=>{const f=fulfillment(o);if(f.issues.length)return <button type="button" className={orderCss.purchaseLink} onClick={()=>openDetail(o)}>去处理</button>;if(f.status==="待支付")return <button type="button" className={css.primary} onClick={()=>purchase(o)}>去支付</button>;if(f.status==="待采购")return <button type="button" className={css.primary} onClick={()=>purchase(o)}>去采购</button>;if(o.purchaseId)return <button type="button" className={orderCss.purchaseLink} onClick={()=>goPurchaseDetail(o)}>查看采购</button>;if(f.status==="待发货"&&f.supply.source==="商家自行供货")return <button type="button" className={css.primary} onClick={()=>openShipment(o)}>发货</button>;return null})()}</div></td></tr>)}{!filtered.length&&<tr><td colSpan={9}>没有符合筛选条件的订单</td></tr>}</tbody></table><div className={orderCss.pagination}><span>共 {filtered.length} 条 · 第 {currentPage} / {pageCount} 页</span><button type="button" disabled={currentPage<=1} onClick={()=>setPage(currentPage-1)}>上一页</button><button type="button" disabled={currentPage>=pageCount} onClick={()=>setPage(currentPage+1)}>下一页</button></div></div>:<div className={css.empty}><Truck size={34}/><h3>暂无平台订单</h3><p>当前账号暂无可查看的模拟订单。</p><button type="button" onClick={onStores}>前往我的店铺</button></div>}
 <p className={css.productSyncFootnote}>模拟订单支持本地发货及平台同步演示；未接入真实 SHEIN 发货接口；采购、钱包和库存变化均为本地演示，不产生真实物流、扣款或库存扣减。</p></section></>}
 <dialog ref={ref} className={orderCss.dialog+(!shipping?" "+orderCss.wideDetail:"")} aria-label={shipping?"订单发货":"订单详情"} onCancel={e=>{e.preventDefault();if(embedded&&nav.canBack)nav.back();else closeDetail()}}>{!record&&embedded?<><header><h2>订单详情</h2><button type="button" onClick={closeDetail}>关闭</button></header><p role="alert">关联订单不存在或当前账号无权查看。</p></>:null}{record&&<><header><h2>{shipping?"订单发货":"订单详情"}</h2><div>{embedded&&nav.canBack&&<button type="button" onClick={nav.back}>返回上一级</button>}<button type="button" onClick={closeDetail}>关闭</button></div></header><div className={orderCss.orderOverview}><strong>{record.id}</strong><span>{orderStatus(record)}{recordState?.issues.length?" · 履约异常":""}</span><small>{stores.find(s=>s.id===record.storeId)?.name} · {stores.find(s=>s.id===record.storeId)?.region} · {recordSource?.source}</small></div><div className={css.productCachedIdentity}>{record.image&&<img src={record.image} alt={record.name}/>}<div><strong>{record.name}</strong><small>{record.sku} · 数量 1 · {record.amount}</small></div></div>{shipping?<form className={orderCss.shipForm} onSubmit={e=>{e.preventDefault();saveShipment()}}><label>物流商<input required maxLength={80} value={carrier} onChange={e=>setCarrier(e.target.value)} placeholder="例如 UPS、DHL、USPS"/></label><label>运单号<input required maxLength={100} value={tracking} onChange={e=>setTracking(e.target.value)} placeholder="请输入物流运单号"/></label><p>确认后保存发货记录，并模拟同步平台订单；真实接口尚未接入。</p><footer><button type="button" onClick={closeDetail}>取消</button><button type="submit" className={css.primary} disabled={!carrier.trim()||!tracking.trim()}>确认发货</button></footer></form>:<><div className={orderCss.detailColumns}><section className={orderCss.detailCard}><h3>订单及供货信息</h3><dl className={css.detailList}>{[["所属店铺",stores.find(s=>s.id===record.storeId)?.name||"未记录"],["平台 / 站点",stores.find(s=>s.id===record.storeId)?.region||"未记录"],["下单时间",date(record.created)],...(record.demoSaleSync?[["订单来源","SHEIN 模拟订单同步"],["同步时间",date(record.demoSaleSync.syncedAt)]]:[]),["平台订单状态",platformOrderStatusOf(record)],["履约状态",orderStatus(record)],["供货来源",recordSource?.source||"未记录"],...(record.purchaseId?[["关联采购单",record.purchaseId],["采购状态",procurementStatus(record)],["采购金额",typeof record.purchaseAmountCny==="number"?"¥"+record.purchaseAmountCny.toFixed(2):"未记录"]]:[])].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section><section className={orderCss.detailCard}><h3>订单履约进度</h3><ol className={orderCss.fulfillmentProgress}>{["下单","待发货","运输中","已完成"].map((label,i)=>{const phase=recordState?.base==="已完成"?3:recordState?.base==="运输中"?2:recordState?.base==="待发货"?1:0;return <li key={label} data-active={i===phase} data-done={i<phase}><span>{i<phase?"✓":i+1}</span><small>{label}</small></li>})}</ol><h3>物流信息</h3><dl className={css.detailList}>{[["物流商",record.carrier||"未记录"],["运单号",record.trackingNumber||"未记录"],["发货时间",record.shippedAt?date(record.shippedAt):"未记录"],["完成时间",record.deliveredAt||record.purchaseCompletedAt?date(record.deliveredAt||record.purchaseCompletedAt!):"未记录"],["平台同步",record.platformSync||"尚未同步"]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section></div>{recordState?.issues.length?<section className={orderCss.issuePanel}><h3>履约异常</h3>{recordState.issues.map((issue,i)=><div key={i}><strong>{issue.kind}</strong><p>{issue.reason}</p>{issue.action==="retry"&&<button type="button" className={css.primary} onClick={()=>retrySync(record)}>重新同步</button>}</div>)}</section>:null}<footer><button type="button" onClick={closeDetail}>关闭</button>{record.purchaseId&&<button type="button" onClick={()=>goPurchaseDetail(record)}>查看采购</button>}{recordState?.status==="待发货"&&!recordState.issues.length&&recordSource?.source==="商家自行供货"?<button type="button" className={css.primary} onClick={()=>openShipment(record)}>发货</button>:recordState&&!recordState.issues.length&&["待采购","待支付"].includes(recordState.status)&&recordSource?.source==="硕米优选"&&recordSource.productId&&recordSource.skuId?<button type="button" className={css.primary} onClick={()=>purchase(record)}>{record.purchaseId&&purchaseStatusOf(record)==="待支付"?"去支付":"去采购"}</button>:null}{record.stage===3&&record.trackingNumber&&!recordState?.issues.length&&procurementStatus(record)!=="售后中"&&procurementStatus(record)!=="已关闭"&&organizationId==="SM-ENT-000001"&&memberId==="admin"&&record.id.startsWith("SIM-")&&<button type="button" className={css.primary} onClick={()=>confirmSimulatedDelivery(record)}>确认模拟签收</button>}</footer></>}{notice&&<p role="status">{notice}</p>}</>}</dialog>{!embedded&&local.view&&<CommerceDialogHost organizationId={organizationId} memberId={memberId} view={local.view} navigation={local.navigation}/>}</>;
}
