"use client";
import {readDemoStoreBindings,demoStoreServiceActive} from "./store-binding-demo";
import {readDemoCollectionBatches} from "./showcase-collection-batches";
import {readBusinessSourceRecords,type BusinessSourceRecord} from "./project-business-source";
import type {ExecutionStepRecord} from "./task-execution-steps";
import {activeChatKey,chatHistoryKey} from "./showcase-chat-history";
import {prepareAdminEightSuiteOnce,eightResetKey,prepareAdminEmptyWorkspaceOnce,wantsWorkbenchFixtures} from "./admin-eight-project-workspace";
import type {PreviewProject,ProjectResourceLink,ProjectFinalAcceptance} from "./showcase-project-data";
import type {ShowcaseTask,ProjectResourceSnapshot} from "./showcase-task-center";
import type {KnowledgeItem} from "./showcase-knowledge-groups";
import type {PersonalPreviewSkill} from "./showcase-skill-library";
import type {PreviewReport} from "./showcase-report-center";

/** One-time, admin-only eight-project suite after a recoverable browser-local reset. */
export const REBUILT_SUITE_PREFIX="shuomi:traceable-eight-project-v11:";
export const rebuiltSuiteKey=(org:string,member:string)=>REBUILT_SUITE_PREFIX+org+":"+member;
const ORG="SM-ENT-000001",MEMBER="admin";
const pid=(key:string)=>"suite-review-project-"+key;
const tid=(key:string)=>"suite-review-task-"+key;
const kid=(key:string)=>"suite-review-knowledge-"+key;
const sid=(key:string)=>"suite-review-skill-"+key;
const rid=(key:string)=>"suite-review-report-"+key;
const sections=(names:string[],values:string[])=>names.map((heading,i)=>"【"+heading+"】\n"+values[i]).join("\n\n");
const makeKnowledge=(key:string,name:string,scope:string,rules:string,source:string,now:number):KnowledgeItem=>({
 id:kid(key),name,origin:"我的",group:"",updated:now,version:1,
 description:sections(["适用范围","知识正文","来源与核验","版本与更新"],[scope,rules,source,"演示 V1；变更时应检查对任务执行的影响。"])
});
const makeSkill=(key:string,name:string,goal:string,input:string,process:string,output:string,now:number):PersonalPreviewSkill=>({
 id:sid(key),name,demo:true,updated:now,version:1,
 description:sections(["技能目标","输入参数与资源","执行步骤","输出结构","验收规则","执行边界与异常"],[
  goal,input,process,output,"所有输出须能追溯到输入对象；待确认事项不得伪装成审核通过。",
  "仅为演示技能，真实执行器及第三方平台授权尚需连接；不可凭演示记录直接上架或发货。"])
});
const makeReport=(key:string,title:string,projectId:string|undefined,role:"reference"|"final",now:number):PreviewReport=>({
 id:rid(key),title,projectId,projectReportRole:role,source:"demo",createdAt:now,group:"",favorite:false,
 type:role==="final"?"项目报告":"经营报告",version:1,
 summary:sections(["研究范围与口径","数据来源与核验","分析结果与证据","结论与建议","局限与待确认"],[
  role==="reference"?"经营指标定义、数据来源与缺失字段说明，不是历史实测报告。":"本项目已读取的店铺身份核验范围与内部演示结论。",
  "仅使用现有店铺绑定、商品或订单演示记录，未取得真实 SHEIN 平台回执。",
  role==="reference"?"列出曝光、点击与订单字段的统计口径及缺少来源时的处理原则。":"只记录已读取的店铺身份字段和关联源记录 ID，不代表商品审核、刊登、发货或人工签字。",
  "报告供查看、下载和交叉验证；业务动作以原有店铺、订单及商品模块为准。",
  "全部结论仅为测试样例。任何真实运营决策须重新核验平台数据及当前授权。"])
});
function taskFingerprint(tasks:ShowcaseTask[]):string{
 return tasks.filter(t=>t.state!=="scheduled"&&!(t.sequence===undefined&&(t.sourceKind==="goal"||t.sourceKind==="analysis")))
  .map(t=>[t.id,t.sourceKind??"",t.sourceId??"",t.state,t.sourceKind?(t.result??t.description??""):""].join(":")).sort().join("|");
}
/** Repair one specific pre-v9 fixture whose independent archive was incorrectly
 * projected as a live UK store task. No real business or user-created rows change. */
export function repairLegacyIndependentArchive(task:ShowcaseTask):ShowcaseTask{
 if(task.id!=="suite-review-independent-archived"||task.name!=="英国站绑定身份核验归档"||
    task.projectId||task.sourceKind!=="store"||!task.sourceId?.startsWith("store:"))return task;
 const {sourceKind:_sourceKind,sourceId:_sourceId,sourceStoreId:_sourceStoreId,
   businessPath:_businessPath,businessLabel:_businessLabel,...clean}=task;
 const result="历史核验示例，不包含真实平台操作。";
 return {...clean,name:"历史内容核验记录（已归档任务）",
  description:"原有独立历史核验演示记录；无店铺业务来源关联。",
  state:"completed",progress:100,result,
  executionSteps:[{id:task.id+":step:1",title:"归档独立历史核验记录",
   state:"completed",result,completedAt:task.startedAt,
   logs:[{at:new Date().toISOString(),event:"已撤销误关联的演示店铺来源；未执行平台业务"}]}]};
}

/** Versioned browser-session reset of the five requested showcase modules.
 * Real store, product, and order records are intentionally preserved. */
