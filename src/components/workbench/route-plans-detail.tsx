"use client";
import {useEffect,useRef,useState} from "react";
import type {useRouter} from "next/navigation";
import styles from "./route-detail-preview.module.css";
import {useAdminDemoReleases} from "./admin-demo-catalog";
import {WorkbenchDateRange} from "./workbench-date-picker";
import {plansDemoFacts,plansDemoWalletCredit,plansDemoPurchases,plansDemoRates,demoPriceCny} from "./plans-demo-facts";
import {buildShowcaseResourceLedger} from "./showcase-resource-ledger";
import {ledgerTime,ledgerDay,ledgerCategory,usagePresentation,usageBalancePresentation,orderPresentation} from "@/lib/workbench/business-ledger-display";
import {initializeMeterDemo} from "./showcase-metering";
import {formatMeterBytes,GIB} from "./showcase-meter-state";
import {wantsWorkbenchFixtures} from "./admin-eight-project-workspace";
import {useDemoPurchases,commitDemoPurchase,commitDemoPurchaseItems,demoStoragePeriods,type DemoPurchaseItem} from "./showcase-purchases";
import {useShowcaseSuite} from "./account/showcase-account-state";
import {useDemoStoreBindings,countConsumedStorePeriods,countPoolConsumedStorePeriods,demoStoreServiceActive} from "./store-binding-demo";
import {getDemoMembership} from "../../../showcase/demo-identity";
import {downloadDemoCsv,type DetailState} from "./route-detail-shared";

