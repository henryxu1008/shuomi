"use client";

import {recordDemoAiCall} from "./showcase-metering";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import styles from "./chat-new-preview.module.css";
import {ChatReferencePicker} from "./chat-reference-picker";
import {cleanResourceHeading,resourceSectionRole} from "./resource-reader-format";
import {readChatResourceCatalog,loadChatDeliveredDatasets,chatResourceToken,findChatResource,chatResourceName,normalizeChatResources,chatResourceLinks} from "./chat-resource-catalog";
import type {ShowcaseUploadTask} from "./listing/showcase-upload-tasks";
import {ListingRepositoryReadBoundary} from "./listing/listing-repository-boundary";
import {buildProjectPlan} from "./showcase-project-plan";
import {defaultLocalProductSteps} from "./task-local-outcome";
import {isLocalProductHandoffPlan,localProductHandoffName,localProductHandoffSteps,stageOutputFields,type PreviewChatProjectStep} from "./showcase-chat-product-handoff";
import {confirmPlannedProject,suggestStageResourceIds,freezeLinkedResourceSnapshots} from "./project-execution-plan";
import {editableProjectTasks,lockedProjectTask,validateProjectRevision,confirmStartedProjectRevision} from "./project-plan-revision";
import {ShowcaseChatNavigation} from "./showcase-chat-navigation";
import {activeChatKey,readChatHistorySnapshot,recordChatHistory,type PreviewChatSource} from "./showcase-chat-history";
import {evaluationNeedAccepts,openEvaluationNeed} from "./task-evaluation-gate";
import {readBusinessSourceRecords} from "./project-business-source";
import {configuredEvaluationOutcomeApi,evaluationGenerationMode,type EvaluationGenerationTarget} from "./evaluation-generation";
import {startChatJobPolling,type ChatJobRef,type ChatJobResponse} from "./chat-job-polling";
import {createChatMessageIdAllocator} from "./chat-message-id";
import {prepareChatSubmission,settleChatSubmission,recoverChatSubmissionMessages,chatSubmissionChanged,unknownSubmissionText,acceptedSubmissionText,hasUnresolvedChatSubmission,awaitChatSubmission,type ChatSubmissionIntent,type ChatSubmissionRef,type ChatSubmissionResult} from "./chat-submission-receipt";
import {bindEvaluationResource} from "./evaluation-resource-repair";
import {projectEvaluationNeeds,attachProjectEvaluationResource} from "./project-evaluation-gate";
import {readShowcaseTaskCenterTasks,saveShowcaseTaskCenterTasks,type ShowcaseTask} from "./showcase-task-center";
import {readPreviewProjects, createPreviewProject, savePreviewProject, readProjectTemplates, type ProjectResourceLink} from "./showcase-project-data";
import {prepareProjectReuse} from "./project-reuse";
import {readEnabledPreviewSkills,readPersonalPreviewSkills,savePersonalPreviewSkill,officialSkills} from "./showcase-skill-library";
import {savePersonalKnowledge,readKnowledgeState,writeKnowledgeState} from "./showcase-knowledge-groups";
import {savePreviewReport,readPreviewReports,writePreviewReports} from "./showcase-report-center";
import {decodeResourceSections,decodeResourceText,encodeResourceDefinition,validateResourceDefinition,prepareGeneratedArtifact,resourceReadiness,resourceFields,type ResourceDefinition} from "./resource-definition-schema";
import {updateKnowledgeVersion,versionNumber} from "./knowledge-version-history";
import {readResourceEdit,resourceEditLabel,type ResourceEditTarget} from "./resource-edit-handoff";
import {readDemoStoreBindings,demoStoreServiceActive} from "./store-binding-demo";
import {readCockpitAdvice,cockpitAdvicePrompt,cockpitAdviceSummary,cockpitAdviceMetrics,cockpitAdviceAnalysis,cockpitAdviceSuggestions,cockpitAdviceQuestions,cockpitAdviceDiscussion,type CockpitAdviceSource} from "./cockpit-advice-chat-handoff";

// Stable mode indices are used by existing tasks, schedules and project links.
// Presentation order is independent: task creation directly follows new chat.
const modeOrder=[0,6,1,2,3,4,5];
const modes = [
  { title: "创建会话", detail: "自然提问、交流与内容创作", action: "发送消息", placeholder: "向硕米提问，或描述你想创作的内容…", examples: [["帮我写一款T恤的英文卖点","日常商品文案","这款纯棉圆领T恤有黑白两色，帮我写一段适合SHEIN美国站的英文商品卖点，突出面料、版型和日常穿搭。"],["商品有点击但没订单怎么办","日常经营咨询","我的T恤商品有曝光和点击，但订单很少。通常先检查价格、主图、尺码还是商品详情？给我一个排查顺序。"]] },
  { title: "执行定时任务", detail: "设置周期计划，演示保存和管理", action: "确认定时计划", placeholder: "例如：每周一检查美国杯子竞品价格，形成变化清单…", examples: [["每周跟踪美国杯子价格","每周一09:00 · 竞品价格","每周一09:00检查已保存的美国市场杯子竞品清单，对比可获取的最新售价，整理价格变化清单；未接入价格数据源时标记待采集。"],["每周整理美国印花趋势","每周五15:00 · POD选品","每周五15:00依据已保存的POD印花素材和可用研究资料，整理美国市场值得关注的印花元素及选题变化，生成简要周报；未经验证的趋势不标记为热门。"]] },
  { title: "发起项目", detail: "规划阶段和资源，创建后再启动", action: "生成项目计划", placeholder: "例如：创建美国杯子选品项目，分阶段研究品牌、价格和商品…", examples: [["美国市场杯子选品项目","品牌知识 + 价格调研","帮我创建美国市场杯子选品项目，按品牌与产品类型整理、价格对比、候选商品筛选三个阶段规划任务，优先引用「美国市场杯子品牌」知识库，最后整理选品报告。先创建计划，不自动执行。"],["亚马逊T恤商品优化项目","商品批次 + 标题和图片技能","帮我创建亚马逊美国站T恤商品优化项目，从我的数据选择已有T恤商品批次，规划商品资料检查、标题优化、轮播图策划和结果审核四个阶段，按需引用「亚马逊高质量标题技能」和「亚马逊高转化轮播图技能」，先审核计划再执行。"]] },
  { title: "加入我的知识库", detail: "整理已有资料，审核后保存", action: "整理知识条目", placeholder: "例如：帮我整理亚马逊平台的运营规则，确认后加入知识库…", examples: [["整理亚马逊平台运营规则","平台经营知识","帮我整理亚马逊美国站卖家常用的运营规则，重点包括商品刊登、图片、价格、订单履约和账号合规。按主题分章节整理，标明需要到官方规则核实的部分，先让我审核再保存到知识库。"],["整理美国市场杯子品牌","市场与品牌知识","帮我整理美国市场常见的杯子及保温杯品牌，记录品牌定位、主要产品类型、典型价格带与目标人群；无法核实的数据标注待调查，整理成可更新的知识库条目。"]] },
  { title: "保存为我的技能", detail: "定义一套可复用操作流程", action: "生成技能草案", placeholder: "例如：创建亚马逊商品高质量标题技能，生成后审核保存…", examples: [["亚马逊高转化轮播图技能","商品图片优化","帮我创建一个亚马逊商品轮播图策划技能：输入商品图片、卖点和目标站点，规划主图及后续图片的展示顺序、每张图的内容和英文文案，检查是否符合平台图片要求，输出可审核的图片制作方案；不要承诺实际转化率。"],["亚马逊高质量标题技能","商品标题优化","帮我创建一个亚马逊商品高质量标题技能：根据商品真实属性、关键词、目标站点和平台规则，生成清晰自然的英文商品标题，并输出关键词、原标题与优化标题对照，供我审核后采用。"]] },
  { title: "加入我的报告", detail: "整理可审核报告，确认后保存", action: "生成报告草案", placeholder: "例如：调研美国热门印花元素并生成可审核报告…", examples: [["美国热门印花元素报告","POD市场调研","美国热门印花元素报告\n帮我调研美国市场适用于POD服装的热门印花主题，按宠物、节日、兴趣爱好等方向整理典型元素、目标人群、使用场景和设计建议。提供可核实的来源；没有真实趋势数据时明确标记为待调研，不编造热度排名。"],["家具热销价格区间报告","家具选品调研","家具热销价格区间报告\n帮我研究美国市场常见家具品类的价格区间，以沙发、餐桌、书桌和收纳家具为例，整理可核实的在售价格样本、区间及选品建议；没有销售量依据时不要称为已验证的热销区间。"]] },
  { title: "发起任务", detail: "单项工作，可选择店铺和所需资源", action: "确认任务草案", placeholder: "例如：用已有技能优化一批亚马逊商品标题…", examples: [["优化5款亚马逊商品标题","商品批次 + 标题技能","从我的数据选择包含亚马逊美国站商品的现有采集批次，挑选5款商品，引用「亚马逊高质量标题技能」，根据商品已有属性生成英文优化标题和前后对照，交给我审核。"],["规划一款商品的亚马逊轮播图","商品图片 + 轮播图技能","从我的数据选择一款已有商品，引用「亚马逊高转化轮播图技能」，根据商品图片和卖点规划主图及后续展示图的内容与顺序，输出逐张图片制作方案供我确认，不直接发布。"]] },
];

type ModeGuide={heading:string;summary:string;steps:[string,string,string];outcome:string;destination:string;url:string};
const modeGuides:Partial<Record<number,ModeGuide>>={
 0:{heading:"创建会话有什么作用？",summary:"直接向硕米描述目标，持续讨论，按需引用业务资源和店铺数据；会话只是协作入口，不代表任务已经自动执行。",steps:["在固定输入框描述目标或问题","根据需要引用资源并持续补充信息","确认具体业务草案，再从对应模块查看成果"],outcome:"保留本次对话及需要确认的草案；当前演示不执行外部操作。",destination:"当前会话",url:"/workbench/ai/chat"},
 1:{heading:"定时任务如何运行？",summary:"根据指定频率、时间与执行范围创建定时计划。正式运行需有后台调度器、有效授权及可用执行能力。",steps:["描述任务、选择频率与执行时间","核对任务权限、执行条件和通知方式","到时按授权执行，异常或重要操作请求确认"],outcome:"生成待确认的定时计划；当前演示不会在后台自动执行。",destination:"任务中心 · 定时任务",url:"/workbench/ai/tasks/scheduled"},
 6:{heading:"发起任务后如何执行？",summary:"任务中心负责管理待确认、执行中、异常及已完成事项，可在授权后调用具体智能体与工具。",steps:["描述任务目标、范围和交付标准","审查并确认任务草案及权限","在任务中心跟踪结果、异常和后续处理"],outcome:"生成待确认的任务记录；当前演示不会自动调用真实业务接口。",destination:"任务中心",url:"/workbench/ai/tasks"},
 2:{heading:"发起项目后如何推进？",summary:"发起项目由AI分解任务并关联所需资源；确认创建后先进入待启动状态，不会自动执行。",
  steps:["描述业务目标，由AI生成多个任务","审核任务顺序与资源，确认后创建待启动项目","在项目中心选择自动或逐项执行，任务中心保留结果"],
  outcome:"创建待启动项目、任务规划和资源关联；具体执行需主动启动。",destination:"进行中项目",url:"/workbench/ai/projects/active?preview=1"},
 3:{heading:"知识库是什么？建好后怎么用？",summary:"知识库保存平台规则、业务资料和可复用的知识条目，供后续会话或智能体引用，不会自行执行任务。",
  steps:["描述要沉淀的知识与资料来源","核对内容后保存到我的知识库","在资源与能力中选择知识库，让后续会话或任务参考"],
  outcome:"得到可管理的知识条目；演示内容不代表已检索或验证真实平台资料。",destination:"我的知识库",url:"/workbench/ai/knowledge/mine"},
 4:{heading:"技能是什么？保存后怎么执行？",summary:"技能是可重复使用的操作方法，描述适用场景、输入要求、处理步骤及结果标准；单独保存并不会自动运行。",
  steps:["描述希望复用的业务流程","确认触发条件、步骤及验收标准并保存","在资源与能力中引用技能，结合具体任务执行"],
  outcome:"得到一项我的技能；使用时需明确任务与所需资料，当前为交互演示。",destination:"我的技能",url:"/workbench/agents/skills/mine"},
 5:{heading:"报告是什么？生成后去哪查看？",summary:"报告用于整理分析结论和阶段成果，可查看、收藏及关联项目；需要明确分析范围与数据来源。",
  steps:["描述报告主题、时间和数据范围","核对草案后确认保存","在我的报告中查看、收藏或关联项目继续复盘"],
  outcome:"得到演示报告草案；未接入真实数据时不会假称已完成实际经营分析。",destination:"我的报告",url:"/workbench/ai/reports"}
};


type Props = { organizationId?:string;memberId?:string };
type ApprovalKind = "knowledge" | "skill" | "report";
type OutcomeSection={heading:string;content:string};
type OutcomeJobStatus="waiting"|"running"|"ready"|"blocked"|"failed"|"unknown";
type PreviewMessage = { cockpitAdvice?:CockpitAdviceSource; resourceEdit?:ResourceEditTarget; evaluationTarget?:EvaluationGenerationTarget; automaticEvaluation?:boolean; id: number; role: "user" | "assistant"; text: string; approval?: ApprovalKind; jobId?:string; submissionId?:string; submissionIntent?:ChatSubmissionIntent; jobStatus?:OutcomeJobStatus; outcomeSections?:OutcomeSection[]; artifactTitle?:string; projectId?:string; request?:string; createdProjectId?:string; createdTaskId?:string; createdPlanId?:string; sourceMessageId?:number; suggestedPlanMode?:2|6 };
type SavedChat=Omit<import("./showcase-chat-history").ChatSnapshot,"messages"> & {messages:PreviewMessage[];planningGoal?:string;resourceEdit?:ResourceEditTarget|null};
const outcomeApi=configuredEvaluationOutcomeApi();
const chatStorageKey=activeChatKey;
function readChatState(key:string,org:string,member:string):SavedChat|null{if(typeof window==="undefined")return null;try{const raw=localStorage.getItem(key);if(!raw)return null;const value=JSON.parse(raw) as import("./showcase-chat-history").ChatSnapshot;if(!value||!Array.isArray(value.messages))return null;return {...value,messages:recoverChatSubmissionMessages(org,member,value.id??"",value.messages,true).filter((m):m is PreviewMessage=>{if(!m||typeof m!=="object")return false;const item=m as Partial<PreviewMessage>;return typeof item.id==="number"&&(item.role==="user"||item.role==="assistant")&&typeof item.text==="string"}),chatActive:Boolean(value.chatActive)}}catch{return null}}
function chatHashParams(){return new URLSearchParams(typeof window==="undefined"?"":window.location.hash.split("?").slice(1).join("?"));}
function exactDemoPlanMode(input:string):2|6|undefined{
 // Match only published showcase example fixtures, not unrestricted language semantics.
 return ([2,6] as const).find(index=>modes[index].examples.some(([, ,prompt])=>prompt===input));
}
function validSections(value:unknown):OutcomeSection[]|null{if(!Array.isArray(value)||!value.length)return null;const sections=value.filter((s):s is OutcomeSection=>Boolean(s&&typeof s.heading==="string"&&typeof s.content==="string"&&s.heading.trim()&&s.content.trim()));return sections.length===value.length?sections:null}



// Each preview is based on the actual generated draft text. Missing business data stays
// explicitly unverified; a display-only preview must never invent analysis or execution.
function draftField(text:string, label:string) {
  return text.split("\n").find(line=>line.startsWith(label+"："))?.slice(label.length+1).trim()||"";
}
function previewSections(message:PreviewMessage):{heading:string;content:string}[] {
  if(message.outcomeSections?.length)return message.outcomeSections;
  const kind=message.approval;
  if(kind==="report"){
    const title=draftField(message.text,"报告主题")||"未命名报告";
    const scope=draftField(message.text,"统计范围")||"范围尚未确定";
    return [
      {heading:"报告摘要",content:"本报告围绕「"+title+"」展开。当前仅有报告需求和章节规划，尚无经核实的经营数据，因此不能提供销售额、利润或趋势结论。"},
      {heading:"一、研究范围与数据来源",content:"主题："+title+"\n统计范围："+scope+"\n数据来源：未接入或未经核验；正式分析前需确认数据集和统计口径。"},
      {heading:"二、经营概览",content:"待生成：经营指标汇总、同比或环比变化。当前没有可靠指标，暂不绘制图表。"},
      {heading:"三、销售与利润分析",content:"待生成：销售构成、订单、费用、利润、净利率及对应的数据表。"},
      {heading:"四、异常与风险",content:"待生成：基于真实经营数据定位异常、说明影响范围与证据。"},
      {heading:"五、结论和行动建议",content:"待分析完成后填写；任何建议均应对应可追溯的数据和判断依据。"}
    ];
  }
  if(kind==="skill"){
    const goal=draftField(message.text,"技能目标")||"待明确技能目标";
    const resource=draftField(message.text,"关联资源")||"未关联";
    const image=/图片|重构|主图|详情图|图像/.test(goal);
    const profit=/利润|成本|定价|核价/.test(goal);
    const steps=image
      ?["接收原图与目标图片规格，确认商品及颜色变体","识别商品主体和原始素材，标记模糊、缺失或不一致信息","按照确认的尺寸、背景、语言和构图规则重构图片","逐张检查主体完整性、颜色一致性和图片规格","输出重构图片、逐张检查结果与需要人工确认的问题"]
      :profit
      ?["接收售价、采购成本、运费及适用费用项目","检查币种、税费口径、缺失成本与适用平台","按经确认的公式计算利润和利润率","校验异常值并列出无法计算的项目","输出计算表、关键假设和需要复核的数据"]
      :["接收任务输入并校验完整性","读取已明确的业务规则和授权资源","依照确认的操作规则处理内容","按验收标准检查并记录异常","输出结果、执行记录及待人工确认事项"];
    return [
      {heading:"一、技能目标与适用场景",content:goal+"\n适用范围：以用户确认的需求为准。"},
      {heading:"二、输入参数",content:image?"原始图片（必填）；目标尺寸、背景、语言、变体与输出数量（待确认）。":profit?"售价、成本、费用、币种与计算口径（待确认）。":"任务输入、所需资料、输出格式和触发条件（待补充）。"},
      {heading:"三、执行流程（待审核草案）",content:steps.map((step,i)=>String(i+1)+". "+step).join("\n")},
      {heading:"四、关联资源与权限",content:"当前关联："+resource+"\n调用前需要核对资源实际可用性和访问授权。"},
      {heading:"五、输出及验收规则",content:image?"输出：逐张重构图片和检查结果；验收：图片规格、主体完整、商品颜色及变体一致。":profit?"输出：明细计算表、利润率及假设；验收：数据完整、计算口径一致、可复算。":"输出：结构化处理结果、异常清单及执行记录；具体验收阈值仍需确认。"},
      {heading:"六、异常与执行边界",content:"缺少关键输入或必要权限时中止相应操作并请求确认。此处展示的是可审核的流程草案，并非已接入的自动执行程序。"}
    ];
  }
  const title=draftField(message.text,"主题")||"未命名知识条目";
  return [
    {heading:"知识条目",content:title},
    {heading:"正文内容",content:"当前只收到知识整理主题，尚未提供经过核验的知识正文。请补充资料或原文后再整理具体条目。"},
    {heading:"引用资料",content:draftField(message.text,"引用资料")||"未提供来源"},
    {heading:"检索与引用方式",content:"保存后可在知识库管理并供后续会话引用；来源、适用范围和版本需随实际资料补全。"}
  ];
}