export function ensureCleanProjectTaskWorkspace(org:string,member:string):void{
 if(typeof sessionStorage==="undefined"||org!==ORG||member!==MEMBER)return;
 if(!wantsWorkbenchFixtures(org,member)){prepareAdminEmptyWorkspaceOnce(org,member);return;}
 if(!prepareAdminEightSuiteOnce(org,member))return;
 const scope=encodeURIComponent(org)+":"+encodeURIComponent(member);
 const suffix=org==="SM-ENT-000001"&&member==="admin"?"":":"+scope;
 const marker="shuomi-ai-workbench-verified-reset-v8:"+scope;
 if(sessionStorage.getItem(marker)==="done"){
  // Existing browser sessions have already built v8 fixtures. Repair just the
  // known misbound archived task; never reset user-created projects or resources.
  const repairKey="shuomi-independent-archive-repair-v9:"+scope;
  if(sessionStorage.getItem(repairKey)!=="done"){
   const tasksKey="shuomi-task-center-clean-v1:"+org+":"+member;
   try{
    const saved:unknown=JSON.parse(sessionStorage.getItem(tasksKey)||"[]");
    if(Array.isArray(saved)){
     const repaired=saved.map(row=>row&&typeof row==="object"?repairLegacyIndependentArchive(row as ShowcaseTask):row);
     if(repaired.some((row,index)=>row!==saved[index]))sessionStorage.setItem(tasksKey,JSON.stringify(repaired));
    }
    sessionStorage.setItem(repairKey,"done");
   }catch{/* Keep user session untouched if stored data cannot be safely parsed or saved. */}
  }
  return;
 }
 // Remove only the old AI showcase fixture identities; preserve user-created work.
 const oldDemoId=(id:string)=>/^(?:suite-review-|demo-(?:project|task|flow|skill|knowledge|report)|growth-resource-|project-step:demo-project)/.test(id);
 const rows=(key:string):Array<Record<string,unknown>>=>{try{const value:unknown=JSON.parse(sessionStorage.getItem(key)||"[]");return Array.isArray(value)?value.filter((row):row is Record<string,unknown>=>Boolean(row&&typeof row==="object")):[]}catch{return []}};
 const keep=(key:string)=>sessionStorage.setItem(key,JSON.stringify(rows(key).filter(row=>typeof row.id!=="string"||!oldDemoId(row.id))));
 keep("shuomi-preview-projects-clean-v1:"+scope);
 keep("shuomi-task-center-clean-v1:"+org+":"+member);
 sessionStorage.removeItem("shuomi-task-center-clean-v1");
 const knowledgeKey="shuomi-showcase-knowledge-groups-clean-v1:"+org+":"+member;
 try{const v=JSON.parse(sessionStorage.getItem(knowledgeKey)||"{}");sessionStorage.setItem(knowledgeKey,JSON.stringify({groups:Array.isArray(v.groups)?v.groups:[],items:Array.isArray(v.items)?v.items.filter((r:{id?:string})=>!oldDemoId(r?.id??"")):[]}))}catch{sessionStorage.setItem(knowledgeKey,JSON.stringify({groups:[],items:[]}))}
 keep("shuomi-preview-personal-skills-clean-v1"+suffix);
 const reportKey="shuomi-reports-clean-v1:"+scope;
 try{const v=JSON.parse(sessionStorage.getItem(reportKey)||"{}");sessionStorage.setItem(reportKey,JSON.stringify({groups:Array.isArray(v.groups)?v.groups:[],reports:Array.isArray(v.reports)?v.reports.filter((r:{id?:string})=>!oldDemoId(r?.id??"")):[]}))}catch{sessionStorage.setItem(reportKey,JSON.stringify({groups:[],reports:[]}))}
 // Keep manually saved skill groups, active Chat and other personal conversations.
 try{const raw=localStorage.getItem(chatHistoryKey(org,member));const h:unknown=JSON.parse(raw||"[]");if(Array.isArray(h))localStorage.setItem(chatHistoryKey(org,member),JSON.stringify(h.filter(x=>typeof x?.id!=="string"||!oldDemoId(x.id))));
 const active=localStorage.getItem(activeChatKey(org,member));if(active){const x=JSON.parse(active);if(typeof x?.id==="string"&&oldDemoId(x.id))localStorage.removeItem(activeChatKey(org,member))}}catch{/* Preserve unknown content rather than deleting it. */}
 sessionStorage.setItem("shuomi-project-multi-state-fixtures-v1:"+org+":"+member,"done");
 sessionStorage.setItem("shuomi-project-final-acceptance-fixtures-v3:"+org+":"+member,"done");
 if(org!==ORG||member!==MEMBER)sessionStorage.setItem(rebuiltSuiteKey(org,member),"done");
 sessionStorage.setItem(marker,"done");
}

/**
 * Approved clean-slate migration for the administrator's browser-local showcase.
 * This is not a server-side deletion. Do not touch business or other tenant keys.
 * Mark the old fixture seed as done before children read the cleared workspace.
 * The two storage lifetimes are separate: opening a fresh tab must not erase
 * conversations created in another tab after this one-time migration.
 */
export function clearLegacyAIShowcaseOnce(org:string,member:string):boolean{
 if(typeof sessionStorage==="undefined"||org!==ORG||member!==MEMBER)return false;
 const scope=encodeURIComponent(org)+":"+encodeURIComponent(member);
 const marker="shuomi-ai-showcase-empty-v10:"+scope;
 if(sessionStorage.getItem(marker)!=="done"){
  sessionStorage.setItem("shuomi-preview-projects-clean-v1:"+scope,"[]");
  sessionStorage.setItem("shuomi-task-center-clean-v1:"+org+":"+member,"[]");
  sessionStorage.removeItem("shuomi-task-center-clean-v1");
  sessionStorage.setItem("shuomi-showcase-knowledge-groups-clean-v1:"+org+":"+member,JSON.stringify({groups:[],items:[]}));
  sessionStorage.setItem("shuomi-preview-personal-skills-clean-v1","[]");
  sessionStorage.setItem("shuomi-preview-enabled-skills-clean-v1","[]");
  sessionStorage.setItem("shuomi-preview-skill-groups-clean-v1:"+scope,JSON.stringify({groups:[],assignments:{}}));
  sessionStorage.setItem("shuomi-reports-clean-v1:"+scope,JSON.stringify({groups:[],reports:[]}));
  sessionStorage.setItem("shuomi-project-multi-state-fixtures-v1:"+org+":"+member,"done");
  sessionStorage.setItem("shuomi-project-final-acceptance-fixtures-v3:"+org+":"+member,"done");
  sessionStorage.setItem("shuomi-ai-workbench-verified-reset-v8:"+scope,"done");
  sessionStorage.setItem("shuomi-independent-archive-repair-v9:"+scope,"done");
  sessionStorage.setItem(rebuiltSuiteKey(org,member),"done");
  sessionStorage.setItem(eightResetKey(org,member),"done");
  sessionStorage.setItem(marker,"done");
 }
 if(typeof localStorage!=="undefined"&&localStorage.getItem(marker)!=="done"){
  localStorage.setItem(chatHistoryKey(org,member),"[]");
  localStorage.removeItem(activeChatKey(org,member));
  localStorage.setItem(marker,"done");
 }
 return true;
}

