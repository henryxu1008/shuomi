"use client";

/** One scoped first-project demo, created from Shuomi Chat without inventing store authorization or outcomes. */
import {readDemoStoreBindings,demoStoreServiceActive} from "./store-binding-demo";
import {readPreviewProjects,savePreviewProject,type PreviewProject,type ProjectResourceLink,type ProjectStage} from "./showcase-project-data";
import {readPersonalPreviewSkills,savePersonalPreviewSkill} from "./showcase-skill-library";
import {readKnowledgeState,savePersonalKnowledge} from "./showcase-knowledge-groups";
import {ensureGrowthReferenceReport,GROWTH_REFERENCE_REPORT_ID} from "./showcase-report-center";
import {readShowcaseTaskCenterTasks,saveShowcaseTaskCenterTasks,type ShowcaseTask} from "./showcase-task-center";

export const GROWTH_PROJECT_ID="shuomi-growth-shein-us-30d-v1";
export const GROWTH_SKILL_ID="shuomi-skill-us-store-diagnosis-v1";
export const GROWTH_KNOWLEDGE_NAME="SHEIN 美国站经营数据分析与复盘规范";
export const GROWTH_PROJECT_NAME="SHEIN 美国站30天经营提升项目";

export const GROWTH_SKILL_CONTENT=`【使用范围】已经完成账号权限核验的SHEIN美国站店铺。技能本身是业务操作规范，不能替代实际数据接口。
【输入】企业与成员身份、有效平台店铺ID、起止日期、曝光、点击、订单、退款、商品及SKU指标，以及可核实的成本和币种字段。
【步骤】
1. 读取店铺中心记录，确认授权、服务期限、站点、负责人及平台ID。
2. 核对每个经营指标的来源、日期及统计口径；缺少的字段形成待补全清单。
3. 数据齐备时比较点击率、订单变化和商品表现；不得以演示数字推断真实利润。
4. 按影响程度形成问题、证据、建议和风险说明。
5. 将改善方案提交人工确认；未经确认不能自动改价格、库存、广告或商品内容。
6. 对确认后执行的任务保存结果与来源；符合条件时再生成阶段报告。
【输出】核对清单、经营诊断摘要、待确认建议、来源明确的经营改善报告。
【异常】店铺失效、授权失败、数据缺失或费用未知时暂停对应步骤，任务中心显示原因及补全入口。
【执行边界】这是可引用的演示技能定义。当前未接通真实AI执行和平台经营数据接口，不能标记为已实际诊断或提升利润。`;

export const GROWTH_KNOWLEDGE_CONTENT=`【适用范围】SHEIN美国站店铺经营分析，内部演示知识V1。
【指标与口径】曝光量=平台提供的有效曝光记录；点击量=实际点击记录；点击率=点击量/曝光量（曝光大于0时）；订单量、支付订单数与退款必须分别标注统计口径。
【数据质量】所有指标保存店铺ID、站点、数据来源、时区、时间范围、采集时间；缺失字段不能用假设值填充，跨币种不能直接相加。
【利润条件】仅在销售净额、采购成本、运费、佣金、税费及其他适用费用均有可信来源时计算净利润；不得从曝光点击推算利润。
【诊断方法】先核对数据质量，再识别趋势及异常；改善建议注明依据与风险，必要时提交人工确认。
【报告规则】报告包含来源数据、已验证结论、未验证假设、待确认清单、执行负责人及阶段结果。
【版本与权限】任务引用的知识版本应固定记录；只对当前组织有权限的成员开放。
【说明】本条不是SHEIN官方规则，不代表系统已取得实时平台数据。`;