/** Reviewable local work products; these never claim AI or external-source execution. */
function createLocalReviewDraft(kind:ApprovalKind,prompt:string,resources:string[],stores:string[]):OutcomeSection[]|null{
 const baseTitle=prompt.split(/\r?\n/)[0].replace(/^(?:主题|技能目标|报告主题|整理主题)[:：]\s*/,"").trim().slice(0,80)||"未命名内容";
 const title=kind==="knowledge"&&/亚马逊.*运营规则/.test(prompt)?"亚马逊平台运营规则":kind==="knowledge"&&/美国市场.*杯子.*品牌/.test(prompt)?"美国市场杯子品牌":kind==="skill"&&/亚马逊.*轮播图/.test(prompt)?"亚马逊高转化轮播图技能":kind==="skill"&&/亚马逊.*标题/.test(prompt)?"亚马逊高质量标题技能":baseTitle;
 const original=prompt.match(/(?:资料原文|规则原文|原始资料)[:：]([\s\S]*)/)?.[1]?.trim();
 if(kind==="knowledge"&&/亚马逊平台运营规则/.test(prompt))return [
 {heading:title,content:"亚马逊美国站卖家运营规则·待核实知识草案"},
 {heading:"一、商品刊登",content:"检查类目、品牌、产品身份信息、标题、变体关系与必填属性；实际字段取决于商品类目。"},
 {heading:"二、商品图片",content:"核查主图背景、展示比例、附图内容及对应类目要求；不可直接把演示规则视为官方现行政策。"},
 {heading:"三、价格与库存",content:"检查定价、促销、可售库存及履约方式；不要发布未经确认的库存和价格。"},
 {heading:"四、履约与合规",content:"按订单履约模式核对发货承诺、商品合规与账号风险。"},
 {heading:"资料来源与审核",content:"演示知识初稿，尚未自动检索核实亚马逊官方政策。正式使用前需补充 Seller Central 对应规则链接、更新时间及适用类目。"}
 ];
 if(kind==="knowledge"&&/美国市场.*杯子.*品牌/.test(prompt))return [
 {heading:title,content:"美国杯子品牌研究·可编辑知识草案"},
 {heading:"品牌研究清单",content:"待调查品牌样例：Stanley、YETI、Hydro Flask、Owala。上述为常见品牌研究对象，并非销量排名或实时热门榜。"},
 {heading:"产品分类",content:"保温杯、随行杯、咖啡杯、水杯。记录材质、容量、保温形式与目标用途。"},
 {heading:"品牌对比维度",content:"品牌名称｜主要品类｜容量｜可验证售价｜目标消费者｜差异化卖点｜资料来源。"},
 {heading:"验证与维护",content:"尚未联网抓取各品牌最新售价或销量；保存后可补充官方品牌产品页、在售价格、采集日期与竞品图。"}
 ];
 if(kind==="knowledge"){
  const pod=/pod|印花|主图|详情图|图片|卫衣|短袖/i.test(prompt);
  const store=/店铺|shein|经营|销售|订单/i.test(prompt);
  const steps=pod?[
    "确认目标产品、颜色、尺码与目标站点",
    "检查主图、详情图、素材及变体之间的对应关系",
    "依照已确认的图片规格检查背景、语言与内容一致性",
    "将不符合要求的内容退回处理，保留审核记录"
  ]:store?[
    "确定要分析的店铺及统计时间范围",
    "汇总曝光、点击、订单及销售指标",
    "对比不同周期并找出需要关注的商品或异常",
    "形成改进建议并记录后续复盘结果"
  ]:[
    "确定使用场景及资料范围",
    "按主题整理规则、步骤与注意事项",
    "记录引用来源及维护责任",
    "使用时根据实际业务条件复核"
  ];
  return [{heading:title,content:"知识条目草案 · 交互演示"},
  {heading:"适用场景",content:"围绕「"+title+"」提供可以复用的操作规范。"},
  {heading:"操作步骤",content:steps.map((step,index)=>(index+1)+". "+step).join("\n")},
  {heading:"原始资料及引用",content:original?"本次用户提供：\n"+original.slice(0,5000):"根据用户描述生成演示规范；未引用或验证外部平台政策。"+(resources.length?"\n已选资源："+resources.join("、"):"")},
  {heading:"使用与维护",content:"保存后可在我的知识库查看、引用和更新；正式业务使用前应核对平台规则版本。"}];
 }
 if(kind==="skill"&&/亚马逊.*轮播图/.test(prompt))return [
 {heading:"技能目标",content:"将已有商品的真实卖点整理成可审核的亚马逊商品图方案。"},
 {heading:"输入与引用",content:"需要商品名称、产品图片、实际尺寸、核心卖点和目标类目。引用资源："+(resources.join("、")||"未指定")+"。"},
 {heading:"执行步骤",content:"1. 核对商品图片与真实属性。\\n2. 策划主图（商品主体展示）。\\n3. 策划功能/使用场景/尺寸/细节等附图。\\n4. 为每张附图编写英文制作说明。\\n5. 检查类目图片规则并提交审核。"},
 {heading:"示例输出",content:"主图：白底展示商品。附图2：核心优势。附图3：真实使用场景。附图4：尺寸标注。附图5：材质或细节。附图6：包装与配件（如确有）。以上是策划方案，不是已经生成的图片。"},
 {heading:"验收标准",content:"每张图的产品型号、卖点与原始资料一致；不保证实际转化率。"}
 ];
 if(kind==="skill"&&/亚马逊.*标题/.test(prompt))return [
 {heading:"技能目标",content:"结合商品真实属性生成亚马逊美国站英文商品标题。"},
 {heading:"输入参数",content:"品牌（如有）、品类、材质、颜色、规格、目标人群、主要卖点和原始标题。"},
 {heading:"执行步骤",content:"1. 从原始商品资料提取已验证属性。\\n2. 选择与品类相关的关键词。\\n3. 以自然英文组织标题并去除重复。\\n4. 核对类目字符与合规要求。\\n5. 输出原标题、优化标题、修改理由和待核实字段。"},
 {heading:"验收标准",content:"不虚构材质、认证或功能；保留原始标题供比对；由商家确认后再用于刊登。"}
 ];
 if(kind==="skill")return previewSections({id:0,role:"assistant",text:"技能目标："+title+"\n关联资源："+(resources.join("、")||"未关联"),approval:"skill"});
 if(kind==="report"&&/美国热门印花元素/.test(prompt))return [
 {heading:title,content:"美国POD印花选题研究·交互演示报告；不含未经证实的热度排名"},
 {heading:"一、研究范围",content:"目标市场：美国。商品类型：印花T恤和卫衣。细分主题：宠物、节日、兴趣爱好、个性化文字。"},
 {heading:"二、选题候选",content:"宠物：猫狗与宠物主人情感表达；节日：季节性礼物和节庆主题；爱好：露营、园艺、运动；文字：姓名、日期、个性化短句。以上仅为创意方向，不代表已验证热门销量。"},
 {heading:"三、素材筛选",content:"按目标人群、设计差异化、印花工艺、文字版权及商标风险整理候选元素，排除未经许可的品牌标识与版权图案。"},
 {heading:"四、需要验证的数据",content:"趋势证据、搜索量、在售竞品、上架时间、价格及来源链接目前待采集。"},
 {heading:"五、下一步",content:"选择2—3个主题制作印花草稿，先过印花审核，再考虑产品图与上架。"}
 ];
 if(kind==="report"&&/家具热销价格区间/.test(prompt))return [
 {heading:title,content:"美国家具选品价格研究·交互演示报告；未接入真实销量或售价"},
 {heading:"一、研究品类",content:"沙发、餐桌、书桌、收纳家具。统一货币为美元，记录容量/尺寸、材质与配送条件。"},
 {heading:"二、价格采集表",content:"品类｜商品名称｜品牌｜售价USD｜配送费｜规格｜销售渠道｜来源链接｜采集日期。待采集真实在售样本后填入数据。"},
 {heading:"三、区间统计方法",content:"每个品类按可核对样本计算最低价、四分位区间、中位数和最高价，并单独标记促销价和运费。"},
 {heading:"四、热销判定",content:"仅凭在售标价不能认定热销；必须结合可信销量、榜单或销售排名证据。未取得证据前只展示在售价格范围。"},
 {heading:"五、选品建议",content:"优先比较同规格商品的到手价、运输成本和售后风险，再筛选有利润空间的候选品。"}
 ];
 return [{heading:title,content:"完整交互演示报告 · 业务数值均为示意，不代表已执行统计"},
  {heading:"一、目标与分析范围",content:"需求："+prompt.slice(0,3000)+"\n关联店铺："+(stores.join("、")||"演示店铺范围")+"\n引用资源："+(resources.join("、")||"当前会话")},
  {heading:"二、关键指标看板",content:"演示指标：曝光量、点击量、点击率、订单数、销售额、商品数量。\n交互演示中展示指标结构及其关系，正式数据由有权限的店铺数据源提供。"},
  {heading:"三、商品与经营诊断",content:"优先关注曝光较高但点击偏低、点击较高但转化偏低、以及刊登状态异常的商品。\n可从店铺商品或经营预警进入详情，在任务中心创建针对性处理任务。"},
  {heading:"四、行动计划",content:"1. 核对目标店铺与时间范围。\n2. 按点击率和订单表现整理重点商品。\n3. 为需要处理的商品创建待确认任务。\n4. 在下一周期复盘处理结果。"},
  {heading:"五、结论与下一步",content:"本次展示报告的章节、关联和保存体验，不虚构经营指标。保存后可在「我的报告」查看，并关联至现有项目。"}];
}

/** Deterministic conversational UX rehearsal. No external AI, orders or analytics are executed. */
function conversationDemoReply(input:string, history:PreviewMessage[]):string {
 const recent=history.filter(item=>item.role==="user").slice(-5).map(item=>item.text).join(" ");
 const context=(recent+" "+input).toLowerCase();
 const topic=/pod|印花|卫衣|t恤|短袖|图片/.test(context)?"POD 商品":/店铺|shein|运营|经营|销量|订单|销售|曝光|点击/.test(context)?"SHEIN 店铺":/项目/.test(context)?"项目":"当前业务";
 const prefix="【交互模拟 · 非真实业务结果】\n";
 const cockpit=history.find(m=>m.role==="user"&&m.cockpitAdvice)?.cockpitAdvice;
 if(cockpit&&!/另一家|换一家|第二家|其他店/.test(input))return cockpitAdviceDiscussion(cockpit,input,history.filter(m=>m.role==="user"&&!m.cockpitAdvice).at(-1)?.text);
 if(/(英文卖点|英文商品卖点|英文商品介绍)/.test(input)&&/(T恤|短袖|纯棉)/i.test(input))
  return prefix+"已根据你提供的纯棉、圆领、黑白两色信息生成一版英文卖点：\n\n\"A versatile cotton crew-neck T-shirt designed for effortless everyday styling. Available in classic black and white, it pairs easily with jeans, shorts, or layered outfits. A simple wardrobe essential for casual days.\"\n\n已使用信息：棉质、圆领、黑白色。尚未确认成分百分比、版型和洗护说明，正式刊登时请核对商品标签。你可以继续让我改成更简短或更偏美式口语的版本。";
 if(/(点击.*(没|少).*订单|有曝光和点击.*订单|点击.*不出单)/.test(input))
  return prefix+"建议先按这个顺序排查：\n1. 看数据：确认点击量和订单量对应的是同一店铺、同一周期；样本过小时先积累数据。\n2. 看价格：与相近面料、规格的竞品对比到手价（含运费）。\n3. 看主图：标题承诺与主图、颜色是否一致，是否清晰展示款式。\n4. 看详情：尺码表、材质、配送时间、退换规则是否清楚。\n5. 看商品状态：是否缺货、不可配送或变体异常。\n\n这里是排查方法，不是已经读取你的店铺数据；可进一步指定店铺和商品做核对。";
 if(/^(你好|您好|嗨|hi|hello|在吗|你是谁|你能帮我做什么|介绍一下)/i.test(input.trim()))
  return "你好！我是硕米智能引擎的 AI 助手。在这里你可以自由交流，也可以让我协助分析店铺、梳理商品问题、制定计划、发起任务、整理知识、生成报告。\n\n例如，你可以说「分析最近7天的店铺经营情况」。我们可以在这个会话中一步步继续。";
 if(/第二家|另一家|那家|第二个|换一家|其他店/.test(input))
  return prefix+"明白，我们把分析对象切换到另一家有权限的店铺。\n\n演示分析会包含：经营概览、曝光与点击变化、订单趋势、异常商品和建议动作。当前只演示切换对象与连续对话，不填入虚构经营数字。\n\n你可以继续问「哪几个商品值得优先优化？」";
 if(/报告|总结|汇总|周报|月报/.test(input))
  return prefix+"我根据当前对话整理了一份「"+topic+"经营分析报告」的演示结构：\n1. 分析范围与目标\n2. 核心经营指标\n3. 商品与订单表现\n4. 异常与原因分析\n5. 优先行动建议\n\n这是会话内预览。需要保存到「我的报告」时，可选择右侧「加入我的报告」，确认后会生成可管理的演示报告。";
 if(/定时|每隔|每天|每周|每月|提醒|周期/.test(input))
  return prefix+"可以安排定时检查「"+topic+"」。\n\n建议配置：执行内容、频率、执行时间、关联店铺以及异常后的处理方式。\n\n你可以选择右侧「执行定时任务」进入计划确认；不会在未授权或未接入调度器时假装后台已经执行。";
 if(/任务|执行|处理|检查|优化|修复/.test(input))
  return prefix+"我把你的需求理解为「"+input.trim().slice(0,90)+"」。\n\n建议执行流程：\n1. 确定目标和业务范围\n2. 选取相关商品或店铺\n3. 检查问题并整理处理清单\n4. 由你确认处理动作\n5. 在任务中心跟踪结果\n\n如需创建可追踪的任务，请切换右侧「发起任务」，系统会给你确认页。";
 if(/知识库|知识|规范|规则|资料/.test(input))
  return prefix+"可以把这段内容整理为知识条目。建议包括：适用平台、业务场景、操作规则、示例、来源与更新记录。\n\n要把条目保存并在以后引用，请选择右侧「加入我的知识库」继续审核和保存。";
 if(/技能|流程模板|复用|自动化方法/.test(input))
  return prefix+"这项流程可以沉淀为可复用技能。\n\n演示定义会包括输入参数、执行步骤、输出格式、异常处理和人工确认节点。选择右侧「保存为我的技能」后，可以预览并保存到技能库。";
 if(/项目|里程碑|阶段计划/.test(input))
  return prefix+"可以围绕「"+topic+"」组织持续工作：先确认项目目标，再分阶段拆分任务、引用知识与技能，最终汇总报告。\n\n你可以通过右侧「加入我的项目」选择已有项目或创建新项目，后续任务与报告会关联对应项目。";
 if(/分析|怎么样|情况|趋势|数据|表现|利润|销量|曝光|点击|订单/.test(input))
  return prefix+"我理解你想分析「"+topic+"」的表现。\n\n本次演示分析结构：\n• 经营概览：销售、订单、曝光、点击\n• 变化判断：与前一周期比较\n• 商品诊断：找出需要关注的商品\n• 行动建议：优先优化主图、标题及转化环节\n\n这里展示分析思路，不代表已读取店铺数据。你可以接着问「第二家店呢？」或「把分析生成报告」。";
 return prefix+"收到你的想法：「"+input.trim().slice(0,140)+"」。\n\n我们可以继续在当前会话讨论。我会先围绕你的目标梳理关键步骤、可选方案和下一步操作。你可以继续补充要求，或告诉我「帮我分析」「发起任务」「生成报告」，看看不同的交互流程。";
}