function priceOf(type:string,quantity:number):number{
 return demoPriceCny(type,quantity);
}
type TablePageState={page:number;size:number};
function LedgerPagination({name,total,page,size,onPage,onSize}:{name:string;total:number;page:number;size:number;onPage:(page:number)=>void;onSize:(size:number)=>void}){
 const count=Math.max(1,Math.ceil(total/size));
 const current=Math.min(Math.max(1,page),count);
 return <div className={styles.ledgerPagination} role="navigation" aria-label={name+"分页"}>
  <div className={styles.ledgerPageSize}><label htmlFor={"ledger-size-"+name}>每页显示</label><select id={"ledger-size-"+name} aria-label={name+"每页显示"} value={size} onChange={e=>onSize(Number(e.target.value))}>{[10,20,50].map(n=><option key={n} value={n}>{n} 条</option>)}</select><span>共 {total} 条记录</span></div>
  <div className={styles.ledgerPageActions}><span aria-live="polite">第 {current} / {count} 页</span><button type="button" aria-label={name+"上一页"} disabled={current<=1} onClick={()=>onPage(current-1)}>上一页</button><button type="button" aria-label={name+"下一页"} disabled={current>=count} onClick={()=>onPage(current+1)}>下一页</button></div>
 </div>;
}
export function PlanDetail({ pathname, active, setActive, query, setQuery, submit, filters, setFilter, resetFilters, router, organizationId,memberId }: DetailState & { pathname: string; router: ReturnType<typeof useRouter>;organizationId:string;memberId:string }) {
  const [purchaseAmounts,setPurchaseAmounts]=useState<Record<string,string>>({});
  const publishedPackages=useAdminDemoReleases("packages");
  const {purchases:demoPurchases,setPurchases:setDemoPurchases,totals:demoTotals,meter,usage:metered,gross:demoGross}=useDemoPurchases(organizationId);
  const {state:enterpriseSuite}=useShowcaseSuite();
  const organizationAdmin=memberId==="admin"||getDemoMembership({organizationId,memberId})?.role==="管理员";
  const bindingSummary=useDemoStoreBindings(organizationId,memberId,organizationAdmin);
  const memberVisibleStores=organizationAdmin?bindingSummary.organizationCount:bindingSummary.visibleCount;
  const assignedStorePeriods=organizationId==="SM-ENT-000001"?Object.values(enterpriseSuite.storeAllocations).reduce((sum,value)=>sum+(Number(value)||0),0):0;
  const consumedStorePeriods=countPoolConsumedStorePeriods(bindingSummary.all);
  const activeServiceCount=bindingSummary.visible.filter(store=>demoStoreServiceActive(store)).length;
  const availableStorePeriods=organizationAdmin?Math.max(0,demoTotals.renewalPeriods-assignedStorePeriods-consumedStorePeriods):Math.max(0,organizationId==="SM-ENT-000001"?(enterpriseSuite.storeAllocations[memberId]||0):0);
  // The demo meter is separate from real provider billing; the same net quota is used across entitlement views.
  const allocated=(items:Record<string,number>)=>Object.values(items).reduce((sum,value)=>sum+(Number(value)||0),0);
  const assignedAi=organizationId==="SM-ENT-000001"?allocated(enterpriseSuite.pointAllocations):0;
  const assignedData=organizationId==="SM-ENT-000001"?allocated(enterpriseSuite.dataAllocations):0;
  const assignedStorage=organizationId==="SM-ENT-000001"?allocated(enterpriseSuite.allocations):0;
  const availableAi=organizationAdmin?Math.max(0,demoTotals.aiPoints-assignedAi):Math.max(0,enterpriseSuite.pointAllocations[memberId]||0);
  const availableData=organizationAdmin?Math.max(0,demoTotals.dataRows-assignedData):Math.max(0,enterpriseSuite.dataAllocations[memberId]||0);
  const availableStorage=organizationAdmin?Math.max(0,demoTotals.storageGiB-assignedStorage-metered.storageBytes/GIB):Math.max(0,enterpriseSuite.allocations[memberId]||0);
  const usageLedger=buildShowcaseResourceLedger(organizationId,demoPurchases,bindingSummary.all,organizationAdmin,memberId,Date.now(),meter);
  useEffect(()=>{if(pathname.endsWith("/plans/usage")&&organizationId==="SM-ENT-000001"&&memberId==="admin"&&!wantsWorkbenchFixtures(organizationId,memberId))initializeMeterDemo(organizationId,memberId)},[pathname,organizationId,memberId]);
  const meteredStorage=organizationAdmin?metered.storageBytes:0;
  const physicalStorageRemaining=Math.max(0,demoTotals.storageGiB-meteredStorage/GIB);
  const purchaseSubmitting=useRef(false);
  const [requestReview,setRequestReview]=useState<{type:string;quantity:number;quote:string;requestId:string;items?:DemoPurchaseItem[]}|null>(null);
  const [walletAmount,setWalletAmount]=useState("");
  const [invoiceOpen,setInvoiceOpen]=useState(false);
  const [requestNotice,setRequestNotice]=useState("");
  useEffect(()=>{
   if(!invoiceOpen)return;
   const onKey=(event:KeyboardEvent)=>{if(event.key==="Escape")setInvoiceOpen(false)};
   window.addEventListener("keydown",onKey);return()=>window.removeEventListener("keydown",onKey);
  },[invoiceOpen]);
  useEffect(()=>{
   if(!requestReview)return;
   const onKey=(event:KeyboardEvent)=>{if(event.key==="Escape"){event.preventDefault();setRequestReview(null)}};
   window.addEventListener("keydown",onKey);return()=>window.removeEventListener("keydown",onKey);
  },[requestReview]);
  const currentWallet=demoPurchases.length?demoPurchases[0].balanceAfter:(organizationId==="SM-ENT-000001"?plansDemoFacts.walletBalanceCny:0);
  const extraFor=(type:string)=>demoPurchases.filter(p=>p.type===type).reduce((sum,p)=>sum+p.quantity,0);
  const additionalSpent=demoPurchases.filter(p=>p.type!=="账户充值").reduce((sum,p)=>sum+p.amountCny,0);
  const additionalTopups=demoPurchases.filter(p=>p.type==="账户充值").reduce((sum,p)=>sum+p.amountCny,0);
  const openReview=(type:string,quantity:number,quote:string)=>{
   setRequestNotice("");purchaseSubmitting.current=false;
   if(!organizationAdmin){setRequestNotice("当前身份是企业子账号，不能使用企业钱包购买或充值。请联系本组织管理员购买并分配资源。");return;}
   if(!Number.isFinite(quantity)||quantity<=0){setRequestNotice("请输入大于 0 的有效数量或金额。");return}
   if(!Number.isSafeInteger(Math.round(quantity*100))||Math.abs(Math.round(quantity*100)-quantity*100)>0.000001){setRequestNotice("金额最多保留两位小数。");return}
   if((type==="店铺服务"||type==="企业存储")&&!Number.isInteger(quantity)){setRequestNotice("店铺续费期数和扩容 GiB 必须为整数。");return}
   if(type!=="账户充值"&&priceOf(type,quantity)>currentWallet){setRequestNotice("演示钱包余额不足，请调整购买数量。");return}
   setRequestReview({type,quantity,quote,requestId:crypto.randomUUID()});
  };
  const purchaseDetail=(type:string,quantity:number)=>type==="店铺服务"?quantity+" 期（每期 "+plansDemoRates.storePeriodDays+" 天）":type==="token 积分"?Math.round(quantity*plansDemoRates.aiPointsPerCny).toLocaleString("zh-CN")+" 积分":type==="数据资源"?Math.round(quantity/plansDemoRates.dataCnyPerRow).toLocaleString("zh-CN")+" 条":type==="企业存储"?quantity+" GiB / "+plansDemoRates.storagePeriodDays+" 天":"模拟钱包充值";
  const bundleItems=Object.entries(purchaseAmounts).filter(([type,value])=>["店铺服务","token 积分","数据资源","企业存储"].includes(type)&&value.trim()!=="").map(([type,value])=>({type,quantity:Number(value),detail:purchaseDetail(type,Number(value))}));
  const bundleTotal=Math.round(bundleItems.reduce((sum,item)=>sum+priceOf(item.type,item.quantity),0)*100)/100;
  const openBundle=()=>{
   setRequestNotice("");
   if(!organizationAdmin){setRequestNotice("只有当前组织管理员才能确认企业模拟交易。");return}
   if(bundleItems.length<2||bundleItems.some(({type,quantity})=>!Number.isFinite(quantity)||quantity<=0||Math.abs(quantity*100-Math.round(quantity*100))>0.000001||(["店铺服务","企业存储"].includes(type)&&!Number.isInteger(quantity)))){setRequestNotice("请至少填写两类有效资源数量或金额。");return}
   if(bundleTotal>currentWallet){setRequestNotice("演示钱包余额不足，请调整购买数量。");return}
   setRequestReview({type:"资源组合",quantity:bundleTotal,quote:bundleItems.map(item=>item.type+"："+item.detail+" · ¥"+priceOf(item.type,item.quantity).toFixed(2)).join("；"),requestId:crypto.randomUUID(),items:bundleItems});
  };
  const confirmPurchase=async()=>{
   if(!requestReview||purchaseSubmitting.current)return;
   if(!organizationAdmin){setRequestNotice("只有当前组织管理员才能确认企业模拟交易。");setRequestReview(null);return;}
   const {type,quantity,requestId}=requestReview;
   const detail=purchaseDetail(type,quantity);
   purchaseSubmitting.current=true;
   try{
    const next=requestReview.items?await commitDemoPurchaseItems(organizationId,requestReview.items,requestId):await commitDemoPurchase(organizationId,type,quantity,detail,requestId);
    setDemoPurchases(next);setRequestReview(null);setRequestNotice(type==="账户充值"?"模拟充值已到账（非真实付款）。":"模拟购买成功，权益已更新（非真实付款）。");
    setPurchaseAmounts(v=>requestReview.items?{}:({...v,[type]:""}));if(type==="账户充值")setWalletAmount("");
   }catch(e){setRequestNotice(e instanceof Error?e.message:"模拟交易失败，未扣款。");setRequestReview(null);}
   finally{purchaseSubmitting.current=false}
  };
  const [planDetail,setPlanDetail]=useState<{kind:"usage"|"order"|"wallet";row:string[]}|null>(null);
  const [walletPage,setWalletPage]=useState<TablePageState>({page:1,size:10});
  const [ordersPage,setOrdersPage]=useState<TablePageState>({page:1,size:10});
  const [usagePage,setUsagePage]=useState<TablePageState>({page:1,size:10});

  const [usageMovement,setUsageMovement]=useState("全部变动");
  const [usageStore,setUsageStore]=useState("全部店铺");
  const [usageTime,setUsageTime]=useState("全部时间");
  const [usageFrom,setUsageFrom]=useState("");
  const [usageUntil,setUsageUntil]=useState("");
  const [usageFiltersOpen,setUsageFiltersOpen]=useState(false);
  const [usageStoreSearch,setUsageStoreSearch]=useState("");
  const [usageFilterError,setUsageFilterError]=useState("");
  const [appliedUsage,setAppliedUsage]=useState({query:"",movement:"全部变动",store:"全部店铺",tab:"全部流水",time:"全部时间",from:"",until:""});
  type BillFilters={query:string;time:string;from:string;until:string;types:string[]};
  const emptyBillFilters=():BillFilters=>({query:"",time:"全部时间",from:"",until:"",types:[]});
  const [orderDraft,setOrderDraft]=useState<BillFilters>(emptyBillFilters);
  const [appliedOrder,setAppliedOrder]=useState<BillFilters>(emptyBillFilters);
  const [orderAdvancedOpen,setOrderAdvancedOpen]=useState(false);
  const [billTypeSearch,setBillTypeSearch]=useState("");
  const [billFilterError,setBillFilterError]=useState("");
  const activeOrderFilterCount=Number(orderDraft.time!=="全部时间")+Number(orderDraft.types.length>0);
  const appliedOrderFilterCount=Number(appliedOrder.time!=="全部时间")+Number(appliedOrder.types.length>0);
  const billDay=ledgerDay;
  const todayShanghai=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const billDateMatches=(raw:string,f:BillFilters)=>{
    if(f.time==="全部时间")return true;
    const date=billDay(raw);if(!date)return false;
    const today=todayShanghai();
    if(f.time==="自定义")return (!f.from||date>=f.from)&&(!f.until||date<=f.until);
    if(f.time==="本月")return date.slice(0,7)===today.slice(0,7);
    if(f.time==="今天")return date===today;
    const duration=f.time==="近7天"?7:f.time==="近30天"?30:0;
    if(!duration)return true;
    const start=new Date(today+"T00:00:00Z");start.setUTCDate(start.getUTCDate()-duration+1);
    return date>=start.toISOString().slice(0,10)&&date<=today;
  };
  const orderMatches=(r:string[])=>[...r,...orderPresentation(r)].join(" ").toLowerCase().includes(appliedOrder.query.toLowerCase())&&
    billDateMatches(r[0],appliedOrder)&&
    (!appliedOrder.types.length||appliedOrder.types.includes(ledgerCategory(r[1])));

  const purchaseValue=(label:string)=>Number(purchaseAmounts[label]||0);
  const positivePurchase=(label:string)=>Number.isFinite(purchaseValue(label))&&purchaseValue(label)>0;
  const purchaseEstimate=(label:string)=>!positivePurchase(label)?"请先输入数量或金额":label==="店铺服务"?"预计扣款：¥"+(purchaseValue(label)*168).toFixed(2)+" · 计入企业续费期数余额":label==="企业存储"?"预计费用：¥"+purchaseValue(label).toFixed(2)+" · 有效期 30 天":label==="token 积分"?"可兑换 "+Math.round(purchaseValue(label)*plansDemoRates.aiPointsPerCny).toLocaleString("en-US")+" 积分":label==="数据资源"?"可兑换 "+Math.round(purchaseValue(label)/plansDemoRates.dataCnyPerRow).toLocaleString("en-US")+" 条数据":"按资源规则计算";
  const usageRowMatches=(r:string[])=>[...r,...usagePresentation(r)].join(" ").toLowerCase().includes(appliedUsage.query.toLowerCase())&&(appliedUsage.tab==="全部"||appliedUsage.tab==="全部流水"||ledgerCategory(r[1])===ledgerCategory(appliedUsage.tab))&&(appliedUsage.movement==="全部变动"||(appliedUsage.movement==="扣减"?(r[4].startsWith("-")&&!(r[1]==="企业存储"&&r[3].includes("释放")))||(r[1]==="企业存储"&&r[3].includes("保存模拟交付")):appliedUsage.movement==="充值"?r[4].startsWith("+")&&!r[3].includes("保存模拟交付"):r[3].includes("赠送")))&&(appliedUsage.store==="全部店铺"||r.join(" ").includes(appliedUsage.store))&&billDateMatches(r[0],{time:appliedUsage.time,from:appliedUsage.from,until:appliedUsage.until,query:"",types:[]});
  const primaryOrganization=organizationId==="SM-ENT-000001";
  const historicalPurchases=primaryOrganization?plansDemoPurchases:[];
  const historicalCredit=primaryOrganization?plansDemoWalletCredit:null;
  const externalPurchaseRows:string[][]=[];
  if(typeof window!=="undefined"&&organizationAdmin){
   try{const prefix="shuomi:demo-orders:"+organizationId+":";for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k?.startsWith(prefix))continue;const orders=JSON.parse(localStorage.getItem(k)||"[]");if(!Array.isArray(orders))continue;for(const o of orders){const p=o.purchasePayment;if(p?.demo===true&&p.status==="模拟支付成功"&&Number.isFinite(p.amountCny)&&["微信支付","支付宝"].includes(p.method))externalPurchaseRows.push([new Date(p.paidAt).toISOString(),"商品采购",o.id+" · "+o.name+" · "+p.method,"¥"+p.amountCny.toFixed(2),p.status]);}}}catch{}
  }
  const rows: string[][] = pathname.endsWith("usage") ? usageLedger.rows : [...externalPurchaseRows,...(historicalCredit?[[historicalCredit.occurredAt,"钱包充值",historicalCredit.description+" · "+historicalCredit.id,`¥${historicalCredit.amountCny.toLocaleString("zh-CN")}.00`,historicalCredit.status]]:[]),...historicalPurchases.map(p=>[p.at,p.type,p.detail+" · "+p.id,`¥${p.amountCny.toLocaleString("zh-CN")}.00`,p.status]),...demoPurchases.map(p=>[p.at,p.type,p.detail+" · "+p.id,"¥"+p.amountCny.toFixed(2),p.status])];
  const walletRows=[
   ...(historicalCredit?[{id:"credit",at:historicalCredit.occurredAt,type:"模拟充值",detail:historicalCredit.description,amount:"+"+"¥"+historicalCredit.amountCny.toLocaleString("zh-CN")+".00",balance:"¥10,000.00"}]:[]),
   ...historicalPurchases.map((p,i)=>({id:p.id,at:p.at,type:"模拟购买",detail:p.type+" · "+p.detail,amount:"-¥"+p.amountCny.toLocaleString("zh-CN")+".00",balance:"¥"+((historicalCredit?.amountCny||0)-historicalPurchases.slice(0,i+1).reduce((v,item)=>v+item.amountCny,0)).toLocaleString("zh-CN")+".00"})),
   ...demoPurchases.map(p=>({id:p.id,at:p.at,type:p.status,detail:p.type+" · "+p.detail,amount:(p.type==="账户充值"?"+":"-")+"¥"+p.amountCny.toFixed(2),balance:"¥"+p.balanceAfter.toFixed(2)}))
  ];
  const billTypes=[...new Set(rows.map(r=>ledgerCategory(r[1])).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"zh-CN"));
  const toggleBillChoice=(value:string)=>setOrderDraft(v=>({...v,types:v.types.includes(value)?v.types.filter(x=>x!==value):[...v.types,value]}));
  const applyBillFilters=()=>{
    if(orderDraft.time==="自定义"&&(!orderDraft.from||!orderDraft.until||orderDraft.from>orderDraft.until)){setBillFilterError("请选择完整且有效的起止日期。");setOrderAdvancedOpen(true);return;}
    setBillFilterError("");setAppliedOrder({...orderDraft,query:orderDraft.query.trim()});setOrdersPage(v=>({...v,page:1}));setOrderAdvancedOpen(false);
  };
  const filteredOrderRows=pathname.endsWith("orders")?rows.filter(orderMatches):[];
  const filteredUsageRows=pathname.endsWith("usage")?rows.filter(usageRowMatches):[];
  const pageSlice=<T,>(items:T[],pager:TablePageState):T[]=>items.slice((Math.min(pager.page,Math.max(1,Math.ceil(items.length/pager.size)))-1)*pager.size,Math.min(pager.page,Math.max(1,Math.ceil(items.length/pager.size)))*pager.size);
  const updatePage=(set:React.Dispatch<React.SetStateAction<TablePageState>>)=>(page:number)=>set(v=>({...v,page}));
  const updateSize=(set:React.Dispatch<React.SetStateAction<TablePageState>>)=>(size:number)=>set({page:1,size});
  const reviewDialog=requestReview?<div className={styles.planDetailBackdrop} onMouseDown={event=>{if(event.target===event.currentTarget)setRequestReview(null)}}>
   <section className={styles.planDetailDialog} role="dialog" aria-modal="true" aria-label="确认模拟购买">
    <header><div><h2>确认{requestReview.type==="账户充值"?"模拟充值":"模拟购买"}</h2><p>仅使用演示钱包和本地模拟权益，不会扣除真实资金，也不会创建真实支付订单。</p></div><button type="button" aria-label="关闭申请弹窗" onClick={()=>setRequestReview(null)}>×</button></header>
    <dl><div><dt>资源类型</dt><dd>{requestReview.type}</dd></div><div><dt>数量或金额</dt><dd>{requestReview.quantity}{requestReview.type==="店铺服务"?" 期":requestReview.type==="企业存储"?" GiB":" 元"}</dd></div><div><dt>本次金额</dt><dd>¥{priceOf(requestReview.type,requestReview.quantity).toFixed(2)}</dd></div><div><dt>当前演示钱包余额</dt><dd>¥{currentWallet.toFixed(2)}</dd></div><div><dt>购买说明</dt><dd>{requestReview.quote}</dd></div></dl>
    <footer><button type="button" onClick={()=>setRequestReview(null)}>返回修改</button><button type="button" className={styles.primary} onClick={confirmPurchase}>确认{requestReview.type==="账户充值"?"模拟充值":"购买并扣除演示余额"}</button></footer>
   </section>
  </div>:null;
  const draftAlert=requestNotice?<p className={styles.planEmpty} role="status">{requestNotice}</p>:null;

  if (pathname.endsWith("options")) return <><section className={styles.noticeBar}><b>基础方案 · 按需使用</b><span>店铺服务按期购买，AI 积分、数据与企业存储扩容按需计费。</span></section><section className={`${styles.cards} ${styles.fourCards}`}>{[["店铺服务", "¥168 / 店 / 期", "每期为 30 天；各店铺独立计时，到期未续费停止使用。", "多店优惠按当前配置计算"], ["AI 积分", "¥1 = 10,000 积分", "充值后按模型与任务类型扣减，余额长期保留。", "按实际使用量扣除"], ["数据服务", "¥0.01 / 条", "按当前单价换算，按成功调用的数据条数扣减。", "余额长期保留"], ["企业存储", "¥1 / GiB / 30天", "默认共享 5 GiB；扩容按 GiB 计价，激活后独立计算 30 天。", "到期不自动续费"]].map(([title,price,description,note],i)=><article className={styles.card} data-tone={i} key={title}><h3>{title}</h3><h2>{price}</h2><p>{description}</p><small>{note}</small></article>)}</section>{publishedPackages.length>0&&<><section className={styles.planSectionHeading}><h2>官方发布方案</h2><p>当前已发布的演示方案介绍；实际兑换仍按上方现行计费标准，不将描述字段用于自动扣款。</p></section><section className={`${styles.cards} ${styles.fourCards}`}>{publishedPackages.map((item,i)=><article className={styles.card} data-tone={i%4} key={item.id}><h3>{item.name}</h3><small>V{item.version} · 目录已发布</small><p>{item.description}</p>{item.fields.filter(Boolean).map((field,index)=><p key={index}>{["计费周期","权益范围","方案标示售价"][index]}：{field}</p>)}<button type="button" onClick={()=>router.push("/workbench/plans/top-up?preview=1")}>查看现行充值与兑换规则</button></article>)}</section></>}</>;
  if (pathname.endsWith("entitlements")) return <>
  <section className={`${styles.cards} ${styles.fourCards} ${styles.planEntitlementCards}`}>
    <article className={styles.card} data-tone={0}>
      <div className={styles.cardTitle}><h3>店铺服务</h3><span>剩余可分配</span></div>
      <div className={styles.planEntitlementStoreSplit}>
        <div><small>已绑定店铺</small><strong>{memberVisibleStores}<em>家</em></strong></div>
        <div><small>剩余可分配期数</small><strong>{availableStorePeriods}<em>期</em></strong></div>
      </div>
      <div className={styles.planEntitlementNotes}><span>{organizationAdmin?`企业总期数：${demoTotals.renewalPeriods} 期 · 已分配：${assignedStorePeriods} 期`:`本人剩余可用期数：${availableStorePeriods} 期`}</span><span>已授权：0 家 · 待授权：{memberVisibleStores} 家 · 服务中：{activeServiceCount} 家 · 已使用：{organizationAdmin?consumedStorePeriods:countConsumedStorePeriods(bindingSummary.visible)} 期</span><span>剩余可分配：{availableStorePeriods} 期 · 每店 30 天/期，开通或续费消耗 1 期</span><span>{organizationAdmin?"可在企业空间 → 资源与额度分配给成员":"续费期数由本组织管理员分配"}</span></div>
    </article>
    <article className={styles.card} data-tone={1}>
      <div className={styles.cardTitle}><h3>token 积分</h3><span>剩余可分配</span></div>
      <strong className={styles.planEntitlementValue}>{availableAi.toLocaleString("zh-CN")}</strong>
      <div className={styles.planEntitlementNotes}><span>兑换标准：¥1 = 10,000 积分</span><span>{organizationAdmin?`企业到账总额：${demoGross.aiPoints.toLocaleString("zh-CN")} · 已分配：${assignedAi.toLocaleString("zh-CN")}`:`本人已分配：${availableAi.toLocaleString("zh-CN")}`}</span><span>模拟已使用：{(organizationAdmin?metered.aiPoints:0).toLocaleString("zh-CN")} · 可分配：{availableAi.toLocaleString("zh-CN")}</span></div>
    </article>
    <article className={styles.card} data-tone={2}>
      <div className={styles.cardTitle}><h3>数据服务</h3><span>剩余可分配</span></div>
      <strong className={styles.planEntitlementValue}>{availableData.toLocaleString("zh-CN")} 条</strong>
      <div className={styles.planEntitlementNotes}><span>兑换标准：¥0.01 / 条</span><span>{organizationAdmin?`企业到账总额：${demoGross.dataRows.toLocaleString("zh-CN")} 条 · 已分配：${assignedData.toLocaleString("zh-CN")} 条`:`本人已分配：${availableData.toLocaleString("zh-CN")} 条`}</span><span>模拟已使用：{(organizationAdmin?metered.dataRows:0).toLocaleString("zh-CN")} 条 · 可分配：{availableData.toLocaleString("zh-CN")} 条</span></div>
    </article>
    <article className={styles.card} data-tone={3}>
      <div className={styles.cardTitle}><h3>企业存储</h3><span>剩余可分配</span></div>
      <strong className={styles.planEntitlementValue}>{availableStorage.toFixed(2)} GiB</strong>
      <div className={styles.planEntitlementStorageDetails}>
        <div><span>免费容量</span><strong>{organizationAdmin?"5.00 GiB":"企业共享，不直接归属个人"}</strong></div>
        <div><span>扩容容量</span><strong>{Math.max(0,demoGross.storageGiB-plansDemoRates.defaultStorageGiB).toFixed(2)} GiB</strong></div>{organizationAdmin&&demoStoragePeriods(demoPurchases,organizationId).some(p=>!p.active)&&<div><span>已到期扩容</span><strong>{demoStoragePeriods(demoPurchases,organizationId).filter(p=>!p.active).reduce((n,p)=>n+p.quantity,0).toFixed(2)} GiB</strong></div>}{organizationAdmin&&meteredStorage>demoGross.storageGiB*GIB&&<p role="status">存储已超额，原文件保留，请扩容或释放空间。</p>}
        <div><span>已分配上限</span><strong>{(organizationAdmin?assignedStorage:availableStorage).toFixed(2)} GiB</strong></div>
        <div><span>模拟交付占用</span><strong>{organizationAdmin?formatMeterBytes(meteredStorage):"企业共享"}</strong></div>
        <div><span>模拟剩余空间</span><strong>{organizationAdmin?physicalStorageRemaining.toFixed(3)+" GiB":"企业共享"}</strong></div>
      </div>
    </article>
  </section>
  <section className={styles.planResourceLink}><div><h2>企业资源管理</h2><p>成员资源分配、共享存储及扩容状态可在企业空间查看。</p></div><button onClick={()=>router.push("/workbench/account/organization/resources?preview=1")}>前往资源与额度</button></section>
  </>;
    if (pathname.endsWith("usage")) return <><section className={styles.metrics}>{[["店铺费用", organizationAdmin?"¥"+usageLedger.storeFeesThisMonth.toFixed(2):"—", "本月购买费用（模拟）"], ["AI 积分消耗", usageLedger.recordedAiConsumption.toLocaleString("zh-CN"), "本月模拟调用消耗"], ["数据消耗", usageLedger.recordedDataConsumption.toLocaleString("zh-CN")+" 条", "本月模拟交付扣减"], ["企业存储占用", organizationAdmin?formatMeterBytes(meteredStorage):"—", organizationAdmin?`总容量 ${demoTotals.storageGiB.toFixed(2)} GiB · 模拟交付副本`:"企业共享"]].map(([a,b,c])=><article key={a} className={styles.planMetricCard}><strong className={styles.planMetricValue}>{b}</strong><div className={styles.planMetricCopy}><span>{a}</span><small>{c}</small></div></article>)}</section><section className={styles.tabs}>{["全部流水", "店铺服务", "AI 积分", "数据服务", "企业存储", "钱包充值"].map(x=><button key={x} className={active===x?styles.selected:""} onClick={()=>{setActive(x);setAppliedUsage(v=>({...v,tab:x}));setUsagePage(v=>({...v,page:1}))}}>{x}</button>)}</section><section className={styles.billingFilterShell} aria-label="用量流水筛选">
    <form className={styles.billingFilterToolbar} onSubmit={e=>{e.preventDefault();if(usageTime==="自定义"&&(!usageFrom||!usageUntil||usageFrom>usageUntil)){setUsageFilterError("请选择完整且有效的起止日期。");setUsageFiltersOpen(true);return;}setUsageFilterError("");setAppliedUsage({query:query.trim(),movement:usageMovement,store:usageStore,tab:active==="全部"?"全部流水":active,time:usageTime,from:usageFrom,until:usageUntil});setUsagePage(v=>({...v,page:1}));setUsageFiltersOpen(false)}}>
      <input aria-label="搜索流水" value={query} onChange={e=>setQuery(e.target.value)} placeholder="搜索流水单号或说明"/>
      <button type="button" className={usageFiltersOpen||usageTime!=="全部时间"||usageMovement!=="全部变动"||usageStore!=="全部店铺"?styles.billingFilterActive:""} aria-label="用量筛选条件" aria-expanded={usageFiltersOpen} aria-controls="usage-advanced-filters" onClick={()=>setUsageFiltersOpen(v=>!v)}>筛选条件</button>
      <div className={styles.billingFilterActions}>
        <button type="button" onClick={()=>{setQuery("");setUsageMovement("全部变动");setUsageStore("全部店铺");setUsageTime("全部时间");setUsageFrom("");setUsageUntil("");setUsageStoreSearch("");setUsageFilterError("");setUsageFiltersOpen(false);setActive("全部流水");setAppliedUsage({query:"",movement:"全部变动",store:"全部店铺",tab:"全部流水",time:"全部时间",from:"",until:""});setUsagePage(v=>({...v,page:1}))}}>重置</button>
        <button className={styles.primary} type="submit">确定</button>
        <button type="button" disabled={!rows.some(usageRowMatches)} onClick={()=>downloadDemoCsv("用量明细-演示.csv",[["时间","类型","业务对象","变动说明","变动","变动后余额"],...rows.filter(usageRowMatches)])}>导出明细</button>
      </div>
    </form>
    {usageFiltersOpen?<div id="usage-advanced-filters" className={styles.billingAdvancedFilters} role="group" aria-label="用量高级筛选">
      <div className={styles.billingFilterSection}>
        <span className={styles.billingFilterLabel}>时间范围</span>
        <div className={styles.billingTimePresets} role="group" aria-label="用量快捷时间">{["全部时间","今天","近7天","近30天","本月","自定义"].map(t=><button key={t} type="button" aria-pressed={usageTime===t} onClick={()=>{setUsageTime(t);setUsageFilterError("")}}>{t}</button>)}</div>
        {usageTime==="自定义"?<div className={styles.billingDateRange}><WorkbenchDateRange label="选择用量日期" from={usageFrom} to={usageUntil} onChange={(start,end)=>{setUsageFrom(start);setUsageUntil(end);setUsageFilterError("")}}/></div>:null}
      </div>
      <div className={styles.billingFilterSection}>
        <span className={styles.billingFilterLabel}>变动类型</span>
        <div className={styles.billingTimePresets} role="group" aria-label="用量变动类型">{["全部变动","扣减","充值","赠送"].map(t=><button key={t} type="button" aria-pressed={usageMovement===t} onClick={()=>setUsageMovement(t)}>{t}</button>)}</div>
      </div>
      <div className={styles.billingFilterSection}>
        <span className={styles.billingFilterLabel}>关联店铺</span>
        <input aria-label="搜索关联店铺" type="search" value={usageStoreSearch} onChange={e=>setUsageStoreSearch(e.target.value)} placeholder="搜索店铺名称..."/>
        <div className={styles.billingChoiceList} role="group" aria-label="关联店铺选项">
          {["全部店铺",...Array.from(new Set(rows.map(row=>row[2]).filter(value=>value&&/店铺|店$/.test(value))))].filter(x=>x.includes(usageStoreSearch.trim())).map(s=><label key={s}><input type="radio" name="usage-store" checked={usageStore===s} onChange={()=>setUsageStore(s)}/><span>{s}</span></label>)}
        </div>
      </div>
      {usageFilterError?<p className={styles.billingFilterError} role="alert">{usageFilterError}</p>:null}
      <p className={styles.billingFilterHelp}>店铺选项根据实际流水动态更新，搜索后选择；时间支持自定义日期区间。更细的记录可使用主搜索框查找。</p>
    </div>:null}
   </section><section className={styles.table}><header><h2>流水明细</h2><small>北京时间（UTC+8） · 演示流水，非真实计费或云存储统计。</small></header><div className={styles.planTableScroll}><div className={`${styles.tableHead} ${styles.planUsageColumns}`}>{["时间","类型","业务对象","变动说明","变动额度","变动后额度","操作"].map(label=><span key={label}>{label}</span>)}</div>{pageSlice(filteredUsageRows,usagePage).map((r,i)=><div className={`${styles.serviceRow} ${styles.planUsageColumns}`} key={i}>{usagePresentation(r).map((x,j)=><span key={j} title={j===5?r[5]:x}>{x}{j===5&&usageBalancePresentation(r[5]).basis&&<small className={styles.ledgerBalanceBasis}>{usageBalancePresentation(r[5]).basis}</small>}</span>)}<button onClick={()=>setPlanDetail({kind:"usage",row:r})}>详情</button></div>)}</div>{!filteredUsageRows.length&&<p className={styles.planEmpty}>暂无符合筛选条件的已记录流水。</p>}<LedgerPagination name="流水明细" total={filteredUsageRows.length} page={usagePage.page} size={usagePage.size} onPage={updatePage(setUsagePage)} onSize={updateSize(setUsagePage)}/></section>{planDetail?.kind==="usage"&&<div className={styles.planDetailBackdrop} onMouseDown={e=>{if(e.target===e.currentTarget)setPlanDetail(null)}}><section className={styles.planDetailDialog} role="dialog" aria-modal="true" aria-label="流水详情"><header><div><h2>流水详情</h2><p>演示流水，不涉及真实扣费或账务。</p></div><button type="button" aria-label="关闭流水详情" onClick={()=>setPlanDetail(null)}>×</button></header><div className={styles.planDetailHighlight}><span>变动金额或额度</span><strong>{planDetail.row[4]}</strong><small>{usagePresentation(planDetail.row)[1]} · {usagePresentation(planDetail.row)[2]}</small></div><dl>{[["时间（北京时间）",ledgerTime(planDetail.row[0])],["业务大类",ledgerCategory(planDetail.row[1])],["业务对象",planDetail.row[2]],["变动说明",usagePresentation(planDetail.row)[3]],["变动金额或额度",planDetail.row[4]],["变动后额度",planDetail.row[5]],...(planDetail.row[1]==="企业存储"&&/保存模拟交付|释放模拟交付/.test(planDetail.row[3])?[["计量说明","变动为副本占用量，剩余可分配额度按相反方向变化。"]]:[]),["原始时间",planDetail.row[0]],["原始记录",planDetail.row[3]]].map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl><footer><button type="button" onClick={()=>setPlanDetail(null)}>关闭</button></footer></section></div>}</>;
  if (!organizationAdmin&&(pathname.endsWith("top-up")||pathname.endsWith("orders"))) return <section className={styles.noticeBar}><b>企业账务仅管理员可管理</b><span>当前子账号只能查看个人已分配权益与店铺服务期。请联系本组织管理员购买、充值或分配资源。</span><button type="button" onClick={()=>router.push("/workbench/plans/entitlements?preview=1")}>查看我的权益</button></section>;
  if (pathname.endsWith("top-up")) return <><section className={styles.noticeBar}><b>账户可用余额</b><span><strong>¥{currentWallet.toLocaleString("zh-CN",{minimumFractionDigits:2,maximumFractionDigits:2})}</strong>　累计模拟充值 ¥{((primaryOrganization?plansDemoFacts.walletTopUpsCny:0)+additionalTopups).toLocaleString("zh-CN")} · 累计模拟支出 ¥{((primaryOrganization?plansDemoFacts.walletSpentCny:0)+additionalSpent).toLocaleString("zh-CN")}。余额用于商品采购、续费、积分与数据兑换，存储扩容独立购买。</span><label>充值金额（元）<input type="number" aria-label="充值金额（元）" min="0.01" step="0.01" value={walletAmount} onChange={e=>setWalletAmount(e.target.value)} placeholder="输入充值金额"/></label><button className={styles.primary} disabled={!Number.isFinite(Number(walletAmount))||Number(walletAmount)<=0} onClick={()=>openReview("账户充值",Number(walletAmount),"仅模拟钱包到账，不发起真实支付")}>账户充值</button></section><section className={styles.planSectionHeading}><h2>使用充值余额</h2><p>选择资源类型并填写金额或期数。确认后直接扣除演示钱包余额并增加模拟权益；不涉及真实支付或实际开通。</p></section><section className={`${styles.cards} ${styles.fourCards} ${styles.planPurchaseCards}`}>{([
 {name:"店铺服务",type:"续费",rate:"¥168 / 期",description:"每期 30 天 · 购买后进入企业期数池",unit:"购买期数",placeholder:"请填写续费期数",action:"购买续费期数"},
 {name:"token 积分",type:"资源兑换",rate:"¥1 = 10,000 积分",description:"按金额兑换 · 积分余额长期有效",unit:"使用金额（元）",placeholder:"请输入使用金额（元）",action:"使用充值余额"},
 {name:"数据资源",type:"资源兑换",rate:"¥0.01 / 条",description:"按成功调用的数据条数扣减",unit:"使用金额（元）",placeholder:"请输入使用金额（元）",action:"使用充值余额"},
 {name:"企业存储",type:"独立扩容",rate:"¥1 / GiB / 30天",description:"默认免费 5 GiB · 扩容包独立计时",unit:"扩容容量（GiB）",placeholder:"请输入扩容容量（GiB）",action:"购买扩容"}
] as const).map(({name,type,rate,description,unit,placeholder,action},i)=><article className={styles.card} data-tone={i} key={name}><div className={styles.cardTitle}><h3>{name}</h3><span>{type}</span></div><div className={styles.planPurchaseOffer}><span className={styles.planPurchaseEyebrow}>计费标准</span><strong className={styles.planPurchaseRate}>{rate}</strong><p className={styles.planPurchaseIntro}>{description}</p></div><div className={styles.planPurchaseAction}><label>{unit}<input aria-label={unit+" · "+name} placeholder={placeholder} type="number" min="0.01" step={name==="店铺服务"?"1":name==="企业存储"?"1":"0.01"} value={purchaseAmounts[name]||""} onChange={e=>setPurchaseAmounts(v=>({...v,[name]:e.target.value}))}/></label><small role="status">{purchaseEstimate(name)}</small><button className={styles.primary} disabled={!positivePurchase(name)||(name==="店铺服务"&&!Number.isInteger(purchaseValue(name)))||(name==="企业存储"&&!Number.isInteger(purchaseValue(name)))} onClick={()=>openReview(name,purchaseValue(name),purchaseEstimate(name))}>{action}</button></div></article>)}</section>{bundleItems.length>=2&&<section className={styles.noticeBar}><b>资源组合购买</b><span>按现行单价合计 ¥{bundleTotal.toFixed(2)}，一次确认、逐项到账，不另加费用。</span><button type="button" className={styles.primary} onClick={openBundle}>合并购买</button></section>}
 <section className={styles.table} aria-label="模拟钱包充值流水">
  <header><div><h2>钱包充值流水</h2><small>北京时间（UTC+8） · 演示资金流水，不代表真实交易</small></div></header>
  <div className={styles.planTableScroll}>
   <div className={`${styles.tableHead} ${styles.planWalletColumns}`}>{["时间","类型","说明","金额","余额","操作"].map(x=><span key={x}>{x}</span>)}</div>
   {pageSlice(walletRows,walletPage).map(p=><div className={`${styles.serviceRow} ${styles.planWalletColumns}`} key={p.id}>
    <span title={ledgerTime(p.at)}>{ledgerTime(p.at)}</span><span>{p.type}</span><span>{p.amount.startsWith("+")?"模拟钱包充值":orderPresentation([p.at,p.detail.split(" · ")[0],p.detail,p.amount,p.type])[2]}</span><span>{p.amount}</span><span>{p.balance}</span><button onClick={()=>setPlanDetail({kind:"wallet",row:[p.at,p.type,p.detail+" · "+p.id,p.amount,p.balance]})}>详情</button>
   </div>)}
  </div>
  <LedgerPagination name="钱包充值流水" total={walletRows.length} page={walletPage.page} size={walletPage.size} onPage={updatePage(setWalletPage)} onSize={updateSize(setWalletPage)}/>
 </section>{planDetail?.kind==="wallet"&&<div className={styles.planDetailBackdrop} onMouseDown={e=>{if(e.target===e.currentTarget)setPlanDetail(null)}}><section className={styles.planDetailDialog} role="dialog" aria-modal="true" aria-label="钱包流水详情"><header><div><h2>钱包流水详情</h2><p>演示流水，不涉及真实扣费或账务。</p></div><button aria-label="关闭钱包流水详情" onClick={()=>setPlanDetail(null)}>×</button></header><div className={styles.planDetailHighlight}><span>变动金额</span><strong>{planDetail.row[3]}</strong></div><dl>{[["时间（北京时间）",ledgerTime(planDetail.row[0])],["类型",planDetail.row[1]],["金额",planDetail.row[3]],["变动后余额",planDetail.row[4]],["原始时间",planDetail.row[0]],["原始记录",planDetail.row[2]]].map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl><footer><button onClick={()=>setPlanDetail(null)}>关闭</button></footer></section></div>}{draftAlert}{reviewDialog}</>;

  return <><section className={styles.metrics}>{(primaryOrganization?[["近30天支出", "¥1,839.00", "四笔模拟购买"], ["店铺服务", "¥336.00", "模拟购买 2 期"], ["token 积分", "¥1,000.00", "模拟到账 10,000,000 积分"], ["数据与存储", "¥503.00", "50,000 条数据 + 3 GiB 扩容"]]:[["模拟累计支出","¥"+additionalSpent.toFixed(2),"仅当前组织"],["店铺服务",String(demoTotals.renewalPeriods)+" 期","本组织购买期数"],["token 积分",demoTotals.aiPoints.toLocaleString("zh-CN"),"本组织积分余额"],["数据与存储",demoTotals.dataRows.toLocaleString("zh-CN")+" 条", "本组织数据额度"]]).map(([a,b,c])=><article key={a} className={styles.planMetricCard}><strong className={styles.planMetricValue}>{b}</strong><div className={styles.planMetricCopy}><span>{a}</span><small>{c}</small></div></article>)}</section><section className={styles.billingFilterShell} aria-label="账单筛选">
    <form className={styles.billingFilterToolbar} onSubmit={e=>{e.preventDefault();applyBillFilters()}}>
     <input aria-label="搜索账单" value={orderDraft.query} onChange={e=>setOrderDraft(v=>({...v,query:e.target.value}))} placeholder="搜索账单号或费用内容"/>
     <button type="button" className={orderAdvancedOpen||activeOrderFilterCount?styles.billingFilterActive:""} aria-label="筛选条件" aria-expanded={orderAdvancedOpen} aria-controls="billing-advanced-filters" onClick={()=>setOrderAdvancedOpen(v=>!v)}>筛选条件{activeOrderFilterCount?` · ${activeOrderFilterCount}`:""}</button>
     <div className={styles.billingFilterActions}>
      <button type="button" onClick={()=>{setOrderDraft(emptyBillFilters());setAppliedOrder(emptyBillFilters());setBillTypeSearch("");setBillFilterError("");setOrdersPage(v=>({...v,page:1}));setOrderAdvancedOpen(false)}}>重置</button>
      <button type="submit" className={styles.primary}>确定</button>
      <button type="button" disabled={!rows.some(orderMatches)} onClick={()=>downloadDemoCsv("账单与订单-演示.csv",rows.filter(orderMatches))}>导出账单</button>
     </div>
    </form>
    {orderAdvancedOpen?<div id="billing-advanced-filters" className={styles.billingAdvancedFilters} role="group" aria-label="高级筛选条件">
      <div className={styles.billingFilterSection}>
        <span className={styles.billingFilterLabel}>时间范围</span>
        <div className={styles.billingTimePresets} role="group" aria-label="快捷时间">
          {["全部时间","今天","近7天","近30天","本月","自定义"].map(t=><button type="button" key={t} aria-pressed={orderDraft.time===t} onClick={()=>{setOrderDraft(v=>({...v,time:t}));setBillFilterError("")}}>{t}</button>)}
        </div>
        {orderDraft.time==="自定义"?<div className={styles.billingDateRange}><WorkbenchDateRange label="选择账单日期" from={orderDraft.from} to={orderDraft.until} onChange={(start,end)=>{setOrderDraft(v=>({...v,from:start,until:end}));setBillFilterError("")}}/>        </div>:null}
      </div>
      <div className={styles.billingFilterSection}>
        <span className={styles.billingFilterLabel}>费用类型 <small>{orderDraft.types.length?`已选 ${orderDraft.types.length} 项`:"可多选"}</small></span>
        <input aria-label="搜索费用类型" type="search" value={billTypeSearch} onChange={e=>setBillTypeSearch(e.target.value)} placeholder="搜索费用类型..."/>
        <div className={styles.billingChoiceList} role="group" aria-label="费用类型选项">
          {billTypes.filter(x=>x.toLowerCase().includes(billTypeSearch.trim().toLowerCase())).map(option=><label key={option}><input type="checkbox" checked={orderDraft.types.includes(option)} onChange={()=>toggleBillChoice(option)}/><span>{option}</span></label>)}
          {!billTypes.some(x=>x.toLowerCase().includes(billTypeSearch.trim().toLowerCase()))?<p>没有匹配的选项</p>:null}
        </div>
        {orderDraft.types.length>0?<button className={styles.billingClearChoice} type="button" onClick={()=>setOrderDraft(v=>({...v,types:[]}))}>清除此项</button>:null}
      </div>
      {billFilterError?<p className={styles.billingFilterError} role="alert">{billFilterError}</p>:null}
      <p className={styles.billingFilterHelp}>费用类型按实际账单动态生成，支持搜索和多选；时间可自行选择日期区间。设置完成后点击上方「确定」。</p>
    </div>:null}
    {appliedOrderFilterCount>0?<div className={styles.billingAppliedFilters}><span>已筛选 {appliedOrderFilterCount} 类条件</span>
     {appliedOrder.time!=="全部时间"?<button type="button" onClick={()=>{setAppliedOrder(v=>({...v,time:"全部时间",from:"",until:""}));setOrderDraft(v=>({...v,time:"全部时间",from:"",until:""}));setOrdersPage(v=>({...v,page:1}))}}>{appliedOrder.time==="自定义"?`${appliedOrder.from} 至 ${appliedOrder.until}`:appliedOrder.time} ×</button>:null}
     {appliedOrder.types.map(value=><button key={value} type="button" onClick={()=>{setAppliedOrder(v=>({...v,types:v.types.filter(x=>x!==value)}));setOrderDraft(v=>({...v,types:v.types.filter(x=>x!==value)}));setOrdersPage(v=>({...v,page:1}))}}>{value} ×</button>)}
    </div>:null}
   </section><section className={styles.table}><header><div><h2>账单与订单</h2><small>北京时间（UTC+8）</small></div><button onClick={()=>setInvoiceOpen(true)}>发票管理</button></header><div className={styles.planTableScroll}><div className={`${styles.tableHead} ${styles.planOrderColumns}`}>{["时间","类型","内容","金额","状态","操作"].map(x=><span key={x}>{x}</span>)}</div>{pageSlice(filteredOrderRows,ordersPage).map((r,i)=><div className={`${styles.serviceRow} ${styles.planOrderColumns}`} key={i}>{orderPresentation(r).map((x,j)=><span key={j} title={x}>{x}</span>)}<button onClick={()=>setPlanDetail({kind:"order",row:r})}>详情</button></div>)}{!filteredOrderRows.length&&<p className={styles.planEmpty}>暂无符合条件的账单与订单记录。</p>}</div><LedgerPagination name="账单与订单" total={filteredOrderRows.length} page={ordersPage.page} size={ordersPage.size} onPage={updatePage(setOrdersPage)} onSize={updateSize(setOrdersPage)}/></section>
{draftAlert}{planDetail?.kind==="order"&&<div className={styles.planDetailBackdrop} onMouseDown={e=>{if(e.target===e.currentTarget)setPlanDetail(null)}}><section className={styles.planDetailDialog} role="dialog" aria-modal="true" aria-label="订单详情"><header><div><h2>订单详情</h2><p>这只是演示钱包的模拟充值或服务购买记录，不是实际付款凭证，不可用于报销或开票。</p></div><button type="button" aria-label="关闭订单详情" onClick={()=>setPlanDetail(null)}>×</button></header><div className={styles.planDetailHighlight}><span>订单金额</span><strong>{planDetail.row[3]}</strong><small>{planDetail.row[4]} · {planDetail.row[1]}</small></div><dl>{[["时间（北京时间）",ledgerTime(planDetail.row[0])],["费用类型",ledgerCategory(planDetail.row[1])],["订单内容",orderPresentation(planDetail.row)[2]],["金额",planDetail.row[3]],["状态",planDetail.row[4]],["原始时间",planDetail.row[0]],["原始记录",planDetail.row[2]]].map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl><footer><button type="button" onClick={()=>setPlanDetail(null)}>关闭</button></footer></section></div>}
 {invoiceOpen?<div className={styles.planDetailBackdrop} onMouseDown={event=>{if(event.target===event.currentTarget)setInvoiceOpen(false)}}>
  <section className={styles.planDetailDialog} role="dialog" aria-modal="true" aria-label="发票管理">
   <header><div><h2>发票管理</h2><p>真实付款成功且符合开票规则的交易才可开票；模拟充值不属于真实交易。</p></div><button type="button" aria-label="关闭发票管理" onClick={()=>setInvoiceOpen(false)}>×</button></header>
   <p className={styles.planEmpty}>暂无可开票的真实已支付订单；所有模拟充值和模拟购买都不能开票。</p>
   <footer><button type="button" onClick={()=>setInvoiceOpen(false)}>关闭</button></footer>
  </section>
 </div>:null}{reviewDialog}</>;
}