export function ensureRebuiltDemoSuite(org:string,member:string):boolean{
 if(org!==ORG||member!==MEMBER||typeof sessionStorage==="undefined")return false;
 if(!wantsWorkbenchFixtures(org,member)){prepareAdminEmptyWorkspaceOnce(org,member);return false;}
 if(!prepareAdminEightSuiteOnce(org,member))return false;
 ensureCleanProjectTaskWorkspace(org,member);
 const marker=rebuiltSuiteKey(org,member);
 if(["done","building"].includes(sessionStorage.getItem(marker)||""))return false;
 sessionStorage.setItem(marker,"building");
 try{
  const now=Date.now(),nowISO=new Date(now).toISOString();
  const scope=encodeURIComponent(org)+":"+encodeURIComponent(member);
  const stores=readDemoStoreBindings(org).filter(s=>s.ownerMemberId===member&&s.platform==="SHEIN"&&!s.archived&&!!s.platformStoreId&&!s.connectionIssue&&demoStoreServiceActive(s));
  const us=stores.find(s=>s.region==="美国站");
  const uk=stores.find(s=>s.region==="英国站");
  const ca=stores.find(s=>s.region==="加拿大站");
  const target={pod:us,growth:us,paused:ca,stopped:uk,finished:ca,archived:uk,evaluating:us,errors:uk};
  const batch=readDemoCollectionBatches(org,member).find(b=>b.id==="SIM-SDS-POD-TWO-20261126");
  const knowledge:KnowledgeItem[]=[
   makeKnowledge("pod","POD 印花与产品图审核规范（演示）","POD 演示服装印花、颜色尺码及商品图","先审核印花，再检查 SKU 对应关系和图片；缺图或不一致进入待补全。审核状态只能从原 POD 管理模块读取。","硕米 POD 演示批次与现有素材管理工具，非平台官方规则。",now),
   makeKnowledge("growth","SHEIN 美国站经营数据核验规范（演示）","已绑定的 SHEIN 美国站演示店铺","按站点、日期和币种核对曝光、点击及订单；缺少采购物流佣金明细不得计算真实利润。","店铺中心与运营驾驶舱演示数据，非真实接口授权。",now),
   makeKnowledge("listing","商品价格库存与刊登补全规范（演示）","英国站和加拿大站商品 SKU、刊登前字段","库存须为非负整数；价格确认站点币种；图片、资质、规格未齐全时进入待补全，无平台回执不可标记已上架。","商品刊登与店铺商品原模块。",now),
   makeKnowledge("research","店铺绑定身份核验与归档规范（演示）","已绑定的英国站店铺资料","按组织、成员、平台ID和站点逐项读取现有店铺记录；没有平台授权证据时不能推断同步成功。","店铺中心现有绑定记录，不包括真实平台接口回执。",now),
   makeKnowledge("fulfillment","订单履约及异常回溯规范（演示）","已关联的订单、SKU库存及履约业务记录","只读取可追溯订单及SKU状态；先检查业务来源，再关联步骤；无平台回执不能宣称发货完成。","订单履约、库存管理及店铺中心演示记录，非真实平台接口授权。",now)
  ];
  // Fresh resource V1 only. Invented V2/V3 histories would be false provenance.
   const skills:PersonalPreviewSkill[]=[
   makeSkill("pod","POD 印花与SKU核验技能（演示）","核验印花审核及 SKU 图片关联。","POD 批次、素材、印花及 SKU ID。","1. 检查批次存在。\n2. 读取印花审核状态。\n3. 核对 SKU 与产品图。\n4. 指出未完成的原模块操作。","逐图审核清单与待处理 SKU。",now),
   makeSkill("growth","SHEIN 经营数据诊断技能（演示）","检查店铺经营数据口径及异常。","已绑定店铺、日期、曝光点击订单数据。","1. 检查店铺可见性。\n2. 核对数据来源。\n3. 标记缺失指标。\n4. 生成待人工确认建议。","数据可用性表与改善建议草稿。",now),
   makeSkill("listing","SKU 价格库存与刊登复核技能（演示）","检查商品价格库存和缺失字段。","店铺、商品 ID、SKU、站点、图片。","1. 读取 SKU。\n2. 核对币种和库存。\n3. 列出必填字段。\n4. 将需处理项交回刊登模块。","逐 SKU 待补全字段和异常说明。",now),
   makeSkill("research","店铺绑定来源检查与归档技能（演示）","核验可访问的店铺身份记录。","组织ID、成员、平台店铺ID、站点。","1. 读取已绑定店铺。\n2. 核对当前账号访问范围。\n3. 保存来源ID与字段。\n4. 标记无法验证的平台权限。","店铺身份核验清单与待补充信息。",now),
   makeSkill("fulfillment","订单履约异常来源核验技能（演示）","从现存业务记录中核对库存与订单异常。","已绑定店铺、SKU、原订单或库存记录。","1. 核对来源及授权。\n2. 读取当前记录状态。\n3. 输出可复验的异常建议。\n4. 处理后重新读取来源。","来源记录ID与异常核对清单。",now)
  ];
  const reports:PreviewReport[]=[
   makeReport("reference","SHEIN 数据指标口径参考报告（演示）",undefined,"reference",now),
   makeReport("finished","加拿大站绑定身份核验内部报告（演示）",pid("finished"),"final",now),
   makeReport("research","英国站绑定资料归档核验报告（演示）",pid("archived"),"final",now),
   makeReport("fulfillment","订单履约状态与来源口径参考报告（演示）",undefined,"reference",now)
  ];
  const linksFor=(code:keyof typeof target):ProjectResourceLink[]=>{
   const store=target[code];
   return store?[{kind:"store",id:store.id,label:store.name+" · "+store.region,status:"演示可引用",path:"/workbench/stores?storeId="+encodeURIComponent(store.id),note:"基于现有绑定记录，不代表真实平台授权"}]:[];
  };
  const K=(key:string,name:string):ProjectResourceLink=>({kind:"knowledge",id:kid(key),label:name,status:"演示可引用",path:"/workbench/ai/knowledge/mine"});
  const S=(key:string,name:string):ProjectResourceLink=>({kind:"skill",id:sid(key),label:name,status:"演示可引用",path:"/workbench/agents/skills/mine"});
  const R=(key:string,name:string):ProjectResourceLink=>({kind:"report",id:rid(key),label:name,status:"演示可引用",path:"/workbench/ai/reports/all",note:key==="finished"||key==="research"?"已完成项目的最终报告":"已有输入参考，不是本项目产出"});
  const batchLink:ProjectResourceLink[]=batch?[{kind:"batch",id:batch.id,label:batch.name,status:"演示可引用",path:"/workbench/data/mine"}]:[];
  const linkMap:Record<string,ProjectResourceLink[]>={
   pod:[...linksFor("pod"),...batchLink,K("pod",knowledge[0].name),S("pod",skills[0].name)],
   growth:[...linksFor("growth"),K("growth",knowledge[1].name),S("growth",skills[1].name),R("reference",reports[0].title)],
   paused:[...linksFor("paused"),K("growth",knowledge[1].name),S("growth",skills[1].name)],
   stopped:[...linksFor("stopped"),K("listing",knowledge[2].name),S("listing",skills[2].name)],
   finished:[...linksFor("finished"),K("listing",knowledge[2].name),S("listing",skills[2].name)],
   archived:[...linksFor("archived"),K("research",knowledge[3].name),S("research",skills[3].name)],
   evaluating:[...linksFor("evaluating"),K("listing",knowledge[2].name),S("listing",skills[2].name),R("reference",reports[0].title)],
   errors:[...linksFor("errors"),K("fulfillment",knowledge[4].name),S("fulfillment",skills[4].name),R("fulfillment",reports[3].title)]
  };
  const rows:ShowcaseTask[]=[];
  const add=(project:string,items:Array<Omit<ShowcaseTask,"id"|"projectId"|"sequence"|"createdAt"|"storeIds">>)=>{
   const store=target[project as keyof typeof target],list=linkMap[project];
   for(const item of items){
    const sequence=rows.filter(t=>t.projectId===pid(project)&&t.state!=="scheduled").length+1;
    const resourceIds=item.resourceIds??list.filter(x=>["knowledge","skill","batch"].includes(x.kind)).map(x=>x.id);
    const resourceSnapshots:ProjectResourceSnapshot[]=[...knowledge.filter(x=>resourceIds.includes(x.id)).map(x=>({kind:"knowledge" as const,id:x.id,name:x.name,version:x.version??1,description:x.description,definition:x.definition})),...skills.filter(x=>resourceIds.includes(x.id??x.name)).map(x=>({kind:"skill" as const,id:x.id??x.name,name:x.name,version:x.version??1,description:x.description,definition:x.definition})),...reports.filter(x=>resourceIds.includes(x.id)).map(x=>({kind:"report" as const,id:x.id,name:x.title,version:x.version??1,description:x.summary,definition:x.definition}))];
    rows.push({...item,id:tid(project+"-"+sequence+(item.state==="scheduled"?"-schedule":"")),projectId:pid(project),sequence,createdAt:nowISO,startedAt:["running","completed","errors"].includes(item.state)?new Date(now-(sequence+2)*3600000).toISOString():undefined,storeIds:store?[store.id]:[],resourceIds,resourceSnapshots});
   }
  };
  // Evaluation and dependent task outputs are never fabricated.
  add("evaluating",[
   {name:"核验美国站商品资料与授权来源",description:"AI 前置检查：确认现有店铺商品、知识和技能引用，再决定是否启动。",scope:us?.name??"美国站待配置",state:"pending",time:"待评估",evaluationRequired:true},
   {name:"制定可执行的商品优化计划",description:"仅在前置评估和业务确认通过后执行下一步。",scope:"美国站商品优化",state:"pending",time:"等待前序任务"}
  ]);
  add("errors",[
   {name:"核查英国站库存异常源记录",description:"只读取当前可核实的库存异常记录，不创造新异常。",scope:uk?.name??"英国站待配置",state:"pending",time:"待核验来源"},
   {name:"复核异常处理后的订单及SKU",description:"前一任务修复并确认后，再重新核验库存和订单状态。",scope:"英国站履约复核",state:"pending",time:"等待前序任务"}
  ]);
  add("pod",[
   {name:"核对POD演示批次和颜色尺码",description:"已核对现有演示批次，不代表印花或产品图审核通过。",scope:batch?.name??"POD 批次待选择",state:"completed",progress:100,time:"模拟完成",result:"仅完成已有批次及颜色尺码资料核对。"+(batch?" 批次："+batch.id:" 当前缺少既有演示批次。")},
   {name:"核对POD审核来源记录",description:"模拟正在核对已有印花与SKU关联数据，不自动批准审核，也不会修改原POD素材。",scope:"POD 资料检查",state:"running",progress:45,time:"演示执行中"},
   {name:"POD 印花审核及 SKU 关联确认",description:"需到现有 POD 素材管理工具逐图检查审核结果，不能由项目直接批准。",scope:"POD 图片审核",state:"pending",progress:0,time:"需人工确认",businessPath:"/workbench/tools/mine?tool=pod&tab=review",businessLabel:"POD 素材管理工具"},
   {name:"逐 SKU 产品图检查与刊登准备",description:"前置审核通过后核对各 SKU 商品图，缺少真实平台回执时不显示已刊登。",scope:"POD 商品图",state:"pending",progress:0,time:"前置任务未完成",businessPath:"/workbench/tools/mine?tool=pod&tab=review",businessLabel:"POD 素材管理工具"}
  ]);
  add("growth",[
   {name:"确认美国站经营数据是否可读取",description:"核对已绑定店铺、服务有效期与指标来源；演示绑定不代表真实接口授权。",scope:us?.name??"美国站演示店铺待配置",state:"pending",time:"等待确认",resourceIds:[kid("growth"),sid("growth"),rid("reference")],businessPath:"/workbench/stores"+(us?"?storeId="+encodeURIComponent(us.id):""),businessLabel:"店铺中心"},
   {name:"经营异常诊断与改善建议",description:"待数据权限与字段核实后再分析，缺失数据不得推断利润。",scope:"美国站经营诊断",state:"pending",time:"前置任务未完成",resourceIds:[kid("growth"),sid("growth"),rid("reference")]}
  ]);
  add("paused",[
   {name:"核对加拿大站商品流量目标",description:"保存目标核对草稿，未对商品进行修改。",scope:ca?.name??"加拿大站待配置",state:"completed",progress:100,time:"模拟已完成",result:"已形成目标核对清单，未进行真实投放。"},
   {name:"按周期检查曝光与点击表现",description:"周期计划只提供演示调度设置，不代表已连接实际后台。",scope:ca?.name??"加拿大站",state:"scheduled",paused:false,frequency:"每天 09:00",time:"等待下次执行"},
   {name:"复核商品流量异常",description:"正在核验经营数据来源与异常指标，待有依据后再输出结论。",scope:"加拿大站经营分析",state:"running",progress:40,time:"演示进行中"}
  ]);
  add("stopped",[
   {name:"核查英国站商品库存异常",description:"核对英国站 UK-CLOG-NAVY 模拟 SKU 的库存异常；必须到店铺商品修改并保存后，才从源记录更新任务状态。",scope:uk?.name??"英国站待配置",state:"errors",progress:25,time:"演示异常",sourceKind:uk?.platformStoreId==="SIM-SHEIN-ADMIN-03"?"inventory":undefined,sourceId:uk?.platformStoreId==="SIM-SHEIN-ADMIN-03"?"stock:"+uk.id+":"+uk.platformStoreId+"-MERCHANT-0001:UK-CLOG-NAVY":undefined,sourceStoreId:uk?.id,businessLabel:"店铺商品 · UK-CLOG-NAVY"},
   {name:"重新确认刊登字段",description:"先修复库存异常，再由刊登管理核对缺失字段。",scope:"英国站商品刊登",state:"pending",time:"前序任务异常",businessPath:"/workbench/listing/missing",businessLabel:"刊登管理"}
  ]);
  add("finished",[
   {name:"核对加拿大站商品标题及属性",description:"完成模拟商品资料检查，未连接真实平台。",scope:ca?.name??"加拿大站演示店铺",state:"completed",progress:100,time:"模拟完成",result:"已核对标题、属性、SKU 和图片清单。"},
   {name:"商品资料最终确认",description:"内部模拟确认，不表示 SHEIN 审核通过。",scope:"加拿大站内部审核",state:"completed",progress:100,time:"模拟完成",result:"资料检查全部通过内部演示验收，已保存最终报告。"}
  ]);
  add("archived",[
   {name:"整理英国站候选商品条件",description:"历史样例只对比 MOQ、报价、可配送国家等可核验字段。",scope:uk?.name??"英国站供货调研",state:"completed",progress:100,time:"历史模拟已完成",result:"已整理候选 SKU 供货字段对照表。"},
   {name:"最终研究报告归档",description:"完成历史内部调研演示并归档。",scope:"英国站商品调研",state:"completed",progress:100,time:"模拟归档",result:"已归档候选商品最终调研报告。"}
  ]);
  // Cross-module examples not belonging to any project. Do not count these in
  // project progress, and do not manufacture real AI, marketplace or scheduler runs.
  const independent:ShowcaseTask[]=[
   {id:"suite-review-independent-pending",name:"亚马逊美国站商品标题优化（独立任务演示）",description:"从硕米 Chat 发起的独立任务；待确认资源及真实执行器，不代表已优化商品。",scope:"通用业务",state:"pending",time:"待确认",createdAt:nowISO,resourceIds:[kid("listing"),sid("listing")],resourceRefs:[{id:kid("listing"),kind:"knowledge"},{id:sid("listing"),kind:"skill"}],resourceSnapshots:[
    {kind:"knowledge",id:kid("listing"),name:knowledge[2].name,version:knowledge[2].version??1,description:knowledge[2].description},
    {kind:"skill",id:sid("listing"),name:skills[2].name,version:skills[2].version??1,description:skills[2].description}
   ]},
   {id:"suite-review-independent-scheduled",name:"每周商品库存核验（定时计划演示）",description:"计划可以修改或暂停；未接入后台调度，不会自动检查真实库存。",scope:"通用业务",state:"scheduled",paused:true,frequency:"每周一 09:00",time:"未实际调度",createdAt:nowISO},
   {id:"suite-review-independent-revision",name:"商品属性补全（退回修改演示）",description:"任务被退回，需要补充商品属性与资质资料；没有真实刊登记录，不允许跳转旧业务页面。",scope:"通用业务",state:"revision",time:"等待资料补充",createdAt:nowISO,history:[{time:"演示",event:"审阅后退回修改"}]},
   {id:"suite-review-independent-archived",name:"历史内容核验记录（已归档任务）",description:"无项目和业务引用的已完成演示任务，检验查看、恢复与永久删除保护。",scope:"通用业务",state:"completed",archivedAt:now-86400000,progress:100,time:"历史演示",createdAt:nowISO,startedAt:new Date(now-86400000*2).toISOString(),result:"历史核验示例，不包含真实平台操作。",history:[{time:"演示",event:"已完成并归档"}]}
  ];
  rows.push(...independent);

   // V8: use only live tenant-visible source records; old fixture claims never survive.
   const verifiedSources=readBusinessSourceRecords(org,member);
   const find=(kind:BusinessSourceRecord["kind"],store?:typeof us)=>store?verifiedSources.find(row=>row.kind===kind&&row.storeId===store.id):undefined;
   const usStore=find("store",us),caStore=find("store",ca),ukStore=find("store",uk);
   const usListing=find("listing",us),usAnalysis=find("analysis",us),caAnalysis=find("analysis",ca);
   const ukStock=find("inventory",uk),ukListing=find("listing",uk),podPrint=find("podPrint",us);
   const evidenceReport=(report:PreviewReport,source?:BusinessSourceRecord)=>{
    report.summary+="\n\n【本次核验原始记录】\n"+(source?"来源类型："+source.kind+"\n原始记录ID："+source.id+"\n业务数据："+source.summary:"尚未取得可核验的店铺记录，本报告不能作为完成依据。");
   };
   evidenceReport(reports[1],caStore);evidenceReport(reports[2],ukStore);
   const audited=(id:string,name:string,source:BusinessSourceRecord,index:number):ExecutionStepRecord=>({
    id:id+":step:"+index,title:name,state:source.state,sourceKind:source.kind,sourceId:source.id,sourceStoreId:source.storeId,
    result:source.state==="completed"?source.summary:undefined,completedAt:source.state==="completed"?nowISO:undefined,
    logs:[{at:nowISO,event:"已读取现有演示业务源记录",sourceRecordId:source.id}]
   });
   function link(task:ShowcaseTask,source?:BusinessSourceRecord){
    task.sourceKind=source?.kind;task.sourceId=source?.id;task.sourceStoreId=source?.storeId;task.businessPath=undefined;
    task.state=source?.state??"pending";task.progress=source?.progress??0;task.result=source?.state==="completed"?source.summary:undefined;
    task.time=source?"来源记录已核验":"来源待绑定";task.startedAt=source&&["completed","running","errors"].includes(source.state)?nowISO:undefined;
    task.history=source?[{time:nowISO,event:"来源核验："+source.id}]:[];
    task.executionSteps=[source?audited(task.id,task.name,source,1):{id:task.id+":step:1",title:task.name,state:"pending",sourceRequired:true,
     detail:"缺少具体业务记录；不得根据旧页面地址或任务名称猜测处理入口。"}];
    if(!source)task.description="目前没有可核验的原始记录；请先选择业务对象，不能将旧演示状态作为执行证据。";
   }
   for(const task of rows){
    const group=task.projectId?.replace("suite-review-project-","");
    if(group==="pod"){
     if(task.sequence===1){
      const exists=Boolean(batch?.products?.length);
      task.sourceKind=undefined;task.sourceId=undefined;task.sourceStoreId=undefined;task.businessPath=undefined;
      task.state=exists?"completed":"pending";task.progress=exists?100:0;task.time=exists?"已核验原批次":"批次待补充";
      task.startedAt=exists?nowISO:undefined;task.result=exists?"已读取原批次 "+batch!.id+"，包含 "+batch!.products.length+" 款演示商品；未审核印花或产品图。":undefined;
      task.executionSteps=[{id:task.id+":step:1",title:"读取既有POD批次和商品ID",state:task.state,
       result:task.result,completedAt:exists?nowISO:undefined,logs:exists?[{at:nowISO,event:"读取现有批次",sourceRecordId:batch!.id}]:[]}];
      task.history=exists?[{time:nowISO,event:"现有批次："+batch!.id}]:[];
     }else if(task.sequence===2){task.name="核对已登记POD印花审核记录";link(task,podPrint);}
     else {link(task);task.name=task.sequence===3?"核对印花与SKU关联来源":"核对SKU产品图审核来源";}
    }else if(group==="evaluating"){
      const source=task.sequence===1?usListing||usStore:undefined;
      task.sourceKind=source?.kind;task.sourceId=source?.id;task.sourceStoreId=source?.storeId;
      task.state="pending";task.progress=0;task.startedAt=undefined;task.result=undefined;
      task.evaluationRequired=task.sequence===1;task.time="等待 AI 前置评估";
      task.executionSteps=[{id:task.id+":step:1",title:task.name,state:"pending",
       sourceKind:source?.kind,sourceId:source?.id,sourceStoreId:source?.storeId,
       detail:source?"已定位现存业务记录，尚未执行任务":"尚未确认原始业务对象，需在启动前检查"}];
    }else if(group==="errors"){
      if(task.sequence===1){
       const source=ukStock?.state==="errors"?ukStock:undefined;
       if(source)link(task,source);
       else{
        task.state="pending";task.progress=0;task.time="没有可验证异常，进入评估中";
        task.evaluationRequired=true;task.startedAt=undefined;
        task.executionSteps=[{id:task.id+":step:1",title:task.name,state:"pending",
         detail:"暂未发现真实存在的异常业务来源，不制造异常执行记录"}];
       }
      }else{
       task.state="pending";task.progress=0;task.startedAt=undefined;task.time="等待前序任务";
       task.executionSteps=[{id:task.id+":step:1",title:task.name,state:"pending",
        detail:"等待异常处理完成后从原业务模块重新核验"}];
      }
    }else if(group==="growth")link(task,task.sequence===1?usStore:usAnalysis);
    else if(group==="paused"){
     if(task.state==="scheduled"){
      task.paused=true;task.time="调度尚未接入";task.startedAt=undefined;task.result=undefined;task.history=[];
      task.executionSteps=[{id:task.id+":step:1",title:"等待真实调度授权",state:"scheduled"}];
     }else link(task,task.sequence===1?caStore:caAnalysis);
    }else if(group==="stopped"){
     link(task,task.sequence===1?ukStock:ukListing);
     if(task.sequence===1&&ukStock&&ukStore){
      task.executionSteps=[audited(task.id,"核验英国站店铺身份",ukStore,1),
       audited(task.id,"定位库存异常SKU",ukStock,2),
       audited(task.id,"保存后核验同一SKU的库存",ukStock,3)];
     }
    }else if(group==="finished"){link(task,caStore);task.name=task.sequence===1?"核对加拿大站店铺绑定身份":"核对加拿大站平台店铺ID与站点";task.description="仅验证既有店铺绑定资料，不代表平台商品审核或真实销售。";}
    else if(group==="archived"){link(task,ukStore);task.name=task.sequence===1?"核对英国站已绑定店铺":"归档英国站店铺身份资料";task.description="只归档当前可核验的店铺身份记录，不制造历史交易成果。";}
   }
   for(const task of independent){
    if(task.id==="suite-review-independent-pending"){link(task,usListing);task.name="美国站既有刊登业务记录核对";}
    if(task.id==="suite-review-independent-revision"){task.description="缺少具体商品上传记录，需要重新选择业务对象；非平台真实退回。";task.history=[];task.startedAt=undefined;
     task.executionSteps=[{id:task.id+":step:1",title:"选择原始商品上传记录",state:"revision",sourceRequired:true}];}
    if(task.id==="suite-review-independent-scheduled"){task.paused=true;task.startedAt=undefined;task.history=[];task.result=undefined;
     task.executionSteps=[{id:task.id+":step:1",title:"等待后台调度与授权",state:"scheduled"}];}
    if(task.id==="suite-review-independent-archived"){
     // Independent archived records must remain detached from business sources,
     // otherwise guarded restore and deletion cannot work.
     task.executionSteps=[{id:task.id+":step:1",title:"归档历史内容核验结果",
       state:"completed",result:task.result,completedAt:task.startedAt,
       logs:[{at:nowISO,event:"历史独立演示结果已归档；没有关联业务对象"}]}];
    }
   }

  const projectDefs=[
   {key:"evaluating",name:"SHEIN 美国站商品优化准备",goal:"评估店铺商品、知识技能和现有授权来源后形成可执行计划",status:"待确认" as const,lifecycle:"active" as const},
   {key:"errors",name:"英国站订单与库存异常复核",goal:"基于原始库存与订单记录检查异常并在处理后复核",status:"进行中" as const,lifecycle:"active" as const},
   {key:"pod",name:"POD 服装印花与商品图审核",goal:"核对演示批次印花、SKU 和产品图，完成审核前的业务准备",status:"待确认" as const,lifecycle:"active" as const},
   {key:"growth",name:"SHEIN 美国站经营数据诊断",goal:"确认数据来源并给出有依据的经营改善建议",status:"待确认" as const,lifecycle:"active" as const},
   {key:"paused",name:"加拿大站流量与点击趋势分析",goal:"核对加拿大站可见经营来源，恢复后继续复核",status:"进行中" as const,lifecycle:"paused" as const},
   {key:"stopped",name:"英国站商品库存异常排查",goal:"先核对具体SKU库存异常，恢复执行后才允许处理",status:"进行中" as const,lifecycle:"stopped" as const},
   {key:"finished",name:"加拿大站绑定身份资料核验",goal:"仅完成可追溯的店铺绑定身份字段核对",status:"已完成" as const,lifecycle:"active" as const},
   {key:"archived",name:"英国站绑定身份资料归档",goal:"归档可追溯的英国站绑定记录，不制造历史采购或市场调研数据",status:"已归档" as const,lifecycle:"active" as const}
  ];
  // Eight scoped projects cover evaluation, review, active, paused, stopped,
  // completed, archived and source-backed errors or re-evaluation cases.
  const projects:PreviewProject[]=projectDefs.map((definition,index):PreviewProject=>{
   const related=rows.filter(task=>task.projectId===pid(definition.key)&&task.state!=="scheduled");
   const completed=related.filter(task=>task.state==="completed").length;
   const store=target[definition.key as keyof typeof target];
   const allSourceVerified=related.length>0&&related.every(task=>task.state==="completed"&&task.executionSteps?.every(step=>step.state==="completed"&&Boolean(step.result||step.logs?.length)));
    const isFinal=(definition.key==="finished"||definition.key==="archived")&&allSourceVerified;
   const finalReport=isFinal?reports.find(r=>r.projectId===pid(definition.key)):undefined;
   const acceptance:ProjectFinalAcceptance|undefined=isFinal?{
    confirmedAt:now,confirmedBy:"系统读取业务来源（内部演示，非人工审批）",
    conclusion:"所有步骤均有当前演示店铺绑定记录支持；仅证明内部身份资料核验完成，不代表真实平台审核、商品发布或人工签字。",
    taskFingerprint:taskFingerprint(related),reportIds:finalReport?[finalReport.id]:[]
   }:undefined;
   const links=[...linkMap[definition.key],...(finalReport?[R(definition.key==="finished"?"finished":"research",finalReport.title)]:[])];
   return {
    id:pid(definition.key),name:definition.name,goal:definition.goal,
    scope:store?store.name+" · "+store.region:"尚未匹配到可用演示店铺",
    category:definition.key==="pod"?"POD 商品":definition.key==="growth"||definition.key==="paused"?"店铺经营":definition.key==="archived"?"商品调研":definition.key==="errors"?"订单履约":"商品管理",
    milestone:"任务 "+Math.min(completed+1,related.length)+"/"+related.length,
    progress:related.length?Math.round(completed/related.length*100):0,
    status:(definition.key==="finished"||definition.key==="archived")&&!isFinal?"待确认":definition.status,lifecycle:definition.lifecycle,
    evaluationRequired:definition.key==="evaluating"||(definition.key==="errors"&&related.some(task=>task.evaluationRequired)),
    updated:now-index*3600000,visited:now-index*3600000,
    startedAt:definition.key==="evaluating"?undefined:now-86400000*(index+1),
    started:definition.key!=="evaluating",archivedAt:definition.key==="archived"&&isFinal?now:undefined,
    previousStatus:definition.key==="archived"&&isFinal?"已完成":undefined,
    links,resources:links.map(link=>link.label),reports:finalReport?[finalReport.id]:[],
    finalAcceptance:acceptance,
    stages:related.map(task=>({title:task.name,detail:task.description,
     resourceIds:task.resourceIds,state:task.state==="completed"?"已完成":task.state==="running"?"进行中":task.state==="errors"?"异常":"待确认"}))
   };
  });

  // Strict referential checks prevent broken resource names and foreign store IDs.
  const ids=new Set([...knowledge.map(k=>k.id),...skills.map(sk=>sk.id),...reports.map(r=>r.id),...(batch?[batch.id]:[])]);
  for(const row of rows){
   if(row.projectId&&!projects.some(p=>p.id===row.projectId))throw new Error("找不到演示任务归属项目："+row.id);
   if(row.resourceIds?.some(id=>!ids.has(id)))throw new Error("演示任务资源缺失："+row.id);
  }
  for(const project of projects){
   if(project.links?.some(link=>link.kind!=="store"&&!ids.has(link.id)))throw new Error("演示项目资源缺失："+project.id);
   const store=project.links?.find(link=>link.kind==="store");
   if(store&&!stores.some(s=>s.id===store.id))throw new Error("演示店铺不属于当前账号："+store.id);
  }
  // Fresh, clearly marked showcase conversations test recent/saved navigation.
  // The active composer is intentionally blank, with no inherited store or project.
  try{const previous=JSON.parse(localStorage.getItem(chatHistoryKey(org,member))||"[]");localStorage.setItem(chatHistoryKey(org,member),JSON.stringify([...(Array.isArray(previous)?previous:[]),
   {id:"suite-review-chat-pod",title:"POD 服装审核流程（演示）",description:"从需求规划到印花、SKU 与商品图核验的演示会话。",time:"模拟记录",favorite:false,
    snapshot:{id:"suite-review-chat-pod",chatActive:true,stores:[],resources:[],messages:[
     {id:1,role:"user",text:"规划 POD 服装印花审核、SKU 关联和产品图检查"},
     {id:2,role:"assistant",text:"演示规划：先核对批次，再审核印花、SKU 关联与产品图；状态以原业务记录为准。"}
    ]}},
   {id:"suite-review-chat-research",title:"商品市场调研与报告（收藏演示）",description:"展示可复用的报告、技能和知识库引用；不代表真实市场研究。",time:"模拟记录",favorite:true,
    snapshot:{id:"suite-review-chat-research",chatActive:true,stores:[],resources:[],messages:[
     {id:3,role:"user",text:"整理候选商品的货源、MOQ、价格和配送条件，并生成报告"},
     {id:4,role:"assistant",text:"演示调研：使用现有货盘的可核验字段，生成带来源说明的报告草稿。"}
    ]}}
  ]))}catch{/* Chat history may be disabled, but other mock records still initialize. */}
  
   const keptArray=(key:string):unknown[]=>{try{const x:unknown=JSON.parse(sessionStorage.getItem(key)||"[]");return Array.isArray(x)?x:[]}catch{return []}};
   const savedKnowledge=(()=>{try{return JSON.parse(sessionStorage.getItem("shuomi-showcase-knowledge-groups-clean-v1:"+org+":"+member)||"{}")}catch{return {}}})();
   const savedReports=(()=>{try{return JSON.parse(sessionStorage.getItem("shuomi-reports-clean-v1:"+scope)||"{}")}catch{return {}}})();
   sessionStorage.setItem("shuomi-preview-projects-clean-v1:"+scope,JSON.stringify([...keptArray("shuomi-preview-projects-clean-v1:"+scope),...projects]));
   sessionStorage.setItem("shuomi-task-center-clean-v1:"+org+":"+member,JSON.stringify([...keptArray("shuomi-task-center-clean-v1:"+org+":"+member),...rows]));
   sessionStorage.removeItem("shuomi-task-center-clean-v1");
   sessionStorage.setItem("shuomi-showcase-knowledge-groups-clean-v1:"+org+":"+member,JSON.stringify({groups:savedKnowledge.groups??[],items:[...(Array.isArray(savedKnowledge.items)?savedKnowledge.items:[]),...knowledge]}));
   sessionStorage.setItem("shuomi-preview-personal-skills-clean-v1",JSON.stringify([...keptArray("shuomi-preview-personal-skills-clean-v1"),...skills]));
   sessionStorage.setItem("shuomi-reports-clean-v1:"+scope,JSON.stringify({groups:savedReports.groups??[],reports:[...(Array.isArray(savedReports.reports)?savedReports.reports:[]),...reports]}));
   // Stop all older automatic fixture paths from repopulating the five modules.
  sessionStorage.setItem("shuomi-project-multi-state-fixtures-v1:"+org+":"+member,"done");
  sessionStorage.setItem("shuomi-project-final-acceptance-fixtures-v3:"+org+":"+member,"done");
  sessionStorage.setItem(marker,"done");
  window.dispatchEvent(new CustomEvent("shuomi-project-tasks-changed",{detail:{organizationId:org,memberId:member}}));
  window.dispatchEvent(new CustomEvent("shuomi-reports-changed"));
  window.dispatchEvent(new CustomEvent("shuomi-skills-changed",{detail:{organizationId:org,memberId:member}}));
  return true;
 }catch(error){sessionStorage.removeItem(marker);throw error}
}
