"use client";
import {readDemoStoreBindings,demoStoreServiceActive} from "./store-binding-demo";
import {readDemoCollectionBatches} from "./showcase-collection-batches";
import type {PreviewProject,ProjectResourceLink} from "./showcase-project-data";
import type {ShowcaseTask} from "./showcase-task-center";
import type {KnowledgeItem} from "./showcase-knowledge-groups";
import type {PersonalPreviewSkill} from "./showcase-skill-library";
import type {PreviewReport} from "./showcase-report-center";

export const REBUILT_SUITE_PREFIX="shuomi:five-module-rebuild-v2:";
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
const reportLink=(id:string,name:string):ProjectResourceLink=>({kind:"report",id:reportId(id),label:name,status:"演示可引用",path:"/workbench/ai/reports/all",note:"阶段报告为演示材料，不代表真实平台数据"});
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
  const knowledge:KnowledgeItem[]=[
   {id:knowledgeId("pod"),name:"POD 商品图与印花审核规范（重建演示）",origin:"我的",group:"",updated:now,description:"【适用范围】POD服装演示批次的印花、SKU和商品图片。\n【审核规则】印花审核、SKU关联与商品图逐变体审核独立进行，不得把印花通过当作刊登通过。\n【来源】由POD素材管理工具与现有商品批次决定，不伪造生成结果。"},
   {id:knowledgeId("growth"),name:"SHEIN 店铺经营数据核对与预警规范（重建演示）",origin:"我的",group:"",updated:now,description:"【适用范围】已关联的SHEIN店铺。\n【口径】曝光、点击、订单和GMV要带站点、币种与时间范围；缺少采购成本、物流费用与佣金不得推算净利润。\n【异常】授权、订单或经营指标异常必须有对应来源记录和确认步骤。"},
   {id:knowledgeId("listing"),name:"商品价格库存与刊登审核规范（重建演示）",origin:"我的",group:"",updated:now,description:"【操作规则】修改售价与库存必须定位具体店铺、商品ID和SKU；保持币种一致，库存为非负整数。\n【校验】商品待补全、待审核、平台提交与上架状态不可混用；平台接口未接入时只做模拟操作。"},
   {id:knowledgeId("research"),name:"新品选品与证据来源规范（重建演示）",origin:"我的",group:"",updated:now,description:"【研究目标】按候选SKU、供货条件、站点和数据来源进行比较。\n【成果】保留可核实事实和待核实假设；不能从演示货盘推断真实市场销量。"}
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
   {id:skillId("growth"),name:"SHEIN 店铺经营异常诊断技能（演示）",demo:true,projectIds:[projectId("growth")],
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
  const reports:PreviewReport[]=[
   {id:reportId("growth"),title:"美国站经营数据准备与预警清单（演示）",projectId:projectId("growth"),type:"经营报告",createdAt:now-3600000,group:"",favorite:false,source:"demo",summary:"一、关联店铺：以店铺中心现有店铺ID为准。\n二、数据准备：检查授权、曝光、点击及订单口径。\n三、待确认：缺少真实平台成本与利润明细，不能确认利润改善。\n四、下一步：核对异常、形成改善建议并进行阶段复盘。"},
   {id:reportId("finished"),title:"加拿大站商品资料核对阶段验收（模拟）",projectId:projectId("finished"),type:"其他报告",createdAt:now-7200000,group:"",favorite:false,source:"demo",summary:"一、目标：完成模拟商品资料与SKU属性检查。\n二、结果：已完成演示字段检查及人工复核记录。\n三、边界：仅为内部内容质量验收，不代表真实上架或外部平台修改。"},
   {id:reportId("research"),title:"英国站候选商品阶段对比报告（模拟归档）",projectId:projectId("archived"),type:"调研报告",createdAt:now-86400000,group:"",favorite:false,source:"demo",summary:"一、研究范围：已有货盘和SKU供货条件。\n二、方法：比较颜色尺码、MOQ、发货地及待核实成本。\n三、结论：演示资料整理完成；未取得真实市场销量证据。\n四、状态：作为历史模拟成果归档。"}
  ];
  const tasks:ShowcaseTask[]=[
   {id:taskId("pod-source"),name:"核对 POD 演示批次与颜色尺码",projectId:projectId("pod"),description:"已经定位现有演示批次；只完成资料核对，不代表商品图生成或审核通过。",scope:batch?.name??"POD 服装批次待确认",state:batch?"completed":"pending",progress:batch?100:0,time:"演示资料核对",result:batch?"已核对批次ID："+batch.id:undefined,resourceIds:[knowledgeId("pod"),skillId("pod")]},
   {id:"demo-task-pod-approval",name:"POD 印花审核（3张）",projectId:projectId("pod"),description:"逐张审核状态从POD管理工具原始记录读取。",scope:batch?.name??"POD审核",state:"pending",time:"来源：POD审核记录",businessPath:"/workbench/tools/mine?tool=pod&tab=review",businessLabel:"POD素材管理 · 印花审核",resourceIds:[knowledgeId("pod"),skillId("pod")]},
   {id:taskId("pod-product"),name:"POD 商品图逐SKU审核与刊登准备",projectId:projectId("pod"),description:"核实每个SKU产品图和平台刊登准备；不存在平台提交回执时不得标记完成。",scope:"POD图片/商品刊登",state:"running",progress:35,time:"演示进行中",businessPath:"/workbench/tools/mine?tool=pod&tab=review",businessLabel:"POD管理工具",resourceIds:[skillId("pod")]},
   {id:taskId("growth-authorize"),name:"确认美国站店铺经营数据权限",projectId:projectId("growth"),description:"核对店铺绑定服务和数据口径；模拟店铺不代表真实平台已授权。",scope:us?.name??"美国站店铺待选择",state:"pending",time:"待确认",businessPath:"/workbench/stores"+(us?"?storeId="+encodeURIComponent(us.id):""),businessLabel:"店铺中心",resourceIds:[knowledgeId("growth")]},
   {id:taskId("growth-diagnose"),name:"经营异常分析与改进建议",projectId:projectId("growth"),description:"经营预警与分析等待来源验证，不能生成无依据的利润结论。",scope:"美国站经营分析",state:"running",progress:40,time:"演示分析中",businessPath:"/workbench/cockpit",businessLabel:"运营驾驶舱",resourceIds:[skillId("growth"),reportId("growth")]},
   {id:taskId("listing-error"),name:"英国站商品价格库存异常核对",projectId:projectId("listing"),description:"模拟问题：库存字段与目标SKU待确认；须在店铺商品原模块核对，不能手动覆盖来源状态。",scope:uk?.name??"英国站店铺待选择",state:"errors",progress:20,time:"模拟异常待处理",businessPath:"/workbench/store-products",businessLabel:"店铺商品",resourceIds:[knowledgeId("listing"),skillId("listing")]},
   {id:taskId("listing-revision"),name:"商品字段与刊登规则退回补全",projectId:projectId("listing"),description:"模拟退回：补齐图片和站点字段后重新检查，不代表实际平台已退回。",scope:"商品适配审核",state:"revision",progress:25,time:"模拟待修改",businessPath:"/workbench/listing/missing",businessLabel:"刊登管理",resourceIds:[skillId("listing")]},
   {id:taskId("finished-content"),name:"加拿大站商品信息字段核对",projectId:projectId("finished"),description:"仅完成内部演示资料检查，不代表店铺实际修改或上架。",scope:ca?.name??"加拿大站资料检查",state:"completed",progress:100,time:"模拟已完成",result:"标题、属性和SKU描述的模拟检查记录已保存。",resourceIds:[skillId("listing")]},
   {id:taskId("finished-review"),name:"内部商品资料阶段成果确认",projectId:projectId("finished"),description:"人工审核的是演示资料，不是外部平台状态。",scope:"加拿大站阶段成果",state:"completed",progress:100,time:"模拟已完成",result:"演示资料质量验收完成，并形成对应阶段报告。",resourceIds:[reportId("finished")]},
   {id:taskId("archive-compare"),name:"英国站候选商品信息比对",projectId:projectId("archived"),description:"历史演示调研，未调取真实英国站销量。",scope:"英国站选品研究",state:"completed",progress:100,time:"历史演示结果",result:"供货条件对比清单已保存。",resourceIds:[skillId("research")]},
   {id:taskId("archive-report"),name:"候选商品调研报告归档",projectId:projectId("archived"),description:"模拟报告已保存归档，不包含真实平台市场预测。",scope:"英国站历史调研",state:"completed",progress:100,time:"已归档",result:"阶段报告已归档。",resourceIds:[reportId("research")]}
  ];
  // Tasks retain direct tenant-scoped store ID bindings, not only a display name.
  const storeForProject:Record<string,string|undefined>={
   [projectId("pod")]:us?.id,[projectId("growth")]:us?.id,
   [projectId("listing")]:uk?.id,[projectId("finished")]:ca?.id,
   [projectId("archived")]:uk?.id
  };
  for(const task of tasks){
   const bound=task.projectId?storeForProject[task.projectId]:undefined;
   if(bound)task.storeIds=[bound];
   task.sequence=tasks.filter(other=>other.projectId===task.projectId).indexOf(task)+1;
  }
  const links=(store:ReturnType<typeof readDemoStoreBindings>[number]|undefined,extra:ProjectResourceLink[])=>[...storeLink(store),...extra];
  const batchLink:ProjectResourceLink[]=batch?[{kind:"batch",id:batch.id,label:batch.name,status:"演示可引用",path:"/workbench/data/mine",note:"我的数据中已有的POD演示批次"}]:[];
  const projects:PreviewProject[]=([
   {id:projectId("pod"),name:"POD 服装新品开发与图片审核",goal:"沿现有POD服装批次完成印花审核、SKU匹配和产品图复核",scope:us?.name??"美国站目标店铺待选择",category:"商品开发",milestone:"逐SKU商品图复核",progress:35,status:"进行中",updated:now,visited:now,reports:[],links:links(us,[...batchLink,knowledgeLink("pod",knowledge[0].name),skillLink("pod",skills[0].name)]),resources:[],started:true},
   {id:projectId("growth"),name:"SHEIN 美国站经营诊断与改善",goal:"验证店铺数据来源、诊断经营异常并核对改善方案",scope:us?.name??"美国站目标店铺待选择",category:"店铺经营",milestone:"经营数据权限确认",progress:0,status:"待确认",updated:now-1800000,visited:now-1800000,reports:[],links:links(us,[knowledgeLink("growth",knowledge[1].name),skillLink("growth",skills[1].name),reportLink("growth",reports[0].title)]),resources:[],started:true},
   {id:projectId("listing"),name:"英国站商品刊登异常恢复",goal:"复核店铺商品价格、库存及需要补齐的平台字段",scope:uk?.name??"英国站目标店铺待选择",category:"商品优化",milestone:"修复异常与退回重做",progress:20,status:"待确认",updated:now-3600000,visited:now-3600000,reports:[],links:links(uk,[knowledgeLink("listing",knowledge[2].name),skillLink("listing",skills[2].name)]),resources:[],started:true},
   {id:projectId("finished"),name:"加拿大站商品内容质量阶段复盘",goal:"模拟完成商品资料与SKU字段校对并形成内部阶段验收",scope:ca?.name??"加拿大站目标店铺待选择",category:"商品优化",milestone:"阶段验收完成",progress:100,status:"已完成",updated:now-7200000,visited:now-7200000,reports:[],links:links(ca,[skillLink("listing",skills[2].name),reportLink("finished",reports[1].title)]),resources:[],started:true,
    finalAcceptance:{confirmedAt:now-7200000,confirmedBy:"admin（模拟）",conclusion:"已完成人工演示资料核对和阶段复盘，不代表商品已在真实平台发布。",taskFingerprint:fingerprint(tasks.filter(t=>t.projectId===projectId("finished"))),reportIds:[reportId("finished")]}},
   {id:projectId("archived"),name:"英国站候选商品调研归档",goal:"整理候选产品的可证实供货信息，保存阶段研究报告",scope:uk?.name??"英国站候选商品",category:"新品调研",milestone:"已归档",progress:100,status:"已归档",archivedAt:now-86400000,previousStatus:"已完成",updated:now-86400000,visited:now-86400000,reports:[],links:links(uk,[knowledgeLink("research",knowledge[3].name),skillLink("research",skills[3].name),reportLink("research",reports[2].title)]),resources:[],started:true}
   ] as PreviewProject[]).map(p=>({...p,
    resources:(p.links??[]).map(link=>link.label),
    stages:tasks.filter(task=>task.projectId===p.id).sort((a,b)=>(a.sequence||0)-(b.sequence||0)).map(task=>({
      title:task.name,
      detail:task.description,
      resourceIds:task.resourceIds,
      state:task.state==="completed"?"已完成":task.state==="running"?"进行中":task.state==="errors"||task.state==="revision"?"异常":"待确认"
    }))
   }));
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
