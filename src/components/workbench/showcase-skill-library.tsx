"use client";
import type {ReactNode} from "react";
import {useAdminDemoReleases,readAdminDemoReleases,adminDemoVersionName,type AdminDemoRelease} from "./admin-demo-catalog";
import {useState,useEffect,useRef} from "react";
import {useRouter} from "next/navigation";
import {resourceEditPath} from "./resource-edit-handoff";
import {BookOpen, LibraryBig, Users, Info, Layers3, MessageSquare, Zap} from "lucide-react";
import styles from "./showcase-skill-library.module.css";
import {cleanResourceHeading,resourceSectionRole} from "./resource-reader-format";
import {decodeResourceText,validateResourceDefinition,encodeResourceDefinition,resourceReadiness,type ResourceDefinition} from "./resource-definition-schema";
import {ensureFirstGrowthDiagnosisSkill} from "./first-growth-project-demo";
import {readPreviewProjects} from "./showcase-project-data";
import {ensureRebuiltDemoSuite,rebuiltSuiteKey} from "./showcase-suite-reset-2026";
import {updateKnowledgeVersion,updateKnowledgeHistory,versionNumber,type KnowledgeRevision} from "./knowledge-version-history";
import {ResourceVersionDialog} from "./resource-version-dialog";
import {activeResourceUsage} from "./resource-removal-usage";
type SkillPart={key:string;title:string;body:string};
function splitSkillDefinition(value:string):SkillPart[]{
 const parts=value.split(/(?=【[^】]+】)/g).filter(x=>x.trim());
 return (parts.length?parts:[value]).map((piece,index)=>{
  const match=piece.match(/^【([^】]+)】\s*/);
  return {key:String(index),title:match?.[1]||"技能说明",body:(match?piece.slice(match[0].length):piece).replace(/\\r\\n|\\n/g,"\n").trim()};
 });
}
const root="/workbench/agents/skills";
export const officialSkills=[
 ["商品标题整理","规范商品标题的结构与关键词层次，突出核心卖点和重要信息，帮助消费者快速理解商品特点。","商品标题 · 文案优化","标题优化","核对关键词与平台规则"],
 ["标题本地化","结合目标市场的语言习惯与搜索表达，调整商品标题的措辞与排列顺序，提升本地阅读体验。","商品标题 · 多语言","标题优化","检查语言和规格准确性"],
 ["冗长标题精简","清理标题里的重复内容与冗余词语，保留重要卖点和关键词，让商品标题清晰易读。","商品标题 · 文案精简","标题优化","保留关键属性及商品参数"],
 ["标准商品套图","统一商品图片的构图、比例与展示方式，保持主图和套图风格一致，方便后续快速刊登。","商品图片 · 主图制作","图片制作","确保商品外观真实"],
 ["场景化商品展示","结合真实使用情境展现商品特点，突出场景价值与核心卖点，帮助消费者理解应用方式。","商品图片 · 场景展示","图片制作","避免误导商品实际用途"],
 ["卖点详情图编排","梳理商品核心卖点与图片展示顺序，合理组织详情图内容，让信息表达更加清楚。","商品图片 · 详情展示","图片制作","检查卖点与参数真实"]
] as const;
const enabledKey="shuomi-preview-enabled-skills-clean-v1";
const personalKey="shuomi-preview-personal-skills-clean-v1";
export type PersonalPreviewSkill={name:string;description:string;definition?:ResourceDefinition;id?:string;projectIds?:string[];demo?:boolean;version?:number;versions?:KnowledgeRevision[];updated?:number;archivedAt?:number};
export const projectDemoSkills:PersonalPreviewSkill[]=[
 {id:"demo-skill-profit",name:"SHEIN 店铺利润诊断流程（演示）",projectIds:["demo-project-shein-growth"],demo:true,description:`【目标】建立店铺经营成本核对与利润诊断步骤，属于方法草案，并不自动读取真实店铺数据。
【输入】店铺ID、日期范围、站点币种、销售明细、退款、采购成本、物流费用、平台佣金及其他已确认的费用字段。
【处理】1. 核对店铺权限和时间口径；2. 标记缺少成本或币种不一致的数据；3. 在具备全部必要字段时按净收入减去成本及费用核算利润；4. 对负利润或异常退款商品生成待核对列表；5. 人工确认后形成改善任务。
【输出】利润核对表、字段缺失清单、异常商品清单、阶段改善建议。
【边界】目前未连接自动计算服务，不生成真实利润数字；没有授权不得获取店铺数据。`},
 {id:"demo-skill-pod-review",name:"POD 多变体图片审核流程（演示）",projectIds:["demo-project-pod-images"],demo:true,description:`【目标】保证POD服装多颜色、多尺码的素材与目标站点规格一致。
【输入】批次ID、商品ID、变体SKU、原始商品图、印花素材、目标站点要求及预期输出数量。
【处理】1. 逐个变体核对颜色尺码；2. 对主图与详情图建立SKU映射；3. 检查1:1尺寸、背景、语言和主体完整性；4. 核对印花区域和素材授权；5. 图片缺失或内容错误时进入待确认，不得自动标记通过。
【输出】逐SKU审核清单、待补全项、审核结论以及拟刊登图片顺序。
【边界】本技能是可查看的演示方法；未调用图像生成模型，也不表示图片已生成或上传。`},
 {id:"demo-skill-selected-listing",name:"硕米优选选品与SHEIN刊登检查（演示）",projectIds:["demo-project-selected-sales"],demo:true,description:`【目标】让来自硕米优选的演示SKU经过可审计的采集与刊登准备流程。
【输入】货盘商品ID、所选SKU、供货国家、可配送国家、MOQ、供货价、目标SHEIN店铺。
【处理】1. 检查供货商品ID和版本；2. 按SKU核验库存、起订量、配送范围；3. 在我的数据中建立采集批次；4. 进行属性和图片适配；5. 缺失必填字段转待补全，审核通过后才可进入刊登。
【输出】SKU选择表、采集来源追溯、平台适配清单和异常待办。
【边界】当前只支持演示流程；不自动采购、不保证真实库存、不向SHEIN真实发布。`},
 {id:"demo-skill-market-compare",name:"美国站候选商品比较与报告整理（演示）",projectIds:["demo-project-market-research"],demo:true,description:`【目标】比较已有货盘样品的供货条件，形成有证据边界的选品研究材料。
【输入】研究国家、品类、候选SKU、报价、MOQ、发货地、物流条件、可调用的数据市场服务结果。
【处理】1. 核对数据来源和版本；2. 对候选SKU统一币种与条件；3. 分别评估供货、商品属性及待核实风险；4. 对没有市场需求证据的结论标记未知；5. 将可追溯比较结果整理成报告。
【输出】候选商品对比表、证据与缺失清单、待核实建议、归档材料。
【边界】未调取真实市场销量、竞争数据，不构成实际选品收益预测。`}
];
const scopedKey=(base:string,organizationId="SM-ENT-000001",memberId="admin")=>
 organizationId==="SM-ENT-000001"&&memberId==="admin"?base:base+":"+encodeURIComponent(organizationId)+":"+encodeURIComponent(memberId);