/** Prefill an editable prompt for both current and historical referenced resources. */
function referencedResourceDraft(organizationId:string,memberId:string):string {
 if(typeof window==="undefined")return "";
 const q=new URLSearchParams(window.location.hash.split("?").slice(1).join("?"));
 const resources=[
  {kind:"knowledge" as const,mode:"knowledgeMode",id:"knowledgeId",name:"knowledgeName",version:"knowledgeVersion",label:"知识库"},
  {kind:"skill" as const,mode:"skillMode",id:"skillId",name:"skillName",version:"skillVersion",label:"技能"},
  {kind:"report" as const,mode:"reportMode",id:"reportId",name:"reportName",version:"reportVersion",label:"报告"}
 ];
 for(const source of resources){
  if(q.get(source.mode)!=="reference")continue;
  const id=q.get(source.id)||"";
  const name=q.get(source.name)||(source.kind==="skill"?q.get("skill"):"")||"";
  const item=source.kind==="knowledge"?readKnowledgeState(organizationId,memberId).items.find(row=>row.id===id||row.name===name):source.kind==="skill"?readPersonalPreviewSkills(organizationId,memberId).find(row=>row.id===id||row.name===id||row.name===name):readPreviewReports(organizationId,memberId).reports.find(row=>row.id===id||row.title===name);
  const requestedVersion=q.get(source.version);
  if(requestedVersion&&!/^\d+$/.test(requestedVersion))return "";
  const version=requestedVersion?Number(requestedVersion):item?.version||1;
  const revision=requestedVersion?item?.versions?.find(row=>row.version===version&&!row.deletedAt):undefined;
  if(requestedVersion&&!revision)return "我想引用"+source.label+"「"+(name||id)+"」的 V"+version+"，但指定版本目前不可用，请帮我核对版本后继续。";
  const title=revision?.name||(item&&("name" in item?item.name:item.title))||name||id;
  const definition=requestedVersion?revision?.definition:item?.definition;
  const summary=requestedVersion?revision?.description||"":(item&&("description" in item?item.description:item.summary))||"";
  const content=definition?.fields?.length?definition.fields.map(field=>field.label+"：\n"+field.value).join("\n\n"):summary;
  const preview=(content.trim()||(source.kind==="skill"?officialSkills.find(skill=>skill[0]===title)?.[1]||"":"")).slice(0,1200);
  if(source.kind==="knowledge")return "请引用我的知识库《"+title+"》（V"+version+"），以其中适用的规则和资料为依据，帮助我解决接下来的业务问题。引用前先核对适用范围、来源和版本，不能把演示数据当作真实数据。\n\n已选知识内容：\n"+(preview||"尚无内容，请先核对知识库。")+"\n\n我的具体需求：";
  if(source.kind==="skill")return "请使用我的技能《"+title+"》（V"+version+"）来处理接下来的业务需求。请按照技能的输入要求、执行步骤和输出格式工作，缺少必要商品、店铺或数据时先列出需补充的信息，不要自动声称任务已执行。\n\n已选技能定义：\n"+(preview||"尚无技能定义，请先核对技能库。")+"\n\n我要执行的具体任务：";
  return "请引用我的报告《"+title+"》（V"+version+"），基于报告现有结论继续分析、复盘或修订。区分已核验事实、模拟数据及待补充证据，保留报告来源和版本信息。\n\n报告摘要与内容：\n"+(preview||"尚无报告正文，请先核对报告。")+"\n\n我希望你接下来完成：";
 }
 return "";
}
export function ChatNewPreview({organizationId="SM-ENT-000001",memberId="admin"}:Props){
 return <ListingRepositoryReadBoundary organizationId={organizationId} memberId={memberId}>{observedTasks=><ChatNewPreviewContent key={JSON.stringify([organizationId,memberId])} organizationId={organizationId} memberId={memberId} observedTasks={observedTasks}/>}</ListingRepositoryReadBoundary>;
}
function ChatNewPreviewContent({ organizationId="SM-ENT-000001",memberId="admin",observedTasks }: Props&{observedTasks?:readonly ShowcaseUploadTask[]}) {
  const [projectEntry]=useState(()=>{const q=new URLSearchParams(typeof window==="undefined"?"":window.location.hash.split("?").slice(1).join("?"));const id=q.get("projectId");const template=readProjectTemplates().find(t=>t.name===q.get("projectTemplate"));const project=readPreviewProjects(organizationId,memberId).find(p=>p.id===id&&p.status!=="已归档");return {mode:q.get("projectMode"),template,project}});
  const [chatSourceEntry]=useState(()=>{
    const q=chatHashParams();if(!q.has("conversationId")&&!q.has("messageId"))return null;
    const conversationId=q.get("conversationId"),rawMessage=q.get("messageId");
    const messageId=rawMessage&&/^[1-9]\d*$/.test(rawMessage)?Number(rawMessage):undefined;
    const snapshot=conversationId&&(!q.has("messageId")||messageId!==undefined)&&readChatHistorySnapshot(organizationId,memberId,conversationId,messageId);
    return {snapshot:snapshot||undefined,messageId};
  });
  const [initialChat]=useState(()=>{const key=chatStorageKey(organizationId,memberId);if(!chatSourceEntry)return readChatState(key,organizationId,memberId);return chatSourceEntry.snapshot as SavedChat|undefined;});
  const [cockpitToken]=useState(()=>new URLSearchParams(typeof window==="undefined"?"":window.location.hash.split("?").slice(1).join("?")).get("cockpitAdvice")||"");
  const [cockpitSource]=useState(()=>cockpitToken?readCockpitAdvice(organizationId,memberId,cockpitToken):null);
  const cockpitFresh=!!cockpitToken&&initialChat?.id!==cockpitToken;
  const [evaluationEntry]=useState(()=>{const q=new URLSearchParams(typeof window==="undefined"?"":window.location.hash.split("?").slice(1).join("?"));const id=q.get("evaluationTaskId"),key=q.get("evaluationNeedKey");if(!id||!key)return null;const task=readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks).find(t=>t.id===id&&!t.archivedAt&&t.state!=="completed");const need=task?openEvaluationNeed(task,key,readChatResourceCatalog(organizationId,memberId,[],observedTasks),readDemoStoreBindings(organizationId).filter(store=>memberId==="admin"||store.ownerMemberId===memberId),readBusinessSourceRecords(organizationId,memberId,observedTasks)):undefined;if(need&&!["knowledge","skill","report"].includes(need.kind))return null;return task&&need?{taskId:task.id,need,draft:"请为任务《"+task.name+"》"+(need.kind==="skill"?"定制技能":need.kind==="knowledge"?"创建知识库":"生成参考报告")+"《"+need.name+"》。\n任务原始要求："+task.description+"\n业务范围："+task.scope+"\n需满足："+need.reason+"\n请明确适用范围、输入、来源及限制，不修改原任务目标；额外约束："}:null});
 const [projectEvaluationEntry]=useState(()=>{const q=new URLSearchParams(typeof window==="undefined"?"":window.location.hash.split("?").slice(1).join("?"));const id=q.get("evaluationProjectId"),key=q.get("evaluationNeedKey");if(!id||!key)return null;const p=readPreviewProjects(organizationId,memberId).find(row=>row.id===id&&!row.started&&row.status!=="已归档"&&row.status!=="已完成"&&row.lifecycle!=="stopped");const need=p?.evaluationNeeds?.find(n=>n.key===key&&["knowledge","skill","report"].includes(n.kind));return p&&need?{projectId:p.id,need,draft:"请为项目《"+p.name+"》"+(need.kind==="skill"?"定制技能":need.kind==="knowledge"?"创建知识库":"生成参考报告")+"《"+need.name+"》。\n项目目标："+p.goal+"\n业务范围："+p.scope+"\n相关任务："+(p.stages??[]).map(s=>s.title+"："+s.detail).join("；")+"\n具体要求："+need.reason+"\n请明确适用范围、输入、来源及限制。额外约束："}:null});
 const [automaticEvaluation]=useState(()=>new URLSearchParams(typeof window==="undefined"?"":window.location.hash.split("?").slice(1).join("?")).get("evaluationAuto")==="1");
 const evaluationTarget:EvaluationGenerationTarget|undefined=evaluationEntry?{owner:"task",id:evaluationEntry.taskId,needKey:evaluationEntry.need.key}:projectEvaluationEntry?{owner:"project",id:projectEvaluationEntry.projectId,needKey:projectEvaluationEntry.need.key}:undefined;
 const [referenceEntry]=useState(()=>{const q=new URLSearchParams(typeof window==="undefined"?"":window.location.hash.split("?").slice(1).join("?"));return cockpitFresh||Boolean(evaluationEntry||projectEvaluationEntry)||["knowledge","skill","report"].some(kind=>q.get(kind+"Mode")==="reference")});
 const [versionReference]=useState(()=>{const q=new URLSearchParams(typeof window==="undefined"?"":window.location.hash.split("?").slice(1).join("?"));return (["knowledge","skill","report"] as const).map(kind=>({kind,id:q.get(kind+"Id"),version:q.get(kind+"Version")})).find(row=>q.get(row.kind+"Mode")==="reference"&&row.id&&row.version)||null});
  const [explicitEntry]=useState(()=>{const q=new URLSearchParams(typeof window==="undefined"?"":window.location.hash.split("?").slice(1).join("?"));return cockpitFresh||["projectMode","projectId","skillMode","taskMode","knowledgeMode","reportMode"].some(k=>q.has(k))});
  const resumed=explicitEntry?null:initialChat;
  const [resourceEdit,setResourceEdit]=useState<ResourceEditTarget|null>(()=>explicitEntry?readResourceEdit(organizationId,memberId,new URLSearchParams(typeof window==="undefined"?"":window.location.hash.split("?").slice(1).join("?"))):initialChat?.resourceEdit??null);
  const [resourceEditSaved,setResourceEditSaved]=useState(false);
  const editModeIndex=resourceEdit?.kind==="knowledge"?3:resourceEdit?.kind==="skill"?4:5;
  const [conversationId,setConversationId]=useState(()=>cockpitFresh?cockpitToken:referenceEntry||resourceEdit&&explicitEntry?crypto.randomUUID():initialChat?.id||crypto.randomUUID());
  const [linkedProjectId,setLinkedProjectId]=useState(referenceEntry||resourceEdit||["copy","rerun"].includes(projectEntry.mode??"")?"":projectEntry.project?.id||initialChat?.projectId||"");
  const [projectName,setProjectName]=useState(projectEntry.project&&["copy","rerun"].includes(projectEntry.mode??"")?(projectEntry.mode==="copy"?projectEntry.project.name+"（副本）":projectEntry.project.name+" · 再次执行"):projectEntry.project?.name||projectEntry.template?.name||resumed?.projectName||"");
  const [existingProjectId,setExistingProjectId]=useState(["copy","rerun"].includes(projectEntry.mode??"")?"":projectEntry.project?.id||resumed?.existingProjectId||"");
  const [skillEntry] = useState(()=>{const query=new URLSearchParams(typeof window==="undefined"?"":window.location.hash.split("?").slice(1).join("?"));const mode=query.get("skillMode");const name=query.get("skill")||query.get("skillName")||"";const id=query.get("skillId")||"";return {mode,name,id}});
  const [taskEntry] = useState(()=>new URLSearchParams(typeof window==="undefined"?"":window.location.hash.split("?").slice(1).join("?")).get("taskMode"));
  const [knowledgeEntry] = useState(()=>new URLSearchParams(typeof window==="undefined"?"":window.location.hash.split("?").slice(1).join("?")).get("knowledgeMode"));
  const [reportEntry] = useState(()=>new URLSearchParams(typeof window==="undefined"?"":window.location.hash.split("?").slice(1).join("?")).get("reportMode"));
  const [modeIndex, setModeIndex] = useState(resourceEdit?0:taskEntry==="task"?6:taskEntry==="scheduled"?1:reportEntry==="create"?5:knowledgeEntry==="create"?3:(["create","plan","copy","rerun"].includes(projectEntry.mode??""))?2:skillEntry.mode==="create"||skillEntry.mode==="edit"?4:typeof resumed?.modeIndex==="number"&&Number.isInteger(resumed.modeIndex)&&resumed.modeIndex>=0&&resumed.modeIndex<modes.length?resumed.modeIndex:0);
  const [draft, setDraft] = useState(resourceEdit&&explicitEntry?"":evaluationEntry?.draft??projectEvaluationEntry?.draft??(skillEntry.mode==="edit"&&readPersonalPreviewSkills(organizationId,memberId).some(s=>s.name===skillEntry.name)?"编辑技能："+skillEntry.name:projectEntry.template?(projectEntry.template.releaseId?[projectEntry.template.description,projectEntry.template.milestones.length?"执行步骤："+projectEntry.template.milestones.map((m,i)=>(i+1)+"、"+m).join("\n"):""].filter(Boolean).join("\n\n"):projectEntry.template.description):projectEntry.project?(projectEntry.mode==="plan"?"请根据项目目标重新规划任务顺序与所需资源："+projectEntry.project.goal:["copy","rerun"].includes(projectEntry.mode??"")?"": "继续推进："+projectEntry.project.name):referencedResourceDraft(organizationId,memberId)||resumed?.draft||""));

  const [planningGoal,setPlanningGoal]=useState(["plan","copy","rerun"].includes(projectEntry.mode??"")?projectEntry.project?.goal||"":resumed?.planningGoal||(resumed?.confirmation?resumed?.draft:"")||"");
  const planningText=planningGoal||draft;
  const [planningSourceMessageId,setPlanningSourceMessageId]=useState<number|undefined>(resumed?.planningSourceMessageId);
  const [naturalIntentPlan,setNaturalIntentPlan]=useState(Boolean(resumed?.naturalIntentPlan));
  const [productHandoffPlan,setProductHandoffPlan]=useState(Boolean(resumed?.productHandoffPlan||projectEntry.project?.template===localProductHandoffName));
  const [projectStoreScope,setProjectStoreScope]=useState<"none"|"required"|undefined>(resumed?.projectStoreScope??(projectEntry.project as {storeScope?:"none"|"required"}|undefined)?.storeScope);
  const [taskTitle,setTaskTitle]=useState(resumed?.taskTitle??"");
  const [scheduledName,setScheduledName]=useState("");
  const [summaryNameEditing,setSummaryNameEditing]=useState(false);
  const [scheduleReview,setScheduleReview]=useState<{fingerprint:string;issues:string[];suggestion:string|null}|null>(null);
  const [taskSteps,setTaskSteps]=useState<string[]>(resumed?.taskSteps??[]);
  const [scheduledSteps,setScheduledSteps]=useState<string[]|null>(null);
  const [projectEditingStep,setProjectEditingStep]=useState<number|null>(null);
  const [projectNameEditing,setProjectNameEditing]=useState(false);
  const [projectPlanCheck,setProjectPlanCheck]=useState<{fingerprint:string;issues:string[];suggestion:string|null}|null>(null);
 const lockedOriginalTasks=projectEntry.mode==="plan"&&projectEntry.project?.started?editableProjectTasks(readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks),projectEntry.project.id):[];
  const [projectSteps,setProjectSteps]=useState<PreviewChatProjectStep[]|null>(()=>["plan","copy","rerun"].includes(projectEntry.mode??"")&&projectEntry.project?(projectEntry.project.started?readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks).filter(task=>task.projectId===projectEntry.project!.id&&task.state!=="scheduled").map(task=>({title:task.name,detail:task.description,period:"按顺序",...stageOutputFields({output:(task as {projectOutput?:unknown}).projectOutput,expectedOutcome:(task as {expectedOutcome?:unknown}).expectedOutcome})})):(projectEntry.project.stages??[]).map(stage=>({title:stage.title,detail:stage.detail,period:"按顺序",...stageOutputFields(stage)}))):resumed?.projectSteps??null);
  const [taskProjectChoice,setTaskProjectChoice]=useState(projectEntry.project?.id||"");
  const [taskStepOverrides,setTaskStepOverrides]=useState<Record<number,string[]>>({});
  const [taskEditingResourceStep,setTaskEditingResourceStep]=useState<number|null>(null);
  const [taskExpandedResources,setTaskExpandedResources]=useState<number|null>(null);
  const [taskResourceDraftTokens,setTaskResourceDraftTokens]=useState<string[]>([]);
  const [taskOptimization,setTaskOptimization]=useState<{fingerprint:string;issues:string[];proposed:string[]}|null>(null);
  const localTaskScenario=/亚马逊.*标题|优化5款.*标题|英文优化标题/i.test(planningText)?"amazon-title":/亚马逊.*轮播图|逐张图片制作方案/i.test(planningText)?"amazon-gallery":undefined;
  const taskDraftSteps=taskSteps.length?taskSteps:(defaultLocalProductSteps(localTaskScenario)??(/POD|印花|产品图/i.test(planningText)?["核对产品及SKU","生成或核查图片","提交原业务模块审核"]:["读取所选业务资料","整理具体处理结果","核对成果并提交审核"]));
  const schedulePlannedSteps=scheduledSteps??(/价格|竞品|监控/.test(planningText)?["读取已有商品或竞品数据","检查变化并整理结果","保存记录并通知确认"]:/印花|趋势|调研/.test(planningText)?["读取已关联资料","整理可核实的变化与结论","保存结果并通知用户"]:["读取已授权业务数据","执行指定检查或处理","保存结果与异常记录"]);
  const [drawer, setDrawer] = useState<"resources" | "stores" | null>(null);
  const [resourceTab, setResourceTab] = useState("我的数据");
  const [deliveredDatasets,setDeliveredDatasets]=useState<Awaited<ReturnType<typeof loadChatDeliveredDatasets>>>([]);
  const [datasetNotice,setDatasetNotice]=useState("");
  const [,refreshResources]=useState(0);
  useEffect(()=>{const events=["focus","storage","shuomi-skills-changed","shuomi-knowledge-changed","shuomi-projects-changed","shuomi-reports-changed","shuomi:demo-agent-state-updated","shuomi:agent-preview-templates-changed","shuomi:showcase-tools-changed","shuomi:ecology-catalog-changed","shuomi:demo-batches-updated","shuomi:own-products-updated","shuomi:optimized-datasets-changed"];const update=()=>refreshResources(v=>v+1);events.forEach(event=>window.addEventListener(event,update));return()=>events.forEach(event=>window.removeEventListener(event,update));},[]);
  useEffect(()=>{const controller=new AbortController();setDeliveredDatasets([]);setDatasetNotice("正在读取已交付数据集…");void loadChatDeliveredDatasets(organizationId,memberId,controller.signal).then(rows=>{if(!controller.signal.aborted){setDeliveredDatasets(rows);setDatasetNotice("")}}).catch(()=>{if(!controller.signal.aborted)setDatasetNotice("正式数据集服务暂不可读；本地已保存资源仍可引用。")});return()=>controller.abort();},[organizationId,memberId]);
  const [scheduleFrequency, setScheduleFrequency] = useState(resumed?.scheduleFrequency||"weekly");
  const [scheduleTime, setScheduleTime] = useState(resumed?.scheduleTime||"09:00");
  const [scheduleWeekday, setScheduleWeekday] = useState(resumed?.scheduleWeekday||"1");
  const [scheduleMonthday, setScheduleMonthday] = useState(resumed?.scheduleMonthday||"1");
  const [selectedResources, setSelectedResources] = useState<string[]>(()=>{const params=new URLSearchParams(typeof window==="undefined"?"":window.location.hash.split("?").slice(1).join("?"));const linkedKnowledge=params.get("knowledgeMode")==="reference"?params.get("knowledgeName"):null;const knowledgeId=params.get("knowledgeId");const matchingKnowledge=knowledgeId?readKnowledgeState(organizationId,memberId).items.find(item=>item.id===knowledgeId):null;const matchingSkill=skillEntry.id?readPersonalPreviewSkills(organizationId,memberId).find(item=>item.id===skillEntry.id||item.name===skillEntry.id):null;const reportId=params.get("reportMode")==="reference"?params.get("reportId"):null;const matchingReport=reportId?readPreviewReports(organizationId,memberId).reports.find(item=>item.id===reportId):null;return cockpitFresh?[]:resourceEdit?[]:evaluationEntry||projectEvaluationEntry?[]:versionReference?(()=>{const source=versionReference;const prefix=source.kind==="knowledge"?"knowledge-history":source.kind==="skill"?"skill-history":"report-history";const record=readChatResourceCatalog(organizationId,memberId,[],observedTasks).find(row=>row.type===prefix&&row.id.endsWith("@V"+source.version)&&(row.id===source.id+"@V"+source.version||(source.kind==="skill"&&row.id==="personal:"+source.id+"@V"+source.version)));return record?[chatResourceToken(record)]:[]})():["copy","rerun"].includes(projectEntry.mode??"")&&projectEntry.project?(projectEntry.project.links??[]).filter(link=>link.kind!=="store").map(link=>link.label):matchingKnowledge?(()=>{const row=readChatResourceCatalog(organizationId,memberId,[],observedTasks).find(r=>r.type==="knowledge"&&r.id===matchingKnowledge.id);return row?[chatResourceToken(row)]:[matchingKnowledge.name]})():matchingSkill&&skillEntry.mode==="reference"?(()=>{const row=readChatResourceCatalog(organizationId,memberId,[],observedTasks).find(r=>r.type==="personal-skill"&&r.id===matchingSkill.id);return row?[chatResourceToken(row)]:[matchingSkill.name]})():matchingReport?[matchingReport.title]:linkedKnowledge&&readKnowledgeState(organizationId,memberId).items.some(item=>item.name===linkedKnowledge)?[linkedKnowledge]:skillEntry.mode==="reference"&&[...readEnabledPreviewSkills(organizationId,memberId),...readPersonalPreviewSkills(organizationId,memberId).map(s=>s.name)].includes(skillEntry.name)?[skillEntry.name]:projectEntry.project?[projectEntry.project.name]:initialChat?.resources||[]});
  const [selectedStores, setSelectedStores] = useState<string[]>(cockpitFresh?(cockpitSource?[cockpitSource.storeName]:[]):referenceEntry||resourceEdit?[]:projectEntry.project?(projectEntry.project.links??[]).filter(link=>link.kind==="store").map(link=>link.label.split(" · ")[0]):initialChat?.stores||[]);
  const [pendingResources, setPendingResources] = useState<string[]>([]);
  const [pendingStores, setPendingStores] = useState<string[]>([]);
  const [files, setFiles] = useState<string[]>([]);
  const [confirmation, setConfirmation] = useState(["plan","copy","rerun"].includes(projectEntry.mode??"")&&!!projectEntry.project||Boolean(resumed?.confirmation&&(resumed?.planningGoal||resumed?.draft)));
  const [planDetailExpanded,setPlanDetailExpanded]=useState(["plan","copy","rerun"].includes(projectEntry.mode??"")&&!!projectEntry.project);
  const [chatActive, setChatActive] = useState(()=>cockpitFresh?!!cockpitSource:resourceEdit?true:referenceEntry?false:Boolean(initialChat?.chatActive));
  
  const storageKey=chatStorageKey(organizationId,memberId);
  const [messages, setMessages] = useState<PreviewMessage[]>(()=>{const firstId=Date.now();return cockpitFresh?(cockpitSource?[{id:firstId,role:"user",text:cockpitAdvicePrompt(cockpitSource),cockpitAdvice:cockpitSource},{id:firstId+1,role:"assistant",text:cockpitAdviceSummary(cockpitSource),cockpitAdvice:cockpitSource}]:[]):resourceEdit&&explicitEntry?[]:referenceEntry?[]:(initialChat?.messages||[]).filter(m=>m&&typeof m.id==="number"&&(m.role==="user"||m.role==="assistant")&&typeof m.text==="string");});
  const [reserveMessageIds]=useState(()=>createChatMessageIdAllocator(messages));
  const allocateMessageId=(count=1)=>reserveMessageIds(count,messages);

  const [feedback,onAction]=useState(chatSourceEntry&&!chatSourceEntry.snapshot?"没有找到当前企业和成员的原会话或消息。不会打开其他会话。":cockpitFresh&&!cockpitSource?"原经营建议不可读取或店铺权限已变化，请返回运营驾驶舱重新打开。":"");
  const [guideFor,setGuideFor]=useState<number|null>(null);
  const [expandedDraftId,setExpandedDraftId]=useState<number|null>(null);
  const [knowledgeDraftSections,setKnowledgeDraftSections]=useState<OutcomeSection[]|null>(null);
  const [knowledgeDraftTitle,setKnowledgeDraftTitle]=useState("");
  const [knowledgeDraftError,setKnowledgeDraftError]=useState("");
  const [artifactDraft,setArtifactDraft]=useState<ResourceDefinition|null>(null);
  const [confirmDetailsOpen,setConfirmDetailsOpen]=useState(false);
  const [prepareProjectResources,setPrepareProjectResources]=useState(resumed?.prepareProjectResources??false);
  const [projectResourceExcluded,setProjectResourceExcluded]=useState<string[]>(resumed?.projectResourceExcluded||[]);
  const [showExistingProject,setShowExistingProject]=useState(false);
  const [projectResourceDraft,setProjectResourceDraft]=useState<{kind:"knowledge"|"skill";name:string;content:string}|null>(null);
  const [projectResourceDraftNotice,setProjectResourceDraftNotice]=useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const workspaceRef=useRef<HTMLDivElement>(null);
  const [expanded,setExpanded]=useState(false);
  const [reclaimedHeight,setReclaimedHeight]=useState(120);
  const keepChatBottom=useRef(false);
  const toggleExpanded=()=>{
    const thread=threadRef.current;
    keepChatBottom.current=Boolean(thread&&thread.scrollHeight-thread.scrollTop-thread.clientHeight<32);
    if(!expanded){
      const page=workspaceRef.current?.closest<HTMLElement>("[data-chat-page]");
      const intro=page?.querySelector<HTMLElement>("[data-chat-page-intro]");
      if(page&&intro)setReclaimedHeight(Math.ceil(intro.getBoundingClientRect().height+(parseFloat(getComputedStyle(page).rowGap)||0)));
    }
    setExpanded(value=>!value);
  };
  useEffect(()=>{if(keepChatBottom.current&&threadRef.current)threadRef.current.scrollTop=threadRef.current.scrollHeight;keepChatBottom.current=false},[expanded]);
  const mode = modes[modeIndex];
  const modeGuide=guideFor===null?null:modeGuides[guideFor];
  const jobMessages=messages.filter(message=>message.jobId&&message.jobStatus!=="ready"&&message.jobStatus!=="failed"&&message.jobStatus!=="blocked");
  const makeChatSnapshot=(rows:PreviewMessage[])=>({id:conversationId,resourceEdit,messages:recoverChatSubmissionMessages(organizationId,memberId,conversationId,rows.slice(-100)),chatActive,projectId:linkedProjectId||undefined,stores:selectedStores,resources:selectedResources,modeIndex,draft,planningGoal,planningSourceMessageId,naturalIntentPlan,projectStoreScope,productHandoffPlan,confirmation,projectName,projectSteps,taskTitle,taskSteps,existingProjectId,prepareProjectResources,projectResourceExcluded,scheduleFrequency,scheduleTime,scheduleWeekday,scheduleMonthday});
  useEffect(()=>{
    const changed=(event:Event)=>{
      const ref=(event as CustomEvent<ChatSubmissionRef>).detail;
      if(ref?.organizationId!==organizationId||ref.memberId!==memberId||ref.conversationId!==conversationId)return;
      setMessages(rows=>recoverChatSubmissionMessages(organizationId,memberId,conversationId,rows));
    };
    window.addEventListener(chatSubmissionChanged,changed);
    return()=>window.removeEventListener(chatSubmissionChanged,changed);
  },[organizationId,memberId,conversationId]);
  useEffect(()=>{try{
    if(chatSourceEntry&&!chatSourceEntry.snapshot&&!messages.length)return;
    const snapshot=makeChatSnapshot(messages);
    localStorage.setItem(storageKey,JSON.stringify(snapshot));
    const first=messages.find(m=>m.role==="user");
    if(first)recordChatHistory(organizationId,memberId,conversationId,snapshot,first.text.split("\n")[0].slice(0,60),messages.filter(m=>m.role==="user").at(-1)?.text.slice(0,160)||first.text.slice(0,160));
  }catch{/* Browser storage may be disabled. */}},[chatSourceEntry,storageKey,conversationId,resourceEdit,messages,chatActive,linkedProjectId,selectedStores,selectedResources,organizationId,memberId,modeIndex,draft,planningGoal,planningSourceMessageId,naturalIntentPlan,projectStoreScope,productHandoffPlan,confirmation,projectName,projectSteps,taskTitle,taskSteps,existingProjectId,prepareProjectResources,projectResourceExcluded,scheduleFrequency,scheduleTime,scheduleWeekday,scheduleMonthday]);
  // Initialize the first demo only through the explicit Chat action, never on route entry.
  // This preserves task/report/knowledge entry modes and the cleared workspace.
  // A configured service owns the work, and is polled by job id. Closing the dialog
  // does not cancel it; after reload the persisted job ids can be checked again.
  const pollingKey=JSON.stringify(jobMessages.map(m=>({messageId:m.id,jobId:m.jobId!})));
  useEffect(()=>{
    if(!outcomeApi)return;
    const jobs=JSON.parse(pollingKey) as ChatJobRef[];
    if(!jobs.length)return;
    const matches=(m:PreviewMessage,job:ChatJobRef)=>m.id===job.messageId&&m.jobId===job.jobId&&m.jobStatus!=="ready"&&m.jobStatus!=="failed"&&m.jobStatus!=="blocked";
    return startChatJobPolling(jobs,{
      read:async(job,signal)=>{
        const response=await fetch(outcomeApi+"/"+encodeURIComponent(job.jobId),{headers:{"Accept":"application/json"},cache:"no-store",signal});
        if(!response.ok)throw Error("HTTP "+response.status);
        return await response.json() as ChatJobResponse;
      },
      onResult:(job,result)=>{
        if(result.status==="completed"){
          const sections=validSections(result.sections);
          setMessages(current=>current.map(m=>matches(m,job)?{...m,jobStatus:sections?"ready":"failed",outcomeSections:sections||undefined,text:sections?"完整成果已生成，可以打开预览并审核。":"生成服务未返回完整成果，无法确认保存。"}:m));
        }else if(result.status==="failed"){
          setMessages(current=>current.map(m=>matches(m,job)?{...m,jobStatus:"failed",text:"成果生成失败："+(result.error||"请稍后重试。")}:m));
        }else if(result.status==="running"){
          setMessages(current=>current.map(m=>matches(m,job)?{...m,jobStatus:"running",text:"正在生成具体内容。可关闭弹窗，任务由生成服务继续处理。"}:m));
        }
      },
      onUnavailable:job=>setMessages(current=>current.map(m=>matches(m,job)?{...m,text:"暂时无法查询生成任务，仍保留原任务编号，将继续尝试查询。"}:m)),
    });
  },[pollingKey,conversationId,organizationId,memberId]);
  const submittingConversations=useRef(new Set<string>());
  const requestOutcome=async(index:number,request:string,auto=false)=>{
    const kind:ApprovalKind=resourceEdit?.kind??(index===3?"knowledge":index===4?"skill":"report");
    const submissionScope=JSON.stringify([organizationId,memberId,conversationId]);
    if(submittingConversations.current.has(submissionScope)){onAction("正在确认原生成请求是否被服务端接收，请勿重复提交。");return;}
    const submissionIntent:ChatSubmissionIntent={kind,request,resource:resourceEdit?{id:resourceEdit.id,version:resourceEdit.version}:undefined,evaluation:evaluationTarget?{...evaluationTarget}:undefined};
    if(hasUnresolvedChatSubmission(messages,submissionIntent)){onAction("同一请求接收状态尚未确认，请先核对原任务，不重复提交。");return;}
    const id=allocateMessageId(2)+1;
    const title=kind==="skill"?"技能":kind==="report"?"报告":"知识条目";
    const input:PreviewMessage={id:id-1,role:"user",text:request};
    const placeholder:PreviewMessage={id,role:"assistant",resourceEdit:resourceEdit??undefined,artifactTitle:resourceEdit?.draft.title,evaluationTarget,automaticEvaluation:auto,approval:kind,projectId:linkedProjectId||undefined,request,jobStatus:"waiting",text:"已收到"+title+"生成请求，准备提交生成服务。"};
    const preceding=resourceEdit?messages.filter(m=>m.resourceEdit?.id===resourceEdit.id&&m.jobStatus==="ready"&&m.outcomeSections?.length).at(-1):undefined;
    const baseDraft=preceding?.outcomeSections?decodeResourceSections(kind,preceding.artifactTitle||resourceEdit!.draft.title,preceding.outcomeSections):resourceEdit?.draft;
    const pendingRows=[...messages.map(m=>resourceEdit&&m.resourceEdit?.id===resourceEdit.id?{...m,approval:undefined}:m),input,placeholder];
    setMessages(current=>[...current.map(m=>resourceEdit&&m.resourceEdit?.id===resourceEdit.id?{...m,approval:undefined}:m),input,placeholder]);
    setChatActive(true);setDraft("");
    if(resourceEdit&&!outcomeApi){
      setMessages(current=>current.map(m=>m.id===id?{...m,jobStatus:"ready",outcomeSections:baseDraft!.fields.map(f=>({heading:f.label,content:f.value})),text:"已保留完整原稿和本次修改要求。当前为本地交互演示，未调用 AI 生成服务；请打开草稿手动调整后确认保存。"}:m));return;
    }
    if(auto&&!outcomeApi){setMessages(current=>current.map(m=>m.id===id?{...m,jobStatus:"blocked",text:"当前未配置正式 AI 生成服务，不能自动补齐资源。原评估仍保留。"}:m));return;}
    if(!resourceEdit&&!auto&&(!outcomeApi||modes[index].examples.some(([, ,prompt])=>prompt===request))){
      const sections=createLocalReviewDraft(kind,request,selectedResourceNames,selectedStores);
      setMessages(current=>current.map(m=>m.id===id?{...m,jobStatus:sections?"ready":"blocked",outcomeSections:sections||undefined,text:sections
        ?"已生成可审核的"+(kind==="knowledge"?"知识条目":kind==="skill"?"技能流程":"报告内容")+"交互预览。你可以查看草案，审核修改后确认保存（演示数据）。"
         : "本次预览生成失败，可以修改描述后重新试一次。"}:m));
      return;
    }
    submittingConversations.current.add(submissionScope);
    const submissionId=crypto.randomUUID();
    const ref:ChatSubmissionRef={organizationId,memberId,conversationId,messageId:id,submissionId};
    const pending={...placeholder,submissionId,submissionIntent};
    const tracked=pendingRows.map(m=>m.id===id?pending:m);
    try{
      prepareChatSubmission(ref);
      const snapshot={...makeChatSnapshot(tracked),chatActive:true,draft:""};
      const first=tracked.find(m=>m.role==="user");
      recordChatHistory(organizationId,memberId,conversationId,snapshot,first?.text.split("\n")[0].slice(0,60)||request.slice(0,60),request.slice(0,160));
      const saved=readChatHistorySnapshot(organizationId,memberId,conversationId);
      if(!saved?.messages.some(m=>Boolean(m&&typeof m==="object"&&"submissionId" in m&&m.submissionId===submissionId)))throw Error("原会话请求无法保存");
      localStorage.setItem(storageKey,JSON.stringify(snapshot));
    }catch{
      submittingConversations.current.delete(submissionScope);
      setMessages(rows=>rows.map(m=>m.id===id?{...m,jobStatus:"blocked",text:"无法保存原会话请求，本次未提交生成服务。"}:m));
      return;
    }
    setMessages(rows=>rows.map(m=>m.id===id?pending:m));
    let result:ChatSubmissionResult={state:"unknown"};
    try{
      result=await awaitChatSubmission(signal=>fetch(outcomeApi,{signal,method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind,prompt:resourceEdit?"修订原"+resourceEditLabel(kind)+" V"+resourceEdit.version+"，保留未要求修改的字段、来源和事实。返回完整章节，不另建资源。\n原始内容：\n"+encodeResourceDefinition(resourceEdit.original)+"\n当前草稿：\n"+encodeResourceDefinition(baseDraft!)+"\n修改要求：\n"+request:request,organizationId,memberId,stores:selectedStores,resources:selectedResourceNames})}));
    }finally{submittingConversations.current.delete(submissionScope);}
    try{
      settleChatSubmission(ref,result);
    }catch{
      // A remote job may exist. Do not retry POST or claim the receipt was saved.
      setMessages(rows=>rows.map(m=>m.id===id&&m.submissionId===submissionId?{...m,jobStatus:"unknown",text:result.state==="accepted"?"服务端已返回任务编号 "+result.jobId+"，但本地回执保存失败；请先核对该任务，不重复提交。":unknownSubmissionText}:m));
      return;
    }
    setMessages(rows=>rows.map(m=>m.id===id&&m.submissionId===submissionId?result.state==="accepted"?{...m,jobId:result.jobId,jobStatus:"running",text:acceptedSubmissionText}:{...m,jobStatus:"unknown",text:unknownSubmissionText}:m));
  };

  useEffect(() => {
    if (threadRef.current) threadRef.current.scrollTop = threadRef.current.scrollHeight;
  }, [chatActive, messages, feedback, confirmation]);

  useEffect(()=>{
    if(!chatSourceEntry?.snapshot||chatSourceEntry.messageId===undefined)return;
    const target=document.getElementById("preview-chat-message-"+chatSourceEntry.messageId);
    target?.focus({preventScroll:true});target?.scrollIntoView({block:"center"});
  },[chatSourceEntry]);

  const choosePrompt = (prompt: string) => {
    if(resourceEdit){onAction("请在输入区描述对已引用资源的修改要求。");document.getElementById("chat-new-prompt")?.focus();return;}
    setDraft(prompt);setProductHandoffPlan(false);setProjectSteps(null);setTaskTitle("");setTaskSteps([]);setConfirmation(false);setProjectResourceExcluded([]);setShowExistingProject(false);
    if(modeIndex===1){
      const clock=prompt.match(/\b([01]\d|2[0-3]):[0-5]\d\b/)?.[0];if(clock)setScheduleTime(clock);
      if(prompt.includes("每天"))setScheduleFrequency("daily");
      else if(prompt.includes("每月")){setScheduleFrequency("monthly");setScheduleMonthday(prompt.match(/每月(\d+)日/)?.[1]||"1");}
      else if(prompt.includes("每周")){setScheduleFrequency("weekly");setScheduleWeekday(prompt.includes("周五")?"5":"1");}
    }
    if(modeIndex===2){
      setExistingProjectId("");setProjectName(prompt.split(/[，；。\n]/)[0].replace(/^(?:帮我|请|为我)?(?:创建|建立|新建)(?:一个)?/,"").trim().slice(0,32));setProjectResourceDraft(null);setProjectResourceDraftNotice("");setProjectResourceExcluded([]);setProjectSteps(null);if(/杯子选品|亚马逊.*T恤商品优化/.test(prompt)){setSelectedStores([]);setSelectedResources([]);}
      if(/已有经营分析报告/.test(prompt)){
        const report=readPreviewReports(organizationId,memberId).reports.find(r=>/经营|复盘/.test(r.title));
        if(report)setSelectedResources(old=>[...new Set([...old,report.title])]);
      }
    }
    document.getElementById("chat-new-prompt")?.focus();
  };
  const showConversationalPlan=(planMode:1|2|6,message:string,sourceMessageId?:number,natural=false)=>{
    if(!message)return;
    const source=sourceMessageId===undefined?undefined:messages.find(row=>row.id===sourceMessageId&&row.role==="user"&&row.text===message);
    if(sourceMessageId!==undefined&&!source)return;
    const newId=source?source.id:allocateMessageId(2);
    if(!source)setMessages(current=>[...current,{id:newId,role:"user",text:message},{id:newId+1,role:"assistant",sourceMessageId:newId,text:planMode===6?"已整理本地任务草案，请核对并确认。":planMode===1?"已整理定时计划，请核对执行频率、时间与资源后确认。":"已整理本地项目任务计划，请核对并确认。"}]);
    setPlanningSourceMessageId(newId);
    setModeIndex(planMode);
    setNaturalIntentPlan(natural);
    setPlanningGoal(message);
    setSummaryNameEditing(false);
    setScheduleReview(null);
    setTaskOptimization(null);
    setProjectPlanCheck(null);
    setDraft("");
    setChatActive(true);
    setPlanDetailExpanded(false);
    setConfirmDetailsOpen(false);
    setConfirmation(true);
  };
  const submit = () => {
    const sent=draft.trim();
    if(!sent){onAction("先描述一下希望硕米完成的工作");document.getElementById("chat-new-prompt")?.focus();return;}
    if(resourceEdit){if(messages.some(m=>m.resourceEdit?.id===resourceEdit.id&&m.approval&&(m.jobStatus==="waiting"||m.jobStatus==="running"))){onAction("当前修改正在生成，请先核对结果");return;}void requestOutcome(editModeIndex,sent);return;}
    if(modeIndex===1||modeIndex===2||modeIndex===6){showConversationalPlan(modeIndex,sent,undefined,naturalIntentPlan);return;}
    if(modeIndex===3||modeIndex===4||modeIndex===5){void requestOutcome(modeIndex,sent);return;}
    const nextId=allocateMessageId(2);
    const suggestedPlanMode=cockpitSource?undefined:exactDemoPlanMode(sent);
    const reply=(suggestedPlanMode===2?"这条演示示例包含多个关联步骤，可以先整理项目计划。尚未创建项目。":suggestedPlanMode===6?"这条演示示例可以作为一项可追踪工作处理。尚未创建任务。":conversationDemoReply(sent,messages))+resourceContext();
    if(!recordDemoAiCall(organizationId,memberId,"chat:"+conversationId+":"+crypto.randomUUID(),"硕米 Chat · "+conversationId,sent,reply)){onAction("演示积分不足或流水保存失败，本次模拟调用未执行。");return;}
    setMessages(current=>[...current,{id:nextId,role:"user",text:sent},{id:nextId+1,role:"assistant",text:reply,sourceMessageId:cockpitSource?undefined:nextId,suggestedPlanMode}]);
    setChatActive(true);setDraft("");
    if(!chatActive)onAction("演示对话已继续");
  };
  const availableProjects=readPreviewProjects(organizationId,memberId).filter(project=>project.status!=="已归档");
  const resourceCatalog=readChatResourceCatalog(organizationId,memberId,deliveredDatasets,observedTasks);
  const selectedResourceNames=selectedResources.map(item=>chatResourceName(resourceCatalog,item));
  const resourceContext=()=>{const picked=selectedResources.map(value=>findChatResource(resourceCatalog,value)).filter((r):r is NonNullable<typeof r>=>Boolean(r?.available));return picked.length?"\n\n【本次已引用资源 · 展示版】\n"+picked.map(r=>r.tab+" · "+r.name+(r.version?" · "+r.version:"")+"："+r.description.slice(0,240)).join("\n")+"\n工具、智能体和生态服务尚未自动执行，需通过任务确认及正式能力服务调用。":"";};
  // Advisory resource check: never prevents creating a project with zero resources.
  // Recognize only explicit business-data requests; an unrelated project needs no store.
  const projectNeedsStore=projectStoreScope==="required";
  const validStoreRecords=readDemoStoreBindings(organizationId).filter(store=>
    store.ownerMemberId===memberId&&!store.archived&&Boolean(store.platformStoreId)&&
    store.platformIdStatus!=="获取失败"&&!store.connectionIssue&&demoStoreServiceActive(store));
  const validSelectedStores=selectedStores.filter(name=>validStoreRecords.some(store=>store.name===name));
  const personalSkillRows=readPersonalPreviewSkills(organizationId,memberId);
  const personalKnowledgeRows=readKnowledgeState(organizationId,memberId).items;
  const personalReportRows=readPreviewReports(organizationId,memberId).reports;
  const invalidResourceNames=selectedResources.filter(value=>!findChatResource(resourceCatalog,value)?.available).map(value=>chatResourceName(resourceCatalog,value));
  // Deterministic local recommendations based on the project goal. No external AI calls.
  const projectIsCups=/杯子.*(?:选品|品牌|市场)|(?:选品|品牌).*杯子/.test(planningText);
  const projectIsAmazon=/亚马逊.*(?:标题|轮播图|商品优化|T恤)|(?:标题|轮播图).*亚马逊/i.test(planningText);
  const projectIsPod=/POD|印花|定制商品/i.test(planningText);
  const projectWantsSkill=projectIsAmazon||projectIsPod||/商品优化|店铺经营|经营诊断|经营提升/.test(planningText);
  const projectWantsKnowledge=projectIsCups||projectIsPod||/平台规则|运营规范|经营诊断/.test(planningText);
  const projectSuggestedNames:{kind:"knowledge"|"skill";name:string}[]=[
   ...(projectIsCups?[{kind:"knowledge" as const,name:"美国市场杯子品牌"}]:[]),
   ...(projectIsAmazon?[{kind:"skill" as const,name:"亚马逊高质量标题技能"},{kind:"skill" as const,name:"亚马逊高转化轮播图技能"}]:[]),
   ...(projectIsPod?[{kind:"knowledge" as const,name:"POD印花审核规范"},{kind:"skill" as const,name:"POD商品图片检查技能"}]:[]),
   ...(!projectIsCups&&!projectIsAmazon&&!projectIsPod&&projectWantsKnowledge?[{kind:"knowledge" as const,name:"店铺经营规范知识库"}]:[]),
   ...(!projectIsCups&&!projectIsAmazon&&!projectIsPod&&projectWantsSkill?[{kind:"skill" as const,name:"经营诊断技能"}]:[])
  ];
  const availableProjectResourceNames=[
   ...personalSkillRows.map(item=>({name:item.name,kind:"skill" as const})),
   ...personalKnowledgeRows.map(item=>({name:item.name,kind:"knowledge" as const})),
   ...personalReportRows.map(item=>({name:item.title,kind:"report" as const}))
  ];
  const suggestedResources=modeIndex===2?projectSuggestedNames.flatMap(target=>{
   const sameType=availableProjectResourceNames.filter(row=>row.kind===target.kind);
   const match=sameType.find(row=>row.name===target.name)||sameType.find(row=>row.name.includes(target.name)||target.name.includes(row.name));
   return match&&!projectResourceExcluded.includes(target.kind)?[match]:[];
  }):[];
  // Demo-only deterministic identification; actual execution must verify resource capabilities and permissions.
  const taskNeeds=(()=>{
    const goal=[planningText,...(modeIndex===1?schedulePlannedSteps:taskDraftSteps)].join(" ");
    const wantsStore=/店铺|上架|刊登|订单|库存|经营|履约|SHEIN/i.test(goal);
    const wantsImage=/轮播图|主图|详情图|图片生成|印花|POD/i.test(goal);
    const wantsTitle=/标题|文案|关键词/i.test(goal);
    const wantsData=/采集|商品|SKU|批次|我的数据|现有数据/i.test(goal);
    const wantsKnowledge=/引用知识库|需要知识库|依赖知识库|参考知识库/i.test(goal);
    const wantsReport=/(参考|引用|依据|基于|使用)(?:已有|历史|现有|之前的)?[^，。；]{0,20}(?:研究|调研|分析|经营)?报告|(?:报告)(?:作为输入|作为依据|作为参考)/i.test(goal);
    const skillName=/POD|印花/i.test(goal)?"POD商品图片检查技能":wantsImage?"亚马逊高转化轮播图技能":wantsTitle?"亚马逊高质量标题技能":"经营诊断技能";
    const needs:{kind:"data"|"skill"|"knowledge"|"store"|"report";name:string;reason:string;creatable:boolean}[]=[];
    if(wantsData)needs.push({kind:"data",name:"我的数据 / 商品批次",reason:"选择已有商品、批次或授权数据，不得凭空生成真实商品",creatable:false});
    if(wantsStore)needs.push({kind:"store",name:"店铺中心已绑定店铺",reason:"仅可选择已绑定且有权限的店铺",creatable:false});
    if(wantsImage||wantsTitle||/诊断|优化/.test(goal))needs.push({kind:"skill",name:skillName,reason:"运行任务所需的具体技能定义",creatable:true});
    if(wantsKnowledge)needs.push({kind:"knowledge",name:wantsImage?"POD商品图与印花审核规范":"平台运营规则知识库",reason:"可基于可核验资料生成知识草案",creatable:true});
    if(wantsReport&&!/(生成|产出|撰写|制作)(?:一份|一个)?[^，。；]{0,20}报告/.test(goal))needs.push({kind:"report",name:"参考调研报告",reason:"需有可追溯的调研资料",creatable:true});
    return needs;
  })();
  const matchedTaskNeeds=taskNeeds.map(need=>{
    const matches=need.kind==="data"?resourceCatalog.filter(row=>row.tab==="我的数据"):need.kind==="skill"?resourceCatalog.filter(row=>row.kind==="skill"):need.kind==="knowledge"?resourceCatalog.filter(row=>row.kind==="knowledge"):need.kind==="report"?resourceCatalog.filter(row=>row.kind==="report"):[];
    const explicitlyPicked=matches.find(row=>selectedResources.some(token=>token===row.name||token===chatResourceToken(row)));
    const nameMatch=matches.find(row=>row.name===need.name)||matches.find(row=>row.name.includes(need.name)||need.name.includes(row.name));
    const matched=explicitlyPicked||nameMatch;
    return {...need,matched:matched?.available?matched:null,selected:!!explicitlyPicked,storeReady:need.kind==="store"&&validSelectedStores.length>0};
  });
  const taskStepNeeds=(step:string,index:number)=>{
    const kinds:("data"|"skill"|"knowledge"|"store"|"report")[]=[];
    if(/选择|读取|采集|批次|商品|SKU|数据/.test(step)&&index===0)kinds.push("data");
    if(/生成|优化|重构|诊断|分析|调用技能|图片制作|标题制作|文案制作/.test(step)&&!/审核|核对|确认/.test(step))kinds.push("skill");
    if(/引用知识库|参考知识库/.test(step))kinds.push("knowledge");
    if(/参考报告|引用报告|依据报告|基于报告/.test(step))kinds.push("report");
    if(/店铺|上架|刊登|履约|发货|同步平台/.test(step))kinds.push("store");
    return matchedTaskNeeds.filter(need=>kinds.includes(need.kind));
  };
  const resourceKindLabel=(kind:string)=>({data:"我的数据",product:"商品",batch:"商品批次",knowledge:"知识库",skill:"技能",store:"店铺",agent:"智能体",tool:"工具",report:"报告",module:"业务模块"} as Record<string,string>)[kind]??"资源";
  const taskStepChoices=(step:string,index:number)=>{
    if(Object.prototype.hasOwnProperty.call(taskStepOverrides,index))return taskStepOverrides[index];
    const desired=taskStepNeeds(step,index);
    return [...new Set(desired.flatMap(item=>item.matched?[chatResourceToken(item.matched)]:[]))];
  };
  const openTaskResourceDialog=(index:number)=>{
    setTaskResourceDraftTokens(taskStepChoices(taskDraftSteps[index]??"",index));
    setTaskEditingResourceStep(index);
  };
  const saveTaskResourceDialog=()=>{
    if(taskEditingResourceStep===null)return;
    setTaskStepOverrides(old=>({...old,[taskEditingResourceStep]:taskResourceDraftTokens}));
    setTaskOptimization(null);
    setTaskEditingResourceStep(null);
  };
  const reviewTaskPlan=()=>{
    const steps=taskDraftSteps.map(x=>x.trim());
    const issues:string[]=[];const proposed=[...steps];
    if(steps.some(x=>!x||x==="新执行步骤"))issues.push("存在尚未填写的步骤，请先修改或删除。");
    if(new Set(steps.filter(Boolean)).size<steps.filter(Boolean).length)issues.push("有重复执行步骤，建议合并后再创建任务。");
    const firstSelection=steps.findIndex(x=>/选择|读取|采集|批次|商品数据/.test(x));
    const firstGeneration=steps.findIndex(x=>/生成|优化|重构|分析/.test(x));
    if(firstGeneration>=0&&firstSelection<0&&/商品|批次|采集|SKU/.test(planningText)){
      issues.push("缺少商品输入步骤，建议先选择已有商品或批次。");
      proposed.unshift("选择已有商品或授权数据");
    }else if(firstGeneration>=0&&firstSelection>firstGeneration){
      issues.push("商品输入步骤晚于内容生成步骤，建议将其提前。");
      const [selection]=proposed.splice(firstSelection,1);proposed.unshift(selection);
    }
    if(/审核|提交审核|人工确认/.test(planningText)&&!steps.some(x=>/审核|确认|复核/.test(x))){
      issues.push("目标要求人工审核，但尚未安排审核步骤。");
      proposed.push("核对结果并提交人工审核");
    }
    matchedTaskNeeds.forEach(item=>{if(!item.matched&&!item.storeReady)issues.push("缺少"+item.name+"："+(item.creatable?"可选择已有资源，或审核 AI 创建草案":"必须选择已有且有权限的业务资源"))});
    const fingerprint=JSON.stringify({steps,planningText,resources:selectedResources,stores:selectedStores,overrides:taskStepOverrides});
    setTaskOptimization({fingerprint,issues,proposed});
  };
  const currentTaskFingerprint=JSON.stringify({steps:taskDraftSteps.map(x=>x.trim()),planningText,resources:selectedResources,stores:selectedStores,overrides:taskStepOverrides});
  const scheduleReviewFingerprint=JSON.stringify({goal:planningText,name:scheduledName,steps:schedulePlannedSteps,frequency:scheduleFrequency,time:scheduleTime,weekday:scheduleWeekday,monthday:scheduleMonthday,resources:selectedResources,stores:selectedStores});
  const reviewScheduledPlan=()=>{
    const issues:string[]=[];
    const steps=schedulePlannedSteps.map(step=>step.trim());
    if(steps.some(step=>!step||step==="新执行步骤"))issues.push("有执行步骤尚未填写");
    if(new Set(steps.filter(Boolean)).size<steps.filter(Boolean).length)issues.push("存在重复执行步骤");
    if(!/^(?:[01]\\d|2[0-3]):[0-5]\\d$/.test(scheduleTime))issues.push("执行时间无效");
    if(scheduleFrequency==="weekly"&&(!Number.isInteger(Number(scheduleWeekday))||Number(scheduleWeekday)<0||Number(scheduleWeekday)>6))issues.push("每周执行日期无效");
    if(scheduleFrequency==="monthly"&&(!Number.isInteger(Number(scheduleMonthday))||Number(scheduleMonthday)<1||Number(scheduleMonthday)>28))issues.push("每月执行日期无效");
    const unresolved=matchedTaskNeeds.filter(row=>!row.matched&&!row.storeReady);
    if(unresolved.length)issues.push(unresolved.length+" 项必要执行资源尚未匹配");
    const suggestion=/检查|监控|对比|跟踪/.test(planningText)&&!steps.some(step=>/保存|记录|通知|异常/.test(step))?"保存检查结果与异常并通知用户":null;
    if(suggestion)issues.push("建议增加结果保存和异常通知步骤");
    setScheduleReview({fingerprint:scheduleReviewFingerprint,issues,suggestion});
  };
  const checkPlanningSummary=()=>{if(modeIndex===2)checkProjectPlan();else if(modeIndex===1)reviewScheduledPlan();else reviewTaskPlan();};
  const taskStepResourceInfo=(step:string)=>{
    if(/选择|读取|批次|商品|SKU|采集/.test(step))return "输入 · 我的数据中的商品或批次";
    if(/审核|确认|核对/.test(step))return "审核 · 检查实际生成结果并由用户确认";
    if(/标题|文案/.test(step))return "能力 · 标题优化技能；输出英文优化版本";
    if(/图片|印花|轮播图/.test(step))return "能力 · 图片/POD技能；输出图片草案";
    if(/店铺|刊登|上架|履约/.test(step))return "输入 · 已绑定店铺；执行经原业务模块确认";
    return "根据步骤目标检查必要的数据和执行能力";
  };
  const resolveSelectedLinks=(resourceNames=selectedResources,storeNames=validSelectedStores):ProjectResourceLink[]=>{
   const links:ProjectResourceLink[]=[];
   for(const name of storeNames){
    const store=validStoreRecords.find(row=>row.name===name);
    if(store)links.push({kind:"store",id:store.id,label:store.name,status:"演示可引用",path:"/workbench/stores"});
   }
   links.push(...chatResourceLinks(resourceCatalog,resourceNames));
   return links.filter((link,i,all)=>all.findIndex(row=>row.kind===link.kind&&row.id===link.id&&row.resourceType===link.resourceType)===i);
  };
  const matchingNames=normalizeChatResources(resourceCatalog,[...selectedResources,...suggestedResources.map(r=>r.name)]);
  const projectLinks=resolveSelectedLinks(matchingNames);
  const projectPlan=buildProjectPlan(planningText);
  const summaryPlanName=modeIndex===2?(projectName.trim()||projectPlan.goal||planningText):modeIndex===1?(scheduledName.trim()||planningText.split(/[，。；\\n]/)[0]):(taskTitle.trim()||planningText.split(/[，。；\\n]/)[0]);
  const editableProjectSteps:readonly PreviewChatProjectStep[]=projectSteps??projectPlan.stages;
  const projectCheckFingerprint=JSON.stringify({goal:planningText,name:projectName,stages:editableProjectSteps,resources:selectedResources,stores:selectedStores,storeScope:projectStoreScope});
  const checkProjectPlan=()=>{
    const issues:string[]=[];
    const names=editableProjectSteps.map(stage=>stage.title.trim());
    if(!editableProjectSteps.length)issues.push("请至少保留一项任务");
    if(names.some(name=>!name)||editableProjectSteps.some(stage=>!stage.detail.trim()))issues.push("有任务缺少名称或执行内容");
    if(new Set(names.filter(Boolean)).size<names.filter(Boolean).length)issues.push("存在重复任务，建议合并");
    if(!projectStoreScope)issues.push("尚未核对项目是否需要店铺");else if(projectNeedsStore&&!validSelectedStores.length)issues.push("涉及店铺的任务尚未关联有权限的店铺");
    if(missingProjectKinds.length)issues.push(missingProjectKinds.length+" 项执行资源尚未匹配");
    const needsReview=/审核|确认|交付|提交/.test(planningText);
    const hasReview=editableProjectSteps.some(stage=>/审核|确认|复核|交付/.test(stage.title+" "+stage.detail));
    const suggestion=needsReview&&!hasReview?"核对执行成果并提交人工确认":null;
    if(suggestion)issues.push("目标要求审核或确认，建议补充最终确认任务");
    if(!projectName.trim()&&!planningText.trim())issues.push("项目目标不能为空");
    if(lockedOriginalTasks.length){const error=validateProjectRevision(lockedOriginalTasks,editableProjectSteps);if(error)issues.push(error);}
    setProjectPlanCheck({fingerprint:projectCheckFingerprint,issues,suggestion});
  };
  const visibleProjectKinds=(["knowledge","skill","report"] as const).filter(kind=>
   projectSuggestedNames.some(item=>item.kind===kind)||projectLinks.some(link=>link.kind===kind)
   ||kind==="report"&&/已有报告|参考报告|历史报告/.test(planningText));
  const openProjectResource=(kind:"knowledge"|"skill"|"report")=>{
   setPendingResources(matchingNames);
   setResourceTab(kind==="knowledge"?"我的知识库":kind==="skill"?"我的技能":"我的报告");
   setDrawer("resources");
  };
  const missingProjectKinds=projectSuggestedNames.filter(item=>!projectLinks.some(link=>link.kind===item.kind&&link.label===item.name));
  const openAiProjectDraft=(kind:"knowledge"|"skill"|"report",name?:string)=>{
   if(kind==="report")return;
   const suggested=name||projectSuggestedNames.find(row=>row.kind===kind)?.name||(kind==="knowledge"?"项目业务知识":"项目执行技能");
   const sections=createLocalReviewDraft(kind,suggested+"\n"+planningText,selectedResourceNames,validSelectedStores)||[];
   setProjectResourceDraft({kind,name:suggested,content:sections.map(section=>section.heading+"\n"+section.content).join("\n\n")});
   setProjectResourceDraftNotice("已生成可编辑的演示草案，审核确认后保存到对应资源库并引用。");
  };
  const saveAiProjectDraft=()=>{
   if(!projectResourceDraft)return;
   const name=projectResourceDraft.name.trim(),content=projectResourceDraft.content.trim();
   if(!name||!content){setProjectResourceDraftNotice("请填写资源名称和内容后再保存");return;}
   try{
    if(projectResourceDraft.kind==="knowledge"){
     if(readKnowledgeState(organizationId,memberId).items.some(row=>row.name===name)){setProjectResourceDraftNotice("同名知识库已存在，请选择已有资源或修改名称");return;}
     if(!savePersonalKnowledge(organizationId,memberId,name,content)){setProjectResourceDraftNotice("未能保存知识库，请修改名称后重试");return;}
    }else{
     if(readPersonalPreviewSkills(organizationId,memberId).some(row=>row.name===name)){setProjectResourceDraftNotice("同名技能已存在，请选择已有资源或修改名称");return;}
     savePersonalPreviewSkill({id:crypto.randomUUID(),name,description:content},organizationId,memberId);
    }
    setProjectResourceExcluded(old=>old.filter(kind=>kind!==projectResourceDraft.kind));
    setSelectedResources(old=>[...new Set([...old,name])]);
    refreshResources(v=>v+1);
    setProjectResourceDraft(null);
    setProjectResourceDraftNotice("已创建并引用「"+name+"」（本地演示资源），请核对资源内容后继续。");
   }catch{setProjectResourceDraftNotice("演示资源保存失败，请检查浏览器存储权限。");}
  };
  const weekdayNames = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  const scheduleDescription = scheduleFrequency === "daily"
    ? "每天 " + scheduleTime
    : scheduleFrequency === "weekly"
      ? "每" + weekdayNames[Number(scheduleWeekday)] + " " + scheduleTime
      : "每月 " + scheduleMonthday + " 日 " + scheduleTime;
  const resumeGeneration=(item:PreviewMessage)=>{
    if(!item.approval)return;
    const index=item.approval==="knowledge"?3:item.approval==="skill"?4:5;
    const original=messages.slice(0,messages.findIndex(m=>m.id===item.id)).reverse().find(m=>m.role==="user");
    if(original)void requestOutcome(index,original.text);
  };
  const startNewConversation = () => { if(chatSourceEntry){const [path]=window.location.hash.split("?");window.history.replaceState(null,"",window.location.pathname+window.location.search+path);}setResourceEdit(null);setResourceEditSaved(false);onAction(""); setChatActive(false); setConversationId(crypto.randomUUID());setMessages([]);setGuideFor(null);setExpandedDraftId(null);setConfirmDetailsOpen(false); setDraft(""); setConfirmation(false); setModeIndex(0);setNaturalIntentPlan(false);setPlanningGoal("");setPlanningSourceMessageId(undefined);setProjectStoreScope(undefined);setProductHandoffPlan(false); setSelectedResources([]); setSelectedStores([]); setFiles([]); setLinkedProjectId("");setExistingProjectId("");setProjectName("");setProjectSteps(null);setTaskTitle("");setScheduledName("");setScheduleReview(null);setSummaryNameEditing(false);setTaskSteps([]);setProjectResourceExcluded([]);setShowExistingProject(false);setPrepareProjectResources(false);setProjectResourceDraft(null);setProjectResourceDraftNotice(""); };
  const openOutcomePreview=(message:PreviewMessage)=>{
    setExpandedDraftId(message.id);
    setKnowledgeDraftError("");
    if(message.approval!=="knowledge"){
      setKnowledgeDraftSections(null);
      if(message.approval==="skill"||message.approval==="report"){
        const kind=message.approval;
        const all=(message.outcomeSections||[]).map(row=>({...row}));
        const title=message.artifactTitle||(kind==="report"?draftField(message.text,"报告主题")||message.request?.split("\n")[0]:message.request?.split("\n")[0].replace(/^(?:帮我创建一个|帮我创建|创建)/,"").trim())||"未命名"+(kind==="skill"?"技能":"报告");
        const sections=all.map((row,index)=>index===0&&kind==="report"&&(row.heading===title||row.heading===message.request?.split("\n")[0]||row.heading==="报告主题")?{...row,heading:"报告说明"}:index===0&&kind==="skill"&&row.heading===title?{...row,heading:"技能说明"}:row);
        setArtifactDraft(message.resourceEdit?decodeResourceSections(kind,title,sections):prepareGeneratedArtifact(kind,title,sections));
      }return;
    }
    setArtifactDraft(null);
    const title=message.artifactTitle||message.outcomeSections?.[0]?.heading||message.request?.split("\n")[0]||"未命名知识";
    setKnowledgeDraftTitle(title);
    const raw=message.outcomeSections||[];
    const content=raw.filter((row,i)=>!(i===0&&row.heading===title));
    const def=decodeResourceSections("knowledge",title,content);
    setKnowledgeDraftSections(def.fields.map(field=>({heading:field.label,content:!message.resourceEdit&&field.key==="source"&&!field.value.trim()?"来源待核验：本内容是 AI 生成草案，未提供原始资料或官方链接。":field.value})));

  };
  const updateKnowledgeDraft=(index:number,field:"heading"|"content",value:string)=>{
    setKnowledgeDraftSections(rows=>rows?.map((row,i)=>i===index?{...row,[field]:value}:row)??null);
    setKnowledgeDraftError("");
  };
  const saveKnowledgeDraft=(item:PreviewMessage,confirm:boolean)=>{
    const sections=knowledgeDraftSections;
    if(!sections)return;
    const def=decodeResourceSections("knowledge",knowledgeDraftTitle,sections);
    const errors=validateResourceDefinition(def);
    if(errors.length){setKnowledgeDraftError(errors.join("；"));return;}
    const updated={...item,artifactTitle:knowledgeDraftTitle.trim(),outcomeSections:def.fields.map(field=>({heading:field.label,content:field.value.trim()}))};
    setMessages(rows=>rows.map(row=>row.id===item.id?updated:row));
    setKnowledgeDraftError("");
    if(confirm&&handleApproval(updated,true)){setExpandedDraftId(null);setKnowledgeDraftSections(null);}
  };
  const saveArtifactDraft=(item:PreviewMessage,confirm:boolean)=>{
    const draft=artifactDraft;
    if(!draft)return;
    const errors=validateResourceDefinition(draft);
    if(errors.length){setKnowledgeDraftError(errors.join("；"));return;}
    const normalized=draft.fields.map(field=>({heading:field.label,content:field.value.trim()}));
    const updated={...item,artifactTitle:draft.title.trim().slice(0,100),outcomeSections:normalized};
    setMessages(old=>old.map(row=>row.id===item.id?updated:row));
    setKnowledgeDraftError("");
    if(confirm&&handleApproval(updated,true)){setExpandedDraftId(null);setArtifactDraft(null);}
  };
  const handleApproval = (message: PreviewMessage, confirm: boolean) => {
    if (!message.approval) return false;
    if(confirm&&!(message.jobStatus==="ready"&&message.outcomeSections?.length)){onAction("尚未生成完整成果，无法确认保存");return false;}
    const labels: Record<ApprovalKind, string> = { knowledge: "知识库", skill: "技能", report: "报告" };
    const label = labels[message.approval];
    let savedResourceName="";let savedResourceId="";
    const projectId=message.projectId;
    if(confirm&&message.resourceEdit){
      const target=message.resourceEdit;
      const title=(message.artifactTitle||target.draft.title).trim().slice(0,target.kind==="knowledge"?80:100);
      const definition=decodeResourceSections(target.kind,title,message.outcomeSections||[]);
      const errors=validateResourceDefinition(definition);
      if(errors.length){onAction(errors.join("；"));return false;}
      const description=encodeResourceDefinition(definition);
      if(definition.title===target.original.title&&description===encodeResourceDefinition(target.original)){
       onAction("当前草稿与原版本相同，请先提出修改要求或在草稿中修改内容");
       setKnowledgeDraftError("内容未发生变化，未生成新版本");
       return false;
      }
      try{
       let savedVersion=target.version;
       if(target.kind==="knowledge"){
        const state=readKnowledgeState(organizationId,memberId);const item=state.items.find(row=>row.id===target.id&&row.origin==="我的"&&!row.archivedAt);
        if(!item||versionNumber(item)!==target.version)throw Error("原知识版本已变化，请重新打开最新版本修改");
        if(state.items.some(row=>row.id!==item.id&&row.origin==="我的"&&row.name===title))throw Error("已有同名知识");
        const next=updateKnowledgeVersion(item,{name:title,description,definition});savedVersion=versionNumber(next);
        writeKnowledgeState(organizationId,memberId,{...state,items:state.items.map(row=>row.id===item.id?{...next,group:target.group!==undefined&&(target.group===""||state.groups.includes(target.group))?target.group:item.group}:row)});
       }else if(target.kind==="skill"){
        const rows=readPersonalPreviewSkills(organizationId,memberId);const item=rows.find(row=>(row.id||row.name)===target.id&&!row.archivedAt);
        if(!item||versionNumber(item)!==target.version)throw Error("原技能版本已变化，请重新打开最新版本修改");
        if(!item.id&&title!==item.name)throw Error("旧技能没有独立 ID，请保留原名称");
        if(rows.some(row=>row!==item&&row.name===title))throw Error("已有同名技能");
        const next=updateKnowledgeVersion(item,{name:title,description,definition});savedVersion=versionNumber(next);
        if(!savePersonalPreviewSkill(next,organizationId,memberId))throw Error("技能保存失败");
       }else{
        const state=readPreviewReports(organizationId,memberId);const item=state.reports.find(row=>row.id===target.id&&!row.deletedAt);
        if(!item||Math.max(1,item.version??1)!==target.version)throw Error("原报告版本已变化，请重新打开最新版本修改");
        const next=updateKnowledgeVersion({name:item.title,description:item.summary,definition:item.definition,updated:item.updated??item.createdAt,version:item.version,versions:item.versions},{name:title,description,definition});savedVersion=versionNumber(next);
        writePreviewReports(organizationId,memberId,{...state,reports:state.reports.map(row=>row.id===item.id?{...row,title:next.name,summary:next.description,definition:next.definition,version:next.version,versions:next.versions,updated:next.updated}:row)});
       }
       const replyId=allocateMessageId();
       setMessages(current=>current.map(row=>row.id===message.id?{...row,approval:undefined}:row).concat({id:replyId,role:"assistant",text:"已保存原"+label+" · V"+savedVersion+"。原资源 ID 不变，历史引用版本保留。"}));
       setResourceEditSaved(true);setResourceEdit(null);setModeIndex(0);onAction("已保存 V"+savedVersion);return true;
      }catch(error){onAction(error instanceof Error?error.message:"保存修订失败");setKnowledgeDraftError(error instanceof Error?error.message:"保存修订失败");return false;}
    }
    if(confirm&&message.approval==="report"){
      const title=(message.artifactTitle||message.outcomeSections?.[0]?.heading||message.text.split("\n").find(line=>line.startsWith("报告主题："))?.slice(5).trim());
      if(title){try{
        const saved=savePreviewReport(organizationId,memberId,title,(message.outcomeSections||[]).map((section,i)=>(/^(?:[一二三四五六七八九十]+、|第[一二三四五六七八九十0-9]+[章节部分][：:]?|【[^】]+】)/.test(section.heading)?section.heading:"【"+section.heading.replace(/[【】]/g,"")+"】")+"\n"+section.content).join("\n\n"),projectId||undefined,decodeResourceSections("report",title,message.outcomeSections||[]));
        if(!saved){onAction("报告主题为空，未保存演示报告");return false;}
        savedResourceName=saved.title;savedResourceId=saved.id;
      }catch{onAction("报告演示数据保存失败，请检查浏览器存储权限");return false;}}
    }
    if(confirm&&message.approval==="knowledge"){
      const name=message.artifactTitle||message.outcomeSections?.[0]?.heading||message.text.split("\n").find(line=>line.startsWith("主题：")||line.startsWith("整理主题："))?.replace(/^(主题：|整理主题：)/,"").trim();
      if(name){try{if(!savePersonalKnowledge(organizationId,memberId,name,(message.outcomeSections||[]).map(section=>"【"+section.heading.replace(/[【】]/g,"")+"】\n"+section.content).join("\n\n"),decodeResourceSections("knowledge",name,message.outcomeSections||[]))){onAction("同名知识条目已存在，请修改标题后再保存");return false;}savedResourceName=name;savedResourceId=readKnowledgeState(organizationId,memberId).items.find(k=>k.name===name.trim().slice(0,80)&&k.origin==="我的")?.id||"";}catch{onAction("知识库演示记录保存失败");return false;}}
    }
    if(confirm&&message.approval==="skill"){const goal=message.artifactTitle||(/亚马逊.*轮播图/.test(message.request||"")?"亚马逊高转化轮播图技能":/亚马逊.*标题/.test(message.request||"")?"亚马逊高质量标题技能":(message.request||"").split("\n")[0].replace(/^(?:帮我创建一个|帮我创建|创建)/,"").trim().slice(0,80)||(message.text.split("\n").find(line=>line.startsWith("技能目标："))?.slice(5).trim()||message.outcomeSections?.[0]?.heading||"技能流程草案"));if(goal){savedResourceName=skillEntry.mode==="edit"&&skillEntry.name?skillEntry.name:goal;const existing=readPersonalPreviewSkills(organizationId,memberId).find(s=>s.name===savedResourceName);if(existing&&(message.evaluationTarget||evaluationTarget)){onAction("同名技能已存在，请修改草案名称后保存，不能覆盖原引用版本");return false;}savedResourceId=existing?.id||crypto.randomUUID();if(!savePersonalPreviewSkill({id:savedResourceId,name:savedResourceName,description:(message.outcomeSections||[]).map(section=>"【"+section.heading.replace(/[【】]/g,"")+"】\n"+section.content).join("\n\n")||goal,definition:decodeResourceSections("skill",savedResourceName,message.outcomeSections||[])},organizationId,memberId)){onAction("技能保存失败，请检查浏览器存储权限");return false;}}}
    const targetContext=message.evaluationTarget??evaluationTarget;
    let evaluationAttached=false;
    if(confirm&&savedResourceId&&targetContext?.owner==="task"){
      const rows=readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks);const target=rows.find(t=>t.id===targetContext.id&&!t.archivedAt&&t.state!=="completed");const liveNeed=target?openEvaluationNeed(target,targetContext.needKey,readChatResourceCatalog(organizationId,memberId,[],observedTasks),readDemoStoreBindings(organizationId).filter(store=>memberId==="admin"||store.ownerMemberId===memberId),readBusinessSourceRecords(organizationId,memberId,observedTasks)):undefined;const need=liveNeed?.kind===message.approval?liveNeed:undefined;
      const resource=need?readChatResourceCatalog(organizationId,memberId,[],observedTasks).find(r=>r.id===savedResourceId&&evaluationNeedAccepts(need,r)):undefined;
      if(target&&need&&resource){const frozen=freezeLinkedResourceSnapshots(organizationId,memberId,[{id:resource.id,kind:resource.kind,label:resource.name,status:"演示可引用",version:resource.version}]);if(!frozen.missing.length){const next=bindEvaluationResource(target,need,resource,frozen.snapshots);if(next){saveShowcaseTaskCenterTasks(organizationId,memberId,rows.map(row=>row.id===target.id?next:row));evaluationAttached=true;}}}
    }
    if(confirm&&savedResourceId&&targetContext?.owner==="project"){
      const target=readPreviewProjects(organizationId,memberId).find(p=>p.id===targetContext.id);const need=target?.evaluationNeeds?.find(n=>n.key===targetContext.needKey&&n.kind===message.approval);const resource=need?readChatResourceCatalog(organizationId,memberId,[],observedTasks).find(r=>r.id===savedResourceId&&evaluationNeedAccepts(need,r)):undefined;
      if(target&&resource){const next=attachProjectEvaluationResource(target,targetContext.needKey,resource);if(next){const frozen=freezeLinkedResourceSnapshots(organizationId,memberId,(next.links??[]).filter(l=>l.id===resource.id&&l.kind===resource.kind));if(!frozen.missing.length){savePreviewProject(next,organizationId,memberId);evaluationAttached=true;}}}
    }
    if(confirm&&savedResourceName&&savedResourceId&&projectId&&!targetContext){
      const project=readPreviewProjects(organizationId,memberId).find(item=>item.id===projectId&&item.status!=="已归档");
      if(project&&!project.started){
        const link:ProjectResourceLink={kind:message.approval,id:savedResourceId,label:savedResourceName,status:"演示可引用",path:message.approval==="knowledge"?"/workbench/ai/knowledge/mine":message.approval==="skill"?"/workbench/agents/skills/mine":"/workbench/ai/reports/all",note:"本项目生成，可独立复用"};
        const links=[...(project.links??[]).filter(x=>x.kind!==link.kind||x.id!==link.id),link];
        savePreviewProject({...project,links,resources:[...new Set([...project.resources,savedResourceName])],updated:Date.now()},organizationId,memberId);
        if(linkedProjectId===projectId)setSelectedResources(old=>[...new Set([...old,savedResourceName])]);
      }
    }
    if(!confirm){setModeIndex(message.approval==="knowledge"?3:message.approval==="skill"?4:5);setDraft(message.request||message.outcomeSections?.[0]?.heading||"");document.getElementById("chat-new-prompt")?.focus();}
    const replyId=allocateMessageId();
    setMessages(current => current.map(item => item.id === message.id ? { ...item, approval: undefined } : item).concat({
      id: replyId,
      role: "assistant",
      text: confirm&&targetContext ? (evaluationAttached?"资源已保存并关联原评估记录，请返回详情重新评估。":"资源已独立保存，但原评估问题已变化或版本无法核验，未自动关联。") : confirm ? "已在本次演示中确认加入" + label + "。"+(message.approval==="knowledge"?"可在「我的知识库」管理，后续通过「资源与能力」引用；知识库不会自行执行任务。":message.approval==="skill"?"可在「我的技能」查看，后续在会话中引用并指定具体任务；保存技能不会自动运行。":"可在「我的报告」查看或收藏，必要时关联项目继续复盘。")+" 当前为本地演示，生成的资源在AI工作台对应菜单中管理。" : "好的，请在下方告诉我需要调整的内容，我会更新这份" + label + "草案。",
    }));
    onAction(confirm&&targetContext?(evaluationAttached?"资源已关联原记录，请返回评估详情重新评估。":"资源已保存，但原评估记录或版本已变化，未自动关联；请返回原记录手动核对。"):confirm ? "演示确认加入" + label : "继续修改" + label + "草案");
    return true;
  };
  const startProject=(id:string)=>{
    try{
      const outcome=confirmPlannedProject(organizationId,memberId,id,observedTasks);
      if(!outcome.ok){onAction(outcome.message);return;}
      const replyId=allocateMessageId();
      setMessages(old=>[...old,{id:replyId,role:"assistant",text:outcome.message+"。请从项目详情按计划顺序处理任务。"}]);
    }catch{onAction("启动项目失败，请检查项目与浏览器存储。")}
  };
  const changeNaturalPlan=(mode:0|2|6,source:PreviewMessage)=>{
    if(mode===0){setConfirmation(false);setNaturalIntentPlan(false);setModeIndex(0);setPlanningGoal("");setPlanningSourceMessageId(undefined);return;}
    if(confirmation&&mode===modeIndex&&planningSourceMessageId===source.id)return;
    setProjectName("");setProductHandoffPlan(false);setProjectStoreScope(mode===2&&modes[2].examples[0][2]===source.text?"none":undefined);
    setTaskTitle("");setTaskSteps([]);setTaskStepOverrides({});setProjectSteps(null);
    showConversationalPlan(mode,source.text,source.id,true);
  };
  const naturalPlanChoices=(item:PreviewMessage)=>{
    if(item.role!=="assistant"||item.sourceMessageId===undefined||item.id!==messages.at(-1)?.id||resourceEdit||confirmation)return null;
    if(messages.some(row=>row.sourceMessageId===item.sourceMessageId&&(row.createdTaskId||row.createdPlanId||row.createdProjectId)))return null;
    const sources=messages.filter(row=>row.id===item.sourceMessageId&&row.role==="user");
    if(sources.length!==1)return null;
    const source=sources[0];
    return <div className={styles.intentActions} aria-label="处理这条需求"><span>{item.suggestedPlanMode?"按演示建议继续，或更改处理方式":"只需回复可继续提问；需要跟踪时再规划"}</span><div><button type="button" data-suggested={item.suggestedPlanMode===6} onClick={()=>changeNaturalPlan(6,source)}>规划单项任务</button><button type="button" data-suggested={item.suggestedPlanMode===2} onClick={()=>changeNaturalPlan(2,source)}>规划多任务项目</button></div></div>;
  };
  const naturalPlanCorrection=()=>{
    const sources=messages.filter(row=>row.id===planningSourceMessageId&&row.role==="user");
    if(!naturalIntentPlan||sources.length!==1||modeIndex!==2&&modeIndex!==6)return null;
    const source=sources[0];
    return <div className={styles.intentActions} aria-label="更正当前需求"><span>{modeIndex===2?"当前按多任务项目规划":"当前按单项任务规划"}</span><div><button type="button" onClick={()=>changeNaturalPlan(0,source)}>只继续对话</button><button type="button" onClick={()=>changeNaturalPlan(modeIndex===2?6:2,source)}>{modeIndex===2?"改为单项任务":"改为多任务项目"}</button></div></div>;
  };
  const savedTaskLink=(item:PreviewMessage)=>{
    const taskId=item.createdPlanId||item.createdTaskId;
    if(item.role!=="assistant"||typeof taskId!=="string")return null;
    const records=readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks).filter(t=>t.id===taskId&&!t.archivedAt&&(!item.createdPlanId||t.state==="scheduled"));
    const task=records.length===1?records[0]:undefined;
    if(!task)return <p>{item.createdPlanId?"原定时计划当前不可查看。":"原任务当前不可查看。"}</p>;
    const hasLocalArtifact=Boolean((task as {localArtifact?:unknown}).localArtifact);
    const path=item.createdPlanId?"/workbench/ai/tasks/scheduled":"/workbench/ai/tasks";
    return <div className={styles.projectPlanFooter}><a href={"#"+path+"?preview=1&taskId="+encodeURIComponent(task.id)}>{item.createdPlanId?"查看原定时计划":task.state==="completed"&&hasLocalArtifact?"查看原任务成果":"查看刚创建的任务"}</a></div>;
  };
  const projectScopeControl=()=>productHandoffPlan?<p role="status">此本地交接不需要店铺，不调用模型或平台。</p>:projectEntry.mode!=="rerun"&&!lockedOriginalTasks.length&&<div className={styles.intentActions}><label>是否依赖店铺<select aria-label="项目店铺依赖" value={projectStoreScope??""} onChange={e=>{const scope=e.target.value;setProjectStoreScope(scope==="none"||scope==="required"?scope:undefined);setProjectPlanCheck(null);}}><option value="">待核对</option><option value="none">不需要店铺（例如调研、选品）</option><option value="required">需要授权店铺（例如刊登、经营、履约）</option></select></label>{projectStoreScope==="required"&&!validSelectedStores.length&&<p role="status">后续执行前需关联有权限的店铺；目前可保存草案。</p>}</div>;
  const newProductHandoffControl=()=>!existingProjectId&&!linkedProjectId&&!projectEntry.mode&&!lockedOriginalTasks.length&&<div className={styles.intentActions}>
    {productHandoffPlan?<><strong>{localProductHandoffName}</strong><p>顺序固定：核对商品资料 → 采用标题 → 整理图片策划。可以调整名称和执行说明；不会发布商品。</p><button type="button" onClick={()=>{setProductHandoffPlan(false);setProjectStoreScope(undefined);setProjectSteps(null);setProjectPlanCheck(null);}}>改用普通项目计划</button></>:<button type="button" onClick={()=>{setProductHandoffPlan(true);setProjectStoreScope("none");setSelectedStores([]);setProjectSteps(localProductHandoffSteps());setProjectPlanCheck(null);}}>商品资料交接（本地演示）</button>}
  </div>;
  const confirmAction = () => {
    const request = planningText.trim();
    const storeLabel = selectedStores.length ? selectedStores.join("、") : "通用业务";
    const resourceLabel = selectedResources.length ? selectedResourceNames.join("、") : "由硕米自动匹配";
    const existingSource=messages.filter(row=>row.id===planningSourceMessageId&&row.role==="user"&&row.text===request);
    const existingSourceId=existingSource.length===1?existingSource[0].id:undefined;
    const newMessageId=allocateMessageId(2);
    const chatSource:PreviewChatSource={conversationId,messageId:existingSourceId??newMessageId};
    const appendSavedPlanReply=(reply:Omit<PreviewMessage,"id"|"role"|"sourceMessageId">)=>{
      setMessages(current=>[...current,...(existingSourceId!==undefined?[]:[{id:newMessageId,role:"user" as const,text:request}]),{...reply,id:newMessageId+1,role:"assistant",sourceMessageId:chatSource.messageId}]);
      if(naturalIntentPlan){setModeIndex(0);setNaturalIntentPlan(false);}
      setPlanningSourceMessageId(undefined);
    };
    if(modeIndex===6){
      if(taskProjectChoice&&readPreviewProjects(organizationId,memberId).some(p=>p.id===taskProjectChoice&&p.started)){onAction("此项目已确认执行计划，不能临时添加任务。请先在项目规划阶段确定完整步骤。");setConfirmation(false);return;}
      try{
        const rows=readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks);
        const inferredTokens=[...new Set(taskDraftSteps.flatMap((step,i)=>taskStepChoices(step,i)))];
        const taskLinks=resolveSelectedLinks([...new Set([...selectedResources,...inferredTokens])]);
        const {snapshots:taskResourceSnapshots,missing:missingTaskVersions}=freezeLinkedResourceSnapshots(organizationId,memberId,taskLinks);if(missingTaskVersions.length){onAction("引用的资源版本不可用："+missingTaskVersions.join("、")+"。请重新选择，系统不会自动引用最新版。");return;}
        const newTaskId=crypto.randomUUID();
        const item:ShowcaseTask={evaluationNeeds:matchedTaskNeeds.filter(row=>!row.matched&&!row.storeReady).map((row,i)=>({key:"need-"+i,kind:row.kind,name:row.name,reason:row.reason})),evaluationRequired:true,id:newTaskId,...{chatSource},executionSteps:taskDraftSteps.map((title,index)=>({id:newTaskId+":step:"+String(index+1),title,detail:taskStepResourceInfo(title),state:index===0?"pending" as const:"scheduled" as const,resourceVersionIds:taskResourceSnapshots.filter(snapshot=>taskStepChoices(title,index).some(token=>findChatResource(resourceCatalog,token)?.id===snapshot.id)).map(snapshot=>({kind:snapshot.kind,id:snapshot.id,version:snapshot.version}))})),demoScenario:localTaskScenario,createdAt:new Date().toISOString(),name:(taskTitle.trim()||request.slice(0,60)),description:"通过硕米Chat规划的任务，待用户确认执行。目标："+request+"；执行步骤："+taskDraftSteps.map((step,i)=>(i+1)+"."+step+"（"+taskStepResourceInfo(step)+"；引用："+taskStepChoices(step,i).map(token=>findChatResource(resourceCatalog,token)?.name??token).join("、")+"）").join(" → ")+"；资源核对："+matchedTaskNeeds.map(row=>row.name+"："+(row.storeReady||row.matched?"已匹配":"需补充")).join("、"),scope:selectedStores.join("、")||"通用业务",storeIds:taskLinks.filter(l=>l.kind==="store").map(l=>l.id),resourceIds:taskLinks.filter(l=>l.kind!=="store").map(l=>l.id),resourceRefs:taskLinks.filter(l=>l.kind!=="store").map(l=>({id:l.id,kind:l.kind})),resourceSnapshots:taskResourceSnapshots,state:"pending",time:"刚刚创建",projectId:taskProjectChoice||undefined};
        saveShowcaseTaskCenterTasks(organizationId,memberId,[item,...rows]);
        appendSavedPlanReply({createdTaskId:newTaskId,text:"任务已创建，已保存到「任务中心 · 评估中」"+(matchedTaskNeeds.some(row=>!row.matched&&!row.storeReady)?"；部分必需资源待补齐。":"；已记录初步匹配结果，仍需评估执行条件。")+"（当前为本地演示记录，不代表实际执行成功）。"});
        setChatActive(true);setConfirmation(false);setTaskTitle("");setTaskSteps([]);setTaskStepOverrides({});setTaskOptimization(null);setProjectResourceDraft(null);setPlanningGoal("");setDraft("");onAction("任务已提交评估，可在任务中心查看详情（本地演示）");return;
      }catch{onAction("演示任务保存失败，请检查浏览器存储权限");return;}
    }
    if(modeIndex===1){
      if(linkedProjectId&&readPreviewProjects(organizationId,memberId).some(p=>p.id===linkedProjectId&&p.started)){onAction("此项目执行计划已经锁定，不能从会话中增加定时任务。");setConfirmation(false);return;}
      if(!scheduleTime||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(scheduleTime)){onAction("请设置有效的执行时间");return;}
      if(!schedulePlannedSteps.length||schedulePlannedSteps.some(step=>!step.trim()||step==="新执行步骤")){onAction("请先完成定时任务执行步骤");return;}
      try{
        const rows=readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks);
        const scheduledLinks=resolveSelectedLinks([...new Set([...selectedResources,...matchedTaskNeeds.flatMap(row=>row.matched?[chatResourceToken(row.matched)]:[])])]);const {snapshots:scheduledSnapshots,missing:missingScheduledVersions}=freezeLinkedResourceSnapshots(organizationId,memberId,scheduledLinks);if(missingScheduledVersions.length){onAction("定时计划引用的版本不可用："+missingScheduledVersions.join("、"));return;}
        const newPlanId=crypto.randomUUID();
        const task:ShowcaseTask={evaluationNeeds:matchedTaskNeeds.filter(row=>!row.matched&&!row.storeReady).map((row,i)=>({key:"need-"+i,kind:row.kind,name:row.name,reason:row.reason})),evaluationRequired:true,id:newPlanId,...{chatSource},executionSteps:schedulePlannedSteps.map((title,index)=>({id:newPlanId+":step:"+String(index+1),title,state:"scheduled" as const})),demoScenario:/杯子竞品清单|杯子价格/.test(request)?"cups-price":/印花素材|印花趋势/.test(request)?"print-trends":undefined,createdAt:new Date().toISOString(),name:(scheduledName.trim()||request.slice(0,60)),description:"由当前会话保存的周期执行计划（本地演示，未创建后台调度作业）。目标："+request+"；执行步骤："+schedulePlannedSteps.map((step,i)=>(i+1)+"."+step).join(" → ")+"；资源核对："+matchedTaskNeeds.map(row=>row.name+"："+(row.matched||row.storeReady?"已匹配":"待补充")).join("、"),scope:storeLabel,storeIds:resolveSelectedLinks([...new Set([...selectedResources,...matchedTaskNeeds.flatMap(row=>row.matched?[chatResourceToken(row.matched)]:[])])]).filter(l=>l.kind==="store").map(l=>l.id),resourceIds:resolveSelectedLinks([...new Set([...selectedResources,...matchedTaskNeeds.flatMap(row=>row.matched?[chatResourceToken(row.matched)]:[])])]).filter(l=>l.kind!=="store").map(l=>l.id),resourceRefs:scheduledLinks.filter(l=>l.kind!=="store").map(l=>({id:l.id,kind:l.kind})),resourceSnapshots:scheduledSnapshots,state:"scheduled",time:"未实际调度",frequency:scheduleDescription,paused:true,projectId:linkedProjectId||undefined,history:[{time:"创建时",event:"计划已保存；等待正式调度接入与权限校验"}]};
        saveShowcaseTaskCenterTasks(organizationId,memberId,[task,...rows]);
        appendSavedPlanReply({createdPlanId:newPlanId,text:"已保存定时计划到任务中心「评估中」："+task.name+"。执行安排："+scheduleDescription+"。计划暂处于暂停状态，尚未接入自动调度；可在任务中心查看并管理。"});
        setChatActive(true);setConfirmation(false);setPlanningGoal("");setScheduledSteps(null);setScheduledName("");setScheduleReview(null);setDraft("");onAction("定时计划已提交评估（本地演示）");return;
      }catch{onAction("定时任务保存失败，请检查浏览器存储权限");return;}
    }
    if(modeIndex===2){
      if(productHandoffPlan&&!lockedOriginalTasks.length&&projectEntry.mode!=="rerun"&&(!isLocalProductHandoffPlan(editableProjectSteps)||validSelectedStores.length)){
        onAction("本地交接需保留三项成果的原顺序且不关联店铺；请恢复步骤或改用普通项目计划。");
        return;
      }
      if(existingProjectId){
        const existing=readPreviewProjects(organizationId,memberId).find(project=>project.id===existingProjectId&&project.status!=="已归档");
        if(!existing){onAction("所选项目不存在或已归档，请重新选择");return;}
        if(projectEntry.mode==="plan"){
          if(existing.started){
            const outcome=confirmStartedProjectRevision(organizationId,memberId,existing.id,editableProjectSteps,resolveSelectedLinks(matchingNames),observedTasks);
            onAction(outcome.message);
            if(!outcome.ok)return;
            const replyId=allocateMessageId();
            setMessages(current=>[...current,{id:replyId,role:"assistant",createdProjectId:existing.id,text:outcome.message+" 请返回原项目查看新的待确认任务。"}]);
            setConfirmation(false);setChatActive(true);setModeIndex(0);return;
          }
          const candidateLinks=resolveSelectedLinks(matchingNames);
          const links=candidateLinks.length?candidateLinks:existing.links??[];
          const stages=editableProjectSteps.map(stage=>({title:stage.title,state:"待开始" as const,...stageOutputFields(stage),detail:stage.period+" · "+stage.detail,resourceIds:suggestStageResourceIds({title:stage.title,detail:stage.detail},links)}));
          if(!stages.length||stages.some(stage=>!stage.title.trim()||!stage.detail.trim())){onAction("未生成可执行的任务安排，请补充项目目标");return;}
          savePreviewProject({...existing,...{storeScope:productHandoffPlan?"none" as const:projectStoreScope},evaluationNeeds:projectEvaluationNeeds(productHandoffPlan?[]:projectSuggestedNames,links),stages,links,resources:links.map(link=>link.label),milestone:stages[0].title,
           status:"待确认",evaluationRequired:true,started:false,duration:projectPlan.duration,expectedOutcomes:productHandoffPlan?editableProjectSteps.flatMap(step=>step.expectedOutcome?[step.expectedOutcome]:[]):projectPlan.outcomes,updated:Date.now()},organizationId,memberId);
          const pairId=allocateMessageId(2);
          setMessages(current=>[...current,{id:pairId,role:"user",text:request},{id:pairId+1,role:"assistant",createdProjectId:existing.id,text:"已更新项目启动前的AI规划（演示）：共"+stages.length+"个顺序任务，已核对所选资源。请进入项目查看完整步骤，确认后再启动；本操作未执行原业务任务。"}]);
          setLinkedProjectId(existing.id);setConfirmation(false);setChatActive(true);setModeIndex(0);setDraft("");onAction("项目启动前的AI任务计划已更新");return;
        }
        setLinkedProjectId(existing.id);
        setSelectedResources(old=>[...new Set([...old,existing.name,...(existing.links??[]).filter(link=>link.kind!=="store").map(link=>link.label)])]);
        const activeStoreNames=new Set(readDemoStoreBindings(organizationId).filter(store=>store.ownerMemberId===memberId&&!store.archived&&store.platformStoreId&&store.platformIdStatus!=="获取失败"&&!store.connectionIssue&&demoStoreServiceActive(store)).map(store=>store.name));
        setSelectedStores(existing.scope.split("、").map(name=>name.trim()).filter(name=>activeStoreNames.has(name)));
        const pairId=allocateMessageId(2);
          setMessages(current=>[...current,{id:pairId,role:"user",text:request},{id:pairId+1,role:"assistant",text:"已关联已有项目「"+existing.name+"」，本次会话可继续围绕项目目标开展工作。项目已有资源和任务在「我的项目」及对应业务菜单中管理；关联项目并不自动执行任务。"}]);
        setConfirmation(false);setChatActive(true);setModeIndex(0);setDraft("");onAction("已关联已有项目："+existing.name);return;
      }
      if(["copy","rerun"].includes(projectEntry.mode??"")){
        const source=projectEntry.project;
        if(!source||source.status==="已归档"||(source.lifecycle!=="stopped"&&source.status!=="已完成")){onAction("只有已完成或已停止的项目才能再次执行或复制；已归档项目须先恢复");return;}
        if(!editableProjectSteps.length||editableProjectSteps.some(step=>!step.title.trim()||!step.detail.trim())){onAction("请先确认至少一项有效任务");return;}
        try{
          const previous=readPreviewProjects(organizationId,memberId);
          const originalTasks=readShowcaseTaskCenterTasks(organizationId,memberId,observedTasks).filter(task=>task.projectId===source.id);
          const mode=projectEntry.mode as "copy"|"rerun";
          const next=prepareProjectReuse(source,originalTasks,previous,mode,crypto.randomUUID(),Date.now());
          const links=resolveSelectedLinks(matchingNames);
          const chosenLinks=mode==="rerun"?(source.links??[]).filter(link=>link.status==="演示可引用"):links.length?links:(source.links??[]).filter(link=>link.status==="演示可引用");
          const stages=mode==="rerun"?next.stages??[]:editableProjectSteps.map(step=>({title:step.title.trim(),detail:step.period+" · "+step.detail.trim(),state:"待开始" as const,...stageOutputFields(step),resourceIds:suggestStageResourceIds({title:step.title,detail:step.detail},chosenLinks)}));
          const name=mode==="rerun"?next.name:projectName.trim()||next.name;
          savePreviewProject({...next,...{chatSource,storeScope:productHandoffPlan?"none" as const:projectStoreScope},evaluationRequired:true,evaluationHistory:[],evaluationCheckedAt:undefined,evaluationNeeds:projectEvaluationNeeds(projectSuggestedNames,chosenLinks),name,goal:mode==="rerun"?source.goal:request,scope:mode==="rerun"?source.scope:validSelectedStores.join("、")||source.scope,links:chosenLinks,resources:chosenLinks.map(link=>link.label),stages,milestone:stages[0].title,started:false,updated:Date.now()},organizationId,memberId);
          // Both reuse modes create a new record that must be evaluated before launch.
          setLinkedProjectId(next.id);
          setExistingProjectId(next.id);
          appendSavedPlanReply({createdProjectId:next.id,text:mode==="copy"?"已创建独立可编辑的项目副本「"+name+"」，尚未启动；原项目历史与结果不变。":"已按原计划建立第"+next.executionRound+"次执行「"+name+"」，新轮次进入评估中；原执行记录保持不变。"});
          setConfirmation(false);setChatActive(true);setModeIndex(0);setDraft("");onAction(mode==="rerun"?"新一轮项目已提交评估":"项目副本已保存，尚未启动");return;
        }catch{onAction("保存复用项目计划失败，请检查资源与存储权限");return;}
      }
      if(linkedProjectId){onAction("当前会话已经关联项目，请继续描述工作或新建会话。");setConfirmation(false);return;}
      if(!editableProjectSteps.length||editableProjectSteps.some(stage=>!stage.title.trim()||!stage.detail.trim())){onAction("请保留至少一项有效任务并填写任务名称");return;}
      const resolvedProjectName=projectName.trim()||request.replace(/^(?:帮我|请|创建|新建|建立|一个|做一个|加入)+/g,"").trim().slice(0,32)||"新建业务演示项目";
      try{const links=resolveSelectedLinks(matchingNames);const p=createPreviewProject({name:resolvedProjectName,goal:request,scope:validSelectedStores.join("、"),template:productHandoffPlan?localProductHandoffName:projectEntry.template?.name,templateSnapshot:productHandoffPlan?undefined:projectEntry.template,resources:links.map(link=>link.label)},organizationId,memberId);const stages=editableProjectSteps.map(stage=>({title:stage.title,state:"待开始" as const,...stageOutputFields(stage),detail:stage.period+" · "+stage.detail}));savePreviewProject({...p,...{chatSource,storeScope:productHandoffPlan?"none" as const:projectStoreScope},evaluationRequired:true,evaluationNeeds:projectEvaluationNeeds(productHandoffPlan?[]:projectSuggestedNames,links),links,stages,milestone:stages[0]?.title||"待规划",status:"待确认",started:false,duration:projectPlan.duration,expectedOutcomes:productHandoffPlan?editableProjectSteps.flatMap(step=>step.expectedOutcome?[step.expectedOutcome]:[]):projectPlan.outcomes},organizationId,memberId);setLinkedProjectId(p.id);setSelectedResources(old=>[...new Set([...old,p.name,...links.map(link=>link.label)])]);appendSavedPlanReply({createdProjectId:p.id,text:"已创建本地演示项目："+p.name+"。已进入评估中，项目尚未启动。"});setConfirmation(false);setChatActive(true);setModeIndex(0);setDraft("");return;}catch{onAction("本地项目保存失败，请检查浏览器存储权限");return;}
    }
    const replyByMode = [
      "",
      ["【定时任务演示草案】", "任务：" + request, "执行安排：" + scheduleDescription, "监控范围：" + storeLabel, "你可以继续补充时间、频率或异常提醒规则。"].join("\n"),
      ["【项目计划演示草案】", "项目目标：" + request, "关联范围：" + storeLabel, "建议下一步：拆分阶段目标、里程碑和负责人。"].join("\n"),
      ["【知识条目演示草案】", "整理主题：" + request, "参考资料：" + resourceLabel, "内容已整理为待校对草案，可继续补充来源和适用范围。"].join("\n"),
      ["【技能演示草案】", "技能目标：" + request, "关联资源：" + resourceLabel, "建议补充触发条件、执行步骤和验收标准。"].join("\n"),
      ["【经营报告演示草案】", "报告需求：" + request, "店铺范围：" + storeLabel, "报告结构：经营概览、销售与利润表现、异常变化及建议。"].join("\n"),
    ];
    const pairId=allocateMessageId(2);
    setMessages(current=>[...current,{ id: pairId, role: "user", text: request }, { id: pairId+1, role: "assistant", text: replyByMode[modeIndex] }]);
    setConfirmation(false);
    setChatActive(true);
    setDraft("");
    onAction(mode.action + " · 演示草案已生成");
  };

  return <><div ref={workspaceRef} className={styles.workspace} data-chat-active={chatActive} data-chat-expanded={expanded} style={{"--chat-reclaimed-height":`${reclaimedHeight}px`} as CSSProperties}>
      <section className={styles.composer} aria-label={chatActive ? "会话消息与输入区" : "新建会话输入区"} data-conversation-composer="stable">
        <header className={styles.composerIntro}><div><h2>有什么想交给硕米？</h2><p>{chatActive ? "当前会话的消息和处理结果在这里继续显示，不切换页面。" : "直接描述问题或工作目标，硕米协助整理并回复。"}</p></div><ShowcaseChatNavigation active="new" onNew={startNewConversation} expanded={expanded} onToggleExpanded={toggleExpanded}/></header>
        <div className={styles.thread} ref={threadRef} aria-label="聊天记录" aria-live="polite">{resourceEdit&&<article className={styles.assistantTurn}><span>修改{resourceEditLabel(resourceEdit.kind)}</span><p>已读取「{resourceEdit.original.title}」 V{resourceEdit.version}，并携带当前编辑草稿。请告诉我希望修改哪些内容。</p><div className={styles.approvalActions}><details><summary>查看原始内容 · V{resourceEdit.version}</summary>{resourceEdit.original.fields.map(f=><section key={f.key}><strong>{f.label}</strong><p style={{whiteSpace:"pre-wrap"}}>{f.value}</p></section>)}</details><button type="button" onClick={()=>{const id=allocateMessageId();const item:PreviewMessage={id,role:"assistant",text:"当前修订草稿，尚未保存到原资源。",approval:resourceEdit.kind,resourceEdit,artifactTitle:resourceEdit.draft.title,jobStatus:"ready",outcomeSections:resourceEdit.draft.fields.map(f=>({heading:f.label,content:f.value}))};setMessages(old=>[...old.map(m=>m.resourceEdit?.id===resourceEdit.id?{...m,approval:undefined}:m),item]);openOutcomePreview(item)}} disabled={messages.some(m=>m.resourceEdit?.id===resourceEdit.id&&m.approval)}>查看当前草稿</button></div></article>}{resourceEditSaved&&<p className={styles.threadEmpty}>本次修订已保存。可返回资源库查看新版本。</p>}{automaticEvaluation&&evaluationTarget&&<article className={styles.assistantTurn}><span>AI 自动完成资源补齐</span><p>将使用原任务或项目的要求生成资源草案。成果必须审核后才会关联，原评估不会提前通过。</p>{outcomeApi?<button type="button" disabled={messages.some(m=>m.automaticEvaluation&&m.approval&&(m.jobStatus==="waiting"||m.jobStatus==="running"||m.jobStatus==="ready"))} onClick={()=>{const entry=evaluationEntry||projectEvaluationEntry;const index=evaluationGenerationMode(entry?.need.kind||"");if(entry&&index!==null)void requestOutcome(index,draft.trim()||entry.draft,true)}}>确认 AI 生成</button>:<p role="status">当前未配置正式生成服务，AI 自动完成不可用。可选择已有资源或通过硕米 Chat 定制草案。</p>}</article>}{projectEvaluationEntry&&<article className={styles.assistantTurn}><span>项目评估问题处理</span><p>当前关联：{projectEvaluationEntry.need.name}。确认保存后将尝试关联回原项目，仍需重新评估。</p><a href={"#/workbench/ai/projects/mine?preview=1&projectId="+encodeURIComponent(projectEvaluationEntry.projectId)}>返回原项目评估详情</a></article>}{evaluationEntry&&<article className={styles.assistantTurn}><span>评估问题处理</span><p>当前关联：{evaluationEntry.need.name}。请补充你的具体约束，确认保存后将尝试关联回原任务；仍需重新评估。</p><a href={"#/workbench/ai/tasks/evaluating?preview=1&taskId="+encodeURIComponent(evaluationEntry.taskId)}>返回原任务评估详情</a></article>}{!chatActive && !confirmation && <p className={styles.threadEmpty}>在下方输入需求，消息和处理结果会持续显示在这里。</p>}{messages.map(item => <article key={item.id} id={"preview-chat-message-"+item.id} tabIndex={-1} className={item.role==="user"?styles.userTurn:styles.assistantTurn+(item.cockpitAdvice?" "+styles.cockpitAdviceTurn:"")}><span>{item.role==="user"?"我":item.cockpitAdvice?"硕米 AI":"硕米 AI · 交互演示"}</span>{item.role==="assistant"&&item.cockpitAdvice?<div className={styles.cockpitAdviceMessage} aria-label="店铺经营建议"><header><h3>店铺经营建议</h3><p>{item.cockpitAdvice.scope}</p></header><section><h4>当前经营情况</h4><div className={styles.cockpitAdviceMetrics}>{cockpitAdviceMetrics(item.cockpitAdvice).map((m,i)=><div key={i}><small>{m.label}</small><strong data-risk={m.risk===true}>{m.value}</strong>{m.detail&&<small>{m.detail}</small>}</div>)}</div></section><section><h4>问题分析</h4><div className={styles.cockpitAdviceAnalysis}>{cockpitAdviceAnalysis(item.cockpitAdvice).map(r=><div key={r.title}><strong>{r.title}</strong><p>{r.detail}</p></div>)}</div></section><section><h4>经营建议</h4><ol>{cockpitAdviceSuggestions(item.cockpitAdvice).map((r,i)=><li key={r.title}><span className={styles.cockpitAdviceNumber}>{String(i+1).padStart(2,"0")}</span><div><strong>{r.title}</strong><p>{r.detail}</p></div></li>)}</ol></section><footer>数据来源：运营驾驶舱 · 演示数据（规则分析，未调用大模型）</footer><div className={styles.cockpitAdviceQuestions} aria-label="深入探讨"><small>你可以继续探讨</small><div>{cockpitAdviceQuestions(item.cockpitAdvice).map(q=><button key={q} type="button" onClick={()=>{setModeIndex(0);setConfirmation(false);setDraft(q);document.getElementById("chat-new-prompt")?.focus();}}>{q}</button>)}</div></div></div>:<p>{item.text}</p>}{naturalPlanChoices(item)}{savedTaskLink(item)}{item.createdProjectId&&(()=>{const records=readPreviewProjects(organizationId,memberId).filter(p=>p.id===item.createdProjectId);const project=records.length===1?records[0]:undefined;return project?<div className={styles.projectPlanBlock}><div className={styles.projectPlanHeading}><strong>{project.name}</strong><span>{project.evaluationRequired?"评估中":project.started?"已启动":"待启动"}</span></div><p>当前阶段：{project.milestone} · 进度 {project.progress}%</p><div className={styles.projectProgress}><i style={{width:project.progress+"%"}}/></div><p>下一步：{project.stages?.[0]?.detail||"确认首阶段任务"}</p><footer className={styles.projectPlanFooter}><a href={"#/workbench/ai/projects/mine?preview=1&projectId="+encodeURIComponent(project.id)}>查看项目</a>{!project.evaluationRequired&&!project.started&&project.status!=="已归档"&&<button type="button" className={styles.primary} onClick={()=>startProject(project.id)}>启动项目</button>}</footer></div>:<p>原项目当前不可查看。</p>})()}{item.approval && <div className={styles.approvalActions}><span>{item.jobStatus==="ready"?"草案已就绪，请打开预览审核":item.jobStatus==="running"?"服务端正在生成，可关闭页面后回来查看":item.jobStatus==="blocked"?"需要补充资料原文":item.jobStatus==="failed"?"生成失败，需要重试":"生成请求待处理"}</span><div>{item.jobStatus==="ready"?<><button className={styles.approveButton} onClick={()=>openOutcomePreview(item)}>查看并修改</button></>:item.jobStatus==="blocked"?item.approval==="knowledge"?<button onClick={()=>{const original=messages.slice(0,messages.findIndex(m=>m.id===item.id)).reverse().find(m=>m.role==="user");setModeIndex(3);setDraft((original?.text||"整理商品适配规则")+"\n资料原文：");document.getElementById("chat-new-prompt")?.focus()}}>补充资料原文</button>:<span>生成服务未接入</span>:item.jobStatus==="failed"?<button onClick={()=>resumeGeneration(item)}>重试生成</button>:<button type="button" disabled>生成中</button>}</div></div>}</article>)}
        {confirmation && <section className={styles.inlineConfirmation} aria-label="会话内确认任务">
        {(modeIndex===1||modeIndex===2||modeIndex===6)&&<button type="button" className={styles.taskPlanClose} aria-label={modeIndex===1?"关闭定时规划":modeIndex===2?"关闭项目规划":"关闭任务规划"} title="关闭规划" onClick={()=>{setConfirmation(false);setPlanDetailExpanded(false);setProjectResourceDraft(null);document.getElementById("chat-new-prompt")?.focus()}}>×</button>}
        {modeIndex!==6&&modeIndex!==1&&modeIndex!==2&&<header><div><h2 id="chat-confirm-title">{modeIndex===2?"项目方案":`确认${mode.title}`}</h2><p>{modeIndex===2?"已根据你的目标整理计划，请审核后确认。":"请核对当前内容和关联范围，再继续下一步。"}</p></div><button aria-label="关闭" onClick={() => setConfirmation(false)}>×</button></header>}
        {(modeIndex===1||modeIndex===2||modeIndex===6)&&!planDetailExpanded&&<div className={styles.conversationPlanSummary} data-density={(modeIndex===2?(projectName.trim()||projectPlan.goal||planningText):modeIndex===1?planningText:(taskTitle.trim()||planningText)).length>75?"spacious":"compact"} aria-label={modeIndex===2?"项目规划摘要":modeIndex===1?"定时任务规划摘要":"任务规划摘要"}>
          <div className={styles.conversationPlanTop}><strong>{modeIndex===2?"项目计划已整理":modeIndex===1?"定时计划已整理":"任务计划已整理"}</strong><span>{modeIndex===1?scheduleDescription:(modeIndex===2?editableProjectSteps.length:taskDraftSteps.length)+" 个"+(modeIndex===2?"任务":"步骤")}</span></div>
          <div className={styles.conversationPlanNameLine}>
            {summaryNameEditing?<input aria-label={modeIndex===2?"项目名称":modeIndex===1?"定时任务名称":"任务名称"} value={modeIndex===2?projectName:modeIndex===1?scheduledName:taskTitle} onChange={e=>{if(modeIndex===2)setProjectName(e.target.value);else if(modeIndex===1)setScheduledName(e.target.value);else setTaskTitle(e.target.value)}} placeholder={summaryPlanName||"输入名称"}/>:<strong>{summaryPlanName||"未命名任务"}</strong>}
            {!(modeIndex===2&&lockedOriginalTasks.length>0)&&<button type="button" onClick={()=>{if(!summaryNameEditing){if(modeIndex===1&&!scheduledName.trim())setScheduledName(summaryPlanName.slice(0,60));if(modeIndex===6&&!taskTitle.trim())setTaskTitle(summaryPlanName.slice(0,60));if(modeIndex===2&&!projectName.trim())setProjectName(summaryPlanName.slice(0,60))}setSummaryNameEditing(value=>!value)}}>{summaryNameEditing?"完成":"修改名称"}</button>}
          </div>
          <p className={styles.conversationPlanGoal}><span className={styles.conversationPlanGoalText}>{planningText}</span></p>
          {naturalPlanCorrection()}
          {modeIndex===2?<>{newProductHandoffControl()}{projectScopeControl()}</>:null}
          <ol>{(modeIndex===1?schedulePlannedSteps:modeIndex===2?editableProjectSteps.map(x=>x.title):taskDraftSteps).slice(0,3).map((step,i)=><li key={i}><b>{String(i+1).padStart(2,"0")}</b><span>{step}</span></li>)}</ol>
          {(modeIndex===1?schedulePlannedSteps.length:modeIndex===2?editableProjectSteps.length:taskDraftSteps.length)>3&&<small>另外还有 {(modeIndex===1?schedulePlannedSteps.length:modeIndex===2?editableProjectSteps.length:taskDraftSteps.length)-3} 个步骤，可在完整规划中查看</small>}
          {modeIndex===6&&<p className={styles.conversationPlanNeeds}>{matchedTaskNeeds.some(row=>!row.matched&&!row.storeReady)?matchedTaskNeeds.filter(row=>!row.matched&&!row.storeReady).length+" 项资源待补充":"执行准备已匹配"}</p>}
          {modeIndex===2&&(projectNeedsStore&&!validSelectedStores.length||missingProjectKinds.length>0)&&<p className={styles.conversationPlanNeeds}>{(projectNeedsStore&&!validSelectedStores.length?1:0)+missingProjectKinds.length} 项资源待核对</p>}
          {modeIndex===1&&<p className={styles.conversationPlanNeeds}>创建后暂停{matchedTaskNeeds.some(row=>!row.matched&&!row.storeReady)?" · "+matchedTaskNeeds.filter(row=>!row.matched&&!row.storeReady).length+" 项资源待补充":""}</p>}
          <div className={styles.conversationPlanReview}>
            {projectEntry.mode!=="rerun"&&<button type="button" className={styles.conversationPlanCheckButton} onClick={checkPlanningSummary}>AI 检查优化</button>}
            {modeIndex===1&&scheduleReview&&scheduleReview.fingerprint===scheduleReviewFingerprint&&<div className={styles.conversationPlanReviewResult} role="status"><strong>{scheduleReview.issues.length?scheduleReview.issues.length+" 项待核对":"检查通过"}</strong>{scheduleReview.issues.map((issue,i)=><p key={i}>{issue}</p>)}{scheduleReview.suggestion&&<button type="button" onClick={()=>{setScheduledSteps([...schedulePlannedSteps,scheduleReview.suggestion!]);setScheduleReview(null)}}>确认添加建议步骤</button>}</div>}
            {modeIndex===2&&projectPlanCheck&&projectPlanCheck.fingerprint===projectCheckFingerprint&&<div className={styles.conversationPlanReviewResult} role="status"><strong>{projectPlanCheck.issues.length?projectPlanCheck.issues.length+" 项待核对":"检查通过"}</strong>{projectPlanCheck.issues.map((issue,i)=><p key={i}>{issue}</p>)}{projectPlanCheck.suggestion&&<button type="button" onClick={()=>{setProjectSteps(rows=>[...(rows??projectPlan.stages),{title:projectPlanCheck.suggestion!,detail:"核对实际成果并提交人工确认",period:"按顺序"}]);setProjectPlanCheck(null)}}>确认添加建议任务</button>}</div>}
            {modeIndex===6&&taskOptimization&&taskOptimization.fingerprint===currentTaskFingerprint&&<div className={styles.conversationPlanReviewResult} role="status"><strong>{taskOptimization.issues.length?taskOptimization.issues.length+" 项待核对":"检查通过"}</strong>{taskOptimization.issues.map((issue,i)=><p key={i}>{issue}</p>)}{JSON.stringify(taskOptimization.proposed)!==JSON.stringify(taskDraftSteps)&&<button type="button" onClick={()=>{setTaskSteps(taskOptimization.proposed);setTaskOptimization(null)}}>确认应用优化步骤</button>}</div>}
          </div>
          <div className={styles.conversationPlanButtons}>
             <button type="button" onClick={()=>setPlanDetailExpanded(true)}>查看／调整计划</button>
             <button type="button" className={styles.primary} onClick={confirmAction}>{modeIndex===2?(existingProjectId?(lockedOriginalTasks.length?"确认修改项目":"确认保存项目计划"):projectEntry.mode==="rerun"?"确认再次执行":projectEntry.mode==="copy"?"确认复制项目":"确认创建项目"):modeIndex===1?"确认创建定时任务":"确认创建任务"}</button>
          </div>
        </div>}
        {modeIndex===1&&planDetailExpanded&&<div className={styles.schedulePlanDetails}><div className={styles.projectPlanHeading}><strong>执行安排</strong><button type="button" className={styles.projectTextButton} onClick={()=>setPlanDetailExpanded(false)}>返回摘要</button></div><label className={styles.scheduleNameField}>定时任务名称<input aria-label="定时任务名称" value={scheduledName} onChange={e=>setScheduledName(e.target.value)} placeholder={planningText.split(/[，。；\n]/)[0].slice(0,50)||"输入定时任务名称"}/></label><button type="button" className={styles.projectTextButton} onClick={reviewScheduledPlan}>AI 检查优化</button>{scheduleReview&&scheduleReview.fingerprint===scheduleReviewFingerprint&&<div className={styles.conversationPlanReviewResult} role="status"><strong>{scheduleReview.issues.length?scheduleReview.issues.length+" 项待核对":"检查通过"}</strong>{scheduleReview.issues.map((issue,i)=><p key={i}>{issue}</p>)}{scheduleReview.suggestion&&<button type="button" onClick={()=>{setScheduledSteps([...schedulePlannedSteps,scheduleReview.suggestion!]);setScheduleReview(null)}}>确认添加建议步骤</button>}</div>}<p className={styles.conversationPlanGoal}><span className={styles.conversationPlanGoalText}>{planningText}</span></p>

          <section className={styles.scheduleFields} aria-label="定时安排"><label><span>执行频率</span><select value={scheduleFrequency} onChange={event=>setScheduleFrequency(event.target.value)}><option value="daily">每天</option><option value="weekly">每周</option><option value="monthly">每月</option></select></label>{scheduleFrequency==="weekly"&&<label><span>星期</span><select value={scheduleWeekday} onChange={event=>setScheduleWeekday(event.target.value)}>{weekdayNames.map((day,index)=><option key={day} value={index}>{day}</option>)}</select></label>}{scheduleFrequency==="monthly"&&<label><span>日期</span><select value={scheduleMonthday} onChange={event=>setScheduleMonthday(event.target.value)}>{Array.from({length:28},(_,i)=>String(i+1)).map(day=><option key={day} value={day}>{day}日</option>)}</select></label>}<label><span>时间</span><input type="time" value={scheduleTime} onChange={event=>setScheduleTime(event.target.value)}/></label></section><section className={styles.scheduleStepsSection}><div className={styles.projectPlanHeading}><strong>执行步骤</strong><button type="button" className={styles.projectTextButton} onClick={()=>setScheduledSteps([...schedulePlannedSteps,"新执行步骤"])}>+ 添加</button></div><ol className={styles.taskSimpleSteps}>{schedulePlannedSteps.map((step,i)=><li key={i}><b>{String(i+1).padStart(2,"0")}</b><input aria-label={"定时任务步骤"+(i+1)} value={step} onChange={event=>setScheduledSteps(schedulePlannedSteps.map((value,j)=>i===j?event.target.value:value))}/><button type="button" aria-label={"删除定时步骤"+(i+1)} disabled={schedulePlannedSteps.length<=1} onClick={()=>setScheduledSteps(schedulePlannedSteps.filter((_,j)=>j!==i))}>×</button></li>)}</ol></section><div className={styles.scheduleMissingResources}><strong>执行准备</strong>{matchedTaskNeeds.filter(row=>!row.matched&&!row.storeReady).map(row=><div className={styles.taskPreparationRow} key={row.kind+row.name}><div><strong>{resourceKindLabel(row.kind)} · {row.name}</strong></div><div className={styles.taskPreparationActions}><button type="button" onClick={()=>{if(row.kind==="store"){setPendingStores(selectedStores);setDrawer("stores")}else{setResourceTab(row.kind==="data"?"我的数据":row.kind==="skill"?"我的技能":row.kind==="knowledge"?"我的知识库":"我的报告");setPendingResources(normalizeChatResources(resourceCatalog,selectedResources));setDrawer("resources")}}}>选择已有</button>{(row.kind==="skill"||row.kind==="knowledge")&&<button type="button" onClick={()=>{if(row.kind==="skill"||row.kind==="knowledge")openAiProjectDraft(row.kind,row.name)}}>AI 创建</button>}</div></div>)}{matchedTaskNeeds.every(row=>row.matched||row.storeReady)&&<p className={styles.taskPreparationReady}>✓ 所需资源已匹配</p>}{projectResourceDraft&&<div className={styles.projectAiDraft}><label>名称<input value={projectResourceDraft.name} onChange={event=>setProjectResourceDraft(v=>v?{...v,name:event.target.value}:v)}/></label><label>内容<textarea value={projectResourceDraft.content} rows={4} onChange={event=>setProjectResourceDraft(v=>v?{...v,content:event.target.value}:v)}/></label><div className={styles.projectAiDraftFooter}><button type="button" onClick={()=>setProjectResourceDraft(null)}>取消</button><button type="button" className={styles.primary} onClick={saveAiProjectDraft}>保存并关联</button></div></div>}</div><div className={styles.conversationPlanButtons}><button type="button" className={styles.primary} onClick={confirmAction}>确认创建定时任务</button></div></div>}
        {modeIndex===2&&planDetailExpanded&&<div className={styles.projectPlan}>
          <section className={styles.projectGoalCompact}>
            <div className={styles.projectGoalCompactTop}>
              <div className={styles.projectGoalCompactTitle}><strong>{projectName.trim()||"新建项目"}</strong>{!lockedOriginalTasks.length&&projectEntry.mode!=="rerun"&&<button type="button" onClick={()=>setProjectNameEditing(value=>!value)}>{projectNameEditing?"完成":"修改名称"}</button>}</div>
              <button type="button" className={styles.projectTextButton} onClick={()=>setPlanDetailExpanded(false)}>返回摘要</button>
            </div>
            {projectNameEditing&&<input className={styles.projectGoalCompactInput} aria-label="项目名称" value={projectName} onChange={event=>{setProjectName(event.target.value);setProjectPlanCheck(null)}} placeholder={planningText.split(/[，。；\n]/)[0].slice(0,32)||"输入项目名称"}/>}
            <p>{projectPlan.goal}</p>
            {naturalPlanCorrection()}{newProductHandoffControl()}{projectScopeControl()}
            <div className={styles.projectGoalCompactActions}>
              <span>{projectPlan.duration}</span>
              {projectEntry.mode!=="rerun"&&<button type="button" onClick={checkProjectPlan}>AI 检查优化</button>}
            </div>
            {projectPlanCheck&&projectPlanCheck.fingerprint===projectCheckFingerprint&&<div className={styles.projectPlanCheckResults} role="status">
              <strong>{projectPlanCheck.issues.length?"检查发现 "+projectPlanCheck.issues.length+" 项待核对":"当前规划检查通过"}</strong>
              {projectPlanCheck.issues.length>0&&<ul>{projectPlanCheck.issues.map((issue,index)=><li key={index}>{issue}</li>)}</ul>}
              {projectPlanCheck.suggestion&&<button type="button" onClick={()=>{setProjectSteps(rows=>[...(rows??projectPlan.stages),{title:projectPlanCheck.suggestion!,detail:"根据实际执行结果提交用户确认，不直接修改平台数据",period:"按顺序"}]);setProjectPlanCheck(null)}}>确认添加建议任务</button>}
              <button type="button" onClick={()=>setProjectPlanCheck(null)}>关闭</button>
            </div>}
          </section>
          {projectEntry.mode==="rerun"&&<p role="status" className={styles.conversationPlanNeeds}>再次执行：沿用原项目任务及资源，建立新的执行轮次并创建待处理任务。要修改方案请使用「复制项目」。</p>}
          {projectEntry.mode==="copy"&&<p role="status" className={styles.conversationPlanNeeds}>复制项目：新建可编辑的项目草案，不自动启动。</p>}
          {(!existingProjectId||projectEntry.mode==="plan")&&<>
          {lockedOriginalTasks.length>0&&<p role="status" className={styles.conversationPlanNeeds}>正在修改当前项目：已完成、进行中及有执行结果的任务保持锁定；尚未执行的任务可以修改，允许在末尾新增任务。确认后只更新原项目的未执行部分。</p>}
           <div className={styles.projectPlanColumns} data-compact="true">
           <section className={`${styles.projectPlanBlock} ${styles.projectStagesBlock}`} aria-label="项目执行计划">
            <div className={styles.projectPlanHeading}><div className={styles.projectSectionTitle}><span className={styles.projectSectionIndex}>01</span><strong>项目任务计划</strong></div><div className={styles.planningHeadingActions}><small>共 {editableProjectSteps.length} 项任务</small>{projectEntry.mode!=="rerun"&&<button type="button" className={styles.projectTextButton} onClick={()=>{setProjectEditingStep(editableProjectSteps.length);setProjectSteps(rows=>[...(rows??projectPlan.stages),{title:"",detail:"",period:"按顺序"}])}}>+ 添加任务</button>}</div></div>
            <ol className={styles.projectPhases}>{editableProjectSteps.map((stage,index)=><li key={index} className={styles.projectPhaseCard}>
              <b>{String(index+1).padStart(2,"0")}</b>
              {projectEditingStep===index?
                <div className={styles.projectStageEditor}>
                  <label>任务名称<input aria-label={"任务"+(index+1)+"名称"} value={stage.title} onChange={e=>setProjectSteps(rows=>(rows??projectPlan.stages).map((row,i)=>i===index?{...row,title:e.target.value}:row))}/></label>
                  <label>执行内容<textarea aria-label={"任务"+(index+1)+"内容"} rows={2} value={stage.detail} onChange={e=>setProjectSteps(rows=>(rows??projectPlan.stages).map((row,i)=>i===index?{...row,detail:e.target.value}:row))}/></label>
                </div>:
                <div className={styles.projectStageDisplay}>
                  <strong>{stage.title||"未命名任务"}</strong>
                  <span>{stage.detail||"尚未填写执行内容"}</span>
                </div>}
              <div className={styles.planningTaskActions}>{projectEntry.mode==="rerun"?<small>沿用原计划 · 只读</small>:lockedOriginalTasks[index]&&lockedProjectTask(lockedOriginalTasks[index])?<small title="任务已执行，历史记录不可修改">已开始/已完成 · 锁定</small>:<><button type="button" onClick={()=>setProjectEditingStep(projectEditingStep===index?null:index)}>{projectEditingStep===index?"完成":"修改"}</button>{!lockedOriginalTasks.length&&<button type="button" aria-label={"删除任务"+(index+1)} onClick={()=>{setProjectSteps(rows=>(rows??projectPlan.stages).filter((_,i)=>i!==index));setProjectEditingStep(null)}}>删除</button>}</>}</div>
            </li>)}</ol>
           </section>
           <section className={`${styles.projectPlanBlock} ${styles.projectResourcesBlock}`} aria-label="关联资源">
            <div className={styles.projectPlanHeading}><div className={styles.projectSectionTitle}><span className={styles.projectSectionIndex}>02</span><strong>执行准备</strong></div><small>{(projectNeedsStore&&!validSelectedStores.length?1:0)+missingProjectKinds.length} 项待处理</small></div>
            <div className={styles.projectResourceCards}>
            {projectNeedsStore&&!validSelectedStores.length&&<div className={styles.projectResourceLine}>
             <div><strong>目标店铺</strong><small>请选择已绑定店铺</small></div>
             
             <button type="button" onClick={()=>{setPendingStores(selectedStores);setDrawer("stores")}}>{validSelectedStores.length?"更换":"选择店铺"}</button>
            </div>}
            {missingProjectKinds.map(item=><div className={styles.projectResourceLine} key={item.kind+item.name}>
              <div><strong>{item.kind==="knowledge"?"知识库":"技能"} · {item.name}</strong></div>
              
              <div className={styles.projectResourceActions}><button type="button" onClick={()=>openProjectResource(item.kind)}>选已有</button><button type="button" className={styles.projectAiCreateButton} onClick={()=>openAiProjectDraft(item.kind,item.name)}>AI 创建</button></div>
            </div>)}
            </div>
            {!projectStoreScope&&<p className={styles.projectResourceHint}>店铺依赖尚待核对。</p>}{projectStoreScope&&!missingProjectKinds.length&&(!projectNeedsStore||validSelectedStores.length>0)&&<p className={styles.projectResourceHint}>✓ 当前已选资源已匹配；启动前仍需核对执行条件</p>}
            
             {projectResourceDraftNotice&&<p className={styles.projectResourceHint} role="status">{projectResourceDraftNotice}</p>}
             {projectResourceDraft&&<div className={styles.projectAiDraft} aria-label="AI创建资源草案">
               <div className={styles.projectPlanHeading}><strong>{projectResourceDraft.kind==="knowledge"?"AI创建知识库":"AI创建技能"}</strong><button type="button" onClick={()=>setProjectResourceDraft(null)}>关闭</button></div>
               <label>资源名称<input value={projectResourceDraft.name} onChange={e=>setProjectResourceDraft(d=>d?{...d,name:e.target.value}:d)}/></label>
               <label>草案内容<textarea rows={7} value={projectResourceDraft.content} onChange={e=>setProjectResourceDraft(d=>d?{...d,content:e.target.value}:d)}/></label>
               <div className={styles.projectAiDraftFooter}><button type="button" onClick={()=>setProjectResourceDraft(null)}>取消</button><button type="button" className={styles.primary} onClick={saveAiProjectDraft}>确认保存并引用</button></div>
             </div>}
            {invalidResourceNames.length>0&&<p className={styles.projectResourceHint}>未找到的资源不会被引用：{invalidResourceNames.join("、")}</p>}
           </section>
          </div>
          </>}
          <footer className={styles.projectPlanFooter}><button className={styles.primary} type="button" onClick={confirmAction}>{existingProjectId?(projectEntry.mode==="plan"?(lockedOriginalTasks.length?"确认修改项目":"保存AI规划"):"确认加入项目"):projectEntry.mode==="rerun"?"确认再次执行":projectEntry.mode==="copy"?"确认复制项目":"确认创建项目"}</button></footer>
        </div>}
        {modeIndex===6&&planDetailExpanded&&<div className={styles.planningTaskWorkspace} aria-label="任务规划方案">
          <section className={styles.projectPlanBlock}><div className={styles.projectPlanHeading}><strong>01 · 任务目标</strong><button type="button" className={styles.projectTextButton} onClick={()=>setPlanDetailExpanded(false)}>返回摘要</button></div>
            <label className={styles.taskNameInline}><span>任务名称</span><textarea aria-label="任务名称" rows={2} value={taskTitle} onChange={e=>setTaskTitle(e.target.value)} placeholder={planningText||"输入任务名称"}/></label>
            <p className={styles.taskGoalNote}>{planningText}</p>
          </section>
          <section className={styles.projectPlanBlock}>
            <div className={styles.projectPlanHeading}><strong>02 · AI 执行计划</strong><div className={styles.taskPlannerActions}><button type="button" className={styles.projectTextButton} onClick={reviewTaskPlan}>AI 检查优化</button><button type="button" className={styles.projectTextButton} onClick={()=>{setTaskSteps([...taskDraftSteps,"新执行步骤"]);setTaskOptimization(null)}}>+ 添加</button></div></div>
            {taskOptimization&&taskOptimization.fingerprint===currentTaskFingerprint&&<div className={styles.taskPlanReview} role="status"><strong>{taskOptimization.issues.length?"检查发现 "+taskOptimization.issues.length+" 项":"检查通过"}</strong>{taskOptimization.issues.length>0&&<ul>{taskOptimization.issues.map((msg,i)=><li key={i}>{msg}</li>)}</ul>}{JSON.stringify(taskOptimization.proposed)!==JSON.stringify(taskDraftSteps)&&<button type="button" onClick={()=>{setTaskSteps(taskOptimization.proposed);setTaskOptimization(null);setTaskStepOverrides({})}}>应用优化建议</button>}<button type="button" className={styles.taskReviewDismiss} onClick={()=>setTaskOptimization(null)}>关闭</button></div>}
            <ol className={styles.taskSimpleSteps}>{taskDraftSteps.map((step,i)=><li key={i}><b>{String(i+1).padStart(2,"0")}</b><input aria-label={"执行步骤"+(i+1)} value={step} onChange={e=>{setTaskSteps(taskDraftSteps.map((v,j)=>i===j?e.target.value:v));setTaskOptimization(null)}}/><button type="button" aria-label={"删除步骤"+(i+1)} disabled={taskDraftSteps.length<=1} onClick={()=>{setTaskSteps(taskDraftSteps.filter((_,j)=>j!==i));setTaskStepOverrides({});setTaskOptimization(null)}}>×</button></li>)}</ol>
          </section>
          <section className={styles.projectPlanBlock}>
            {(()=>{
              const missing=matchedTaskNeeds.filter(row=>!row.storeReady&&!row.matched);
              const count=missing.length;
              return <><div className={styles.projectPlanHeading}><strong>03 · 执行准备</strong><small>{count?count+" 项待处理":"准备完成"}</small></div>
                {count?missing.map(row=><div key={row.kind+row.name} className={styles.taskPreparationRow}><div><strong>{resourceKindLabel(row.kind)} · {row.name}</strong><small>{row.kind==="store"?"请选择已绑定店铺":row.kind==="data"?"请选择已有商品或数据":row.kind==="report"?"需要参考报告":"尚未找到合适资源"}</small></div><div className={styles.taskPreparationActions}><button type="button" onClick={()=>{if(row.kind==="store"){setPendingStores(selectedStores);setDrawer("stores")}else{setResourceTab(row.kind==="data"?"我的数据":row.kind==="skill"?"我的技能":row.kind==="knowledge"?"我的知识库":"我的报告");setPendingResources(normalizeChatResources(resourceCatalog,selectedResources));setDrawer("resources")}}}>选择已有</button>{row.creatable&&<button type="button" className={styles.primary} onClick={()=>{if(row.kind==="report"){setProjectResourceDraftNotice("请使用硕米 Chat 调研生成真实报告，完成后回到任务引用；演示模式不能凭空生成调研结论。");setConfirmation(false);setModeIndex(5);setDraft("请根据可核验的资料调研生成："+(taskTitle.trim()||draft)+" 所需的参考报告，并明确注明来源与待核实内容。")}else{openAiProjectDraft(row.kind==="skill"?"skill":"knowledge",row.name)}}}>{row.kind==="report"?"AI 调研生成":"AI 创建"}</button>}</div></div>):<p className={styles.taskPreparationReady}>✓ 已匹配所需资源</p>}
              </>;
            })()}
            {projectResourceDraftNotice&&<p className={styles.taskResourceHint} role="status">{projectResourceDraftNotice}</p>}
            {projectResourceDraft&&<div className={styles.projectAiDraft} aria-label="AI创建资源草案"><div className={styles.projectPlanHeading}><strong>创建{projectResourceDraft.kind==="skill"?"技能":"知识库"}</strong><button type="button" onClick={()=>setProjectResourceDraft(null)}>关闭</button></div><label>名称<input value={projectResourceDraft.name} onChange={e=>setProjectResourceDraft(v=>v?{...v,name:e.target.value}:v)}/></label><label>内容<textarea rows={5} value={projectResourceDraft.content} onChange={e=>setProjectResourceDraft(v=>v?{...v,content:e.target.value}:v)}/></label><div className={styles.projectAiDraftFooter}><button type="button" onClick={()=>setProjectResourceDraft(null)}>取消</button><button type="button" className={styles.primary} onClick={saveAiProjectDraft}>确认保存并引用</button></div></div>}
          </section>
          <footer className={styles.projectPlanFooter}><button type="button" className={styles.primary} disabled={!taskDraftSteps.every(x=>x.trim())} onClick={confirmAction}>确认创建任务</button></footer>
        </div>}
        {modeIndex!==1&&modeIndex!==2&&modeIndex!==6&&<>
        <div className={styles.confirmSummary}>{modeIndex === 1 && <><span>执行安排</span><strong>{scheduleDescription}</strong></>}<span>执行方式</span><strong>{mode.title}</strong><span>工作内容</span><p>{draft}</p><span>关联店铺</span><p>{selectedStores.length ? selectedStores.join("、") : "未关联店铺"}</p><span>引用资源</span><p>{selectedResources.length ? selectedResourceNames.join("、") : "由硕米自动匹配"}</p></div>
        <footer className={styles.drawerFooter}><button onClick={() => setConfirmation(false)}>返回修改</button><button type="button" aria-expanded={confirmDetailsOpen} onClick={()=>setConfirmDetailsOpen(value=>!value)}>{confirmDetailsOpen?"收起详情":"查看详情"}</button><button className={styles.primary} onClick={confirmAction}>确认并继续</button></footer>
        {confirmDetailsOpen&&<section className={styles.draftDetails} aria-label="当前任务计划完整详情">
          <header><strong>{mode.title} · 草案详情</strong><small>核对信息及执行边界</small></header>
          <dl><div><dt>工作目标</dt><dd>{draft||"待补充"}</dd></div>
           {modeIndex===2&&<div><dt>项目</dt><dd>{existingProjectId?availableProjects.find(project=>project.id===existingProjectId)?.name||"待重新选择":projectName||"待填写"}</dd></div>}
           {modeIndex===1&&<div><dt>执行频率</dt><dd>{scheduleDescription}</dd></div>}
           <div><dt>业务范围</dt><dd>{selectedStores.length?selectedStores.join("、"):"尚未指定店铺"}</dd></div>
           <div><dt>关联资源</dt><dd>{selectedResources.length?selectedResourceNames.join("、"):"未手动关联，需执行时确认可用资源"}</dd></div>
           <div><dt>当前状态</dt><dd>等待确认 · 本地交互演示</dd></div></dl>
          <div className={styles.draftDetailsUsage}><strong>确认后如何处理</strong>
           <span>{modeIndex===2?"仅保存演示项目与关联资料；不会自动启动后台持续执行。需在任务中心发起和确认具体任务。":modeIndex===1?"保存到任务中心「定时任务」，默认暂停；尚未建立后台调度或真实执行。":"保存到任务中心待确认；具体执行仍需在任务中心审核，不会自动修改业务。"}</span></div>
        </section>}
        </>}
        </section>}
        {feedback && <p role="status" className={styles.threadEmpty}>{feedback}</p>}
        </div>
        <label className={styles.srOnly} htmlFor="chat-new-prompt">描述你的业务目标</label>
        <textarea id="chat-new-prompt" maxLength={2000} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); submit(); } }} placeholder={modeIndex===0?"向硕米提问，或描述你想完成的任务…":mode.placeholder} />
        {resourceEdit&&<div className={styles.selectedTags} data-edit-reference={resourceEdit.kind}><span>已引用{resourceEditLabel(resourceEdit.kind)} · {resourceEdit.original.title} · V{resourceEdit.version}</span></div>}
        {(selectedResources.length > 0 || selectedStores.length > 0 || files.length > 0) && <div className={styles.selectedTags}>
          {selectedStores.map(item => <span key={`store-${item}`}>店铺 · {item}<button aria-label={`移除${item}`} onClick={() => setSelectedStores(selectedStores.filter(value => value !== item))}>×</button></span>)}
          {selectedResources.map(item => <span key={`resource-${item}`}>资源 · {chatResourceName(resourceCatalog,item)}{!findChatResource(resourceCatalog,item)?.available?"（不可用）":""}<button aria-label={`移除${chatResourceName(resourceCatalog,item)}`} onClick={() => setSelectedResources(selectedResources.filter(value => value !== item))}>×</button></span>)}
          {files.map(item => <span key={`file-${item}`}>资料 · {item}<button aria-label={`移除${item}`} onClick={() => setFiles(files.filter(value => value !== item))}>×</button></span>)}
        </div>}
        <input ref={fileInput} className={styles.srOnly} type="file" multiple onChange={event => {
          const next = Array.from(event.target.files ?? []).map(file => file.name);
          setFiles(current => [...current, ...next]);
          event.target.value = "";
        }} />
        <footer className={styles.composerFooter}>
          <div className={styles.composerTools}>
            <button className={styles.iconButton} aria-label="上传资料" title="上传资料" onClick={() => fileInput.current?.click()}>＋</button>
            <button onClick={() => { setPendingResources(normalizeChatResources(resourceCatalog,selectedResources)); setDrawer("resources"); }}>资源与能力</button>
            <button onClick={() => { setPendingStores(selectedStores); setDrawer("stores"); }}>关联店铺{selectedStores.length ? ` · ${selectedStores.length}` : ""}</button>
          </div>
          <div className={styles.sendGroup}><button className={styles.primary} onClick={submit}>{modeIndex===0?"发送消息":mode.action}</button></div>
        </footer>
      </section>
      <aside className={styles.modePanel} aria-label="选择执行方式">
        <section className={styles.modePicker}><header className={styles.modePickerIntro}><h2>选择工作方式</h2><p>可选捷径。不选也能直接描述需求。</p></header><div className={styles.modeList}>{modeOrder.map(index => {const item=modes[index];return <div key={item.title} className={styles.modeOptionRow}>
          <button type="button" className={index === modeIndex ? styles.modeSelected : ""} onClick={() => {if(resourceEdit&&index!==0){onAction("当前会话正在修改已引用资源。如需开展其他工作，请新建会话。");return;}setModeIndex(index);setNaturalIntentPlan(false);setConfirmation(false)}} aria-pressed={index === modeIndex}>
            <i data-tone={index} /><span><strong>{item.title}</strong></span>
          </button>
          <button type="button" className={styles.modeViewButton} aria-label={"介绍"+item.title} onClick={()=>setGuideFor(index)}>介绍</button>
        </div>})}</div></section><section className={styles.examples}>
        <header><h2>试试这样说</h2><span>·</span><p>点击示例可放入输入区</p></header>
        <div>{mode.examples.map(([title, detail, prompt], index) => <button key={title} onClick={() => choosePrompt(prompt)}>
          <b data-tone={index}>0{index + 1}</b><span><strong>{title}</strong><small>{detail}</small></span>
        </button>)}</div>
      </section>
      </aside>


    {expandedDraftId!==null&&(()=>{const item=messages.find(message=>message.id===expandedDraftId&&message.approval);if(!item||item.jobStatus!=="ready"||!item.outcomeSections?.length)return null;const kind=item.approval!;const editing=kind==="knowledge"?knowledgeDraftSections:artifactDraft?.kind===kind?artifactDraft.fields.map(f=>({heading:f.label,content:f.value})):null;const previewTitle=kind==="knowledge"?knowledgeDraftTitle:artifactDraft?.kind===kind?artifactDraft.title:item.artifactTitle||item.outcomeSections[0]?.heading;return <div className={styles.outcomeBackdrop} onMouseDown={event=>{if(event.target===event.currentTarget)setExpandedDraftId(null)}}><section className={styles.outcomeDialog} data-artifact-kind={kind} role="dialog" aria-modal="true" aria-label={kind==="knowledge"?"知识条目编辑与审核":kind==="skill"?"技能定义编辑与审核":"报告编辑与审核"}>

    <header className={styles.artifactReaderHeader}>
      <div className={styles.artifactReaderIdentity}>
        <small>{kind==="knowledge"?"我的知识库 / 编辑内容":kind==="skill"?"我的技能 / 编辑内容":"我的报告 / 编辑内容"}</small>
        {editing?<textarea rows={2} ref={node=>{if(node){node.style.height="auto";node.style.height=node.scrollHeight+"px"}}} onInput={event=>{event.currentTarget.style.height="auto";event.currentTarget.style.height=event.currentTarget.scrollHeight+"px"}} id="outcome-preview-title" className={styles.artifactReaderTitleInput} aria-label={kind==="knowledge"?"知识名称":kind==="skill"?"技能名称":"报告名称"} value={kind==="knowledge"?knowledgeDraftTitle:artifactDraft?.title||""} onChange={event=>{if(kind==="knowledge")setKnowledgeDraftTitle(event.target.value.replace(/\r?\n/g,""));else setArtifactDraft(old=>old?{...old,title:event.target.value.replace(/\r?\n/g,"")}:null);setKnowledgeDraftError("")}}/>:<h2 id="outcome-preview-title">{previewTitle||"未命名草案"}</h2>}
      </div><button type="button" aria-label="关闭成果预览" onClick={()=>setExpandedDraftId(null)}>×</button>
    </header>
    <div className={styles.artifactReaderMeta}><span>{kind==="knowledge"?"知识条目":kind==="skill"?"技能定义":"分析报告"}</span><span>{item.resourceEdit?"基于 V"+item.resourceEdit.version+" 修改":"硕米 Chat 生成"}</span><span>待审核 · 可编辑</span></div>
    <div className={styles.outcomeBody}>
      {item.resourceEdit&&<details className={styles.artifactCheck}><summary>对比原版本 V{item.resourceEdit.version}</summary>{item.resourceEdit.original.fields.map(field=>{const next=editing?.find(f=>f.heading===field.label)?.content??"";return <section key={field.key}><strong>{field.label} · {next===field.value?"未修改":"已修改"}</strong><p style={{whiteSpace:"pre-wrap"}}>原内容：{field.value}</p>{next!==field.value&&<p style={{whiteSpace:"pre-wrap"}}>草稿：{next}</p>}</section>})}</details>}
      {editing?kind==="report"?<div className={styles.artifactReportLayout}>
        <aside className={styles.artifactReportOutline}><strong>报告目录</strong><nav aria-label="报告章节目录">{editing.map((section,index)=><button type="button" key={index} onClick={()=>document.getElementById("chat-report-section-"+index)?.scrollIntoView({behavior:"smooth",block:"start"})}><span>{String(index+1).padStart(2,"0")}</span>{cleanResourceHeading(section.heading)}</button>)}</nav></aside>
        <div className={styles.artifactReportPaper}><div className={styles.artifactReportSectionHeading}><strong>报告正文</strong><span>{editing.length} 个章节</span></div>
          <div className={styles.artifactSections}>{artifactDraft?.fields.map((field,index)=><section key={field.key} id={"chat-report-section-"+index} data-section-role={resourceSectionRole("report",field.label)} className={styles.artifactReportChapter}>
            <div className={styles.artifactSectionHeading}><span className={styles.artifactChapterNumber}>{String(index+1).padStart(2,"0")}</span><h3>{cleanResourceHeading(field.label)}</h3></div>
            <textarea ref={node=>{if(node){node.style.height="auto";node.style.height=node.scrollHeight+"px"}}} onInput={event=>{event.currentTarget.style.height="auto";event.currentTarget.style.height=event.currentTarget.scrollHeight+"px"}} aria-label={field.label} rows={3} placeholder={resourceFields.report.find(meta=>meta.key===field.key)?.hint} value={field.value} onChange={event=>{setArtifactDraft(old=>old?{...old,fields:old.fields.map(f=>f.key===field.key?{...f,value:event.target.value}:f)}:null);setKnowledgeDraftError("")}}/>
          </section>)}</div>
        </div>
      </div>:kind==="skill"?<div className={styles.artifactSections}>
        {artifactDraft?.fields.filter(field=>field.key==="goal").map(field=><section key={field.key} className={styles.artifactSkillSummary}><h3>技能目标</h3>
          <textarea ref={node=>{if(node){node.style.height="auto";node.style.height=node.scrollHeight+"px"}}} onInput={event=>{event.currentTarget.style.height="auto";event.currentTarget.style.height=event.currentTarget.scrollHeight+"px"}} aria-label={field.label} rows={3} value={field.value} onChange={event=>{setArtifactDraft(old=>old?{...old,fields:old.fields.map(f=>f.key===field.key?{...f,value:event.target.value}:f)}:null);setKnowledgeDraftError("")}}/>
        </section>)}
        <div className={styles.artifactFlowLabel}><strong>执行规范</strong><span>输入 → 执行 → 输出 → 验收</span></div>
        {artifactDraft?.fields.filter(field=>field.key!=="goal").map((field,index)=><section key={field.key} data-section-role={resourceSectionRole("skill",field.label)} className={styles.artifactSkillStep}>
          <div className={styles.artifactSectionHeading}><span className={styles.artifactChapterNumber}>{String(index+1).padStart(2,"0")}</span><h3>{cleanResourceHeading(field.label)}</h3></div>
          <textarea ref={node=>{if(node){node.style.height="auto";node.style.height=node.scrollHeight+"px"}}} onInput={event=>{event.currentTarget.style.height="auto";event.currentTarget.style.height=event.currentTarget.scrollHeight+"px"}} aria-label={"技能"+field.label} rows={3} value={field.value} placeholder={resourceFields.skill.find(meta=>meta.key===field.key)?.hint} onChange={event=>{setArtifactDraft(old=>old?{...old,fields:old.fields.map(f=>f.key===field.key?{...f,value:event.target.value}:f)}:null);setKnowledgeDraftError("")}}/>
        </section>)}
      </div>:<div className={styles.artifactSections}>
        {editing.map((section,index)=><section key={index} data-section-role={resourceSectionRole("knowledge",section.heading)} className={styles.artifactKnowledgeSection}>
          <h3>{cleanResourceHeading(section.heading)}</h3>
          <textarea ref={node=>{if(node){node.style.height="auto";node.style.height=node.scrollHeight+"px"}}} onInput={event=>{event.currentTarget.style.height="auto";event.currentTarget.style.height=event.currentTarget.scrollHeight+"px"}} aria-label={"知识正文"+index} rows={3} value={section.content} onChange={event=>updateKnowledgeDraft(index,"content",event.target.value)} placeholder={index===2?"注明来源链接、来源时间和核验状态":index===3?"注明版本、更新日期和失效条件":"填写知识内容"}/>
        </section>)}
      </div>:<div className={styles.artifactSections}>{previewSections(item).map((section,index)=><section key={section.heading} data-section-role={resourceSectionRole(kind,section.heading)} className={styles.artifactKnowledgeSection}><h3>{kind==="knowledge"?cleanResourceHeading(section.heading):String(index+1).padStart(2,"0")+"  "+cleanResourceHeading(section.heading)}</h3><p>{section.content}</p></section>)}</div>}
      {editing&&(()=>{const definition=kind==="knowledge"?decodeResourceSections("knowledge",knowledgeDraftTitle,knowledgeDraftSections||[]):artifactDraft;if(!definition)return null;const missing=validateResourceDefinition(definition);const check=resourceReadiness(definition);return <div className={styles.artifactCheck} role="status" aria-live="polite"><strong>内容检查 · {missing.length?"需补充字段":check.warnings.length?"待人工核验":"结构完整"}</strong>{missing.map((issue,i)=><p key={"missing-"+i}>{issue}</p>)}{check.warnings.map((warning,i)=><p key={"review-"+i}>{warning}</p>)}</div>})()}
      <p className={styles.knowledgeDraftNotice}>{kind==="knowledge"?"请核实资料来源和有效版本后保存。":kind==="skill"?"保存技能定义不代表已接入执行器；实际调用仍须校验权限与验收规则。":"报告应保留可核验的数据来源与统计口径，不将演示内容当作真实经营结果。"}</p>
    </div>
    <footer>{knowledgeDraftError&&<span className={styles.knowledgeDraftError} role="alert">{knowledgeDraftError}</span>}<button type="button" onClick={()=>setExpandedDraftId(null)}>关闭</button><button type="button" onClick={()=>kind==="knowledge"?saveKnowledgeDraft(item,false):saveArtifactDraft(item,false)}>保存修改</button><button className={styles.primary} type="button" onClick={()=>kind==="knowledge"?saveKnowledgeDraft(item,true):saveArtifactDraft(item,true)}>{item.resourceEdit?"确认保存新版本":kind==="knowledge"?"确认加入知识库":kind==="skill"?"确认保存技能":"确认加入报告"}</button></footer></section></div>})()}

    {modeGuide&&guideFor!==null&&<div className={styles.guideBackdrop} onMouseDown={event=>{if(event.target===event.currentTarget)setGuideFor(null)}}>
      <section className={styles.guideDialog} role="dialog" aria-modal="true" aria-label={modes[guideFor].title+"功能介绍"}>
        <header><div><small>功能介绍 · {modes[guideFor].title}</small><h2>{modeGuide.heading}</h2></div><button type="button" aria-label="关闭功能介绍" onClick={()=>setGuideFor(null)}>关闭</button></header>
        <p>{modeGuide.summary}</p>
        <h3>使用流程</h3>
        <div className={styles.guideSteps}>{modeGuide.steps.map((step,i)=><div key={step}><b>{String(i+1).padStart(2,"0")}</b><span>{step}</span></div>)}</div>
        <div className={styles.guideOutcome}><strong>完成后会得到什么</strong><p>{modeGuide.outcome}</p><span>后续查看位置：{modeGuide.destination}</span></div>
        <footer><button className={styles.primary} type="button" onClick={()=>setGuideFor(null)}>我知道了</button></footer>
      </section>
    </div>}

    {drawer&&<ChatReferencePicker key={drawer} mode={drawer} resources={resourceCatalog} stores={validStoreRecords.map(s=>({id:s.name,name:s.name,platform:s.platform,region:s.region,type:s.type}))} initial={drawer==="resources"?pendingResources:pendingStores} initialTab={resourceTab} onTabChange={setResourceTab} datasetNotice={datasetNotice} onClose={()=>setDrawer(null)} onConfirm={selected=>{if(drawer==="stores"){setSelectedStores(selected);}else{setSelectedResources(selected);if(modeIndex===2){const names=new Set(selected.map(value=>chatResourceName(resourceCatalog,value)));setProjectResourceExcluded([...new Set(projectSuggestedNames.filter(item=>!names.has(item.name)).map(item=>item.kind))]);}}setDrawer(null);}}/>}



  </div></>;
}