/** Only a project outline is prepared automatically. Related resources must be created or selected one by one in their owning menus. */
export function ensureFirstGrowthProjectOutline(organizationId:string,memberId:string):PreviewProject{
 const existing=readPreviewProjects(organizationId,memberId).find(project=>project.id===GROWTH_PROJECT_ID);
 // Choose once from CURRENT bound and usable stores; never re-roll an established store link.
 const candidates=readDemoStoreBindings(organizationId).filter(store=>
  store.platform==="SHEIN"&&store.region==="美国站"&&!store.archived&&store.status==="已绑定"&&
  Boolean(store.platformStoreId)&&store.platformIdStatus!=="获取失败"&&!store.connectionIssue&&
  demoStoreServiceActive(store)&&store.ownerMemberId===memberId);
 const retained=existing?.links?.find(link=>link.kind==="store");
 const store=candidates.find(candidate=>candidate.id===retained?.id)??(retained?.id&&retained.id!=="pending-us-store"?undefined:candidates.length?candidates[Math.floor(Math.random()*candidates.length)]:undefined);
 const storeLink:ProjectResourceLink=store?{kind:"store",id:store.id,label:store.name,status:"演示可引用",path:"/workbench/stores",note:"已从当前成员可用的绑定店铺中选择；演示绑定不等于实时SHEIN授权"}:{kind:"store",id:"pending-us-store",label:"SHEIN 美国站店铺（待选择）",status:"待选择",path:"/workbench/stores",note:"当前没有符合权限、服务期限及连接状态的美国站店铺"};
 if(existing){
  // Existing browser demo projects are migrated to four independent resource types.
  // Do not delete external task records or source resources; only simplify THIS project's references.
  const skill=readPersonalPreviewSkills(organizationId,memberId).find(x=>x.id===GROWTH_SKILL_ID||x.name==="SHEIN 店铺经营诊断与改善技能");
  const knowledge=readKnowledgeState(organizationId,memberId).items.find(x=>x.name===GROWTH_KNOWLEDGE_NAME&&x.origin==="我的");
  const links:ProjectResourceLink[]=[storeLink,
   ...(existing.links??[]).filter(link=>link.kind==="skill"||link.kind==="knowledge"||link.kind==="report").map(link=>{
    if(link.kind==="skill"&&skill&&(link.id===GROWTH_SKILL_ID||link.label===skill.name))return {...link,id:skill.id??GROWTH_SKILL_ID,label:skill.name,status:"演示可引用" as const};
    if(link.kind==="knowledge"&&knowledge&&(link.id==="pending-growth-knowledge"||link.label===knowledge.name))return {...link,id:knowledge.id,label:knowledge.name,status:"演示可引用" as const};
    return link;
   }).filter((link,index,array)=>array.findIndex(candidate=>candidate.kind===link.kind&&candidate.id===link.id)===index)
  ];
  const reports=links.filter(link=>link.kind==="report").length;
  const stages:ProjectStage[]=[
  {title:"目标店铺",state:store?"已完成":"待开始",detail:store?"已绑定 "+store.name:"待选择有效的 SHEIN 美国站店铺"},
  {title:"经营诊断技能",state:"待开始",detail:"在我的技能独立创建，项目按需引用"},
  {title:"经营分析知识",state:"待开始",detail:"在我的知识库独立创建，项目按需引用"},
  {title:"参考报告",state:"待开始",detail:"从我的报告选择已有报告，允许空置"}
 ];
  const scope=store?store.name+" · SHEIN美国站":"SHEIN 美国站 · 待选择目标店铺";
  const updated:PreviewProject={...existing,goal:"以所选 SHEIN 美国站店铺为业务对象，参考独立知识、诊断技能和已有报告，形成30天经营提升思路；资源只按ID引用，不自动执行任务。",scope,links,resources:links.map(link=>link.label),stages,milestone:"资源引用配置",progress:0,status:existing.status==="已归档"?"已归档":"待确认",reports:[],updated:Date.now()};
  if(JSON.stringify({...existing,updated:0})===JSON.stringify({...updated,updated:0}))return existing;
  return savePreviewProject(updated,organizationId,memberId);
 }
 const now=Date.now();
 const links:ProjectResourceLink[]=[
  storeLink,
  {kind:"skill",id:GROWTH_SKILL_ID,label:"SHEIN 店铺经营诊断与改善技能",status:"待配置",path:"/workbench/agents/skills/mine",note:"第二步：先在我的技能创建并确认，再通过项目资源引用"},
  {kind:"knowledge",id:"pending-growth-knowledge",label:GROWTH_KNOWLEDGE_NAME,status:"待配置",path:"/workbench/ai/knowledge/mine",note:"第三步：先在我的知识库建立，再从项目选择实际知识ID"}
 ];
 const stages:ProjectStage[]=[
  {title:"确认目标店铺与业务范围",state:store?"已完成":"待开始",detail:store?"已选定 "+store.name+"；已核对演示店铺ID与基本服务状态，真实经营指标仍待检查":"以当前店铺中心有效绑定记录为准，核对美国站及成员权限"},
  {title:"创建并绑定经营诊断技能和知识",state:"待开始",detail:"资源保存到各自菜单，项目仅引用已存在的ID"},
  {title:"核对指标来源与建立任务",state:"待开始",detail:"先确认曝光、点击、订单、成本等实际可用数据，缺少则生成待补全事项"},
  {title:"经营诊断、人工确认和阶段报告",state:"待开始",detail:"形成可核验的建议，报告完成后归入我的报告；历史报告也允许作为参考引用"},
  {title:"配置并确认每周复盘计划",state:"待开始",detail:"仅配置暂停状态的计划，需授权与数据可用后才能启用"}
 ];
 return savePreviewProject({id:GROWTH_PROJECT_ID,name:GROWTH_PROJECT_NAME,goal:"以目标店铺、经营诊断技能、经营分析知识和已有报告四类独立资源，为30天经营提升提供分析依据与方案；不自动执行任务。",scope:store?store.name+" · SHEIN美国站":"SHEIN 美国站 · 待选择目标店铺",category:"店铺经营",milestone:"资源引用配置",progress:0,status:"待确认",updated:now,visited:0,reports:[],resources:links.map(link=>link.label),links,stages},organizationId,memberId);
}
/** Create only the first reusable skill and reference it from the existing growth project. */
export function ensureFirstGrowthDiagnosisSkill(organizationId:string,memberId:string){
 const project=ensureFirstGrowthProjectOutline(organizationId,memberId);
 const savedSkill=readPersonalPreviewSkills(organizationId,memberId).find(skill=>skill.id===GROWTH_SKILL_ID||skill.name==="SHEIN 店铺经营诊断与改善技能");
 const skill=savedSkill??{id:GROWTH_SKILL_ID,name:"SHEIN 店铺经营诊断与改善技能",description:GROWTH_SKILL_CONTENT,demo:true};
 if(!savedSkill)savePersonalPreviewSkill(skill,organizationId,memberId);
 const skillId=skill.id??GROWTH_SKILL_ID;
 const links:ProjectResourceLink[]=(project.links??[]).map(link=>link.kind==="skill"&&link.id===GROWTH_SKILL_ID
  ?{...link,id:skillId,label:skill.name,status:"演示可引用",note:"已在我的技能创建，可独立管理并被其他项目引用"}:link);
 if(!links.some(link=>link.kind==="skill"&&link.id===skillId))links.push({kind:"skill",id:skillId,label:skill.name,status:"演示可引用",path:"/workbench/agents/skills/mine",note:"已在我的技能保存"});
 const shouldSave=JSON.stringify(project.links??[])!==JSON.stringify(links);
 if(shouldSave){
  const stages=project.stages?.map((stage,index)=>index===1?{...stage,detail:"经营诊断技能已创建并引用；下一步创建经营分析知识库，尚未执行任务"}:stage);
  savePreviewProject({...project,links,stages,resources:links.map(link=>link.label),milestone:"第三步：创建经营分析知识",updated:Date.now()},organizationId,memberId);
 }
 return {skillId,skillName:skill.name,created:!savedSkill,linked:shouldSave};
}
/** Step three: save a reusable knowledge item in My Knowledge; link its actual ID from the first project. */
export function ensureFirstGrowthKnowledge(organizationId:string,memberId:string){
 const project=ensureFirstGrowthProjectOutline(organizationId,memberId);
 let item=readKnowledgeState(organizationId,memberId).items.find(x=>x.origin==="我的"&&x.name===GROWTH_KNOWLEDGE_NAME);
 const existed=Boolean(item);
 if(!item){
  const saved=savePersonalKnowledge(organizationId,memberId,GROWTH_KNOWLEDGE_NAME,GROWTH_KNOWLEDGE_CONTENT);
  if(!saved)throw new Error("无法保存经营分析知识，请检查演示存储");
  item=readKnowledgeState(organizationId,memberId).items.find(x=>x.origin==="我的"&&x.name===GROWTH_KNOWLEDGE_NAME);
 }
 if(!item)throw new Error("知识库保存后未找到对应记录");
 const current=readPreviewProjects(organizationId,memberId).find(x=>x.id===project.id)??project;
 const oldLinks=current.links??[];
 const matching=oldLinks.find(x=>x.kind==="knowledge"&&(x.id===item.id||x.id==="pending-growth-knowledge"||x.label===GROWTH_KNOWLEDGE_NAME));
 const desired:ProjectResourceLink={kind:"knowledge",id:item.id,label:item.name,status:"演示可引用",path:"/workbench/ai/knowledge/mine",note:"我的知识库独立知识条目（演示V1）；项目只引用知识ID"};
 const links:ProjectResourceLink[]=matching?oldLinks.map(x=>x===matching?desired:x).filter(x=>x.kind!=="knowledge"||x.id!=="pending-growth-knowledge"): [...oldLinks,desired];
 const changed=JSON.stringify(oldLinks)!==JSON.stringify(links);
 if(changed){
  const stages=current.stages?.map((stage,index)=>index===1?{...stage,state:"已完成" as const,detail:"经营诊断技能和经营分析知识均已保存到各自菜单，并由项目引用；尚未连接真实数据接口"}:stage);
  savePreviewProject({...current,links,resources:links.map(link=>link.label),stages,milestone:"第四步：核对经营数据与可用能力",updated:Date.now()},organizationId,memberId);
 }
 return {knowledgeId:item.id,knowledgeName:item.name,created:!existed,linked:changed};
}
/** Reference a standalone sample report from My Reports; do not change its origin. */
export function ensureFirstGrowthReferenceReport(organizationId:string,memberId:string){
 const report=ensureGrowthReferenceReport(organizationId,memberId);
 const project=ensureFirstGrowthProjectOutline(organizationId,memberId);
 const links=project.links??[];
 const hasLink=links.some(link=>link.kind==="report"&&link.id===report.id);
 if(!hasLink){
  const nextLinks:ProjectResourceLink[]=[...links,{kind:"report",id:GROWTH_REFERENCE_REPORT_ID,label:report.title,status:"演示可引用",path:"/workbench/ai/reports/all",note:"独立模拟报告，项目仅引用，不属于项目执行成果"}];
  const stages=project.stages?.map(stage=>stage.title==="参考报告"?{...stage,state:"已完成" as const,detail:"已引用我的报告："+report.title+"（独立模拟示例）"}:stage);
  savePreviewProject({...project,links:nextLinks,resources:nextLinks.map(link=>link.label),stages,updated:Date.now()},organizationId,memberId);
 }
 return {reportId:report.id,linked:!hasLink};
}
export type FirstGrowthDemoResult={projectId:string;created:boolean;storeName:string|null;status:"ready"|"needs-store";skillId:string;knowledgeId:string};
export function createFirstGrowthProjectDemo(organizationId:string,memberId:string):FirstGrowthDemoResult{
 const current=readPreviewProjects(organizationId,memberId).find(p=>p.id===GROWTH_PROJECT_ID);
 const stores=readDemoStoreBindings(organizationId).filter(store=>store.platform==="SHEIN"&&store.region==="美国站"&&!store.archived&&store.status==="已绑定"&&store.platformStoreId&&store.platformIdStatus!=="获取失败"&&!store.connectionIssue&&demoStoreServiceActive(store)&&store.ownerMemberId===memberId);
 const store=stores.find(item=>item.id===current?.links?.find(link=>link.kind==="store")?.id)??stores[0];
 if(current){
  const knowledge=readKnowledgeState(organizationId,memberId).items.find(x=>x.name===GROWTH_KNOWLEDGE_NAME);
  const prior=current.links?.find(x=>x.kind==="store");
  const scope=store?store.name+" · SHEIN美国站":"SHEIN美国站 · 待选择店铺";
  if(prior?.id!==(store?.id??"pending-us-store")||current.scope!==scope){
   const links=(current.links??[]).filter(x=>x.kind!=="store");
   links.unshift(store?{kind:"store",id:store.id,label:store.name,status:"演示可引用",path:"/workbench/stores",note:"当前浏览器店铺记录已核对；不是实时平台授权"}:{kind:"store",id:"pending-us-store",label:"SHEIN美国站目标店铺",status:"待选择",path:"/workbench/stores",note:"没有符合成员权限、连接及服务状态的店铺"});
   savePreviewProject({...current,scope,links,resources:links.map(x=>x.label),updated:Date.now()},organizationId,memberId);
   const tasks=readShowcaseTaskCenterTasks(organizationId,memberId);
   saveShowcaseTaskCenterTasks(organizationId,memberId,tasks.map(task=>task.projectId===GROWTH_PROJECT_ID&&task.state!=="completed"?{...task,scope,description:task.id==="growth-us-check-source-v1"?(store?"待核对"+store.name+"经营数据来源和字段完整性；仍未读取真实平台数据":"缺少可用美国站店铺，须先完成店铺中心绑定或授权"):task.description}:task));
  }
  return {projectId:current.id,created:false,storeName:store?.name??null,status:store?"ready":"needs-store",skillId:GROWTH_SKILL_ID,knowledgeId:knowledge?.id??""};
 }

 if(!readPersonalPreviewSkills(organizationId,memberId).some(x=>x.id===GROWTH_SKILL_ID)){
  savePersonalPreviewSkill({id:GROWTH_SKILL_ID,name:"SHEIN 店铺经营诊断与改善技能",description:GROWTH_SKILL_CONTENT,projectIds:[GROWTH_PROJECT_ID],demo:true},organizationId,memberId);
 }
 let knowledge=readKnowledgeState(organizationId,memberId).items.find(x=>x.name===GROWTH_KNOWLEDGE_NAME);
 if(!knowledge){
  savePersonalKnowledge(organizationId,memberId,GROWTH_KNOWLEDGE_NAME,GROWTH_KNOWLEDGE_CONTENT);
  knowledge=readKnowledgeState(organizationId,memberId).items.find(x=>x.name===GROWTH_KNOWLEDGE_NAME);
 }
 const now=Date.now();
 const links:ProjectResourceLink[]=[
  store?{kind:"store",id:store.id,label:store.name,status:"演示可引用",path:"/workbench/stores",note:"演示店铺绑定ID="+store.id+"；并不代表实时平台授权"}:{kind:"store",id:"pending-us-store",label:"SHEIN美国站目标店铺",status:"待选择",path:"/workbench/stores",note:"当前成员没有符合服务、平台ID与连接要求的已绑定店铺"},
  {kind:"skill",id:GROWTH_SKILL_ID,label:"SHEIN 店铺经营诊断与改善技能",status:"演示可引用",path:"/workbench/agents/skills/mine",note:"技能定义已保存；AI及平台数据调用尚未连接"},
  ...(knowledge?[{kind:"knowledge" as const,id:knowledge.id,label:knowledge.name,status:"演示可引用" as const,path:"/workbench/ai/knowledge/mine",note:"内部演示知识V1"}]:[])
 ];
 const stages:ProjectStage[]=[
  {title:"店铺和经营数据核对",state:"待确认",detail:"先确认店铺权限及经营数据来源，完成后才可诊断"},
  {title:"经营问题诊断",state:"待开始",detail:"使用已创建的技能与知识；缺失数据时暂停"},
  {title:"改善方案确认",state:"待开始",detail:"人工核对具体建议后才能安排后续执行"},
  {title:"每周复盘与阶段报告",state:"待开始",detail:"周期计划未启用；报告仅在有证据的任务完成后生成"}
 ];
 const project:PreviewProject={
  id:GROWTH_PROJECT_ID,name:GROWTH_PROJECT_NAME,
  goal:"针对当前可用的SHEIN美国站店铺核对经营数据、识别问题、形成需人工确认的改善建议，并规划30天阶段复盘；不虚构经营效果。",
  scope:store?store.name+" · SHEIN美国站":"SHEIN美国站 · 待选择店铺",
  category:"店铺经营",milestone:"核对店铺和经营数据",progress:0,status:"待确认",updated:now,visited:now,reports:[],
  resources:links.map(x=>x.label),links,stages
 };
 savePreviewProject(project,organizationId,memberId);
 const tasks=readShowcaseTaskCenterTasks(organizationId,memberId);
 const additions:ShowcaseTask[]=[
  {id:"growth-us-check-source-v1",projectId:GROWTH_PROJECT_ID,createdAt:new Date().toISOString(),resourceIds:[GROWTH_SKILL_ID,...(knowledge?[knowledge.id]:[])],name:"核对目标店铺与经营数据来源",description:store?"核对"+store.name+"的经营指标、权限、时间范围及缺失字段；尚未读取实时经营数据":"当前未找到当前成员可用的美国站店铺；先在店铺中心选择或完成授权",scope:project.scope,state:"pending",time:"等待确认",history:[{time:"演示创建",event:"已在硕米Chat建立店铺及数据核对任务；未执行外部调用"}]},
  {id:"growth-us-weekly-plan-v1",projectId:GROWTH_PROJECT_ID,createdAt:new Date().toISOString(),resourceIds:[GROWTH_SKILL_ID,...(knowledge?[knowledge.id]:[])],name:"每周经营复盘计划",description:"演示周期计划配置；后台调度器未接通，待数据核对及正式授权后启用",scope:project.scope,state:"scheduled",paused:true,frequency:"每周一 09:00",time:"计划未启用",history:[{time:"演示创建",event:"已创建暂停的周期计划，未实际调度"}]}
 ];
 saveShowcaseTaskCenterTasks(organizationId,memberId,[...additions.filter(t=>!tasks.some(existing=>existing.id===t.id)),...tasks]);
 return {projectId:project.id,created:true,storeName:store?.name??null,status:store?"ready":"needs-store",skillId:GROWTH_SKILL_ID,knowledgeId:knowledge?.id??""};
}
