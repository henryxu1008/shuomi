"use client";
import {z} from "zod";
import {dataRequest} from "@/lib/api/data-services";
import {customSummarySchema} from "@/lib/contracts/data-services";
import {readPersonalPreviewSkills,readEnabledPreviewSkills,officialSkills} from "./showcase-skill-library";
import {readKnowledgeState} from "./showcase-knowledge-groups";
import type {ProjectResourceLink} from "./showcase-project-data";
import {readPreviewReports} from "./showcase-report-center";
import {readShowcaseEnabledAgents,showcaseAgentId} from "./showcase-agent-demo-state";
import {readAgentPreviewTemplates} from "./showcase-agent-template-store";
import {readShowcaseEnabledTools,tools,showcaseToolId} from "./showcase-tool-resource-state";
import {readShowcaseEcologyCatalog} from "./showcase-ecology-services";
import {readDemoCollectionBatches} from "./showcase-collection-batches";
import {readOwnProductBatches,readOwnProducts} from "./showcase-own-product-data";
import type {ShowcaseUploadTask} from "./listing/showcase-upload-tasks";
import {readReusableOptimizedDatasets} from "./showcase-optimized-datasets";
import {readArchivedOptimizedVersions} from "./showcase-dataset-version-actions";
import {canSeeCustomDelivery,customDeliveryDemo} from "./showcase-custom-delivery-demo";

