import {readDemoStoreBindings} from "./store-binding-demo";
export type CockpitAdviceSource={storeId:string;storeName:string;title:string;scope:string;capturedAt:string;goal:string;evidence:string[];steps:string[];risks:{id:string;title:string;productId?:string}[]};
const key=(org:string,member:string,token:string)=>"shuomi:cockpit-chat:"+encodeURIComponent(org)+":"+encodeURIComponent(member)+":"+token;
export function cockpitAdvicePath(org:string,member:string,source:CockpitAdviceSource){
 const token=crypto.randomUUID();
 sessionStorage.setItem(key(org,member,token),JSON.stringify(source));
 return "/workbench/ai/chat/new?preview=1&cockpitAdvice="+token;
}
export function readCockpitAdvice(org:string,member:string,token:string):CockpitAdviceSource|null{
 if(!/^[a-f0-9-]{36}$/i.test(token))return null;
 try{
  const s=JSON.parse(sessionStorage.getItem(key(org,member,token))||"null") as CockpitAdviceSource|null;
  if(!s||!s.storeId||!s.storeName||typeof s.title!=="string"||typeof s.scope!=="string"||typeof s.goal!=="string"||!Number.isFinite(Date.parse(s.capturedAt))||!Array.isArray(s.evidence)||!s.evidence.every(v=>typeof v==="string")||!Array.isArray(s.steps)||!s.steps.every(v=>typeof v==="string")||!Array.isArray(s.risks)||!s.risks.every(r=>r&&typeof r.id==="string"&&typeof r.title==="string"))return null;
  const store=readDemoStoreBindings(org).find(v=>v.id===s.storeId&&!v.archived&&v.platformStoreId&&(member==="admin"||v.ownerMemberId===member));
  return store&&store.name===s.storeName?s:null;
 }catch{return null}
}
export function cockpitAdvicePrompt(s:CockpitAdviceSource){
 return "请分析"+s.storeName+"的经营问题："+s.title+"\n来源：运营驾驶舱 / 经营建议（模拟数据，读取时间："+s.capturedAt+"）\n店铺："+s.scope+" · ID "+s.storeId+"\n经营目标："+s.goal+"\n经营依据："+s.evidence.join("；")+"\n预警来源："+(s.risks.map(r=>r.title+"（"+r.id+(r.productId?"；商品 ID "+r.productId:"")+"）").join("；")||"主动复盘，无关联预警")+"\n请区分已知事实、可能原因与待核实数据，制定改善方案，不自动执行。";
}
export function cockpitAdviceSummary(s:CockpitAdviceSource){
 return "【运营驾驶舱 · 规则分析（模拟）】\n当前经营情况：\n"+s.evidence.map(v=>"• "+v).join("\n")+"\n\n经营分析："+(s.risks.some(r=>r.productId)?"库存风险需要核实可售库存和补货能力，不能据此直接认定订单进度落后的原因。":s.risks.length?"目标进度存在风险，需结合订单、商品和流量进一步核对原因。":"当前可复盘已达到的演示经营目标。")+"\n\n经营建议：\n"+s.steps.map((v,i)=>(i+1)+". "+v).join("\n")+"\n\n依据为跳转时的模拟快照，不代表当前真实经营结果。尚未调用大模型或自动执行；可继续提问，或选择发起任务、项目、定时任务及生成报告。";
}
