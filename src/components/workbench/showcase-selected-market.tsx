"use client";
import {useAdminDemoReleases,type AdminDemoRelease} from "./admin-demo-catalog";
import {useEffect,useMemo,useState,useRef} from "react";
import {useRouter} from "next/navigation";
import {PackageSearch,Search,ShieldCheck,CheckCircle2} from "lucide-react";
import {makeDemoProviderQuote,readDemoProviderSale,readDemoDeliveryTerms,readDemoProviderPrice,providerPricingChanged} from "./provider-demo-pricing";
import {preferredApplicationChanged,readDemoSelectedCatalog,preferredApprovedImages,preferredApprovedSku,preferredApprovedSkuId} from "./preferred-application-store";
import {selectedCatalogFixtures,type SelectedCatalogProduct} from "./showcase-selected-catalog-fixtures";
import {readDemoCollectionBatches,addSelectedCatalogProducts,type DemoCollectedProduct,type DemoCollectionBatch} from "./showcase-collection-batches";
import {QrCode} from "lucide-react";
import {useDemoPurchases,reconcileDemoPurchases,commitDemoProcurementWalletPayment,hasDemoProcurementDebit} from "./showcase-purchases";
import {readDemoStoreBindings} from "./store-binding-demo";
import {quoteProviderOrder} from "@/lib/workbench/provider-commerce";
import {partnerPurchaseInventory} from "./provider-demo-partner-stock";
import {approvedPartnerRoute,officialCheckoutAgreement,verifyPinnedOfficialAgreement} from "./provider-demo-official-agreement";
import {approvedWarehouse,replenishmentChanged} from "./provider-demo-warehouse";
import {activeApparelVersion,apparelSkuQuote,versionedApparelProduct,apparelVersionChanged} from "./provider-demo-apparel-versions";
import {skuPurchaseStopped} from "./provider-demo-sku-operations";
import {apparelInventory,inventoryCatalogProduct,demoInventoryLock,inventoryChanged,demoSupplyPaused} from "./provider-demo-inventory";
import {quotePurchase,fixedCatalogDemoSnapshot,initialPurchaseServices,validateProviderCheckout,type PurchaseFields,type ProviderPurchaseSnapshot} from "./showcase-procurement-model";
import {getDemoMembership} from "../../../showcase/demo-identity";
import css from "./showcase-selected-market.module.css";
import {CommerceDialogHost} from "./commerce-dialog-host";
import {useCommerceNavigation,type EmbeddedCommerce,type PurchaseIntent} from "./commerce-dialog-navigation";
import storeCss from "./stores/showcase-store-center.module.css";

const pagesize=8;
const formatMoney=(value:number,currency:string)=>currency==="CNY"?"¥"+value.toFixed(2):currency+" "+value.toFixed(2);
const packageVolume=(p:SelectedCatalogProduct)=>p.packagingLengthCm&&p.packagingWidthCm&&p.packagingHeightCm
 ?(p.packagingLengthCm*p.packagingWidthCm*p.packagingHeightCm/1000000).toFixed(4)+" m³":"待供应商提供";
type CollectionMode="supply"|"landed";
type CatalogSku=SelectedCatalogProduct["skus"][number];
const skuFees=(p:SelectedCatalogProduct,sku:CatalogSku)=>sku.serviceFees??p.serviceFees;
const skuShipping=(p:SelectedCatalogProduct,sku:CatalogSku)=>sku.shippingQuotes??p.shippingQuotes??[];
const skuCountries=(p:SelectedCatalogProduct,sku:CatalogSku)=>skuShipping(p,sku).length
 ?skuShipping(p,sku).map(q=>q.country):p.shipToCountries??[];
