"use client";
import {ListingRepositoryReadBoundary} from "../listing/listing-repository-boundary";
import type {ShowcaseUploadTask} from "../listing/showcase-upload-tasks";

import { Eye, MousePointerClick, ArrowRight, Search, ShoppingCart, Store, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./cockpit-preview.module.css";
import { SeamlessEarthGlobe } from "./seamless-earth-globe";
import {useDemoStoreBindings,demoStoreServiceActive} from "../store-binding-demo";
import {getDemoMembership} from "../../../../showcase/demo-identity";
import {readDemoOrders,deriveOrderFulfillment} from "../stores/showcase-order-demo";
import {useDemoAftercare} from "../provider-demo-aftercare";
import {readShowcaseTaskCenterTasks} from "../showcase-task-center";
import {businessSourceEvents} from "../project-business-source";
import {readShowcaseUploadTasks,showcaseUploadTasksEvent} from "../listing/showcase-upload-tasks";
import {deriveLiveRisks} from "./showcase-live-risks";
import {readPreviewProjects} from "../showcase-project-data";
import type {DemoGoal} from "../showcase-goal-form";

import {WorkbenchDateRange} from "../workbench-date-picker";
import {demoTraffic,localDay,orderCnyCents,formatDemoGmv,summarizeTraffic,demoRateNote} from "./showcase-traffic-metrics";

type StoreSummary={id:string;name:string;platform:string;site:string;type:string;impressions:string;clicks:string;status:string;issue?:string};

type CockpitProps={organizationId?:string;memberId?:string};
export function CockpitPreview({organizationId="SM-ENT-000001",memberId="admin"}:CockpitProps={}) {
 return <ListingRepositoryReadBoundary organizationId={organizationId} memberId={memberId}>{observedTasks=><CockpitPreviewContent key={JSON.stringify([organizationId,memberId])} organizationId={organizationId} memberId={memberId} observedTasks={observedTasks}/>}</ListingRepositoryReadBoundary>;
}
function CockpitPreviewContent({organizationId,memberId,observedTasks}:{organizationId:string;memberId:string;observedTasks?:readonly ShowcaseUploadTask[]}) {
  const administrator=memberId==="admin"||getDemoMembership({organizationId,memberId})?.role==="管理员";
  const bindings=useDemoStoreBindings(organizationId,memberId,administrator);
  const stores:StoreSummary[]=bindings.visible.filter(s=>Boolean(s.platformStoreId)).map(s=>({id:s.id,name:s.name,platform:s.platform,site:s.region,type:s.type,impressions:"—",clicks:"—",status:s.connectionIssue||!demoStoreServiceActive(s)?"需关注":"数据待接入",issue:s.connectionIssue??(!demoStoreServiceActive(s)?"店铺服务期已到期":undefined)}));
  const router = useRouter();
  const emptyFilters = { platform: "全部平台", site: "全部站点", type: "全部店铺类型", from: "", to: "", search: "" };
  const [filters, setFilters] = useState(emptyFilters);
  const [activeFilters, setActiveFilters] = useState(emptyFilters);
  const [tablePage, setTablePage] = useState(1);
  const [detailStoreId,setDetailStoreId]=useState<string|null>(null);
  const [taskRevision,setTaskRevision]=useState(0);
  useEffect(()=>{
    const changed=(event:Event)=>{
      const scope=(event as CustomEvent<{organizationId:string;memberId:string}>).detail;
      if(scope?.organizationId===organizationId&&scope.memberId===memberId)setTaskRevision(n=>n+1);
    };
    const refresh=()=>setTaskRevision(n=>n+1);
    window.addEventListener("shuomi-project-tasks-changed",changed);
    window.addEventListener("focus",refresh);
    window.addEventListener("pageshow",refresh);
    const sourceEvents=new Set([...businessSourceEvents,"shuomi:pod:print-lineage:change","shuomi:demo-batches-updated"]);
    sourceEvents.delete("focus");
    sourceEvents.forEach(event=>window.addEventListener(event,refresh));
    return()=>{
      window.removeEventListener("shuomi-project-tasks-changed",changed);
      window.removeEventListener("focus",refresh);
      window.removeEventListener("pageshow",refresh);
      sourceEvents.forEach(event=>window.removeEventListener(event,refresh));
    };
  },[organizationId,memberId]);
  const taskRecords=useMemo(()=>readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks),[organizationId,memberId,taskRevision,observedTasks]);
  const matchesStore=(store:{name:string;platform:string;site:string;type:string})=>{
    const query=activeFilters.search.trim().toLocaleLowerCase();
    return (activeFilters.platform==="全部平台"||store.platform===activeFilters.platform)
      &&(activeFilters.site==="全部站点"||store.site===activeFilters.site)
      &&(activeFilters.type==="全部店铺类型"||store.type===activeFilters.type)
      &&(!query||[store.name,store.platform,store.site,store.type].some(value=>value.toLocaleLowerCase().includes(query)));
  };
  const visibleStores=stores.filter(matchesStore);
   useEffect(()=>{
    if(typeof window==="undefined")return;
    const query=new URLSearchParams(window.location.hash.split("?").slice(1).join("?")||window.location.search.slice(1));
    const storeId=query.get("storeId");
    if(storeId&&stores.some(store=>store.id===storeId))setDetailStoreId(storeId);
   },[organizationId,memberId]);
  const storeScope=bindings.visible.filter(s=>!s.archived&&matchesStore({...s,site:s.region}));
  const storeRestricted=activeFilters.platform!=="全部平台"||activeFilters.site!=="全部站点"||activeFilters.type!=="全部店铺类型"||Boolean(activeFilters.search.trim());
  const [ordersRevision,setOrdersRevision]=useState(0);
 const fulfillmentCases=useDemoAftercare({organizationId,memberId});
  useEffect(()=>{
    const refresh=()=>setOrdersRevision(v=>v+1);
    window.addEventListener("focus",refresh);window.addEventListener("pageshow",refresh);window.addEventListener("storage",refresh);window.addEventListener("shuomi:demo-orders-updated",refresh);window.addEventListener(showcaseUploadTasksEvent,refresh);
    return()=>{window.removeEventListener("focus",refresh);window.removeEventListener("pageshow",refresh);window.removeEventListener("storage",refresh);window.removeEventListener("shuomi:demo-orders-updated",refresh);window.removeEventListener(showcaseUploadTasksEvent,refresh)};
  },[]);
  const demoOrders=useMemo(()=>readDemoOrders(organizationId,bindings.visible,observedTasks),[organizationId,bindings.visible,ordersRevision,observedTasks]);
  const hasPeriod=Boolean(activeFilters.from&&activeFilters.to);
  const visibleIds=new Set(visibleStores.map(store=>store.id));
  const inPeriod=(value?:string)=>{
    if(!hasPeriod)return true;
    const day=value?localDay(value):"";
    return Boolean(day&&day>=activeFilters.from&&day<=activeFilters.to);
  };
  const scopedOrders=demoOrders.filter(order=>visibleIds.has(order.storeId)&&inPeriod(order.created));
  const projects=readPreviewProjects(organizationId,memberId);
  const scopedTasks=taskRecords.filter(task=>{
    if(hasPeriod&&!inPeriod(task.createdAt)&&!(task.history??[]).some(entry=>/^\d{4}[-/]/.test(entry.time)&&inPeriod(entry.time))&&!(/^\d{4}[-/]/.test(task.time)&&inPeriod(task.time)))return false;
    if(!storeRestricted)return true;
    const project=projects.find(p=>p.id===task.projectId);
    const projectStoreIds=project?.links?.filter(link=>link.kind==="store").map(link=>link.id)??[];
    const names=(task.scope+"、"+(project?.scope??"")).split(/[、，,;；·→\s]+/).filter(Boolean);
    const linkedIds=task.storeIds?.length?task.storeIds:bindings.visible.filter(s=>projectStoreIds.includes(s.id)||names.includes(s.name)||names.includes(s.id)).map(s=>s.id);
    return storeScope.some(s=>linkedIds.includes(s.id));
  });
  const taskCounts={
    pending:scopedTasks.filter(t=>t.state==="pending"||t.state==="revision").length,
    running:scopedTasks.filter(t=>t.state==="running").length,
    errors:scopedTasks.filter(t=>t.state==="errors").length,
    scheduled:scopedTasks.filter(t=>t.state==="scheduled"&&!t.paused).length
  };
  const relevantTasks=scopedTasks.filter(t=>t.state==="pending"||t.state==="revision"||t.state==="running"||t.state==="errors"||t.state==="scheduled"&&!t.paused)
    .sort((a,b)=>(a.state==="errors"?0:a.state==="pending"||a.state==="revision"?1:a.state==="running"?2:3)-(b.state==="errors"?0:b.state==="pending"||b.state==="revision"?1:b.state==="running"?2:3))
    .slice(0,3);

  const ordersByStore=new Map<string,number>();
  for(const order of scopedOrders)ordersByStore.set(order.storeId,(ordersByStore.get(order.storeId)??0)+1);
  type Attention={id:string;name:string;description:string;category:string;tone:"amber"|"medium"|"pending";label:string;route:string;select?:{key:string;value:string}};
  const [attentionFilter,setAttentionFilter]=useState("全部"),[attentionAll,setAttentionAll]=useState(false);
  const attention:Attention[]=[];
  for(const st of storeScope){
   const days=st.serviceExpiresAt?(Date.parse(st.serviceExpiresAt)-Date.now())/86400000:null;
   const issue=st.connectionIssue||(st.platformIdStatus==="获取失败"?"平台店铺ID获取失败":st.platformStoreId&&!demoStoreServiceActive(st)?"店铺服务期已到期":days!==null&&days>0&&days<=7?"店铺服务即将到期":null);
   if(issue)attention.push({id:"store:"+st.id,name:st.name,description:issue,category:"店铺状态",tone:issue.includes("即将")?"medium":"amber",label:issue.includes("即将")?"预警":"异常",route:"/workbench/stores"});
  }
  let goals:DemoGoal[]=[];try{const saved=JSON.parse(sessionStorage.getItem("shuomi:cockpit-demo-goals-v2:"+organizationId+":"+memberId)||"[]");if(Array.isArray(saved))goals=saved.filter(g=>g&&Array.isArray(g.storeIds))}catch{}
  const risks=deriveLiveRisks(organizationId,memberId,bindings.visible.filter(s=>Boolean(s.platformStoreId)),demoOrders,goals,observedTasks);
  for(const risk of risks.filter(r=>visibleIds.has(r.storeId)))attention.push({id:"risk:"+risk.id,name:risk.title+" · "+risk.store,description:risk.detail,category:"经营预警",tone:risk.level==="高风险"?"amber":"medium",label:risk.level,route:"/workbench/overview/alerts",select:{key:"shuomi:cockpit-advice-v1:"+organizationId+":"+memberId+":risk",value:risk.id}});
  for(const task of scopedTasks.filter(t=>["pending","revision","errors"].includes(t.state)))attention.push({id:"task:"+task.id,name:task.name,description:task.description,category:"任务待办",tone:task.state==="errors"?"amber":"pending",label:task.state==="errors"?"异常":task.state==="revision"?"待修改":"待确认",route:"/workbench/ai/tasks/"+(task.state==="errors"?"errors":"pending")+"?taskId="+encodeURIComponent(task.id)});
  for(const task of (observedTasks??readShowcaseUploadTasks(organizationId,memberId)).filter(t=>visibleIds.has(t.storeId)&&inPeriod(t.createdAt)&&["待补全","待审核","待平台提交"].includes(t.status)))attention.push({id:"listing:"+task.id,name:task.batchName+" · "+task.storeName,description:task.status+" · "+task.productCount+" 件商品",category:"刊登管理",tone:"pending",label:task.status,route:"/workbench/listing/"+(task.status==="待补全"?"missing":task.status==="待审核"?"review":"waiting")});
  for(const order of scopedOrders){
   const f=deriveOrderFulfillment(organizationId,memberId,order,fulfillmentCases,observedTasks);
   const select={key:"shuomi:order-detail:"+organizationId+":"+memberId,value:JSON.stringify({id:order.id,storeId:order.storeId})};
   if(f.issues.length){attention.push({id:"order:"+order.id,name:order.name,description:order.id+" · "+f.issues[0].reason,category:"订单履约",tone:"amber",label:f.issues[0].kind,route:"/workbench/store-orders",select});continue}
   if(f.status==="待支付"&&order.purchaseId){attention.push({id:"purchase:"+order.purchaseId,name:order.name,description:order.id+" · 待支付",category:"采购管理",tone:"pending",label:"待支付",route:"/workbench/store-purchases",select:{key:"shuomi:purchase-detail:"+organizationId+":"+memberId,value:order.purchaseId}});continue}
   if(!f.pending||f.status==="待发货"&&f.supply.source!=="商家自行供货")continue;
   attention.push({id:"order:"+order.id,name:order.name,description:order.id+" · "+f.status,category:"订单履约",tone:"pending",label:f.status,route:"/workbench/store-orders",select});
  }
  const attentionRows=attention.filter(a=>attentionFilter==="全部"||a.category===attentionFilter).sort((a,b)=>["amber","medium","pending"].indexOf(a.tone)-["amber","medium","pending"].indexOf(b.tone));
  const riskShare=attention.length?Math.round(attention.filter(a=>a.tone!=="pending").length/attention.length*100):null;
  const openAttention=(a:Attention)=>{if(a.select)try{sessionStorage.setItem(a.select.key,a.select.value)}catch{}router.push(a.route)};
  const scopeLabel=hasPeriod?activeFilters.from+" 至 "+activeFilters.to:"全部时间";
  const traffic=demoTraffic(organizationId,storeScope.filter(s=>visibleIds.has(s.id))).filter(r=>!hasPeriod||(r.day>=activeFilters.from&&r.day<=activeFilters.to));
  const trafficTotal=summarizeTraffic(traffic);
  const trafficByStore=new Map(visibleStores.map(s=>[s.id,summarizeTraffic(traffic.filter(r=>r.storeId===s.id))]));
  const gmvByStore=new Map<string,number>(),gmvByDay=new Map<string,number>();
  let gmvCents=0,unknownAmounts=0;
  for(const order of scopedOrders){const cents=orderCnyCents(order.amount);if(cents===null){unknownAmounts++;continue}gmvCents+=cents;gmvByStore.set(order.storeId,(gmvByStore.get(order.storeId)??0)+cents);const day=localDay(order.created);if(day)gmvByDay.set(day,(gmvByDay.get(day)??0)+cents)}
  const chartDays=[...new Set([...traffic.map(r=>r.day),...gmvByDay.keys()])].sort();
  const binSize=Math.max(1,Math.ceil(chartDays.length/7));
  const trend=Array.from({length:Math.ceil(chartDays.length/binSize)},(_,i)=>{const days=chartDays.slice(i*binSize,(i+1)*binSize);return {day:days[0],end:days[days.length-1],value:days.reduce((sum,day)=>sum+(gmvByDay.get(day)??0),0)}});
  const trendMax=Math.max(1,...trend.map(r=>r.value));
  const fmt=(n:number)=>n.toLocaleString("zh-CN");
  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(visibleStores.length / pageSize));
  const currentPage=Math.min(tablePage,pageCount);
  const pageStores = visibleStores.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const detailStore=visibleStores.find(item=>item.id===detailStoreId);
  const detailDemoOrders=detailStore?ordersByStore.get(detailStore.id)??0:0;
  const updateFilter = (key: keyof typeof emptyFilters, value: string) => setFilters(current => ({ ...current, [key]: value }));
  const resetFilters = () => { setFilters(emptyFilters); setActiveFilters(emptyFilters); setTablePage(1); setDetailStoreId(null); setAttentionFilter("全部"); setAttentionAll(false); };

  return <section className={styles.page} data-dashboard="operations">
    <section className={styles.metrics} aria-label="经营指标">
      <article className={`${styles.featureMetric} ${styles.overviewFeature}`} data-tone="blue">
        <div className={styles.overviewMain}>
          <div className={styles.heroCopy}>
            <div className={styles.heroEyebrow}><span className={styles.heroPulse} aria-hidden="true" />运营总览 <span className={styles.heroEnglish}>OPERATIONS OVERVIEW</span></div>
            <h1>经营全局 · 一屏掌握</h1>
            <p className={styles.heroIntro}>按平台、站点及时间范围查看经营指标、演示订单和店铺连接情况。</p>
            <div className={styles.heroScope}>当前：{visibleStores.length} 家店铺 <i aria-hidden="true" /> {scopeLabel} <i aria-hidden="true" /> GMV / 曝光 / 点击 · 演示数据</div>
            <div className={styles.heroHighlights} aria-label="经营总览能力"><span>多店经营指标</span><span>经营关注与待办</span><span>订单与流量分析</span></div>
          </div>
          <div className={styles.overviewAside}>
            <div className={styles.overviewGlobe} aria-hidden="true">
              <SeamlessEarthGlobe />
            </div>
          </div>
        </div>
      </article>
      <article className={styles.aiTasksCard} aria-label="AI 执行与待办">
        <header><h2>AI 执行与待办</h2><span>任务中心演示记录 · {scopeLabel}</span></header>
        <div className={styles.cockpitTaskCounters}>
          {([{label:"待确认",value:taskCounts.pending,route:"/workbench/ai/tasks/pending"},{label:"执行中",value:taskCounts.running,route:"/workbench/ai/tasks/running"},{label:"异常",value:taskCounts.errors,route:"/workbench/ai/tasks/errors"},{label:"定时计划",value:taskCounts.scheduled,route:"/workbench/ai/tasks/scheduled"}] as const).map(item=>
            <button type="button" key={item.label} onClick={()=>router.push(item.route)}><strong>{item.value}</strong><small>{item.label}</small></button>
          )}
        </div>
        <div className={styles.cockpitTaskRows}>
          {relevantTasks.length?relevantTasks.map(task=><button key={task.id} type="button" onClick={()=>router.push(task.state==="errors"?"/workbench/ai/tasks/errors":task.state==="pending"||task.state==="revision"?"/workbench/ai/tasks/pending":task.state==="scheduled"?"/workbench/ai/tasks/scheduled":"/workbench/ai/tasks/running")}>
            <span className={styles.cockpitTaskName}>{task.name}</span><span className={styles.cockpitTaskStatus}>{task.state==="errors"?"异常":task.state==="pending"||task.state==="revision"?"待确认":task.state==="scheduled"?"定时计划":"执行中"}</span>
          </button>):<p>当前筛选范围没有待处理的演示任务；可进入任务中心查看全部记录。</p>}
        </div>
        <div className={styles.cockpitTaskFoot}><span>与任务中心同源 · 演示任务不代表真实 AI 执行</span><button type="button" onClick={()=>router.push("/workbench/ai/tasks")}>查看任务中心</button></div>
      </article>
    </section>
    <div className={styles.overviewFilters}>
      <div className={styles.filterSelects}>
        <select aria-label="平台" value={filters.platform} onChange={event => setFilters(current=>({...current,platform:event.target.value,site:"全部站点",type:"全部店铺类型"}))}><option>全部平台</option>{[...new Set(stores.map(s=>s.platform))].map(x=><option key={x}>{x}</option>)}</select>
        <select aria-label="站点" value={filters.site} onChange={event => setFilters(current=>({...current,site:event.target.value,type:"全部店铺类型"}))}><option>全部站点</option>{[...new Set(stores.filter(s=>filters.platform==="全部平台"||s.platform===filters.platform).map(s=>s.site))].map(x=><option key={x}>{x}</option>)}</select>
        <select aria-label="店铺类型" value={filters.type} onChange={event => updateFilter("type", event.target.value)}><option>全部店铺类型</option>{[...new Set(stores.filter(s=>(filters.platform==="全部平台"||s.platform===filters.platform)&&(filters.site==="全部站点"||s.site===filters.site)).map(s=>s.type))].map(x=><option key={x}>{x}</option>)}</select>
        <WorkbenchDateRange label="选择日期" from={filters.from} to={filters.to} maxDate={localDay(new Date())} onChange={(from,to)=>setFilters(current=>({...current,from,to}))}/>
      </div>
      <div className={styles.filterActions}>
        <label className={styles.search}>
          <span className={styles.visuallyHidden}>搜索店铺</span>
          <Search size={15} aria-hidden="true" />
          <input value={filters.search} onChange={event => updateFilter("search", event.target.value)} placeholder="搜索店铺" aria-label="搜索店铺" />
        </label>
        <button type="button" onClick={resetFilters}>重置</button>
        <button type="button" onClick={() => { setActiveFilters(filters); setTablePage(1); setDetailStoreId(null); setAttentionFilter("全部"); setAttentionAll(false); }}>确认</button>
      </div>
    </div>

    <section className={styles.digestRow} aria-label="经营表现与支持追踪">
    <section className={styles.metricsDigest} aria-label="核心经营指标">
      <header className={styles.digestHeader}><div><h2>经营表现</h2><span>核心指标 · {scopeLabel} · 按当前筛选汇总</span></div></header>
      <div className={styles.digestMain}>
        <div className={styles.digestLead}><span>总 GMV（CNY）</span><div><strong data-metric="gmv" title={demoRateNote}>{formatDemoGmv(gmvCents)}</strong></div><p><small className={styles.demoMetricTag} title={demoRateNote}>演示数据 · 固定汇率折算</small></p><p>{visibleStores.length} 家店铺 · {scopeLabel}{unknownAmounts?` · ${unknownAmounts} 笔金额待核对`:""}</p></div>
        <div className={styles.demoTrend} aria-label="GMV经营趋势（演示）"><header><strong>经营趋势</strong><small>GMV · CNY</small></header>{trend.length?<div className={styles.demoTrendBars}>{trend.map(r=><div key={r.day} title={r.day+(r.day!==r.end?" 至 "+r.end:"")+" · "+formatDemoGmv(r.value)}><i style={{height:(r.value/trendMax*100)+"%"}}/><small>{r.day.slice(5)}</small></div>)}</div>:<p>当前日期范围暂无演示数据</p>}</div>
      </div>
      <div className={styles.digestDetails}>
        <article><span className={styles.digestLabel}><ShoppingCart size={15}/>订单量</span><strong data-metric="orders">{fmt(scopedOrders.length)}</strong><small>当前范围演示订单</small></article>
        <article><span className={styles.digestLabel}><Eye size={15}/>曝光量</span><strong data-metric="impressions">{fmt(trafficTotal.impressions)}</strong><small title="近30天模拟数据，按筛选日期累计">按日累计 · 模拟曝光</small></article>
        <article><span className={styles.digestLabel}><MousePointerClick size={15}/>点击量</span><strong data-metric="clicks">{fmt(trafficTotal.clicks)}</strong><small title="近30天模拟数据，按筛选日期累计">按日累计 · 模拟点击</small></article>
      </div>
    </section>
    <article className={styles.supportTracker}>
      <header><h2>经营关注与待办</h2><button type="button" className={styles.alertLink} onClick={()=>{setAttentionFilter("全部");setAttentionAll(v=>!v)}}>{attentionAll?"收起":"查看全部"} <ArrowRight size={13}/></button></header>
      <div className={styles.supportTrackerBody}>
        <div className={styles.supportAlertSummary}>
          <div className={styles.alertCountSummary}><strong>{attention.length}</strong><small>项</small><span title="订单、刊登和任务按所选时间筛选；店铺连接、服务期、库存与经营目标风险为当前状态。">经营关注事项</span></div>
          <select className={styles.attentionSelect} aria-label="关注事项分类" value={attentionFilter} onChange={e=>{setAttentionFilter(e.target.value);setAttentionAll(false)}}>{["全部","经营预警","任务待办","店铺状态","刊登管理","订单履约","采购管理"].map(category=><option key={category} value={category}>{category}（{category==="全部"?attention.length:attention.filter(a=>a.category===category).length}）</option>)}</select>
          <ul className={attentionAll?styles.attentionExpanded:undefined}>{!attentionRows.length?<li>当前范围暂无需要关注的事项。</li>:null}{attentionRows.slice(0,attentionAll?attentionRows.length:4).map(item=><li key={item.id} data-tone={item.tone}><button className={styles.attentionRow} type="button" onClick={()=>openAttention(item)}><i><TriangleAlert size={16}/></i><span><b title={item.name}>{item.name}</b><small title={item.description}>{item.category} · {item.description}</small></span><em>{item.label}</em></button></li>)}</ul>
        </div>
        <div className={styles.supportGauge} role="img" aria-label={riskShare===null?"暂无关注事项":"异常及预警占关注事项比例 "+riskShare+"%"}>
          <svg viewBox="0 0 200 200" aria-hidden="true">
            {Array.from({ length: 28 }, (_, index) => {
              const angle = -135 + index * (270 / 27);
              return <line key={index} x1="100" y1="19" x2="100" y2="34" transform={`rotate(${angle} 100 100)`} data-active={riskShare!==null&&index<Math.round(riskShare/100*28)?"true":"false"}/>;
            })}
          </svg>
          <span><small title="当前店铺风险及筛选范围内待办">经营风险占比</small><strong>{riskShare===null?"—":riskShare+"%"}</strong></span>
        </div>
      </div>
    </article>
    </section>

    <section className={`${styles.panel} ${styles.storeMatrixPanel}`}>
      <header><div><span>店铺矩阵</span><h2>{visibleStores.length} 家店铺 · 订单 / 曝光 / 点击</h2></div><button className={styles.linkButton} onClick={() => router.push("/workbench/stores")}>进入店铺中心 <ArrowRight size={13}/></button></header>
      <div className={styles.matrixTable} role="table" aria-label="店铺经营数据">
        <div className={styles.matrixHead} role="row"><b>店铺</b><b>平台 / 站点</b><b>订单量</b><b>曝光量</b><b>点击量</b><b>连接状态</b><b>操作</b></div>
        {pageStores.map(row=>{
          const demoOrderCount=ordersByStore.get(row.id)??0;
          return <div className={styles.matrixRow} role="row" key={row.id}>
            <span className={styles.matrixStore}><i><Store size={15}/></i><strong>{row.name}<small>{row.type}</small></strong></span>
            <span>{row.platform} · {row.site}</span>
            <span className={styles.matrixMetric}><strong>{demoOrderCount.toLocaleString("zh-CN")}</strong>{demoOrderCount?<small>演示</small>:null}</span>
            <span className={styles.matrixMetric} data-metric="impressions">{fmt(trafficByStore.get(row.id)?.impressions??0)}</span>
            <span className={styles.matrixMetric} data-metric="clicks">{fmt(trafficByStore.get(row.id)?.clicks??0)}</span>
            <span><em data-status={row.issue?"需关注":"待评估"} className={styles.matrixConnection}>{row.issue??"无已知异常"}</em></span>
            <span className={styles.matrixActions}><button type="button" onClick={()=>setDetailStoreId(row.id)}>查看详情</button>{row.issue?<button type="button" onClick={()=>router.push("/workbench/stores")}>去处理</button>:null}</span>
          </div>;
        })}
        {visibleStores.length===0?<p className={styles.empty}>当前筛选范围内没有已绑定并获取平台店铺 ID 的店铺。</p>:null}
      </div>
      <footer className={styles.matrixFooter}>
        <span>显示 {visibleStores.length ? (currentPage - 1) * pageSize + 1 : 0} 至 {Math.min(currentPage * pageSize, visibleStores.length)} 条，共 {visibleStores.length} 条</span>
        <nav aria-label="店铺表格分页">
          <button onClick={() => setTablePage(1)} disabled={tablePage === 1} aria-label="第一页">«</button>
          <button onClick={() => setTablePage(page => Math.max(1, page - 1))} disabled={tablePage === 1} aria-label="上一页">‹</button>
          {Array.from({ length: pageCount }, (_, index) => <button className={tablePage === index + 1 ? styles.currentPage : ""} key={index + 1} onClick={() => setTablePage(index + 1)}>{index + 1}</button>)}
          <button onClick={() => setTablePage(page => Math.min(pageCount, page + 1))} disabled={tablePage === pageCount} aria-label="下一页">›</button>
          <button onClick={() => setTablePage(pageCount)} disabled={tablePage === pageCount} aria-label="最后一页">»</button>
        </nav>
      </footer>
    </section>
    {detailStore?<div className={styles.cockpitStoreOverlay} role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setDetailStoreId(null)}}>
      <section className={styles.cockpitStoreDialog} role="dialog" aria-modal="true" aria-label={detailStore.name+"经营详情"}>
        <header><div><h2>{detailStore.name}</h2><p>{detailStore.platform} · {detailStore.site} · {detailStore.type}</p></div><button type="button" onClick={()=>setDetailStoreId(null)}>关闭</button></header>
        <div className={styles.cockpitStoreStats}>
          <div><small>订单量</small><strong>{detailDemoOrders.toLocaleString("zh-CN")}</strong><span>{detailDemoOrders?"演示订单，仅当前筛选范围":"平台真实订单未接入"}</span></div>
          <div><small>曝光量</small><strong>{fmt(trafficByStore.get(detailStore.id)?.impressions??0)}</strong><span>模拟曝光</span></div>
          <div><small>点击量</small><strong>{fmt(trafficByStore.get(detailStore.id)?.clicks??0)}</strong><span>模拟点击</span></div>
          <div><small>GMV（CNY）</small><strong>{formatDemoGmv(gmvByStore.get(detailStore.id)??0)}</strong><span title={demoRateNote}>演示汇率折算</span></div>
        </div>
        <div className={styles.cockpitStoreConnection}><strong>连接状态</strong><span>{detailStore.issue??"未记录连接异常（不代表完成实时检测）"}</span></div>
        <p className={styles.cockpitStoreHint}>统计范围：{scopeLabel}。GMV 来自模拟订单；曝光与点击为近30天按日生成的模拟数据，均非实时平台数据。</p>
        <footer><button type="button" onClick={()=>setDetailStoreId(null)}>关闭</button><button type="button" onClick={()=>router.push("/workbench/stores")}>{detailStore.issue?"前往店铺中心处理":"进入店铺中心"}</button></footer>
      </section>
    </div>:null}
  </section>;
}
