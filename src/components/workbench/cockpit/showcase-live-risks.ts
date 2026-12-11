import type {DemoGoal} from "../showcase-goal-form";
import type {DemoStoreBinding} from "../store-binding-demo";
import type {ShowcaseUploadTask} from "../listing/showcase-upload-tasks";
import type {Order} from "../stores/showcase-order-demo";
import {readStoreProductSnapshot,buildAdminStoreSyncDemo} from "../stores/store-product-snapshot-demo";
export type Risk={id:string;storeId:string;store:string;site:string;type:string;level:string;title:string;detail:string;metric:string;impact:string;kind:string;productId?:string};
export function deriveLiveRisks(organizationId:string,memberId:string,matrixStores:DemoStoreBinding[],scenarioOrders:Order[],demoGoals:DemoGoal[],observedTasks?:readonly ShowcaseUploadTask[]):Risk[]{
  const scenarioGoals:DemoGoal[]=organizationId==="SM-ENT-000001"&&memberId==="admin"?matrixStores.filter(s=>/^SIM-ADMIN-0[1-3]$/.test(s.id)).map(s=>({name:s.region+" 11月经营目标（演示）",metric:s.id.endsWith("02")?"销售额":"订单量",store:s.name,storeIds:[s.id],period:"每月",value:s.id.endsWith("01")?"4":s.id.endsWith("02")?"300":"10",currencyTargets:s.id.endsWith("02")?{CAD:"300"}:undefined,demoScenario:true})):[];
  const goalIdentity=(g:DemoGoal)=>g.id??(g.demoScenario?"seed:"+g.storeIds[0]:"legacy:"+g.name+":"+g.storeIds.join(","));
  const isActiveGoal=(g:DemoGoal)=>g.active??Boolean(g.demoScenario);
  const effectiveGoals=[...demoGoals,...scenarioGoals.filter(g=>!demoGoals.some(x=>goalIdentity(x)===goalIdentity(g)))].filter(g=>!g.deleted&&g.storeIds.every(id=>matrixStores.some(s=>s.id===id)));

  const goalWindow=(g:DemoGoal)=>{if(g.period==="每月")return ["2026-11-01","2026-11-30"];const now=new Date();const day=new Date(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()));day.setUTCDate(day.getUTCDate()-((day.getUTCDay()+6)%7));const start=day.toISOString().slice(0,10);day.setUTCDate(day.getUTCDate()+6);return [start,day.toISOString().slice(0,10)]};
  const goalOrders=(g:DemoGoal)=>{const [from,to]=goalWindow(g);return scenarioOrders.filter(o=>g.storeIds.includes(o.storeId)&&o.created.slice(0,10)>=from&&o.created.slice(0,10)<=to)};
  const goalProgressFor=(g:DemoGoal)=>{if(!isActiveGoal(g))return null;const rows=goalOrders(g);if(!rows.length)return null;if(g.metric==="订单量")return Math.round(rows.length/Number(g.value)*100);const targets=Object.entries(g.currencyTargets??{});if(targets.length!==1)return null;const [currency,value]=targets[0];const prefix:Record<string,string>={USD:"US$",CAD:"CA$",GBP:"£"};if(!prefix[currency]||rows.some(o=>!o.amount.startsWith(prefix[currency])))return null;return Math.round(rows.reduce((n,o)=>n+Number(o.amount.replace(/[^0-9.]/g,"")),0)/Number(value)*100)};
  const activeGoalFor=(id:string)=>effectiveGoals.find(g=>isActiveGoal(g)&&g.storeIds.length===1&&g.storeIds.includes(id));

 const matrixProgress=(id:string)=>{const g=activeGoalFor(id);return g?goalProgressFor(g):null};
  return matrixStores.flatMap(s=>{
    const p=matrixProgress(s.id),g=activeGoalFor(s.id);
    const items:Risk[]=[];
    const common={storeId:s.id,store:s.name,site:s.region,type:s.type};
    if(p!==null&&p<90&&g){const orders=g?goalOrders(g):scenarioOrders.filter(o=>o.storeId===s.id&&o.created.startsWith("2026-11-"));const sales=orders.reduce((n,o)=>n+Number(o.amount.replace(/[^0-9.]/g,"")),0);items.push({...common,id:s.id+"-goal",level:p<50?"高风险":"中风险",title:"经营目标进度落后",detail:(g.period==="每周"?"本周":"11月")+"目标完成 "+p+"%（演示）",metric:g.metric==="订单量"?orders.length+" / "+g.value+" 单":(orders[0]?.amount.match(/^[^0-9]+/)?.[0]??"")+sales.toFixed(2)+" / "+Object.values(g.currencyTargets??{})[0],impact:(g.period==="每周"?"周度":"月度")+g.metric+"目标未达预期",kind:g.metric+"预警"});}
    const snap=observedTasks===undefined?readStoreProductSnapshot(organizationId,s.id,s.platformStoreId!)??buildAdminStoreSyncDemo(organizationId,s.id,s.platformStoreId!):buildAdminStoreSyncDemo(organizationId,s.id,s.platformStoreId!,observedTasks.filter(task=>task.organizationId===organizationId&&task.memberId===memberId));
    for(const row of snap?.rows??[])if(row.platformStatus==="模拟已上架"&&typeof row.stock==="number"&&row.stock<=5)items.push({...common,id:row.platformProductId+"-stock",level:"高风险",title:"商品库存不足",detail:row.name+" · 剩余 "+row.stock+" 件（演示）",metric:"剩余 "+row.stock+" 件 / 阈值 5 件",impact:"潜在缺货及履约风险",kind:"库存预警",productId:row.platformProductId});
    return items;
  });

}
