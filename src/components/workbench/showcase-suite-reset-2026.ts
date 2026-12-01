"use client";
import {readDemoStoreBindings,demoStoreServiceActive} from "./store-binding-demo";
import {readDemoCollectionBatches} from "./showcase-collection-batches";
import type {PreviewProject,ProjectResourceLink} from "./showcase-project-data";
import type {ShowcaseTask} from "./showcase-task-center";
import type {KnowledgeItem} from "./showcase-knowledge-groups";
import type {PersonalPreviewSkill} from "./showcase-skill-library";
import type {PreviewReport} from "./showcase-report-center";

export const REBUILT_SUITE_PREFIX="shuomi:five-module-system-review-v3:";
export const rebuiltSuiteKey=(org:string,member:string)=>REBUILT_SUITE_PREFIX+org+":"+member;
const ORG="SM-ENT-000001",MEMBER="admin";
const projectId=(code:string)=>"suite26-project-"+code;
const taskId=(code:string)=>"suite26-task-"+code;
const knowledgeId=(code:string)=>"suite26-knowledge-"+code;
const skillId=(code:string)=>"suite26-skill-"+code;
const reportId=(code:string)=>"suite26-report-"+code;
function storeLink(store:ReturnType<typeof readDemoStoreBindings>[number]|undefined):ProjectResourceLink[]{
 return store?[{kind:"store",id:store.id,label:store.name+" · "+store.region,status:"演示可引用",
 path:"/workbench/stores?storeId="+encodeURIComponent(store.id),
 note:"店铺中心已有绑定记录；若为模拟平台ID，不能代表真实平台授权"}]:[];
}
const knowledgeLink=(id:string,name:string):ProjectResourceLink=>({kind:"knowledge",id:knowledgeId(id),label:name,status:"演示可引用",path:"/workbench/ai/knowledge/mine"});
const skillLink=(id:string,name:string):ProjectResourceLink=>({kind:"skill",id:skillId(id),label:name,status:"演示可引用",path:"/workbench/agents/skills/mine"});
const reportLink=(id:string,name:string):ProjectResourceLink=>({kind:"report",id:reportId(id),label:name,status:"演示可引用",path:"/workbench/ai/reports/all",note:"历史参考资料或最终演示报告；不代表真实平台数据"});
function fingerprint(tasks:ShowcaseTask[]):string{
 return tasks.filter(t=>t.state!=="scheduled"&&t.sourceKind!=="goal"&&t.sourceKind!=="analysis")
  .map(t=>[t.id,t.sourceKind??"",t.sourceId??"",t.state,t.sourceKind?(t.result??t.description??""):""].join(":")).sort().join("|");
}
/**
 * This is an explicitly requested one-time reset of ONLY the 5 local demo domains.
 * No store, product, collection, print, order, account or billing record is changed.
 * The marker persists for this browser session; later edits to the new demo remain untouched.
 */