function costForCountry(product:SelectedCatalogProduct,sku:CatalogSku,country:string){
 const fees=skuFees(product,sku),freight=skuShipping(product,sku).find(q=>q.country===country);
 const currency=product.quotationCurrency||"CNY";
 const valid=sku.price>0&&Boolean(country)&&fees?.inspection!=null&&fees.packing!=null&&fees.labeling!=null
  &&fees.currency===currency&&freight?.freight!=null&&freight.currency===currency;
 return {skuId:sku.id,country,supplyPrice:sku.price,inspection:fees?.inspection??null,
  packing:fees?.packing??null,labeling:fees?.labeling??null,freight:freight?.freight??null,
  unitTotal:valid?Math.round((sku.price+fees!.inspection!+fees!.packing!+fees!.labeling!+freight!.freight!)*100)/100:null,
  currency,complete:valid,demo:Boolean(product.id.includes("DEMO")||fees?.demo||freight?.demo)};
}
function toCollected(product:SelectedCatalogProduct,mode:CollectionMode,selectedSkus:CatalogSku[]):DemoCollectedProduct{
 const currency=product.quotationCurrency||"CNY";
 if(!selectedSkus.length)throw Error(product.name+"：至少选择一个 SKU / 变体");
 const minSku=Math.min(...selectedSkus.map(s=>s.price));
 const countryCosts=selectedSkus.flatMap(s=>skuCountries(product,s).map(country=>costForCountry(product,s,country)));
 const supplyLabel=minSku>0?formatMoney(minSku,currency)+" 起":"待供应商报价";
 return {
  id:"COLLECT-"+product.id,sku:selectedSkus[0]?.id??product.id,
  name:product.name,originalTitle:product.name,description:product.description,
  source:"硕米优选（演示） · "+product.supplierName,
  supplyProductId:product.id,supplySkuId:selectedSkus[0]?.id,
  supplierId:product.supplierId,supplierName:product.supplierName,
  supplyVersion:product.version,supplyType:product.supplyType??"待确认",
  warehouseCountry:product.warehouseCountry??"",shipToCountries:[...new Set(countryCosts.map(q=>q.country))],
  moq:product.moq,dropship:product.dropship??null,price:supplyLabel,
  collectionPriceMode:mode,quoteCurrency:currency,
  // The price and variantDetails.price fields stay at the buyer-facing platform supply price; total landed
  // costs are country-specific, and cannot safely be represented as one price.
  destinationCosts:mode==="landed"?countryCosts:undefined,
  images:[...new Set(selectedSkus.some(s=>s.images?.length)?selectedSkus.flatMap(s=>s.images??[]):product.images)],variants:selectedSkus.map(s=>s.label),variantCount:selectedSkus.length,
  variantDetails:selectedSkus.map(s=>({sku:s.id,label:s.label,color:s.color,size:s.size,
   image:s.images?.[0]||"",images:[...(s.images||[])],
   price:String(s.price),stock:String(s.stock),description:product.description})),
  status:"演示数据"
 };
}
function PublishedSupplyCatalog({items,kind}:{items:AdminDemoRelease[];kind:"owned"|"selected"}){
 const [detail,setDetail]=useState<AdminDemoRelease|null>(null);
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{if(detail&&!dialog.current?.open)dialog.current?.showModal()},[detail]);
 useEffect(()=>{if(detail&&!items.some(x=>x.id===detail.id&&x.version===detail.version)){setDetail(null);dialog.current?.close()}},[items,detail]);
 if(!items.length)return null;
 const labels=kind==="owned"?["商品类目","SKU数量","供货类型"]:["供货商","供货类型","起订量"];
 return <section className={css.products} aria-label="管理端发布商品"><div className={css.toolbar}><div><h2>最新发布商品</h2><p>平台目录演示 · 供货资料待核验，不可直接采集或采购</p></div></div><div className={css.grid}>{items.map(item=><article key={item.id} className={css.product}><div className={css.placeholder}><PackageSearch size={32}/><small>商品图片待配置</small></div><div className={css.details}><h3>{item.name}</h3><div className={css.cardBadges}><span className={css.typeUnknown}>目录已发布</span><span className={css.countryTag}>V{item.version}</span></div><p>{item.description}</p><div className={css.offerInfo}>{item.fields.slice(0,3).map((value,i)=><span key={i}>{labels[i]}：{value||"待核验"}</span>)}</div><div className={css.price}>供货价待核</div><div className={css.cardActions}><button type="button" onClick={()=>setDetail(item)}>查看详情</button></div></div></article>)}</div><dialog ref={dialog} className={css.modal} aria-label="发布商品详情" onClose={()=>setDetail(null)}>{detail&&<><header><h2>{detail.name} · V{detail.version}</h2><button type="button" onClick={()=>dialog.current?.close()}>关闭</button></header><div className={css.productOverview} style={{padding:20}}><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{detail.description}</p><dl>{labels.map((label,i)=><div key={label}><dt>{label}</dt><dd>{detail.fields[i]||"待核验"}</dd></div>)}</dl><p>未绑定可核验的SKU、库存、供货价格、图片及配送报价，不生成采集批次或采购订单。</p></div></>}</dialog></section>
}
export function ShowcaseOwnedMarket(){
 const releases=useAdminDemoReleases("owned");
 const [query,setQuery]=useState("");
 const [applied,setApplied]=useState("");
 const items=releases.filter(x=>(x.name+" "+x.description+" "+x.fields.join(" ")).toLowerCase().includes(applied.toLowerCase()));
 return <main className={css.page} aria-label="硕米自营"><header className={css.header}><div><small>供应市场 / 硕米自营</small><h1>硕米自营</h1><p>查看平台发布的自营商品及供货资料。</p></div></header><section className={css.products}><div className={css.toolbar}><div><h2>自营商品目录</h2><p>共 {releases.length} 件已发布商品 · 本地演示</p></div></div><form className={css.search} onSubmit={e=>{e.preventDefault();setApplied(query.trim())}}><Search size={17}/><input aria-label="搜索自营商品" placeholder="搜索商品名称或关键词" value={query} onChange={e=>setQuery(e.target.value)}/><button type="submit">确定</button></form></section>{items.length?<PublishedSupplyCatalog items={items} kind="owned"/>:<div className={css.empty}><PackageSearch size={30}/><h3>{releases.length?"没有匹配商品":"暂无已发布自营商品"}</h3><p>在管理后台发布后同步显示商品资料。</p></div>}</main>
}
export function ShowcaseSelectedMarket({organizationId,memberId,embedded}:{organizationId:string;memberId:string;embedded?:EmbeddedCommerce}){
 const router=useRouter();
 const releasedSelected=useAdminDemoReleases("selected");
 const local=useCommerceNavigation(),nav=embedded?.navigation??local.navigation;
 const intent=embedded?.view.kind==="market"?embedded.view.intent:null;
 const [revision,setRevision]=useState(0);
 const [query,setQuery]=useState(""),[appliedQuery,setAppliedQuery]=useState("");
 const [category,setCategory]=useState("全部类目"),[page,setPage]=useState(1);
 const [country,setCountry]=useState("全部货源"),[destination,setDestination]=useState("全部国家");
 const [supplyType,setSupplyType]=useState("全部"),[moqLimit,setMoqLimit]=useState(100);
 const [singleOnly,setSingleOnly]=useState(false),[dropshipOnly,setDropshipOnly]=useState(false);
 const [sortBy,setSortBy]=useState("综合排序");
 const [active,setActive]=useState<string|null>(null),[chosen,setChosen]=useState<string[]>([]);
 const [activeSku,setActiveSku]=useState(""),[photoIndex,setPhotoIndex]=useState(0),[imageFailed,setImageFailed]=useState(false);
 const [collectOpen,setCollectOpen]=useState(false),[batchMode,setBatchMode]=useState<"new"|"existing">("new");
 // All variants are selected by default; only explicitly unchecked SKU keys are excluded.
 const [excludedSkus,setExcludedSkus]=useState<string[]>([]);
 const skuKey=(productId:string,skuId:string)=>productId+"::"+skuId;
 const isSkuIncluded=(productId:string,skuId:string)=>!excludedSkus.includes(skuKey(productId,skuId));
 const toggleSku=(productId:string,skuId:string)=>setExcludedSkus(previous=>{
  const key=skuKey(productId,skuId);return previous.includes(key)?previous.filter(x=>x!==key):[...previous,key];
 });
 const toggleAllSkus=(product:SelectedCatalogProduct,checked:boolean)=>setExcludedSkus(previous=>{
  const keys=product.skus.map(s=>skuKey(product.id,s.id));
  return checked?previous.filter(x=>!keys.includes(x)):[...new Set([...previous,...keys])];
 });
 const [targetCountry,setTargetCountry]=useState(""),[priceMode,setPriceMode]=useState<CollectionMode>("supply");
 const [batchName,setBatchName]=useState("硕米优选采集批次"),[batchId,setBatchId]=useState("");
 const [batches,setBatches]=useState<DemoCollectionBatch[]>([]);
 const [notice,setNotice]=useState(""),[error,setError]=useState("");
 const [purchase,setPurchase]=useState<PurchaseIntent|null>(null);
 const [purchaseError,setPurchaseError]=useState("");
 const [purchaseBusy,setPurchaseBusy]=useState(false),purchaseBusyRef=useRef(false),paymentPurchaseId=useRef<string|null>(null);
 const {purchases:walletPurchases}=useDemoPurchases(organizationId);
 const wallet=reconcileDemoPurchases(walletPurchases,organizationId),canUseWallet=organizationId==="SM-ENT-000001"&&memberId==="admin";
 const [paymentOpen,setPaymentOpen]=useState(false),[paymentMethod,setPaymentMethod]=useState<"钱包余额"|"微信支付"|"支付宝">("微信支付"),[paymentExpires,setPaymentExpires]=useState(0),[paymentNow,setPaymentNow]=useState(0),[paymentError,setPaymentError]=useState("");
 const paymentDialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=paymentDialog.current;if(paymentOpen&&d&&!d.open)d.showModal();else if(!paymentOpen&&d?.open)d.close()},[paymentOpen]);
 const closePayment=()=>{setPaymentOpen(false);setPaymentError("")};
 const refreshPayment=(method:"钱包余额"|"微信支付"|"支付宝")=>{const now=Date.now();setPaymentMethod(method);setPaymentNow(now);setPaymentExpires(now+300000);setPaymentError("")};
 useEffect(()=>{if(!paymentOpen)return;const timer=window.setInterval(()=>setPaymentNow(Date.now()),1000);return()=>window.clearInterval(timer)},[paymentOpen]);
 const paymentRemaining=Math.max(0,Math.ceil((paymentExpires-paymentNow)/1000));
 const procurementDebitExists=Boolean(purchase?.pendingPurchaseId&&hasDemoProcurementDebit(organizationId,purchase.storeId,purchase.pendingPurchaseId));
 useEffect(()=>{if(paymentOpen&&procurementDebitExists&&paymentMethod!=="钱包余额")setPaymentMethod("钱包余额")},[paymentOpen,procurementDebitExists,paymentMethod]);
 useEffect(()=>{
  const refresh=()=>{setBatches(readDemoCollectionBatches(organizationId,memberId));setRevision(v=>v+1)};
  refresh();
  const onChanged=(event:Event)=>{
   const detail=(event as CustomEvent<{organizationId?:string}>).detail;
   if(!detail?.organizationId||detail.organizationId===organizationId)refresh();
  };
  window.addEventListener(preferredApplicationChanged,onChanged);
  window.addEventListener("shuomi:demo-batches-updated",onChanged);
  window.addEventListener(providerPricingChanged,onChanged);
  window.addEventListener("storage",onChanged);
  window.addEventListener(replenishmentChanged,onChanged);window.addEventListener(inventoryChanged,onChanged);window.addEventListener(apparelVersionChanged,onChanged);window.addEventListener("shuomi:provider-aftercare-demo-changed",onChanged);window.addEventListener("shuomi:demo-orders-updated",onChanged);
  return()=>{window.removeEventListener(preferredApplicationChanged,onChanged);window.removeEventListener("shuomi:demo-batches-updated",onChanged);window.removeEventListener(providerPricingChanged,onChanged);window.removeEventListener("storage",onChanged);window.removeEventListener(replenishmentChanged,onChanged);window.removeEventListener(inventoryChanged,onChanged);window.removeEventListener(apparelVersionChanged,onChanged);window.removeEventListener("shuomi:provider-aftercare-demo-changed",onChanged);window.removeEventListener("shuomi:demo-orders-updated",onChanged)};
 },[organizationId,memberId]);
 const owned=useMemo(()=>readDemoSelectedCatalog(organizationId,memberId),[organizationId,memberId,revision]);
 // Shared fixtures are explicitly seeded into the demo, never claimed as
 // audited suppliers. Actual approvals remain in the owner's own session only.
 const items=useMemo(()=>{
  const own:SelectedCatalogProduct[]=owned.map((row,index)=>{
   const offers=Object.entries(row.supply.skuPrices??{}).filter(([key])=>key.startsWith(row.product.sourceProductId+":"));
   const skus=offers.map(([key,offer])=>{
    const sku=preferredApprovedSku(row.product,key);
    const q=makeDemoProviderQuote(organizationId,memberId,"preferred",row.applicationId,key,offer.price,row.supply.currency);
    const sale=readDemoProviderSale(q),delivery=readDemoDeliveryTerms(q);
    const stock=Number(offer.quantity),moq=Number(offer.moq||row.supply.moq);
    return {id:preferredApprovedSkuId(row.product,key),label:sku?.skuCode||sku?.name||key,color:"待完善",size:"待完善",stock:Number.isSafeInteger(stock)&&stock>=0?stock:0,moq:Number.isSafeInteger(moq)&&moq>0?moq:undefined,price:sale?sale.totalCents/100:0,images:sku?.images??[],...(delivery?{warehouseCountry:delivery.warehouseCountry,serviceFees:{inspection:delivery.inspectionCents/100,packing:delivery.packingCents/100,labeling:delivery.labelingCents/100,currency:"CNY",demo:true},shippingQuotes:[{country:delivery.country,freight:delivery.freightCents/100,currency:"CNY",method:delivery.method,transitDays:delivery.transitDays,demo:true}]}:{})};
   });
   const ready=skus.length>0&&skus.every(s=>s.price>0);
   return {id:"OWN-DEMO-"+row.product.sourceProductId,name:row.product.name,category:"其他",description:row.product.description,
    supplierId:"CURRENT-DEMO-"+organizationId,supplierName:"本账号已审核供货商（演示）",
    price:ready?Math.min(...skus.map(s=>s.price)):0,moq:Number(row.supply.moq)||1,stock:Number(row.supply.stock)||0,
    dispatch:row.supply.dispatch,origin:row.supply.origin,returns:row.supply.returns,supplyType:row.supply.supplyKind??"待确认",dropship:row.supply.dropship,warehouseCountry:skus.every(s=>s.warehouseCountry===skus[0]?.warehouseCountry)?skus[0]?.warehouseCountry||"":"",shipToCountries:[...new Set(skus.flatMap(s=>s.shippingQuotes?.map(d=>d.country)??[]))],
    quotationCurrency:"CNY",version:row.product.versionName,approved:"演示审核通过",images:preferredApprovedImages(row.product),
    skus:skus.length?skus.map(s=>({...s,price:ready?s.price:0})):[{id:row.product.sku||"OWN-"+index,label:row.product.sku||"原始SKU",color:"待完善",size:"待完善",stock:Number(row.supply.stock)||0,price:0}]};
  });
  return [...selectedCatalogFixtures.map(p=>versionedApparelProduct(organizationId,memberId,inventoryCatalogProduct(organizationId,memberId,p),"buyer")),...own];
 },[owned,organizationId,memberId,revision]);
 const initializedIntent=useRef(false);
 useEffect(()=>{try{if(embedded&&initializedIntent.current)return;const k="shuomi:order-purchase:"+organizationId+":"+memberId;const raw=embedded?null:sessionStorage.getItem(k);if(!intent&&!raw)return;const p=intent??JSON.parse(raw!);if(embedded)initializedIntent.current=true;if(p.org!==organizationId||p.member!==memberId||p.source!=="硕米优选")return;const item=items.find(x=>x.id===p.productId&&x.skus.some(s=>s.id===p.skuId));if(!item){setNotice("订单关联的货盘商品或SKU已不可用，请核对供货来源。");if(!embedded)sessionStorage.removeItem(k);return}const store=readDemoStoreBindings(organizationId).find(s=>s.id===p.storeId&&!s.archived&&(s.ownerMemberId===memberId||memberId==="admin"||getDemoMembership({organizationId,memberId})?.role==="管理员"));if(!store){setNotice("订单所属店铺不可访问。");if(!embedded)sessionStorage.removeItem(k);return}const destinationCountry=store.region.replace(/站$/,"");setPurchase({...p,storeName:store.name,region:store.region,destinationCountry});setTargetCountry(destinationCountry);setPurchaseError("");setActive(item.id);setActiveSku(p.skuId);setPhotoIndex(0);setImageFailed(false);if(!embedded)sessionStorage.removeItem(k)}catch{setNotice("采购来源无法读取")}},[organizationId,memberId,items,intent,embedded]);
 const categories=["全部类目",...new Set(items.map(p=>p.category))];
 const origins=[...new Set(items.map(p=>p.warehouseCountry).filter((value):value is string=>Boolean(value)))].sort();
 const destinations=[...new Set(items.flatMap(p=>p.shipToCountries??[]))].sort();
 const filtered=items.filter(p=>(category==="全部类目"||p.category===category)&&
  (country==="全部货源"||p.warehouseCountry===country)&&
  (destination==="全部国家"||p.shipToCountries?.includes(destination))&&
  (supplyType==="全部"||p.supplyType===supplyType)&&
  (p.moq<=moqLimit)&&
  (!singleOnly||p.moq===1)&&(!dropshipOnly||p.dropship===true)&&
  (p.name+" "+p.id+" "+p.supplierName+" "+p.skus.map(s=>s.id).join(" ")).toLowerCase().includes(appliedQuery.toLowerCase()));
 const totalPages=Math.max(1,Math.ceil(filtered.length/pagesize));
 const sorted=[...filtered].sort((a,b)=>sortBy==="起订量升序"?a.moq-b.moq:sortBy==="价格升序"?a.price-b.price:sortBy==="价格降序"?b.price-a.price:0);
 const shown=sorted.slice((Math.min(page,totalPages)-1)*pagesize,Math.min(page,totalPages)*pagesize);
 const currentListing=items.find(p=>p.id===active);
 const pinnedVersion=(()=>{if(!purchase?.pendingPurchaseId||organizationId!=="SM-ENT-000001"||memberId!=="admin")return undefined;try{const rows=JSON.parse(localStorage.getItem("shuomi:demo-orders:"+organizationId+":"+purchase.storeId)||"[]") as (PurchaseFields&{id:string;storeId:string})[];return rows.find(r=>r.id===purchase.orderId&&r.storeId===purchase.storeId&&r.purchaseId===purchase.pendingPurchaseId&&r.purchaseStatus==="待支付"&&r.providerPurchase?.productId===purchase.productId&&r.providerPurchase?.skuId===purchase.skuId)?.providerPurchase?.price.ruleVersion}catch{return undefined}})();
 const originalListing=selectedCatalogFixtures.find(p=>p.id===active);
 const current=originalListing&&pinnedVersion&&["SMYX-DEMO-001","SMYX-DEMO-002"].includes(originalListing.id)?versionedApparelProduct(organizationId,memberId,inventoryCatalogProduct(organizationId,memberId,originalListing),"buyer",pinnedVersion):currentListing;
 const selectedForCollection=items.filter(p=>chosen.includes(p.id));
 const selectedSkusFor=(product:SelectedCatalogProduct)=>product.skus.filter(s=>isSkuIncluded(product.id,s.id));
 const selectedVariantCount=selectedForCollection.reduce((count,p)=>count+selectedSkusFor(p).length,0);
 const allDestinationCosts=selectedForCollection.flatMap(p=>selectedSkusFor(p).flatMap(s=>skuCountries(p,s).map(country=>costForCountry(p,s,country))));
 const incompleteCosts=allDestinationCosts.filter(q=>!q.complete);
 const collectionCostReady=allDestinationCosts.length>0&&incompleteCosts.length===0;
 const baseSelectedSku=current?.skus.find(s=>s.id===activeSku)??current?.skus[0];
 const partnerSelection=(()=>{
  if(!current||!baseSelectedSku||organizationId!=="SM-ENT-000001"||memberId!=="admin")return null;
  try{
   let warehouseId:string|undefined,exclude:{storeId:string;orderId:string;purchaseId:string}|undefined;
   if(purchase?.pendingPurchaseId){
    const rows=JSON.parse(localStorage.getItem("shuomi:demo-orders:"+organizationId+":"+purchase.storeId)||"[]");
    const order=rows.find((o:PurchaseFields&{id:string})=>o.id===purchase.orderId&&o.purchaseId===purchase.pendingPurchaseId&&o.purchaseStatus==="待支付");
    if(order?.providerPurchase?.warehouse?.kind==="partner"){warehouseId=order.providerPurchase.warehouse.id;exclude={storeId:purchase.storeId,orderId:purchase.orderId,purchaseId:purchase.pendingPurchaseId}}
    else return null;
   }else warehouseId=approvedPartnerRoute(organizationId,memberId,current.id,baseSelectedSku.id)?.warehouse.id;
   return warehouseId?{warehouseId,available:partnerPurchaseInventory(organizationId,memberId,warehouseId,current.id,baseSelectedSku.id,exclude)?.available??0}:null;
  }catch{return {warehouseId:"",available:0}}
 })();
 const selectedSku=baseSelectedSku&&partnerSelection?{...baseSelectedSku,stock:partnerSelection.available}:baseSelectedSku;
 const skuPhotos=selectedSku?.images?.length?selectedSku.images:(current?.images??[]);
 const activePhoto=skuPhotos.length?skuPhotos[Math.min(photoIndex,skuPhotos.length-1)]:null;
 const selectedCost=current&&selectedSku&&targetCountry?costForCountry(current,selectedSku,targetCountry):null;
 const terms=current&&selectedSku?{
  fees:skuFees(current,selectedSku),shipping:skuShipping(current,selectedSku),countries:skuCountries(current,selectedSku),
  origin:selectedSku.origin??current.origin,dispatch:selectedSku.dispatch??current.dispatch,
  warehouse:selectedSku.warehouseCountry??current.warehouseCountry,
  moq:selectedSku.moq??current.moq,dropship:selectedSku.dropship??current.dropship,
  weight:selectedSku.packagingWeightKg??current.packagingWeightKg,
  length:selectedSku.packagingLengthCm??current.packagingLengthCm,
  width:selectedSku.packagingWidthCm??current.packagingWidthCm,
  height:selectedSku.packagingHeightCm??current.packagingHeightCm
 }:null;
 const setSku=(id:string)=>{if(purchase)return;const next=current?.skus.find(s=>s.id===id);if(next&&current&&targetCountry&&!skuCountries(current,next).includes(targetCountry))setTargetCountry("");setActiveSku(id);setPhotoIndex(0);setImageFailed(false)};
 const openProduct=(id:string)=>{setPurchase(null);setPurchaseError("");setActive(id);setActiveSku("");setPhotoIndex(0);setImageFailed(false);setTargetCountry("")};
 const archivedBatchKey="shuomi:my-data-archived-v1:"+organizationId+":"+memberId;
 const archivedBatchIds=(()=>{try{const raw:unknown=JSON.parse(sessionStorage.getItem(archivedBatchKey)||"[]");return new Set(Array.isArray(raw)?raw.filter((x):x is string=>typeof x==="string"):[])}catch{return new Set<string>()}})();
 // Exactly the active member's batches from 我的数据, including manually-created batches.
 const ownedBatches=batches.filter(b=>b.organizationId===organizationId&&b.ownerMemberId===memberId&&!archivedBatchIds.has(b.id));
 const purchaseTotal=selectedCost?.unitTotal!=null&&selectedCost.currency==="CNY"&&purchase?Math.round(selectedCost.unitTotal*purchase.quantity*100)/100:null;
 const persistPurchase=async(paid:boolean,expectedId?:string)=>{
  if(!purchase||!current||current.id!==purchase.productId||selectedSku?.id!==purchase.skuId)throw Error("采购商品或SKU不匹配。");
  const quote=quotePurchase(current,selectedSku.id,targetCountry,purchase.quantity);
  if(!quote||purchaseTotal===null||quote.total!==purchaseTotal||targetCountry!==purchase.destinationCountry||(terms?.moq??current.moq)>purchase.quantity)throw Error("订单供货条件或配送报价不完整，不能采购。");
  const store=readDemoStoreBindings(organizationId).find(s=>s.id===purchase.storeId&&!s.archived&&(s.ownerMemberId===memberId||memberId==="admin"||getDemoMembership({organizationId,memberId})?.role==="管理员")&&s.region.replace(/站$/,"")===targetCountry);
  if(!store)throw Error("订单所属店铺或目标国家不匹配。");
  const key="shuomi:demo-orders:"+organizationId+":"+purchase.storeId;
  if(!navigator.locks?.request)throw Error("当前浏览器不支持安全的演示采购写入");
  return navigator.locks.request(demoInventoryLock,()=>navigator.locks.request(key+":write",async()=>{
  const rows=JSON.parse(localStorage.getItem(key)||"[]") as (PurchaseFields&{id:string;storeId:string;stage:number;supplyProductId?:string;supplySkuId?:string})[];
  const order=rows.find(o=>o.id===purchase.orderId&&o.storeId===purchase.storeId&&o.stage<3&&(!o.purchaseId||o.purchaseStatus==="待支付"||o.purchaseStatus==="已关闭")&&o.supplyProductId===purchase.productId&&o.supplySkuId===purchase.skuId);
  if(!order)throw Error("订单不可采购或已采购。");
  if((demoSupplyPaused(organizationId,memberId,current.id)||skuPurchaseStopped(organizationId,memberId,current.id,selectedSku.id))&&order.purchaseStatus!=="待支付")throw Error("该商品已暂停供货，暂不接受新采购");
  const partnerRoute=order.purchaseStatus==="待支付"?undefined:approvedPartnerRoute(organizationId,memberId,current.id,selectedSku.id);
  const pinnedWarehouse=order.purchaseStatus==="待支付"?order.providerPurchase?.warehouse:undefined;
  const partnerWarehouse=pinnedWarehouse?.kind==="partner"?pinnedWarehouse:partnerRoute?.warehouse;
  const inventory=partnerWarehouse?partnerPurchaseInventory(organizationId,memberId,partnerWarehouse.id,current.id,selectedSku.id,order.purchaseStatus==="待支付"&&order.purchaseId?{storeId:purchase.storeId,orderId:order.id,purchaseId:order.purchaseId}:undefined):apparelInventory(organizationId,memberId,current.id,selectedSku.id,{storeId:purchase.storeId,orderId:order.id});
  if(partnerWarehouse&&!inventory)throw Error("第三方仓入库凭证或库存无法核验");
  if(inventory&&(!inventory.valid||inventory.available<purchase.quantity))throw Error("可售库存不足或库存待核实，请重新确认采购数量");
  if(!inventory&&selectedSku.stock<purchase.quantity)throw Error("可售库存不足");
  if(expectedId&&(order.purchaseId!==expectedId||order.purchaseStatus!=="待支付"))throw Error("原采购单状态已变化，请返回采购管理。");
  const id=order.purchaseStatus==="已关闭"?"SIM-PURCHASE-"+order.id+"-"+Date.now():order.purchaseId||"SIM-PURCHASE-"+order.id;
  const now=new Date().toISOString();
  if(order.purchaseStatus==="待支付"&&order.purchaseAmountCny!==quote.total)throw Error("采购报价已变化，请取消原采购单后重新发起。");
  if(paid&&order.purchaseStatus!=="待支付")throw Error("请先创建待支付采购单。");
  let providerPurchase:ProviderPurchaseSnapshot|undefined;
  if(current.id.startsWith("OWN-DEMO-")){
   const productId=current.id.slice("OWN-DEMO-".length);
   const source=readDemoSelectedCatalog(organizationId,memberId).find(r=>r.product.sourceProductId===productId);
   const offer=source&&Object.entries(source.supply.skuPrices??{}).find(([key])=>key.startsWith(productId+":")&&(key===selectedSku.id||preferredApprovedSkuId(source.product,key)===selectedSku.id));
   if(!source||!offer)throw Error("原供货报价不存在，请重新核对");
   const q=makeDemoProviderQuote(organizationId,memberId,"preferred",source.applicationId,offer[0],offer[1].price,source.supply.currency);
   const unit=readDemoProviderPrice(q),delivery=readDemoDeliveryTerms(q);
   if(!unit||!delivery||delivery.country!==targetCountry||Number(offer[1].quantity)<purchase.quantity)throw Error("供货或配送报价已失效，请重新确认");
   const price=quoteProviderOrder({kind:"preferred",providerId:organizationId,itemId:offer[0],currency:"CNY",quantity:purchase.quantity,supplierUnitCents:unit.supplierUnitCents,rules:{item:unit.rule}});
   const deliveryCents=(delivery.inspectionCents+delivery.packingCents+delivery.labelingCents+delivery.freightCents)*purchase.quantity;
   const totalCents=price.customerCents+deliveryCents;
   if(!Number.isSafeInteger(totalCents)||totalCents!==Math.round(quote.total*100)||price.customerCents!==Math.round(quote.supplyPrice*quote.quantity*100))throw Error("采购报价已变化，请重新确认");
   const warehouse=approvedWarehouse(organizationId,source.supply);
   if(!warehouse)throw Error(source.supply.warehouseMode==="硕米仓库"?"尚未确认硕米仓库入库验收，暂不可采购":"仓库履约资格尚未确认，暂不可采购");
   const snapshot:ProviderPurchaseSnapshot={schema:1,applicationId:source.applicationId,productId:current.id,skuId:selectedSku.id,price,delivery,deliveryCents,totalCents,ownerMemberId:memberId,warehouse};
   if(order.purchaseStatus==="待支付"){
    if(!order.providerPurchase||JSON.stringify(order.providerPurchase)!==JSON.stringify(snapshot))throw Error("采购报价版本已变化，请取消原采购单后重新发起");
    providerPurchase=order.providerPurchase;
   }else providerPurchase=snapshot;
  }else if(organizationId==="SM-ENT-000001"&&memberId==="admin"){
   let snapshot=fixedCatalogDemoSnapshot(organizationId,memberId,current.id,selectedSku.id,targetCountry,purchase.quantity);
   if(["SMYX-DEMO-001","SMYX-DEMO-002"].includes(current.id)){
    const original=selectedCatalogFixtures.find(p=>p.id===current.id)!;
    const requestedVersion=order.purchaseStatus==="待支付"?order.providerPurchase?.price.ruleVersion:undefined;
    const v=requestedVersion===original.version?undefined:activeApparelVersion(organizationId,memberId,current.id,requestedVersion);
    if(requestedVersion&&requestedVersion!==original.version&&!v)throw Error("原成交版本无法核验");
    if(current.version!==(v?.version??original.version))throw Error("商品版本已更新，请重新打开采购");
    const base=fixedCatalogDemoSnapshot(organizationId,memberId,current.id,selectedSku.id,targetCountry,1);
    if(!base)throw Error("原演示配送报价不存在");
    const skuQuote=apparelSkuQuote(original,selectedSku.id,v);
    const price=quoteProviderOrder({kind:"preferred",providerId:organizationId,itemId:base.price.itemId,currency:"CNY",quantity:purchase.quantity,supplierUnitCents:skuQuote.supplierCents,rules:{item:skuQuote.rule}});
    const deliveryCents=base.deliveryCents*purchase.quantity;
    snapshot={...base,price,deliveryCents,totalCents:price.customerCents+deliveryCents};
   }
   if(!snapshot||snapshot.totalCents!==Math.round(quote.total*100))throw Error("演示供货报价不完整");
   if(order.purchaseStatus==="待支付"){
    const original=order.providerPurchase;
    if(original?.officialAgreement){snapshot={...snapshot,warehouse:partnerWarehouse??snapshot.warehouse,officialAgreement:original.officialAgreement};verifyPinnedOfficialAgreement(snapshot,inventory?.available??0)}
    if(original&&JSON.stringify(original)!==JSON.stringify(snapshot))throw Error("演示报价已变化，请重新采购");
   }else{
    if(partnerWarehouse)snapshot={...snapshot,warehouse:partnerWarehouse};
    const agreement=officialCheckoutAgreement(snapshot,inventory?.available??0);
    if(agreement)snapshot={...snapshot,officialAgreement:agreement};
   }
   providerPurchase=snapshot;
  }
  // Inside the existing inventory/order locks, before either QR demo receipt or wallet debit.
  if(providerPurchase)validateProviderCheckout(providerPurchase,quote,{organizationId,memberId,productId:current.id,skuId:selectedSku.id,country:targetCountry,quantity:purchase.quantity});
  else if(organizationId==="SM-ENT-000001"&&memberId==="admin")throw Error("采购成交凭证或仓库未确认，暂不可采购");
  const save=(paidAt:string)=>localStorage.setItem(key,JSON.stringify(rows.map(o=>o.id===order.id?{...o,providerPurchase,purchaseId:id,purchaseCreatedAt:order.purchaseStatus==="待支付"?order.purchaseCreatedAt||now:now,purchaseAmountCny:quote.total,purchaseCost:quote,purchaseSupplier:current.supplierName,purchaseStatus:paid?"待发货":"待支付",purchasePayment:paid?{id,method:paymentMethod,paidAt,amountCny:quote.total,status:"模拟支付成功",demo:true}:undefined,purchaseServiceProgress:paid?initialPurchaseServices(paidAt):undefined,stage:paid?1:o.stage}:o)));
  if(paid&&paymentMethod==="钱包余额"){
   if(!providerPurchase||providerPurchase.totalCents!==Math.round(quote.total*100))throw Error("采购成交凭证不完整，不能使用钱包支付");
   await commitDemoProcurementWalletPayment(organizationId,memberId,{storeId:purchase.storeId,orderId:order.id,purchaseId:id},Math.round(quote.total*100),save);
  }else{if(paid&&hasDemoProcurementDebit(organizationId,purchase.storeId,id))throw Error("该采购单已有钱包扣款凭证，请选择钱包支付完成原交易");save(now)}
  window.dispatchEvent(new Event("shuomi:demo-orders-updated"));
  return id;
  }));
 };
 const openPurchaseRecord=(id:string)=>{if(!purchase)return;const storeId=purchase.storeId;closePayment();paymentPurchaseId.current=null;setPurchase(null);setActive(null);nav.complete({kind:"purchase",storeId,purchaseId:id})};
 const closeProduct=()=>{if(purchaseBusyRef.current)return;if(embedded){nav.close();return}setActive(null);setPurchase(null);setPurchaseError("")};
 const cancelProduct=()=>{if(purchaseBusyRef.current)return;if(embedded){nav.back();return}closeProduct()};
 useEffect(()=>{if(!embedded||paymentOpen)return;const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape"&&!purchaseBusyRef.current){e.preventDefault();nav.back()}};window.addEventListener("keydown",onKey);return()=>window.removeEventListener("keydown",onKey)},[embedded,paymentOpen,nav]);
 const withPurchaseBusy=async(operation:()=>Promise<void>)=>{if(purchaseBusyRef.current)return;purchaseBusyRef.current=true;setPurchaseBusy(true);try{await operation()}finally{purchaseBusyRef.current=false;setPurchaseBusy(false)}};
 const submitProcurement=()=>withPurchaseBusy(async()=>{setPurchaseError("");try{const id=await persistPurchase(false,purchase?.pendingPurchaseId);openPurchaseRecord(id)}catch(e){setPurchaseError(e instanceof Error?e.message:"采购单创建失败")}});
 const beginPayment=()=>withPurchaseBusy(async()=>{setPurchaseError("");try{const id=await persistPurchase(false,purchase?.pendingPurchaseId);paymentPurchaseId.current=id;setPurchase(p=>p?{...p,pendingPurchaseId:id}:p);refreshPayment(hasDemoProcurementDebit(organizationId,purchase!.storeId,id)?"钱包余额":"微信支付");setPaymentOpen(true)}catch(e){setPurchaseError(e instanceof Error?e.message:"采购单创建失败")}});
 const deferPayment=()=>{if(purchaseBusyRef.current)return;const id=paymentPurchaseId.current;if(id)openPurchaseRecord(id);else closePayment()};
 const confirmPurchase=()=>withPurchaseBusy(async()=>{
  // Only the explicit demonstration callback can complete this local purchase.
  if(!paymentOpen||!paymentPurchaseId.current||paymentMethod!=="钱包余额"&&Date.now()>=paymentExpires){setPaymentError("支付二维码已过期，请刷新。");return}
  try{const id=await persistPurchase(true,paymentPurchaseId.current);openPurchaseRecord(id)}catch(e){setPaymentError(e instanceof Error?e.message:"采购保存失败")}
 });
 const submit=()=>{
  setError("");
  try{
   const selected=items.filter(p=>chosen.includes(p.id));
   if(selected.some(p=>!selectedSkusFor(p).length))throw Error("每款商品至少选择一个 SKU / 变体");
   const batch=addSelectedCatalogProducts(organizationId,memberId,selected.map(p=>toCollected(p,priceMode,selectedSkusFor(p))),
     batchMode==="new"?{kind:"new",name:batchName}:{kind:"existing",id:batchId});
   setCollectOpen(false);setActive(null);setChosen([]);setExcludedSkus([]);setTargetCountry("");setNotice("已将 "+selected.length+" 件商品、"+selectedVariantCount+" 个选定 SKU 保存到「我的数据 / 采集批次」："+batch.name+"。采集方式："+(priceMode==="landed"?"各国家总成本明细":"仅供货价格")+"；已保留货源与SKU关联。");
  }catch(e){setError(e instanceof Error?e.message:"保存失败")}
 };
 const choose=(id:string)=>setChosen(ids=>ids.includes(id)?ids.filter(v=>v!==id):[...ids,id]);
 useEffect(()=>{
  if(!active&&!collectOpen)return;
  const dismiss=(e:KeyboardEvent)=>{if(e.key==="Escape"){if(paymentOpen){deferPayment();return}setActive(null);setCollectOpen(false);setPurchase(null);setPurchaseError("")}};
  window.addEventListener("keydown",dismiss);return()=>window.removeEventListener("keydown",dismiss);
 },[active,collectOpen,paymentOpen]);
 return <div className={css.page+(embedded?" "+storeCss.commerceEmbedded:"")} aria-label="硕米优选" data-selected-market={embedded?undefined:"true"} data-organization={organizationId}>
  {!embedded&&<><header className={css.header}><div><small>供应市场 / 硕米优选</small><h1>硕米优选</h1><p>全球优质货源共享市场 · 现货、定制与 POD · 多仓供货 · 支持一件代发筛选</p></div><button type="button" onClick={()=>router.push("/workbench/supply/applications?preview=1")}>申请加入硕米优选</button></header>
  <section className={css.metrics} aria-label="货盘概览">
   {[["货盘商品",items.length],["供应商数量",new Set(items.map(p=>p.supplierId)).size],["货源国家",origins.length],["可配送国家",destinations.length]].map(([label,value])=><div key={label} className={css.metric}><strong>{value}</strong><span>{label}</span></div>)}
  </section>
  <section className={css.products} aria-label="货盘商品">
   <div className={css.toolbar}><div><h2>优选商品</h2><p>供货、配送与一件代发信息均为演示资料，正式业务以供应商审核的仓库履约规则为准。</p></div></div>
   <div className={css.filterPanel} aria-label="货盘筛选条件">
    <label className={css.filterField}>货源国家<select aria-label="货源国家" value={country} onChange={e=>{setCountry(e.target.value);setPage(1)}}><option>全部货源</option>{origins.map(v=><option key={v}>{v}</option>)}</select></label>
    <label className={css.filterField}>可配送国家<select aria-label="可配送国家" value={destination} onChange={e=>{setDestination(e.target.value);setPage(1)}}><option>全部国家</option>{destinations.map(v=><option key={v}>{v}</option>)}</select></label>
    <fieldset className={css.supplyTypeField}><legend>供货类型</legend><div className={css.segmented}>{["全部","现货","定制","POD"].map(t=><button type="button" key={t} className={supplyType===t?css.selected:""} aria-pressed={supplyType===t} onClick={()=>{setSupplyType(t);setPage(1)}}>{t}</button>)}</div></fieldset>
    <label className={css.moqSliderField}>起订量（MOQ） <strong>≤ {moqLimit} 件</strong><input type="range" aria-label="起订量" min="1" max="100" step="1" value={moqLimit} onChange={e=>{setMoqLimit(Number(e.target.value));setPage(1)}}/><span>1 件 <small>100 件</small></span></label>
    <div className={css.checkFilters}>
     <label><input type="checkbox" checked={singleOnly} onChange={e=>{setSingleOnly(e.target.checked);setPage(1)}}/>仅看 1 件起订</label>
     <label><input type="checkbox" checked={dropshipOnly} onChange={e=>{setDropshipOnly(e.target.checked);setPage(1)}}/>仅看支持一件代发</label>
    </div>
    <label className={css.filterField}>商品类目<select aria-label="商品类目" value={category} onChange={e=>{setCategory(e.target.value);setPage(1)}}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
    <div className={css.search}><Search size={17}/><input aria-label="搜索优选商品" placeholder="搜索商品、SKU或供货商" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){setAppliedQuery(query.trim());setPage(1)}}}/></div>
    <button type="button" className={css.primary} onClick={()=>{setAppliedQuery(query.trim());setPage(1)}}>确定</button>
   </div>
   <div className={css.listBar}>
    <nav className={css.typeTabs} aria-label="商品供货类型">{["全部","现货","定制","POD"].map(t=><button type="button" key={t} className={supplyType===t?css.selected:""} aria-pressed={supplyType===t} onClick={()=>{setSupplyType(t);setPage(1)}}>{t==="全部"?"全部商品":t}（{items.filter(p=>t==="全部"||p.supplyType===t).length}）</button>)}</nav>
    <select aria-label="商品排序" value={sortBy} onChange={e=>setSortBy(e.target.value)}><option>综合排序</option><option>起订量升序</option><option>价格升序</option><option>价格降序</option></select>
   </div>
   {filtered.length?<><div className={css.grid}>
    {shown.map(item=><article key={item.id} className={css.product} data-selected-product={item.id}>
     <div className={css.placeholder}>{item.images[0]||item.skus.find(s=>s.images?.length)?.images?.[0]?<img className={css.coverImage} src={item.images[0]||item.skus.find(s=>s.images?.length)?.images?.[0]} alt={item.name}/>:<><PackageSearch size={32}/><small>暂无商品图片</small></>}<label className={css.selectItem}><input type="checkbox" aria-label={"选择"+item.name} checked={chosen.includes(item.id)} onChange={()=>choose(item.id)}/>选择</label></div>
     <div className={css.details}>
      <h3>{item.name}</h3>
      <div className={css.cardBadges}><span className={css.countryTag}>{item.warehouseCountry?item.warehouseCountry+"仓":"仓库待确认"}</span><span className={item.supplyType==="POD"?css.typePod:item.supplyType==="定制"?css.typeCustom:item.supplyType==="现货"?css.typeStock:css.typeUnknown}>{item.supplyType??"待确认"}</span></div>
      <p title={item.supplierName}>{item.supplierName}</p>
      <div className={css.offerInfo}><span>起订量 <strong>{item.moq} 件</strong></span><span className={item.dropship===true?css.dropshipYes:css.dropshipNeutral}>{item.dropship===true?"✓ 支持一件代发":item.dropship===false?"不支持一件代发":"一件代发待确认"}</span></div>
      <div className={css.price}>{item.price>0?"¥"+item.price.toFixed(2)+" 起":"供货价待核"}</div>
      <div className={css.shipping}>可配送：{item.shipToCountries?.length?item.shipToCountries.join("、"):"待确认"}</div>
      <div className={css.cardActions}><button type="button" onClick={()=>openProduct(item.id)}>查看详情</button><button type="button" className={css.primary} onClick={()=>{setChosen([item.id]);setExcludedSkus([]);setTargetCountry("");setCollectOpen(true);setError("")}}>加入采集批次</button></div>
     </div></article>)}
   </div><div className={css.pagination}><span>共 {filtered.length} 件商品</span><div><button type="button" disabled={page<=1} onClick={()=>setPage(v=>v-1)}>上一页</button><span>{Math.min(page,totalPages)} / {totalPages}</span><button type="button" disabled={page>=totalPages} onClick={()=>setPage(v=>v+1)}>下一页</button></div></div></>:
   <div className={css.empty}><PackageSearch size={30}/><h3>没有找到符合条件的商品</h3><p>请调整货源、配送国家、供货类型或搜索条件。</p></div>}
  </section>
  <PublishedSupplyCatalog kind="selected" items={releasedSelected.filter(item=>(item.name+" "+item.description+" "+item.fields.join(" ")).toLowerCase().includes(appliedQuery.toLowerCase())&&(supplyType==="全部"||item.fields[1]===supplyType)&&country==="全部货源"&&destination==="全部国家"&&category==="全部类目"&&!singleOnly&&!dropshipOnly)}/>
  {notice?<div className={css.notice} role="status"><CheckCircle2 size={18}/>{notice}<button type="button" onClick={()=>router.push("/workbench/data/mine?preview=1")}>前往我的数据</button></div>:null}
  {chosen.length?<div className={css.bulk}><span>已选择 {chosen.length} 件商品</span><button type="button" className={css.primary} onClick={()=>{setExcludedSkus([]);setTargetCountry("");setCollectOpen(true);setError("")}}>加入我的采集批次</button><button type="button" onClick={()=>setChosen([])}>取消选择</button></div>:null}
  <p className={css.disclaimer}>本页为前端演示货盘。模拟审核、供应商、价格、库存和配送范围不代表真实认证；正式跨企业共享及供货交易须接入服务端权限、审核、库存和结算接口。当前只创建个人采集副本，不自动上架或采购。加入硕米优选不保证订单。</p></>}
  {embedded&&!current&&notice&&<div className={css.overlay}><section className={css.modal} role="dialog" aria-label="优选商品详情"><header><h2>采购信息</h2><button type="button" onClick={nav.back}>关闭</button></header><p role="alert">{notice}</p></section></div>}
  {current&&!collectOpen?<div className={css.overlay} onMouseDown={e=>{if(e.target===e.currentTarget)closeProduct()}}><section className={css.modal} role="dialog" aria-modal="true" aria-label="优选商品详情"><header><h2>商品与供货信息</h2><div>{embedded&&nav.canBack&&<button type="button" onClick={nav.back} disabled={purchaseBusy}>返回上一级</button>}<button type="button" onClick={closeProduct} disabled={purchaseBusy}>关闭</button></div></header>
   <div className={css.modalBody}><aside className={css.galleryColumn}>
    <div className={css.squareGallery} aria-label="商品图片轮播">
     {activePhoto&&!imageFailed?<a className={css.fullPhoto} href={activePhoto} target="_blank" rel="noreferrer" aria-label="查看商品原图"><img key={activePhoto} src={activePhoto} alt={current.name+" · "+(selectedSku?.label||"商品")+" · 图片 "+(photoIndex+1)} onError={()=>setImageFailed(true)}/></a>:<div className={css.emptySquare}><PackageSearch size={42}/><span>{skuPhotos.length?"图片暂不可用":"暂无商品图片"}</span></div>}
     {skuPhotos.length>1?<div className={css.galleryPaging}><button type="button" aria-label="上一张商品图片" onClick={()=>{setPhotoIndex(v=>(v+skuPhotos.length-1)%skuPhotos.length);setImageFailed(false)}}>上一张</button><span>{Math.min(photoIndex+1,skuPhotos.length)} / {skuPhotos.length}</span><button type="button" aria-label="下一张商品图片" onClick={()=>{setPhotoIndex(v=>(v+1)%skuPhotos.length);setImageFailed(false)}}>下一张</button></div>:null}
    </div>
    {skuPhotos.length>1?<div className={css.galleryThumbs}>{skuPhotos.map((src,i)=><button type="button" aria-label={"查看商品图片 "+(i+1)} key={src+"-"+i} aria-pressed={photoIndex===i} onClick={()=>{setPhotoIndex(i);setImageFailed(false)}}><img src={src} alt={"缩略图 "+(i+1)}/></button>)}</div>:null}
    <div className={css.variantPicker}><strong>选择 SKU / 变体</strong><div className={css.variantChoices}>{current.skus.map(s=><button type="button" aria-label={"选择变体 "+s.label} aria-pressed={selectedSku?.id===s.id} disabled={Boolean(purchase)&&purchase?.skuId!==s.id} key={s.id} onClick={()=>setSku(s.id)}>{s.label}</button>)}</div>
     {selectedSku?<div className={css.variantFacts}><span>SKU：{selectedSku.id}</span><span>供货价：{selectedSku.price>0?formatMoney(selectedSku.price,current.quotationCurrency||"CNY"):"待供应商报价"}</span><span>库存：{selectedSku.stock}</span>{partnerSelection&&<span>履约：第三方合作仓（演示）</span>}{(demoSupplyPaused(organizationId,memberId,current.id)||skuPurchaseStopped(organizationId,memberId,current.id,selectedSku.id))&&<span>暂停供货 · 暂不接受新采购</span>}</div>:null}
    </div>

   </aside><div className={css.productOverview}><h3>{current.name}</h3><p>{current.description}</p><dl><dt>供货商</dt><dd>{current.supplierName}</dd><dt>认证状态</dt><dd>演示审核通过</dd><dt>货盘商品 ID</dt><dd>{current.id}</dd><dt>商品类目</dt><dd>{current.category}</dd><dt>供货类型</dt><dd>{current.supplyType??"待确认"}</dd><dt>货源国家</dt><dd>{terms?.warehouse||"待确认"}</dd><dt>一件代发</dt><dd>{terms?.dropship===true?"支持":terms?.dropship===false?"不支持":"待确认"}</dd><dt>来源版本</dt><dd>{current.version}</dd>
    
    <dt>当前 SKU</dt><dd>{selectedSku?.label||"待选择"} · {selectedSku?.id||"—"}</dd><dt>SKU 供货价</dt><dd>{selectedSku?.price?formatMoney(selectedSku.price,current.quotationCurrency||"CNY"):"待报价"}</dd><dt>SKU 库存</dt><dd>{selectedSku?.stock??"待提供"}</dd><dt>起订量</dt><dd>{terms?.moq??"待确认"}</dd><dt>发货地</dt><dd>{terms?.origin||"待确认"}</dd><dt>备货 / 出库时效</dt><dd>{terms?.dispatch||"待供应商提供"}</dd>
    <dt>包装重量</dt><dd>{terms?.weight!==undefined?terms.weight.toFixed(2)+" kg（演示）":"待供应商提供"}</dd>
    <dt>包装尺寸</dt><dd>{terms?.length&&terms.width&&terms.height?`${terms.length} × ${terms.width} × ${terms.height} cm（演示）`:"待供应商提供"}</dd>
    <dt>包装体积</dt><dd>{terms?.length&&terms.width&&terms.height?(terms.length*terms.width*terms.height/1000000).toFixed(4)+" m³（演示）":"待供应商提供"}</dd><dt>售后说明</dt><dd>{current.returns}</dd></dl></div></div>
   <section className={css.costEstimator} aria-label="目标国家成本测算">
    <header><h3>目标国家及成本</h3><label>目标国家<select aria-label="选择目标国家" value={targetCountry} disabled={Boolean(purchase)} onChange={e=>setTargetCountry(e.target.value)}><option value="">请选择配送国家</option>{purchase&&!(terms?.countries||[]).includes(targetCountry)?<option value={targetCountry}>{targetCountry}（暂不支持配送）</option>:null}{(terms?.countries||[]).map(c=><option key={c} value={c}>{c}</option>)}</select></label></header>
    <div className={css.costBreakdown}>
     <div><span>SKU 供货价</span><strong>{selectedSku?.price?formatMoney(selectedSku.price,current.quotationCurrency||"CNY"):"待报价"}</strong></div>
     <div><span>质检 / 打包 / 贴标</span><strong>{terms?.fees?.inspection!=null&&terms.fees.packing!=null&&terms.fees.labeling!=null?formatMoney(terms.fees.inspection+terms.fees.packing+terms.fees.labeling,terms.fees.currency):"待报价"}</strong></div>
     <div><span>目标国家运费</span><strong>{targetCountry?(terms?.shipping.find(q=>q.country===targetCountry)?.freight!=null?formatMoney(terms.shipping.find(q=>q.country===targetCountry)!.freight!,terms.shipping.find(q=>q.country===targetCountry)!.currency):"待报价"):"请选择国家"}</strong></div>
     <div className={css.costTotal}><span>预计单件总成本</span><strong>{selectedCost?.unitTotal!=null?formatMoney(selectedCost.unitTotal,selectedCost.currency):"—"}</strong></div>
    </div>
    <small>演示测算，不含税费、平台佣金及其他未报价费用。{purchase?"配送国家与 SKU 已按订单锁定。":"切换国家或 SKU 自动更新。"}</small>
   </section>
   <section className={css.logisticsSection} aria-label="各国家物流报价"><header><h3>各国家运费与配送时效</h3><span>演示报价，正式以供应商确认及实际重量、体积为准</span></header>
    <div className={css.skuTable}><table><thead><tr><th>配送国家</th><th>运输方式</th><th>预计运费 / 件</th><th>运输时效</th></tr></thead><tbody>
    {(terms?.countries||[]).map(country=>{const quote=terms?.shipping.find(q=>q.country===country);return <tr key={country}><td>{country}</td><td>{quote?.method||"待确认"}</td><td>{quote?.freight===null||quote?.freight===undefined?"待供应商报价":formatMoney(quote.freight,quote.currency)+"（演示）"}</td><td>{quote?.transitDays||"待供应商提供"}</td></tr>})}
    {!terms?.countries.length?<tr><td colSpan={4}>当前 SKU 可配送国家及物流报价待供应商提供</td></tr>:null}
    </tbody></table></div><p>运输时效不包含备货 / 出库时间；具体费用需按 SKU、数量、目的地邮编与计费重量核算。</p></section>
   {purchase&&purchase.productId===current.id?<section className={css.purchaseSummary} aria-label="关联订单及采购结算"><header><h3>关联订单</h3><span>订单信息自动关联 · 演示采购</span></header><div className={css.purchaseTable}><table><thead><tr><th>订单编号</th><th>所属店铺 / 站点</th><th>商品 / SKU</th><th>配送国家</th><th>数量</th><th>订单金额</th></tr></thead><tbody><tr><td>{purchase.orderId}</td><td>{purchase.storeName} · {purchase.region}</td><td>{current.name} · {selectedSku?.label}</td><td>{purchase.destinationCountry}</td><td>{purchase.quantity} 件</td><td>{purchase.orderAmount||"—"}</td></tr></tbody></table></div><div className={css.purchaseTotals} data-external-payment="true"><div><span>采购数量</span><strong>{purchase.quantity} 件</strong></div><div><span>本次采购应付</span><strong>{purchaseTotal===null?"待报价":formatMoney(purchaseTotal,"CNY")}</strong></div></div><small>{purchase.pendingPurchaseId?"该采购单已提交，可继续支付。":"提交采购后进入待支付，立即支付则同时打开支付窗口。"} 支持钱包余额支付及微信、支付宝扫码支付。当前为演示流程，不产生真实支付。</small>{purchaseError?<p role="alert">{purchaseError}</p>:null}</section>:null}
   <footer><button type="button" onClick={cancelProduct} disabled={purchaseBusy}>取消</button>{purchase&&purchase.productId===current.id?<>{!purchase.pendingPurchaseId&&<button type="button" disabled={purchaseBusy||demoSupplyPaused(organizationId,memberId,current.id)||!!selectedSku&&skuPurchaseStopped(organizationId,memberId,current.id,selectedSku.id)||selectedSku?.id!==purchase.skuId||!selectedSku||(terms?.moq??current.moq)>purchase.quantity||selectedSku.stock<purchase.quantity||purchaseTotal===null||purchaseTotal<=0} onClick={submitProcurement}>提交采购</button>}<button type="button" className={css.primary} disabled={purchaseBusy||(!purchase.pendingPurchaseId&&(demoSupplyPaused(organizationId,memberId,current.id)||!!selectedSku&&skuPurchaseStopped(organizationId,memberId,current.id,selectedSku.id)))||selectedSku?.id!==purchase.skuId||!selectedSku||(terms?.moq??current.moq)>purchase.quantity||(!purchase.pendingPurchaseId&&selectedSku.stock<purchase.quantity)||purchaseTotal===null||purchaseTotal<=0} onClick={beginPayment}>{purchase.pendingPurchaseId?"继续支付":"立即支付"}</button></>:<button type="button" className={css.primary} onClick={()=>{setChosen([current.id]);setExcludedSkus([]);setCollectOpen(true);setError("")}}>加入采集批次</button>}</footer>
  </section></div>:null}
  {paymentOpen&&purchase&&purchaseTotal!==null?<dialog ref={paymentDialog} className={css.paymentDialog} aria-label="确认支付" onCancel={e=>{e.preventDefault();deferPayment()}}><form onSubmit={e=>e.preventDefault()}><header><h2>确认支付</h2><button type="button" aria-label="关闭支付确认" disabled={purchaseBusy} onClick={deferPayment}>×</button></header><div className={css.paymentAmount}><span>本次采购应付</span><strong>{formatMoney(purchaseTotal,"CNY")}</strong><small>商品采购 · {purchase.quantity} 件</small></div><div className={css.paymentMethods}>{(["钱包余额","微信支付","支付宝"] as const).map(method=><button key={method} type="button" aria-pressed={method===paymentMethod} disabled={purchaseBusy||method==="钱包余额"&&!canUseWallet||procurementDebitExists&&method!=="钱包余额"} onClick={()=>refreshPayment(method)}><span style={{color:method==="钱包余额"?"#7367f0":method==="微信支付"?"#07c160":"#1677ff"}}>●</span> {method}</button>)}</div>{paymentMethod==="钱包余额"?<div className={css.paymentQr}><strong>企业钱包可用余额：{formatMoney(wallet.recordedBalance,"CNY")}</strong><small>{!wallet.ok?"钱包账本待核对":procurementDebitExists?"已有钱包扣款凭证，确认后恢复原交易，不会重复扣款。":wallet.recordedBalance<purchaseTotal?"余额不足，请充值或选择扫码支付":"支付后余额："+formatMoney(wallet.recordedBalance-purchaseTotal,"CNY")}</small><small>{procurementDebitExists?"恢复原采购单状态。仅为演示。":"确认后扣减钱包余额，并同步采购单状态。仅为演示。"}</small></div>:<><div className={css.paymentQr}><div className={css.paymentQrPreview}><QrCode size={112} color="#222"/><span>演示 · 不可扫码</span></div><strong>{paymentRemaining?"请使用"+paymentMethod+"扫码支付":"二维码已过期"}</strong><small>{paymentRemaining?"等待支付 · "+Math.floor(paymentRemaining/60)+":"+String(paymentRemaining%60).padStart(2,"0"):"请刷新二维码后重试"}</small><button type="button" onClick={()=>refreshPayment(paymentMethod)}>刷新二维码</button></div><small className={css.paymentHint}>尚未接入真实商户接口。以下按钮仅用于模拟第三方支付成功回调。</small></>}{paymentError?<p role="alert">{paymentError}</p>:null}<footer><button type="button" disabled={purchaseBusy} onClick={deferPayment}>稍后支付</button><button type="button" className={css.primary} disabled={purchaseBusy||(paymentMethod==="钱包余额"?(!canUseWallet||!wallet.ok||wallet.recordedBalance<purchaseTotal&&!hasDemoProcurementDebit(organizationId,purchase.storeId,purchase.pendingPurchaseId??"")):!paymentRemaining)} onClick={confirmPurchase}>{paymentMethod==="钱包余额"?"确认钱包支付":"模拟支付成功"}</button></footer></form></dialog>:null}
  {collectOpen?<div className={css.overlay} onMouseDown={e=>{if(e.target===e.currentTarget)setCollectOpen(false)}}><section className={css.modal} role="dialog" aria-modal="true" aria-label="加入我的采集批次">
   <header><h2>加入我的采集批次</h2><button type="button" onClick={()=>setCollectOpen(false)}>关闭</button></header>
   <p>已选择 {chosen.length} 件商品、{selectedVariantCount} 个 SKU。默认采集全部变体，可取消不需要的颜色和规格；不修改共享货盘源数据。</p>
   <section className={css.collectionVariants} aria-label="选择采集变体">
    <div className={css.collectionVariantsTitle}><strong>选择采集的 SKU / 变体</strong><span>已选 {selectedVariantCount} / {selectedForCollection.reduce((n,p)=>n+p.skus.length,0)} 个</span></div>
    {selectedForCollection.map(product=><div className={css.collectionVariantGroup} key={product.id}>
     <div className={css.collectionVariantHead}><strong>{product.name}</strong><label><input type="checkbox" aria-label={"全选"+product.name+"变体"} checked={product.skus.every(s=>isSkuIncluded(product.id,s.id))} onChange={e=>toggleAllSkus(product,e.target.checked)}/>全选本商品</label></div>
     <div className={css.collectionVariantOptions}>{product.skus.map(s=><label key={s.id} className={css.collectionVariantOption}><input type="checkbox" aria-label={"采集变体 "+product.name+" "+s.label} checked={isSkuIncluded(product.id,s.id)} onChange={()=>toggleSku(product.id,s.id)}/><span><strong>{s.label}</strong><small>{s.id} · {s.price>0?formatMoney(s.price,product.quotationCurrency||"CNY"):"待报价"}</small></span></label>)}</div>
     {!selectedSkusFor(product).length?<small className={css.variantWarning}>请至少选择一个变体</small>:null}
    </div>)}
   </section>
   <div className={css.collectionPricing}>
    <fieldset><legend>采集价格方式</legend><label><input type="radio" name="collection-price-mode" checked={priceMode==="landed"} onChange={()=>setPriceMode("landed")}/>按总成本采集</label><label><input type="radio" name="collection-price-mode" checked={priceMode==="supply"} onChange={()=>setPriceMode("supply")}/>只采集供货价格</label></fieldset>
    <p>{priceMode==="landed"?"按已选 SKU 采集全部可配送国家的供货价、质检、打包、贴标、运费及单件总成本。": "采集已选 SKU 的供货价及其可配送国家资料，不以任何国家运费覆盖供货价。"}<br/>{priceMode==="landed"?(collectionCostReady?"全部已提供的国家报价完整，可分别保留。":"其中 "+incompleteCosts.length+" 条 SKU / 国家报价不完整，仍保留为“待报价”，不计算虚假总价。"):"不同国家运费作为供货资料保留，不计入采集价格。"} 演示报价仅供参考。</p>
   </div>
   <div className={css.modeChoices}><label><input type="radio" name="batch-mode" checked={batchMode==="new"} onChange={()=>setBatchMode("new")}/>创建新批次</label><label><input type="radio" name="batch-mode" checked={batchMode==="existing"} onChange={()=>setBatchMode("existing")}/>加入已有批次</label></div>
   {batchMode==="new"?<label className={css.inputField}>批次名称<input aria-label="新批次名称" maxLength={80} value={batchName} onChange={e=>setBatchName(e.target.value)}/></label>:
    <label className={css.inputField}>选择「我的数据」中的采集批次<select aria-label="选择已有批次" value={batchId} onChange={e=>setBatchId(e.target.value)}><option value="">请选择批次</option>{ownedBatches.map(b=><option key={b.id} value={b.id}>{b.name} · {b.source}（{b.products.length} 件）</option>)}</select>{!ownedBatches.length?<small>当前账号没有可选的未归档批次，请先创建新批次。</small>:<small>与「我的数据 → 采集批次」同源；选择其他来源的批次后，将保留每件商品的原始来源。</small>}</label>}
   <p className={css.modalNote}>保存后在「我的数据 → 采集批次」查看，可继续按目标平台进行智能体优化、字段补全和刊登。没有自动购买或上架。</p>
   {error?<p className={css.error} role="alert">{error}</p>:null}
   <footer><button type="button" onClick={()=>setCollectOpen(false)}>取消</button><button type="button" className={css.primary} onClick={submit}>确认加入</button></footer>
  </section></div>:null}
 {!embedded&&local.view&&<CommerceDialogHost organizationId={organizationId} memberId={memberId} view={local.view} navigation={local.navigation}/>}
 </div>;
}