export const chatResourceTabs=["我的数据","我的知识库","我的技能","我的报告","我的智能体","我的工具","生态服务"] as const;
export type ChatResourceTab=typeof chatResourceTabs[number];
export type ChatResource={type:string;id:string;name:string;tab:ChatResourceTab;description:string;kind:ProjectResourceLink["kind"];path:string;version?:string;category?:string;available:boolean;capability:"read"|"invoke"|"project";};
type CustomSummary=z.infer<typeof customSummarySchema>;
const readArray=(key:string):string[]=>{try{const v:unknown=JSON.parse(sessionStorage.getItem(key)||"[]");return Array.isArray(v)?v.filter((x):x is string=>typeof x==="string"):[]}catch{return []}};
export async function loadChatDeliveredDatasets(org:string,member:string,signal:AbortSignal){return dataRequest({organizationId:org,userId:member},"custom",z.array(customSummarySchema).max(100),undefined,signal);}
export function readChatResourceCatalog(org:string,member:string,delivered:CustomSummary[]=[],observedTasks?:readonly ShowcaseUploadTask[]):ChatResource[]{
 if(typeof window==="undefined")return [];
 const rows:ChatResource[]=[];
 const add=(type:string,id:string,name:string,tab:ChatResourceTab,kind:ChatResource["kind"],path:string,description:string,capability:ChatResource["capability"]="read",extra:Partial<ChatResource>={})=>rows.push({type,id,name,tab,kind,path,description,capability,available:true,...extra});
 for(const x of readKnowledgeState(org,member).items.filter(item=>!item.archivedAt))add("knowledge",x.id,x.name,"我的知识库","knowledge","/workbench/ai/knowledge/mine",x.description,"read",{version:"V"+(x.version??1)});
 for(const x of readKnowledgeState(org,member).items.filter(item=>!item.archivedAt))for(const v of x.versions??[])if(!v.deletedAt&&!v.archivedAt){const vName=v.name+" · V"+v.version;add("knowledge-history",x.id+"@V"+v.version,vName,"我的知识库","knowledge","/workbench/ai/knowledge/mine",v.definition?.fields?.map(f=>f.label+"：\n"+f.value).join("\n\n")||v.description||"","read",{version:"V"+v.version});}
 for(const x of readPersonalPreviewSkills(org,member).filter(item=>!item.archivedAt))add("personal-skill",x.id||"personal:"+x.name,x.name,"我的技能","skill","/workbench/agents/skills/mine",x.description,"invoke",{version:"V"+(x.version??1)});
 for(const x of readPersonalPreviewSkills(org,member).filter(item=>!item.archivedAt))for(const v of x.versions??[])if(!v.deletedAt&&!v.archivedAt){add("skill-history",(x.id||"personal:"+x.name)+"@V"+v.version,v.name+" · V"+v.version,"我的技能","skill","/workbench/agents/skills/mine",v.definition?.fields?.map(f=>f.label+"：\n"+f.value).join("\n\n")||v.description||"","invoke",{version:"V"+v.version});}
 for(const name of readEnabledPreviewSkills(org,member))add("official-skill","official:"+name,name,"我的技能","skill","/workbench/agents/skills/mine",officialSkills.find(s=>s[0]===name)?.[1]||"已启用官方技能","invoke",{version:"V1"});
 for(const name of readShowcaseEnabledAgents(org)){
  const id=showcaseAgentId(name);add("agent",id,name,"我的智能体","agent","/workbench/agents/mine","已启用智能体","invoke");
  for(const t of readAgentPreviewTemplates(org,member,name))add("agent-template",id+":"+t.id,name+" · "+t.name,"我的智能体","agent","/workbench/agents/mine","智能体模板 · "+t.createdAt,"invoke",{version:t.id});
 }
 for(const x of tools.filter(t=>readShowcaseEnabledTools(org,member).includes(t.name)))add("tool",showcaseToolId(x.name),x.name,"我的工具","tool","/workbench/tools/mine?tool="+encodeURIComponent(showcaseToolId(x.name)),x.description,"invoke");
 for(const x of readShowcaseEcologyCatalog())add("service",x.id,x.name,"生态服务","module","/workbench/services/market",x.category+" · "+x.description,"invoke");
 const archivedCollection=readArray("shuomi:my-data-archived-v1:"+org+":"+member),archivedOwn=readArray("shuomi:own-library-archived-batches-v1:"+org+":"+member),archivedVersions=readArchivedOptimizedVersions(org,member);
 for(const x of readDemoCollectionBatches(org,member))add("collection",x.id,x.name,"我的数据","batch","/workbench/data/mine",x.source+" · "+x.products.length+" 件商品 · V1 原始数据","read",{version:"V1",category:"采集批次",available:!archivedCollection.includes(x.id)});
 const products=readOwnProducts(org,member);
 for(const x of readOwnProductBatches(org,member))add("own-batch",x.id,x.name,"我的数据","data","/workbench/data/mine",products.filter(p=>p.batchId===x.id).length+" 件商品 · V1 原始数据","read",{version:"V1",category:"自有商品库",available:!archivedOwn.includes(x.id)});
 for(const x of readReusableOptimizedDatasets(org,member,observedTasks))add("optimized-version",x.id,x.sourceBatchName+" · V"+(x.version+1)+" · "+x.platform+" "+x.site,"我的数据","data","/workbench/data/mine",x.products.length+" 件商品 · "+x.language,"read",{version:"V"+(x.version+1),category:x.sourceKind,available:!archivedVersions.includes(x.id)&&!(x.sourceKind==="采集批次"?archivedCollection:archivedOwn).includes(x.sourceBatchId)});
 let prefs:{archived?:string[];names?:Record<string,string>}={};try{prefs=JSON.parse(localStorage.getItem("shuomi:custom-dataset-library-v1:"+JSON.stringify([org,member]))||"{}")||{}}catch{}
 const datasets=delivered.filter(x=>x.state==="DELIVERED"&&x.id!==customDeliveryDemo.id);
 if(canSeeCustomDelivery(org,member)){const key=customDeliveryDemo.name.trim().toLocaleLowerCase()+"|us";add("dataset",customDeliveryDemo.id,(prefs.names?.[key]||customDeliveryDemo.name)+" · V1","我的数据","data","/workbench/data/mine","已交付 · "+customDeliveryDemo.quantity+" 条 · 演示","read",{version:"V1",category:"数据集",available:!prefs.archived?.includes(key)});}
 const versions=new Map<string,number>();
 for(const x of [...datasets].sort((a,b)=>a.createdAt.localeCompare(b.createdAt))){const key=x.name.trim().toLocaleLowerCase()+"|"+x.site;const v=(versions.get(key)||0)+1;versions.set(key,v);add("dataset",x.id,(prefs.names?.[key]||x.name)+" · V"+v,"我的数据","data","/workbench/data/mine","已交付 · "+x.site,"read",{version:"V"+v,category:"数据集",available:!prefs.archived?.includes(key)});}
 for(const r of readPreviewReports(org,member).reports.filter(item=>!item.deletedAt))add("report",r.id,r.title,"我的报告","report","/workbench/ai/reports/all",r.summary,"read",{version:"V"+(r.version??1)});
 for(const r of readPreviewReports(org,member).reports.filter(item=>!item.deletedAt))for(const v of r.versions??[])if(!v.deletedAt&&!v.archivedAt){add("report-history",r.id+"@V"+v.version,v.name+" · V"+v.version,"我的报告","report","/workbench/ai/reports/all",v.definition?.fields?.map(f=>f.label+"：\n"+f.value).join("\n\n")||v.description||"","read",{version:"V"+v.version});}
 return rows.filter((x,i)=>rows.findIndex(y=>y.type===x.type&&y.id===x.id)===i);
}
const prefix=(r:ChatResource)=>"ref:"+r.type+":"+encodeURIComponent(r.id);
export const chatResourceToken=(r:ChatResource)=>prefix(r)+"|"+encodeURIComponent(r.name);
export function findChatResource(rows:ChatResource[],value:string){
 if(value.startsWith("ref:"))return rows.find(r=>prefix(r)===value.split("|")[0]);
 const matches=rows.filter(r=>r.name===value);return matches.length===1?matches[0]:undefined;
}
export function chatResourceName(rows:ChatResource[],value:string){const r=findChatResource(rows,value);if(r)return r.name;if(value.startsWith("ref:")){try{return decodeURIComponent(value.split("|")[1]||value)}catch{}}return value;}
export function normalizeChatResources(rows:ChatResource[],values:string[]){return [...new Set(values.map(value=>{const r=findChatResource(rows,value);return r?chatResourceToken(r):value}))];}
export function chatResourceLinks(rows:ChatResource[],values:string[]):ProjectResourceLink[]{
 const links=values.flatMap(value=>{const r=findChatResource(rows,value);return r?.available?[{kind:r.kind,id:r.id,label:r.name,path:r.path,status:"演示可引用" as const,note:r.type+(r.version?" · "+r.version:"")+" · "+(r.capability==="invoke"?"待执行服务授权":"已引用原业务记录"),resourceType:r.type,version:r.version}]:[]});
 return links.filter((x,i)=>links.findIndex(y=>y.kind===x.kind&&y.id===x.id&&y.resourceType===x.resourceType)===i);
}