export function readEnabledPreviewSkills(organizationId="SM-ENT-000001",memberId="admin"):string[]{
 try{const raw=JSON.parse(sessionStorage.getItem(scopedKey(enabledKey,organizationId,memberId))||"[]");
  return Array.isArray(raw)?raw.filter(x=>typeof x==="string"&&officialSkills.some(s=>s[0]===x)):[];
 }catch{return []}
}
export function readPersonalPreviewSkills(organizationId="SM-ENT-000001",memberId="admin"):PersonalPreviewSkill[]{
 ensureRebuiltDemoSuite(organizationId,memberId);
 try{const raw=sessionStorage.getItem(scopedKey(personalKey,organizationId,memberId));
  if(raw){const a=JSON.parse(raw);if(Array.isArray(a)){const own=a.filter(x=>typeof x?.name==="string"&&typeof x?.description==="string") as PersonalPreviewSkill[];return own}}
 }catch{}
 return [];
}
export function savePersonalPreviewSkill(skill:PersonalPreviewSkill,organizationId="SM-ENT-000001",memberId="admin"):boolean{
 try{sessionStorage.setItem(scopedKey(personalKey,organizationId,memberId),JSON.stringify([...readPersonalPreviewSkills(organizationId,memberId).filter(x=>x.name!==skill.name&&(!skill.id||x.id!==skill.id)),skill]));window.dispatchEvent(new CustomEvent("shuomi-skills-changed",{detail:{organizationId,memberId}}));return true}catch{return false}
}
const groupKey=(organizationId:string,memberId:string)=>"shuomi-preview-skill-groups-clean-v1:"+encodeURIComponent(organizationId)+":"+encodeURIComponent(memberId);
type SkillGroups={groups:string[];assignments:Record<string,string>};
const emptyGroups=():SkillGroups=>({groups:[],assignments:{}});
function readSkillGroups(org:string,member:string):SkillGroups{
 try{const raw=JSON.parse(sessionStorage.getItem(groupKey(org,member))||"null");if(raw&&Array.isArray(raw.groups)&&raw.assignments&&typeof raw.assignments==="object"){return {groups:raw.groups.filter((g:unknown):g is string=>typeof g==="string"&&!!g.trim()).slice(0,100),assignments:raw.assignments}}}catch{}
 return emptyGroups();
}
function saveSkillGroups(org:string,member:string,value:SkillGroups){sessionStorage.setItem(groupKey(org,member),JSON.stringify(value))}
export function ShowcaseSkillLibrary({pathname,organizationId="SM-ENT-000001",memberId="admin",onSectionSelect,tabNavigation}:{pathname:string;organizationId?:string;memberId?:string;onSectionSelect?:(path:string)=>void;tabNavigation?:ReactNode}){
 const router=useRouter();
 const category=pathname.endsWith("/official")?"official":pathname.endsWith("/mine")?"mine":pathname.endsWith("/team")?"team":pathname.endsWith("/archived")?"archived":"home";
 const [enabled,setEnabled]=useState(()=>readEnabledPreviewSkills(organizationId,memberId));
 const [personal,setPersonal]=useState(()=>readPersonalPreviewSkills(organizationId,memberId));
 const adminSkills=useAdminDemoReleases("skills");
 const [adminIntro,setAdminIntro]=useState<AdminDemoRelease|null>(null);
 const adminSkillId=(item:AdminDemoRelease)=>"admin-skill:"+item.id+":v"+item.version;
 const enableAdminSkill=(item:AdminDemoRelease)=>{
  const latest=readAdminDemoReleases("skills").find(x=>x.id===item.id&&x.version===item.version);
  if(!latest){setGroupNotice("该版本已下架或更新，请选择当前版本");return}
  const id=adminSkillId(latest),name=adminDemoVersionName(latest);
  const current=readPersonalPreviewSkills(organizationId,memberId);
  if(current.some(x=>x.id===id&&!x.archivedAt)){setGroupNotice("该版本已启用");return}
  // Version names are unique in the existing name-based resource picker; never replace another snapshot.
  if(current.some(x=>x.name===name&&x.id!==id)){setGroupNotice("同名版本已存在，请先核对技能名称");return}
  const record={id,name,description:latest.description,version:latest.version,updated:Date.now()};
  if(savePersonalPreviewSkill(record,organizationId,memberId)){setPersonal(readPersonalPreviewSkills(organizationId,memberId));setGroupNotice("已保存 "+name+"，可在我的技能中引用")}else setGroupNotice("保存失败，请检查浏览器存储权限");
 };

 const [filter,setFilter]=useState("全部"),[query,setQuery]=useState(""),[search,setSearch]=useState("");
 const [intro,setIntro]=useState<string|null>(null);
 const [detailSkill,setDetailSkill]=useState<string|null>(null);
 const [historySkill,setHistorySkill]=useState<string|null>(null);
 const [editSkillId,setEditSkillId]=useState<string|null>(null);
 const [editSkillName,setEditSkillName]=useState("");
 const [editParts,setEditParts]=useState<SkillPart[]>([]);
 const [editError,setEditError]=useState("");
 const [removeSkillKey,setRemoveSkillKey]=useState<string|null>(null);
 const [deleteArchivedSkill,setDeleteArchivedSkill]=useState<string|null>(null);
 const [moreSkill,setMoreSkill]=useState<string|null>(null);
 const [moveSkillKey,setMoveSkillKey]=useState<string|null>(null);
 const [disableOfficialKey,setDisableOfficialKey]=useState<string|null>(null);
 const [moveSkillGroup,setMoveSkillGroup]=useState("");
 const [newMoveSkillGroup,setNewMoveSkillGroup]=useState("");
 const [moveSkillError,setMoveSkillError]=useState("");
 const [skillPage,setSkillPage]=useState(1);
 const [groupState,setGroupState]=useState<SkillGroups>(()=>readSkillGroups(organizationId,memberId));
 const [groupFilter,setGroupFilter]=useState("全部分组");
 const [groupOpen,setGroupOpen]=useState(false);
 const [groupDraft,setGroupDraft]=useState("");
 const [groupEditing,setGroupEditing]=useState("");
 const [groupRename,setGroupRename]=useState("");
 const [groupNotice,setGroupNotice]=useState("");
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{ensureRebuiltDemoSuite(organizationId,memberId);if(organizationId==="SM-ENT-000001"&&memberId==="admin"&&sessionStorage.getItem(rebuiltSuiteKey(organizationId,memberId))!=="done")ensureFirstGrowthDiagnosisSkill(organizationId,memberId);setFilter("全部");setQuery("");setSearch("");setIntro(null);setEnabled(readEnabledPreviewSkills(organizationId,memberId));setPersonal(readPersonalPreviewSkills(organizationId,memberId));setGroupState(readSkillGroups(organizationId,memberId));setGroupFilter("全部分组")},[pathname,organizationId,memberId]);
 useEffect(()=>{const sync=(event:Event)=>{const detail=(event as CustomEvent<{organizationId:string;memberId:string}>).detail;if(detail?.organizationId===organizationId&&detail?.memberId===memberId)setPersonal(readPersonalPreviewSkills(organizationId,memberId))};window.addEventListener("shuomi-skills-changed",sync);return()=>window.removeEventListener("shuomi-skills-changed",sync)},[organizationId,memberId]);
 useEffect(()=>{if(intro&&!dialog.current?.open)dialog.current?.showModal();else if(!intro&&dialog.current?.open)dialog.current.close()},[intro]);
 const go=(p:string)=>{const href=root+(p?"/"+p:"");if(onSectionSelect)onSectionSelect(href);else router.push(href+"?preview=1")};
 const openSkillEditor=(name:string)=>{
  const selected=personal.find(item=>item.name===name&&!item.archivedAt);
  if(!selected){setGroupNotice("未找到可修改的我的技能");return;}
  const original=selected.definition?.kind==="skill"?selected.definition:decodeResourceText("skill",selected.name,selected.description);
  setEditSkillId(selected.id||selected.name);setEditSkillName(selected.name);setEditParts(original.fields.map(field=>({key:field.key,title:field.label,body:field.value})));setEditError("");setMoreSkill(null);setDetailSkill(null);
 };
 const saveSkillEdit=()=>{
  if(!editingSkill)return;const name=editSkillName.trim();
  const parts=editParts.map(part=>({...part,title:part.title.trim(),body:part.body.trim()}));
  const normalized=decodeResourceText("skill",name,parts.map(part=>"【"+part.title+"】\n"+part.body).join("\n\n"));
  const errors=validateResourceDefinition(normalized);
  if(errors.length){setEditError(errors.join("；"));return}
  if(personal.some(item=>item!==editingSkill&&item.name===name)){setEditError("技能名称重复，请修改后保存");return}
  const next=updateKnowledgeVersion(editingSkill,{name,description:encodeResourceDefinition(normalized),definition:normalized},readPreviewProjects(organizationId,memberId).filter(p=>p.links?.some(link=>link.kind==="skill"&&(link.id===editingSkill.id||link.label===editingSkill.name))).length);
  try{
   const changed=personal.map(item=>item===editingSkill?next:item);
   sessionStorage.setItem(scopedKey(personalKey,organizationId,memberId),JSON.stringify(changed));
   setPersonal(changed);setEditSkillId(null);setGroupNotice(versionNumber(next)>versionNumber(editingSkill)?"技能已保存为 V"+versionNumber(next)+"，执行中的任务须继续沿用原技能定义":"技能基本信息已保存");
   window.dispatchEvent(new CustomEvent("shuomi-skills-changed",{detail:{organizationId,memberId}}));
  }catch{setEditError("技能保存失败，请检查浏览器存储权限")}
 };
 const archiveSkill=(key:string)=>{
  const skill=personal.find(item=>"personal:"+item.name===key);
  if(skill){
   const next=personal.map(item=>item===skill?{...item,archivedAt:Date.now()}:item);
   try{sessionStorage.setItem(scopedKey(personalKey,organizationId,memberId),JSON.stringify(next));setPersonal(next);setGroupNotice("技能已归档");setRemoveSkillKey(null);window.dispatchEvent(new CustomEvent("shuomi-skills-changed",{detail:{organizationId,memberId}}))}catch{setGroupNotice("归档失败")}
   return;
  }
  const official=officialSkills.find(item=>"official:"+item[0]===key);
  if(!official)return;
  const next=[...personal,{id:key,name:official[0],description:official[1],archivedAt:Date.now()}];
  const enabledNext=enabled.filter(name=>name!==official[0]);
  try{sessionStorage.setItem(scopedKey(personalKey,organizationId,memberId),JSON.stringify(next));sessionStorage.setItem(scopedKey(enabledKey,organizationId,memberId),JSON.stringify(enabledNext));setPersonal(next);setEnabled(enabledNext);setGroupNotice("技能已归档");setRemoveSkillKey(null)}catch{setGroupNotice("归档失败")}
 };
 const restoreSkill=(skill:PersonalPreviewSkill)=>{
  const official=Boolean(skill.id?.startsWith("official:"));
  const next=official?personal.filter(item=>item!==skill):personal.map(item=>item===skill?{...item,archivedAt:undefined}:item);
  const newEnabled=official?[...new Set([...enabled,skill.name])]:enabled;
  try{sessionStorage.setItem(scopedKey(personalKey,organizationId,memberId),JSON.stringify(next));if(official)sessionStorage.setItem(scopedKey(enabledKey,organizationId,memberId),JSON.stringify(newEnabled));setPersonal(next);setEnabled(newEnabled);setGroupNotice("技能已恢复");window.dispatchEvent(new CustomEvent("shuomi-skills-changed",{detail:{organizationId,memberId}}))}catch{setGroupNotice("恢复失败")}
 };
 const removeSkill=()=>{
  const skill=personal.find(item=>(item.id||"personal:"+item.name)===deleteArchivedSkill);
  if(!skill){setDeleteArchivedSkill(null);return}
  const usage=activeResourceUsage(organizationId,memberId,"skill",skill.id||skill.name,skill.name);
  if(usage.total){setGroupNotice("该技能仍被 "+usage.projects+" 个未完成项目、"+usage.tasks+" 个未完成任务引用，不能删除");setDeleteArchivedSkill(null);return}
  const next=personal.filter(item=>item!==skill);
  try{sessionStorage.setItem(scopedKey(personalKey,organizationId,memberId),JSON.stringify(next));setPersonal(next);setGroupNotice("已永久删除技能");setDeleteArchivedSkill(null);window.dispatchEvent(new CustomEvent("shuomi-skills-changed",{detail:{organizationId,memberId}}))}catch{setGroupNotice("删除失败")}
 };
 const chat=(mode:string,name="")=>{if(mode==="edit"){openSkillEditor(name);return;}const skill=personal.find(item=>item.name===name);router.push("/workbench/ai/chat/new?preview=1&skillMode="+mode+"&skill="+encodeURIComponent(name)+(skill?.id?"&skillId="+encodeURIComponent(skill.id):""))};
 const toggle=(name:string)=>{const next=enabled.includes(name)?enabled.filter(x=>x!==name):[...enabled,name];setEnabled(next);try{sessionStorage.setItem(scopedKey(enabledKey,organizationId,memberId),JSON.stringify(next))}catch{}};
 const commitGroups=(next:SkillGroups,notice:string)=>{try{saveSkillGroups(organizationId,memberId,next);setGroupState(next);setGroupNotice(notice)}catch{setGroupNotice("保存分组失败，请检查浏览器存储权限")}};
 const addGroup=()=>{const n=groupDraft.trim();if(!n||n.length>40||groupState.groups.includes(n))return;commitGroups({...groupState,groups:[...groupState.groups,n]},"分组已创建");setGroupDraft("")};
 const renameGroup=(old:string)=>{const n=groupRename.trim();if(!n||n.length>40||(n!==old&&groupState.groups.includes(n)))return;commitGroups({groups:groupState.groups.map(g=>g===old?n:g),assignments:Object.fromEntries(Object.entries(groupState.assignments).map(([key,val])=>[key,val===old?n:val]))},"分组已重命名");if(groupFilter===old)setGroupFilter(n);setGroupEditing("")};
 const deleteGroup=(name:string)=>{commitGroups({groups:groupState.groups.filter(g=>g!==name),assignments:Object.fromEntries(Object.entries(groupState.assignments).map(([key,val])=>[key,val===name?"":val]))},"分组已删除，技能仍然保留");if(groupFilter===name)setGroupFilter("全部分组")};
 const title=category==="home"?"技能库":category==="official"?"官方模板":category==="mine"?"我的技能":category==="archived"?"已归档":"团队技能";
 const desc=category==="home"?"把常用的工作方法保存成技能，需要时让 AI 按要求处理任务。":category==="official"?"按需查找和启用标准技能，启用后会出现在「我的技能」，使用时再关联到会话或任务。":category==="mine"?"管理已启用的官方技能和自己保存的技能，需要时直接带入会话。":"团队技能暂未开放。你可以先使用官方模板或我的技能。";
 const selected=officialSkills.find(s=>s[0]===intro);
 const match=(s:string)=>s.toLowerCase().includes(search.toLowerCase());
 const cards=officialSkills.filter(s=>(category==="official"?(filter==="全部"||s[3]===filter):enabled.includes(s[0])&&filter!=="我的创建")&&match(s.join(" ")));
 const mine=category==="mine"&&filter!=="官方技能"?personal.filter(s=>!s.archivedAt&&match(s.name+" "+s.description)):[];
 const detailPreview=personal.find(item=>item.name===detailSkill);

 const mySkillRows=[...officialSkills.filter(item=>enabled.includes(item[0])).map(item=>({key:"official:"+item[0],name:item[0],description:item[1],source:"官方技能",enabled:true,updated:undefined as number|undefined})),...personal.filter(item=>!item.archivedAt).map(item=>({key:"personal:"+item.name,name:item.name,description:item.description,source:"我的创建",enabled:true,updated:item.updated}))].filter(item=>(item.name+" "+item.description).toLocaleLowerCase().includes(search.toLocaleLowerCase()));
 const archivedSkillRows=personal.filter(item=>Boolean(item.archivedAt)).filter(item=>(item.name+" "+item.description).toLowerCase().includes(search.toLowerCase()));
 const totalSkillPages=Math.max(1,Math.ceil((category==="archived"?archivedSkillRows:mySkillRows).length/10));
 const currentSkillPage=Math.min(skillPage,totalSkillPages);
 const displayedSkills=mySkillRows.slice((currentSkillPage-1)*10,currentSkillPage*10);
 const archivedDisplay=archivedSkillRows.slice((currentSkillPage-1)*10,currentSkillPage*10);
 const editingSkill=personal.find(item=>item.id===editSkillId||(!item.id&&item.name===editSkillId));
 const skillDetailSections=detailPreview?splitSkillDefinition(detailPreview.description):[];
 const skillGoalSection=skillDetailSections.find(part=>/目标|用途|适用场景/.test(cleanResourceHeading(part.title)));
 const skillProcessSections=skillDetailSections.filter(part=>part!==skillGoalSection);
 const officialDetail=officialSkills.find(item=>item[0]===intro);
 return <main className={styles.shell} data-skill-showcase="true" data-skill-flow={category}>
 <header className={styles.hero}><div className={styles.heroCopy}><div className={styles.breadcrumb}>AI工作台 / 技能库</div><h1>技能库</h1><p>选择官方模板、我的技能或团队技能；需要时再在 AI 会话中调用。</p></div><button type="button" className={styles.primary} onClick={()=>chat("create")}>创建我的技能</button></header>
 {tabNavigation}
 {category==="home"?<>
 <section className={styles.skillIntroGrid} aria-label="选择技能库入口">
  <article className={styles.skillIntroCard} data-skill-entry="official">
   <div className={styles.skillIntroTop}>
    <span className={styles.skillIntroIcon} aria-hidden="true"><BookOpen size={23}/></span>
    <div className={styles.skillIntroHeading}>
     <span className={styles.skillIntroType}>平台预设</span>
     <h2>官方模板</h2>
     <p>平台已经准备好的商品运营和内容处理方法。选择并启用后，可以在支持的 AI 会话中按需引用。</p>
    </div>
   </div>
   <div className={styles.skillIntroExample}><strong>例如：</strong><p>优化 SHEIN 商品标题时，启用标题整理技能，让 AI 参考固定方法梳理卖点和关键词。</p></div>
   <div className={styles.skillIntroTags}><span>商品标题</span><span>图片制作</span><span>快速启用</span></div>
   <button type="button" onClick={()=>go("official")}>浏览官方模板</button>
  </article>
  <article className={styles.skillIntroCard} data-skill-entry="mine">
   <div className={styles.skillIntroTop}>
    <span className={styles.skillIntroIcon} aria-hidden="true"><LibraryBig size={23}/></span>
    <div className={styles.skillIntroHeading}>
     <span className={styles.skillIntroType}>自己管理</span>
     <h2>我的技能</h2>
     <p>集中管理已经启用的官方技能，以及自己保存的工作方法，使用时选择并带入 AI 会话。</p>
    </div>
   </div>
   <div className={styles.skillIntroExample}><strong>例如：</strong><p>把常用的品牌文案要求保存成技能，下次处理商品内容时直接选择引用。</p></div>
   <div className={styles.skillIntroTags}><span>已启用模板</span><span>我的创建</span><span>按需引用</span></div>
   <button type="button" onClick={()=>go("mine")}>查看我的技能</button>
  </article>
  <article className={styles.skillIntroCard} data-skill-entry="team">
   <div className={styles.skillIntroTop}>
    <span className={styles.skillIntroIcon} aria-hidden="true"><Users size={23}/></span>
    <div className={styles.skillIntroHeading}>
     <span className={styles.skillIntroType}>暂未开放</span>
     <h2>团队技能</h2>
     <p>计划用于企业内部共享和管理常用工作方法。目前不支持创建、审批、启用或调用团队技能。</p>
    </div>
   </div>
   <div className={styles.skillIntroExample}><strong>开放后可用于：</strong><p>统一团队商品内容的处理规范，让有权限的成员按同一套方法开展工作。</p></div>
   <div className={styles.skillIntroTags}><span>团队共享</span><span>统一规则</span><span>规划中</span></div>
   <button type="button" onClick={()=>go("team")}>查看团队技能</button>
  </article>
 </section>
 <aside className={styles.skillIntroFlow} aria-label="技能使用说明">
  <div className={styles.skillIntroFlowHeading}><Info size={20} aria-hidden="true"/><strong>技能如何帮助 AI？</strong></div>
  <div className={styles.skillIntroFlowContent}>
   <ol className={styles.skillIntroFlowSteps}>
    <li><Layers3 size={19} aria-hidden="true"/><span>选择或保存技能</span><small>启用官方模板，或保存自己的方法</small></li>
    <li><MessageSquare size={19} aria-hidden="true"/><span>在会话中引用</span><small>只使用你选择的技能</small></li>
    <li><Zap size={19} aria-hidden="true"/><span>AI 按方法辅助处理</span><small>在支持的功能中应用所选规则</small></li>
   </ol>
   <p>技能告诉 AI 如何处理工作；知识库提供参考资料。两者可以按需配合使用，不会因为启用就自动执行。</p>
  </div>
 </aside> </>:category==="team"?<section className={styles.empty} data-skill-management="team"><h2>暂未开放</h2><p>团队技能正在筹备中，暂不支持创建、管理、共享或调用。</p><button className={styles.primary} onClick={()=>go("")}>返回技能库</button><p>功能开放后，可在这里管理团队共享技能。</p></section>:<>

 {category==="archived"?<><section className={styles.mineToolbar}><form className={styles.mineFilters} onSubmit={e=>{e.preventDefault();setSearch(query.trim());setSkillPage(1)}}><input aria-label="搜索已归档技能" value={query} onChange={e=>setQuery(e.target.value)} placeholder="搜索已归档技能"/><button className={styles.primary}>确定</button></form></section><section className={styles.mineTableWrap}><table className={styles.mineTable}><thead><tr><th>技能名称</th><th>归档时间</th><th>操作</th></tr></thead><tbody>{archivedDisplay.map(skill=><tr key={skill.id||skill.name}><td><strong>{skill.name}</strong></td><td>{skill.archivedAt?new Date(skill.archivedAt).toLocaleString("zh-CN"):"—"}</td><td><div className={styles.mineRowActions}><button type="button" className={styles.primary} onClick={()=>restoreSkill(skill)}>恢复</button><button type="button" className={styles.dangerButton} onClick={()=>setDeleteArchivedSkill(skill.id||"personal:"+skill.name)}>删除</button></div></td></tr>)}{!archivedDisplay.length&&<tr><td colSpan={3}>暂无已归档技能</td></tr>}</tbody></table></section><div className={styles.skillPagination}><span>第 {currentSkillPage} / {totalSkillPages} 页</span><div><button type="button" disabled={currentSkillPage<=1} onClick={()=>setSkillPage(v=>v-1)}>上一页</button><button type="button" disabled={currentSkillPage>=totalSkillPages} onClick={()=>setSkillPage(v=>v+1)}>下一页</button></div></div></>:category==="mine"?<>
  <section className={styles.mineToolbar} data-skill-management="mine" aria-label="我的技能筛选">
   <form className={styles.mineFilters} onSubmit={e=>{e.preventDefault();setSearch(query.trim());setSkillPage(1)}}>
    <input aria-label="搜索技能名称" value={query} placeholder="搜索技能名称" onChange={e=>setQuery(e.target.value)}/>
    <button type="submit" className={styles.primary}>确定</button>
   </form>
   <div className={styles.mineActions}><button type="button" onClick={()=>{setGroupNotice("");setGroupOpen(true)}}>管理分组</button></div>
  </section>
  <section className={styles.mineTableWrap}><table className={styles.mineTable}><colgroup><col style={{width:"32%"}}/><col style={{width:"12%"}}/><col style={{width:"18%"}}/><col style={{width:"12%"}}/><col style={{width:"26%"}}/></colgroup>
   <thead><tr><th>技能名称</th><th>创建来源</th><th>更新时间</th><th>状态</th><th>操作</th></tr></thead>
   <tbody>{displayedSkills.map(item=><tr key={item.key} data-skill-name={item.name}>
    <td><strong title={item.name}>{item.name}</strong></td><td>{item.source==="我的创建"?"自主创建":"官方提供"}</td>
    <td className={styles.timeCell}>{item.updated?new Date(item.updated).toLocaleString("zh-CN",{year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false}).replace(/\//g,"-"):"—"}</td>
    <td><span className={styles.enabled}>已启用</span></td>
    <td><div className={styles.mineRowActions}>
     <button type="button" className={styles.primary} onClick={()=>chat("reference",item.name)}>使用</button>
     <div className={styles.skillMoreWrap}>
      <button type="button" aria-label={item.name+"的更多操作"} aria-haspopup="menu" aria-expanded={moreSkill===item.key} onClick={()=>{setMoveSkillGroup(groupState.assignments[item.key]||"");setMoreSkill(moreSkill===item.key?null:item.key)}}>更多</button>
      {moreSkill===item.key&&<div className={styles.skillMoreMenu} role="menu" aria-label={item.name+"的操作"}>
       <button type="button" role="menuitem" onClick={()=>{item.source==="我的创建"?setDetailSkill(item.name):setIntro(item.name);setMoreSkill(null)}}>查看技能</button>
       {item.source==="我的创建"&&<><button type="button" role="menuitem" onClick={()=>{setMoreSkill(null);openSkillEditor(item.name)}}>编辑技能</button><button type="button" role="menuitem" onClick={()=>{const skill=personal.find(row=>row.name===item.name);if(skill)setHistorySkill(skill.id||skill.name);setMoreSkill(null)}}>版本记录</button></>}
       <button type="button" role="menuitem" onClick={()=>{setMoveSkillKey(item.key);setMoveSkillGroup(groupState.assignments[item.key]||"");setNewMoveSkillGroup("");setMoveSkillError("");setMoreSkill(null)}}>移动分组</button>
       <div className={styles.skillMoreDivider}/>
       <button type="button" role="menuitem" className={styles.skillMoreDanger} onClick={()=>{setRemoveSkillKey(item.key);setMoreSkill(null)}}>归档</button>
      </div>}
     </div>
    </div></td>
   </tr>)}
   {!mySkillRows.length&&<tr><td colSpan={5} className={styles.mineEmpty}>{search?"没有符合条件的技能":"暂无已启用的技能"}</td></tr>}
   </tbody>
  </table></section>
  {<div className={styles.skillPagination}><span>每页10条 · 第 {currentSkillPage} / {totalSkillPages} 页</span><div><button type="button" disabled={currentSkillPage<=1} onClick={()=>setSkillPage(p=>Math.max(1,p-1))}>上一页</button><button type="button" disabled={currentSkillPage>=totalSkillPages} onClick={()=>setSkillPage(p=>Math.min(totalSkillPages,p+1))}>下一页</button></div></div>}
  {moreSkill&&<button className={styles.skillMoreBackdrop} type="button" aria-label="关闭技能操作菜单" onClick={()=>setMoreSkill(null)}/>}
  {moveSkillKey&&mySkillRows.some(item=>item.key===moveSkillKey)&&<div className={styles.groupOverlay} onMouseDown={e=>{if(e.target===e.currentTarget)setMoveSkillKey(null)}}><section className={styles.groupDialog} role="dialog" aria-modal="true" aria-label="移动技能分组">
   <header><h2>移动分组</h2><button type="button" aria-label="关闭移动技能分组" onClick={()=>setMoveSkillKey(null)}>×</button></header>
   <p>{mySkillRows.find(item=>item.key===moveSkillKey)?.name}</p>
   <label className={styles.groupField}>目标分组<select aria-label="目标技能分组" value={moveSkillGroup} onChange={e=>setMoveSkillGroup(e.target.value)}><option value="">未分组</option>{groupState.groups.map(g=><option key={g} value={g}>{g}</option>)}</select></label>
    <form className={styles.groupCreate} onSubmit={e=>{e.preventDefault();const name=newMoveSkillGroup.trim();if(!name||name.length>40){setMoveSkillError("请输入1到40字的分组名称");return;}if(groupState.groups.includes(name)){setMoveSkillGroup(name);setMoveSkillError("分组已存在，已为你选中");return;}const next={...groupState,groups:[...groupState.groups,name],assignments:{...groupState.assignments,[moveSkillKey!]:name}};try{saveSkillGroups(organizationId,memberId,next);setGroupState(next);setGroupNotice("分组已创建，技能已移动到「"+name+"」");setMoveSkillKey(null);setNewMoveSkillGroup("");setMoveSkillError("")}catch{setMoveSkillError("保存失败，请检查浏览器存储权限")}}}><input aria-label="新技能分组名称" maxLength={40} placeholder="输入新分组名称" value={newMoveSkillGroup} onChange={e=>{setNewMoveSkillGroup(e.target.value);setMoveSkillError("")}}/><button type="submit" className={styles.primary} disabled={!newMoveSkillGroup.trim()}>创建并移动</button></form>
    {moveSkillError&&<p role="status">{moveSkillError}</p>}
   <footer><button type="button" onClick={()=>setMoveSkillKey(null)}>取消</button><button type="button" className={styles.primary} disabled={moveSkillGroup===(groupState.assignments[moveSkillKey]||"")} onClick={()=>{if(moveSkillGroup&&!groupState.groups.includes(moveSkillGroup)){setGroupNotice("分组已不存在");return;}commitGroups({...groupState,assignments:{...groupState.assignments,[moveSkillKey]:moveSkillGroup}},"所属分组已更新");setMoveSkillKey(null)}}>确认移动</button></footer>
  </section></div>}
  {disableOfficialKey&&<div className={styles.groupOverlay}><section className={styles.groupDialog} role="alertdialog" aria-modal="true" aria-label="停用官方技能确认"><header><h2>停用官方技能？</h2></header><p>停用后从我的技能列表移出，官方模板仍可再次启用。</p><footer><button type="button" onClick={()=>setDisableOfficialKey(null)}>取消</button><button type="button" className={styles.dangerButton} onClick={()=>{const item=mySkillRows.find(x=>x.key===disableOfficialKey);if(item)toggle(item.name);setDisableOfficialKey(null)}}>确认停用</button></footer></section></div>}
  {groupOpen&&<div className={styles.groupOverlay} onMouseDown={e=>{if(e.target===e.currentTarget)setGroupOpen(false)}}>
   <section className={styles.groupDialog} role="dialog" aria-modal="true" aria-label="管理技能分组">
    <header><h2>管理技能分组</h2><button type="button" aria-label="关闭技能分组管理" onClick={()=>setGroupOpen(false)}>×</button></header>
    <form className={styles.groupCreate} onSubmit={e=>{e.preventDefault();addGroup()}}><input aria-label="新技能分组名称" maxLength={40} placeholder="输入分组名称" value={groupDraft} onChange={e=>setGroupDraft(e.target.value)}/><button type="submit" className={styles.primary} disabled={!groupDraft.trim()||groupState.groups.includes(groupDraft.trim())}>创建分组</button></form>
    {groupNotice&&<p role="status">{groupNotice}</p>}
    <div className={styles.groupList}>{groupState.groups.length?groupState.groups.map(g=><div key={g} className={styles.groupRow}>{groupEditing===g?<form className={styles.groupCreate} onSubmit={e=>{e.preventDefault();renameGroup(g)}}><input aria-label={"重命名"+g} value={groupRename} maxLength={40} onChange={e=>setGroupRename(e.target.value)}/><button className={styles.primary}>保存</button><button type="button" onClick={()=>setGroupEditing("")}>取消</button></form>:<><span>{g} · {Object.values(groupState.assignments).filter(v=>v===g).length} 项</span><div><button type="button" onClick={()=>{setGroupEditing(g);setGroupRename(g)}}>重命名</button><button type="button" onClick={()=>deleteGroup(g)}>删除分组</button></div></>}</div>):<p>暂无自定义分组</p>}</div>
    <footer><button className={styles.primary} type="button" onClick={()=>setGroupOpen(false)}>完成</button></footer>
   </section>
  </div>}
 </>:<section className={styles.toolbar} data-skill-management={category}>
 <h2 className={styles.sectionTitle}>{category==="official"?"官方技能列表":"已启用技能"}</h2>{category==="official"&&<p className={styles.sectionSub}>按分类浏览技能，查看介绍后启用需要的能力</p>}
 <div className={styles.filterRow}><nav className={styles.filterTabs} aria-label="技能筛选">{(category==="official"?["全部",...new Set(["标题优化","图片制作",...adminSkills.map(x=>x.fields[0]).filter(Boolean)])]:["全部","官方技能","我的创建"]).map(x=><button key={x} className={filter===x?styles.active:styles.tab} aria-pressed={filter===x} onClick={()=>setFilter(x)}>{x}</button>)}</nav><form className={styles.searchForm} onSubmit={e=>{e.preventDefault();setSearch(query.trim())}}><input className={styles.search} aria-label="技能名称或关键词" placeholder="输入技能名称或关键词…" value={query} onChange={e=>setQuery(e.target.value)}/><button type="button" className={styles.secondary} onClick={()=>{setFilter("全部");setQuery("");setSearch("")}}>重置</button><button className={styles.primary}>搜索</button></form></div>
 <div className={styles.grid}>{category==="official"&&adminSkills.filter(item=>(filter==="全部"||item.fields[0]===filter)&&match(item.name+" "+item.description)).map(item=><article key={item.id} className={styles.feature} data-skill-name={adminDemoVersionName(item)}><h3>{adminDemoVersionName(item)}</h3><p>{item.description}</p><div className={styles.chips}><span>{item.fields[0]||"官方技能"}</span></div><div className={styles.cardActions}><span className={styles.status}>{personal.some(x=>x.id===adminSkillId(item)&&!x.archivedAt)?"已启用":"未启用"}</span><button className={styles.primary} onClick={()=>enableAdminSkill(item)}>启用</button><button className={styles.secondary} onClick={()=>setAdminIntro(item)}>介绍</button></div></article>)}{cards.map(s=><article key={s[0]} className={styles.feature} data-skill-name={s[0]}><h3>{s[0]}</h3><p>{s[1]}</p><div className={styles.chips}><span>{s[2]}</span></div><div className={styles.cardActions}><span className={enabled.includes(s[0])?styles.enabled:styles.status}>{enabled.includes(s[0])?"已启用":"未启用"}</span><button className={styles.primary} onClick={()=>toggle(s[0])}>{enabled.includes(s[0])?"停用":"启用"}</button><button className={styles.secondary} onClick={()=>category==="official"?setIntro(s[0]):chat("reference",s[0])}>{category==="official"?"介绍":"去会话引用"}</button></div></article>)}
 {mine.map(s=><article key={s.name} className={styles.feature} data-skill-name={s.name}><h3>{s.name}</h3><small>来源：我的技能 · 示例技能可继续编辑</small><p>{s.description}</p><div className={styles.chips}><span>我的技能</span></div><div className={styles.cardActions}><span className={styles.enabled}>已启用</span><button onClick={()=>chat("edit",s.name)}>编辑技能</button><button onClick={()=>chat("reference",s.name)}>去会话引用</button></div></article>)}</div>
 {!cards.length&&!mine.length&&<p className={styles.emptyText}>{search?"未找到匹配技能":filter==="我的创建"?"还没有自建技能":"暂无已启用的技能"}</p>}
 </section>}
 </>}
 {detailPreview&&<div className={styles.groupOverlay} onMouseDown={e=>{if(e.target===e.currentTarget)setDetailSkill(null)}}><section className={`${styles.groupDialog} ${styles.skillDetailDialog}`} role="dialog" aria-modal="true" aria-label="完整技能定义">
  <header className={styles.skillDialogHeader}><div><small>我的技能 / 查看内容</small><h2>{detailPreview.name}</h2></div><button type="button" aria-label="关闭技能详情" onClick={()=>setDetailSkill(null)}>×</button></header>
  <div className={styles.skillMeta}><span>来源：我的</span><span>所属分组：{groupState.assignments["personal:"+detailPreview.name]||"未分组"}</span><span>状态：定义已保存 · 执行待验证</span><span>当前 V{versionNumber(detailPreview)}</span><button type="button" onClick={()=>{setDetailSkill(null);setHistorySkill(detailPreview.id||detailPreview.name)}}>版本记录</button></div>
  <div className={`${styles.skillDetailBody} ${styles.skillWorkflowReader}`}>{skillGoalSection&&<section className={styles.skillGoalSummary} aria-label="技能目标"><small>技能目标</small><p>{skillGoalSection.body}</p></section>}
   <div className={styles.skillWorkflowIntro}><strong>执行规范</strong><span>按照输入、处理、输出及验收顺序阅读</span></div>
   {skillProcessSections.map((part,index)=><section className={styles.skillSection} data-section-role={resourceSectionRole("skill",part.title)} key={part.key}><div className={styles.skillWorkflowHeading}><span>{String(index+1).padStart(2,"0")}</span><h3>{cleanResourceHeading(part.title)}</h3></div><div className={styles.skillSectionContent}>{part.body.split(/\n/).map((line,i)=><p key={i}>{line}</p>)}</div></section>)}
   {detailPreview.definition&&resourceReadiness(detailPreview.definition).warnings.length>0&&<p className={styles.skillCaution} role="status">{resourceReadiness(detailPreview.definition).warnings.join("；")}</p>}
   <p className={styles.skillCaution}>本页为技能定义；实际调用仍须检查输入、工具权限、执行器和验收规则。不可将“已启用”视作执行成功。</p>
  </div>
  <footer className={styles.skillDialogFooter}><button type="button" onClick={()=>setDetailSkill(null)}>关闭</button><button className={styles.primary} type="button" onClick={()=>{chat("reference",detailPreview.name);setDetailSkill(null)}}>使用技能</button></footer>
 </section></div>}
 {historySkill&&personal.find(item=>(item.id||item.name)===historySkill)&&<ResourceVersionDialog item={personal.find(item=>(item.id||item.name)===historySkill)!} typeName="技能" resourceName={personal.find(item=>(item.id||item.name)===historySkill)!.name} usage={{projects:readPreviewProjects(organizationId,memberId).filter(p=>p.links?.some(link=>link.kind==="skill"&&(link.id===historySkill||link.label===personal.find(item=>(item.id||item.name)===historySkill)?.name))).length}} onClose={()=>setHistorySkill(null)} onReference={(version)=>{const selected=personal.find(item=>(item.id||item.name)===historySkill);setHistorySkill(null);if(selected)router.push("/workbench/ai/chat/new?preview=1&skillMode=reference&skillId="+encodeURIComponent(selected.id||selected.name)+"&skillName="+encodeURIComponent(selected.name)+"&skillVersion="+version)}} onAction={(version,action)=>{if(action==="delete"&&activeResourceUsage(organizationId,memberId,"skill",historySkill).total){setGroupNotice("技能仍被未完成项目或任务引用，不能删除历史版本");return;}const next=personal.map(item=>(item.id||item.name)===historySkill?updateKnowledgeHistory(item,version,action):item);try{sessionStorage.setItem(scopedKey(personalKey,organizationId,memberId),JSON.stringify(next));setPersonal(next);setGroupNotice(action==="delete"?"历史技能版本已删除":"历史技能版本已归档或恢复");window.dispatchEvent(new CustomEvent("shuomi-skills-changed",{detail:{organizationId,memberId}}))}catch{setGroupNotice("版本操作保存失败")}}}/>}
 {editSkillId&&editingSkill&&<div className={styles.groupOverlay} onMouseDown={e=>{if(e.target===e.currentTarget)setEditSkillId(null)}}><form className={`${styles.groupDialog} ${styles.skillEditDialog}`} role="dialog" aria-modal="true" aria-label="编辑技能内容" onSubmit={e=>{e.preventDefault();saveSkillEdit()}}>
  <header className={styles.skillDialogHeader}><div><small>我的技能 / 编辑</small><div style={{display:"flex",alignItems:"center",gap:12,flexWrap:"wrap"}}><h2>编辑技能内容</h2><button type="button" onClick={()=>{try{const original=editingSkill.definition??decodeResourceText("skill",editingSkill.name,editingSkill.description);const draft=decodeResourceText("skill",editSkillName,editParts.map(part=>"【"+part.title+"】\n"+part.body).join("\n\n"));router.push(resourceEditPath(organizationId,memberId,{kind:"skill",id:editingSkill.id||editingSkill.name,version:versionNumber(editingSkill),original,draft}));setEditSkillId(null)}catch{setEditError("无法携带当前草稿，请检查浏览器存储权限")}}}>去硕米 Chat 修改</button></div><p>逐项维护技能定义；修改内容生成新版本，当前草稿可随 Chat 跳转。</p></div><button type="button" aria-label="关闭技能编辑" onClick={()=>setEditSkillId(null)}>×</button></header>
  <div className={styles.skillEditBody}>
   <section className={styles.skillEditSection}><h3><span>01</span> 基本信息</h3><label>技能名称<input aria-label="技能名称" maxLength={100} value={editSkillName} onChange={e=>setEditSkillName(e.target.value)} required/></label></section>
   <section className={styles.skillEditSection}><h3><span>02</span> 执行定义</h3><small>按照固定的技能字段维护。模型与工具调用尚需在真实执行服务中配置并验收；保存定义不会触发执行。</small>
    {editParts.map((part,index)=><div className={styles.skillEditPart} key={part.key}><label>{part.title}<textarea ref={node=>{if(node){node.style.height="auto";node.style.height=node.scrollHeight+"px"}}} onInput={event=>{event.currentTarget.style.height="auto";event.currentTarget.style.height=event.currentTarget.scrollHeight+"px"}} aria-label={"技能"+part.title} rows={Math.max(3,Math.min(9,part.body.split("\n").length+2))} value={part.body} onChange={e=>setEditParts(old=>old.map(p=>p.key===part.key?{...p,body:e.target.value}:p))}/></label></div>)}
   </section>
   <section className={styles.skillEditSection}><h3><span>03</span> 保存前检查</h3><p>固定六项执行字段。保存后更新原技能，资源 ID 保持不变；引用与后台执行配置不会自动变更。</p></section>
  </div>{editError&&<p className={styles.skillEditError} role="alert">{editError}</p>}
  <footer className={styles.skillDialogFooter}><button type="button" onClick={()=>setEditSkillId(null)}>取消</button><button type="submit" className={styles.primary}>保存修改</button></footer>
 </form></div>}
 {removeSkillKey&&<div className={styles.groupOverlay}><section className={styles.groupDialog} role="alertdialog" aria-modal="true" aria-label="移出技能确认"><header><h2>归档技能？</h2></header><p>归档后可从「已归档」恢复，归档不会删除内容。</p><footer><button type="button" onClick={()=>setRemoveSkillKey(null)}>取消</button><button type="button" className={styles.dangerButton} onClick={()=>{if(removeSkillKey)archiveSkill(removeSkillKey)}}>确认归档</button></footer></section></div>}
 {deleteArchivedSkill&&<div className={styles.groupOverlay}><section className={styles.groupDialog} role="alertdialog" aria-modal="true" aria-label="确认永久删除技能"><header><h2>永久删除技能？</h2></header><p>只有关联项目和任务均已完成时才可删除。删除后无法恢复。</p><footer><button type="button" onClick={()=>setDeleteArchivedSkill(null)}>取消</button><button type="button" className={styles.dangerButton} onClick={removeSkill}>确认删除</button></footer></section></div>}
 {adminIntro&&<div className={styles.groupOverlay}><section className={styles.groupDialog} role="dialog" aria-modal="true" aria-label="管理端发布技能介绍"><header><h2>{adminDemoVersionName(adminIntro)}</h2><button type="button" aria-label="关闭" onClick={()=>setAdminIntro(null)}>×</button></header><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{adminIntro.description}</p><p>硕米管理端发布 · 本地演示</p><footer><button type="button" onClick={()=>setAdminIntro(null)}>关闭</button><button type="button" className={styles.primary} onClick={()=>{enableAdminSkill(adminIntro);setAdminIntro(null)}}>启用</button></footer></section></div>}
 <dialog ref={dialog} className={styles.introDialog} onClose={()=>setIntro(null)} aria-label="官方技能介绍">{selected&&<><header><div><small>我的技能 / 官方技能</small><h2>{selected[0]}</h2></div><button type="button" onClick={()=>setIntro(null)} aria-label="关闭官方技能介绍">×</button></header><div className={styles.officialDialogBody}><section><h3>技能简介</h3><p>{selected[1]}</p></section><section><h3>适用范围</h3><p>{selected[2]}</p></section><section><h3>使用提醒与限制</h3><p>{selected[4]}</p></section><p className={styles.skillCaution}>技能已启用不代表已接入真实业务执行服务。</p></div><footer className={styles.skillDialogFooter}><button type="button" onClick={()=>setIntro(null)}>关闭</button><button type="button" className={styles.primary} onClick={()=>{chat("reference",selected[0]);setIntro(null)}}>使用技能</button></footer></>}</dialog>
 </main>
}
