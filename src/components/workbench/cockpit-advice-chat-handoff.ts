import {readDemoStoreBindings} from "./store-binding-demo";
export type CockpitAdviceMetric={label:string;value:string;detail?:string;risk?:boolean};
export type CockpitAdviceSource={metrics?:CockpitAdviceMetric[];storeId:string;storeName:string;title:string;scope:string;capturedAt:string;goal:string;evidence:string[];steps:string[];risks:{id:string;title:string;productId?:string}[]};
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
  if(s.metrics!==undefined&&(!Array.isArray(s.metrics)||!s.metrics.every(m=>m&&typeof m.label==="string"&&typeof m.value==="string"&&(m.detail===undefined||typeof m.detail==="string")&&(m.risk===undefined||typeof m.risk==="boolean"))))return null;
  const store=readDemoStoreBindings(org).find(v=>v.id===s.storeId&&!v.archived&&v.platformStoreId&&(member==="admin"||v.ownerMemberId===member));
  return store&&store.name===s.storeName?s:null;
 }catch{return null}
}
export function cockpitAdvicePrompt(s:CockpitAdviceSource){
 return "请分析"+s.storeName+"的经营问题："+s.title+"\n来源：运营驾驶舱 / 经营建议（模拟数据，读取时间："+s.capturedAt+"）\n店铺："+s.scope+" · ID "+s.storeId+"\n经营目标："+s.goal+"\n经营依据："+s.evidence.join("；")+"\n预警来源："+(s.risks.map(r=>r.title+"（"+r.id+(r.productId?"；商品 ID "+r.productId:"")+"）").join("；")||"主动复盘，无关联预警")+"\n请基于这些经营依据分析问题、提出改善建议，并与我深入探讨。不自动执行。";
}
export function cockpitAdviceMetrics(s:CockpitAdviceSource):CockpitAdviceMetric[]{
 if(s.metrics?.length)return s.metrics;
 return s.evidence.map((value,i)=>({label:s.risks[i]?.title||"经营依据",value,risk:Boolean(s.risks[i])}));
}
export function cockpitAdviceAnalysis(s:CockpitAdviceSource){
 const stock=s.risks.some(r=>r.productId),goal=s.risks.some(r=>!r.productId);
 const rows:{title:string;detail:string}[]=[];
 if(goal)rows.push({title:"经营目标进度落后",detail:"当前目标完成情况低于预警标准。需核对同一经营周期的曝光、点击、转化及商品表现，尚不能确定具体成因。"});
 if(stock)rows.push({title:"商品库存不足",detail:s.evidence.filter((_,i)=>Boolean(s.risks[i]?.productId)).join("；")+"。库存不足可能影响销售及履约"+(goal?"，但不能据此认定它就是经营目标落后的原因。":"，需核实实际可售数量和补货周期。")});
 if(!rows.length)rows.push({title:"经营目标已达成",detail:"当前模拟数据支持目标已达成。仍需核对利润、成本及退货等信息，不能仅依据目标达成率判断经营质量。"});
 return rows;
}
export function cockpitAdviceSuggestions(s:CockpitAdviceSource){
 const stock=s.risks.some(r=>r.productId),goal=s.risks.some(r=>!r.productId),sales=/销售额/.test(s.goal);
 if(stock&&goal)return [{title:"优先核实库存及补货能力",detail:"确认可售库存、在途库存与补货周期，避免缺货或超卖。"},{title:sales?"改善销售目标完成进度":"改善订单目标完成进度",detail:"核对目标差距，结合商品流量、价格与转化表现分析改善机会。"},{title:"持续关注经营变化",detail:"补货与销售措施确认后，复查目标进度与库存变化。"}];
 if(stock)return [{title:"核实库存及补货能力",detail:"确认可售库存、在途数量及补货周期。"},{title:"合理安排销售节奏",detail:"补货能力确认前，避免缺货与超卖。"},{title:"复查库存与履约表现",detail:"观察库存变化、待履约订单及补货结果。"}];
 if(goal)return [{title:"核对经营目标差距",detail:"核对同一周期的实际表现与目标口径。"},{title:"分析商品销售表现",detail:"结合曝光、点击、转化及商品价格判断改善环节。"},{title:"持续复查改善效果",detail:"明确观察周期，用最新经营数据判断改善是否有效。"}];
 return [{title:"复盘已达成的经营目标",detail:"核对已成交商品及订单表现，识别可复用的经验。"},{title:"核实利润及成本",detail:"结合采购、平台费用及退货记录核对实际收益，再讨论下一周期目标。"}];
}
export function cockpitAdviceQuestions(s:CockpitAdviceSource){
 const stock=s.risks.some(r=>r.productId),goal=s.risks.some(r=>!r.productId),sales=/销售额/.test(s.goal);
 return stock&&goal?["应该怎么补货？",sales?"如何改善销售额？":"如何提升订单量？","优先解决哪个问题？"]:stock?["应该怎么补货？","如何避免缺货和超卖？","如何跟踪库存变化？"]:goal?["如何分析目标差距？",sales?"如何改善销售额？":"如何提升订单量？","如何判断改善效果？"]:["如何复盘已达成的经营目标？","如何核实利润和成本？","下个周期如何制定经营目标？"];
}
export function cockpitAdviceSummary(s:CockpitAdviceSource){
 return "店铺经营建议\n"+s.scope+"\n"+cockpitAdviceMetrics(s).map(m=>m.label+"："+m.value).join("\n")+"\n问题分析\n"+cockpitAdviceAnalysis(s).map(r=>r.title+"："+r.detail).join("\n")+"\n经营建议\n"+cockpitAdviceSuggestions(s).map((m,i)=>(i+1)+". "+m.title+"："+m.detail).join("\n")+"\n数据来源：运营驾驶舱 · 演示数据（规则分析，未调用大模型）";
}
export function cockpitAdviceDiscussion(s:CockpitAdviceSource,input:string,previous=""):string{
 const explicit=/库存|补货|缺货|超卖|销售|订单|目标|优先|利润|成本|复盘|改善效果|转化|点击|曝光|周期/;
 const context=explicit.test(input)?input:previous+" "+input;
 const stock=s.risks.some(r=>r.productId),goal=s.risks.some(r=>!r.productId);
 const intro="【经营建议探讨 · 演示数据】\n";
 const evidence="\n\n当前依据："+s.evidence.join("；")+"。";
 if(/优先|哪个问题|先解决/.test(context))return intro+(stock?"建议先核对库存及补货能力，避免缺货影响履约；库存安全后再核对经营目标差距。":"建议先核对目标口径及经营数据完整性，再结合商品表现判断改善机会。")+evidence+"这只是建议顺序，尚不能确定具体成因。";
 if(stock&&/补货|库存|缺货|超卖/.test(context))return intro+"关于库存与补货，可以分三步核查：\n1. 核对实际可售、已占用及在途数量。\n2. 结合日均销量与供应商补货周期评估缺货时间。\n3. 按确认后的库存和未履约订单讨论补货规模，避免超卖。"+evidence+"目前缺少最新库存及补货周期，无法确定具体补货数量。你可以补充这些信息，我们继续讨论。";
 if(/利润|成本/.test(context))return intro+"建议核对实际销售收入、采购价、平台费用、物流与退款成本，再比较单品净利润。现有快照没有完整成本及退款明细，不能直接计算真实利润。你可以补充成本数据，我们再核算。";
 if(/改善效果|跟踪/.test(context))return intro+"建议统一观察周期，对比措施前后的目标完成率、订单、库存与转化表现，并记录价格及流量变化，避免把自然波动误判为改善效果。"+evidence;
 if(/复盘|下个周期|下一周期/.test(context))return intro+"建议先复盘成交商品、客单价、退货和成本，区分稳定表现与偶然波动，再根据实际供货和流量能力讨论下个周期目标。"+evidence+"暂不建议直接提高目标，需先补齐利润及销售趋势。";
 if(/目标|销售|订单|点击|曝光|转化/.test(context))return intro+"关于目标差距，建议先核对实际和目标是否处于同一周期，再按曝光、点击率、转化率、库存与商品价格逐项排查。"+evidence+"现有数据不能证明流量或转化是主要原因；可以补充对应周期的曝光与点击数据，我们进一步讨论。";
 return intro+"围绕「"+s.title+"」，目前适合深入讨论的方向有："+cockpitAdviceQuestions(s).join("、")+"。"+evidence+"你想先核对哪项数据，或者有新的经营情况可以补充？";
}