export function ensureRebuiltDemoSuite(org:string,member:string):boolean{
 if(org!==ORG||member!==MEMBER||typeof window==="undefined")return false;
 const marker=rebuiltSuiteKey(org,member);
 if(["done","building"].includes(sessionStorage.getItem(marker)||""))return false;
 // Set before any dependency reads, so re-entrant UI reads cannot run the reset twice.
 sessionStorage.setItem(marker,"building");
 try{
  const storeRows=readDemoStoreBindings(org).filter(store=>store.ownerMemberId===member&&
   store.platform==="SHEIN"&&!store.archived&&!!store.platformStoreId&&
   !store.connectionIssue&&demoStoreServiceActive(store)).sort((a,b)=>a.id.localeCompare(b.id));
  const us=storeRows.find(s=>s.region==="美国站");
  const ca=storeRows.find(s=>s.region==="加拿大站");
  const uk=storeRows.find(s=>s.region==="英国站");
  const batch=readDemoCollectionBatches(org,member).find(b=>b.id==="SIM-SDS-POD-TWO-20261126");
  const now=Date.now();
  const knowledgeText=(scope:string,content:string,source:string,version:string)=>[
   ["适用范围",scope],["知识正文",content],["来源与核验",source],["版本与更新",version]
  ].map(([heading,body])=>"【"+heading+"】\n"+body).join("\n\n");
  const knowledge:KnowledgeItem[]=[
   {id:knowledgeId("pod"),name:"POD 商品图与印花审核规范（演示）",origin:"我的",group:"",updated:now,
    description:knowledgeText("当前组织POD服装演示批次中已经存在的印花、商品图片与SKU。",
     "审核顺序：先审核印花 → 再确认素材与商品SKU的关联 → 再按颜色和尺码核对产品图 → 最后进入刊登适配。印花审核通过不等于产品图通过；同一商品部分SKU可待补全。缺少图片、授权或商品属性时退回原模块处理。",
     "来源是POD素材管理工具及演示商品批次记录，不是SHEIN官方规则。图片与审核状态以实际演示数据为准；未核验真实平台条件。",
     "演示版本V1；2026-12-01更新。目标平台规范变化时需重新核对。")},
   {id:knowledgeId("growth"),name:"SHEIN 经营指标与预警核对规范（演示）",origin:"我的",group:"",updated:now,
    description:knowledgeText("当前组织已绑定的SHEIN演示店铺，按站点、时间范围和币种分别核算。",
     "曝光、点击、GMV和订单必须记录数据来源、站点、时间段与统计口径。CTR=点击量/曝光量；未取得采购、物流、佣金、退款等完整明细不得计算利润。异常只生成待核验事项，修改价格和库存须经人工确认。",
     "以演示驾驶舱和店铺绑定记录为参考；不代表已获取SHEIN真实经营接口数据。",
     "演示版本V1；2026-12-01更新。规则以真实平台后续公布内容为准。")},
   {id:knowledgeId("listing"),name:"价格库存与平台刊登适配规范（演示）",origin:"我的",group:"",updated:now,
    description:knowledgeText("SHEIN演示店铺商品、特定商品ID和颜色尺码SKU，适用于待补全及待审核流程。",
     "修改价格前核对站点币种、来源成本与定价规则；库存只允许非负整数。提交检测发现必填图片、变体、资质或规格缺失则转待补全。通过内部核验后才进入待审核；没有平台回执不能标记为已上架。",
     "基于当前硕米商品适配与店铺商品模拟流程，不等于官方审核政策或真实库存。",
     "演示版本V1；2026-12-01更新。平台字段变更时重新检查。")},
   {id:knowledgeId("research"),name:"候选SKU选品与市场证据规范（演示）",origin:"我的",group:"",updated:now,
    description:knowledgeText("英国站和美国站的候选商品供货条件演示对比。",
     "对照产品ID、SKU、MOQ、报价、币种、发货地与配送国家，分别标记已核实来源和待核实假设。不能用本地货盘样例代替真实市场销量、竞争格局或利润分析。",
     "仅引用硕米演示货盘与已有采集批次；尚未接入真实市场研究数据源。",
     "演示版本V1；2026-12-01更新。数据源过期后必须重新验证。")}
  ];
  const skillDefinition=(goal:string,input:string,steps:string,output:string,validation:string,limits:string)=>[
   ["技能目标",goal],["输入参数与资源",input],["执行步骤",steps],["输出结构",output],
   ["验收规则",validation],["执行边界与异常",limits]
  ].map(([heading,body])=>"【"+heading+"】\n"+body).join("\n\n");
  const skills:PersonalPreviewSkill[]=[
   {id:skillId("pod"),name:"POD 印花与SKU关联审核技能（演示）",demo:true,projectIds:[projectId("pod")],
    description:skillDefinition("核对POD印花及其商品SKU绑定，输出待人工审核的明细。",
      "当前组织POD演示批次ID、产品ID、颜色尺码SKU、印花ID及原业务模块审核记录。",
      "1. 检查批次与素材是否存在。\n2. 比对印花审核状态和SKU关联。\n3. 逐SKU列出图片缺失、颜色不一致、待确认事项。\n4. 将需审核的记录指向POD素材管理工具。",
      "按产品和SKU的核对清单、缺失项、原模块操作入口。",
      "每条结果必须关联实际可读的批次、SKU或素材ID；未审核素材绝不可显示为审核通过。",
      "仅演示检查定义，图片生成、商品审核和上架以原业务模块状态为准；不自动通过。")},
   {id:skillId("growth"),name:"SHEIN 店铺经营异常诊断技能（演示）",demo:true,projectIds:[projectId("growth"),projectId("execution")],
    description:skillDefinition("核对已有店铺指标的口径并提出可验证的经营建议。",
      "已绑定店铺ID、站点、日期范围、可核验曝光点击订单数据、费用与退款明细。",
      "1. 检查店铺所属组织及授权状态。\n2. 核实站点、币种、时间范围。\n3. 对齐曝光、点击、订单来源。\n4. 缺失成本则标记净利润不可计算。\n5. 将异常项移交对应经营预警与任务。",
      "指标核对表、缺失字段清单、待确认经营建议。",
      "指标与来源可追溯；仅在必要费用完整时核算利润，不能从演示数值推断改善效果。",
      "不调用真实SHEIN接口，不替代运营人员确认商品调整。")},
   {id:skillId("listing"),name:"商品刊登价格库存复核技能（演示）",demo:true,projectIds:[projectId("listing"),projectId("finished")],
    description:skillDefinition("识别商品刊登前价格、库存、图片和站点必填字段的问题。",
      "目标店铺ID、商品ID、具体SKU、币种、售价、库存、图片和刊登状态。",
      "1. 核对店铺及SKU。\n2. 检查库存为非负整数。\n3. 校验价格币种与图片变体映射。\n4. 输出待补全、待审核和异常事项并跳转原模块。",
      "逐SKU异常清单、补全字段说明、人工复核记录。",
      "仅符合站点必填字段的商品进入待审核；平台无回执不得认为已经上架。",
      "当前是模拟数据检查，不执行真实价格库存修改或平台刊登。")},
   {id:skillId("research"),name:"候选商品对比与调研报告整理技能（演示）",demo:true,projectIds:[projectId("archived")],
    description:skillDefinition("比较已有候选商品可证实的供货条件并整理调研报告。",
      "货盘SKU、报价币种、MOQ、发货地、配送范围、来源日期和可用证据。",
      "1. 读取当前组织候选SKU。\n2. 对齐币种、物流及MOQ口径。\n3. 区分可证实字段与待核验假设。\n4. 形成比较表及研究限制。",
      "候选商品对照表、来源清单、风险与待补证据、阶段报告。",
      "所有市场需求与销量判断需外部有效数据；不得直接从货盘样本推算。",
      "只整理示例，不进行真实市场数据采集或收益预测。")}
  ];
  const reportText=(scope:string,source:string,analysis:string,conclusion:string,limits:string)=>[
   ["研究范围与口径",scope],["数据来源与核验",source],["分析结果与证据",analysis],
   ["结论与建议",conclusion],["局限与待确认",limits]
  ].map(([heading,body])=>"【"+heading+"】\n"+body).join("\n\n");
  const reports:PreviewReport[]=[
   {id:reportId("pod"),title:"POD 商品图与印花审核参考资料（历史演示）",projectReportRole:"reference",type:"其他报告",createdAt:now-1200000,group:"",favorite:false,source:"demo",
    summary:reportText("POD服装演示批次的印花、颜色尺码SKU及产品图片检查。",
     "来源：POD素材管理工具和当前账号批次记录。未取得真实图像生成或平台审核回执。",
     "已配置从印花审核、SKU映射到商品图逐变体复核的演示任务。当前通过数应由POD原模块实时记录读取，本报告不虚构通过数量。",
     "继续在原模块处理印花审核及缺失SKU图片；所有商品图复核完成前不可宣称刊登成功。",
     "报告为过程演示，数据与图片状态会变化；正式审核以POD工具原记录为准。")},
   {id:reportId("growth"),title:"SHEIN 美国站历史经营分析参考报告（演示）",projectReportRole:"reference",type:"经营报告",createdAt:now-3600000,group:"",favorite:false,source:"demo",
    summary:reportText("针对已选择的美国站演示店铺检查曝光、点击、订单及GMV的数据口径。",
     "店铺中心演示绑定与驾驶舱展示信息；未获得平台真实经营报表及完整费用明细。",
     "已形成数据权限、统计日期、SKU维度及费用字段检查清单。当前没有可验证的利润与增长结果。",
     "优先确认店铺授权和数据来源；取得可核验数据后再进行商品诊断和经营建议。",
     "无法根据演示数据计算真实净利润或判断平台经营改善效果。")},
   {id:reportId("listing"),title:"英国站刊登异常核对参考资料（历史演示）",projectReportRole:"reference",type:"其他报告",createdAt:now-5400000,group:"",favorite:false,source:"demo",
    summary:reportText("英国站演示店铺商品SKU的库存、价格与字段补全。",
     "来源：当前模拟任务所载异常和刊登流程规则，未验证SHEIN实际审核记录。",
     "演示包含库存字段待核对和图片属性待补全两类问题；具体商品状态应在店铺商品或刊登管理原模块验证。",
     "先修正业务模块原始字段，再重新提交检测和人工审核，不在报告页直接变更库存。",
     "本报告为异常处理脚本与状态示例，非真实平台退回或库存异常证明。")},
   {id:reportId("finished"),projectReportRole:"final",title:"加拿大站商品资料最终验收报告（模拟）",projectId:projectId("finished"),type:"经营报告",createdAt:now-7200000,group:"",favorite:false,source:"demo",
    summary:reportText("加拿大站演示商品的标题、属性、变体SKU和图片资料质量复核。",
     "内部演示字段清单及模拟人工确认结果，未读取真实平台商品数据。",
     "两项内部任务均标注模拟完成：基础资料检查和阶段验收；只代表演示资料处理。",
     "保留可回查的任务记录，作为已完成项目与报告引用的演示示例。",
     "不意味着平台已上架、真实审核通过或产生订单。")},
   {id:reportId("research"),projectReportRole:"final",title:"英国站候选商品最终归档报告（模拟）",projectId:projectId("archived"),type:"调研报告",createdAt:now-86400000,group:"",favorite:false,source:"demo",
    summary:reportText("当前演示货盘的候选SKU供货条件、MOQ和配送范围比较。",
     "内部演示货盘与历史记录；不存在真实英国站销量、价格走势或市场份额数据。",
     "仅建立候选商品字段对照与证据缺失清单，未得到足够市场需求数据。",
     "历史模拟分析已归档；实际选品须重新核实市场来源、供货价和配送承诺。",
     "历史演示结果不能作为当前市场事实、投资或备货依据。")}
  ];
  const tasks:ShowcaseTask[]=[
   {id:taskId("pod-source"),name:"核对 POD 演示批次与颜色尺码",projectId:projectId("pod"),description:"已经定位现有演示批次；只完成资料核对，不代表商品图生成或审核通过。",scope:batch?.name??"POD 服装批次待确认",state:batch?"completed":"pending",progress:batch?100:0,time:"演示资料核对",result:batch?"已核对批次ID："+batch.id:undefined,resourceIds:[knowledgeId("pod"),skillId("pod")]},
   {id:"demo-task-pod-approval",name:"POD 印花审核（3张）",projectId:projectId("pod"),description:"逐张审核状态从POD管理工具原始记录读取。",scope:batch?.name??"POD审核",state:"pending",time:"来源：POD审核记录",businessPath:"/workbench/tools/mine?tool=pod&tab=review",businessLabel:"POD素材管理 · 印花审核",resourceIds:[knowledgeId("pod"),skillId("pod")]},
   {id:taskId("pod-product"),name:"POD 商品图逐SKU审核与刊登准备",projectId:projectId("pod"),description:"等待印花审核与SKU绑定确认后，逐SKU复核产品图；不存在平台回执时不得标记完成。",scope:"POD图片/商品刊登",state:"pending",progress:0,time:"等待前置审核",businessPath:"/workbench/tools/mine?tool=pod&tab=review",businessLabel:"POD管理工具",resourceIds:[skillId("pod"),reportId("pod")]},
   {id:taskId("growth-authorize"),name:"确认美国站店铺经营数据权限",projectId:projectId("growth"),description:"核对店铺绑定服务和数据口径；模拟店铺不代表真实平台已授权。",scope:us?.name??"美国站店铺待选择",state:"pending",time:"待确认",businessPath:"/workbench/stores"+(us?"?storeId="+encodeURIComponent(us.id):""),businessLabel:"店铺中心",resourceIds:[knowledgeId("growth")]},
   {id:taskId("growth-diagnose"),name:"经营异常分析与改进建议",projectId:projectId("growth"),description:"等待店铺数据权限核对后才能开展分析；不能生成无依据的利润结论。",scope:"美国站经营分析",state:"pending",progress:0,time:"等待数据确认",businessPath:"/workbench/cockpit",businessLabel:"运营驾驶舱",resourceIds:[skillId("growth"),reportId("growth")]},
   {id:taskId("listing-error"),name:"英国站商品价格库存异常核对",projectId:projectId("listing"),description:"模拟问题：库存字段与目标SKU待确认；须在店铺商品原模块核对，不能手动覆盖来源状态。",scope:uk?.name??"英国站店铺待选择",state:"errors",progress:20,time:"模拟异常待处理",businessPath:"/workbench/store-products",businessLabel:"店铺商品",resourceIds:[knowledgeId("listing"),skillId("listing")]},
   {id:taskId("listing-revision"),name:"商品字段与刊登规则退回补全",projectId:projectId("listing"),description:"模拟退回：补齐图片和站点字段后重新检查，不代表实际平台已退回。",scope:"商品适配审核",state:"revision",progress:25,time:"模拟待修改",businessPath:"/workbench/listing/missing",businessLabel:"刊登管理",resourceIds:[skillId("listing"),reportId("listing")]},
   {id:taskId("finished-content"),name:"加拿大站商品信息字段核对",projectId:projectId("finished"),description:"仅完成内部演示资料检查，不代表店铺实际修改或上架。",scope:ca?.name??"加拿大站资料检查",state:"completed",progress:100,time:"模拟已完成",result:"标题、属性和SKU描述的模拟检查记录已保存。",resourceIds:[skillId("listing")]},
   {id:taskId("finished-review"),name:"内部商品资料最终验收确认",projectId:projectId("finished"),description:"人工审核的是演示资料，不是外部平台状态。",scope:"加拿大站阶段成果",state:"completed",progress:100,time:"模拟已完成",result:"内部演示资料最终验收完成，最终报告作为独立成果保存。",resourceIds:[knowledgeId("listing"),skillId("listing")]},
   {id:taskId("archive-compare"),name:"英国站候选商品信息比对",projectId:projectId("archived"),description:"历史演示调研，未调取真实英国站销量。",scope:"英国站选品研究",state:"completed",progress:100,time:"历史演示结果",result:"供货条件对比清单已保存。",resourceIds:[skillId("research")]},
   {id:taskId("archive-report"),name:"候选商品调研报告归档",projectId:projectId("archived"),description:"模拟报告已保存归档，不包含真实平台市场预测。",scope:"英国站历史调研",state:"completed",progress:100,time:"已归档",result:"最终报告已归档。",resourceIds:[reportId("research")]}
  ];
  tasks.push(
   {id:taskId("execution-check"),name:"美国站曝光与点击指标核对",projectId:projectId("execution"),description:"仅对演示指标口径进行持续核对，尚未接入真实SHEIN数据接口，不代表经营诊断已完成。",scope:us?.name??"美国站经营数据待核验",state:"running",progress:45,time:"模拟执行中",resourceIds:[knowledgeId("growth"),skillId("growth"),reportId("growth")]},
   {id:taskId("execution-advice"),name:"形成商品流量改进建议并确认",projectId:projectId("execution"),description:"需等待第一任务的可核验分析结果；人工确认前不修改商品、价格或库存。",scope:us?.name??"美国站经营改善",state:"pending",progress:0,time:"前置任务未完成",resourceIds:[knowledgeId("growth"),skillId("growth")]}
  );
  // Tasks retain direct tenant-scoped store ID bindings, not only a display name.
  const storeForProject:Record<string,string|undefined>={
   [projectId("pod")]:us?.id,[projectId("growth")]:us?.id,
   [projectId("listing")]:uk?.id,[projectId("finished")]:ca?.id,
   [projectId("archived")]:uk?.id,[projectId("execution")]:us?.id
  };
  for(const task of tasks){
   const bound=task.projectId?storeForProject[task.projectId]:undefined;
   if(bound)task.storeIds=[bound];
   if(batch&&task.projectId===projectId("pod"))task.resourceIds=[...new Set([...(task.resourceIds??[]),batch.id])];
   task.sequence=tasks.filter(other=>other.projectId===task.projectId).indexOf(task)+1;
  }
  const links=(store:ReturnType<typeof readDemoStoreBindings>[number]|undefined,extra:ProjectResourceLink[])=>[...storeLink(store),...extra];
  const batchLink:ProjectResourceLink[]=batch?[{kind:"batch",id:batch.id,label:batch.name,status:"演示可引用",path:"/workbench/data/mine",note:"我的数据中已有的POD演示批次"}]:[];
  const projects:PreviewProject[]=([
   {id:projectId("pod"),name:"POD 服装新品开发与图片审核",goal:"沿现有POD服装批次完成印花审核、SKU匹配和产品图复核",scope:us?.name??"美国站目标店铺待选择",category:"商品开发",milestone:"逐SKU商品图复核",progress:35,status:"进行中",updated:now,visited:now,reports:[],links:links(us,[...batchLink,knowledgeLink("pod",knowledge[0].name),skillLink("pod",skills[0].name),reportLink("pod",reports[0].title)]),resources:[],started:true},
   {id:projectId("growth"),name:"SHEIN 美国站经营诊断与改善",goal:"验证店铺数据来源、诊断经营异常并核对改善方案",scope:us?.name??"美国站目标店铺待选择",category:"店铺经营",milestone:"经营数据权限确认",progress:0,status:"待确认",updated:now-1800000,visited:now-1800000,reports:[],links:links(us,[knowledgeLink("growth",knowledge[1].name),skillLink("growth",skills[1].name),reportLink("growth",reports[1].title)]),resources:[],started:true},
   {id:projectId("listing"),name:"英国站商品刊登异常恢复",goal:"复核店铺商品价格、库存及需要补齐的平台字段",scope:uk?.name??"英国站目标店铺待选择",category:"商品优化",milestone:"修复异常与退回重做",progress:20,status:"待确认",updated:now-3600000,visited:now-3600000,reports:[],links:links(uk,[knowledgeLink("listing",knowledge[2].name),skillLink("listing",skills[2].name),reportLink("listing",reports[2].title)]),resources:[],started:true},
   {id:projectId("execution"),name:"SHEIN 美国站商品流量诊断执行",goal:"核对当前店铺可用的曝光与点击数据口径，生成待人工确认的优化建议",scope:us?.name??"美国站目标店铺待选择",category:"店铺经营",milestone:"流量数据口径检查中",progress:45,status:"进行中",updated:now-2700000,visited:now-2700000,reports:[],links:links(us,[knowledgeLink("growth",knowledge[1].name),skillLink("growth",skills[1].name),reportLink("growth",reports[1].title)]),resources:[],started:true},
    {id:projectId("finished"),name:"加拿大站商品内容最终验收",goal:"模拟完成商品资料与SKU字段校对并通过内部最终验收",scope:ca?.name??"加拿大站目标店铺待选择",category:"商品优化",milestone:"最终验收完成",progress:100,status:"已完成",updated:now-7200000,visited:now-7200000,reports:[],links:links(ca,[knowledgeLink("listing",knowledge[2].name),skillLink("listing",skills[2].name),reportLink("finished",reports[3].title)]),resources:[],started:true,
    finalAcceptance:{confirmedAt:now-7200000,confirmedBy:"admin（模拟）",conclusion:"已完成人工演示资料核对和最终验收，不代表商品已在真实平台发布。",taskFingerprint:fingerprint(tasks.filter(t=>t.projectId===projectId("finished"))),reportIds:[reportId("finished")]}},
   {id:projectId("archived"),name:"英国站候选商品调研归档",goal:"整理候选产品的可证实供货信息，保存最终研究报告",scope:uk?.name??"英国站候选商品",category:"新品调研",milestone:"已归档",progress:100,status:"已归档",archivedAt:now-86400000,previousStatus:"已完成",updated:now-86400000,visited:now-86400000,reports:[],links:links(uk,[knowledgeLink("research",knowledge[3].name),skillLink("research",skills[3].name),reportLink("research",reports[4].title)]),resources:[],started:true}
   ] as PreviewProject[]).map(p=>({...p,
    resources:(p.links??[]).map(link=>link.label),
    stages:tasks.filter(task=>task.projectId===p.id).sort((a,b)=>(a.sequence||0)-(b.sequence||0)).map(task=>({
      title:task.name,
      detail:task.description,
      resourceIds:task.resourceIds,
      state:(task.state==="completed"?"已完成":task.state==="running"?"进行中":task.state==="errors"||task.state==="revision"?"异常":"待确认") as "已完成"|"进行中"|"异常"|"待确认"
    }))
   }));
  // Refuse to replace the suite if a linked resource is missing or belongs to another scenario.
  const ids=new Set([...knowledge.map(x=>x.id),...skills.map(x=>x.id),...reports.map(x=>x.id)]);
  for(const project of projects){
   if(!tasks.some(task=>task.projectId===project.id))throw Error("项目没有关联任务："+project.id);
   const store=project.links?.find(link=>link.kind==="store");
   if(store&&store.id!==storeForProject[project.id])throw Error("项目店铺关联不一致："+project.id);
   for(const link of project.links??[]){
    if(["knowledge","skill","report"].includes(link.kind)&&!ids.has(link.id))throw Error("缺失项目资源："+link.id);
   }
  }
  for(const task of tasks){
   if(!projects.some(project=>project.id===task.projectId))throw Error("找不到任务对应项目："+task.id);
   const ownerProject=projects.find(project=>project.id===task.projectId);
   if(task.resourceIds?.some(id=>!ids.has(id)&&!(batch?.id===id&&ownerProject?.links?.some(link=>link.kind==="batch"&&link.id===id))))throw Error("任务资源不存在："+task.id);
   if(task.storeIds?.length&&task.storeIds[0]!==storeForProject[task.projectId||""])throw Error("任务店铺关联不一致："+task.id);
  }
  // Only replace the five demo domains in this account. Nothing else is cleared.
  const scope=encodeURIComponent(org)+":"+encodeURIComponent(member);
  sessionStorage.setItem("shuomi-preview-projects-clean-v1:"+scope,JSON.stringify(projects));
  sessionStorage.setItem("shuomi-task-center-clean-v1:"+org+":"+member,JSON.stringify(tasks));
  sessionStorage.removeItem("shuomi-task-center-clean-v1"); // remove legacy unscoped task fallback
  sessionStorage.setItem("shuomi-showcase-knowledge-groups-clean-v1:"+org+":"+member,JSON.stringify({groups:[],items:knowledge}));
  sessionStorage.setItem("shuomi-preview-personal-skills-clean-v1",JSON.stringify(skills));
  sessionStorage.setItem("shuomi-preview-enabled-skills-clean-v1",JSON.stringify([]));
  sessionStorage.setItem("shuomi-preview-skill-groups-clean-v1:"+scope,JSON.stringify({groups:[],assignments:{}}));
  sessionStorage.setItem("shuomi-reports-clean-v1:"+scope,JSON.stringify({groups:[],reports}));
  sessionStorage.setItem("shuomi-preview-project-groups-clean-v1",JSON.stringify([]));
  sessionStorage.setItem(marker,"done");
  return true;
 }catch(e){sessionStorage.removeItem(marker);throw e}
}
